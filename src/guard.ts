// What may leave this computer: files only from shared folders, never secrets, never through symlinks out of the folder.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const BLOCKED_NAMES = [/^\.env(\..*)?$/i, /\.pem$/i, /\.key$/i, /\.p12$/i, /\.pfx$/i, /^id_(rsa|ed25519|ecdsa|dsa)(\.pub)?$/i, /credentials/i, /secret/i, /\.kdbx$/i, /^\.npmrc$/i, /^\.netrc$/i, /^\.pgpass$/i];
const BLOCKED_DIRS = new Set(['.git', '.ssh', '.aws', '.gnupg', '.agentlink', 'node_modules']);
const SECRET_PATTERNS: Array<[string, RegExp]> = [
  ['private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['AWS access key', /\bAKIA[0-9A-Z]{16}\b/],
  ['GitHub token', /\bgh[pousr]_[A-Za-z0-9]{36,}\b/],
  ['OpenAI or Anthropic key', /\bsk-(ant-)?[A-Za-z0-9_-]{20,}\b/],
  ['Slack token', /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/],
  ['Google API key', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['password or token assignment', /\b(password|passwd|secret|api[_-]?key|access[_-]?token)\s*[:=]\s*['"]?[^\s'"]{8,}/i],
  ['database URL with password', /\b(postgres|postgresql|mysql|mongodb(\+srv)?):\/\/[^:\s]+:[^@\s]+@/i],
];

export interface FileCheck { ok: boolean; abs: string; bytes: number; sha256: string; flags: string[]; reason?: string }

/** Resolves a path inside one of the shared folders and checks it; never follows a link outside them. */
export function checkFile(requested: string, folders: string[], maxBytes: number): FileCheck {
  const fail = (reason: string, abs = ''): FileCheck => ({ ok: false, abs, bytes: 0, sha256: '', flags: [], reason });
  if (!folders.length) return fail('No folders are shared with this agent.');
  let inside = false;
  for (const folder of folders) {
    const root = fs.realpathSync(folder);
    const candidate = path.isAbsolute(requested) ? requested : path.join(root, requested);
    if (path.resolve(candidate).startsWith(root + path.sep)) inside = true;
    let real: string;
    try { real = fs.realpathSync(candidate); } catch { continue; }
    if (real !== root && !real.startsWith(root + path.sep)) continue;
    const parts = path.relative(root, real).split(path.sep);
    if (parts.some((p) => BLOCKED_DIRS.has(p))) return fail('That file is inside a folder that is never shared (.git, .ssh, keys…).', real);
    const name = path.basename(real);
    if (BLOCKED_NAMES.some((r) => r.test(name))) return fail(`"${name}" looks like a secrets file, so it is never sent.`, real);
    const st = fs.statSync(real);
    if (!st.isFile()) return fail('That path is a folder, not a file.', real);
    if (st.size > maxBytes) return fail(`The file is ${mb(st.size)}, over this computer's limit of ${mb(maxBytes)}.`, real);
    const flags = scanSecrets(real);
    if (flags.length) return fail(`The file contains what looks like a secret (${flags.join(', ')}), so it is never sent.`, real);
    return { ok: true, abs: real, bytes: st.size, sha256: hashFile(real), flags: [] };
  }
  return fail(inside ? 'That file does not exist in the folders shared with you.' : 'That file is not inside a folder shared with this agent.');
}

/** Checks a file this agent itself offers; the same secret rules, without the shared-folder rule. */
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

export const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1)} MB`;
