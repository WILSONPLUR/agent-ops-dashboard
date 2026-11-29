// Optional acceptance suite. Use an already installed Playwright module/browser;
// neither belongs to the application's dependency set or the per-change gate.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tmpdir, cpus, type, release, arch } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { syncBuiltinESMExports } from 'node:module';
import { startServer } from './helpers.js';
import { sessionMetadata } from './oracle.js';

test('AC-01–13: browser acceptance, maximum layout, refresh, hostile DOM and source failures', async () => {
  assert.ok(process.env.PLAYWRIGHT_MODULE, 'Set PLAYWRIGHT_MODULE to an existing Playwright index.js');
  const playwright = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
  const { chromium } = playwright.default || playwright;
  const home = fs.mkdtempSync(join(tmpdir(), 'session-browser-'));
  const previous = process.env.CLAUDE_HOME;
  const environment = { cpu: cpus()[0]?.model, os: `${type()} ${release()}`, arch: arch(), node: process.version };
  let browser;
  let srv;
  const results = [];
  const faults = [];
  const outside = [];
  const originalReaddir = fs.readdirSync;
  const originalLstat = fs.lstatSync;
  function restoreOperations() {
    fs.readdirSync = originalReaddir;
    fs.lstatSync = originalLstat;
    syncBuiltinESMExports();
  }
  function journal(directory, id, content, seconds) {
    fs.mkdirSync(directory, { recursive: true });
    const path = join(directory, id + '.jsonl');
    fs.writeFileSync(path, content);
    fs.utimesSync(path, seconds, seconds + 0.456);
    return path;
  }
  async function newPage(context) {
    const page = await context.newPage();
    page.on('pageerror', error => faults.push(error.message));
    page.on('console', message => {
      if (['error', 'warning'].includes(message.type())) faults.push(message.text());
    });
    return page;
  }
  async function setLimit(page, value) {
    await page.getByLabel('Rows', { exact: true }).fill(value);
    await Promise.all([
      page.waitForURL(srv.base + '/?limit=' + value),
      page.getByLabel('Rows', { exact: true }).press('Enter'),
    ]);
  }
  async function rowIds(page) {
    return page.locator('tbody td[data-label="Session"]').allTextContents();
  }
  try {
    const root = join(home, 'maximum', 'projects');
    for (let i = 0; i < 1000; i++) {
      const project = i % 10 === 0 ? '-work-' + 'long'.repeat(50) : `-work-project-${i % 10}`;
      journal(join(root, project), i === 0 ? 'long'.repeat(50) : `session-${i}`,
        'SYNTHETIC_PRIVATE_MARKER', 1700001000 - i);
    }
    process.env.CLAUDE_HOME = join(home, 'maximum');
    const expected = sessionMetadata(root).sort((a, b) => b.mtimeMs - a.mtimeMs);
    assert.equal(expected.length, 1000);
    srv = await startServer();
    const { app } = await import('../server.js');
    const { renderSessionIndex } = await import('../views/session-index.js');
    const { prepareSessionIndex } = await import('../lib/session-index.js');
    const { layout } = await import('../views/layout.js');
    const hostile = {
      projectName: '-work-<svg onload="evil()">' + 'long'.repeat(40),
      sessionId: '"><script>globalThis.__injected=1</script><img src=x onerror="evil()">&',
      sizeBytes: 0, mtimeMs: 0,
    };
    // Invalid-on-some-OS names enter the isolated view, never the filesystem.
    app.get('/__test__/hostile', (req, res) => res.type('html').send(layout({
      title: 'agent-ops', body: renderSessionIndex(prepareSessionIndex({
        sessions: [hostile], rootState: 'available', skippedProjects: 0, skippedFiles: 0,
      })), source: 'Claude Code', home: process.env.CLAUDE_HOME,
    })));
    browser = await chromium.launch({
      headless: true,
      ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {}),
    });
    for (const javaScriptEnabled of [true, false]) {
      for (const width of [360, 1280]) {
        for (const colorScheme of ['light', 'dark']) {
          const context = await browser.newContext({ javaScriptEnabled, viewport: { width, height: 900 }, colorScheme });
          try {
            await context.route('**/*', route => {
              const url = new URL(route.request().url());
              if (url.origin !== srv.base) {
                outside.push(url.origin);
                return route.abort();
              }
              if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204 });
              return route.continue();
            });
            let page = await newPage(context);
            await page.goto(srv.base);
            assert.equal(await page.title(), 'agent-ops');
            assert.equal((await rowIds(page)).length, 50);
            assert.equal(await page.locator('h1').textContent(), 'Session index');
            // Reach both controls with actual keyboard navigation and inspect focus.
            for (let i = 0; i < 10; i++) {
              await page.keyboard.press('Tab');
              if (await page.getByLabel('Rows', { exact: true }).evaluate(el => el === document.activeElement)) break;
            }
            const focus = locator => locator.evaluate(el => ({
              active: el === document.activeElement, width: getComputedStyle(el).outlineWidth,
              style: getComputedStyle(el).outlineStyle,
            }));
            for (const locator of [page.getByLabel('Rows', { exact: true }), page.getByRole('button', { name: 'Apply', exact: true })]) {
              const state = await focus(locator);
              assert.equal(state.active, true);
              assert.ok(parseFloat(state.width) > 0 && state.style !== 'none');
              await page.keyboard.press('Tab');
            }
            await setLimit(page, '1');
            assert.equal((await rowIds(page)).length, 1);
            await setLimit(page, '1000');
            const savedUrl = page.url();
            await page.reload();
            assert.equal(page.url(), savedUrl);
            assert.equal(await page.getByLabel('Rows', { exact: true }).inputValue(), '1000');
            assert.equal((await rowIds(page)).length, 1000);
            await page.close();
            page = await newPage(context);
            await page.goto(savedUrl);
            assert.equal(await page.getByLabel('Rows', { exact: true }).inputValue(), '1000');
            assert.equal(await page.locator('.session-index > .sub').textContent(), 'Showing 1000 of 1000 available sessions');
            const rows = await page.locator('tbody tr').evaluateAll(elements => elements.map(row => {
              const cell = label => row.querySelector(`[data-label="${label}"]`);
              return {
                sessionId: cell('Session').textContent,
                projectName: cell('Project').querySelector('.project').textContent,
                derivedPath: cell('Project').querySelector('.project-path').textContent.replace('Derived path: ', ''),
                sizeBytes: Number(cell('Bytes').textContent),
                mtimeMs: Date.parse(cell('Modified').querySelector('time').dateTime),
                utc: cell('Modified').textContent,
              };
            }));
            assert.deepEqual(rows.map(({ utc, ...row }) => row), expected.map(row => ({
              ...row, derivedPath: row.projectName.replaceAll('-', '/'), mtimeMs: Math.floor(row.mtimeMs / 1000) * 1000,
            })));
            for (const row of rows) assert.match(row.utc, /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d UTC$/);
            assert.equal(await page.locator('.note').count(), 0);
            const geometry = await page.evaluate(() => ({
              clientWidth: document.documentElement.clientWidth,
              scrollWidth: document.documentElement.scrollWidth,
              longFieldsFit: [...document.querySelectorAll('tbody tr:first-child td')]
                .every(el => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1),
            }));
            assert.ok(geometry.scrollWidth <= geometry.clientWidth);
            assert.equal(geometry.longFieldsFit, true);
            const background = await page.locator('body').evaluate(el => getComputedStyle(el).backgroundColor);
            assert.equal(background, colorScheme === 'dark' ? 'rgb(20, 24, 29)' : 'rgb(242, 244, 246)');
            if (process.env.SESSION_BROWSER_SCREENSHOTS) {
              fs.mkdirSync(process.env.SESSION_BROWSER_SCREENSHOTS, { recursive: true });
              await page.screenshot({ path: join(process.env.SESSION_BROWSER_SCREENSHOTS, `${width}-${colorScheme}-${javaScriptEnabled}.png`) });
            }
            if (javaScriptEnabled) {
              const before = await page.locator('html').getAttribute('data-theme');
              await page.getByRole('button', { name: /theme/i }).click();
              const after = await page.locator('html').getAttribute('data-theme');
              assert.notEqual(after, before);
              await page.reload();
              assert.equal(await page.locator('html').getAttribute('data-theme'), after);
            }
            await page.goto(srv.base + '/__test__/hostile');
            assert.equal(await page.locator('tbody tr').count(), 1);
            assert.equal(await page.locator('tbody td').count(), 4);
            assert.equal(await page.locator('[data-label="Session"]').textContent(), hostile.sessionId);
            assert.equal(await page.locator('.project').textContent(), hostile.projectName);
            assert.equal(await page.locator('tbody img, tbody svg, tbody iframe, [onerror], [onload], [onclick]').count(), 0);
            assert.equal(await page.locator('script').count(), 1);
            assert.equal(await page.locator('script').getAttribute('src'), '/theme.js');
            assert.equal(await page.evaluate(() => globalThis.__injected), undefined);
            results.push({ width, colorScheme, javaScriptEnabled, background, rows: rows.length, ...geometry, limitReloadAndReopen: true, hostileDOM: true });
          } finally {
            await context.close();
          }
        }
      }
    }
    // Real browser refresh after completed additions, size/mtime edits and removal.
    const changing = join(home, 'changing', 'projects', '-work-project');
    journal(changing, 'older', 'old', 1700000000);
    journal(changing, 'newer', 'new', 1800000000);
    process.env.CLAUDE_HOME = join(home, 'changing');
    const context = await browser.newContext({ javaScriptEnabled: false });
    try {
      const page = await newPage(context);
      await page.goto(srv.base);
      assert.deepEqual(await rowIds(page), ['newer', 'older']);
      const added = journal(changing, 'added', 'a', 1900000000);
      await page.reload();
      assert.deepEqual(await rowIds(page), ['added', 'newer', 'older']);
      assert.match(await page.locator('.session-index > .sub').textContent(), /3 of 3/);
      fs.writeFileSync(added, 'edited');
      fs.utimesSync(added, 1600000000, 1600000000);
      await page.reload();
      assert.deepEqual(await rowIds(page), ['newer', 'older', 'added']);
      assert.equal(await page.locator('tbody tr').last().locator('[data-label="Bytes"]').textContent(), '6');
      assert.equal(await page.locator('tbody tr').last().locator('time').getAttribute('datetime'), '2020-09-13T12:26:40Z');
      fs.unlinkSync(added);
      await page.reload();
      assert.deepEqual(await rowIds(page), ['newer', 'older']);
      assert.match(await page.locator('.session-index > .sub').textContent(), /2 of 2/);
      const root = join(home, 'changing', 'projects');
      const privateProject = join(root, 'private-project');
      journal(privateProject, 'private-session', 'secret', 1900000000);
      for (const scenario of ['project', 'file', 'all-projects', 'all-files', 'denied-root']) {
        fs.readdirSync = (path, options) => {
          if ((scenario === 'denied-root' && path === root)
            || (scenario === 'project' && path === privateProject)
            || (scenario === 'all-projects' && [privateProject, changing].includes(path))) throw new Error('secret denied');
          return originalReaddir(path, options);
        };
        fs.lstatSync = (path, options) => {
          if ((scenario === 'file' && path === join(privateProject, 'private-session.jsonl'))
            || (scenario === 'all-files' && path.endsWith('.jsonl'))) throw new Error('secret file error');
          return originalLstat(path, options);
        };
        syncBuiltinESMExports();
        try {
          await page.goto(srv.base + '/?limit=bad');
          assert.match(await page.locator('body').textContent(), /Using the default of 50/);
          if (scenario === 'denied-root') {
            assert.match(await page.locator('body').textContent(), /Unable to read the projects directory/);
            assert.doesNotMatch(await page.locator('body').textContent(), /No sessions found/);
            assert.deepEqual(await rowIds(page), []);
          } else {
            const projects = scenario === 'all-projects' ? 2 : scenario === 'project' ? 1 : 0;
            const files = scenario === 'all-files' ? 3 : scenario === 'file' ? 1 : 0;
            assert.ok((await page.locator('body').textContent()).includes(`Skipped projects: ${projects}; skipped files: ${files}`));
            assert.deepEqual(await rowIds(page), scenario.startsWith('all-') ? [] : ['newer', 'older']);
            if (scenario.startsWith('all-')) assert.match(await page.locator('body').textContent(), /No sessions found/);
          }
          assert.doesNotMatch(await page.locator('body').textContent(), /secret|private-project|private-session|Error:|\bat .*\.js:/);
        } finally {
          restoreOperations();
        }
      }
      const foreign = join(home, 'foreign', 'projects');
      fs.mkdirSync(join(foreign, '-project', 'directory.jsonl'), { recursive: true });
      fs.writeFileSync(join(foreign, 'notes.jsonl'), 'not in a project');
      fs.writeFileSync(join(foreign, '-project', 'notes.txt'), 'unrelated');
      process.env.CLAUDE_HOME = join(home, 'foreign');
      await page.goto(srv.base);
      assert.match(await page.locator('body').textContent(), /Showing 0 of 0 available sessions/);
      assert.match(await page.locator('body').textContent(), /No sessions found/);
      assert.equal(await page.locator('.note, tbody tr').count(), 0);
    } finally {
      await context.close();
    }
    assert.deepEqual(faults, []);
    assert.deepEqual(outside, []);
    console.log(JSON.stringify({ environment, browser: browser.version(), matrix: results, refresh: true, faultScenarios: 5, foreignOnly: true, consoleErrors: faults.length, externalRequests: outside.length }));
  } finally {
    restoreOperations();
    if (browser) await browser.close();
    if (srv) await srv.close();
    process.env.CLAUDE_HOME = previous;
    fs.rmSync(home, { recursive: true, force: true });
  }
});
