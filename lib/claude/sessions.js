import * as fs from 'node:fs';
import { join } from 'node:path';

/**
 * Scan direct regular .jsonl files without opening journals or following symlinks.
 * Returns { sessions: [{ projectName, sessionId, sizeBytes, mtimeMs }],
 * rootState: 'available' | 'missing' | 'unavailable', skippedProjects, skippedFiles }.
 * Counters describe inaccessible candidates, never ignored artifacts or inferred files.
 * The optional synchronous filesystem operations allow deterministic fault/privacy tests.
 */
export function scanSessions(root, operations = fs) {
  const report = { sessions: [], rootState: 'available', skippedProjects: 0, skippedFiles: 0 };
  let projects;
  try {
    const stat = operations.lstatSync(root, { throwIfNoEntry: false });
    if (!stat) return { ...report, rootState: 'missing' };
    if (!stat.isDirectory()) return { ...report, rootState: 'unavailable' };
    projects = operations.readdirSync(root, { withFileTypes: true });
  } catch {
    return { ...report, rootState: 'unavailable' };
  }
  for (const project of projects) {
    if (!project.isDirectory()) continue;
    const projectPath = join(root, project.name);
    let files;
    try {
      if (!operations.lstatSync(projectPath).isDirectory()) continue;
      files = operations.readdirSync(projectPath, { withFileTypes: true });
    } catch {
      report.skippedProjects++;
      continue;
    }
    for (const file of files) {
      if (!file.isFile() || !file.name.endsWith('.jsonl')) continue;
      let stat;
      try {
        stat = operations.lstatSync(join(projectPath, file.name));
      } catch {
        report.skippedFiles++;
        continue;
      }
      if (!stat.isFile()) continue;
      report.sessions.push({ projectName: project.name, sessionId: file.name.slice(0, -6),
        sizeBytes: stat.size, mtimeMs: stat.mtimeMs });
    }
  }
  return report;
}
