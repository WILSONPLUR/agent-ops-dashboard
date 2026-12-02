import * as fs from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';

const MAX_BYTES = 1_048_576;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ORDINARY = new Set(['cli', 'vscode', 'exec', 'mcp', 'custom']);
const EXCLUDED = new Set(['subagent', 'internal']);
const SKIPPED = Object.freeze({ kind: 'skipped' });

function within(parent, child) {
  const rel = relative(parent, child);
  return rel && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}

function sameFile(a, b) {
  return a.isFile() && b.isFile() && Number.isSafeInteger(a.dev)
    && Number.isSafeInteger(a.ino) && a.ino !== 0 && a.dev === b.dev && a.ino === b.ino;
}

function checkedFile(path, root, operations) {
  const rootPath = resolve(root);
  const filePath = resolve(path);
  if (!within(rootPath, filePath)) return null;
  const parts = relative(rootPath, filePath).split(sep);
  let current = rootPath;
  const rootStat = operations.lstatSync(current);
  if (!rootStat.isDirectory()) return null;
  for (const part of parts.slice(0, -1)) {
    current = join(current, part);
    if (!operations.lstatSync(current).isDirectory()) return null;
  }
  const stat = operations.lstatSync(filePath);
  if (!stat.isFile()) return null;
  const realRoot = operations.realpathSync(rootPath);
  const realFile = operations.realpathSync(filePath);
  if (!within(realRoot, realFile)) return null;
  return stat;
}

function sourceKind(source) {
  if (typeof source === 'string') return ORDINARY.has(source) && source !== 'custom' ? source : null;
  if (!source || typeof source !== 'object' || Array.isArray(source)) return null;
  const keys = Object.keys(source);
  return keys.length === 1 && (keys[0] === 'custom' || EXCLUDED.has(keys[0])) ? keys[0] : null;
}

function project(firstLine) {
  let record;
  try { record = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(firstLine)); }
  catch { return SKIPPED; }
  if (!record || Array.isArray(record) || record.type !== 'session_meta'
    || !record.payload || typeof record.payload !== 'object' || Array.isArray(record.payload)) {
    return SKIPPED;
  }
  const { id, cwd, source } = record.payload;
  if (typeof id !== 'string' || !UUID.test(id) || typeof cwd !== 'string' || cwd.length === 0) {
    return SKIPPED;
  }
  const kind = sourceKind(source);
  if (!kind) return SKIPPED;
  if (EXCLUDED.has(kind)) return { kind: 'excluded' };
  return { kind: 'session', id: id.toLowerCase(), cwd, sourceKind: kind };
}

export function readSessionMeta(path, root, operations = fs) {
  let fd;
  try {
    const before = checkedFile(path, root, operations);
    if (!before) return SKIPPED;
    const flags = fs.constants.O_RDONLY | (process.platform === 'win32' ? 0 : fs.constants.O_NOFOLLOW);
    fd = operations.openSync(path, flags);
    const opened = operations.fstatSync(fd);
    const current = checkedFile(path, root, operations);
    if (!current || !sameFile(before, opened) || !sameFile(current, opened)) return SKIPPED;

    const chunks = [];
    let bytesRead = 0;
    let lineEnd = -1;
    while (bytesRead < MAX_BYTES) {
      const length = Math.min(4096, MAX_BYTES - bytesRead);
      const buffer = Buffer.allocUnsafe(length);
      const count = operations.readSync(fd, buffer, 0, length, bytesRead);
      if (count === 0) break;
      const chunk = buffer.subarray(0, count);
      const lf = chunk.indexOf(10);
      chunks.push(lf === -1 ? chunk : chunk.subarray(0, lf));
      bytesRead += count;
      if (lf !== -1) { lineEnd = bytesRead - count + lf; break; }
    }
    if (lineEnd === -1 || lineEnd >= MAX_BYTES) return SKIPPED;
    const after = checkedFile(path, root, operations);
    if (!after || !sameFile(after, opened) || !sameFile(operations.fstatSync(fd), opened)) {
      return SKIPPED;
    }
    return project(Buffer.concat(chunks));
  } catch {
    return SKIPPED;
  } finally {
    if (fd !== undefined) {
      try { operations.closeSync(fd); } catch { /* The candidate is already rejected or complete. */ }
    }
  }
}
