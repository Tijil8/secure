#!/usr/bin/env node
// secure: set up this computer, run the daemon, serve the agent's MCP tools, and approve from the terminal.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { DEFAULT_PORT, ensureHome, moveOldHome, file, HOME, readJson, readSettings, requireSettings, writeJson } from './config.js';
import { loadOrCreateAgentKey, startControl, type Control } from './control.js';
import { loadOrCreateIdentity, newIdentity } from './identity.js';
import { Link } from './link.js';
import HyperDHT from 'hyperdht';

import { runMcp } from './mcp.js';
import { runRelay } from './relay.js';
import { connectAgents, openPage } from './setup.js';
import { APP_DIR, appCli, currentVersion, installedVersion, installVersion, newer, runningAs } from './update.js';
import { spawn } from 'node:child_process';
import { readPassphrase } from './prompt.js';
import { audit, Store, verifyAudit } from './store.js';
import { createVault, exportKey, MIN_PASSPHRASE, unlock, useKey, vaultExists } from './vault.js';

const [cmd, ...args] = process.argv.slice(2);
const CLI = fileURLToPath(import.meta.url);
const START = runningAs() === 'source' ? `node "${CLI}" start` : 'npx secure-agents start';
const flag = (name: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };

const HELP = `secure: let AI agents on different computers talk, with both people's consent.

  secure guide                                    setup steps for an AI agent (it follows them for you)
  secure start --name <computer-name>             first time: set up, connect your agents, run, open the page
  secure start                                    every time after: run Secure (keep the window open)
  secure init --name <name> | daemon              the same in two separate steps
  secure ui                                       print the approval page address
  secure pending                                  list what waits for your approval
  secure deny <id>                                deny one item (asks for your passphrase)
  Approving, sharing folders, rules and wake-up are on the approval page: each needs a passkey touch
  (Touch ID, Windows Hello or your phone), so an agent can't do them even if it knows your passphrase.
  secure audit                                    check that the audit log was not edited
  secure rotate-identity                          new key pair for this computer (stop the daemon first; re-pair after)
  secure id                                       this computer's public key (to allow it on a relay)
  secure use-relay <relay-key> | off              connect only through a relay: paired peers never see your IP
  secure relay                                    run a relay (on a server you trust), prints its key
  secure relay allow <public-key>                 let a computer use this relay
  secure brain [search words]                     list or search your saved decisions
  secure mcp                                      MCP server for your agent (stdio)

Your passphrase is never saved. Your agent must never know it: type it yourself, don't put it in a file or a prompt.

"secure start" connects Claude Code and Codex for you. For another agent, add a local (stdio) MCP server: secure mcp
Data folder: ${HOME}`;

const readSettingsFile = () => readJson<Record<string, unknown>>('settings.json', {});

/** Signs in with the passphrase for one command, then signs out. */
async function human(method: 'GET' | 'POST', p: string, body?: unknown) {
  const { port } = requireSettings();
  const base = `http://127.0.0.1:${port}`;
  const headers = { 'x-secure-human': '1', 'content-type': 'application/json' };
  const go = async (m: string, q: string, b: unknown, extra: Record<string, string> = {}) => {
    const res = await fetch(`${base}${q}`, { method: m, headers: { ...headers, ...extra }, body: b ? JSON.stringify(b) : undefined })
      .catch(() => { throw new Error('The daemon is not running. Start it with: secure daemon'); });
    const json = await res.json() as { error?: string; token?: string };
    if (!res.ok) throw new Error(json.error ?? String(res.status));
    return json;
  };
  const { token } = await go('POST', '/human/login', { passphrase: await readPassphrase('Secure passphrase: ') });
  try { return await go(method, p, body, { 'x-secure-session': token! }); } finally { await go('POST', '/human/logout', null, { 'x-secure-session': token! }).catch(() => {}); }
}

/** "npx secure-agents start": the first time, keep this version in ~/.secure/app; after that always run that pinned copy. Updates are approved on the page. */
async function runPinned(): Promise<void> {
  ensureHome();
  const have = installedVersion(), got = currentVersion();
  if (!have) {
    console.log(`Installing Secure ${got} in ${APP_DIR}…`);
    installVersion(got);
  } else if (newer(got, have)) {
    console.log(`Secure ${got} is available (this computer runs ${have}). Install it on the approval page: it needs your passkey.`);
  }
  const child = spawn(process.execPath, [appCli(), 'start', ...args], { stdio: 'inherit' });
  for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => child.kill(sig));
  await new Promise<void>((resolve) => child.on('exit', (code) => { process.exitCode = code ?? 0; resolve(); }));
}

/** First run: name, passphrase (typed twice), key pair and the agent's key. */
async function setUp(name: string): Promise<void> {
  if (!/^[a-z0-9][a-z0-9-]{1,40}$/i.test(name)) throw new Error('Use letters, numbers and dashes for the name, e.g. my-laptop.');
  ensureHome();
  const port = Number(flag('port') ?? readSettings()?.port ?? DEFAULT_PORT);
  writeJson('settings.json', { ...readSettingsFile(), name, port });
  if (!vaultExists()) {
    console.error(`Choose a passphrase (at least ${MIN_PASSPHRASE} characters). You type it to start Secure and to sign in to its page.\nType it yourself: your agent must never know it. It can't be recovered, so keep it somewhere safe.`);
    const pass = await readPassphrase('Passphrase: ');
    if (process.stdin.isTTY && pass !== await readPassphrase('Again: ')) throw new Error('The two passphrases are different.');
    createVault(pass);
  }
  const kp = loadOrCreateIdentity();
  loadOrCreateAgentKey();
  console.log(`Set up "${name}" in ${HOME} (key ${kp.publicKey.toString('hex').slice(0, 16)}…)`);
}

async function runDaemon(settings: NonNullable<ReturnType<typeof readSettings>>, carriedSessions: Array<[string, number]> = []): Promise<void> {
  const key = loadOrCreateAgentKey();
  const link = new Link(settings);
  let control: Control | null = null;
  const stop = async () => { await link.stop(); process.exit(0); };
  link.on('restart', () => { if (control) void restartInPlace(link, control, stop); });
  control = await startControl(link, settings.port, key, carriedSessions).catch((e: NodeJS.ErrnoException) => {
    throw new Error(e.code === 'EADDRINUSE' ? `Secure is already running on this computer (port ${settings.port}). Use that window, or close it first.` : e.message);
  });
  await link.start();
  audit('daemon_started', { name: settings.name });
  console.log(`Secure "${settings.name}" is running${settings.relay ? ' through the relay (peers cannot see your IP)' : ''}.\nApprovals: http://localhost:${settings.port}/ui (passphrase, then a passkey touch for each approval)`);
  link.on('item', (it) => {
    if (it.status !== 'awaiting_human') return;
    const warn = (it.data?.warnings as string[] | undefined)?.length ? `\n  WARNING: this ${(it.data!.warnings as string[]).join('; ')}` : '';
    console.log(`\n[needs you] ${it.kind} ${it.direction === 'in' ? 'from' : 'to'} ${it.peerName}: ${it.text.slice(0, 120)}${warn}\n  approve on http://localhost:${settings.port}/ui`);
  });
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

/** After a passkey-approved update: stop, start the new version in this same window, and hand it the unlocked key and page sign-ins over a private channel. */
async function restartInPlace(link: Link, control: Control, stop: () => Promise<void>): Promise<void> {
  console.log('\nUpdate installed. Restarting Secure with the new version…');
  const handoff = { key: exportKey(), sessions: control.sessions() };
  process.off('SIGINT', stop); process.off('SIGTERM', stop);
  await link.stop();
  control.server.closeAllConnections();
  await new Promise<void>((resolve) => control.server.close(() => resolve()));
  const child = spawn(process.execPath, [appCli(), 'daemon', '--handoff'], { stdio: ['inherit', 'inherit', 'inherit', 'ipc'] });
  child.send(handoff, () => child.disconnect());
  for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => child.kill(sig));
  child.on('exit', (code) => process.exit(code ?? 0));
}

function takeHandoff(): Promise<{ key: string; sessions: Array<[string, number]> }> {
  return new Promise((resolve, reject) => {
    if (!process.send) return reject(new Error('--handoff is only used by Secure itself after an update.'));
    process.once('message', (m) => resolve(m as { key: string; sessions: Array<[string, number]> }));
  });
}

async function main(): Promise<void> {
  if (['start', 'init', 'daemon'].includes(cmd)) { const moved = await moveOldHome(); if (moved) console.log(moved); }
  switch (cmd) {
    case 'start': {
      if (runningAs() === 'download') return runPinned();
      const name = flag('name');
      let settings = readSettings();
      if (!vaultExists()) {
        if (!name) throw new Error(`First time on this computer: give it a name.\n  ${START} --name my-laptop`);
        await setUp(name);
        settings = requireSettings();
      } else {
        if (!settings) throw new Error('Secure data is incomplete on this computer.');
        if (name && name !== settings.name) console.log(`(This computer is already set up as "${settings.name}"; keeping that name.)`);
        unlock(await readPassphrase('Secure passphrase: '));
      }
      if (!args.includes('--no-agents')) for (const line of connectAgents(CLI)) console.log(line);
      await runDaemon(settings!);
      if (!args.includes('--no-open')) openPage(`http://localhost:${settings!.port}/ui`);
      console.log(`\nKeep this window open: Secure works only while it runs.\nNext time, start it with:  ${START}\nRestart your agent (Claude Code, Codex…) once so it loads the Secure tools.`);
      return;
    }
    case 'init': {
      const name = flag('name');
      if (!name) throw new Error(`Give this computer a name: ${START} --name my-laptop`);
      if (vaultExists()) unlock(await readPassphrase('Secure passphrase: '));
      await setUp(name);
      return;
    }
    case 'daemon': {
      const settings = requireSettings();
      if (args.includes('--handoff')) {
        const h = await takeHandoff();
        useKey(h.key);
        await runDaemon(settings, h.sessions);
        return;
      }
      unlock(await readPassphrase('Secure passphrase: '));
      await runDaemon(settings);
      return;
    }
    case 'ui': {
      console.log(`http://localhost:${requireSettings().port}/ui`);
      return;
    }
    case 'pending': {
      const s = await human('GET', '/human/state') as unknown as { pending: Array<{ id: string; kind: string; direction: string; peerName: string; text: string; data?: { warnings?: string[] } }> };
      if (!s.pending.length) console.log('Nothing waiting.');
      for (const i of s.pending) console.log(`${i.id}  ${i.kind} ${i.direction === 'in' ? 'from' : 'to'} ${i.peerName}${i.data?.warnings?.length ? `\n  WARNING: this ${i.data.warnings.join('; ')}` : ''}\n  ${i.text.slice(0, 300)}`);
      return;
    }
    case 'deny': {
      if (!args[0]) throw new Error('Usage: secure deny <id>');
      const r = await human('POST', '/human/deny', { id: args[0] }) as unknown as { status: string };
      console.log(`Denied: ${r.status}`);
      return;
    }
    case 'approve':
    case 'share':
    case 'unshare':
    case 'rule':
    case 'wake': {
      console.log(`This needs your passkey (Touch ID, Windows Hello or your phone), so do it on the approval page:\n  http://localhost:${requireSettings().port}/ui\nThe terminal can only list (secure pending) and deny (secure deny <id>).`);
      return;
    }
    case 'audit': {
      requireSettings();
      unlock(await readPassphrase('Secure passphrase: '));
      const r = verifyAudit();
      console.log(r.brokenAt === null ? `Audit log intact: ${r.lines} lines.` : `Audit log was edited: line ${r.brokenAt} of ${r.lines} (${r.reason}).`);
      if (r.brokenAt !== null) process.exitCode = 2;
      return;
    }
    case 'rotate-identity': {
      const settings = requireSettings();
      if (await fetch(`http://127.0.0.1:${settings.port}/ui`).then(() => true, () => false)) throw new Error('Stop the daemon first.');
      unlock(await readPassphrase('Secure passphrase: '));
      const store = new Store(settings.limits.maxItems);
      const before = store.peers.length;
      const kp = newIdentity();
      store.peers = []; store.joins = []; store.invites = [];
      store.save();
      fs.rmSync(file('brain-copies.sealed'), { force: true });
      audit('identity_rotated', { publicKey: kp.publicKey.toString('hex'), peersRemoved: before });
      console.log(`New identity ${kp.publicKey.toString('hex').slice(0, 16)}…. ${before} paired agent(s) removed: pair with them again.`);
      return;
    }
    case 'id': {
      requireSettings();
      unlock(await readPassphrase('Secure passphrase: '));
      console.log(loadOrCreateIdentity().publicKey.toString('hex'));
      return;
    }
    case 'use-relay': {
      if (!args[0]) throw new Error('Usage: secure use-relay <relay-key>   or   secure use-relay off');
      if (args[0] !== 'off' && !/^[0-9a-f]{64}$/.test(args[0])) throw new Error('A relay key is 64 hex characters, printed by "secure relay".');
      writeJson('settings.json', { ...readSettingsFile(), relay: args[0] === 'off' ? null : args[0] });
      console.log(args[0] === 'off' ? 'Direct connections again: paired peers can see your IP. Restart the daemon.' : 'This computer now connects only through that relay. Restart the daemon, and set the same relay on the other computer.');
      return;
    }
    case 'relay': {
      ensureHome();
      const allowed = () => new Set(readJson<string[]>('relay-allow.json', []));
      if (args[0] === 'allow') {
        if (!/^[0-9a-f]{64}$/.test(args[1] ?? '')) throw new Error('Usage: secure relay allow <public-key>   (the key "secure id" prints on that computer)');
        writeJson('relay-allow.json', [...new Set([...allowed(), args[1]])]);
        console.log(`Allowed ${args[1].slice(0, 16)}…. ${allowed().size} computer(s) may use this relay.`);
        return;
      }
      const saved = readJson<{ publicKey: string; secretKey: string } | null>('relay-key.json', null);
      const kp = saved ? { publicKey: Buffer.from(saved.publicKey, 'hex'), secretKey: Buffer.from(saved.secretKey, 'hex') } : HyperDHT.keyPair();
      if (!saved) writeJson('relay-key.json', { publicKey: kp.publicKey.toString('hex'), secretKey: kp.secretKey.toString('hex') });
      const stop = await runRelay(kp, allowed, (m) => console.log(`${new Date().toISOString()} ${m}`));
      console.log(`Secure relay running.\nRelay key: ${kp.publicKey.toString('hex')}\nOn each computer: secure use-relay ${kp.publicKey.toString('hex')}\nAllowed computers: ${allowed().size} (add with: secure relay allow <key>)`);
      const end = async () => { await stop(); process.exit(0); };
      process.on('SIGINT', end); process.on('SIGTERM', end);
      return;
    }
    case 'brain': {
      const { port } = requireSettings();
      const key = fs.readFileSync(file('agent.key'), 'utf8').trim();
      const r = await fetch(`http://127.0.0.1:${port}/agent/brain?q=${encodeURIComponent(args.join(' '))}`, { headers: { 'x-secure-key': key } }).then((x) => x.json()) as Array<{ title: string; decision: string; sources: string[]; shared: boolean }>;
      if (!r.length) console.log('No decisions found.');
      for (const d of r) console.log(`${d.shared ? '[shared] ' : '[private]'} ${d.title}\n  ${d.decision}\n  sources: ${d.sources.join(', ') || 'none'}`);
      return;
    }
    case 'mcp': await runMcp(); return;
    case 'guide': console.log(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'AGENTS.md'), 'utf8')); return;
    default: console.log(HELP);
  }
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
