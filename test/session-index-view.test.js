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
