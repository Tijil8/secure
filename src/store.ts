// Everything this computer remembers: paired peers, invites, messages and the audit log. Plain JSON files, local only.
import crypto from 'node:crypto';
import fs from 'node:fs';

import { file, readJson, writeJson } from './config.js';

export type Rule = 'auto' | 'ask' | 'never';

export interface Permissions {
  /** Questions from this peer reach my agent. */
  ask: Rule;
  /** What my agent sends back (answers) goes out without my approval. */
  send: Rule;
}

export const DEFAULT_PERMISSIONS: Permissions = { ask: 'auto', send: 'ask' };

export interface Peer {
  publicKey: string;
  name: string;
  pairedAt: string;
  permissions: Permissions;
}

export interface Invite { secret: string; createdAt: string; expiresAt: string }
export interface Join { publicKey: string; secret: string; createdAt: string }

export type ItemKind = 'pair' | 'ask' | 'reply';
export type ItemStatus =
  | 'awaiting_human'  // a human on this computer must approve or deny
  | 'queued'          // approved, waiting for the peer to be online
  | 'sent'            // delivered to the peer
  | 'delivered'       // arrived here, my agent can read it
  | 'answered'        // my agent replied to it
  | 'denied'
  | 'failed';

export interface Item {
  id: string;
  kind: ItemKind;
  direction: 'in' | 'out';
  peer: string;
  peerName: string;
  text: string;
  inReplyTo?: string;
  status: ItemStatus;
  note?: string;
  createdAt: string;
  updatedAt: string;
}

const now = () => new Date().toISOString();
export const newId = () => crypto.randomBytes(8).toString('hex');

export class Store {
  peers = readJson<Peer[]>('peers.json', []);
  invites = readJson<Invite[]>('invites.json', []);
  joins = readJson<Join[]>('joins.json', []);
  items = readJson<Item[]>('items.json', []);

  peer(publicKey: string): Peer | undefined { return this.peers.find((p) => p.publicKey === publicKey); }
  peerByName(name: string): Peer | undefined {
    const n = name.toLowerCase();
    return this.peers.find((p) => p.name.toLowerCase() === n || p.publicKey === name);
  }

  addPeer(publicKey: string, name: string): Peer {
    const existing = this.peer(publicKey);
    if (existing) { existing.name = name; this.save(); return existing; }
    const p: Peer = { publicKey, name, pairedAt: now(), permissions: { ...DEFAULT_PERMISSIONS } };
    this.peers.push(p);
    this.save();
    return p;
  }

  removePeer(publicKey: string): void { this.peers = this.peers.filter((p) => p.publicKey !== publicKey); this.save(); }

  item(id: string): Item | undefined { return this.items.find((i) => i.id === id); }

  addItem(i: Omit<Item, 'createdAt' | 'updatedAt'>): Item {
    const it: Item = { ...i, createdAt: now(), updatedAt: now() };
    this.items.push(it);
    this.save();
    return it;
  }

  setStatus(id: string, status: ItemStatus, note?: string): Item | undefined {
    const it = this.item(id);
    if (!it) return undefined;
    it.status = status;
    if (note !== undefined) it.note = note;
    it.updatedAt = now();
    this.save();
    return it;
  }

  pruneInvites(): void {
    const t = Date.now();
    this.invites = this.invites.filter((i) => Date.parse(i.expiresAt) > t);
  }

  save(): void {
    writeJson('peers.json', this.peers);
    writeJson('invites.json', this.invites);
    writeJson('joins.json', this.joins);
    writeJson('items.json', this.items);
  }
}

/** Append-only record of every decision and every byte that left or arrived. */
export function audit(event: string, detail: Record<string, unknown>): void {
  fs.appendFileSync(file('audit.jsonl'), JSON.stringify({ at: now(), event, ...detail }) + '\n', { mode: 0o600 });
}
