import { esc } from './layout.js';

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
  return `<section class="session-index">
<h1>Session index</h1>
<p class="sub">Showing ${esc(page.sessions.length)} of ${esc(page.total)} available sessions</p>
<div class="table-wrap"><table aria-label="Sessions">
<thead><tr><th scope="col">Session</th><th scope="col">Project</th><th scope="col" class="num">Bytes</th><th scope="col">Modified</th></tr></thead>
<tbody>${page.sessions.map(renderRow).join('\n')}</tbody>
</table></div>
</section>`;
}
