import * as fs from 'node:fs';
import { join } from 'node:path';
import { readSessionMeta } from './session-meta.js';

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const ROLLOUT = new RegExp(`^rollout-[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}-[0-9]{2}-[0-9]{2}-${UUID}(?:_${UUID})?\\.jsonl$`, 'i');
const PART = [/^[0-9]{4}$/, /^(0[1-9]|1[0-2])$/, /^(0[1-9]|[12][0-9]|3[01])$/];

function empty(rootState) {
  return { sessions: [], rootState, complete: false,
    skippedFiles: 0, skippedDirectories: 0 };
}

function rootState(path, operations) {
  try {
    const stat = operations.lstatSync(path, { throwIfNoEntry: false });
    if (!stat) return 'missing';
    if (!stat.isDirectory()) return 'unavailable';
    operations.readdirSync(path);
    return 'available';
  } catch {
    return 'unavailable';
  }
}

export function scanCodexSessions(home, operations = fs) {
  const homeState = rootState(home, operations);
  if (homeState !== 'available') return empty(homeState);
  const sessionsRoot = join(home, 'sessions');
  const sessionsState = rootState(sessionsRoot, operations);
  if (sessionsState !== 'available') return empty(sessionsState);

  const report = empty('available');
  const representatives = new Map();
  function walk(dir, depth, parts) {
    let entries;
    try { entries = operations.readdirSync(dir, { withFileTypes: true }); }
    catch { report.skippedDirectories++; return; }
    for (const entry of entries) {
      const path = join(dir, entry.name);
      if (depth < 3) {
        if (!PART[depth].test(entry.name) || !entry.isDirectory()) continue;
        try {
          if (!operations.lstatSync(path).isDirectory()) continue;
        } catch { report.skippedDirectories++; continue; }
        walk(path, depth + 1, [...parts, entry.name]);
        continue;
      }
      if (!entry.name.endsWith('.jsonl') || !entry.name.startsWith('rollout-')) continue;
      if (!entry.isFile()) continue;
      if (!ROLLOUT.test(entry.name)) { report.skippedFiles++; continue; }
      let before;
      try { before = operations.lstatSync(path); }
      catch { report.skippedFiles++; continue; }
      if (!before.isFile()) continue;
      const meta = readSessionMeta(path, home, operations);
      if (meta.kind === 'excluded') continue;
      if (meta.kind !== 'session') { report.skippedFiles++; continue; }
      let after;
      try { after = operations.lstatSync(path); }
      catch { report.skippedFiles++; continue; }
      if (!after.isFile() || before.dev !== after.dev || before.ino !== after.ino
        || before.size !== after.size || before.mtimeMs !== after.mtimeMs) {
        report.skippedFiles++;
        continue;
      }
      const relativePath = [...parts, entry.name].join('/');
      const current = representatives.get(meta.id);
      if (!current || after.mtimeMs > current.mtimeMs
        || (after.mtimeMs === current.mtimeMs && relativePath < current.relativePath)) {
        representatives.set(meta.id, { relativePath, sourceId: 'codex', sessionId: meta.id,
          projectPath: meta.cwd, projectPathKind: 'cwd', sizeBytes: after.size,
          mtimeMs: after.mtimeMs });
      }
    }
  }
  walk(sessionsRoot, 0, []);
  report.complete = report.skippedFiles === 0 && report.skippedDirectories === 0;
  report.sessions = [...representatives.values()].map(({ relativePath, ...session }) => session);
  return report;
}
