import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { observeRuntime } from './runtime-guard.js';

test('runtime observation detects content reads, transient writes, network attempts and logs', (t) => {
  const home = fs.mkdtempSync(join(tmpdir(), 'runtime-guard-'));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const file = join(home, 'synthetic.jsonl');
  fs.writeFileSync(file, 'synthetic');
  const guard = observeRuntime(home, 'http://127.0.0.1:12345');
  try {
    assert.throws(() => fs.readFileSync(file), /Forbidden source operation/);
    assert.throws(() => fs.writeFileSync(file, 'temporary'), /Forbidden source operation/);
    assert.throws(() => fetch('https://example.invalid'), /Forbidden outgoing connection/);
    console.log('synthetic log marker');
    process.stderr.write('synthetic stderr marker');
  } finally {
    guard.restore();
  }
  assert.deepEqual(guard.events.forbiddenFiles, ['readFileSync', 'writeFileSync']);
  assert.equal(guard.events.externalNetwork.length, 1);
  assert.match(guard.events.logs.join('\n'), /synthetic log marker/);
  assert.match(guard.events.logs.join('\n'), /synthetic stderr marker/);
  assert.equal(fs.readFileSync(file, 'utf8'), 'synthetic');
});
