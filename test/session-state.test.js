import { test } from 'node:test';
import assert from 'node:assert/strict';

const row = (sourceId, sessionId, mtimeMs = 10) => ({ sourceId, sessionId,
  projectPath: '/synthetic', projectPathKind: sourceId === 'codex' ? 'cwd' : 'derived',
  sizeBytes: 20, mtimeMs });
const report = (sessions = [], complete = true, overrides = {}) => ({ sessions,
  rootState: 'available', complete, skippedFiles: complete ? 0 : 1,
  skippedDirectories: 0, ...overrides });

test('AC-08/14/15: full, partial, unavailable and recovery transitions preserve row times', async () => {
  const { createSessionState } = await import('../lib/session-state.js');
  let time = 100;
  let current = report([row('claude', 'a'), row('claude', 'b')]);
  const source = { id: 'claude', label: 'Claude Code', home: () => '/home-a',
    scanSessions: () => current };
  const state = createSessionState({ sources: [source], now: () => time, runId: 'run-one' });
  const first = state.refresh();
  assert.equal(first.revision, 1);
  assert.equal(first.runId, 'run-one');
  assert.deepEqual(first.sessions.map(s => [s.sessionId, s.verifiedAtMs, s.stale]),
    [['a', 100, false], ['b', 100, false]]);
  time = 200;
  current = report([row('claude', 'a', 20), row('claude', 'c')], false);
  const partial = state.refresh();
  assert.deepEqual(partial.sessions.map(s => [s.sessionId, s.verifiedAtMs, s.stale]),
    [['a', 200, false], ['b', 100, true], ['c', 200, false]]);
  assert.equal(partial.sources[0].lastCompleteAtMs, 100);
  assert.equal(partial.sources[0].skippedFiles, 1);
  time = 300;
  current = { ...report([], false), rootState: 'unavailable', skippedFiles: 0 };
  const failed = state.refresh();
  assert.equal(failed.sources[0].attemptedAtMs, 300);
  assert.equal(failed.sources[0].lastCompleteAtMs, 100);
  assert.ok(failed.sessions.every(session => session.stale));
  assert.equal(failed.sessions.find(s => s.sessionId === 'a').verifiedAtMs, 200);
  time = 400;
  current = report([]);
  const empty = state.refresh();
  assert.deepEqual(empty.sessions, []);
  assert.equal(empty.sources[0].lastCompleteAtMs, 400);
  assert.equal(empty.sources[0].knownCount, 0);
  assert.equal(first.sessions[0].stale, false);
  assert.equal(partial.sessions[1].verifiedAtMs, 100);
});

test('AC-02/12/13: independent sources, failures and home A-B-A never share snapshots', async () => {
  const { createSessionState } = await import('../lib/session-state.js');
  let home = '/a';
  let fail = false;
  const sources = [
    { id: 'claude', label: 'Claude', home: () => home,
      scanSessions: () => fail ? (() => { throw new Error('PRIVATE_FAILURE'); })()
        : report([row('claude', 'same')]) },
    { id: 'codex', label: 'Codex', home: () => '/codex',
      scanSessions: () => report([row('codex', 'same')]) },
  ];
  const state = createSessionState({ sources, now: () => 10, runId: 'run-two' });
  assert.equal(state.refresh().sessions.length, 2);
  fail = true;
  const failed = state.refresh();
  assert.equal(failed.sessions.length, 2);
  assert.equal(failed.sessions.find(s => s.sourceId === 'claude').stale, true);
  assert.equal(failed.sessions.find(s => s.sourceId === 'codex').stale, false);
  assert.doesNotMatch(JSON.stringify(failed), /PRIVATE_FAILURE|\/codex|\/a/);
  home = '/b';
  assert.equal(state.refresh().sessions.filter(s => s.sourceId === 'claude').length, 0);
  home = '/a';
  assert.equal(state.refresh().sessions.filter(s => s.sourceId === 'claude').length, 0);
  fail = false;
  assert.equal(state.refresh().sessions.length, 2);
});

test('AC-13/15: invalid selection leaves sources unscanned and versions stay monotonic', async () => {
  const { createSessionState } = await import('../lib/session-state.js');
  let scans = 0;
  const source = { id: 'claude', label: 'Claude', home: () => '/x',
    scanSessions: () => { scans++; return report([]); } };
  const state = createSessionState({ sources: [source], now: () => 50, runId: 'first' });
  const invalid = state.refresh(false);
  assert.equal(scans, 0);
  assert.equal(invalid.revision, 1);
  assert.equal(invalid.sources[0].rootState, null);
  assert.equal(invalid.sources[0].attemptedAtMs, null);
  const valid = state.refresh();
  assert.equal(scans, 1);
  assert.equal(valid.revision, 2);
  assert.equal(valid.sources[0].complete, true);
  assert.equal(createSessionState({ sources: [source], now: () => 50, runId: 'second' })
    .refresh(false).runId, 'second');
});
