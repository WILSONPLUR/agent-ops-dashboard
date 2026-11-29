import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

function tree(t) {
  const root = fs.mkdtempSync(join(tmpdir(), 'session-scan-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const project = join(root, '-work-my-app');
  fs.mkdirSync(project);
  fs.writeFileSync(join(project, 'empty.jsonl'), '');
  fs.writeFileSync(join(project, 'broken.jsonl'), '{broken');
  fs.utimesSync(join(project, 'broken.jsonl'), 1700000000, 1700000000.125);
  fs.mkdirSync(join(project, 'artifacts'));
  fs.writeFileSync(join(project, 'artifacts', 'nested.jsonl'), 'private');
  fs.writeFileSync(join(project, 'notes.txt'), 'notes');
  fs.mkdirSync(join(project, 'directory.jsonl'));
  return { root, project };
}

test('AC-02/11: only direct regular journals contribute exact metadata, without content reads', async (t) => {
  const { scanSessions } = await import('../lib/claude/sessions.js');
  const { root, project } = tree(t);
  const calls = [];
  const operations = new Proxy(fs, {
    get(target, name) {
      if (typeof target[name] !== 'function') return target[name];
      return (...args) => {
        calls.push(name);
        assert.ok(['readdirSync', 'lstatSync'].includes(name), `forbidden operation: ${name}`);
        return target[name](...args);
      };
    },
  });
  const report = scanSessions(root, operations);
  assert.equal(report.rootState, 'available');
  assert.equal(report.skippedProjects, 0);
  assert.equal(report.skippedFiles, 0);
  assert.deepEqual(report.sessions.map(s => s.sessionId).sort(), ['broken', 'empty']);
  for (const session of report.sessions) {
    const stat = fs.lstatSync(join(project, session.sessionId + '.jsonl'));
    assert.deepEqual(session, {
      projectName: '-work-my-app', sessionId: session.sessionId,
      sizeBytes: stat.size, mtimeMs: stat.mtimeMs,
    });
  }
  assert.ok(calls.includes('lstatSync'));
});

test('AC-02: project and journal symlinks are ignored without affecting counters', async (t) => {
  const { scanSessions } = await import('../lib/claude/sessions.js');
  const { root, project } = tree(t);
  try {
    fs.symlinkSync(project, join(root, 'linked-project'), 'junction');
    fs.symlinkSync(join(project, 'broken.jsonl'), join(project, 'linked.jsonl'), 'file');
  } catch {
    t.skip('OS does not permit creating symlinks');
    return;
  }
  const report = scanSessions(root);
  assert.equal(report.sessions.length, 2);
  assert.equal(report.skippedProjects + report.skippedFiles, 0);
});
