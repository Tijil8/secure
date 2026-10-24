// The encrypted tunnel: direct (Hyperswarm finds peers by public key, punches through routers, Noise encryption) or only through a relay so peers never see this computer's IP.
import type { Duplex } from 'node:stream';
import { EventEmitter } from 'node:events';
import Hyperswarm from 'hyperswarm';

import type { KeyPair } from './identity.js';
import { MAX_LINE_BYTES, Message } from './protocol.js';
import { RelayClient } from './relay.js';

type PeerConnection = Duplex & { remotePublicKey: Buffer };

export interface NetEvents {
  message: [peer: string, msg: Message];
  online: [peer: string];
  offline: [peer: string];
}

export class Net extends EventEmitter<NetEvents> {
  private swarm: Hyperswarm | null = null;
  private relay: RelayClient | null = null;
  private conns = new Map<string, PeerConnection>();

  /** allow() decides who may even open a connection: known peers, or anyone while an invite is open. */
  constructor(keyPair: KeyPair, private allow: (peer: string) => boolean, opts: { relay: string | null; mustDial: (peer: string) => boolean }) {
    super();
    if (opts.relay) {
      this.relay = new RelayClient(keyPair, opts.relay, keyPair.publicKey.toString('hex'), allow, (pk) => this.conns.has(pk), opts.mustDial);
      this.relay.on('connection', (conn) => { if (this.allow(conn.remotePublicKey.toString('hex'))) this.attach(conn as unknown as PeerConnection); else conn.destroy(); });
    } else {
      const swarm = new Hyperswarm({ keyPair, firewall: (pk) => !this.allow(pk.toString('hex')) });
      swarm.on('connection', (conn) => this.attach(conn));
      this.swarm = swarm;
    }
  }

  get viaRelay(): boolean { return !!this.relay; }

  async start(peers: string[]): Promise<void> {
    if (this.swarm) await this.swarm.listen(); else this.relay!.start();
    for (const p of peers) this.dial(p);
  }

  /** Keeps trying to reach this peer whenever both are online. */
  dial(peer: string): void { if (this.swarm) this.swarm.joinPeer(Buffer.from(peer, 'hex')); else this.relay!.dial(peer); }
  forget(peer: string): void {
    if (this.swarm) this.swarm.leavePeer(Buffer.from(peer, 'hex')); else this.relay!.forget(peer);
    this.conns.get(peer)?.destroy();
  }

  isOnline(peer: string): boolean { return this.conns.has(peer); }

  send(peer: string, msg: Message): boolean {
    const c = this.conns.get(peer);
    if (!c) return false;
    c.write(JSON.stringify(msg) + '\n');
    return true;
  }

  /** Like send, but waits while the connection's buffer is full, so big files don't pile up in memory. */
  async sendDrained(peer: string, msg: Message): Promise<boolean> {
    const c = this.conns.get(peer);
    if (!c) return false;
    if (!c.write(JSON.stringify(msg) + '\n')) await new Promise<void>((r) => { c.once('drain', r); c.once('close', r); });
    return this.conns.get(peer) === c;
  }

  async stop(): Promise<void> { if (this.swarm) await this.swarm.destroy(); else await this.relay!.stop(); }

  private attach(conn: PeerConnection): void {
    const peer = conn.remotePublicKey.toString('hex');
    this.conns.get(peer)?.destroy();
    this.conns.set(peer, conn);
    this.emit('online', peer);
    let buf = '';
    conn.on('data', (chunk: Buffer) => {
      buf += chunk.toString('utf8');
      if (buf.length > MAX_LINE_BYTES) { conn.destroy(); return; }
      let nl: number;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl);
        buf = buf.slice(nl + 1);
        const parsed = (() => { try { return Message.safeParse(JSON.parse(line)); } catch { return null; } })();
        if (parsed?.success) this.emit('message', peer, parsed.data);
      }
    });
    const gone = () => { if (this.conns.get(peer) === conn) { this.conns.delete(peer); this.emit('offline', peer); this.relay?.lost(peer); } };
    conn.on('close', gone);
    conn.on('error', gone);
  }
}
