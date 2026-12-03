import { esc, empty } from './layout.js';

function renderTime(ms) {
  if (ms === null) return 'Not yet verified';
  const iso = new Date(ms).toISOString();
  return `<time datetime="${esc(iso)}">${esc(iso.replace('T', ' ').replace('Z', ' UTC'))}</time>`;
}

function renderSourceStatus(source) {
  const state = source.rootState === null ? 'Not checked'
    : source.rootState === 'missing' ? 'Missing: home or sessions directory not found'
      : source.rootState === 'unavailable' ? 'Unavailable: check access permissions'
        : !source.complete ? 'Partial result'
          : source.knownCount === 0 ? 'Empty: fully checked' : 'Available: fully checked';
  return `<div class="${source.complete ? 'sub' : 'note'}"><strong>${esc(source.label)} (${esc(source.sourceId)}): ${esc(state)}</strong>
<p>Complete: ${esc(source.complete)}; known sessions: ${esc(source.knownCount)}; stale sessions: ${esc(source.staleCount)}.</p>
<p>Skipped files: ${esc(source.skippedFiles)}; Inaccessible directories: ${esc(source.skippedDirectories)}${source.skippedDirectories ? '; file count inside is unknown' : ''}.</p>
<p>Last attempted: ${source.attemptedAtMs === null ? 'Not checked' : renderTime(source.attemptedAtMs)}; last complete check: ${source.lastCompleteAtMs === null ? 'No complete check yet' : renderTime(source.lastCompleteAtMs)}.</p>
</div>`;
}

export function renderIndexResult(page) {
  const fields = { selection: page.selection, 'invalid-source': page.invalidSource,
    limit: page.limit, 'invalid-limit': page.invalidLimit, total: page.total, shown: page.shown,
    'counts-complete': page.countsComplete, 'run-id': page.runId, revision: page.revision,
    'generated-at-ms': page.generatedAtMs };
  const attributes = Object.entries(fields).map(([key, value]) => `data-${key}="${esc(value)}"`).join(' ');
  const notes = [];
  if (page.invalidLimit) notes.push('Choose one number from 1 to 1000. Using the default of 50.');
  if (page.invalidSource) notes.push('Unknown source. Choose all, claude or codex. Automatic updates are paused.');
  const rows = page.sessions.map(row => `<tr>
<td data-label="Source">${esc(row.sourceId === 'claude' ? 'Claude Code' : 'Codex')}</td>
<td class="id" data-label="Session ID">${esc(row.sessionId)}</td>
<td class="project-path" data-label="Project">${esc(row.projectPathKind === 'derived' ? 'Derived path' : 'Working directory')}: ${esc(row.projectPath)}</td>
<td class="num" data-label="Bytes">${esc(row.sizeBytes)}</td>
<td data-label="Modified">${renderTime(row.mtimeMs)}</td>
<td data-label="Verified">${renderTime(row.verifiedAtMs)}</td>
<td data-label="Status">${row.stale ? 'Stale' : 'Verified'}${row.recentlyModified ? '; Recently modified' : ''}</td>
</tr>`).join('\n');
  const table = `<div class="table-wrap"><table aria-label="Sessions"><thead><tr>${
    ['Source', 'Session ID', 'Project', 'Bytes', 'Modified', 'Verified', 'Status']
      .map(label => `<th scope="col">${label}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
  const refresh = `/?source=${encodeURIComponent(page.selection)}&amp;limit=${page.limit}`;
  return `<section id="session-index-result" class="session-index" ${attributes}>
<h2>Session index</h2>
${notes.map(note => `<p class="note">${esc(note)}</p>`).join('')}
<p class="sub">Found: ${esc(page.total ?? 'unavailable')}; shown: ${esc(page.shown ?? 'unavailable')}. Completeness: ${page.countsComplete ? 'confirmed' : 'not confirmed'}.</p>
${page.sources.map(renderSourceStatus).join('')}
${page.invalidSource ? '' : `<a href="${refresh}">Refresh</a>`}
${page.invalidSource ? '' : rows ? table : page.countsComplete ? empty('No sessions found.') : ''}
<p class="dim">Codex project, bytes and modified time come from the newest verified file of each conversation.</p>
<p class="dim">Recently modified means a journal changed 0–60 seconds ago; it does not indicate the agent’s work state or confirm that stale data is current.</p>
<p class="dim">Result generated: ${renderTime(page.generatedAtMs)}</p>
</section>`;
}

export function renderIndexPage(page) {
  const options = [['all', 'All sources'], ['claude', 'Claude Code'], ['codex', 'Codex']]
    .map(([value, label]) => `<option value="${value}"${page.selection === value ? ' selected' : ''}>${label}</option>`).join('');
  return `<div class="session-index"><h1>Session index</h1>
<form class="toolbar search" method="get" action="/">
<label for="session-source">Source</label><select id="session-source" name="source">${page.invalidSource ? '<option value="" selected disabled>Choose a source</option>' : ''}${options}</select>
<label for="session-limit">Rows</label><input id="session-limit" name="limit" value="${esc(page.limit)}" type="text" inputmode="numeric" aria-describedby="limit-help">
<button type="submit">Show</button><span id="limit-help" class="dim">1–1000, digits only</span>
</form>${renderIndexResult(page)}</div>`;
}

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
