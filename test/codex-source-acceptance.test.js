import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { startServer } from './helpers.js';
import { scanCodexSessions } from '../lib/codex/sessions.js';
import { readSessionMeta } from '../lib/codex/session-meta.js';
import { createSessionState } from '../lib/session-state.js';
import { projectSessionIndex } from '../lib/session-index.js';
import { renderIndexResult } from '../views/session-index.js';
import { observeRuntime } from './runtime-guard.js';
import { codexExpected } from './oracle.js';

const id = 'aaaaaaaa-1111-4111-8111-111111111111';
function fixture(t, source = 'cli') {
  const home = fs.mkdtempSync(join(tmpdir(), 'codex-acceptance-'));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const day = join(home, 'sessions', '2026', '11', '30');
  fs.mkdirSync(day, { recursive: true });
  const file = join(day, `rollout-2026-11-30T12-00-00-${id}.jsonl`);
  const first = JSON.stringify({ type: 'session_meta', payload: { id, cwd: '/synthetic/<img onerror="bad()">',
    source, instructions: 'PRIVATE_HEADER' } }) + '\n';
  fs.writeFileSync(file, first + 'PRIVATE_TAIL'.repeat(10000));
  return { home, file, day, first };
}

test('AC-17: neither supported format reads a single byte after its first LF', t => {
  for (const source of ['cli', 'vscode']) {
    const f = fixture(t, source);
    const ranges = [];
    const ops = { ...fs, readSync(fd, buffer, offset, length, position) {
      const count = fs.readSync(fd, buffer, offset, length, position);
      ranges.push([position, count]);
      return count;
    } };
    assert.equal(readSessionMeta(f.file, f.home, ops).kind, 'session');
    assert.equal(ranges.reduce((n, [, count]) => n + count, 0), Buffer.byteLength(f.first));
    assert.ok(ranges.every(([position, count]) => position + count <= Buffer.byteLength(f.first)));
  }
});

test('AC-14/15/16: injected filesystem failures preserve stale data, then recover to full empty', t => {
  const f = fixture(t);
  let fault = '';
  const ops = { ...fs,
    readdirSync(path, ...args) {
      if ((fault === 'root' && path === join(f.home, 'sessions')) || (fault === 'day' && path === f.day)) throw new Error('PRIVATE_ERROR');
      return fs.readdirSync(path, ...args);
    },
    openSync(path, ...args) { if (fault === 'file') throw new Error('PRIVATE_ERROR'); return fs.openSync(path, ...args); },
  };
  const state = createSessionState({ sources: () => [{ id: 'codex', label: 'Codex', home: () => f.home,
    scanSessions: () => scanCodexSessions(f.home, ops) }] });
  const initial = state.refresh();
  assert.equal(initial.sessions.length, 1);
  for (fault of ['root', 'day', 'file']) {
    const partial = state.refresh();
    assert.equal(partial.sessions.length, 1, fault);
    assert.equal(partial.sessions[0].stale, true);
    assert.equal(partial.sessions[0].verifiedAtMs, initial.sessions[0].verifiedAtMs);
    const html = renderIndexResult(projectSessionIndex(partial));
    assert.doesNotMatch(html, /PRIVATE_|<img/);
    assert.match(html, /Completeness: not confirmed/);
  }
  fault = '';
  assert.equal(state.refresh().sessions[0].stale, false);
  fs.writeFileSync(f.file, 'bad\n');
  assert.equal(state.refresh().sessions[0].stale, true);
  fs.unlinkSync(f.file);
  const empty = state.refresh();
  assert.equal(empty.sessions.length, 0);
  assert.equal(empty.sources[0].complete, true);
});

test('AC-16: descriptor/ancestor substitution and IO failures never expose unverified rows', t => {
  const f = fixture(t);
  let reads = 0;
  const base = { ...fs, readSync(...args) { reads++; return fs.readSync(...args); } };
  for (const name of ['openSync', 'fstatSync', 'realpathSync', 'readSync']) {
    const ops = { ...base, [name]() { throw new Error('PRIVATE_ERROR'); } };
    assert.equal(readSessionMeta(f.file, f.home, ops).kind, 'skipped');
  }
  let checked = 0;
  const changed = { ...base, lstatSync(path) {
    const stat = fs.lstatSync(path);
    if (path === f.day && ++checked > 1) return { ...stat, isDirectory: () => false };
    return stat;
  } };
  reads = 0;
  assert.equal(readSessionMeta(f.file, f.home, changed).kind, 'skipped');
  assert.equal(reads, 0);
});

test('AC-17: both HTTP surfaces use bounded descriptors, never mutate or leak either home', async t => {
  const f = fixture(t, { custom: { secret: 'PRIVATE_SOURCE' } });
  const previous = process.env.CODEX_HOME;
  process.env.CODEX_HOME = f.home;
  t.after(() => { process.env.CODEX_HOME = previous; });
  const before = fs.readFileSync(f.file);
  const stat = fs.lstatSync(f.file);
  const srv = await startServer();
  t.after(() => srv.close());
  await new Promise(resolve => setImmediate(resolve));
  for (const path of ['/', '/fragments/session-index']) {
    const guard = observeRuntime(process.env.CLAUDE_HOME, srv.base, f.home);
    let html;
    try { html = await srv.text(path + '?source=codex&limit=1'); }
    finally { guard.restore(); }
    assert.deepEqual(guard.events.forbiddenFiles, []);
    assert.deepEqual(guard.events.externalNetwork, []);
    assert.deepEqual(guard.events.logs, []);
    assert.equal(guard.events.openDescriptors, 0);
    assert.ok(guard.events.reads.length > 0);
    assert.equal(guard.events.reads.reduce((n, r) => n + r.returned, 0), Buffer.byteLength(f.first));
    assert.doesNotMatch(html, /PRIVATE_|<img/);
    assert.match(html, new RegExp(id));
  }
  assert.deepEqual(fs.readFileSync(f.file), before);
  const after = fs.lstatSync(f.file);
  assert.deepEqual([after.mode, after.mtimeMs, after.size], [stat.mode, stat.mtimeMs, stat.size]);
});

test('AC-02: a metadata-only manifest independently verifies duplicate representatives', t => {
  const f = fixture(t);
  const alternate = f.file.replace('.jsonl', '_bbbbbbbb-1111-4111-8111-111111111111.jsonl');
  const cwd = '/synthetic/alternate';
  fs.writeFileSync(alternate, JSON.stringify({ type: 'session_meta', payload: { id: id.toUpperCase(), cwd, source: 'vscode' } }) + '\n');
  fs.utimesSync(f.file, 1700000000, 1700000000);
  fs.utimesSync(alternate, 1800000000, 1800000000);
  assert.deepEqual(scanCodexSessions(f.home).sessions, codexExpected([
    { path: f.file, id, cwd: '/synthetic/<img onerror="bad()">' }, { path: alternate, id, cwd },
  ]));
});

test('runtime guard denies descriptor bypass and reads after LF', t => {
  const f = fixture(t);
  const arbitrary = fs.openSync(f.file, 'r');
  const guard = observeRuntime(process.env.CLAUDE_HOME, 'http://127.0.0.1:12345', f.home);
  try {
    assert.throws(() => fs.readSync(arbitrary, Buffer.alloc(1), 0, 1, 0), /Forbidden/);
    assert.throws(() => fs.openSync(f.file, 'w'), /Forbidden/);
    const fd = fs.openSync(f.file, fs.constants.O_RDONLY);
    const buffer = Buffer.alloc(1);
    for (let i = 0; i < Buffer.byteLength(f.first); i++) fs.readSync(fd, buffer, 0, 1, i);
    assert.throws(() => fs.readSync(fd, buffer, 0, 1, Buffer.byteLength(f.first)), /Forbidden/);
    fs.closeSync(fd);
  } finally { guard.restore(); fs.closeSync(arbitrary); }
  assert.equal(guard.events.forbiddenFiles.length, 3);
  assert.equal(guard.events.openDescriptors, 0);
});
