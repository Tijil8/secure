// Everything this computer remembers: paired peers, invites, messages and the audit log. Locked by the passphrase, local only.
import crypto from 'node:crypto';
import fs from 'node:fs';

import { file } from './config.js';
import { mac, readSealed, writeSealed } from './vault.js';

export type Rule = 'auto' | 'ask' | 'never';

export interface Permissions {
  /** Questions from this peer reach my agent only after my yes ('ask'), or never. */
  ask: Rule;
  /** Text my agent sends (questions, answers, task results) leaves without my approval. */
  send: Rule;
  /** Files leave this computer: only from shared folders, never secrets. */
  files: Rule;
  /** Tasks this peer asks my agent to run. Tasks can change things, so they always ask (or never). */
  tasks: Rule;
  /** This peer may search my shared decisions and keep an offline copy of them. */
  brain: Rule;
}

export const DEFAULT_PERMISSIONS: Permissions = { ask: 'ask', send: 'ask', files: 'ask', tasks: 'ask', brain: 'auto' };

export const RULE_KEYS = ['ask', 'send', 'files', 'tasks', 'brain'] as const;
export type RuleKey = typeof RULE_KEYS[number];

/** What my agent may read for this peer: only the shared folders (enforced by the agent's sandbox), or the whole computer. */
export type Reach = 'folders' | 'computer';
/** What my agent may use to answer this peer: only file reading, or every tool it has (its MCP servers too). */
export type Tools = 'files' | 'all';

export interface Peer {
  publicKey: string;
  name: string;
  pairedAt: string;
  permissions: Permissions;
  /** Folders this peer may request files from, and the only ones my agent reads for it when reach is 'folders'. */
  shared: string[];
  reach: Reach;
  tools: Tools;
  /** The largest file that computer accepts, as it last told us. */
  theirMaxFileBytes?: number;
}

export interface Invite { secret: string; createdAt: string; expiresAt: string }
export interface Join { publicKey: string; secret: string; createdAt: string; /** My person approved joining; only then is the pairing request sent. */ approved?: boolean }

export type ItemKind = 'pair' | 'ask' | 'reply' | 'file_request' | 'file' | 'task' | 'task_update' | 'task_reply' | 'brain_query' | 'brain_result' | 'notice';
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

const FINISHED: ItemStatus[] = ['sent', 'answered', 'denied', 'failed', 'delivered'];

export class Store {
  peers = readSealed<Peer[]>('peers.sealed', []).map((p) => {
    const permissions = { ...DEFAULT_PERMISSIONS, ...p.permissions };
    if (permissions.tasks === 'auto') permissions.tasks = 'ask';
    return { ...p, permissions, shared: p.shared ?? [], reach: p.reach ?? 'folders', tools: p.tools ?? 'files' };
  });
  invites = readSealed<Invite[]>('invites.sealed', []);
  joins = readSealed<Join[]>('joins.sealed', []);
  items = readSealed<Item[]>('items.sealed', []);

  constructor(private maxItems: number) {}

  peer(publicKey: string): Peer | undefined { return this.peers.find((p) => p.publicKey === publicKey); }
  peerByName(name: string): Peer | undefined {
    const n = name.toLowerCase();
    return this.peers.find((p) => p.name.toLowerCase() === n || p.publicKey === name);
  }

  addPeer(publicKey: string, name: string): Peer {
    const existing = this.peer(publicKey);
    if (existing) { existing.name = name; this.save(); return existing; }
    const p: Peer = { publicKey, name, pairedAt: now(), permissions: { ...DEFAULT_PERMISSIONS }, shared: [], reach: 'folders', tools: 'files' };
    this.peers.push(p);
    this.save();
    return p;
  }

  removePeer(publicKey: string): void { this.peers = this.peers.filter((p) => p.publicKey !== publicKey); this.save(); }

  item(id: string): Item | undefined { return this.items.find((i) => i.id === id); }

  addItem(i: Omit<Item, 'createdAt' | 'updatedAt'>): Item {
    const it: Item = { ...i, createdAt: now(), updatedAt: now() };
    this.items.push(it);
    this.prune();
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

  /** Items from this peer still waiting for the person. */
  pendingFrom(peer: string): number { return this.items.filter((i) => i.peer === peer && i.direction === 'in' && i.status === 'awaiting_human').length; }

  /** Keeps the newest items; never drops one that still waits for the person or the network. */
  private prune(): void {
    let extra = this.items.length - this.maxItems;
    if (extra <= 0) return;
    this.items = this.items.filter((i) => !(extra > 0 && FINISHED.includes(i.status) && extra-- > 0));
  }

  pruneInvites(): void {
    const t = Date.now();
    this.invites = this.invites.filter((i) => Date.parse(i.expiresAt) > t);
  }

  save(): void {
    writeSealed('peers.sealed', this.peers);
    writeSealed('invites.sealed', this.invites);
    writeSealed('joins.sealed', this.joins);
    writeSealed('items.sealed', this.items);
  }
}

let lastMac: string | null = null;
const GENESIS = '0'.repeat(64);

function tailMac(): string {
  try {
    const lines = fs.readFileSync(file('audit.jsonl'), 'utf8').trimEnd().split('\n');
    return (JSON.parse(lines.at(-1) ?? '') as { mac?: string }).mac ?? GENESIS;
  } catch { return GENESIS; }
}

/** Append-only record of every decision and every byte that left or arrived. Each line is chained to the one before with a passphrase-keyed MAC, so edits or deletions show up in "secure audit". */
export function audit(event: string, detail: Record<string, unknown>): void {
  const prev = lastMac ?? tailMac();
  const body = JSON.stringify({ at: now(), event, ...detail, prev });
  const m = mac(body);
  fs.appendFileSync(file('audit.jsonl'), `${body.slice(0, -1)},"mac":"${m}"}\n`, { mode: 0o600 });
  lastMac = m;
}

export function verifyAudit(): { lines: number; brokenAt: number | null; reason?: string } {
  let raw = '';
  try { raw = fs.readFileSync(file('audit.jsonl'), 'utf8'); } catch { return { lines: 0, brokenAt: null }; }
  const lines = raw.split('\n').filter(Boolean);
  let prev = GENESIS;
  for (let n = 0; n < lines.length; n++) {
    const line = lines[n];
    const cut = line.lastIndexOf(',"mac":"');
    const body = `${line.slice(0, cut)}}`;
    const m = line.slice(cut + 8, -2);
    if (cut < 0 || (JSON.parse(body) as { prev?: string }).prev !== prev) return { lines: lines.length, brokenAt: n + 1, reason: 'a line before it was removed or reordered' };
    if (mac(body) !== m) return { lines: lines.length, brokenAt: n + 1, reason: 'this line was changed' };
    prev = m;
  }
  return { lines: lines.length, brokenAt: null };
}
