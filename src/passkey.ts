// Passkeys (Touch ID, Windows Hello, phone, security key): every approval needs a fresh touch, so even an agent that knows the passphrase can't approve.
import crypto from 'node:crypto';
import {
  generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse,
  type AuthenticationResponseJSON, type RegistrationResponseJSON,
} from '@simplewebauthn/server';

import { audit } from './store.js';
import { readSealed, writeSealed } from './vault.js';

interface Saved { id: string; publicKey: string; counter: number; transports?: string[]; addedAt: string }
interface Waiting { session: string; challenge: string; expires: number; kind: 'register' | 'action'; action?: string; body?: Record<string, unknown> }

const RP_ID = 'localhost';
const TTL_MS = 120_000;

export class Passkeys {
  private keys = readSealed<Saved[]>('passkeys.sealed', []);
  private waiting = new Map<string, Waiting>();

  constructor(private port: number) {}

  get count(): number { return this.keys.length; }
  private get origin(): string { return `http://localhost:${this.port}`; }

  /** The first passkey can be added after signing in; later ones only through a touch of an existing one. */
  async registerOptions(session: string, viaTouch = false) {
    if (this.keys.length && !viaTouch) throw new Error('A passkey is already set up. Adding another needs a touch of the existing one.');
    const options = await generateRegistrationOptions({ rpName: 'Securee', rpID: RP_ID, userName: 'securee', attestationType: 'none',
      excludeCredentials: this.keys.map((k) => ({ id: k.id, transports: k.transports })), authenticatorSelection: { residentKey: 'preferred', userVerification: 'required' } });
    const id = this.hold({ session, challenge: options.challenge, expires: Date.now() + TTL_MS, kind: 'register' });
    return { id, options };
  }

  async register(session: string, id: string, response: RegistrationResponseJSON): Promise<number> {
    const w = this.take(session, id, 'register');
    const r = await verifyRegistrationResponse({ response, expectedChallenge: w.challenge, expectedOrigin: this.origin, expectedRPID: RP_ID, requireUserVerification: true });
    if (!r.verified || !r.registrationInfo) throw new Error('The passkey could not be verified.');
    const c = r.registrationInfo.credential;
    this.keys.push({ id: c.id, publicKey: Buffer.from(c.publicKey).toString('base64url'), counter: c.counter, transports: c.transports, addedAt: new Date().toISOString() });
    writeSealed('passkeys.sealed', this.keys);
    audit('passkey_added', { id: c.id.slice(0, 12), total: this.keys.length });
    return this.keys.length;
  }

  /** Starts one approval: the exact action and its details are fixed here, then confirmed by a touch. */
  async challenge(session: string, action: string, body: Record<string, unknown>) {
    if (!this.keys.length) throw new Error('Set up your passkey first (Touch ID, Windows Hello or your phone).');
    const options = await generateAuthenticationOptions({ rpID: RP_ID, userVerification: 'required', allowCredentials: this.keys.map((k) => ({ id: k.id, transports: k.transports })) });
    const id = this.hold({ session, challenge: options.challenge, expires: Date.now() + TTL_MS, kind: 'action', action, body });
    return { id, options };
  }

  async confirm(session: string, id: string, response: AuthenticationResponseJSON): Promise<{ action: string; body: Record<string, unknown> }> {
    const w = this.take(session, id, 'action');
    const k = this.keys.find((x) => x.id === response.id);
    if (!k) throw new Error('That passkey is not set up on this computer.');
    const r = await verifyAuthenticationResponse({ response, expectedChallenge: w.challenge, expectedOrigin: this.origin, expectedRPID: RP_ID, requireUserVerification: true,
      credential: { id: k.id, publicKey: Buffer.from(k.publicKey, 'base64url'), counter: k.counter, transports: k.transports } });
    if (!r.verified) throw new Error('The passkey touch could not be verified.');
    k.counter = r.authenticationInfo.newCounter;
    writeSealed('passkeys.sealed', this.keys);
    return { action: w.action!, body: w.body ?? {} };
  }

  private hold(w: Waiting): string {
    for (const [k, v] of this.waiting) if (v.expires < Date.now()) this.waiting.delete(k);
    const id = crypto.randomBytes(16).toString('hex');
    this.waiting.set(id, w);
    return id;
  }

  private take(session: string, id: string, kind: Waiting['kind']): Waiting {
    const w = this.waiting.get(id);
    this.waiting.delete(id);
    if (!w || w.session !== session || w.kind !== kind || w.expires < Date.now()) throw new Error('This request expired; try again.');
    return w;
  }
}
