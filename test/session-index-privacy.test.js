import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, fixtureHome, codexFixtureHome } from './helpers.js';
import * as fs from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import * as oracle from './oracle.js';
import { scanSessions } from '../lib/claude/sessions.js';
import { prepareSessionIndex } from '../lib/session-index.js';
import { observeRuntime } from './runtime-guard.js';

function snapshot(root) {
  const entries = [];
  function visit(path) {
    const stat = fs.lstatSync(path);
    const content = stat.isFile() ? createHash('sha256').update(fs.readFileSync(path)).digest('hex')
      : stat.isSymbolicLink() ? fs.readlinkSync(path) : '';
    entries.push([path, stat.mode, stat.size, stat.mtimeMs, content]);
    if (stat.isDirectory()) for (const name of fs.readdirSync(path).sort()) visit(join(path, name));
  }
  visit(root);
  return entries;
}

test('AC-01/02/11/12/13: independent metadata oracle matches full and limited HTTP, with source integrity', async (t) => {
  const home = fs.mkdtempSync(join(tmpdir(), 'session-privacy-'));
  const previous = process.env.CLAUDE_HOME;
  process.env.CLAUDE_HOME = home;
  t.after(() => { process.env.CLAUDE_HOME = previous; fs.rmSync(home, { recursive: true, force: true }); });
  const root = join(home, 'projects');
  const project = join(root, '-work-my-app&test');
  fs.mkdirSync(join(project, 'artifacts'), { recursive: true });
  for (const [id, content] of [['empty', ''], ['broken', '{bad'], ['full', 'SYNTHETIC_PRIVATE_MARKER']]) {
    const path = join(project, id + '.jsonl');
    fs.writeFileSync(path, content);
    fs.utimesSync(path, 1700000000, 1700000000.456);
  }
  fs.writeFileSync(join(project, 'artifacts', 'nested.jsonl'), 'nested');
  fs.mkdirSync(join(project, 'directory.jsonl'));
  fs.writeFileSync(join(project, 'notes.txt'), 'other');
  // Exercise the privacy/accuracy contract on the maximum response as well.
  for (let i = 0; i < 997 - (process.platform === 'win32' ? 0 : 1); i++) {
    const directory = join(root, `-synthetic-project-${i % 9}`);
    fs.mkdirSync(directory, { recursive: true });
    const path = join(directory, `session-${i}.jsonl`);
    fs.writeFileSync(path, 'SYNTHETIC_PRIVATE_MARKER');
    fs.utimesSync(path, 1700000000 + i, 1700000000 + i + 0.456);
  }
  if (process.platform !== 'win32') {
    const hostile = join(root, '-work-<img onerror="evil()">');
    fs.mkdirSync(hostile);
    fs.writeFileSync(join(hostile, 'id"><img onerror="evil()">.jsonl'), 'invalid');
    fs.symlinkSync(project, join(root, 'linked-project'));
    fs.symlinkSync(join(project, 'full.jsonl'), join(project, 'linked.jsonl'));
  }
  const before = snapshot(home);
  const calls = [];
  const forbidden = [];
  const operations = new Proxy(fs, { get(target, name) {
    if (typeof target[name] !== 'function') return target[name];
    return (...args) => {
      calls.push(name);
      if (!['readdirSync', 'lstatSync'].includes(name)) {
        forbidden.push(name);
        throw new Error('Forbidden source operation');
      }
      return target[name](...args);
    };
  } });
  const expected = oracle.sessionMetadata(root);
  assert.equal(expected.length, 1000);
  const order = records => [...records].sort((a, b) =>
    JSON.stringify([a.projectName, a.sessionId]) < JSON.stringify([b.projectName, b.sessionId]) ? -1 : 1);
  assert.deepEqual(order(scanSessions(root, operations).sessions), order(expected));
  for (const limit of [[], ['1'], ['1000']]) prepareSessionIndex(scanSessions(root, operations), limit);
  assert.deepEqual(forbidden, [], 'zero attempted reads of content or writes to the source');
  assert.ok(calls.length > expected.length);
  const srv = await startServer();
  t.after(() => srv.close());
  const sorted = [...expected].sort((a, b) => b.mtimeMs - a.mtimeMs
    || (a.sessionId < b.sessionId ? -1 : a.sessionId > b.sessionId ? 1 : 0));
  // Let node:test flush its startup events before observing application output.
  await new Promise(resolve => setImmediate(resolve));
  for (const limit of [1, 1000]) {
    const guard = observeRuntime(home, srv.base, codexFixtureHome);
    let html;
    try {
      html = await srv.text('/?source=claude&limit=' + limit);
    } finally {
      guard.restore();
    }
    assert.ok(guard.events.metadata.length >= expected.length);
    assert.deepEqual(guard.events.forbiddenFiles, []);
    assert.deepEqual(guard.events.externalNetwork, []);
    assert.deepEqual(guard.events.logs, []);
    const actual = oracle.sessionRows(html);
    assert.deepEqual(actual.map(({ utc, ...row }) => row), sorted.slice(0, limit).map(row => ({
      sessionId: row.sessionId, sizeBytes: row.sizeBytes, mtimeMs: Math.trunc(row.mtimeMs), derivedPath: row.projectName.replaceAll('-', '/'),
    })));
    for (const row of actual) assert.match(row.utc, /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d\.\d{3} UTC$/);
    assert.match(html, /default-src 'none'; style-src 'self'; script-src 'self'; connect-src 'self'; img-src 'self' data:/);
    assert.doesNotMatch(html, /SYNTHETIC_PRIVATE_MARKER|<img|onerror="evil/);
    assert.deepEqual([...html.matchAll(/<script\b[^>]*src="([^"]+)"[^>]*><\/script>/g)].map(m => m[1]),
      ['/theme.js', '/session-index.js'], 'only the two local scripts');
    assert.equal((html.match(/<script /g) || []).length, 2);
  }
  assert.deepEqual(snapshot(home), before, 'source names, modes, bytes, content and mtime remain unchanged');
  assert.equal(oracle.sessionMetadata(join(fixtureHome, 'projects')).length, 6);
});
