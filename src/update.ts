// Updates: each computer runs a pinned copy in ~/.secure/app. Newer versions are found on npm but only installed after the person's yes.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { file } from './config.js';

const PKG = 'secure-agents';
const isWin = process.platform === 'win32';

export const APP_DIR = file('app');
export const appCli = () => path.join(APP_DIR, 'node_modules', PKG, 'dist', 'cli.js');
const here = path.dirname(fileURLToPath(import.meta.url));

export function currentVersion(): string {
  return (JSON.parse(fs.readFileSync(path.join(here, '..', 'package.json'), 'utf8')) as { version: string }).version;
}

/** The version of the code running now; read once, because an update replaces the files on disk. */
export const RUNNING_VERSION = currentVersion();

export function installedVersion(): string | null {
  try { return (JSON.parse(fs.readFileSync(path.join(APP_DIR, 'node_modules', PKG, 'package.json'), 'utf8')) as { version: string }).version; } catch { return null; }
}

/** How this copy is running: the pinned app, a source folder (git clone), or a one-off download (npx). */
export function runningAs(): 'app' | 'source' | 'download' {
  if (path.resolve(here).startsWith(path.resolve(APP_DIR) + path.sep)) return 'app';
  return fs.existsSync(path.join(here, '..', '.git')) ? 'source' : 'download';
}

const registry = () => (process.env.SECURE_REGISTRY ?? process.env.npm_config_registry ?? 'https://registry.npmjs.org').replace(/\/$/, '');

/** The newest release on npm, with its short list of what changed (the "changes" field of its package.json). */
export async function latestRelease(): Promise<{ version: string; notes: string[] } | null> {
  try {
    const r = await fetch(`${registry()}/${PKG.replace('/', '%2f')}/latest`, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) return null;
    const j = (await r.json()) as { version?: string; changes?: unknown };
    return j.version ? { version: j.version, notes: Array.isArray(j.changes) ? j.changes.filter((x): x is string => typeof x === 'string').slice(0, 30) : [] } : null;
  } catch { return null; }
}

export async function latestVersion(): Promise<string | null> { return (await latestRelease())?.version ?? null; }

export function newer(a: string, b: string): boolean {
  const pa = a.split(/[.-]/).map(Number), pb = b.split(/[.-]/).map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) > (pb[i] ?? 0);
  return false;
}

export const changesUrl = (_from: string, to: string) => `https://www.npmjs.com/package/${PKG}/v/${to}?activeTab=code`;

export interface UpdateInfo { current: string; latest: string; changes: string; notes: string[] }

export async function checkUpdate(): Promise<UpdateInfo | null> {
  const current = RUNNING_VERSION;
  const rel = await latestRelease();
  return rel && newer(rel.version, current) ? { current, latest: rel.version, changes: changesUrl(current, rel.version), notes: rel.notes } : null;
}

/** Installs exactly this version into the app folder. Install scripts are not run. */
export function installVersion(version: string): void {
  fs.mkdirSync(APP_DIR, { recursive: true, mode: 0o700 });
  if (!fs.existsSync(path.join(APP_DIR, 'package.json'))) fs.writeFileSync(path.join(APP_DIR, 'package.json'), '{"private":true}\n');
  const args = ['install', '--prefix', APP_DIR, '--no-audit', '--no-fund', '--ignore-scripts', '--registry', registry(), `${PKG}@${version}`];
  const r = spawnSync(isWin ? 'npm.cmd' : 'npm', args, { encoding: 'utf8', shell: isWin, timeout: 300_000 });
  if (r.status !== 0 || installedVersion() !== version) throw new Error(`Could not install Secure ${version}: ${`${r.stderr ?? ''}${r.stdout ?? ''}`.trim().split('\n').slice(-3).join(' ')}`);
}
