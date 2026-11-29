import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, fixtureHome } from './helpers.js';
import * as fs from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import * as oracle from './oracle.js';
import { scanSessions } from '../lib/claude/sessions.js';
import { prepareSessionIndex } from '../lib/session-index.js';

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

function decode(text) {
  return text.replaceAll('&quot;', '"').replaceAll('&gt;', '>').replaceAll('&lt;', '<').replaceAll('&amp;', '&');
}

function htmlRows(html) {
  return [...html.matchAll(/<tr>\s*<td class="id" data-label="Session">([^<]*)<\/td>\s*<td data-label="Project"><div class="project">([^<]*)<\/div><div class="project-path">Derived path: ([^<]*)<\/div><\/td>\s*<td class="num" data-label="Bytes">(\d+)<\/td>\s*<td data-label="Modified"><time datetime="([^"]+)">([^<]*)<\/time>/g)]
    .map(m => ({ sessionId: decode(m[1]), projectName: decode(m[2]), derivedPath: decode(m[3]),
      sizeBytes: Number(m[4]), mtimeMs: Date.parse(m[5]), utc: m[6] }));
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
  const order = records => [...records].sort((a, b) =>
    JSON.stringify([a.projectName, a.sessionId]) < JSON.stringify([b.projectName, b.sessionId]) ? -1 : 1);
  assert.deepEqual(order(scanSessions(root, operations).sessions), order(expected));
  for (const limit of [[], ['1'], ['1000']]) prepareSessionIndex(scanSessions(root, operations), limit);
  assert.deepEqual(forbidden, [], 'zero attempted reads of content or writes to the source');
  assert.ok(calls.length > expected.length);
  const srv = await startServer();
  t.after(() => srv.close());
  const sorted = [...expected].sort((a, b) => b.mtimeMs - a.mtimeMs
    || (a.projectName < b.projectName ? -1 : a.projectName > b.projectName ? 1 : 0)
    || (a.sessionId < b.sessionId ? -1 : a.sessionId > b.sessionId ? 1 : 0));
  for (const limit of [1, 1000]) {
    const html = await srv.text('/?limit=' + limit);
    const actual = htmlRows(html);
    assert.deepEqual(actual.map(({ utc, ...row }) => row), sorted.slice(0, limit).map(row => ({
      ...row, mtimeMs: Math.floor(row.mtimeMs / 1000) * 1000, derivedPath: row.projectName.replaceAll('-', '/'),
    })));
    for (const row of actual) assert.match(row.utc, /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d UTC$/);
    assert.match(html, /default-src 'none'; style-src 'self'; script-src 'self'; connect-src 'self'; img-src 'self' data:/);
    assert.doesNotMatch(html, /SYNTHETIC_PRIVATE_MARKER|<img|onerror="evil/);
    assert.equal((html.match(/<script /g) || []).length, 1, 'only the existing theme script');
  }
  assert.deepEqual(snapshot(home), before, 'source names, modes, bytes, content and mtime remain unchanged');
  assert.equal(oracle.sessionMetadata(join(fixtureHome, 'projects')).length, 6);
});
