import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { codexFixtureHome } from './helpers.js';

const id = 'aaaaaaaa-1111-4111-8111-111111111111';
const alt = '11111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

function tree(t) {
  const root = fs.mkdtempSync(join(tmpdir(), 'codex-scan-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const day = join(root, 'sessions', '2026', '11', '30');
  fs.mkdirSync(day, { recursive: true });
  function add(name, cwd, source = 'cli', mtime = 1700000000) {
    const path = join(day, name);
    fs.writeFileSync(path, `${JSON.stringify({ type: 'session_meta', payload: { id, cwd, source } })}\nPRIVATE_TAIL`);
    fs.utimesSync(path, mtime, mtime);
    return path;
  }
  return { root, day, add };
}

test('AC-01/02/03/14: fixture scan collapses app alternatives and excludes service records', async () => {
  const { scanCodexSessions } = await import('../lib/codex/sessions.js');
  const report = scanCodexSessions(codexFixtureHome);
  assert.equal(report.rootState, 'available');
  assert.equal(report.complete, false);
  assert.equal(report.skippedFiles, 1);
  assert.equal(report.skippedDirectories, 0);
  assert.deepEqual(report.sessions.map(row => row.sessionId).sort(),
    ['aaaaaaaa-1111-4111-8111-111111111111', 'bbbbbbbb-2222-4222-8222-222222222222']);
  const app = report.sessions.find(row => row.sessionId.startsWith('bbbb'));
  assert.equal(app.projectPath, '/demo/codex/app-newer');
  assert.equal(app.projectPathKind, 'cwd');
  assert.equal(app.sourceId, 'codex');
  assert.equal(app.mtimeMs, Date.parse('2026-11-30T12:02:00.000Z'));
  assert.equal(Object.keys(app).length, 6);
});

test('AC-02/14: newest verified file wins and equal mtime uses smallest relative path', async (t) => {
  const { scanCodexSessions } = await import('../lib/codex/sessions.js');
  const { root, add } = tree(t);
  const older = add(`rollout-2026-11-30T12-00-00-${id}.jsonl`, '/older', 'cli', 1700000000);
  const newer = add(`rollout-2026-11-30T12-00-01-${id}_${alt}.jsonl`, '/newer', 'vscode', 1700000010);
  assert.equal(scanCodexSessions(root).sessions[0].projectPath, '/newer');
  const denied = { ...fs, openSync(path, flags) {
    if (path === newer) throw new Error('private denied path');
    return fs.openSync(path, flags);
  } };
  const partial = scanCodexSessions(root, denied);
  assert.equal(partial.sessions[0].projectPath, '/older');
  assert.equal(partial.sessions[0].sizeBytes, fs.statSync(older).size);
  assert.equal(partial.skippedFiles, 1);
  assert.equal(partial.complete, false);
  fs.utimesSync(older, 1700000010, 1700000010);
  assert.equal(scanCodexSessions(root).sessions[0].projectPath, '/older');
});

test('AC-13/14/16: root states and a denied day preserve available rows', async (t) => {
  const { scanCodexSessions } = await import('../lib/codex/sessions.js');
  const { root, day, add } = tree(t);
  assert.equal(scanCodexSessions(join(root, 'absent')).rootState, 'missing');
  assert.equal(scanCodexSessions(root).complete, true);
  add(`rollout-2026-11-30T12-00-00-${id}.jsonl`, '/good');
  const second = join(root, 'sessions', '2026', '12', '01');
  fs.mkdirSync(second, { recursive: true });
  fs.writeFileSync(join(second, `rollout-2026-12-01T12-00-00-${id}.jsonl`), 'invalid\n');
  const denied = { ...fs, readdirSync(path, options) {
    if (path === second) throw new Error('private denial');
    return fs.readdirSync(path, options);
  } };
  const report = scanCodexSessions(root, denied);
  assert.equal(report.sessions.length, 1);
  assert.equal(report.skippedDirectories, 1);
  assert.equal(report.skippedFiles, 0);
  assert.equal(report.complete, false);
  assert.equal(report.sessions[0].projectPath, '/good');
  assert.ok(fs.existsSync(day));
});
