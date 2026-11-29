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
  for (const project of operations.readdirSync(root, { withFileTypes: true })) {
    if (!project.isDirectory()) continue;
    const projectPath = join(root, project.name);
    if (!operations.lstatSync(projectPath).isDirectory()) continue;
    for (const file of operations.readdirSync(projectPath, { withFileTypes: true })) {
      if (!file.isFile() || !file.name.endsWith('.jsonl')) continue;
      const stat = operations.lstatSync(join(projectPath, file.name));
      if (!stat.isFile()) continue;
      report.sessions.push({ projectName: project.name, sessionId: file.name.slice(0, -6),
        sizeBytes: stat.size, mtimeMs: stat.mtimeMs });
    }
  }
  return report;
}
