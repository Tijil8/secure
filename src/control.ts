// Local-only HTTP API on 127.0.0.1. The agent's key can ask, read and reply. Approving anything needs the passphrase, which is never stored on disk.
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';

import { file, type Limits } from './config.js';
import type { Link } from './link.js';
import { RULE_KEYS, verifyAudit, type RuleKey } from './store.js';
import { Passkeys } from './passkey.js';
import { approvalPage } from './ui.js';
import { passphraseMatches } from './vault.js';
import { presetWake, type Wake } from './waker.js';

const MAX_BODY = 1_000_000;
const COOKIE = 'secure_session';

/** The agent's key, saved for the MCP bridge. It opens only /agent/* routes. */
export function loadOrCreateAgentKey(): string {
  try { fs.rmSync(file('human.key'), { force: true }); } catch { /* older versions kept one */ }
  try { const k = fs.readFileSync(file('agent.key'), 'utf8').trim(); if (k) return k; } catch { /* first run */ }
  const k = crypto.randomBytes(24).toString('hex');
  fs.writeFileSync(file('agent.key'), k, { mode: 0o600 });
  return k;
}

type Handler = (body: Record<string, unknown>, url: URL, session: string) => Promise<unknown> | unknown;

/** Human sign-ins live only in this process's memory; a restart signs everyone out. */
class Sessions {
  private tokens: Map<string, number>;
  private failures = 0;
  private lockedUntil = 0;
  constructor(private limits: Limits, carried: Array<[string, number]> = []) { this.tokens = new Map(carried); }
  carry(): Array<[string, number]> { return [...this.tokens].filter(([, exp]) => exp > Date.now()); }

  login(passphrase: string): string {
    if (Date.now() < this.lockedUntil) throw new Error(`Too many wrong passphrases. Try again in ${Math.ceil((this.lockedUntil - Date.now()) / 1000)} s.`);
    if (!passphraseMatches(passphrase)) {
      if (++this.failures >= this.limits.maxLoginFailures) { this.failures = 0; this.lockedUntil = Date.now() + this.limits.lockoutSeconds * 1000; }
      throw new Error('Wrong passphrase.');
    }
    this.failures = 0;
    const t = crypto.randomBytes(32).toString('hex');
    this.tokens.set(t, Date.now() + this.limits.sessionHours * 3600_000);
    return t;
  }
  valid(t: string): boolean {
    const exp = this.tokens.get(t);
    if (exp && exp > Date.now()) return true;
    this.tokens.delete(t);
    return false;
  }
  logout(t: string): void { this.tokens.delete(t); }
}

export interface Control { server: http.Server; sessions: () => Array<[string, number]> }

export function startControl(link: Link, port: number, agentKey: string, carriedSessions: Array<[string, number]> = []): Promise<Control> {
  const sessions = new Sessions(link.settings.limits, carriedSessions);
  const passkeys = new Passkeys(port);
  // Anything that lets something reach the agent or leave the computer, or loosens a rule, needs a passkey touch for that exact action.
  const protectedActions: Record<string, (b: Record<string, unknown>, session: string) => unknown> = {
    approve: (b) => link.approve(str(b.id, 'id')),
    unpair: (b) => { link.unpair(str(b.peer, 'peer')); return { ok: true }; },
    rule: (b) => { link.setRule(str(b.peer, 'peer'), rk(b.key), rule(b.rule)); return { ok: true }; },
    access: (b) => link.setAccess(str(b.peer, 'peer'), b.reach === 'computer' ? 'computer' : 'folders', b.tools === 'all' ? 'all' : 'files'),
    share: (b) => link.shareFolder(str(b.peer, 'peer'), str(b.folder, 'folder'), b.remove === true),
    'decision-shared': (b) => link.setDecisionShared(str(b.id, 'id'), b.shared === true),
    wake: (b) => ({ wake: link.setWake(wakeFrom(b)) }),
    'file-limit': (b) => link.setFileLimit(Number(b.mb)),
    'add-passkey': (_b, session) => passkeys.registerOptions(session, true),
    update: (b) => link.installUpdate(str(b.version, 'version')),
  };
  const agent: Record<string, Handler> = {
    'GET /agent/status': () => link.status(),
    'POST /agent/invite': () => link.createInvite(),
    'POST /agent/join': (b) => link.join(str(b.code, 'code')),
    'POST /agent/ask': (b) => link.ask(str(b.peer, 'peer'), str(b.text, 'text'), typeof b.thread === 'string' && b.thread ? b.thread : undefined),
    'POST /agent/task-reply': (b) => link.replyToTask(str(b.id, 'id'), str(b.text, 'text')),
    'GET /agent/inbox': () => link.inbox(),
    'POST /agent/reply': (b) => link.reply(str(b.id, 'id'), str(b.text, 'text'), strs(b.sources)),
    'GET /agent/wait': (_b, u) => link.waitFor(u.searchParams.get('id') ?? '', Math.min(Number(u.searchParams.get('timeout') ?? 0) * 1000, 300_000)),
    'POST /agent/request-file': (b) => link.requestFile(str(b.peer, 'peer'), str(b.path, 'path'), typeof b.reason === 'string' ? b.reason : ''),
    'POST /agent/offer-file': (b) => link.offerFile(str(b.peer, 'peer'), str(b.path, 'path'), typeof b.note === 'string' ? b.note : ''),
    'GET /agent/received': () => link.received(),
    'POST /agent/task': (b) => link.requestTask(str(b.peer, 'peer'), str(b.text, 'text')),
    'POST /agent/task-update': (b) => link.updateTask(str(b.id, 'id'), str(b.note, 'note')),
    'POST /agent/task-complete': (b) => link.completeTask(str(b.id, 'id'), str(b.note, 'note'), strs(b.artifacts), b.failed === true, b.needsInput === true),
    'POST /agent/decision': (b) => link.recordDecision({ title: str(b.title, 'title'), decision: str(b.decision, 'decision'), why: str(b.why, 'why'),
      alternatives: typeof b.alternatives === 'string' ? b.alternatives : undefined, sources: strs(b.sources), tags: strs(b.tags), shared: b.shared !== false }),
    'GET /agent/brain': (_b, u) => link.searchMine(u.searchParams.get('q') ?? ''),
    'POST /agent/ask-brain': (b) => link.askBrain(str(b.peer, 'peer'), str(b.query, 'query')),
    'GET /agent/brain-copy': (_b, u) => link.searchCopy(link.store.peerByName(u.searchParams.get('peer') ?? '')?.publicKey ?? '', u.searchParams.get('q') ?? ''),
  };
  const human: Record<string, Handler> = {
    'POST /human/check-update': async () => ({ update_available: await link.lookForUpdate() }),
    'GET /human/state': () => (link.lookForUpdateSoon(), { ...link.status(), wakeLast: link.waker.last, wakePreset: link.waker.preset, passkeys: passkeys.count, pending: link.pending(), notices: link.notices(), maxFileBytes: link.settings.maxFileBytes, fileLimitMaxMB: link.settings.limits.fileLimitMaxMB, wakeMinutes: link.waker.minutes(), wakeInternet: link.wakeInternet(), wakeCommands: link.wakeCommands(), decisionsList: link.brain.mine }),
    'GET /human/history': (_b, u) => link.history(u.searchParams.get('peer') ?? ''),
    'GET /human/agent-log': (_b, u) => ({ log: link.agentLog(u.searchParams.get('id') ?? '') }),
    'POST /human/deny': (b) => link.deny(str(b.id, 'id')),
    'POST /human/dismiss': (b) => link.dismiss(str(b.id, 'id')),
    'GET /human/decisions': () => link.brain.mine,
    'GET /human/audit': () => verifyAudit(),
    'POST /human/passkey/options': (_b, _u, session) => passkeys.registerOptions(session),
    'POST /human/passkey/register': async (b, _u, session) => ({ passkeys: await passkeys.register(session, str(b.id, 'id'), b.response as never) }),
    'POST /human/challenge': (b, _u, session) => {
      const action = str(b.action, 'action');
      if (!protectedActions[action]) throw new Error(`Unknown action "${action}".`);
      return passkeys.challenge(session, action, (b.body ?? {}) as Record<string, unknown>);
    },
    'POST /human/confirm': async (b, _u, session) => {
      const { action, body } = await passkeys.confirm(session, str(b.id, 'id'), b.response as never);
      return protectedActions[action](body, session);
    },
  };

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', `http://127.0.0.1:${port}`);
    const send = (code: number, body: unknown, type = 'application/json') => {
      res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
      res.end(type === 'application/json' ? JSON.stringify(body) : String(body));
    };
    // Browsers on other sites must not reach this API: no CORS, and the host must be local.
    if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.host ?? '')) return send(403, { error: 'local only' });
    // Passkeys only work on a named host, so the page always lives on localhost.
    if (url.pathname === '/ui' && req.method === 'GET' && !(req.headers.host ?? '').startsWith('localhost')) { res.writeHead(302, { location: `http://localhost:${port}/ui` }); return res.end(); }
    if (url.pathname === '/ui' && req.method === 'GET') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY',
        'content-security-policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'" });
      return res.end(approvalPage());
    }
    const route = `${req.method} ${url.pathname}`;
    let session = '';
    const isHuman = url.pathname.startsWith('/human/');
    if (isHuman) {
      // A custom header can't be sent cross-site without a preflight, which this server never allows.
      if (req.headers['x-secure-human'] !== '1') return send(403, { error: 'missing header' });
      const token = String(req.headers['x-secure-session'] ?? cookie(req.headers.cookie, COOKIE));
      if (route === 'POST /human/login') {
        try {
          const t = sessions.login(String((await readBody(req)).passphrase ?? ''));
          res.setHeader('set-cookie', `${COOKIE}=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${link.settings.limits.sessionHours * 3600}`);
          return send(200, { token: t });
        } catch (e) { return send(401, { error: e instanceof Error ? e.message : String(e) }); }
      }
      if (route === 'POST /human/logout') { sessions.logout(token); res.setHeader('set-cookie', `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`); return send(200, { ok: true }); }
      if (!sessions.valid(token)) return send(401, { error: 'signin' });
      session = token;
    }
    const h = (isHuman ? human : agent)[route];
    if (!h) return send(404, { error: 'not found' });
    if (!isHuman && !same(String(req.headers['x-secure-key'] ?? ''), agentKey)) return send(401, { error: 'wrong key' });
    try {
      const body = req.method === 'POST' ? await readBody(req) : {};
      send(200, (await h(body, url, session)) ?? null);
    } catch (e) {
      send(400, { error: e instanceof Error ? e.message : String(e) });
    }
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve({ server, sessions: () => sessions.carry() }));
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

function cookie(header: string | undefined, name: string): string {
  for (const part of (header ?? '').split(';')) { const [k, ...v] = part.trim().split('='); if (k === name) return v.join('='); }
  return '';
}

function same(a: string, b: string): boolean {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function wakeFrom(b: Record<string, unknown>): Wake | null {
  if (b.preset === 'off') return null;
  const cwd = str(b.cwd, 'cwd');
  if (!fs.statSync(cwd).isDirectory()) throw new Error('cwd must be a folder.');
  const minutes = b.timeoutMinutes === undefined || b.timeoutMinutes === '' ? undefined : Number(b.timeoutMinutes);
  if (minutes !== undefined && !(Number.isInteger(minutes) && minutes >= 1 && minutes <= 10080)) throw new Error('The time limit must be a whole number of minutes, from 1 to 10080 (a week).');
  if (b.preset === 'claude' || b.preset === 'codex') return presetWake(b.preset, cwd, b.allowCommands === true, minutes, b.internet === true);
  if (b.preset !== 'custom') throw new Error('preset must be claude, codex, custom or off.');
  const line = str(b.line, 'command');
  const [command, ...args] = splitLine(line);
  return { preset: 'custom', line, question: { command, args }, task: { command, args }, cwd, timeoutMinutes: minutes ?? 0, timeoutSet: minutes !== undefined };
}

/** Splits a typed command line into words; "double quotes" keep spaces together. */
function splitLine(line: string): string[] {
  const words = [...line.matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2]);
  if (!words.length) throw new Error('Type the command that starts your agent.');
  return words;
}

function str(v: unknown, name: string): string {
  if (typeof v !== 'string' || !v.trim()) throw new Error(`"${name}" is required.`);
  return v;
}
function strs(v: unknown): string[] { return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []; }
function rk(v: unknown): RuleKey { if ((RULE_KEYS as readonly unknown[]).includes(v)) return v as RuleKey; throw new Error(`"key" must be one of ${RULE_KEYS.join(', ')}.`); }
function rule(v: unknown): 'auto' | 'ask' | 'never' { if (v === 'auto' || v === 'ask' || v === 'never') return v; throw new Error('"rule" must be auto, ask or never.'); }
