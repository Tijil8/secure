// Local-only HTTP API on 127.0.0.1. The agent's key can ask, read and reply; only the human's key can approve, deny or pair.
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';

import { file } from './config.js';
import type { Link } from './link.js';
import { RULE_KEYS, type RuleKey } from './store.js';
import { approvalPage } from './ui.js';

const MAX_BODY = 1_000_000;

export interface Keys { agent: string; human: string }

/** One key per role, saved next to the identity; the MCP bridge reads only agent.key. */
export function loadOrCreateKeys(): Keys {
  const read = (n: string) => { try { return fs.readFileSync(file(n), 'utf8').trim(); } catch { return ''; } };
  const make = (n: string) => { const k = crypto.randomBytes(24).toString('hex'); fs.writeFileSync(file(n), k, { mode: 0o600 }); return k; };
  return { agent: read('agent.key') || make('agent.key'), human: read('human.key') || make('human.key') };
}

type Handler = (body: Record<string, unknown>, url: URL) => Promise<unknown> | unknown;

export function startControl(link: Link, port: number, keys: Keys): Promise<http.Server> {
  const agent: Record<string, Handler> = {
    'GET /agent/status': () => link.status(),
    'POST /agent/invite': () => link.createInvite(),
    'POST /agent/join': (b) => link.join(str(b.code, 'code')),
    'POST /agent/ask': (b) => link.ask(str(b.peer, 'peer'), str(b.text, 'text')),
    'GET /agent/inbox': () => link.inbox(),
    'POST /agent/reply': (b) => link.reply(str(b.id, 'id'), str(b.text, 'text'), strs(b.sources)),
    'GET /agent/wait': (_b, u) => link.waitFor(u.searchParams.get('id') ?? '', Math.min(Number(u.searchParams.get('timeout') ?? 0) * 1000, 300_000)),
    'POST /agent/request-file': (b) => link.requestFile(str(b.peer, 'peer'), str(b.path, 'path'), typeof b.reason === 'string' ? b.reason : ''),
    'POST /agent/offer-file': (b) => link.offerFile(str(b.peer, 'peer'), str(b.path, 'path'), typeof b.note === 'string' ? b.note : ''),
    'GET /agent/received': () => link.received(),
    'POST /agent/task': (b) => link.requestTask(str(b.peer, 'peer'), str(b.text, 'text')),
    'POST /agent/task-update': (b) => link.updateTask(str(b.id, 'id'), str(b.note, 'note')),
    'POST /agent/task-complete': (b) => link.completeTask(str(b.id, 'id'), str(b.note, 'note'), strs(b.artifacts), b.failed === true),
    'POST /agent/decision': (b) => link.recordDecision({ title: str(b.title, 'title'), decision: str(b.decision, 'decision'), why: str(b.why, 'why'),
      alternatives: typeof b.alternatives === 'string' ? b.alternatives : undefined, sources: strs(b.sources), tags: strs(b.tags), shared: b.shared !== false }),
    'GET /agent/brain': (_b, u) => link.searchMine(u.searchParams.get('q') ?? ''),
    'POST /agent/ask-brain': (b) => link.askBrain(str(b.peer, 'peer'), str(b.query, 'query')),
    'GET /agent/brain-copy': (_b, u) => link.searchCopy(link.store.peerByName(u.searchParams.get('peer') ?? '')?.publicKey ?? '', u.searchParams.get('q') ?? ''),
  };
  const human: Record<string, Handler> = {
    'GET /human/state': () => ({ ...link.status(), pending: link.pending(), recent: link.store.items.slice(-40).reverse(), decisionsList: link.brain.mine }),
    'POST /human/approve': (b) => link.approve(str(b.id, 'id')),
    'POST /human/deny': (b) => link.deny(str(b.id, 'id')),
    'POST /human/unpair': (b) => { link.unpair(str(b.peer, 'peer')); return { ok: true }; },
    'POST /human/rule': (b) => { link.setRule(str(b.peer, 'peer'), rk(b.key), rule(b.rule)); return { ok: true }; },
    'POST /human/share': (b) => link.shareFolder(str(b.peer, 'peer'), str(b.folder, 'folder'), b.remove === true),
    'GET /human/decisions': () => link.brain.mine,
    'POST /human/decision-shared': (b) => link.setDecisionShared(str(b.id, 'id'), b.shared === true),
  };

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', `http://127.0.0.1:${port}`);
    const send = (code: number, body: unknown, type = 'application/json') => {
      res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
      res.end(type === 'application/json' ? JSON.stringify(body) : String(body));
    };
    // Browsers on other sites must not reach this API: no CORS, and the host must be local.
    if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.host ?? '')) return send(403, { error: 'local only' });
    const given = req.headers['x-agentlink-key'] ?? url.searchParams.get('k') ?? '';
    if (url.pathname === '/ui') return given === keys.human ? send(200, approvalPage(), 'text/html; charset=utf-8') : send(403, 'Open the link printed by "agentlink ui".', 'text/plain');
    const route = `${req.method} ${url.pathname}`;
    const table = url.pathname.startsWith('/human/') ? human : agent;
    const needed = url.pathname.startsWith('/human/') ? keys.human : keys.agent;
    const h = table[route];
    if (!h) return send(404, { error: 'not found' });
    if (given !== needed) return send(401, { error: 'wrong key' });
    try {
      const body = req.method === 'POST' ? await readBody(req) : {};
      send(200, (await h(body, url)) ?? null);
    } catch (e) {
      send(400, { error: e instanceof Error ? e.message : String(e) });
    }
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}

function readBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => { size += c.length; if (size > MAX_BODY) { reject(new Error('Message too large.')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch { reject(new Error('Body must be JSON.')); } });
    req.on('error', reject);
  });
}

function str(v: unknown, name: string): string {
  if (typeof v !== 'string' || !v.trim()) throw new Error(`"${name}" is required.`);
  return v;
}
function strs(v: unknown): string[] { return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []; }
function rk(v: unknown): RuleKey { if ((RULE_KEYS as readonly unknown[]).includes(v)) return v as RuleKey; throw new Error(`"key" must be one of ${RULE_KEYS.join(', ')}.`); }
function rule(v: unknown): 'auto' | 'ask' | 'never' { if (v === 'auto' || v === 'ask' || v === 'never') return v; throw new Error('"rule" must be auto, ask or never.'); }
