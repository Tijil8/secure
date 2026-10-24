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
