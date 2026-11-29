import { esc, empty } from './layout.js';

function renderRow(session) {
  const utc = new Date(session.mtimeMs).toISOString().slice(0, 19).replace('T', ' ') + ' UTC';
  return `<tr>
<td class="id" data-label="Session">${esc(session.sessionId)}</td>
<td data-label="Project"><div class="project">${esc(session.projectName)}</div><div class="project-path">Derived path: ${esc(session.derivedPath)}</div></td>
<td class="num" data-label="Bytes">${esc(session.sizeBytes)}</td>
<td data-label="Modified"><time datetime="${esc(new Date(session.mtimeMs).toISOString().slice(0, 19))}Z">${esc(utc)}</time></td>
</tr>`;
}

export function renderSessionIndex(page) {
  const notes = [];
  if (page.invalidLimit) notes.push('Choose one number from 1 to 1000: digits only, without leading zeros, a sign or spaces. Using the default of 50.');
  if (page.rootState === 'unavailable') notes.push('Unable to read the projects directory. Check access permissions and CLAUDE_HOME.');
  if (page.skippedProjects || page.skippedFiles) notes.push(`Skipped projects: ${page.skippedProjects}; skipped files: ${page.skippedFiles}. Only available sessions are counted.`);
  const noRows = page.rootState === 'missing' ? empty('Projects directory not found. Check CLAUDE_HOME.')
    : page.rootState === 'unavailable' ? '' : empty('No sessions found.');
  const table = `<div class="table-wrap"><table aria-label="Sessions">
<thead><tr><th scope="col">Session</th><th scope="col">Project</th><th scope="col" class="num">Bytes</th><th scope="col">Modified</th></tr></thead>
<tbody>${page.sessions.map(renderRow).join('\n')}</tbody>
</table></div>`;
  return `<section class="session-index">
<h1>Session index</h1>
<p class="sub">Showing ${esc(page.sessions.length)} of ${esc(page.total)} available sessions</p>
<form class="toolbar search" method="get" action="/">
<label for="session-limit">Rows</label>
<input id="session-limit" name="limit" value="${esc(page.limit)}" type="text" inputmode="numeric" aria-describedby="limit-help">
<button type="submit">Apply</button>
<span id="limit-help" class="dim">1–1000, digits only</span>
</form>
${notes.map(note => `<p class="note">${esc(note)}</p>`).join('\n')}
${page.sessions.length ? table : noRows}
</section>`;
}
