export function parseLimit(values) {
  if (values.length === 0) return { limit: 50, invalidLimit: false };
  const limit = Number(values[0]);
  if (values.length === 1 && Number.isInteger(limit) && limit >= 1 && limit <= 1000
    && String(limit) === values[0]) return { limit, invalidLimit: false };
  return { limit: 50, invalidLimit: true };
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
