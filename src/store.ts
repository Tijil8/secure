// Everything this computer remembers: paired peers, invites, messages and the audit log. Plain JSON files, local only.
import crypto from 'node:crypto';
import fs from 'node:fs';

import { file, readJson, writeJson } from './config.js';

export type Rule = 'auto' | 'ask' | 'never';

export interface Permissions {
  /** Questions from this peer reach my agent. */
  ask: Rule;
  /** Text my agent sends (questions, answers, task results) leaves without my approval. */
  send: Rule;
  /** Files leave this computer: only from shared folders, never secrets. */
  files: Rule;
  /** Tasks this peer asks my agent to run. 'auto' is treated as 'ask': a task always needs my yes. */
  tasks: Rule;
  /** This peer may search my shared decisions and keep an offline copy of them. */
  brain: Rule;
}

export const DEFAULT_PERMISSIONS: Permissions = { ask: 'auto', send: 'ask', files: 'ask', tasks: 'ask', brain: 'auto' };
export const RULE_KEYS = ['ask', 'send', 'files', 'tasks', 'brain'] as const;
export type RuleKey = typeof RULE_KEYS[number];

export interface Peer {
  publicKey: string;
  name: string;
  pairedAt: string;
  permissions: Permissions;
  /** Folders this peer may request files from. */
  shared: string[];
}

export interface Invite { secret: string; createdAt: string; expiresAt: string }
export interface Join { publicKey: string; secret: string; createdAt: string }

export type ItemKind = 'pair' | 'ask' | 'reply' | 'file_request' | 'file' | 'task' | 'task_update' | 'brain_query' | 'brain_result';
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
  /** Kind-specific details: file path, size and hash, task receipt, brain results… */
  data?: Record<string, unknown>;
  note?: string;
  createdAt: string;
  updatedAt: string;
}

const now = () => new Date().toISOString();
export const newId = () => crypto.randomBytes(8).toString('hex');

export class Store {
  peers = readJson<Peer[]>('peers.json', []).map((p) => ({ ...p, permissions: { ...DEFAULT_PERMISSIONS, ...p.permissions }, shared: p.shared ?? [] }));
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
    const p: Peer = { publicKey, name, pairedAt: now(), permissions: { ...DEFAULT_PERMISSIONS }, shared: [] };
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

  setStatus(id: string, status: ItemStatus, note?: string, data?: Record<string, unknown>): Item | undefined {
    const it = this.item(id);
    if (!it) return undefined;
    it.status = status;
    if (note !== undefined) it.note = note;
    if (data) it.data = { ...it.data, ...data };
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
