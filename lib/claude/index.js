// Claude Code adapter. Reads ~/.claude, or whatever CLAUDE_HOME points at.
import { homedir } from 'node:os';
import { join } from 'node:path';
import * as fs from 'node:fs';
import { registerSource } from '../sources.js';
import { derivedPath } from '../session-index.js';
import { scanSessions as scanProjectSessions } from './sessions.js';
export { scanSessions } from './sessions.js';

export function claudeHome() {
  return process.env.CLAUDE_HOME || join(homedir(), '.claude');
}

export function projectsDir() {
  return join(claudeHome(), 'projects');
}

export function scanClaudeSessions(home = claudeHome(), operations = fs) {
  const unavailable = state => ({ sessions: [], rootState: state, complete: false,
    skippedFiles: 0, skippedDirectories: 0 });
  try {
    const stat = operations.lstatSync(home, { throwIfNoEntry: false });
    if (!stat) return unavailable('missing');
    if (!stat.isDirectory()) return unavailable('unavailable');
  } catch {
    return unavailable('unavailable');
  }
  const report = scanProjectSessions(join(home, 'projects'), operations);
  if (report.rootState !== 'available') return unavailable(report.rootState);
  const sessions = new Map();
  for (const session of report.sessions) {
    const next = { sourceId: 'claude', sessionId: session.sessionId,
      projectPath: derivedPath(session.projectName), projectPathKind: 'derived',
      sizeBytes: session.sizeBytes, mtimeMs: session.mtimeMs };
    const old = sessions.get(next.sessionId);
    if (!old || next.mtimeMs > old.mtimeMs || (next.mtimeMs === old.mtimeMs
      && next.projectPath < old.projectPath)) sessions.set(next.sessionId, next);
  }
  return { sessions: [...sessions.values()], rootState: 'available',
    complete: report.skippedFiles === 0 && report.skippedProjects === 0,
    skippedFiles: report.skippedFiles, skippedDirectories: report.skippedProjects };
}

export const claude = registerSource({
  id: 'claude',
  label: 'Claude Code',
  home: claudeHome,
  scanSessions: () => scanClaudeSessions(),
});
