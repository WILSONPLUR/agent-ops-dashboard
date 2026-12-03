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
    !integer(d.generatedAtMs) || Number(d.generatedAtMs) > 8640000000000000 ||
    !d.runId || !/^[a-zA-Z0-9-]{1,128}$/.test(d.runId) ||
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

function completeTree(root) {
  const elements = [...root.querySelectorAll('*')];
  const text = tag => elements.filter(element => element.tagName === tag).map(element => element.textContent ?? '');
  const rows = elements.filter(element => element.tagName === 'TR');
  const cells = elements.filter(element => element.tagName === 'TD');
  const headers = text('TH');
  const times = elements.filter(element => element.tagName === 'TIME');
  const paragraphs = text('P');
  const statusLines = elements.filter(element => element.tagName === 'P' &&
    element.textContent?.startsWith('Last attempted:'));
  const data = root.dataset;
  const footer = [...root.children].at(-1);
  if (text('H2').filter(value => value === 'Session index').length !== 1 ||
    !paragraphs.some(value => value.includes(`Found: ${data.total}; shown: ${data.shown}.`)) ||
    text('STRONG').filter(value => value.startsWith('Claude Code (claude):')).length !== 1 ||
    text('STRONG').filter(value => value.startsWith('Codex (codex):')).length !== 1 ||
    ['Complete:', 'Skipped files:', 'Last attempted:'].some(prefix =>
      paragraphs.filter(value => value.startsWith(prefix)).length !== 2) ||
    !paragraphs.some(value => value.startsWith('Codex project, bytes and modified time')) ||
    !paragraphs.some(value => value.startsWith('Recently modified means')) ||
    footer?.tagName !== 'P' || footer.getAttribute('class') !== 'dim' ||
    !footer.textContent.startsWith('Result generated: ') ||
    !text('A').includes('Refresh') ||
    statusLines.some(element => element.querySelectorAll('time').length !==
      (element.textContent.includes('Last attempted: Not checked') ? 0 : 1) +
      (element.textContent.includes('last complete check: No complete check yet') ? 0 : 1)) ||
    times.some(element => !element.getAttribute('datetime') ||
      !Number.isFinite(Date.parse(element.getAttribute('datetime'))))) return false;
  const shown = Number(data.shown);
  if (footer.querySelector('time')?.getAttribute('datetime') !==
    new Date(Number(data.generatedAtMs)).toISOString()) return false;
  if (shown > 0 && (elements.filter(element => element.tagName === 'TABLE').length !== 1 ||
    rows.length !== shown + 1 || cells.length !== shown * 7 ||
    headers.join('|') !== 'Source|Session ID|Project|Bytes|Modified|Verified|Status' ||
    cells.some((element, index) => !element.textContent.trim() ||
      element.getAttribute('data-label') !== headers[index % 7] ||
      ([4, 5].includes(index % 7) && element.querySelectorAll('time').length !== 1)) ||
    times.length < shown * 2 + 1)) return false;
  if (shown === 0 && data.countsComplete === 'true' &&
    !paragraphs.some(value => value.includes('No sessions found.'))) return false;
  return true;
}

// Parse in a template's inert document; no node enters the live DOM until its full tree is validated.
export function parseFragment(html, document) {
  if (/<\s*(?:!doctype|html|head|body)\b/i.test(html) || !/<\/section\s*>\s*$/i.test(html)) return [];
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
      if (!next || !safeTree(roots[0]) || !completeTree(roots[0])) return fail(captured);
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

export function createRefreshLoop({ guard, visible, fetchResult, setTimer = setTimeout, clearTimer = clearTimeout }) {
  let timer = null;
  let active = null;
  let immediate = false;
  let stopped = false;
  function cancelTimer() {
    if (timer !== null) clearTimer(timer);
    timer = null;
  }
  const eligible = () => !stopped && visible() && selections.has(guard.capture().selection);
  function schedule() {
    cancelTimer();
    if (eligible()) timer = setTimer(() => { timer = null; void request(); }, 2000);
  }
  async function request() {
    cancelTimer();
    if (!eligible()) return;
    if (active) { immediate = true; return; }
    const controller = new AbortController();
    active = controller;
    immediate = false;
    const captured = guard.capture();
    try {
      const result = await fetchResult(captured, controller.signal);
      if (active === controller) guard.accept(captured, result);
    } catch { if (active === controller) guard.fail(captured); }
    finally {
      if (active === controller) {
        active = null;
        if (immediate && eligible()) void request();
        else schedule();
      }
    }
  }
  function cancelActive() {
    if (active) {
      const controller = active;
      active = null;
      controller.abort();
    }
  }
  return {
    start: schedule,
    stop() { stopped = true; cancelTimer(); cancelActive(); },
    visibilityChanged() { cancelTimer(); cancelActive(); if (eligible()) void request(); },
    setView(selection, limit) { guard.setView(selection, limit); cancelTimer(); cancelActive(); if (eligible()) void request(); },
  };
}

export function startSessionIndex(document, window) {
  let root = document.getElementById('session-index-result');
  const form = document.querySelector('form[action="/"]');
  if (!root || !form) return;
  const warning = document.createElement('p');
  warning.className = 'note';
  warning.setAttribute('role', 'status');
  warning.hidden = true;
  root.before(warning);
  const guard = createFragmentGuard({ getRoot: () => root,
    replaceRoot(next) { root.replaceWith(next); root = next; },
    setWarning(stale) {
      warning.hidden = !stale;
      warning.textContent = stale ? 'Update failed. The previous result and verification times are preserved; retrying automatically.' : '';
    },
    parse: html => parseFragment(html, document),
  });
  const loop = createRefreshLoop({ guard, visible: () => document.visibilityState === 'visible',
    async fetchResult(view, signal) {
      const controller = new AbortController();
      const abort = () => controller.abort();
      signal.addEventListener('abort', abort, { once: true });
      const timeout = setTimeout(() => controller.abort(), 10000);
      try {
        const query = new URLSearchParams(window.location.search);
        const response = await window.fetch('/fragments/session-index?' + query, {
          cache: 'no-store', credentials: 'same-origin', redirect: 'error', signal: controller.signal,
        });
        return { status: response.status, contentType: response.headers.get('content-type'), html: await response.text() };
      } finally { clearTimeout(timeout); signal.removeEventListener('abort', abort); }
    },
  });
  function navigate(url) {
    const sources = url.searchParams.getAll('source');
    const selection = sources.length === 0 ? 'all' : sources.length === 1 && selections.has(sources[0]) ? sources[0] : null;
    const limits = url.searchParams.getAll('limit');
    const limit = limits.length === 1 && integer(limits[0], 1) && Number(limits[0]) <= 1000 ? Number(limits[0]) : 50;
    form.elements.source.value = selection ?? '';
    form.elements.limit.value = String(limit);
    loop.setView(selection, limit);
  }
  form.addEventListener('submit', event => {
    if (!selections.has(form.elements.source.value)) return;
    event.preventDefault();
    const url = new URL('/', window.location.href);
    url.search = new URLSearchParams({ source: form.elements.source.value, limit: form.elements.limit.value });
    window.history.pushState(null, '', url);
    navigate(url);
  });
  window.addEventListener('popstate', () => navigate(new URL(window.location.href)));
  document.addEventListener('visibilitychange', () => loop.visibilityChanged());
  window.addEventListener('pagehide', () => loop.stop(), { once: true });
  loop.start();
  return loop;
}

if (typeof document !== 'undefined') startSessionIndex(document, window);
