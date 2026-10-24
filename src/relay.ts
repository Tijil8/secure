// The relay: a middle server so two computers never connect to each other directly and never learn each other's IP. It only joins two encrypted pipes; it can't read them.
import { EventEmitter } from 'node:events';
import type { Duplex } from 'node:stream';
import HyperDHT, { type DhtStream } from 'hyperdht';
import NoiseSecretStream from '@hyperswarm/secret-stream';

import type { KeyPair } from './identity.js';
import { newId } from './store.js';

const MAX_HEADER = 4096;
const PENDING_MS = 20_000;
const MAX_BUFFER = 1_000_000;

type Line = { t: 'watch'; peers: string[] } | { t: 'dial'; to: string } | { t: 'accept'; id: string }
  | { t: 'online'; pk: string } | { t: 'offline'; pk: string } | { t: 'incoming'; from: string; id: string };

const isKey = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v);

/** Reads the first line of a stream, then hands over the rest untouched. */
function firstLine(s: Duplex, onLine: (line: Line | null, rest: Buffer) => void): void {
  let buf = Buffer.alloc(0);
  const onData = (c: Buffer) => {
    buf = Buffer.concat([buf, c]);
    const nl = buf.indexOf(10);
    if (nl < 0) { if (buf.length > MAX_HEADER) { s.off('data', onData); onLine(null, Buffer.alloc(0)); } return; }
    s.off('data', onData);
    s.pause();
    let line: Line | null = null;
    try { line = JSON.parse(buf.subarray(0, nl).toString('utf8')) as Line; } catch { /* bad header */ }
    onLine(line, buf.subarray(nl + 1));
  };
  s.on('data', onData);
}

function lines(s: Duplex, onLine: (l: Line) => void, rest: Buffer = Buffer.alloc(0)): void {
  let buf = rest.toString('utf8');
  const eat = () => {
    let nl: number;
    while ((nl = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, nl); buf = buf.slice(nl + 1); try { onLine(JSON.parse(l) as Line); } catch { /* ignore */ } }
    if (buf.length > MAX_HEADER) s.destroy();
  };
  s.on('data', (c: Buffer) => { buf += c.toString('utf8'); eat(); });
  s.resume();
  eat();
}

const send = (s: Duplex, l: Line) => s.write(JSON.stringify(l) + '\n');

// ── the relay server (runs on a machine you trust, e.g. a small VPS) ──────────

export async function runRelay(keys: KeyPair, allowed: () => Set<string>, log: (m: string) => void): Promise<() => Promise<void>> {
  const dht = new HyperDHT();
  const controls = new Map<string, { s: DhtStream; watch: Set<string> }>();
  const pending = new Map<string, { from: string; to: string; s: DhtStream; buffered: Buffer[]; size: number; timer: NodeJS.Timeout }>();
  const tellWatchers = (pk: string, t: 'online' | 'offline') => { for (const c of controls.values()) if (c.watch.has(pk)) send(c.s, { t, pk }); };

  const server = dht.createServer((conn) => {
    const me = conn.remotePublicKey.toString('hex');
    conn.on('error', () => {});
    if (!allowed().has(me)) { log(`refused ${me.slice(0, 12)}… (not allowed on this relay)`); conn.destroy(); return; }
    firstLine(conn, (line, rest) => {
      if (!line) return conn.destroy();
      if (line.t === 'watch') {
        controls.get(me)?.s.destroy();
        const c = { s: conn, watch: new Set((Array.isArray(line.peers) ? line.peers : []).filter(isKey).slice(0, 1000)) };
        controls.set(me, c);
        for (const pk of c.watch) if (controls.has(pk)) send(conn, { t: 'online', pk });
        tellWatchers(me, 'online');
        lines(conn, (l) => {
          if (l.t !== 'watch' || !Array.isArray(l.peers)) return;
          c.watch = new Set(l.peers.filter(isKey).slice(0, 1000));
          for (const pk of c.watch) if (controls.has(pk)) send(conn, { t: 'online', pk });
        }, rest);
        conn.on('close', () => { if (controls.get(me)?.s === conn) { controls.delete(me); tellWatchers(me, 'offline'); } });
        return;
      }
      if (line.t === 'dial' && isKey(line.to)) {
        const target = controls.get(line.to);
        if (!target) return conn.destroy();
        const id = newId();
        const p = { from: me, to: line.to, s: conn, buffered: (rest.length ? [rest] : []) as Buffer[], size: rest.length, timer: setTimeout(() => { pending.delete(id); conn.destroy(); }, PENDING_MS) };
        conn.on('data', (c: Buffer) => { p.buffered.push(c); p.size += c.length; if (p.size > MAX_BUFFER) conn.destroy(); });
        conn.resume();
        conn.on('close', () => { clearTimeout(p.timer); pending.delete(id); });
        pending.set(id, p);
        send(target.s, { t: 'incoming', from: me, id });
        return;
      }
      if (line.t === 'accept' && typeof line.id === 'string') {
        const p = pending.get(line.id);
        if (!p || p.to !== me) return conn.destroy();
        pending.delete(line.id);
        clearTimeout(p.timer);
        p.s.removeAllListeners('data');
        for (const b of p.buffered) conn.write(b);
        if (rest.length) p.s.write(rest);
        p.s.pipe(conn).pipe(p.s);
        const end = () => { p.s.destroy(); conn.destroy(); };
        p.s.on('close', end); conn.on('close', end);
        conn.resume(); p.s.resume();
        log(`joined ${p.from.slice(0, 12)}… ↔ ${me.slice(0, 12)}…`);
        return;
      }
      conn.destroy();
    });
  });
  await server.listen(keys);
  return async () => { await server.close(); await dht.destroy(); };
}

// ── the client side, used by the daemon when a relay is set ───────────────────

export interface RelayEvents { connection: [stream: NoiseSecretStream, peer: string] }

/** Connects to peers only through the relay. Never opens a direct connection, so peers never see this computer's IP. */
export class RelayClient extends EventEmitter<RelayEvents> {
  private dht = new HyperDHT();
  private control: DhtStream | null = null;
  private watch = new Set<string>();
  private online = new Set<string>();
  private dialing = new Set<string>();
  private stopped = false;

  constructor(private keys: KeyPair, private relay: string, private me: string, private allow: (pk: string) => boolean,
    private connected: (pk: string) => boolean, private mustDial: (pk: string) => boolean) { super(); }

  start(): void { this.connectControl(); }

  dial(pk: string): void {
    this.watch.add(pk);
    if (this.control) send(this.control, { t: 'watch', peers: [...this.watch] });
    if (this.online.has(pk)) this.maybeDial(pk);
  }

  forget(pk: string): void { this.watch.delete(pk); if (this.control) send(this.control, { t: 'watch', peers: [...this.watch] }); }

  /** Called when a peer connection closes, to reconnect while both are still online. */
  lost(pk: string): void { if (!this.stopped) setTimeout(() => this.maybeDial(pk), 2000); }

  async stop(): Promise<void> { this.stopped = true; this.control?.destroy(); await this.dht.destroy(); }

  private connectControl(): void {
    if (this.stopped) return;
    const c = this.dht.connect(Buffer.from(this.relay, 'hex'), { keyPair: this.keys });
    this.control = c;
    send(c, { t: 'watch', peers: [...this.watch] });
    c.on('error', () => {});
    c.on('close', () => { if (this.control === c) { this.control = null; this.online.clear(); setTimeout(() => this.connectControl(), 3000); } });
    lines(c, (l) => {
      if (l.t === 'online' && isKey(l.pk)) { this.online.add(l.pk); this.maybeDial(l.pk); }
      if (l.t === 'offline' && isKey(l.pk)) this.online.delete(l.pk);
      if (l.t === 'incoming' && isKey(l.from) && typeof l.id === 'string' && this.allow(l.from)) this.pipe({ t: 'accept', id: l.id }, false, l.from);
    });
  }

  /** The smaller key dials, so the two sides don't both dial at once; a joiner always dials the inviter. */
  private maybeDial(pk: string): void {
    if (this.stopped || !this.online.has(pk) || this.connected(pk) || this.dialing.has(pk)) return;
    if (!(this.me < pk || this.mustDial(pk))) return;
    this.pipe({ t: 'dial', to: pk }, true, pk);
  }

  private pipe(header: Line, initiator: boolean, pk: string): void {
    if (initiator) this.dialing.add(pk);
    const raw = this.dht.connect(Buffer.from(this.relay, 'hex'), { keyPair: this.keys });
    raw.on('error', () => {});
    send(raw, header);
    const s = new NoiseSecretStream(initiator, raw, { keyPair: this.keys, remotePublicKey: initiator ? Buffer.from(pk, 'hex') : undefined });
    s.on('error', () => {});
    const done = () => this.dialing.delete(pk);
    s.opened.then((ok) => {
      done();
      if (!ok || s.remotePublicKey?.toString('hex') !== pk) { s.destroy(); return; }
      this.emit('connection', s, pk);
    }, () => { done(); s.destroy(); });
    raw.on('close', done);
  }
}
