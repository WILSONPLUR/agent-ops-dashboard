import express from 'express';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { claudeHome } from './lib/claude/index.js';
import './lib/codex/index.js';
import { createSessionState } from './lib/session-state.js';
import { listSources } from './lib/sources.js';
import { parseSource, projectSessionIndex } from './lib/session-index.js';
import { renderIndexPage, renderIndexResult } from './views/session-index.js';
import { layout } from './views/layout.js';

const here = dirname(fileURLToPath(import.meta.url));
export const app = express();

app.use(express.static(join(here, 'public')));

app.get('/api/health', (req, res) => {
  res.json({ ok: true, sources: listSources(), claudeHome: claudeHome() });
});

const sessionState = createSessionState();
app.get(['/', '/fragments/session-index'], (req, res) => {
  const query = new URL(req.originalUrl, 'http://127.0.0.1').searchParams;
  const sources = query.getAll('source');
  const page = projectSessionIndex(sessionState.refresh(!parseSource(sources).invalidSource),
    sources, query.getAll('limit'));
  res.status(page.invalidSource ? 400 : 200).set('Cache-Control', 'no-store').type('html');
  if (req.path === '/fragments/session-index') return res.send(renderIndexResult(page));
  res.send(layout({
    title: 'agent-ops',
    body: renderIndexPage(page) + '<noscript><p class="note">Automatic updates require JavaScript. Use Show or Refresh to check for changes.</p></noscript>',
    home: claudeHome(),
    head: '<script type="module" src="/session-index.js"></script>',
  }));
});

const PORT = Number(process.env.PORT || 4180);
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  app.listen(PORT, '127.0.0.1', () => {
    console.log(`agent-ops on http://127.0.0.1:${PORT}  (CLAUDE_HOME=${claudeHome()})`);
  });
}
