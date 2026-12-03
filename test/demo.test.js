import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { join } from 'node:path';
import { repoRoot } from './helpers.js';

test('AC-17: demo overrides both homes and binds its documented loopback port', async () => {
  const demo = await import('../scripts/demo.mjs');
  const env = demo.demoEnvironment({ CLAUDE_HOME: '/poison-claude', CODEX_HOME: '/poison-codex' });
  assert.equal(env.CLAUDE_HOME, join(repoRoot, 'fixtures', 'claude-home'));
  assert.equal(env.CODEX_HOME, join(repoRoot, 'fixtures', 'codex-home'));
  assert.equal(env.PORT, '4180');
  const server = await demo.startDemo();
  try {
    await once(server, 'listening');
    assert.equal(server.address().address, '127.0.0.1');
    assert.equal(server.address().port, 4180);
    assert.equal((await fetch('http://127.0.0.1:4180/api/health')).status, 200);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
