import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { sessionMetadata } from './oracle.js';

test('AC-13/14: shared Claude scan distinguishes missing, empty, unavailable and partial', async (t) => {
  const { scanClaudeSessions } = await import('../lib/claude/index.js');
  const root = fs.mkdtempSync(join(tmpdir(), 'shared-claude-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  assert.equal(scanClaudeSessions(join(root, 'absent')).rootState, 'missing');
  fs.mkdirSync(join(root, 'projects'));
  assert.deepEqual(scanClaudeSessions(root), {
    sessions: [], rootState: 'available', complete: true, skippedFiles: 0, skippedDirectories: 0,
  });
  const project = join(root, 'projects', '-demo');
  fs.mkdirSync(project);
  fs.writeFileSync(join(project, 'one.jsonl'), 'private content must not be read');
  const calls = [];
  const operations = new Proxy(fs, { get(target, name) {
    if (typeof target[name] !== 'function') return target[name];
    return (...args) => {
      calls.push(name);
      if (name === 'readFileSync' || name === 'openSync') throw new Error('content read');
      return target[name](...args);
    };
  } });
  assert.equal(scanClaudeSessions(root, operations).sessions.length, 1);
  assert.ok(!calls.includes('readFileSync') && !calls.includes('openSync'));
  const denied = { ...fs, readdirSync(path, options) {
    if (path === project) throw new Error('denied');
    return fs.readdirSync(path, options);
  } };
  assert.deepEqual(scanClaudeSessions(root, denied), {
    sessions: [], rootState: 'available', complete: false, skippedFiles: 0, skippedDirectories: 1,
  });
  const noRoot = { ...fs, readdirSync() { throw new Error('denied'); } };
  assert.equal(scanClaudeSessions(root, noRoot).rootState, 'unavailable');
});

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

test('AC-07/09: missing, empty and unreadable roots have distinct reports', async (t) => {
  const { scanSessions } = await import('../lib/claude/sessions.js');
  const { root } = tree(t);
  assert.equal(scanSessions(join(root, 'missing')).rootState, 'missing');
  const empty = join(root, 'empty');
  fs.mkdirSync(empty);
  assert.deepEqual(scanSessions(empty), {
    sessions: [], rootState: 'available', skippedProjects: 0, skippedFiles: 0,
  });
  const denied = { ...fs, readdirSync() { throw new Error('private OS error'); } };
  assert.deepEqual(scanSessions(root, denied), {
    sessions: [], rootState: 'unavailable', skippedProjects: 0, skippedFiles: 0,
  });
});

test('AC-08/09/10: isolate failures and count each inaccessible candidate exactly once', async (t) => {
  const { scanSessions } = await import('../lib/claude/sessions.js');
  const { root, project } = tree(t);
  fs.mkdirSync(join(root, 'private-project'));
  fs.mkdirSync(join(root, 'vanished-project'));
  fs.writeFileSync(join(project, 'vanished.jsonl'), 'gone');
  const operations = {
    ...fs,
    readdirSync(path, options) {
      if (path === join(root, 'private-project')) throw new Error('secret denied');
      return fs.readdirSync(path, options);
    },
    lstatSync(path) {
      if (path.endsWith('vanished.jsonl') || path.endsWith('vanished-project')) {
        throw new Error('secret disappeared');
      }
      return fs.lstatSync(path);
    },
  };
  const report = scanSessions(root, operations);
  assert.equal(report.rootState, 'available');
  assert.equal(report.skippedProjects, 2);
  assert.equal(report.skippedFiles, 1);
  assert.deepEqual(report.sessions.map(s => s.sessionId).sort(), ['broken', 'empty']);
  assert.doesNotMatch(JSON.stringify(report), /secret|private-project|vanished/);
  const allDenied = { ...fs, readdirSync(path, options) {
    if (path !== root) throw new Error('denied');
    return fs.readdirSync(path, options);
  } };
  assert.equal(scanSessions(root, allDenied).skippedProjects, 3);
  assert.equal(scanSessions(root, allDenied).sessions.length, 0);
  assert.equal(scanSessions(root, allDenied).skippedFiles, 0);
});

test('AC-07: a source containing only unrelated entries is available and empty', async (t) => {
  const { scanSessions } = await import('../lib/claude/sessions.js');
  const { root, project } = tree(t);
  fs.unlinkSync(join(project, 'empty.jsonl'));
  fs.unlinkSync(join(project, 'broken.jsonl'));
  fs.writeFileSync(join(root, 'unrelated.jsonl'), 'not a project');
  assert.deepEqual(scanSessions(root), {
    sessions: [], rootState: 'available', skippedProjects: 0, skippedFiles: 0,
  });
});

test('AC-08/10: independent project, file and disappearing-file failures preserve exact results', async (t) => {
  const { scanSessions } = await import('../lib/claude/sessions.js');
  for (const scenario of ['project', 'file', 'disappearing', 'all-files']) {
    await t.test(scenario, (t) => {
      const { root, project } = tree(t);
      const deniedProject = join(root, 'private-project');
      fs.mkdirSync(deniedProject);
      const byId = (a, b) => a.sessionId < b.sessionId ? -1 : a.sessionId > b.sessionId ? 1 : 0;
      const expected = sessionMetadata(root).sort(byId);
      const operations = {
        ...fs,
        readdirSync(path, options) {
          if (scenario === 'project' && path === deniedProject) throw new Error('secret denied');
          return fs.readdirSync(path, options);
        },
        lstatSync(path, options) {
          if (path === join(project, 'broken.jsonl') && scenario === 'disappearing') fs.unlinkSync(path);
          if ((scenario === 'file' && path === join(project, 'broken.jsonl'))
            || (scenario === 'all-files' && path.endsWith('.jsonl'))) throw new Error('secret metadata denied');
          return fs.lstatSync(path, options);
        },
      };
      const report = scanSessions(root, operations);
      report.sessions.sort(byId);
      assert.deepEqual(report, {
        sessions: scenario === 'project' ? expected : scenario === 'all-files' ? []
          : expected.filter(session => session.sessionId !== 'broken'),
        rootState: 'available', skippedProjects: scenario === 'project' ? 1 : 0,
        skippedFiles: scenario === 'all-files' ? 2 : scenario === 'project' ? 0 : 1,
      });
    });
  }
});

test('AC-09: controlled access denial never attempts other source operations or changes modes', async (t) => {
  const { scanSessions } = await import('../lib/claude/sessions.js');
  const { root, project } = tree(t);
  const paths = [root, project, join(project, 'empty.jsonl'), join(project, 'broken.jsonl')];
  const before = paths.map(path => fs.lstatSync(path).mode);
  for (const denied of [root, project]) {
    const forbidden = [];
    const operations = new Proxy(fs, { get(target, name) {
      if (typeof target[name] !== 'function') return target[name];
      return (...args) => {
        if (!['lstatSync', 'readdirSync'].includes(name)) {
          forbidden.push(name);
          throw new Error('Forbidden operation');
        }
        if (name === 'readdirSync' && args[0] === denied) throw new Error('secret permission denied');
        return target[name](...args);
      };
    } });
    assert.deepEqual(scanSessions(root, operations), {
      sessions: [], rootState: denied === root ? 'unavailable' : 'available',
      skippedProjects: denied === root ? 0 : 1, skippedFiles: 0,
    });
    assert.deepEqual(forbidden, []);
    assert.deepEqual(paths.map(path => fs.lstatSync(path).mode), before);
  }
});

test('AC-09: real OS access denial preserves root and project permissions', async (t) => {
  const { scanSessions } = await import('../lib/claude/sessions.js');
  for (const scope of ['root', 'project']) {
    await t.test(scope, (t) => {
      const { root, project } = tree(t);
      const path = scope === 'root' ? root : project;
      const originalMode = fs.lstatSync(path).mode & 0o777;
      try {
        fs.chmodSync(path, 0);
        try {
          fs.readdirSync(path);
          t.skip('OS or current identity does not enforce directory mode denial');
          return;
        } catch (error) {
          if (!['EACCES', 'EPERM'].includes(error.code)) throw error;
        }
        const before = fs.lstatSync(path).mode;
        assert.deepEqual(scanSessions(root), {
          sessions: [], rootState: scope === 'root' ? 'unavailable' : 'available',
          skippedProjects: scope === 'root' ? 0 : 1, skippedFiles: 0,
        });
        assert.equal(fs.lstatSync(path).mode, before);
      } finally {
        fs.chmodSync(path, originalMode);
      }
    });
  }
});

test('AC-10: every scan reflects completed additions, edits and removals', async (t) => {
  const { scanSessions } = await import('../lib/claude/sessions.js');
  const { root, project } = tree(t);
  assert.equal(scanSessions(root).sessions.length, 2);
  const path = join(project, 'new.jsonl');
  fs.writeFileSync(path, 'a');
  assert.equal(scanSessions(root).sessions.length, 3);
  fs.writeFileSync(path, 'longer');
  fs.utimesSync(path, 1800000000, 1800000000);
  const changed = scanSessions(root).sessions.find(s => s.sessionId === 'new');
  assert.equal(changed.sizeBytes, 6);
  assert.equal(changed.mtimeMs, 1800000000000);
  fs.unlinkSync(path);
  assert.equal(scanSessions(root).sessions.length, 2);
});
