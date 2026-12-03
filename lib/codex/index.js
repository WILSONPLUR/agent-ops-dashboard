import { homedir } from 'node:os';
import { join } from 'node:path';
import { registerSource } from '../sources.js';
import { scanCodexSessions } from './sessions.js';

export function codexHome() {
  return process.env.CODEX_HOME || join(homedir(), '.codex');
}

export const codex = registerSource({
  id: 'codex',
  label: 'Codex',
  home: codexHome,
  scanSessions: () => scanCodexSessions(codexHome()),
});

export { scanCodexSessions } from './sessions.js';
