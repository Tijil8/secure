// This computer's key pair: its identity on the network. The secret key never leaves the machine.
import crypto from 'node:crypto';
import HyperDHT from 'hyperdht';

import { readJson, writeJson } from './config.js';

export interface KeyPair { publicKey: Buffer; secretKey: Buffer }

export function loadOrCreateIdentity(): KeyPair {
  const saved = readJson<{ publicKey: string; secretKey: string } | null>('identity.json', null);
  if (saved) return { publicKey: Buffer.from(saved.publicKey, 'hex'), secretKey: Buffer.from(saved.secretKey, 'hex') };
  const kp = HyperDHT.keyPair() as KeyPair;
  writeJson('identity.json', { publicKey: kp.publicKey.toString('hex'), secretKey: kp.secretKey.toString('hex') });
  return kp;
}

/** Short number both people compare when pairing; the same on both screens only if no one is in the middle. */
export function safetyNumber(a: string, b: string): string {
  const h = crypto.createHash('sha256').update([a, b].sort().join(':')).digest();
  const digits = Array.from({ length: 4 }, (_, i) => String(h.readUInt32BE(i * 4) % 100000).padStart(5, '0'));
  return digits.join(' ');
}

// Receipts are signed with this computer's Ed25519 key (Hyperswarm keys are Ed25519: 32-byte seed + 32-byte public key).
const PKCS8 = Buffer.from('302e020100300506032b657004220420', 'hex');
const SPKI = Buffer.from('302a300506032b6570032100', 'hex');

export function sign(kp: KeyPair, payload: string): string {
  const key = crypto.createPrivateKey({ key: Buffer.concat([PKCS8, kp.secretKey.subarray(0, 32)]), format: 'der', type: 'pkcs8' });
  return crypto.sign(null, Buffer.from(payload), key).toString('hex');
}

export function verify(publicKeyHex: string, payload: string, signatureHex: string): boolean {
  try {
    const key = crypto.createPublicKey({ key: Buffer.concat([SPKI, Buffer.from(publicKeyHex, 'hex')]), format: 'der', type: 'spki' });
    return crypto.verify(null, Buffer.from(payload), key, Buffer.from(signatureHex, 'hex'));
  } catch { return false; }
}
