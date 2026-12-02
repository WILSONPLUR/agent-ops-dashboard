import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { codexFixtureHome } from './helpers.js';

const id = 'aaaaaaaa-1111-4111-8111-111111111111';
const base = { type: 'session_meta', payload: { id, cwd: '/synthetic/work', source: 'cli' } };

function tree(t, first, tail = '') {
  const root = fs.mkdtempSync(join(tmpdir(), 'codex-meta-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dir = join(root, 'sessions', '2026', '11', '30');
  fs.mkdirSync(dir, { recursive: true });
  const path = join(dir, `rollout-2026-11-30T12-00-00-${id}.jsonl`);
  fs.writeFileSync(path, first + tail);
  return { root, path, dir };
}

test('AC-03/17: both Codex fixture forms project only the closed metadata fields', async () => {
  const module = await import('../lib/codex/session-meta.js');
  assert.equal(typeof module.readSessionMeta, 'function');
  const dir = join(codexFixtureHome, 'sessions', '2026', '11', '30');
  for (const name of fs.readdirSync(dir).filter(name => name.endsWith('.jsonl'))) {
    const result = module.readSessionMeta(join(dir, name), codexFixtureHome);
    assert.ok(['session', 'excluded', 'skipped'].includes(result.kind));
    assert.doesNotMatch(JSON.stringify(result), /SYNTHETIC_PRIVATE|instructions|message|timestamp/);
  }
});

test('AC-14/17: LF boundary, EOF, invalid first row and long tail obey one cumulative budget', async (t) => {
  const { readSessionMeta } = await import('../lib/codex/session-meta.js');
  for (const source of ['cli', 'vscode']) {
    const prefix = JSON.stringify({ ...base, payload: { ...base.payload, source } }).slice(0, -1)
      + ',"pad":"';
    for (const [label, pad, expected] of [
      ['at-limit', 1048576 - Buffer.byteLength(prefix + '"}\n'), 'session'],
      ['beyond-limit', 1048577 - Buffer.byteLength(prefix + '"}\n'), 'skipped'],
    ]) {
      await t.test(`${source}-${label}`, (t) => {
      const { root, path } = tree(t, prefix + 'x'.repeat(pad) + '"}\n', 'PRIVATE_TAIL'.repeat(10000));
      const reads = [];
      const ops = { ...fs, readSync(fd, buffer, offset, length, position) {
        const n = fs.readSync(fd, buffer, offset, length, position);
        reads.push({ position, requested: length, returned: n });
        return n;
      } };
      assert.equal(readSessionMeta(path, root, ops).kind, expected);
      assert.ok(reads.reduce((sum, read) => sum + read.returned, 0) <= 1048576);
      assert.ok(reads.every(read => read.position >= 0
        && read.position + read.requested <= 1048576));
      });
    }
  }
  for (const first of [JSON.stringify(base), 'bad\n' + JSON.stringify(base) + '\n', '\n' + JSON.stringify(base) + '\n']) {
    const { root, path } = tree(t, first);
    assert.equal(readSessionMeta(path, root).kind, 'skipped');
  }
});

test('AC-03/14/16: known source kinds, exclusions and unknown forms', async (t) => {
  const { readSessionMeta } = await import('../lib/codex/session-meta.js');
  for (const [source, kind] of [
    ['cli', 'session'], ['vscode', 'session'], ['exec', 'session'], ['mcp', 'session'],
    [{ custom: 'do not expose' }, 'session'], [{ subagent: { private: 'x' } }, 'excluded'],
    [{ internal: 'x' }, 'excluded'], ['future', 'skipped'], [{ custom: 1, subagent: 2 }, 'skipped'],
    [undefined, 'skipped'],
  ]) {
    const { root, path } = tree(t, JSON.stringify({ ...base,
      payload: { ...base.payload, source } }) + '\n');
    const result = readSessionMeta(path, root);
    assert.equal(result.kind, kind);
    assert.doesNotMatch(JSON.stringify(result), /do not expose|private/);
  }
});

test('AC-16/17: symlinks and substituted opened files are rejected before content reads', async (t) => {
  const { readSessionMeta } = await import('../lib/codex/session-meta.js');
  const { root, path, dir } = tree(t, JSON.stringify(base) + '\n');
  const outside = join(tmpdir(), `outside-meta-${process.pid}.jsonl`);
  fs.writeFileSync(outside, 'PRIVATE_OUTSIDE\n');
  t.after(() => fs.rmSync(outside, { force: true }));
  let readCount = 0;
  let closeCount = 0;
  const swapped = { ...fs, openSync() { return fs.openSync(outside, 'r'); },
    readSync(...args) { readCount++; return fs.readSync(...args); },
    closeSync(fd) { closeCount++; return fs.closeSync(fd); } };
  assert.equal(readSessionMeta(path, root, swapped).kind, 'skipped');
  assert.equal(readCount, 0);
  assert.equal(closeCount, 1);
  try {
    fs.symlinkSync(path, join(dir, 'linked.jsonl'));
    assert.equal(readSessionMeta(join(dir, 'linked.jsonl'), root).kind, 'skipped');
  } catch (error) {
    if (error.code !== 'EPERM') throw error;
  }
});
