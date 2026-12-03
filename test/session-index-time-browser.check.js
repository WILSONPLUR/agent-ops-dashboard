// Optional real-browser boundary acceptance using an externally installed Playwright and isolated Chrome.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { syncBuiltinESMExports } from 'node:module';
import { startServer } from './helpers.js';

test('AC-09: exact recent boundaries and stale marker in a real browser', async () => {
  assert.ok(process.env.PLAYWRIGHT_MODULE, 'Set PLAYWRIGHT_MODULE to an existing Playwright module');
  const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
  const home = fs.mkdtempSync(join(tmpdir(), 'codex-time-browser-'));
  const previous = [process.env.CLAUDE_HOME, process.env.CODEX_HOME];
  const originalNow = Date.now;
  const originalReaddir = fs.readdirSync;
  const fixed = 1700000000000;
  let nowMs = fixed;
  let browser; let srv;
  try {
    process.env.CLAUDE_HOME = join(home, 'claude');
    process.env.CODEX_HOME = join(home, 'codex');
    const project = join(process.env.CLAUDE_HOME, 'projects', '-synthetic-');
    fs.mkdirSync(project, { recursive: true });
    fs.mkdirSync(join(process.env.CODEX_HOME, 'sessions'), { recursive: true });
    for (const [id, deltaMs] of [[0, 0], [60, -60000], [61, -61000], [90, 1000]]) {
      const file = join(project, `session-${id}.jsonl`);
      fs.writeFileSync(file, 'synthetic\n');
      fs.utimesSync(file, (fixed + deltaMs) / 1000, (fixed + deltaMs) / 1000);
    }
    Date.now = () => nowMs;
    try { srv = await startServer(); } finally { Date.now = originalNow; }
    browser = await chromium.launch({ headless: true,
      ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {}) });
    const context = await browser.newContext();
    const external = [];
    const pageErrors = [];
    await context.route('**/*', route => {
      if (new URL(route.request().url()).origin !== srv.base) {
        external.push(route.request().url());
        return route.abort();
      }
      return route.continue();
    });
    const page = await context.newPage();
    page.on('pageerror', error => pageErrors.push(error.message));
    await page.goto(srv.base + '/?source=claude&limit=10');
    const status = async id => page.locator('tbody tr').filter({ hasText: `session-${id}` })
      .locator('[data-label="Status"]').textContent();
    assert.match(await status(0), /Recently modified/);
    assert.match(await status(60), /Recently modified/);
    assert.doesNotMatch(await status(61), /Recently modified/);
    assert.doesNotMatch(await status(90), /Recently modified/);
    fs.readdirSync = (path, ...args) => {
      if (path === join(process.env.CLAUDE_HOME, 'projects')) throw new Error('synthetic denied');
      return originalReaddir(path, ...args);
    };
    syncBuiltinESMExports();
    await page.waitForFunction(() => document.querySelector('#session-index-result')?.textContent.includes('Unavailable: check access'), null, { timeout: 5000 });
    assert.match(await status(0), /Stale; Recently modified/);
    fs.readdirSync = originalReaddir;
    syncBuiltinESMExports();
    nowMs = fixed + 60001;
    await page.waitForFunction(() => {
      const row = [...document.querySelectorAll('tbody tr')].find(element => element.textContent.includes('session-0'));
      return row && !row.querySelector('[data-label="Status"]')?.textContent.includes('Recently modified');
    }, null, { timeout: 5000 });
    assert.doesNotMatch(await status(0), /Recently modified/);
    assert.deepEqual(external, []);
    assert.deepEqual(pageErrors, []);
    console.log(JSON.stringify({ browser: browser.version(), boundaryMs: [0, 60000, 61000, -1000],
      staleRecent: true, expiredOnNextPoll: true, externalRequests: external.length, pageErrors: pageErrors.length }));
  } finally {
    Date.now = originalNow;
    fs.readdirSync = originalReaddir;
    syncBuiltinESMExports();
    if (browser) await browser.close();
    if (srv) await srv.close();
    for (const [i, name] of ['CLAUDE_HOME', 'CODEX_HOME'].entries()) {
      if (previous[i] === undefined) delete process.env[name]; else process.env[name] = previous[i];
    }
    fs.rmSync(home, { recursive: true, force: true });
  }
});
