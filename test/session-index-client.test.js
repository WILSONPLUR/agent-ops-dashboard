import test from 'node:test';
import assert from 'node:assert/strict';

const attributes = {
  selection: 'all', invalidSource: 'false', limit: '50', invalidLimit: 'false',
  total: '2', shown: '2', countsComplete: 'true', runId: 'run-a', revision: '2', generatedAtMs: '1000',
};
function node(changes = {}, tagName = 'SECTION', children = []) {
  return { tagName, id: 'session-index-result', dataset: { ...attributes, ...changes },
    attributes: [], querySelectorAll: () => children };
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
