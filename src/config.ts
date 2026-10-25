// Where this computer's Secure data lives, and the few settings it has.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const HOME = process.env.SECURE_HOME ?? path.join(os.homedir(), '.secure');
export const file = (name: string) => path.join(HOME, name);

/** Before the rename to Secure, data lived in ~/.securee; it moves here once, keeping the keys, pairings and passphrase. */
export async function moveOldHome(): Promise<string | null> {
  const old = path.join(os.homedir(), '.securee');
  if (process.env.SECURE_HOME || fs.existsSync(HOME) || !fs.existsSync(old)) return null;
  const port = (() => { try { return (JSON.parse(fs.readFileSync(path.join(old, 'settings.json'), 'utf8')) as { port?: number }).port ?? DEFAULT_PORT; } catch { return DEFAULT_PORT; } })();
  const running = await fetch(`http://127.0.0.1:${port}/ui`, { signal: AbortSignal.timeout(1500) }).then(() => true, () => false);
  if (running) throw new Error('The old Securee is still running. Close its window (or stop it), then run this again: your data moves to ~/.secure.');
  try { fs.renameSync(old, HOME); } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code !== 'EPERM' && code !== 'EBUSY' && code !== 'EACCES') throw e;
    throw new Error(`Could not move ${old}: something still uses it, usually Claude Code or Codex running the old Securee tools. Close Claude Code and Codex completely (or restart the computer), then run this again.`);
  }
  return `Moved your data from ${old} to ${HOME}: same keys, pairings and passphrase.`;
}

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
  /** Show a desktop notification when something waits for your approval. */
  notify: boolean;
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
  /** How often to look on npm for a newer Secure (it is only installed after your yes). */
  updateCheckHours: number;
  /** Opening the approval page also looks for an update, at most this often. */
  updateCheckOnOpenMinutes: number;
  /** A received file is refused if it would leave less than this much free disk space. */
  minFreeDiskMB: number;
  /** How long my agent may take to check whether a question asks for a change or a secret; no verdict in time means it waits for me. */
  precheckSeconds: number;
  /** Most bytes of my agent's log shown for one request in History. */
  historyLogBytes: number;
  /** Requests arriving within this many seconds share one desktop notification. */
  notifyGroupSeconds: number;
  /** The largest file limit the page lets you set. */
  fileLimitMaxMB: number;
  /** Default time an approved question or task may run before it is stopped; set per computer on the page. */
  wakeMinutes: number;
}

export const DEFAULT_LIMITS: Limits = { messagesPerMinute: 60, maxPendingPerPeer: 20, maxItems: 2000, maxLoginFailures: 5, lockoutSeconds: 60, sessionHours: 12, pendingHours: 24, updateCheckHours: 6, updateCheckOnOpenMinutes: 60, minFreeDiskMB: 1024, precheckSeconds: 120, historyLogBytes: 16384, notifyGroupSeconds: 3, fileLimitMaxMB: 51200, wakeMinutes: 240 };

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
  return s?.name ? { name: s.name, port: s.port ?? DEFAULT_PORT, maxFileBytes: s.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES, limits: { ...DEFAULT_LIMITS, ...s.limits }, relay: s.relay ?? null, notify: s.notify ?? true } : null;
}

export function requireSettings(): Settings {
  const s = readSettings();
  if (!s) throw new Error(`Secure is not set up here. Run: secure init --name <agent-name>`);
  return s;
}
