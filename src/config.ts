// Where this computer's Agent Link data lives, and the few settings it has.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const HOME = process.env.AGENTLINK_HOME ?? path.join(os.homedir(), '.agentlink');
export const file = (name: string) => path.join(HOME, name);

export interface Settings {
  /** This agent's name, as peers see it (e.g. "mac-claude"). */
  name: string;
  /** Local port for the approval page and the agent's MCP bridge; never exposed beyond 127.0.0.1. */
  port: number;
  /** Largest file this computer sends or accepts. */
  maxFileBytes: number;
  /** Optional: how to wake this computer's agent when a question or task arrives (e.g. codex exec -). */
  wake?: { command: string; args: string[]; cwd?: string; timeoutMinutes?: number };
}

export const DEFAULT_PORT = 47800;
export const DEFAULT_MAX_FILE_BYTES = 200 * 1024 * 1024;

export function ensureHome(): void {
  fs.mkdirSync(HOME, { recursive: true, mode: 0o700 });
}

export function readJson<T>(name: string, fallback: T): T {
  try { return JSON.parse(fs.readFileSync(file(name), 'utf8')) as T; } catch { return fallback; }
}

/** Atomic write, readable only by this OS user. */
export function writeJson(name: string, value: unknown): void {
  ensureHome();
  const tmp = file(`${name}.tmp`);
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, file(name));
}

export function readSettings(): Settings | null {
  const s = readJson<Partial<Settings> | null>('settings.json', null);
  return s?.name ? { name: s.name, port: s.port ?? DEFAULT_PORT, maxFileBytes: s.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES, wake: s.wake } : null;
}

export function requireSettings(): Settings {
  const s = readSettings();
  if (!s) throw new Error(`Agent Link is not set up here. Run: agentlink init --name <agent-name>`);
  return s;
}
