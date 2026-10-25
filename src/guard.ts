// What may leave this computer: files only from the folders (or whole computer) the person allowed, never through symlinks out of them. Secret-looking files need the person's review.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { HOME } from './config.js';
import { SECRETS as SECRET_PATTERNS } from './scan.js';

const SENSITIVE_NAMES = [/^\.env(\..*)?$/i, /\.pem$/i, /\.key$/i, /\.p12$/i, /\.pfx$/i, /^id_(rsa|ed25519|ecdsa|dsa)(\.pub)?$/i, /credentials/i, /secret/i, /\.kdbx$/i, /^\.npmrc$/i, /^\.netrc$/i, /^\.pgpass$/i];
const SENSITIVE_DIRS = new Set(['.ssh', '.aws', '.gnupg', '.kube', '.docker', '.azure', '.config/gcloud']);

export interface FileCheck { ok: boolean; abs: string; bytes: number; sha256: string; flags: string[]; reason?: string }

/** Secure's own data (keys, vault, messages) never leaves, whatever the person allowed. */
const secureHome = () => { try { return fs.realpathSync(HOME); } catch { return path.resolve(HOME); } };
const isSecureData = (real: string) => { const h = secureHome(); return real === h || real.startsWith(h + path.sep); };

/** Resolves a path inside one of the shared folders and checks it; never follows a link outside them. */
export function checkFile(requested: string, folders: string[], maxBytes: number, wholeComputer = false): FileCheck {
  const fail = (reason: string, abs = ''): FileCheck => ({ ok: false, abs, bytes: 0, sha256: '', flags: [], reason });
  if (!folders.length) return fail('No folders are shared with this agent, and it does not have access to the whole computer.');
  let inside = false;
  for (const folder of folders) {
    const root = fs.realpathSync(folder);
    const candidate = path.isAbsolute(requested) ? requested : path.join(root, requested);
    if (path.resolve(candidate).startsWith(root + path.sep)) inside = true;
    let real: string;
    try { real = fs.realpathSync(candidate); } catch { continue; }
    if (real !== root && !real.startsWith(root + path.sep)) continue;
    if (isSecureData(real)) return fail("That is Secure's own data (keys and messages); it never leaves this computer.", real);
    const rel = path.relative(os.homedir(), real).split(path.sep).join('/');
    const name = path.basename(real);
    const st = fs.statSync(real);
    if (!st.isFile()) return fail('That path is a folder, not a file.', real);
    if (st.size > maxBytes) return fail(`The file is ${mb(st.size)}, over this computer's limit of ${mb(maxBytes)}.`, real);
    const flags: string[] = [];
    if ([...SENSITIVE_DIRS].some((d) => rel === d || rel.startsWith(`${d}/`) || rel.includes(`/${d}/`))) flags.push('is inside a folder that holds keys or logins');
    if (SENSITIVE_NAMES.some((r) => r.test(name))) flags.push(`"${name}" looks like a secrets file`);
    const found = scanSecrets(real);
    if (found.length) flags.push(`contains what looks like a secret (${found.join(', ')})`);
    return { ok: true, abs: real, bytes: st.size, sha256: hashFile(real), flags };
  }
  if (wholeComputer) return fail(`No file at "${requested}" on that computer. Relative paths start at its home folder (~); a full path also works.`);
  const list = folders.map(tilde).join(', ');
  return fail(inside ? `No file at "${requested}" in the folders shared with you (${list}). Check the path; it is relative to one of them.` : `"${requested}" is outside the folders shared with you (${list}).`);
}

/** Checks a file this agent itself offers; the same rules, without the shared-folder rule. */
export function checkOwnFile(p: string, maxBytes: number): FileCheck {
  const abs = path.resolve(p);
  if (!fs.existsSync(abs)) return { ok: false, abs, bytes: 0, sha256: '', flags: [], reason: 'That file does not exist.' };
  return checkFile(path.basename(abs), [path.dirname(abs)], maxBytes);
}

function scanSecrets(p: string): string[] {
  const fd = fs.openSync(p, 'r');
  try {
    const buf = Buffer.alloc(Math.min(fs.fstatSync(fd).size, 2 * 1024 * 1024));
    fs.readSync(fd, buf, 0, buf.length, 0);
    if (buf.includes(0)) return [];
    const text = buf.toString('utf8');
    return SECRET_PATTERNS.filter(([, r]) => r.test(text)).map(([n]) => n);
  } finally { fs.closeSync(fd); }
}

export function hashFile(p: string): string {
  const h = crypto.createHash('sha256');
  const fd = fs.openSync(p, 'r');
  try {
    const buf = Buffer.alloc(1024 * 1024);
    let n: number;
    while ((n = fs.readSync(fd, buf, 0, buf.length, null)) > 0) h.update(buf.subarray(0, n));
  } finally { fs.closeSync(fd); }
  return h.digest('hex');
}

const tilde = (p: string) => p === os.homedir() || p.startsWith(os.homedir() + path.sep) ? `~${p.slice(os.homedir().length)}` : p;

export const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1)} MB`;
