import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { setTimeout as delay } from 'node:timers/promises';
import { startServer } from './helpers.js';

// Optional native Safari acceptance; requires Safari Develop > Allow Remote Automation.
const home = fs.mkdtempSync(join(tmpdir(), 'codex-safari-native-'));
const previous = [process.env.CLAUDE_HOME, process.env.CODEX_HOME];
process.env.CLAUDE_HOME = join(home, 'claude');
process.env.CODEX_HOME = join(home, 'codex');
const project = join(process.env.CLAUDE_HOME, 'projects', '-synthetic-');
fs.mkdirSync(project, { recursive: true });
fs.mkdirSync(join(process.env.CODEX_HOME, 'sessions'), { recursive: true });
let server; let driver; let sessionId; let port;
async function freePort() {
  const listener = net.createServer();
  await new Promise(resolve => listener.listen(0, '127.0.0.1', resolve));
  const number = listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  return number;
}
async function command(method, path, body) {
  const response = await fetch(`http://127.0.0.1:${port}${path}`, {
    method, headers: body === undefined ? {} : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(15000),
  });
  const json = await response.json();
  if (!response.ok || json.value?.error) throw new Error(JSON.stringify({ status: response.status, value: json.value }));
  return json.value;
}
async function execute(script) { return command('POST', `/session/${sessionId}/execute/sync`, { script, args: [] }); }
try {
  server = await startServer();
  port = await freePort();
  driver = spawn('/usr/bin/safaridriver', ['-p', String(port)], { stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try { await command('GET', '/status'); break; } catch { await delay(100); }
  }
  const session = await command('POST', '/session', {
    capabilities: { alwaysMatch: { browserName: 'safari' } },
  });
  sessionId = session.sessionId;
  await command('POST', `/session/${sessionId}/url`, { url: server.base + '/?source=claude&limit=50' });
  const target = await command('GET', `/session/${sessionId}/window`);
  await execute(`window.__nativeProbe = { events: [], fetches: [], rowAt: null,
      targetId: 'session-900', holdNext: false, release: null, pendingFetches: 0 };
    document.addEventListener('visibilitychange', () =>
      window.__nativeProbe.events.push({ state: document.visibilityState, at: performance.now() }));
    new MutationObserver(() => {
      if (window.__nativeProbe.rowAt === null &&
        [...document.querySelectorAll('[data-label="Session ID"]')].some(cell =>
          cell.textContent === window.__nativeProbe.targetId))
        window.__nativeProbe.rowAt = performance.now();
    }).observe(document.body, { childList: true, subtree: true });
    const originalFetch = window.fetch.bind(window);
    window.fetch = (...args) => {
      const probe = window.__nativeProbe;
      probe.fetches.push({ state: document.visibilityState, at: performance.now() });
      if (probe.holdNext) {
        probe.holdNext = false;
        probe.pendingFetches++;
        return new Promise(resolve => { probe.release = () => resolve(originalFetch(...args)); })
          .finally(() => { probe.pendingFetches--; });
      }
      probe.pendingFetches++;
      return originalFetch(...args).finally(() => { probe.pendingFetches--; });
    };
    return document.visibilityState;`);
  const initial = await execute('return document.visibilityState');
  assert.equal(initial, 'visible', 'target page must initially be visible');
  const traces = [];
  for (const [index, activeAtHide] of [false, true].entries()) {
    const targetId = `session-${900 + index}`;
    await execute(`window.__nativeProbe.events = [];
      window.__nativeProbe.fetches = [];
      window.__nativeProbe.rowAt = null;
      window.__nativeProbe.targetId = '${targetId}';
      window.__nativeProbe.holdNext = ${activeAtHide};
      window.__nativeProbe.release = null;`);
    if (activeAtHide) {
      const start = performance.now();
      while (performance.now() - start < 5000) {
        if (await execute('return window.__nativeProbe.release !== null')) break;
        await delay(50);
      }
      assert.equal(await execute('return window.__nativeProbe.release !== null'), true,
        'no active request before hiding');
    } else {
      const start = performance.now();
      while (performance.now() - start < 5000 &&
        await execute('return window.__nativeProbe.pendingFetches > 0')) await delay(50);
      assert.equal(await execute('return window.__nativeProbe.pendingFetches'), 0,
        'unexpected active request before the idle hidden case');
    }
    const created = await command('POST', `/session/${sessionId}/window/new`, { type: 'tab' });
    await command('POST', `/session/${sessionId}/window`, { handle: created.handle });
    await command('POST', `/session/${sessionId}/url`, { url: 'about:blank' });
    const hiddenAt = performance.now();
    await delay(10000);
    const file = join(project, `${targetId}.jsonl`);
    fs.writeFileSync(file, 'synthetic\n');
    fs.utimesSync(file, Date.now() / 1000, Date.now() / 1000);
    await command('POST', `/session/${sessionId}/window`, { handle: target });
    const returnedAt = performance.now();
    let appeared = false;
    while (performance.now() - returnedAt < 5000) {
      appeared = await execute(`return [...document.querySelectorAll('[data-label="Session ID"]')]
        .some(cell => cell.textContent === '${targetId}')`);
      if (appeared) break;
      await delay(50);
    }
    const trace = await execute(`return { state: document.visibilityState,
      events: window.__nativeProbe.events, fetches: window.__nativeProbe.fetches,
      rowAt: window.__nativeProbe.rowAt }`);
    assert.ok(trace.events.some(event => event.state === 'hidden'), 'no native hidden event');
    const nativeHiddenAt = trace.events.find(event => event.state === 'hidden')?.at;
    const visibleAt = trace.events.findLast(event => event.state === 'visible')?.at;
    assert.ok(visibleAt !== undefined, 'no native visible return event');
    assert.equal(trace.state, 'visible');
    assert.ok(visibleAt - nativeHiddenAt >= 10000, 'native hidden phase was shorter than ten seconds');
    assert.equal(trace.fetches.filter(call => call.state === 'hidden').length, 0,
      'request started while hidden');
    assert.equal(appeared, true, 'new session did not appear within five seconds of return');
    assert.ok(trace.rowAt !== null && trace.rowAt - visibleAt <= 5000,
      'browser event-to-row time exceeded five seconds');
    assert.ok(performance.now() - hiddenAt >= 10000, 'hidden phase was shorter than ten seconds');
    traces.push({ activeAtHide, events: trace.events, fetchesWhileHidden: 0,
      returnToRowMs: trace.rowAt - visibleAt, sessionAppeared: appeared });
    if (activeAtHide) await execute('window.__nativeProbe.release()');
  }
  console.log(JSON.stringify(traces));
} finally {
  if (sessionId) { try { await command('DELETE', `/session/${sessionId}`); } catch { /* Close best effort. */ } }
  if (driver) driver.kill('SIGTERM');
  if (server) await server.close();
  for (const [i, name] of ['CLAUDE_HOME', 'CODEX_HOME'].entries()) {
    if (previous[i] === undefined) delete process.env[name]; else process.env[name] = previous[i];
  }
  fs.rmSync(home, { recursive: true, force: true });
}
