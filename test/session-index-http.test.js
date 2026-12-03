import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './helpers.js';
import { mkdtempSync, mkdirSync, writeFileSync, utimesSync, unlinkSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

test('codex-source: page and fragment validate selection and prohibit cached results', async (t) => {
  const srv = await startServer();
  t.after(() => srv.close());
  for (const path of ['/', '/fragments/session-index']) {
    const response = await srv.get(path + '?source=codex&limit=1');
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const html = await response.text();
    assert.match(html, /data-selection="codex"/);
    assert.match(html, /data-shown="1"/);
    const invalid = await srv.get(path + '?source=codex&source=claude');
    assert.equal(invalid.status, 400);
    assert.match(await invalid.text(), /data-total=""/);
  }
});

test('AC-13: the session index preserves the dashboard shell and stylesheet', async (t) => {
  const srv = await startServer();
  t.after(() => srv.close());
  const html = await srv.text('/');
  assert.match(html, /aria-current="page">Dashboard/);
  assert.match(html, /<h1>Session index<\/h1>/);
  assert.match(html, /Read-only\. Nothing here writes/);
  assert.match(html, /<form[^>]+method="get"/);
  assert.match(html, /<script type="module" src="\/session-index.js"><\/script>/);
  assert.match(html, /<noscript>.*Refresh/s);
  assert.equal((await srv.get('/style.css')).status, 200);
});

test('AC-04/05/06/10: HTTP composes fresh metadata, canonical query limits and global order', async (t) => {
  const home = mkdtempSync(join(tmpdir(), 'session-http-'));
  const previous = process.env.CLAUDE_HOME;
  process.env.CLAUDE_HOME = home;
  t.after(() => { process.env.CLAUDE_HOME = previous; rmSync(home, { recursive: true, force: true }); });
  const roots = [join(home, 'projects', '-a'), join(home, 'projects', '-b')];
  roots.forEach(path => mkdirSync(path, { recursive: true }));
  for (let i = 0; i < 60; i++) {
    const path = join(roots[i % 2], `session-${i}.jsonl`);
    writeFileSync(path, 'synthetic');
    utimesSync(path, 1700000000 + i, 1700000000 + i);
  }
  const srv = await startServer();
  t.after(() => srv.close());
  const ids = html => [...html.matchAll(/data-label="Session ID">([^<]*)</g)].map(m => m[1]);
  const html = await srv.text('/?source=claude');
  assert.equal(ids(html).length, 50);
  assert.deepEqual(ids(html).slice(0, 3), ['session-59', 'session-58', 'session-57']);
  assert.match(html, /Found: 60; shown: 50/);

  for (const limit of ['1', '7', '1000']) {
    const url = '/?source=claude&limit=' + limit;
    const first = await srv.text(url);
    assert.equal(ids(first).length, Math.min(Number(limit), 60));
    assert.match(first, new RegExp(`name="limit" value="${limit}"`));
    assert.deepEqual(ids(await srv.text(url)), ids(first));
  }
  for (const query of ['limit=', 'limit=0', 'limit=1001', 'limit=01', 'limit=%2B10', 'limit=10.0',
    'limit=1e2', 'limit=%2010', 'limit=10%20', 'limit=bad', 'limit=1&limit=1', 'limit=1&limit=2', 'limit[]=1']) {
    const result = await srv.text('/?source=claude&' + query);
    assert.equal(ids(result).length, 50, query);
    if (query !== 'limit[]=1') assert.match(result, /Using the default of 50/);
  }
  const fresh = join(roots[0], 'added.jsonl');
  writeFileSync(fresh, 'a');
  utimesSync(fresh, 1800000000, 1800000000);
  assert.deepEqual(ids(await srv.text('/?source=claude&limit=1')), ['added']);
  writeFileSync(fresh, 'edited');
  utimesSync(fresh, 1600000000, 1600000000);
  const edited = await srv.text('/?source=claude&limit=1000');
  assert.equal(ids(edited).at(-1), 'added');
  assert.match(edited, /data-label="Bytes">6</);
  assert.match(edited, /Found: 61; shown: 61/);
  unlinkSync(fresh);
  assert.match(await srv.text('/?source=claude&limit=1000'), /Found: 60; shown: 60/);
  rmSync(join(home, 'projects'), { recursive: true });
  assert.match(await srv.text('/'), /Missing: home or sessions directory not found/);
  mkdirSync(join(home, 'projects'));
  assert.match(await srv.text('/?source=claude'), /No sessions found/);
});
