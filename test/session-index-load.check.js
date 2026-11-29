import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { repoRoot } from './helpers.js';

test('load report includes full-run elapsed time, frequency and maximum-response checks', () => {
  const result = spawnSync(process.execPath, ['scripts/check-session-index.mjs'], {
    cwd: repoRoot, encoding: 'utf8', timeout: 30000,
  });
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.ok(report.elapsedMs > 0, 'report.elapsedMs must cover the complete 30-response run');
  assert.ok(report.elapsedMs >= report.durationsMs.reduce((sum, value) => sum + value, 0));
  assert.equal(report.requestsPerSecond, report.requests * 1000 / report.elapsedMs);
  assert.equal(report.durationsMs.length, 30);
  assert.equal(report.p95Ms, [...report.durationsMs].sort((a, b) => a - b)[28]);
  assert.equal(report.maximumResponseChecks, true);
});
