import test from 'node:test';
import assert from 'node:assert/strict';

const attributes = {
  selection: 'all', invalidSource: 'false', limit: '50', invalidLimit: 'false',
  total: '2', shown: '2', countsComplete: 'true', runId: 'run-a', revision: '2', generatedAtMs: '1000',
};
function node(changes = {}, tagName = 'SECTION', children = null) {
  const dataset = { ...attributes, ...changes };
  const labels = ['Source', 'Session ID', 'Project', 'Bytes', 'Modified', 'Verified', 'Status'];
  const time = { tagName: 'TIME', textContent: '1970-01-01 00:00:01.000 UTC',
    attributes: [{ name: 'datetime', value: '1970-01-01T00:00:01.000Z' }] };
  const contents = children ?? [
    { tagName: 'H2', textContent: 'Session index' },
    { tagName: 'P', textContent: `Found: ${dataset.total}; shown: ${dataset.shown}.` },
    { tagName: 'STRONG', textContent: 'Claude Code (claude): Available' },
    { tagName: 'P', textContent: 'Complete: true; known sessions: 2; stale sessions: 0.' },
    { tagName: 'P', textContent: 'Skipped files: 0; Inaccessible directories: 0.' },
    { tagName: 'P', textContent: 'Last attempted: 1970-01-01 00:00:01.000 UTC; last complete check: 1970-01-01 00:00:01.000 UTC.' },
    time,
    { tagName: 'STRONG', textContent: 'Codex (codex): Available' },
    { tagName: 'P', textContent: 'Complete: true; known sessions: 2; stale sessions: 0.' },
    { tagName: 'P', textContent: 'Skipped files: 0; Inaccessible directories: 0.' },
    { tagName: 'P', textContent: 'Last attempted: 1970-01-01 00:00:01.000 UTC; last complete check: 1970-01-01 00:00:01.000 UTC.' },
    { tagName: 'A', textContent: 'Refresh' },
    { tagName: 'P', textContent: 'Codex project, bytes and modified time' },
    { tagName: 'P', textContent: 'Recently modified means a journal changed' },
    ...(Number(dataset.shown) > 0 ? [{ tagName: 'TABLE' }, { tagName: 'TR' },
      ...labels.map(label => ({ tagName: 'TH', textContent: label })),
      ...Array.from({ length: Number(dataset.shown) }, () => [
        { tagName: 'TR' },
        ...labels.map(label => ({ tagName: 'TD', textContent: 'cell',
          attributes: [{ name: 'data-label', value: label }] })),
        time, time,
      ]).flat()]
      : [{ tagName: 'P', textContent: 'No sessions found.' }]),
    { tagName: 'P', textContent: 'Result generated: 1970-01-01 00:00:01.000 UTC',
      attributes: [{ name: 'class', value: 'dim' }] },
    time,
  ].map(element => ({ attributes: [], getAttribute(name) {
    return this.attributes.find(attribute => attribute.name === name)?.value ?? null;
  }, ...element }));
  for (const element of contents) {
    if (element.tagName === 'TD' && ['Modified', 'Verified'].includes(element.getAttribute('data-label')))
      element.querySelectorAll = () => [time];
    if (element.tagName === 'P' && element.textContent?.startsWith('Last attempted:'))
      element.querySelectorAll = () => [time, time];
  }
  const footer = contents.find(element => element.tagName === 'P' &&
    element.textContent?.startsWith('Result generated:'));
  if (children === null) contents.at(-1).parentElement = footer;
  if (footer) footer.querySelector = selector => selector === 'time' ?
    contents.find(element => element.tagName === 'TIME' &&
      element.parentElement?.textContent?.startsWith('Result generated:')) ?? null : null;
  return { tagName, id: 'session-index-result', dataset,
    attributes: [], children: contents.filter(element => !element.parentElement),
    querySelectorAll: () => contents };
}
async function harness() {
  const { createFragmentGuard } = await import('../public/session-index.js');
  let root = node();
  let warning = false;
  const guard = createFragmentGuard({ getRoot: () => root, replaceRoot: next => { root = next; },
    setWarning: value => { warning = value; }, parse: html => html });
  return { guard, root: () => root, warning: () => warning };
}
const response = nodes => ({ status: 200, contentType: 'text/html; charset=utf-8', html: nodes });

test('refresh loop serializes requests, pauses hidden tabs and retries after completion', async () => {
  const { createRefreshLoop } = await import('../public/session-index.js');
  const h = await harness();
  let visible = true;
  let timer;
  let finish;
  let calls = 0;
  const loop = createRefreshLoop({ guard: h.guard, visible: () => visible,
    setTimer(fn, ms) { assert.equal(ms, 2000); assert.equal(timer, undefined); timer = fn; return 1; },
    clearTimer() { timer = undefined; },
    fetchResult() { calls++; return new Promise(resolve => { finish = resolve; }); },
  });
  const tick = async () => { const fn = timer; timer = undefined; fn(); await Promise.resolve(); };
  loop.start();
  await tick();
  assert.equal(calls, 1);
  assert.equal(timer, undefined);
  finish(response([node({ revision: '3' })]));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(typeof timer, 'function');
  await tick();
  assert.equal(calls, 2);
  visible = false; loop.visibilityChanged();
  finish({ status: 500 });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.warning(), false);
  assert.equal(timer, undefined);
  visible = true; loop.visibilityChanged();
  assert.equal(calls, 3);
  finish(response([node({ revision: '4' })]));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.warning(), false);
  assert.equal(typeof timer, 'function');
  visible = false; loop.visibilityChanged();
  assert.equal(timer, undefined);
  loop.setView(null, 50);
  visible = true; loop.visibilityChanged();
  assert.equal(calls, 3);
  loop.stop();
});

test('fragment generations reject A–B–A and versions cannot roll back after a restart', async () => {
  const h = await harness();
  const old = h.guard.capture();
  h.guard.setView('codex', 50);
  h.guard.setView('all', 50);
  assert.equal(h.guard.accept(old, response([node({ revision: '99' })])), false);
  const current = h.guard.capture();
  assert.equal(h.guard.accept(current, response([node({ revision: '1' })])), false);
  assert.equal(h.guard.accept(current, response([node({ selection: 'codex' })])), false);
  assert.equal(h.guard.accept(current, response([node({ limit: '51' })])), false);
  assert.equal(h.guard.accept(current, response([node({ runId: 'run-b', revision: '1' })])), true);
  const accepted = h.root();
  assert.equal(h.guard.accept(current, response([node({ runId: 'run-a', revision: '100' })])), false);
  assert.equal(h.root(), accepted);
});

test('invalid current fragments preserve the entire block and time; success clears only transport warning', async () => {
  const h = await harness();
  const root = h.root();
  const captured = h.guard.capture();
  for (const bad of [
    { ...response([node()]), status: 500 }, { ...response([node()]), contentType: 'application/json' },
    response([node(), node()]), response([node({ revision: 'NaN' })]),
    response([node({ generatedAtMs: 'Infinity' })]), response([node({ countsComplete: 'yes' })]),
    response([node({ total: '' })]), response([node({ shown: '3' })]),
    response([node({ invalidSource: 'true' })]), response([node({ revision: '9007199254740992' })]),
    response([node({ runId: '' })]), response([node({ limit: '0' })]),
    response([node({}, 'DIV')]), response([node({}, 'SECTION', [node({}, 'SCRIPT')])]),
    response([node({}, 'SECTION', [{ tagName: 'P', attributes: [{ name: 'onclick', value: 'bad()' }] }])]),
  ]) {
    assert.equal(h.guard.accept(captured, bad), false);
    assert.equal(h.root(), root);
    assert.equal(h.warning(), true);
  }
  assert.equal(h.guard.accept(captured, response([node({ revision: '3' })])), true);
  assert.equal(h.warning(), false);
  h.guard.setView('codex', 50);
  h.guard.fail(captured);
  assert.equal(h.warning(), false);
});

test('AC-10: returning to a visible tab starts a fresh request while the old one is held', async () => {
  const { createRefreshLoop } = await import('../public/session-index.js');
  const h = await harness();
  let visible = true;
  const pending = [];
  const loop = createRefreshLoop({ guard: h.guard, visible: () => visible,
    setTimer() { return 1; }, clearTimer() {},
    fetchResult(_view, signal) {
      return new Promise(resolve => pending.push({ resolve, signal }));
    },
  });
  loop.visibilityChanged();
  assert.equal(pending.length, 1);
  visible = false; loop.visibilityChanged();
  assert.equal(pending[0].signal.aborted, true);
  visible = true; loop.visibilityChanged();
  assert.equal(pending.length, 2, 'return must not wait for the held request');
  pending[1].resolve(response([node({ revision: '4' })]));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.root().dataset.revision, '4');
  pending[0].resolve(response([node({ revision: '3' })]));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.root().dataset.revision, '4', 'late pre-hide response must not replace the fresh result');
  loop.stop();
});

test('AC-15: metadata-correct but empty fragment preserves the verified result', async () => {
  const h = await harness();
  const previous = h.root();
  const captured = h.guard.capture();
  assert.equal(h.guard.accept(captured, response([node({ revision: '3' }, 'SECTION', [])])), false);
  assert.equal(h.root(), previous);
  assert.equal(h.warning(), true);
});

test('AC-15: a fragment with empty row cells or no result time preserves verified data', async () => {
  const h = await harness();
  const previous = h.root();
  const captured = h.guard.capture();
  const emptyCell = node({ revision: '3' });
  emptyCell.querySelectorAll('*').find(element => element.tagName === 'TD').textContent = '';
  assert.equal(h.guard.accept(captured, response([emptyCell])), false);
  assert.equal(h.root(), previous);
  const missingTime = node({ revision: '3' });
  const children = missingTime.querySelectorAll('*').filter(element =>
    element.tagName !== 'TIME' && !element.textContent?.startsWith('Result generated:'));
  assert.equal(h.guard.accept(captured, response([node({ revision: '3' }, 'SECTION', children)])), false);
  assert.equal(h.root(), previous);
  assert.equal(h.warning(), true);
});

test('AC-15: a fragment missing source diagnostics preserves verified data', async () => {
  const h = await harness();
  const previous = h.root();
  const missingStatus = node({ revision: '3' });
  const children = missingStatus.querySelectorAll('*').filter(element =>
    !element.textContent?.startsWith('Skipped files:'));
  assert.equal(h.guard.accept(h.guard.capture(), response([node({ revision: '3' }, 'SECTION', children)])), false);
  assert.equal(h.root(), previous);
  assert.equal(h.warning(), true);
});

test('AC-15: a footer without its own time preserves verified data', async () => {
  const h = await harness();
  const previous = h.root();
  const partial = node({ revision: '3' });
  const children = partial.querySelectorAll('*').slice(0, -1);
  assert.equal(h.guard.accept(h.guard.capture(), response([node({ revision: '3' }, 'SECTION', children)])), false);
  assert.equal(h.root(), previous);
});

test('AC-15: each row and source status timestamp keeps its time element', async () => {
  for (const label of ['Modified', 'Verified']) {
    const h = await harness();
    const previous = h.root();
    const fragment = node({ revision: '3' });
    const cell = fragment.querySelectorAll('*').find(element => element.tagName === 'TD' &&
      element.getAttribute('data-label') === label);
    cell.querySelectorAll = () => [];
    assert.equal(h.guard.accept(h.guard.capture(), response([fragment])), false, label);
    assert.equal(h.root(), previous);
    assert.equal(h.warning(), true);
  }
  for (const missing of [0, 1]) {
    const h = await harness();
    const previous = h.root();
    const fragment = node({ revision: '3' });
    const status = fragment.querySelectorAll('*').find(element => element.tagName === 'P' &&
      element.textContent?.startsWith('Last attempted:'));
    const statusTimes = status.querySelectorAll('time');
    status.querySelectorAll = () => statusTimes.slice(missing, missing + 1);
    assert.equal(h.guard.accept(h.guard.capture(), response([fragment])), false,
      missing === 0 ? 'Last attempted' : 'last complete check');
    assert.equal(h.root(), previous);
    assert.equal(h.warning(), true);
  }
});

test('AC-04/AC-11: changing view starts a new request before an old request settles', async () => {
  const { createRefreshLoop } = await import('../public/session-index.js');
  const h = await harness();
  const pending = [];
  const loop = createRefreshLoop({ guard: h.guard, visible: () => true,
    setTimer() { return 1; }, clearTimer() {},
    fetchResult(view, signal) { return new Promise(resolve => pending.push({ view, signal, resolve })); },
  });
  loop.visibilityChanged();
  assert.equal(pending.length, 1);
  loop.setView('codex', 50);
  assert.equal(pending[0].signal.aborted, true);
  assert.equal(pending.length, 2, 'new view must not wait for the held request');
  assert.equal(pending[1].view.selection, 'codex');
  pending[1].resolve(response([node({ selection: 'codex', revision: '3' })]));
  await new Promise(resolve => setImmediate(resolve));
  const accepted = h.root();
  assert.equal(accepted.dataset.selection, 'codex');
  pending[0].resolve(response([node({ revision: '99' })]));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.root(), accepted, 'late old-view response must not replace the new view');
  loop.stop();
});
