// Ground truth straight off disk, in plain Node. Shelling out to find / grep / wc / jq would break
// `npm run verify` on Windows and on any machine without jq, so the oracles stay dependency-free.
import { readdirSync, readFileSync, lstatSync } from 'node:fs';
import { join, basename, dirname } from 'node:path';

// Test-created manifests supply IDs/cwds; expected selection uses file metadata only.
export function codexExpected(manifest) {
  const winners = new Map();
  for (const entry of manifest) {
    const stat = lstatSync(entry.path);
    const row = { sourceId: 'codex', sessionId: entry.id.toLowerCase(), projectPath: entry.cwd,
      projectPathKind: 'cwd', sizeBytes: stat.size, mtimeMs: stat.mtimeMs };
    const previous = winners.get(row.sessionId);
    if (!previous || row.mtimeMs > previous.row.mtimeMs ||
      (row.mtimeMs === previous.row.mtimeMs && entry.path < previous.path)) winners.set(row.sessionId, { row, path: entry.path });
  }
  return [...winners.values()].map(({ row }) => row);
}

// `find <dir> -name '*.jsonl' -type f` ; with exactDepth = 2 it is `-mindepth 2 -maxdepth 2`,
// i.e. only <project>/<sessionId>.jsonl, not the subagent transcripts nested deeper.
// lstat, not stat: a symlink is not a session, so the oracle must not follow it.
export function sessionFiles(projectsDir, { exactDepth = null } = {}) {
  const out = [];
  const walk = (dir, depth) => {
    let names;
    try { names = readdirSync(dir); } catch { return; }
    for (const name of names) {
      const p = join(dir, name);
      let st;
      try { st = lstatSync(p); } catch { continue; }
      if (st.isDirectory()) walk(p, depth + 1);
      else if (st.isFile() && name.endsWith('.jsonl') && (exactDepth === null || depth === exactDepth)) out.push(p);
    }
  };
  walk(projectsDir, 1);
  return out.sort();
}

// Metadata-only ground truth for the session index; never parse journal contents.
export function sessionMetadata(projectsDir) {
  return sessionFiles(projectsDir, { exactDepth: 2 }).map(path => {
    const stat = lstatSync(path);
    return { projectName: basename(dirname(path)), sessionId: basename(path).slice(0, -6),
      sizeBytes: stat.size, mtimeMs: stat.mtimeMs };
  });
}

// Decode rendered table cells independently of the production renderer.
export function sessionRows(html) {
  const decode = text => text.replaceAll('&quot;', '"').replaceAll('&gt;', '>')
    .replaceAll('&lt;', '<').replaceAll('&amp;', '&');
  if (html.includes('data-label="Session ID"')) {
    return [...html.matchAll(/<td class="id" data-label="Session ID">([^<]*)<\/td>\s*<td class="project-path" data-label="Project">(?:Derived path|Working directory): ([^<]*)<\/td>\s*<td class="num" data-label="Bytes">(\d+)<\/td>\s*<td data-label="Modified"><time datetime="([^"]+)">([^<]*)<\/time>/g)]
      .map(m => ({ sessionId: decode(m[1]), derivedPath: decode(m[2]), sizeBytes: Number(m[3]),
        mtimeMs: Date.parse(m[4]), utc: m[5] }));
  }
  return [...html.matchAll(/<tr>\s*<td class="id" data-label="Session">([^<]*)<\/td>\s*<td data-label="Project"><div class="project">([^<]*)<\/div><div class="project-path">Derived path: ([^<]*)<\/div><\/td>\s*<td class="num" data-label="Bytes">(\d+)<\/td>\s*<td data-label="Modified"><time datetime="([^"]+)">([^<]*)<\/time>/g)]
    .map(m => ({ sessionId: decode(m[1]), projectName: decode(m[2]), derivedPath: decode(m[3]),
      sizeBytes: Number(m[4]), mtimeMs: Date.parse(m[5]), utc: m[6] }));
}

// `grep -o <needle> | wc -l` : occurrences, not lines. `needle` is a string or a global RegExp.
export function countOccurrences(text, needle) {
  if (needle instanceof RegExp) return (text.match(needle) ?? []).length;
  return text.split(needle).length - 1;
}

export function countAcross(files, needle) {
  return files.reduce((n, f) => n + countOccurrences(readFileSync(f, 'utf8'), needle), 0);
}

// `grep -l <needle> files | wc -l`
export function filesContaining(files, needle) {
  return files.filter((f) => countOccurrences(readFileSync(f, 'utf8'), needle) > 0);
}

// One JSON record per line; a line that is not JSON is skipped, like `jq -n inputs` would error on it.
export function jsonlRecords(files) {
  const records = [];
  for (const f of files) {
    for (const line of readFileSync(f, 'utf8').split('\n')) {
      if (!line.trim()) continue;
      try { records.push(JSON.parse(line)); } catch { /* skip */ }
    }
  }
  return records;
}

const dig = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
const num = (v) => (typeof v === 'number' ? v : 0); // jq `// 0`

// jq: [inputs | select(.type=="assistant") | select(.message.usage)] | unique_by(.message.id)
//     | map(.message.usage.<field> // 0) | add
export function dedupUsageSum(files, field) {
  const seen = new Set();
  let sum = 0;
  for (const r of jsonlRecords(files)) {
    if (r?.type !== 'assistant' || !r.message?.usage) continue;
    const id = r.message.id;
    if (seen.has(id)) continue;
    seen.add(id);
    sum += num(dig(r.message.usage, field));
  }
  return sum;
}

// jq: [inputs | select(.type=="assistant") | .message.usage.<field> // 0] | add
export function naiveUsageSum(files, field) {
  let sum = 0;
  for (const r of jsonlRecords(files)) {
    if (r?.type !== 'assistant') continue;
    sum += num(dig(r.message?.usage, field));
  }
  return sum;
}
