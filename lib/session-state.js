import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { getSource, listSources } from './sources.js';

function initial(sourceId, label, homeKey) {
  return { sourceId, label, homeKey, sessions: new Map(), rootState: null, complete: false,
    skippedFiles: 0, skippedDirectories: 0, attemptedAtMs: null, lastCompleteAtMs: null };
}

export function createSessionState({ sources = () => listSources().map(({ id }) => getSource(id)),
  now = Date.now, runId = randomUUID() } = {}) {
  const snapshots = new Map();
  let revision = 0;
  function refresh(scan = true) {
    const adapters = typeof sources === 'function' ? sources() : sources;
    for (const adapter of adapters) {
      let snapshot = snapshots.get(adapter.id);
      if (!snapshot) {
        snapshot = initial(adapter.id, adapter.label, null);
        snapshots.set(adapter.id, snapshot);
      }
      if (!scan) continue;
      const attemptedAtMs = now();
      let report;
      try {
        const homeKey = resolve(adapter.home());
        if (snapshot.homeKey !== homeKey) {
          snapshot = initial(adapter.id, adapter.label, homeKey);
          snapshots.set(adapter.id, snapshot);
        }
        report = adapter.scanSessions();
      } catch {
        report = { rootState: 'unavailable', complete: false, sessions: [],
          skippedFiles: 0, skippedDirectories: 0 };
      }
      const completedAtMs = now();
      const complete = report.rootState === 'available' && report.complete;
      const sessions = complete ? new Map() : new Map([...snapshot.sessions].map(([id, row]) =>
        [id, { ...row, stale: true }]));
      if (report.rootState === 'available') {
        for (const row of report.sessions) {
          sessions.set(row.sessionId, { sourceId: adapter.id, sessionId: row.sessionId,
            projectPath: row.projectPath, projectPathKind: row.projectPathKind,
            sizeBytes: row.sizeBytes, mtimeMs: row.mtimeMs,
            verifiedAtMs: completedAtMs, stale: false });
        }
      }
      Object.assign(snapshot, { sessions, rootState: report.rootState, complete,
        skippedFiles: report.skippedFiles, skippedDirectories: report.skippedDirectories,
        attemptedAtMs, lastCompleteAtMs: complete ? completedAtMs : snapshot.lastCompleteAtMs });
    }
    const sessions = [];
    const statuses = [];
    for (const adapter of adapters) {
      const snapshot = snapshots.get(adapter.id);
      const rows = [...snapshot.sessions.values()];
      sessions.push(...rows.map(row => ({ ...row })));
      statuses.push({ sourceId: adapter.id, label: adapter.label,
        rootState: snapshot.rootState, complete: snapshot.complete,
        skippedFiles: snapshot.skippedFiles, skippedDirectories: snapshot.skippedDirectories,
        attemptedAtMs: snapshot.attemptedAtMs, lastCompleteAtMs: snapshot.lastCompleteAtMs,
        knownCount: rows.length, staleCount: rows.filter(row => row.stale).length });
    }
    return { sessions, sources: statuses, runId, revision: ++revision, generatedAtMs: now() };
  }
  return { refresh };
}
