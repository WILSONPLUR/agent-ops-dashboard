// Test-only observation of complete requests. Install after importing the server;
// restore before assertions, snapshots, test-data changes or reporting results.
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { syncBuiltinESMExports } from 'node:module';
import { resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { format } from 'node:util';

export function observeRuntime(home, base, codexHome = null) {
  const source = resolve(home);
  const codex = codexHome === null ? null : resolve(codexHome);
  const allowed = new URL(base);
  const events = { metadata: [], forbiddenFiles: [], externalNetwork: [], logs: [], reads: [], descriptors: [] };
  const descriptors = new Map();
  const restorers = [];
  function replace(target, name, replacement) {
    const original = target[name];
    target[name] = replacement(original);
    restorers.push(() => { target[name] = original; });
  }
  function sourceKind(value) {
    if (value instanceof URL) value = fileURLToPath(value);
    if (Buffer.isBuffer(value)) value = value.toString();
    if (typeof value !== 'string') return null;
    const path = resolve(value);
    if (path === source || path.startsWith(source + sep)) return 'claude';
    if (codex && (path === codex || path.startsWith(codex + sep))) return 'codex';
    return null;
  }
  function forbidden(name) {
    events.forbiddenFiles.push(name);
    throw new Error('Forbidden source operation');
  }
  for (const name of Object.keys(fs)) {
    if (typeof fs[name] !== 'function' || /^[A-Z]/.test(name)) continue;
    replace(fs, name, original => function (...args) {
      const descriptor = descriptors.get(args[0]);
      if (descriptor) {
        if (name === 'readSync') {
          const [, buffer, offset, length, position] = args;
          if (descriptor.ended || position !== descriptor.next || length !== 1 || position + length > 1048576) return forbidden(name);
          const count = original.apply(this, args);
          descriptor.next += count;
          descriptor.ended = count === 0 || buffer[offset] === 10;
          events.reads.push({ path: descriptor.path, position, requested: length, returned: count });
          return count;
        }
        if (!['fstatSync', 'closeSync'].includes(name)) return forbidden(name);
        const result = original.apply(this, args);
        if (name === 'closeSync') { descriptors.delete(args[0]); events.descriptors.push('close'); }
        return result;
      }
      if (typeof args[0] === 'number' && ['readSync', 'readFileSync', 'writeSync', 'writeFileSync'].includes(name)) return forbidden(name);
      const kinds = args.slice(0, 2).map(sourceKind);
      if (kinds.some(Boolean)) {
        if (name === 'openSync' && kinds[0] === 'codex') {
          const flags = args[1];
          if (typeof flags !== 'number' || (flags & 3) !== fs.constants.O_RDONLY ||
            flags & (fs.constants.O_CREAT | fs.constants.O_TRUNC | fs.constants.O_APPEND)) return forbidden(name);
          const fd = original.apply(this, args);
          descriptors.set(fd, { path: args[0], next: 0, ended: false });
          events.descriptors.push('open');
          return fd;
        }
        if (!['readdirSync', 'lstatSync'].includes(name) && !(name === 'realpathSync' && kinds[0] === 'codex')) return forbidden(name);
        events.metadata.push(name);
      }
      return original.apply(this, args);
    });
  }
  function permit(url) {
    const destination = new URL(url);
    if (destination.origin !== allowed.origin) {
      events.externalNetwork.push(destination.origin);
      throw new Error('Forbidden outgoing connection');
    }
  }
  replace(globalThis, 'fetch', original => function (input, options) {
    permit(typeof input === 'string' || input instanceof URL ? input : input.url);
    return original(input, options);
  });
  for (const [module, protocol] of [[http, 'http:'], [https, 'https:']]) {
    for (const name of ['request', 'get']) {
      replace(module, name, original => function (input, ...args) {
        permit(typeof input === 'string' || input instanceof URL ? input
          : `${input.protocol || protocol}//${input.hostname || input.host || 'localhost'}:${input.port || (protocol === 'http:' ? 80 : 443)}`);
        return original.call(this, input, ...args);
      });
    }
  }
  replace(net.Socket.prototype, 'connect', original => function (...args) {
    const first = Array.isArray(args[0]) ? args[0][0] : args[0];
    const options = typeof first === 'object' ? first : { port: first, host: args[1] };
    if (options.path || options.host !== allowed.hostname || String(options.port) !== allowed.port) {
      events.externalNetwork.push('socket');
      throw new Error('Forbidden outgoing socket');
    }
    return original.apply(this, args);
  });
  for (const name of ['log', 'info', 'warn', 'error', 'debug', 'dir', 'trace']) {
    replace(console, name, () => (...args) => { events.logs.push(format(...args)); });
  }
  for (const stream of [process.stdout, process.stderr]) {
    replace(stream, 'write', () => (chunk, encoding, callback) => {
      events.logs.push(String(chunk));
      const done = typeof encoding === 'function' ? encoding : callback;
      if (done) done();
      return true;
    });
  }
  syncBuiltinESMExports();
  return {
    events,
    restore() {
      events.openDescriptors = descriptors.size;
      while (restorers.length) restorers.pop()();
      syncBuiltinESMExports();
    },
  };
}
