#!/usr/bin/env node
// securee: set up this computer, run the daemon, serve the agent's MCP tools, and approve from the terminal.
import fs from 'node:fs';
import path from 'node:path';

import { DEFAULT_PORT, ensureHome, file, HOME, readJson, readSettings, requireSettings, writeJson } from './config.js';
import { loadOrCreateAgentKey, startControl } from './control.js';
import { loadOrCreateIdentity, newIdentity } from './identity.js';
import { Link } from './link.js';
import { runMcp } from './mcp.js';
import { readPassphrase } from './prompt.js';
import { audit, Store, verifyAudit } from './store.js';
import { createVault, MIN_PASSPHRASE, unlock, vaultExists } from './vault.js';

const [cmd, ...args] = process.argv.slice(2);
const flag = (name: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };

const HELP = `securee: let AI agents on different computers talk, with both people's consent.

  securee init --name <agent-name> [--port ${DEFAULT_PORT}]   set up this computer and choose your passphrase
  securee daemon                                   run the link (asks for your passphrase; keep it open)
  securee ui                                       print the approval page address
  securee pending                                  list what waits for your approval
  securee approve <id> | deny <id>                 approve or deny one item (asks for your passphrase)
  securee share <peer> <folder>                    let a paired agent request files from a folder
  securee unshare <peer> <folder>                  stop sharing that folder
  securee rule <peer> <ask|send|files|tasks|brain> <auto|ask|never>
  securee wake claude|codex [--allow-commands]     wake your agent for questions and tasks YOU approved,
                                                     read-only for questions; run it in the project folder
  securee wake custom -- <command> [args…]         any other agent command (not sandboxed by Securee)
  securee wake off                                 stop waking the agent
  securee audit                                    check that the audit log was not edited
  securee rotate-identity                          new key pair for this computer (stop the daemon first; re-pair after)
  securee brain [search words]                     list or search your saved decisions
  securee mcp                                      MCP server for your agent (stdio)

Your passphrase is never saved. Your agent must never know it: type it yourself, don't put it in a file or a prompt.

Add to Claude Code:  claude mcp add securee -- securee mcp
Add to Codex:        codex mcp add securee -- securee mcp
Data folder: ${HOME}`;

const readSettingsFile = () => readJson<Record<string, unknown>>('settings.json', {});

/** Signs in with the passphrase for one command, then signs out. */
async function human(method: 'GET' | 'POST', p: string, body?: unknown) {
  const { port } = requireSettings();
  const base = `http://127.0.0.1:${port}`;
  const headers = { 'x-securee-human': '1', 'content-type': 'application/json' };
  const go = async (m: string, q: string, b: unknown, extra: Record<string, string> = {}) => {
    const res = await fetch(`${base}${q}`, { method: m, headers: { ...headers, ...extra }, body: b ? JSON.stringify(b) : undefined })
      .catch(() => { throw new Error('The daemon is not running. Start it with: securee daemon'); });
    const json = await res.json() as { error?: string; token?: string };
    if (!res.ok) throw new Error(json.error ?? String(res.status));
    return json;
  };
  const { token } = await go('POST', '/human/login', { passphrase: await readPassphrase('Securee passphrase: ') });
  try { return await go(method, p, body, { 'x-securee-session': token! }); } finally { await go('POST', '/human/logout', null, { 'x-securee-session': token! }).catch(() => {}); }
}

async function main(): Promise<void> {
  switch (cmd) {
    case 'init': {
      const name = flag('name');
      if (!name || !/^[a-z0-9][a-z0-9-]{1,40}$/i.test(name)) throw new Error('Give this agent a name: securee init --name mac-claude (letters, numbers and dashes).');
      ensureHome();
      const port = Number(flag('port') ?? readSettings()?.port ?? DEFAULT_PORT);
      writeJson('settings.json', { ...readSettingsFile(), name, port });
      if (!vaultExists()) {
        console.error(`Choose a passphrase (at least ${MIN_PASSPHRASE} characters). You type it to start Securee and to approve anything.\nType it yourself: your agent must never know it.`);
        const pass = await readPassphrase('Passphrase: ');
        if (process.stdin.isTTY && pass !== await readPassphrase('Again: ')) throw new Error('The two passphrases are different.');
        createVault(pass);
      } else unlock(await readPassphrase('Securee passphrase: '));
      const kp = loadOrCreateIdentity();
      loadOrCreateAgentKey();
      console.log(`Set up "${name}" in ${HOME}\nPublic key ${kp.publicKey.toString('hex').slice(0, 16)}…\nNext: securee daemon`);
      return;
    }
    case 'daemon': {
      const settings = requireSettings();
      unlock(await readPassphrase('Securee passphrase: '));
      const key = loadOrCreateAgentKey();
      const link = new Link(settings);
      await startControl(link, settings.port, key);
      await link.start();
      audit('daemon_started', { name: settings.name });
      console.log(`Securee "${settings.name}" is running.\nApprovals: http://127.0.0.1:${settings.port}/ui (sign in with your passphrase)`);
      link.on('item', (it) => {
        if (it.status !== 'awaiting_human') return;
        const warn = (it.data?.warnings as string[] | undefined)?.length ? `\n  WARNING: this ${(it.data!.warnings as string[]).join('; ')}` : '';
        console.log(`\n[needs you] ${it.kind} ${it.direction === 'in' ? 'from' : 'to'} ${it.peerName}: ${it.text.slice(0, 120)}${warn}\n  securee approve ${it.id}   or   securee deny ${it.id}`);
      });
      const stop = async () => { await link.stop(); process.exit(0); };
      process.on('SIGINT', stop);
      process.on('SIGTERM', stop);
      return;
    }
    case 'ui': {
      console.log(`http://127.0.0.1:${requireSettings().port}/ui`);
      return;
    }
    case 'pending': {
      const s = await human('GET', '/human/state') as unknown as { pending: Array<{ id: string; kind: string; direction: string; peerName: string; text: string; data?: { warnings?: string[] } }> };
      if (!s.pending.length) console.log('Nothing waiting.');
      for (const i of s.pending) console.log(`${i.id}  ${i.kind} ${i.direction === 'in' ? 'from' : 'to'} ${i.peerName}${i.data?.warnings?.length ? `\n  WARNING: this ${i.data.warnings.join('; ')}` : ''}\n  ${i.text.slice(0, 300)}`);
      return;
    }
    case 'approve':
    case 'deny': {
      if (!args[0]) throw new Error(`Usage: securee ${cmd} <id>`);
      const r = await human('POST', `/human/${cmd}`, { id: args[0] }) as unknown as { status: string };
      console.log(`${cmd === 'approve' ? 'Approved' : 'Denied'}: ${r.status}`);
      return;
    }
    case 'share':
    case 'unshare': {
      if (!args[0] || !args[1]) throw new Error(`Usage: securee ${cmd} <peer> <folder>`);
      const r = await human('POST', '/human/share', { peer: args[0], folder: path.resolve(args[1]), remove: cmd === 'unshare' }) as unknown as string[];
      console.log(r.length ? `Shared with ${args[0]}:\n  ${r.join('\n  ')}` : `Nothing is shared with ${args[0]}.`);
      return;
    }
    case 'rule': {
      if (args.length < 3) throw new Error('Usage: securee rule <peer> <ask|send|files|tasks|brain> <auto|ask|never>');
      await human('POST', '/human/rule', { peer: args[0], key: args[1], rule: args[2] });
      console.log(`${args[0]}: ${args[1]} = ${args[2]}`);
      return;
    }
    case 'wake': {
      const preset = args[0];
      if (!preset) throw new Error('Usage: securee wake claude|codex [--allow-commands]   or   securee wake custom -- <command> [args…]   or   securee wake off');
      const rest = args.indexOf('--') >= 0 ? args.slice(args.indexOf('--') + 1) : [];
      const body = { preset, cwd: process.cwd(), allowCommands: args.includes('--allow-commands'), command: rest[0], args: rest.slice(1) };
      const r = await human('POST', '/human/wake', body) as unknown as { wake: string | null };
      console.log(r.wake ? `Wakes ${r.wake}\nOnly for questions and tasks you approve.` : 'The agent is no longer woken.');
      if (preset === 'custom') console.log('A custom command is not sandboxed by Securee: give it only the tools it needs.');
      return;
    }
    case 'audit': {
      requireSettings();
      unlock(await readPassphrase('Securee passphrase: '));
      const r = verifyAudit();
      console.log(r.brokenAt === null ? `Audit log intact: ${r.lines} lines.` : `Audit log was edited: line ${r.brokenAt} of ${r.lines} (${r.reason}).`);
      if (r.brokenAt !== null) process.exitCode = 2;
      return;
    }
    case 'rotate-identity': {
      const settings = requireSettings();
      if (await fetch(`http://127.0.0.1:${settings.port}/ui`).then(() => true, () => false)) throw new Error('Stop the daemon first.');
      unlock(await readPassphrase('Securee passphrase: '));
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
    case 'brain': {
      const { port } = requireSettings();
      const key = fs.readFileSync(file('agent.key'), 'utf8').trim();
      const r = await fetch(`http://127.0.0.1:${port}/agent/brain?q=${encodeURIComponent(args.join(' '))}`, { headers: { 'x-securee-key': key } }).then((x) => x.json()) as Array<{ title: string; decision: string; sources: string[]; shared: boolean }>;
      if (!r.length) console.log('No decisions found.');
      for (const d of r) console.log(`${d.shared ? '[shared] ' : '[private]'} ${d.title}\n  ${d.decision}\n  sources: ${d.sources.join(', ') || 'none'}`);
      return;
    }
    case 'mcp': await runMcp(); return;
    default: console.log(HELP);
  }
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
