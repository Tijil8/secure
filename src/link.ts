// The daemon's rules: who may pair, what reaches the agent, and what needs a human's yes before it leaves this computer.
import { EventEmitter } from 'node:events';

import type { Settings } from './config.js';
import { loadOrCreateIdentity, safetyNumber, type KeyPair } from './identity.js';
import { decodeInvite, encodeInvite, newSecret, sameSecret } from './invite.js';
import { Net } from './net.js';
import type { Message } from './protocol.js';
import { audit, newId, Store, type Item, type Rule } from './store.js';

const INVITE_HOURS = 24;

export class Link extends EventEmitter<{ item: [Item] }> {
  readonly store = new Store();
  readonly keys: KeyPair = loadOrCreateIdentity();
  readonly me = this.keys.publicKey.toString('hex');
  private net: Net;

  constructor(readonly settings: Settings) {
    super();
    this.net = new Net(this.keys, (pk) => this.mayConnect(pk));
    this.net.on('message', (peer, msg) => this.onMessage(peer, msg));
    this.net.on('online', (peer) => this.onOnline(peer));
  }

  async start(): Promise<void> {
    await this.net.start([...this.store.peers.map((p) => p.publicKey), ...this.store.joins.map((j) => j.publicKey)]);
  }
  stop(): Promise<void> { return this.net.stop(); }

  status() {
    return {
      name: this.settings.name,
      publicKey: this.me,
      peers: this.store.peers.map((p) => ({ name: p.name, publicKey: p.publicKey, online: this.net.isOnline(p.publicKey), permissions: p.permissions, pairedAt: p.pairedAt })),
      pendingApprovals: this.pending().length,
    };
  }

  // ── pairing ──────────────────────────────────────────────────────────────

  createInvite(): { code: string; expiresAt: string } {
    this.store.pruneInvites();
    const secret = newSecret();
    const expiresAt = new Date(Date.now() + INVITE_HOURS * 3600_000).toISOString();
    this.store.invites.push({ secret, createdAt: new Date().toISOString(), expiresAt });
    this.store.save();
    audit('invite_created', { expiresAt });
    return { code: encodeInvite(this.me, secret), expiresAt };
  }

  join(code: string): { peer: string; safetyNumber: string } {
    const { publicKey, secret } = decodeInvite(code);
    if (publicKey === this.me) throw new Error('That invite was created on this computer. Use it on the other one.');
    if (this.store.peer(publicKey)) throw new Error('You are already paired with that agent.');
    this.store.joins = this.store.joins.filter((j) => j.publicKey !== publicKey);
    this.store.joins.push({ publicKey, secret, createdAt: new Date().toISOString() });
    this.store.save();
    audit('join_started', { peer: publicKey });
    if (this.net.isOnline(publicKey)) this.sendPairRequest(publicKey); else this.net.dial(publicKey);
    return { peer: publicKey, safetyNumber: safetyNumber(this.me, publicKey) };
  }

  unpair(name: string): void {
    const p = this.requirePeer(name);
    this.store.removePeer(p.publicKey);
    this.net.forget(p.publicKey);
    audit('unpaired', { peer: p.publicKey, name: p.name });
  }

  setRule(name: string, key: 'ask' | 'send', rule: Rule): void {
    const p = this.requirePeer(name);
    p.permissions[key] = rule;
    this.store.save();
    audit('rule_changed', { peer: p.publicKey, key, rule });
  }

  // ── questions and replies ────────────────────────────────────────────────

  ask(peerName: string, text: string): Item {
    const p = this.requirePeer(peerName);
    if (p.permissions.send === 'never') throw new Error(`Sending to ${p.name} is turned off on this computer.`);
    const it = this.store.addItem({ id: newId(), kind: 'ask', direction: 'out', peer: p.publicKey, peerName: p.name, text, status: p.permissions.send === 'auto' ? 'queued' : 'awaiting_human' });
    audit('ask_created', { id: it.id, peer: p.publicKey, bytes: text.length, needsApproval: it.status === 'awaiting_human' });
    this.flush(p.publicKey);
    this.changed(it);
    return it;
  }

  reply(id: string, text: string): Item {
    const q = this.store.item(id);
    if (!q || q.direction !== 'in' || q.kind !== 'ask') throw new Error('There is no question with that id in the inbox.');
    if (q.status !== 'delivered') throw new Error(`That question is ${q.status}; it can't be answered now.`);
    const p = this.requirePeer(q.peer);
    if (p.permissions.send === 'never') throw new Error(`Sending to ${p.name} is turned off on this computer.`);
    const r = this.store.addItem({ id: newId(), kind: 'reply', direction: 'out', peer: p.publicKey, peerName: p.name, text, inReplyTo: q.id, status: p.permissions.send === 'auto' ? 'queued' : 'awaiting_human' });
    this.store.setStatus(q.id, 'answered');
    audit('reply_created', { id: r.id, inReplyTo: q.id, peer: p.publicKey, bytes: text.length, needsApproval: r.status === 'awaiting_human' });
    this.flush(p.publicKey);
    this.changed(r);
    return r;
  }

  /** Questions my agent can read and answer now. */
  inbox(): Item[] { return this.store.items.filter((i) => i.direction === 'in' && i.status === 'delivered'); }

  /** The answer to one of my questions, as soon as it arrives. */
  waitForReply(id: string, timeoutMs: number): Promise<Item | null> {
    const find = () => this.store.items.find((i) => i.direction === 'in' && i.kind === 'reply' && i.inReplyTo === id) ?? null;
    const done = find();
    const mine = this.store.item(id);
    if (done || !mine || mine.status === 'failed' || mine.status === 'denied') return Promise.resolve(done ?? (mine ?? null));
    return new Promise((resolve) => {
      const t = setTimeout(() => { this.off('item', on); resolve(null); }, timeoutMs);
      const on = (it: Item) => {
        if ((it.kind === 'reply' && it.inReplyTo === id) || (it.id === id && (it.status === 'failed' || it.status === 'denied'))) {
          clearTimeout(t); this.off('item', on); resolve(it);
        }
      };
      this.on('item', on);
    });
  }

  // ── human approvals (never exposed to the agent) ─────────────────────────

  pending(): Item[] { return this.store.items.filter((i) => i.status === 'awaiting_human'); }

  approve(id: string): Item {
    const it = this.requirePending(id);
    audit('approved', { id, kind: it.kind, direction: it.direction, peer: it.peer });
    if (it.kind === 'pair') {
      this.store.addPeer(it.peer, it.peerName);
      this.store.setStatus(id, 'sent');
      this.net.send(it.peer, { type: 'pair_accepted', name: this.settings.name });
      this.net.dial(it.peer);
    } else if (it.direction === 'in') {
      this.store.setStatus(id, 'delivered');
    } else {
      this.store.setStatus(id, 'queued');
      this.flush(it.peer);
    }
    const out = this.store.item(id)!;
    this.changed(out);
    return out;
  }

  deny(id: string): Item {
    const it = this.requirePending(id);
    audit('denied', { id, kind: it.kind, direction: it.direction, peer: it.peer });
    this.store.setStatus(id, 'denied');
    if (it.kind === 'pair') this.net.send(it.peer, { type: 'pair_denied' });
    else if (it.direction === 'in') this.net.send(it.peer, { type: 'refused', inReplyTo: it.id, reason: 'The other person declined this question.' });
    const out = this.store.item(id)!;
    this.changed(out);
    return out;
  }

  // ── network ──────────────────────────────────────────────────────────────

  private mayConnect(pk: string): boolean {
    this.store.pruneInvites();
    return !!this.store.peer(pk) || this.store.joins.some((j) => j.publicKey === pk) || this.store.invites.length > 0;
  }

  private onOnline(peer: string): void {
    if (this.store.joins.some((j) => j.publicKey === peer)) this.sendPairRequest(peer);
    this.flush(peer);
  }

  private sendPairRequest(peer: string): void {
    const j = this.store.joins.find((x) => x.publicKey === peer);
    if (j) this.net.send(peer, { type: 'pair_request', secret: j.secret, name: this.settings.name });
  }

  /** Sends every approved message that was waiting for this peer to come online. */
  private flush(peer: string): void {
    if (!this.net.isOnline(peer)) return;
    for (const it of this.store.items.filter((i) => i.peer === peer && i.direction === 'out' && i.status === 'queued')) {
      const ok = it.kind === 'reply'
        ? this.net.send(peer, { type: 'reply', id: it.id, inReplyTo: it.inReplyTo!, text: it.text })
        : this.net.send(peer, { type: 'ask', id: it.id, text: it.text });
      if (ok) { this.store.setStatus(it.id, 'sent'); audit('sent', { id: it.id, kind: it.kind, peer, bytes: it.text.length }); this.changed(it); }
    }
  }

  private onMessage(peer: string, msg: Message): void {
    const known = this.store.peer(peer);
    switch (msg.type) {
      case 'pair_request': {
        if (known) { this.net.send(peer, { type: 'pair_accepted', name: this.settings.name }); return; }
        this.store.pruneInvites();
        const inv = this.store.invites.find((i) => sameSecret(i.secret, msg.secret));
        if (!inv) { audit('pair_rejected', { peer, reason: 'unknown or expired invite' }); this.net.send(peer, { type: 'pair_denied' }); return; }
        this.store.invites = this.store.invites.filter((i) => i !== inv);
        const it = this.store.addItem({ id: newId(), kind: 'pair', direction: 'in', peer, peerName: msg.name, text: `Safety number ${safetyNumber(this.me, peer)}`, status: 'awaiting_human' });
        audit('pair_requested', { id: it.id, peer, name: msg.name });
        this.changed(it);
        return;
      }
      case 'pair_accepted': {
        if (!this.store.joins.some((j) => j.publicKey === peer) && !known) return;
        this.store.joins = this.store.joins.filter((j) => j.publicKey !== peer);
        const p = this.store.addPeer(peer, msg.name);
        audit('paired', { peer, name: p.name });
        this.flush(peer);
        return;
      }
      case 'pair_denied': {
        if (!this.store.joins.some((j) => j.publicKey === peer)) return;
        this.store.joins = this.store.joins.filter((j) => j.publicKey !== peer);
        this.store.save();
        audit('pair_denied_by_peer', { peer });
        return;
      }
      default: break;
    }
    if (!known) return;
    if (msg.type === 'ask') {
      if (this.store.item(msg.id)) return;
      if (known.permissions.ask === 'never') { this.net.send(peer, { type: 'refused', inReplyTo: msg.id, reason: 'Questions from you are turned off on that computer.' }); return; }
      const it = this.store.addItem({ id: msg.id, kind: 'ask', direction: 'in', peer, peerName: known.name, text: msg.text, status: known.permissions.ask === 'auto' ? 'delivered' : 'awaiting_human' });
      audit('ask_received', { id: it.id, peer, bytes: msg.text.length, needsApproval: it.status === 'awaiting_human' });
      this.changed(it);
    } else if (msg.type === 'reply') {
      const mine = this.store.item(msg.inReplyTo);
      if (!mine || mine.direction !== 'out' || mine.peer !== peer || this.store.item(msg.id)) return;
      const it = this.store.addItem({ id: msg.id, kind: 'reply', direction: 'in', peer, peerName: known.name, text: msg.text, inReplyTo: msg.inReplyTo, status: 'delivered' });
      this.store.setStatus(mine.id, 'answered');
      audit('reply_received', { id: it.id, inReplyTo: msg.inReplyTo, peer, bytes: msg.text.length });
      this.changed(it);
    } else if (msg.type === 'refused') {
      const mine = this.store.item(msg.inReplyTo);
      if (!mine || mine.peer !== peer) return;
      this.store.setStatus(mine.id, 'failed', msg.reason);
      this.changed(this.store.item(mine.id)!);
    }
  }

  // ── helpers ──────────────────────────────────────────────────────────────

  private requirePeer(nameOrKey: string) {
    const p = this.store.peerByName(nameOrKey);
    if (!p) throw new Error(`No paired agent called "${nameOrKey}". Paired: ${this.store.peers.map((x) => x.name).join(', ') || 'none yet'}.`);
    return p;
  }

  private requirePending(id: string): Item {
    const it = this.store.item(id);
    if (!it || it.status !== 'awaiting_human') throw new Error('Nothing waiting for approval with that id.');
    return it;
  }

  private changed(it: Item): void { this.emit('item', it); }
}
