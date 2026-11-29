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

export function observeRuntime(home, base) {
  const source = resolve(home);
  const allowed = new URL(base);
  const events = { metadata: [], forbiddenFiles: [], externalNetwork: [], logs: [] };
  const restorers = [];
  function replace(target, name, replacement) {
    const original = target[name];
    target[name] = replacement(original);
    restorers.push(() => { target[name] = original; });
  }
  function isSource(value) {
    if (value instanceof URL) value = fileURLToPath(value);
    if (Buffer.isBuffer(value)) value = value.toString();
    if (typeof value !== 'string') return false;
    const path = resolve(value);
    return path === source || path.startsWith(source + sep);
  }
  for (const name of Object.keys(fs)) {
    if (typeof fs[name] !== 'function' || /^[A-Z]/.test(name)) continue;
    replace(fs, name, original => function (...args) {
      if (args.slice(0, 2).some(isSource)) {
        if (!['readdirSync', 'lstatSync'].includes(name)) {
          events.forbiddenFiles.push(name);
          throw new Error('Forbidden source operation');
        }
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
      while (restorers.length) restorers.pop()();
      syncBuiltinESMExports();
    },
  };
}
