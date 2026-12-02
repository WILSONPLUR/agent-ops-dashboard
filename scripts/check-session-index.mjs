// Full HTTP latency on disposable 500+500 synthetic sources; no personal home fallback.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import { tmpdir, cpus, type, release, arch } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { createHash } from 'node:crypto';
import { codexExpected, sessionMetadata, sessionRows } from '../test/oracle.js';
import { observeRuntime } from '../test/runtime-guard.js';

const home = fs.mkdtempSync(join(tmpdir(), 'codex-latency-'));
const previous = [process.env.CLAUDE_HOME, process.env.CODEX_HOME];
process.env.CLAUDE_HOME = join(home, 'claude');
process.env.CODEX_HOME = join(home, 'codex');
const manifest = []; const files = []; const headerBytes = [];
const tail = 'PRIVATE_SYNTHETIC_TAIL'.padEnd(65536, 'x');
let server;
function snapshot() {
  return files.map(path => { const stat = fs.lstatSync(path); return [path, stat.mode, stat.mtimeMs, stat.size,
    createHash('sha256').update(fs.readFileSync(path)).digest('hex')]; });
}
try {
  for (let i = 0; i < 500; i++) {
    const project = join(process.env.CLAUDE_HOME, 'projects', `-synthetic-project-${i % 10}`);
    fs.mkdirSync(project, { recursive: true });
    const claudeFile = join(project, `session-${i}.jsonl`);
    fs.writeFileSync(claudeFile, tail); files.push(claudeFile);
    const day = join(process.env.CODEX_HOME, 'sessions', '2026', '11', '30');
    fs.mkdirSync(day, { recursive: true });
    const id = `aaaaaaaa-1111-4111-8111-${String(i).padStart(12, '0')}`;
    const alternate = i % 2 ? '' : '_bbbbbbbb-1111-4111-8111-111111111111';
    const path = join(day, `rollout-2026-11-30T12-00-00-${id}${alternate}.jsonl`);
    const cwd = `/synthetic/project-${i % 10}`;
    const first = JSON.stringify({ timestamp: '2026-11-30T12:00:00Z', type: 'session_meta',
      payload: { id, cwd, source: i % 2 ? 'cli' : 'vscode', instructions: 'PRIVATE_HEADER',
        originator: 'synthetic', cli_version: 'fixture-only' } }) + '\n';
    headerBytes.push(Buffer.byteLength(first));
    fs.writeFileSync(path, first + tail); files.push(path); manifest.push({ path, id, cwd });
    for (const file of [path, claudeFile]) fs.utimesSync(file, 1700000000 + i, 1700000000 + i);
  }
  const before = snapshot();
  const { app } = await import('../server.js');
  server = await new Promise((resolve, reject) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener)); listener.once('error', reject);
  });
  const url = `http://127.0.0.1:${server.address().port}/?source=all&limit=1000`;
  const durationsMs = [];
  for (let request = 0; request < 30; request++) {
    const start = performance.now();
    const response = await fetch(url); const html = await response.text();
    durationsMs.push(performance.now() - start);
    assert.equal(response.status, 200);
    assert.equal((html.match(/data-label="Session ID"/g) || []).length, 1000);
    assert.match(html, /Found: 1000; shown: 1000/);
    assert.doesNotMatch(html, /PRIVATE_HEADER|PRIVATE_SYNTHETIC_TAIL/);
  }
  const expected = [...codexExpected(manifest), ...sessionMetadata(join(process.env.CLAUDE_HOME, 'projects')).map(row => ({
    sourceId: 'claude', sessionId: row.sessionId, projectPath: row.projectName.replaceAll('-', '/'),
    sizeBytes: row.sizeBytes, mtimeMs: row.mtimeMs,
  }))].sort((a, b) => b.mtimeMs - a.mtimeMs || (a.sourceId < b.sourceId ? -1 : a.sourceId > b.sourceId ? 1 : 0)
    || (a.sessionId < b.sessionId ? -1 : a.sessionId > b.sessionId ? 1 : 0));
  const guard = observeRuntime(process.env.CLAUDE_HOME, url, process.env.CODEX_HOME);
  let html;
  try { html = await (await fetch(url)).text(); } finally { guard.restore(); }
  assert.deepEqual(sessionRows(html).map(({ sessionId, derivedPath, sizeBytes, mtimeMs }) => ({ sessionId, projectPath: derivedPath, sizeBytes, mtimeMs })),
    expected.map(({ sessionId, projectPath, sizeBytes, mtimeMs }) => ({ sessionId, projectPath, sizeBytes, mtimeMs })));
  assert.deepEqual(guard.events.forbiddenFiles, []); assert.deepEqual(guard.events.externalNetwork, []); assert.deepEqual(guard.events.logs, []);
  assert.equal(guard.events.openDescriptors, 0);
  const readBytes = guard.events.reads.reduce((sum, read) => sum + read.returned, 0);
  assert.equal(readBytes, headerBytes.reduce((sum, count) => sum + count, 0));
  assert.deepEqual(snapshot(), before);
  const p95Ms = [...durationsMs].sort((a, b) => a - b)[28];
  console.log(JSON.stringify({ environment: { cpu: cpus()[0]?.model, os: `${type()} ${release()}`, arch: arch(), node: process.version },
    sessions: 1000, claude: 500, codex: 500, formats: { cli: 250, vscodeAlternate: 250 }, requests: 30, rowsPerResponse: 1000,
    headerBytes: { minimum: Math.min(...headerBytes), maximum: Math.max(...headerBytes), total: readBytes }, tailBytesPerFile: Buffer.byteLength(tail),
    firstReadMs: durationsMs[0], durationsMs, p95Ms, thresholdMs: 500, passed: p95Ms <= 500, sourceIntegrity: true, exactFirstLineReads: true }, null, 2));
  assert.ok(p95Ms <= 500, `p95 ${p95Ms} ms exceeds 500 ms`);
} finally {
  if (server) await new Promise(resolve => server.close(resolve));
  for (const [i, name] of ['CLAUDE_HOME', 'CODEX_HOME'].entries()) {
    if (previous[i] === undefined) delete process.env[name]; else process.env[name] = previous[i];
  }
  fs.rmSync(home, { recursive: true, force: true });
}
