export function parseLimit(values) {
  if (values.length === 0) return { limit: 50, invalidLimit: false };
  const limit = Number(values[0]);
  if (values.length === 1 && Number.isInteger(limit) && limit >= 1 && limit <= 1000
    && String(limit) === values[0]) return { limit, invalidLimit: false };
  return { limit: 50, invalidLimit: true };
}

export function parseSource(values = []) {
  if (values.length === 0) return { selection: 'all', invalidSource: false };
  if (values.length === 1 && ['all', 'claude', 'codex'].includes(values[0])) {
    return { selection: values[0], invalidSource: false };
  }
  return { selection: null, invalidSource: true };
}

export function projectSessionIndex(snapshot, sourceValues = [], limitValues = []) {
  const choice = parseSource(sourceValues);
  const limit = parseLimit(limitValues);
  const selected = choice.invalidSource ? [] : snapshot.sessions.filter(row =>
    choice.selection === 'all' || row.sourceId === choice.selection);
  const ordered = [...selected].sort((a, b) => b.mtimeMs - a.mtimeMs
    || compareText(a.sourceId, b.sourceId) || compareText(a.sessionId, b.sessionId));
  const sessions = ordered.slice(0, limit.limit).map(row => ({ ...row,
    recentlyModified: snapshot.generatedAtMs - row.mtimeMs >= 0
      && snapshot.generatedAtMs - row.mtimeMs <= 60000 }));
  return { ...snapshot, ...choice, ...limit, sessions,
    sources: snapshot.sources.map(source => ({ ...source })),
    total: choice.invalidSource ? null : selected.length,
    shown: choice.invalidSource ? null : sessions.length,
    countsComplete: !choice.invalidSource && snapshot.sources.filter(source =>
      choice.selection === 'all' || source.sourceId === choice.selection).every(source => source.complete) };
}

export function derivedPath(projectName) {
  return projectName.replaceAll('-', '/');
}

function compareText(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function prepareSessionIndex(report, limitValues = []) {
  const selection = parseLimit(limitValues);
  const sessions = [...report.sessions].sort((a, b) => b.mtimeMs - a.mtimeMs
    || compareText(a.projectName, b.projectName) || compareText(a.sessionId, b.sessionId));
  return { ...report, ...selection, total: sessions.length,
    sessions: sessions.slice(0, selection.limit).map(session => ({
      ...session, derivedPath: derivedPath(session.projectName),
    })) };
}
