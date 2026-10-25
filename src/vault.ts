// The passphrase lock: only the person knows it. It encrypts Securee's data on disk (so an agent can't read or forge it) and is the only way to approve anything.
import crypto from 'node:crypto';
import fs from 'node:fs';

import { file } from './config.js';

interface VaultFile { v: 1; salt: string; check: string }
interface Sealed { sealed: 1; iv: string; tag: string; data: string }

const SCRYPT = { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
let key: Buffer | null = null;

export const MIN_PASSPHRASE = 10;

function derive(passphrase: string, salt: Buffer): Buffer { return crypto.scryptSync(passphrase.normalize('NFKC'), salt, 32, SCRYPT); }
const checkOf = (k: Buffer) => crypto.createHmac('sha256', k).update('securee-vault-check').digest('hex');

export function vaultExists(): boolean { return fs.existsSync(file('vault.json')); }

export function createVault(passphrase: string): void {
  if (passphrase.length < MIN_PASSPHRASE) throw new Error(`Use a passphrase of at least ${MIN_PASSPHRASE} characters.`);
  if (vaultExists()) throw new Error('This computer already has a Securee passphrase.');
  const salt = crypto.randomBytes(16);
  const k = derive(passphrase, salt);
  const v: VaultFile = { v: 1, salt: salt.toString('hex'), check: checkOf(k) };
  fs.writeFileSync(file('vault.json'), JSON.stringify(v), { mode: 0o600 });
  key = k;
}

/** Checks a passphrase without changing what is unlocked. */
export function passphraseMatches(passphrase: string): boolean {
  const v = JSON.parse(fs.readFileSync(file('vault.json'), 'utf8')) as VaultFile;
  const got = Buffer.from(checkOf(derive(passphrase, Buffer.from(v.salt, 'hex'))), 'hex');
  return crypto.timingSafeEqual(got, Buffer.from(v.check, 'hex'));
}

export function unlock(passphrase: string): void {
  if (!vaultExists()) throw new Error('No passphrase set on this computer. Run: securee init --name <agent-name>');
  if (!passphraseMatches(passphrase)) throw new Error('Wrong passphrase.');
  const v = JSON.parse(fs.readFileSync(file('vault.json'), 'utf8')) as VaultFile;
  key = derive(passphrase, Buffer.from(v.salt, 'hex'));
}

/** For handing the unlocked key to the next version after an update, over a private IPC channel (never disk). */
export function exportKey(): string { return requireKey().toString('hex'); }

export function useKey(hex: string): void {
  const v = JSON.parse(fs.readFileSync(file('vault.json'), 'utf8')) as VaultFile;
  const k = Buffer.from(hex, 'hex');
  if (k.length !== 32 || !crypto.timingSafeEqual(Buffer.from(checkOf(k), 'hex'), Buffer.from(v.check, 'hex'))) throw new Error('The handed-over key does not match this computer.');
  key = k;
}

function requireKey(): Buffer {
  if (!key) throw new Error('Securee is locked.');
  return key;
}

/** AES-256-GCM: anyone without the passphrase can neither read nor change the file without it being refused. */
export function seal(name: string, value: unknown): Sealed {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', requireKey(), iv);
  c.setAAD(Buffer.from(name));
  const data = Buffer.concat([c.update(JSON.stringify(value), 'utf8'), c.final()]);
  return { sealed: 1, iv: iv.toString('hex'), tag: c.getAuthTag().toString('hex'), data: data.toString('base64') };
}

export function open<T>(name: string, s: Sealed): T {
  const d = crypto.createDecipheriv('aes-256-gcm', requireKey(), Buffer.from(s.iv, 'hex'));
  d.setAAD(Buffer.from(name));
  d.setAuthTag(Buffer.from(s.tag, 'hex'));
  try {
    return JSON.parse(Buffer.concat([d.update(Buffer.from(s.data, 'base64')), d.final()]).toString('utf8')) as T;
  } catch {
    throw new Error(`${name} was changed outside Securee, so it is not trusted. Restore it from a backup or delete it.`);
  }
}

export function readSealed<T>(name: string, fallback: T): T {
  let raw: string;
  try { raw = fs.readFileSync(file(name), 'utf8'); } catch { return fallback; }
  const parsed = JSON.parse(raw) as Sealed;
  if (parsed?.sealed !== 1) throw new Error(`${name} is not locked by this computer's passphrase, so it is not trusted.`);
  return open<T>(name, parsed);
}

export function writeSealed(name: string, value: unknown): void {
  const tmp = file(`${name}.tmp`);
  fs.writeFileSync(tmp, JSON.stringify(seal(name, value)), { mode: 0o600 });
  fs.renameSync(tmp, file(name));
}

export function mac(data: string): string { return crypto.createHmac('sha256', requireKey()).update(data).digest('hex'); }
