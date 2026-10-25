// Where this computer's Securee data lives, and the few settings it has.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const HOME = process.env.SECUREE_HOME ?? path.join(os.homedir(), '.securee');
export const file = (name: string) => path.join(HOME, name);

export interface Settings {
  /** This agent's name, as peers see it (e.g. "mac-claude"). */
  name: string;
  /** Local port for the approval page and the agent's MCP bridge; never exposed beyond 127.0.0.1. */
  port: number;
  /** Largest file this computer sends or accepts. */
  maxFileBytes: number;
  /** Flood limits per paired agent. */
  limits: Limits;
  /** Public key of the relay to connect through; when set, peers never connect directly and never see this computer's IP. */
  relay: string | null;
}

export interface Limits {
  /** Messages accepted from one peer per minute; the rest are dropped. */
  messagesPerMinute: number;
  /** Items from one peer waiting for the person at once; more are refused. */
  maxPendingPerPeer: number;
  /** Finished items kept on this computer; older ones are removed. */
  maxItems: number;
  /** Wrong passphrases in a row before the approval page locks for lockoutSeconds. */
  maxLoginFailures: number;
  lockoutSeconds: number;
  /** How long an approval-page sign-in lasts. */
  sessionHours: number;
  /** Requests nobody approved within this many hours are declined automatically. */
  pendingHours: number;
  /** How often to look on npm for a newer Securee (it is only installed after your yes). */
  updateCheckHours: number;
  /** Opening the approval page also looks for an update, at most this often. */
  updateCheckOnOpenMinutes: number;
  /** A received file is refused if it would leave less than this much free disk space. */
  minFreeDiskMB: number;
  /** How long my agent may take to check whether a question asks for a change or a secret; no verdict in time means it waits for me. */
  precheckSeconds: number;
  /** Most bytes of my agent's log shown for one request in History. */
  historyLogBytes: number;
}

export const DEFAULT_LIMITS: Limits = { messagesPerMinute: 60, maxPendingPerPeer: 20, maxItems: 2000, maxLoginFailures: 5, lockoutSeconds: 60, sessionHours: 12, pendingHours: 24, updateCheckHours: 6, updateCheckOnOpenMinutes: 60, minFreeDiskMB: 1024, precheckSeconds: 120, historyLogBytes: 16384 };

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
  return s?.name ? { name: s.name, port: s.port ?? DEFAULT_PORT, maxFileBytes: s.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES, limits: { ...DEFAULT_LIMITS, ...s.limits }, relay: s.relay ?? null } : null;
}

export function requireSettings(): Settings {
  const s = readSettings();
  if (!s) throw new Error(`Securee is not set up here. Run: securee init --name <agent-name>`);
  return s;
}
