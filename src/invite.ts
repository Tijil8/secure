// Invite codes: the inviter's public key plus a one-time secret, typed or pasted by the other person.
import crypto from 'node:crypto';

const PREFIX = 'al1-';
const ALPHABET = 'abcdefghijklmnopqrstuvwxyz234567';

function base32(buf: Buffer): string {
  let bits = 0, value = 0, out = '';
  for (const byte of buf) {
    value = (value << 8) | byte; bits += 8;
    while (bits >= 5) { out += ALPHABET[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

function unbase32(s: string): Buffer {
  let bits = 0, value = 0;
  const out: number[] = [];
  for (const ch of s) {
    const v = ALPHABET.indexOf(ch);
    if (v < 0) throw new Error('This invite code has a typo.');
    value = (value << 5) | v; bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}

export function newSecret(): string { return crypto.randomBytes(16).toString('hex'); }

export function encodeInvite(publicKey: string, secret: string): string {
  return PREFIX + base32(Buffer.concat([Buffer.from(publicKey, 'hex'), Buffer.from(secret, 'hex')]));
}

export function decodeInvite(code: string): { publicKey: string; secret: string } {
  const c = code.trim().toLowerCase().replace(/\s+/g, '');
  if (!c.startsWith(PREFIX)) throw new Error('That is not an Agent Link invite code (it should start with "al1-").');
  const raw = unbase32(c.slice(PREFIX.length));
  if (raw.length !== 48) throw new Error('This invite code is incomplete.');
  return { publicKey: raw.subarray(0, 32).toString('hex'), secret: raw.subarray(32).toString('hex') };
}

/** Constant-time comparison for invite secrets. */
export function sameSecret(a: string, b: string): boolean {
  const x = Buffer.from(a, 'hex'), y = Buffer.from(b, 'hex');
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
