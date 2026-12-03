#!/usr/bin/env node
// git does not store file mtimes: after a clone every fixture session carries the same mtime (the
// checkout moment). Anything that sorts or buckets sessions by mtime then sees six identical dates.
// This pins each session file's mtime to its own last `timestamp`, the way it was written.
// Runs before `verify` and `demo` (see package.json), safe to run any time.
import { readdirSync, readFileSync, statSync, utimesSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'claude-home', 'projects');

let pinned = 0;
for (const project of readdirSync(root)) {
  const dir = join(root, project);
  if (!statSync(dir).isDirectory()) continue;
  for (const name of readdirSync(dir)) {
    const file = join(dir, name);
    if (!name.endsWith('.jsonl') || !statSync(file).isFile()) continue;
    const stamps = readFileSync(file, 'utf8')
      .split('\n')
      .map((line) => { try { return JSON.parse(line).timestamp; } catch { return undefined; } })
      .filter(Boolean)
      .sort();
    if (!stamps.length) continue;
    const last = new Date(stamps[stamps.length - 1]);
    utimesSync(file, last, last);
    pinned += 1;
  }
}
const codexRoot = join(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'codex-home', 'sessions');
for (const year of readdirSync(codexRoot)) {
  for (const month of readdirSync(join(codexRoot, year))) {
    for (const day of readdirSync(join(codexRoot, year, month))) {
      const dir = join(codexRoot, year, month, day);
      for (const name of readdirSync(dir)) {
        if (!name.endsWith('.jsonl')) continue;
        const file = join(dir, name);
        if (!statSync(file).isFile()) continue;
        const first = readFileSync(file, 'utf8').split('\n', 1)[0];
        let timestamp;
        try { timestamp = JSON.parse(first).timestamp; } catch { continue; }
        if (!timestamp) continue;
        const date = new Date(timestamp);
        if (Number.isNaN(date.getTime())) continue;
        utimesSync(file, date, date);
        pinned++;
      }
    }
  }
}
console.log(`fixture mtimes pinned: ${pinned} session files`);
