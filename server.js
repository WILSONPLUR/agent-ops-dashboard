import express from 'express';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { claudeHome, projectsDir, scanSessions } from './lib/claude/index.js';
import { listSources } from './lib/sources.js';
import { prepareSessionIndex } from './lib/session-index.js';
import { renderSessionIndex } from './views/session-index.js';
import { layout } from './views/layout.js';

const here = dirname(fileURLToPath(import.meta.url));
export const app = express();

app.use(express.static(join(here, 'public')));

app.get('/api/health', (req, res) => {
  res.json({ ok: true, sources: listSources(), claudeHome: claudeHome() });
});

app.get('/', (req, res) => {
  const limits = new URL(req.originalUrl, 'http://127.0.0.1').searchParams.getAll('limit');
  const page = prepareSessionIndex(scanSessions(projectsDir()), limits);
  res.type('html').send(layout({
    title: 'agent-ops',
    body: renderSessionIndex(page),
    source: 'Claude Code',
    home: claudeHome(),
  }));
});

const PORT = Number(process.env.PORT || 4180);
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  app.listen(PORT, '127.0.0.1', () => {
    console.log(`agent-ops on http://127.0.0.1:${PORT}  (CLAUDE_HOME=${claudeHome()})`);
  });
}
