// Optional real-browser acceptance using an externally installed Playwright and isolated Chrome.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tmpdir, cpus, type, release, arch } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { syncBuiltinESMExports } from 'node:module';
import { startServer } from './helpers.js';

test('codex-source: real browser layout, no-JS, freshness, failures and version guards', async () => {
  assert.ok(process.env.PLAYWRIGHT_MODULE, 'Set PLAYWRIGHT_MODULE to an existing Playwright module');
  const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
  const home = fs.mkdtempSync(join(tmpdir(), 'codex-browser-'));
  const previous = [process.env.CLAUDE_HOME, process.env.CODEX_HOME];
  process.env.CLAUDE_HOME = join(home, 'claude'); process.env.CODEX_HOME = join(home, 'codex');
  const claudeDir = join(process.env.CLAUDE_HOME, 'projects', '-synthetic-' + 'long'.repeat(30));
  const codexDir = join(process.env.CODEX_HOME, 'sessions', '2026', '11', '30');
  fs.mkdirSync(claudeDir, { recursive: true }); fs.mkdirSync(codexDir, { recursive: true });
  const id = i => `aaaaaaaa-1111-4111-8111-${String(i).padStart(12, '0')}`;
  const cwd = '/synthetic/<img onerror="bad()">/' + 'long'.repeat(80);
  function journal(source, i, content = 'PRIVATE_TAIL') {
    const file = source === 'claude' ? join(claudeDir, `session-${i}.jsonl`) : join(codexDir, `rollout-2026-11-30T12-00-00-${id(i)}.jsonl`);
    fs.writeFileSync(file, source === 'claude' ? content : JSON.stringify({ type: 'session_meta', payload: { id: id(i), cwd, source: i % 2 ? 'cli' : 'vscode' } }) + '\n' + content);
    fs.utimesSync(file, 1700000000 + i, 1700000000 + i); return file;
  }
  for (let i = 0; i < 500; i++) { journal('claude', i); journal('codex', i); }
  let browser; let srv;
  const matrix = []; const timings = []; const faults = []; const external = [];
  const originalReaddir = fs.readdirSync;
  try {
    srv = await startServer();
    browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {}) });
    async function context(options = {}) {
      const ctx = await browser.newContext(options);
      await ctx.route('**/*', route => {
        if (new URL(route.request().url()).origin !== srv.base) { external.push(route.request().url()); return route.abort(); }
        return route.continue();
      }); return ctx;
    }
    async function page(ctx) { const p = await ctx.newPage(); p.on('pageerror', e => faults.push(e.message)); return p; }
    const result = p => p.locator('#session-index-result');
    const rows = p => p.locator('tbody tr');
    const ids = p => p.locator('[data-label="Session ID"]').allTextContents();
    async function until(fn, label) {
      const start = performance.now();
      while (!await fn()) { assert.ok(performance.now() - start < 5000, label + ' exceeded 5 seconds'); await new Promise(resolve => setTimeout(resolve, 50)); }
      timings.push({ label, ms: performance.now() - start });
    }
    for (const javaScriptEnabled of [true, false]) for (const width of [360, 1280]) for (const colorScheme of ['light', 'dark']) {
      const ctx = await context({ javaScriptEnabled, viewport: { width, height: 900 }, colorScheme });
      try {
        const p = await page(ctx); await p.goto(srv.base + '/?limit=1000');
        assert.equal(await rows(p).count(), 1000); assert.equal(await p.locator('thead th').count(), 7);
        assert.match(await result(p).textContent(), /Found: 1000; shown: 1000/);
        assert.equal(await p.locator('tbody img, [onerror], tbody script').count(), 0);
        assert.ok((await p.locator('[data-label="Project"]').allTextContents()).some(text => text.includes(cwd)));
        assert.doesNotMatch(await p.locator('body').textContent(), /PRIVATE_TAIL/);
        const geometry = await p.evaluate(() => ({ client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth,
          fit: [...document.querySelectorAll('tbody tr:first-child td')].every(el => el.scrollWidth <= el.clientWidth + 1), background: getComputedStyle(document.body).backgroundColor }));
        assert.ok(geometry.scroll <= geometry.client, JSON.stringify(geometry)); assert.equal(geometry.fit, true);
        assert.equal(geometry.background, colorScheme === 'dark' ? 'rgb(20, 24, 29)' : 'rgb(242, 244, 246)');
        await p.getByLabel('Source', { exact: true }).selectOption('codex'); await p.getByLabel('Rows', { exact: true }).fill('1');
        await p.getByRole('button', { name: 'Show', exact: true }).click();
        await until(async () => await result(p).getAttribute('data-selection') === 'codex' && await rows(p).count() === 1, 'selection');
        const saved = p.url(); await p.reload(); assert.equal(p.url(), saved);
        assert.equal(await p.getByLabel('Source', { exact: true }).inputValue(), 'codex');
        await p.getByRole('link', { name: 'Refresh', exact: true }).click();
        await until(async () => await rows(p).count() === 1, 'manual refresh');
        await p.goto(srv.base + '/?source=codex&limit=bad'); assert.match(await result(p).textContent(), /Using the default of 50/);
        await p.goto(srv.base + '/?source=unknown'); assert.equal(await result(p).getAttribute('data-invalid-source'), 'true');
        let requests = 0; p.on('request', req => { if (req.url().includes('/fragments/')) requests++; });
        await p.waitForTimeout(2100); assert.equal(requests, 0);
        matrix.push({ javaScriptEnabled, width, colorScheme, rows: 1000, ...geometry });
      } finally { await ctx.close(); }
    }
    const ctx = await context();
    try {
      const p = await page(ctx); await p.goto(srv.base + '/?limit=1000');
      await p.getByLabel('Rows', { exact: true }).focus(); await p.getByLabel('Rows', { exact: true }).fill('7');
      const revision = await result(p).getAttribute('data-revision');
      await until(async () => await result(p).getAttribute('data-revision') !== revision, 'poll');
      assert.equal(await p.getByLabel('Rows', { exact: true }).inputValue(), '7');
      assert.equal(await p.getByLabel('Rows', { exact: true }).evaluate(el => el === document.activeElement), true);
      for (const source of ['claude', 'codex']) {
        const file = journal(source, 900); fs.utimesSync(file, Date.now() / 1000, Date.now() / 1000);
        const expected = source === 'claude' ? 'session-900' : id(900);
        await until(async () => (await ids(p)).includes(expected), source + ' create');
        fs.appendFileSync(file, 'edited'); const size = fs.lstatSync(file).size;
        await until(async () => await rows(p).filter({ hasText: expected }).locator('[data-label="Bytes"]').textContent() === String(size), source + ' edit');
        if (source === 'codex') {
          fs.writeFileSync(file, 'bad\n'); await until(async () => (await rows(p).filter({ hasText: expected }).textContent()).includes('Stale'), 'partial stale');
          journal(source, 900); await until(async () => !(await rows(p).filter({ hasText: expected }).textContent()).includes('Stale'), 'repair');
        }
        fs.unlinkSync(file); await until(async () => !(await ids(p)).includes(expected), source + ' delete');
      }
      const before = await result(p).innerHTML();
      await p.route('**/fragments/**', route => route.fulfill({ status: 503, body: 'unavailable' }));
      await until(async () => await p.getByRole('status').isVisible(), 'transport failure'); assert.equal(await result(p).innerHTML(), before);
      await p.unroute('**/fragments/**'); await until(async () => !await p.getByRole('status').isVisible(), 'transport recovery');
      const versions = await p.evaluate(async () => {
        const { createFragmentGuard, parseFragment } = await import('/session-index.js');
        let root = document.querySelector('#session-index-result').cloneNode(true); let warning = false;
        const guard = createFragmentGuard({ getRoot: () => root, replaceRoot: next => { root = next; }, setWarning: value => { warning = value; }, parse: html => parseFragment(html, document) });
        const old = guard.capture(); guard.setView('codex', 1000); guard.setView('all', 1000);
        const response = html => ({ status: 200, contentType: 'text/html', html });
        const original = root.outerHTML; const oldRejected = !guard.accept(old, response(original)); const current = guard.capture();
        const restarted = root.cloneNode(true); restarted.dataset.runId = 'restart'; restarted.dataset.revision = '1';
        const restart = guard.accept(current, response(restarted.outerHTML)); const retired = !guard.accept(current, response(original));
        const acceptedRoot = root;
        const lower = restarted.cloneNode(true); lower.dataset.revision = '0'; const rejected = !guard.accept(current, response(lower.outerHTML));
        const blank = restarted.cloneNode(false); blank.dataset.revision = '2';
        const incomplete = !guard.accept(current, response(blank.outerHTML)) && root === acceptedRoot;
        const emptyCell = root.cloneNode(true); emptyCell.dataset.revision = '3';
        emptyCell.querySelector('tbody td').textContent = '';
        const emptyCellRejected = !guard.accept(current, response(emptyCell.outerHTML)) && root === acceptedRoot;
        const missingTime = root.cloneNode(true); missingTime.dataset.revision = '3';
        missingTime.querySelector('p.dim:last-child').remove();
        const missingTimeRejected = !guard.accept(current, response(missingTime.outerHTML)) && root === acceptedRoot;
        const missingFooterTime = root.cloneNode(true); missingFooterTime.dataset.revision = '3';
        missingFooterTime.querySelector('p.dim:last-child time').remove();
        const missingFooterTimeRejected = !guard.accept(current, response(missingFooterTime.outerHTML)) && root === acceptedRoot;
        const missingStatus = root.cloneNode(true); missingStatus.dataset.revision = '3';
        missingStatus.querySelector('div.sub p').remove();
        const missingStatusRejected = !guard.accept(current, response(missingStatus.outerHTML)) && root === acceptedRoot;
        const missingRowTime = root.cloneNode(true); missingRowTime.dataset.revision = '3';
        missingRowTime.querySelector('tbody [data-label="Modified"] time').remove();
        const missingRowTimeRejected = !guard.accept(current, response(missingRowTime.outerHTML)) && root === acceptedRoot;
        const missingStatusTime = root.cloneNode(true); missingStatusTime.dataset.revision = '3';
        missingStatusTime.querySelector('div.sub p:last-child time').remove();
        const missingStatusTimeRejected = !guard.accept(current, response(missingStatusTime.outerHTML)) && root === acceptedRoot;
        const unclosed = root.outerHTML.replace(/<\/section>$/, '');
        const unclosedRejected = !guard.accept(current, response(unclosed)) && root === acceptedRoot;
        const hostile = !guard.accept(current, response(original.replace('</section>', '<img src=x onerror="bad()"></section>')));
        return { oldRejected, restart, retired, rejected, incomplete, emptyCellRejected,
          missingTimeRejected, missingFooterTimeRejected, missingStatusRejected,
          missingRowTimeRejected, missingStatusTimeRejected, unclosedRejected, hostile, warning };
      });
      assert.deepEqual(versions, { oldRejected: true, restart: true, retired: true, rejected: true,
        incomplete: true, emptyCellRejected: true, missingTimeRejected: true,
        missingFooterTimeRejected: true, missingStatusRejected: true,
        missingRowTimeRejected: true, missingStatusTimeRejected: true,
        unclosedRejected: true, hostile: true, warning: true });
      fs.readdirSync = (path, ...args) => { if (path === join(process.env.CODEX_HOME, 'sessions')) throw new Error('synthetic denied'); return originalReaddir(path, ...args); }; syncBuiltinESMExports();
      await until(async () => (await result(p).textContent()).includes('Unavailable: check access'), 'root unavailable'); assert.equal(await rows(p).count(), 1000);
      fs.readdirSync = originalReaddir; syncBuiltinESMExports();
      await until(async () => !(await result(p).textContent()).includes('Unavailable: check access'), 'source recovery');
      const savedHome = process.env.CODEX_HOME;
      process.env.CODEX_HOME = join(home, 'missing');
      await until(async () => (await result(p).textContent()).includes('Missing: home'), 'missing');
      assert.equal(await rows(p).count(), 500);
      fs.mkdirSync(join(process.env.CODEX_HOME, 'sessions'), { recursive: true });
      await until(async () => (await result(p).textContent()).includes('Empty: fully checked'), 'empty');
      process.env.CODEX_HOME = savedHome;
      await until(async () => await rows(p).count() === 1000, 'home recovery');
      let held;
      let oldHtml;
      await p.route('**/fragments/**', async route => {
        const response = await route.fetch(); oldHtml = await response.text();
        await new Promise(resolve => { held = resolve; });
        await route.fulfill({ response, body: oldHtml });
      }, { times: 1 });
      await until(async () => typeof held === 'function', 'capture delayed response');
      await p.getByLabel('Source', { exact: true }).selectOption('codex');
      await p.getByRole('button', { name: 'Show', exact: true }).click();
      await p.getByLabel('Source', { exact: true }).selectOption('all');
      await p.getByRole('button', { name: 'Show', exact: true }).click();
      const oldRevision = oldHtml.match(/data-revision="([^"]+)"/)[1];
      await until(async () => await result(p).getAttribute('data-selection') === 'all' &&
        Number(await result(p).getAttribute('data-revision')) > Number(oldRevision),
      'view switch with held request');
      held();
      await until(async () => await result(p).getAttribute('data-selection') === 'all' &&
        Number(await result(p).getAttribute('data-revision')) > Number(oldRevision) && await rows(p).count() === 7, 'A-B-A delayed response');
      let releaseHeld;
      let requestHeld = false;
      await p.route('**/fragments/**', async route => {
        requestHeld = true;
        await new Promise(resolve => { releaseHeld = resolve; });
        try { await route.continue(); } catch { /* The browser may abort the retired request. */ }
      }, { times: 1 });
      await until(async () => requestHeld, 'hold pre-return request');
      const beforeReturn = Number(await result(p).getAttribute('data-revision'));
      await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      await until(async () => Number(await result(p).getAttribute('data-revision')) > beforeReturn, 'return event with held request');
      releaseHeld();
      await p.getByLabel('Rows', { exact: true }).fill('1000');
      await p.getByRole('button', { name: 'Show', exact: true }).click();
      const recentFile = journal('claude', 910);
      const oldFile = journal('claude', 911);
      const futureFile = journal('claude', 912);
      const nowSeconds = Date.now() / 1000;
      fs.utimesSync(recentFile, nowSeconds - 30, nowSeconds - 30);
      fs.utimesSync(oldFile, nowSeconds - 61, nowSeconds - 61);
      fs.utimesSync(futureFile, nowSeconds + 30, nowSeconds + 30);
      await until(async () => (await ids(p)).includes('session-910') && (await ids(p)).includes('session-911') &&
        (await ids(p)).includes('session-912'), 'recent and future journals');
      const status = async id => rows(p).filter({ hasText: id }).locator('[data-label="Status"]').textContent();
      assert.match(await status('session-910'), /Recently modified/);
      assert.doesNotMatch(await status('session-911'), /Recently modified/);
      assert.doesNotMatch(await status('session-912'), /Recently modified/);
      fs.utimesSync(recentFile, nowSeconds - 61, nowSeconds - 61);
      await until(async () => !(await status('session-910')).includes('Recently modified'), 'recent marker expires');
      await p.screenshot({ path: join(home, 'acceptance.png'), fullPage: false });
    } finally { await ctx.close(); }
    assert.deepEqual(faults, []); assert.deepEqual(external, []);
    console.log(JSON.stringify({ environment: { cpu: cpus()[0]?.model, os: `${type()} ${release()}`, arch: arch(), node: process.version }, browser: browser.version(), matrix, timings, versionGuards: true,
      hiddenAcceptance: 'NOT VERIFIED: isolated Chrome reports visible for background/minimized pages; held-request return event checked separately', externalRequests: external.length, pageErrors: faults.length }));
  } finally {
    fs.readdirSync = originalReaddir; syncBuiltinESMExports();
    if (browser) await browser.close(); if (srv) await srv.close();
    for (const [i, name] of ['CLAUDE_HOME', 'CODEX_HOME'].entries()) { if (previous[i] === undefined) delete process.env[name]; else process.env[name] = previous[i]; }
    fs.rmSync(home, { recursive: true, force: true });
  }
});
