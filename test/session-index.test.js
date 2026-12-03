import { test } from 'node:test';
import assert from 'node:assert/strict';

test('AC-05/06: limit accepts exactly one canonical integer in range, or defaults to 50', async () => {
  const { parseLimit } = await import('../lib/session-index.js');
  assert.deepEqual(parseLimit([]), { limit: 50, invalidLimit: false });
  for (const value of ['1', '50', '1000']) {
    assert.deepEqual(parseLimit([value]), { limit: Number(value), invalidLimit: false });
  }
  for (const values of [[''], ['0'], ['1001'], ['01'], ['+10'], ['10.0'], ['1e2'],
    [' 10'], ['10 '], ['10\n'], ['word'], ['-1'], ['١'], ['1', '1'], ['2', '3']]) {
    assert.deepEqual(parseLimit(values), { limit: 50, invalidLimit: true }, JSON.stringify(values));
  }
});

test('AC-03/04/05: global deterministic order precedes limit and preserves project identity', async () => {
  const { prepareSessionIndex, derivedPath } = await import('../lib/session-index.js');
  assert.equal(derivedPath('-work-my-app'), '/work/my/app');
  const sessions = [
    { projectName: 'z', sessionId: 'same', sizeBytes: 1, mtimeMs: 1 },
    { projectName: 'a', sessionId: 'z', sizeBytes: 2, mtimeMs: 10 },
    { projectName: 'a', sessionId: 'A', sizeBytes: 3, mtimeMs: 10 },
    { projectName: 'A', sessionId: 'same', sizeBytes: 4, mtimeMs: 10 },
    { projectName: '-work-a', sessionId: 'same', sizeBytes: 5, mtimeMs: 20 },
    { projectName: '/work/a', sessionId: 'same', sizeBytes: 6, mtimeMs: 20 },
  ];
  const original = structuredClone(sessions);
  const report = { sessions, rootState: 'available', skippedProjects: 2, skippedFiles: 3 };
  const page = prepareSessionIndex(report, ['3']);
  assert.equal(page.total, 6);
  assert.equal(page.limit, 3);
  assert.equal(page.skippedProjects, 2);
  assert.equal(page.skippedFiles, 3);
  assert.deepEqual(page.sessions.map(s => [s.projectName, s.sessionId]),
    [['-work-a', 'same'], ['/work/a', 'same'], ['A', 'same']]);
  assert.equal(page.sessions[0].derivedPath, page.sessions[1].derivedPath);
  const full = prepareSessionIndex(report, ['1000']);
  assert.deepEqual(full.sessions.map(s => s.sizeBytes), [5, 6, 4, 3, 2, 1]);
  assert.deepEqual(prepareSessionIndex({ ...report, sessions: [...sessions].reverse() }, ['1000']), full);
  assert.deepEqual(sessions, original);
  assert.equal(prepareSessionIndex({ ...report, sessions: [] }, []).total, 0);
});

test('AC-05: omitted limit shows exactly the newest 50 of more available sessions', async () => {
  const { prepareSessionIndex } = await import('../lib/session-index.js');
  const sessions = Array.from({ length: 60 }, (_, i) => ({
    projectName: 'p', sessionId: String(i), sizeBytes: i, mtimeMs: i,
  }));
  const page = prepareSessionIndex({ sessions, rootState: 'available', skippedProjects: 0, skippedFiles: 0 }, []);
  assert.equal(page.total, 60);
  assert.equal(page.sessions.length, 50);
  assert.equal(page.sessions[0].sessionId, '59');
  assert.equal(page.sessions[49].sessionId, '10');
});
test('codex-source AC-04/05/07/09/14: selection, order, counts and recent boundaries', async () => {
  const { projectSessionIndex, parseSource } = await import('../lib/session-index.js');
  for (const values of [[], ['all'], ['claude'], ['codex']]) {
    assert.equal(parseSource(values).invalidSource, false);
  }
  for (const values of [[''], ['unknown'], ['codex', 'claude']]) {
    assert.deepEqual(parseSource(values), { selection: null, invalidSource: true });
  }
  const snapshot = { generatedAtMs: 100000, runId: 'run', revision: 1,
    sources: [{ sourceId: 'claude', complete: true }, { sourceId: 'codex', complete: false }],
    sessions: [
      { sourceId: 'codex', sessionId: 'a', mtimeMs: 100000, stale: true },
      { sourceId: 'claude', sessionId: 'a', mtimeMs: 100000 },
      { sourceId: 'claude', sessionId: 'old', mtimeMs: 40000 },
      { sourceId: 'claude', sessionId: 'older', mtimeMs: 39999 },
      { sourceId: 'claude', sessionId: 'future', mtimeMs: 100001 },
    ] };
  const all = projectSessionIndex(snapshot, [], ['2']);
  assert.deepEqual(all.sessions.map(s => s.sessionId), ['future', 'a']);
  assert.equal(all.sessions[1].sourceId, 'claude');
  assert.equal(all.total, 5);
  assert.equal(all.shown, 2);
  assert.equal(all.countsComplete, false);
  const claude = projectSessionIndex(snapshot, ['claude']);
  assert.equal(claude.total, 4);
  assert.equal(claude.sources.length, 2);
  assert.equal(claude.countsComplete, true);
  assert.deepEqual(Object.fromEntries(claude.sessions.map(s => [s.sessionId, s.recentlyModified])),
    { future: false, a: true, old: true, older: false });
  const invalid = projectSessionIndex(snapshot, ['bad']);
  assert.equal(invalid.total, null);
  assert.equal(invalid.shown, null);
  assert.deepEqual(invalid.sessions, []);
  assert.equal(snapshot.sessions[0].recentlyModified, undefined);
});
