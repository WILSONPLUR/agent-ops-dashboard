// Standalone latency check using disposable synthetic metadata, never a personal home.
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, utimesSync, rmSync } from 'node:fs';
import { tmpdir, cpus, type, release, arch } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { sessionMetadata, sessionRows } from '../test/oracle.js';
import { observeRuntime } from '../test/runtime-guard.js';

const home = mkdtempSync(join(tmpdir(), 'session-index-benchmark-'));
const previousHome = process.env.CLAUDE_HOME;
let server;
try {
  for (let project = 0; project < 10; project++) {
    const directory = join(home, 'projects', `-synthetic-project-${project}`);
    mkdirSync(directory, { recursive: true });
    for (let session = 0; session < 100; session++) {
      const path = join(directory, `session-${session}.jsonl`);
      writeFileSync(path, 'synthetic');
      utimesSync(path, 1700000000 + session, 1700000000 + session);
    }
  }
  process.env.CLAUDE_HOME = home;
  const { app } = await import('../server.js');
  server = await new Promise((resolve, reject) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
    listener.once('error', reject);
  });
  const url = `http://127.0.0.1:${server.address().port}/?limit=1000`;
  const durationsMs = [];
  const environment = { cpu: cpus()[0]?.model, os: `${type()} ${release()}`, arch: arch(), node: process.version };
  const runStart = performance.now();
  let runEnd;
  for (let request = 0; request < 30; request++) {
    const start = performance.now();
    const response = await fetch(url);
    const html = await response.text();
    durationsMs.push(performance.now() - start);
    runEnd = performance.now();
    assert.equal(response.status, 200);
    assert.equal((html.match(/data-label="Session"/g) || []).length, 1000);
    assert.match(html, /Showing 1000 of 1000 available sessions/);
  }
  const elapsedMs = runEnd - runStart;
  const p95Ms = [...durationsMs].sort((a, b) => a - b)[28];
  // Functional/privacy assertions accompany the maximum response outside timing.
  const expected = sessionMetadata(join(home, 'projects')).sort((a, b) => b.mtimeMs - a.mtimeMs
    || (a.projectName < b.projectName ? -1 : a.projectName > b.projectName ? 1 : 0)
    || (a.sessionId < b.sessionId ? -1 : a.sessionId > b.sessionId ? 1 : 0));
  const guard = observeRuntime(home, url);
  let html;
  try {
    html = await (await fetch(url)).text();
  } finally {
    guard.restore();
  }
  assert.deepEqual(sessionRows(html).map(({ utc, ...row }) => row), expected.map(row => ({
    ...row, derivedPath: row.projectName.replaceAll('-', '/'),
  })));
  assert.equal(sessionRows(html).length, 1000);
  assert.ok(guard.events.metadata.length >= 1000);
  assert.deepEqual(guard.events.forbiddenFiles, []);
  assert.deepEqual(guard.events.externalNetwork, []);
  assert.deepEqual(guard.events.logs, []);
  console.log(JSON.stringify({
    environment,
    projects: 10, sessions: 1000, rowsPerResponse: 1000, requests: 30,
    elapsedMs, requestsPerSecond: 30000 / elapsedMs, maximumResponseChecks: true,
    durationsMs, p95Ms, thresholdMs: 500, passed: p95Ms <= 500,
  }, null, 2));
  assert.ok(p95Ms <= 500, `p95 ${p95Ms} ms exceeds 500 ms`);
} finally {
  if (server) await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  if (previousHome === undefined) delete process.env.CLAUDE_HOME;
  else process.env.CLAUDE_HOME = previousHome;
  rmSync(home, { recursive: true, force: true });
}
