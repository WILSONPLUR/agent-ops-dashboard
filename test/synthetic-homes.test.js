import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot } from './helpers.js';

test('AC-01/17: test plumbing replaces both inherited homes before app import', () => {
  const result = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', `
    process.env.CLAUDE_HOME = '/poison-claude';
    process.env.CODEX_HOME = '/poison-codex';
    const helpers = await import('./test/helpers.js');
    await import('./server.js');
    console.log(JSON.stringify({ claude: process.env.CLAUDE_HOME, codex: process.env.CODEX_HOME,
      fixture: helpers.fixtureHome, codexFixture: helpers.codexFixtureHome }));
  `], { cwd: repoRoot, encoding: 'utf8' }));
  assert.equal(result.claude, result.fixture);
  assert.equal(result.codex, result.codexFixture);
  assert.equal(result.codexFixture, join(repoRoot, 'fixtures', 'codex-home'));
});

test('AC-01/17: synthetic Codex homes contain both formats and repeatable pinned mtimes', () => {
  const sessions = join(repoRoot, 'fixtures', 'codex-home', 'sessions');
  const files = [];
  for (const year of readdirSync(sessions)) {
    for (const month of readdirSync(join(sessions, year))) {
      for (const day of readdirSync(join(sessions, year, month))) {
        for (const name of readdirSync(join(sessions, year, month, day))) {
          files.push(join(sessions, year, month, day, name));
        }
      }
    }
  }
  assert.ok(files.some(path => /rollout-.*_[0-9a-f-]+\.jsonl$/.test(path)), 'alternate app rollout');
  assert.ok(files.some(path => /rollout-.*-[0-9a-f-]+\.jsonl$/.test(path)), 'CLI rollout');
  execFileSync(process.execPath, ['scripts/pin-fixture-mtimes.mjs'], { cwd: repoRoot });
  const first = files.map(path => statSync(path).mtimeMs);
  execFileSync(process.execPath, ['scripts/pin-fixture-mtimes.mjs'], { cwd: repoRoot });
  assert.deepEqual(files.map(path => statSync(path).mtimeMs), first);
  assert.ok(new Set(first).size >= 2, 'distinct synthetic modification times');
});
