const selections = new Set(['all', 'claude', 'codex']);
const tags = new Set(['SECTION', 'H2', 'P', 'STRONG', 'DIV', 'A', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD', 'TIME']);
const attrs = new Set(['id', 'class', 'href', 'datetime', 'scope', 'aria-label', 'data-label',
  'data-selection', 'data-invalid-source', 'data-limit', 'data-invalid-limit', 'data-total',
  'data-shown', 'data-counts-complete', 'data-run-id', 'data-revision', 'data-generated-at-ms']);

function integer(value, minimum = 0) {
  return /^(0|[1-9][0-9]*)$/.test(value) && Number.isSafeInteger(Number(value)) && Number(value) >= minimum;
}

function metadata(root) {
  if (!root || root.tagName !== 'SECTION' || root.id !== 'session-index-result') return null;
  const d = root.dataset;
  if (!selections.has(d.selection) || d.invalidSource !== 'false' ||
    !['true', 'false'].includes(d.invalidLimit) || !['true', 'false'].includes(d.countsComplete) ||
    !integer(d.limit, 1) || Number(d.limit) > 1000 || !integer(d.revision, 1) ||
    !integer(d.generatedAtMs) || !d.runId || !/^[a-zA-Z0-9-]{1,128}$/.test(d.runId) ||
    !integer(d.total) || !integer(d.shown) || Number(d.shown) > Number(d.total) ||
    Number(d.shown) > Number(d.limit)) return null;
  return { selection: d.selection, limit: Number(d.limit), runId: d.runId, revision: Number(d.revision) };
}

function safeTree(root) {
  for (const element of [root, ...root.querySelectorAll('*')]) {
    if (!tags.has(element.tagName)) return false;
    for (const { name, value } of element.attributes) {
      if (!attrs.has(name)) return false;
      if (name === 'id' && element !== root) return false;
      if (name === 'href' && !/^\/\?source=(all|claude|codex)&limit=[1-9][0-9]{0,3}$/.test(value)) return false;
    }
  }
  return true;
}

// Parse in a template's inert document; no node enters the live DOM until its full tree is validated.
export function parseFragment(html, document) {
  if (/<\s*(?:!doctype|html|head|body)\b/i.test(html)) return [];
  const template = document.createElement('template');
  template.innerHTML = html;
  if ([...template.content.childNodes].some(n => n.nodeType !== 1 && (n.nodeType !== 3 || n.textContent.trim()))) return [];
  return [...template.content.children];
}

export function createFragmentGuard({ getRoot, replaceRoot, setWarning, parse }) {
  const initial = metadata(getRoot());
  let view = { selection: initial?.selection ?? null, limit: initial?.limit ?? 50, generation: 0 };
  let accepted = initial;
  const retired = new Set();
  const current = captured => captured.generation === view.generation &&
    captured.selection === view.selection && captured.limit === view.limit;
  function fail(captured) {
    if (current(captured)) setWarning(true);
    return false;
  }
  return {
    capture: () => ({ ...view }),
    setView(selection, limit) { view = { selection, limit, generation: view.generation + 1 }; },
    fail,
    accept(captured, response) {
      if (!current(captured)) return false;
      if (response.status !== 200 || !/^text\/html(?:\s*;|$)/i.test(response.contentType ?? '')) return fail(captured);
      let roots;
      try { roots = parse(response.html); } catch { return fail(captured); }
      const next = roots.length === 1 ? metadata(roots[0]) : null;
      if (!next || !safeTree(roots[0])) return fail(captured);
      if (next.selection !== view.selection || next.limit !== view.limit || retired.has(next.runId) ||
        (accepted?.runId === next.runId && next.revision < accepted.revision)) return false;
      if (accepted && accepted.runId !== next.runId) retired.add(accepted.runId);
      accepted = next;
      replaceRoot(roots[0]);
      setWarning(false);
      return true;
    },
  };
}
