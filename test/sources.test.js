import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixtureHome } from './helpers.js';

test('AC-12/13: registry exposes a synchronous scan contract but only public descriptors', async () => {
  const { claude } = await import('../lib/claude/index.js');
  const { listSources, registerSource, getSource } = await import('../lib/sources.js');
  assert.throws(() => registerSource({ id: 'broken', label: 'Broken', home() {} }), /scanSessions/);
  assert.equal(getSource('claude'), claude);
  assert.deepEqual(listSources().find(source => source.id === 'claude'), { id: 'claude', label: 'Claude Code' });
  assert.equal(claude.home(), fixtureHome);
  const report = claude.scanSessions();
  assert.deepEqual(Object.keys(report).sort(),
    ['complete', 'rootState', 'sessions', 'skippedDirectories', 'skippedFiles']);
  assert.equal(report.complete, true);
  assert.equal(report.rootState, 'available');
  assert.ok(report.sessions.length > 0);
  for (const session of report.sessions) {
    assert.deepEqual(Object.keys(session).sort(),
      ['mtimeMs', 'projectPath', 'projectPathKind', 'sessionId', 'sizeBytes', 'sourceId']);
    assert.equal(session.sourceId, 'claude');
    assert.equal(session.projectPathKind, 'derived');
  }
});

test('AC-01: Codex CLI and app share one registered source descriptor', async () => {
  const { codex, codexHome } = await import('../lib/codex/index.js');
  const { listSources, getSource } = await import('../lib/sources.js');
  assert.equal(getSource('codex'), codex);
  assert.equal(codex.home(), codexHome());
  assert.deepEqual(listSources().filter(source => source.id === 'codex'),
    [{ id: 'codex', label: 'Codex' }]);
});
