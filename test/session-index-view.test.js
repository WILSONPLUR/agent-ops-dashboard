import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareSessionIndex } from '../lib/session-index.js';

function page(sessions = [], extra = {}, limits = []) {
  return prepareSessionIndex({ sessions, rootState: 'available', skippedProjects: 0, skippedFiles: 0, ...extra }, limits);
}

test('AC-01/03: rows expose complete IDs, original/derived project paths, exact bytes and UTC seconds', async () => {
  const { renderSessionIndex } = await import('../views/session-index.js');
  const session = { projectName: '-work-my-app', sessionId: 'full-session-id', sizeBytes: 1025,
    mtimeMs: Date.parse('2026-11-28T12:34:56.999Z') };
  const html = renderSessionIndex(page([session]));
  assert.match(html, /Showing 1 of 1 available sessions/);
  assert.match(html, />full-session-id</);
  assert.match(html, /-work-my-app/);
  assert.match(html, /\/work\/my\/app/);
  assert.match(html, /Derived path/);
  assert.match(html, />1025</);
  assert.match(html, /2026-11-28 12:34:56 UTC/);
  assert.doesNotMatch(html, /56\.999|href=/);
  for (const label of ['Session', 'Project', 'Bytes', 'Modified']) assert.ok(html.includes(`data-label="${label}"`));
});

test('AC-05/06: labelled native GET controls retain applied limit and explain invalid syntax', async () => {
  const { renderSessionIndex } = await import('../views/session-index.js');
  const html = renderSessionIndex(page([], {}, ['7']));
  assert.match(html, /<form[^>]*method="get"[^>]*action="\/"/);
  assert.match(html, /<label[^>]*for="session-limit"[^>]*>Rows/);
  assert.match(html, /<input[^>]*id="session-limit"[^>]*name="limit"[^>]*value="7"/);
  assert.match(html, /<button[^>]*type="submit"[^>]*>Apply/);
  assert.doesNotMatch(html, /class="note"|<script|onchange=/);
  const invalid = renderSessionIndex(page([], {}, ['01']));
  assert.match(invalid, /class="note"/);
  assert.match(invalid, /one number from 1 to 1000/);
  assert.match(invalid, /digits only, without leading zeros, a sign or spaces/);
  assert.match(invalid, /Using the default of 50/);
  assert.match(invalid, /name="limit"[^>]*value="50"/);
});

test('AC-07/09: missing, empty and unreadable sources have distinct honest states', async () => {
  const { renderSessionIndex } = await import('../views/session-index.js');
  const missing = renderSessionIndex(page([], { rootState: 'missing' }));
  const empty = renderSessionIndex(page());
  const denied = renderSessionIndex(page([], { rootState: 'unavailable' }));
  assert.match(missing, /class="empty">Projects directory not found/);
  assert.match(empty, /class="empty">No sessions found/);
  assert.match(denied, /class="note">Unable to read the projects directory/);
  assert.doesNotMatch(denied, /No sessions found|Projects directory not found/);
  for (const html of [missing, empty, denied]) {
    assert.match(html, /Showing 0 of 0 available sessions/);
    assert.doesNotMatch(html, /<tbody>|<tr>/);
  }
  assert.doesNotMatch(missing + empty, /class="note"/);
});

test('AC-08: skip warnings coexist with empty results and invalid-limit warnings', async () => {
  const { renderSessionIndex } = await import('../views/session-index.js');
  const html = renderSessionIndex(page([], { skippedProjects: 2, skippedFiles: 3 }, ['bad']));
  assert.match(html, /Skipped projects: 2; skipped files: 3/);
  assert.match(html, /No sessions found/);
  assert.match(html, /Using the default of 50/);
  assert.equal((html.match(/class="note"/g) || []).length, 2);
  const sessions = Array.from({ length: 4 }, (_, i) => ({
    projectName: 'p', sessionId: String(i), sizeBytes: 1, mtimeMs: i,
  }));
  const limited = renderSessionIndex(page(sessions, {}, ['1']));
  assert.match(limited, /Showing 1 of 4 available sessions/);
  assert.doesNotMatch(limited, /class="note"/);
});

test('AC-01/12: full long values remain text, including markup and attribute injection', async () => {
  const { renderSessionIndex } = await import('../views/session-index.js');
  const projectName = '-work-' + 'long'.repeat(50) + '<img onerror="evil()">&';
  const sessionId = 'id'.repeat(100) + '\"><script>evil()</script>&';
  const html = renderSessionIndex(page([{ projectName, sessionId, sizeBytes: 0, mtimeMs: 0 }]));
  assert.ok(html.includes('id'.repeat(100) + '&quot;&gt;&lt;script&gt;evil()&lt;/script&gt;&amp;'));
  assert.ok(html.includes('long'.repeat(50) + '&lt;img onerror=&quot;evil()&quot;&gt;&amp;'));
  assert.doesNotMatch(html, /<script|<img|onerror="/);
  assert.equal((html.match(/<tbody>[\s\S]*?<tr>/g) || []).length, 1);
});

test('AC-08/10: skip warnings accompany preserved, sorted and limited rows', async () => {
  const { renderSessionIndex } = await import('../views/session-index.js');
  const sessions = [
    { projectName: 'p', sessionId: 'older', sizeBytes: 1, mtimeMs: 0 },
    { projectName: 'p', sessionId: 'newer', sizeBytes: 2, mtimeMs: 1000 },
  ];
  for (const skips of [{ skippedProjects: 1, skippedFiles: 0 }, { skippedProjects: 0, skippedFiles: 1 }]) {
    const html = renderSessionIndex(page(sessions, skips, ['1']));
    assert.match(html, /Showing 1 of 2 available sessions/);
    assert.match(html, />newer</);
    assert.doesNotMatch(html, />older<|No sessions found/);
    assert.ok(html.includes(`Skipped projects: ${skips.skippedProjects}; skipped files: ${skips.skippedFiles}`));
    assert.match(html, /Only available sessions are counted/);
    assert.equal((html.match(/class="note"/g) || []).length, 1);
  }
});
test('codex-source SCR-01: shared fragment and native form expose escaped index data', async () => {
  const { renderIndexResult, renderIndexPage } = await import('../views/session-index.js');
  const page = { selection: 'all', invalidSource: false, limit: 50, invalidLimit: false,
    total: 1, shown: 1, countsComplete: true, runId: 'run', revision: 1, generatedAtMs: 100000,
    sources: [], sessions: [{ sourceId: 'codex', sessionId: '<hostile>',
      projectPath: '<img src=x onerror=alert(1)>', projectPathKind: 'cwd', sizeBytes: 123,
      mtimeMs: 90000, verifiedAtMs: 100000, stale: false, recentlyModified: true }] };
  const fragment = renderIndexResult(page);
  assert.match(fragment, /^<section id="session-index-result"/);
  assert.match(fragment, /data-run-id="run"/);
  assert.match(fragment, /data-shown="1"/);
  assert.match(fragment, /&lt;hostile&gt;/);
  assert.match(fragment, /Working directory/);
  assert.match(fragment, /Recently modified/);
  assert.doesNotMatch(fragment, /<form|<script|<img/);
  assert.equal((fragment.match(/<th scope="col"/g) || []).length, 7);
  const html = renderIndexPage(page);
  assert.ok(html.indexOf('</form>') < html.indexOf('<section id="session-index-result"'));
  assert.match(html, /name="source"/);
  assert.match(html, /name="limit"/);
  const invalid = renderIndexResult({ ...page, selection: null, invalidSource: true,
    total: null, shown: null, sessions: [], countsComplete: false });
  assert.match(invalid, /Unknown source/);
  assert.doesNotMatch(invalid, /<table|No sessions found|Refresh/);
});
test('codex-source AC-12/13/14/15: source diagnostics distinguish partial and unavailable from empty', async () => {
  const { renderIndexResult } = await import('../views/session-index.js');
  const page = { selection: 'claude', invalidSource: false, limit: 50, invalidLimit: false,
    total: 0, shown: 0, countsComplete: false, runId: 'run', revision: 1,
    generatedAtMs: 100000, sessions: [], sources: [
      { sourceId: 'claude', label: 'Claude Code', rootState: 'available', complete: false,
        skippedFiles: 3, skippedDirectories: 1, attemptedAtMs: 100000,
        lastCompleteAtMs: null, knownCount: 0, staleCount: 0 },
      { sourceId: 'codex', label: 'Codex', rootState: 'unavailable', complete: false,
        skippedFiles: 0, skippedDirectories: 0, attemptedAtMs: 100000,
        lastCompleteAtMs: null, knownCount: 0, staleCount: 0 },
    ] };
  const html = renderIndexResult(page);
  assert.match(html, /Claude Code.*Partial/);
  assert.match(html, /Codex.*Unavailable/);
  assert.match(html, /Skipped files: 3/);
  assert.match(html, /Inaccessible directories: 1/);
  assert.match(html, /file count inside is unknown/);
  assert.match(html, /No complete check yet/);
  assert.doesNotMatch(html, /No sessions found/);
});
