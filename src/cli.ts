#!/usr/bin/env node
// agentlink: set up this computer, run the daemon, serve the agent's MCP tools, and approve from the terminal.
import fs from 'node:fs';
import path from 'node:path';

import { DEFAULT_PORT, ensureHome, file, HOME, readJson, readSettings, requireSettings, writeJson } from './config.js';
import { loadOrCreateKeys, startControl } from './control.js';
import { loadOrCreateIdentity } from './identity.js';
import { Link } from './link.js';
import { runMcp } from './mcp.js';

const [cmd, ...args] = process.argv.slice(2);
const flag = (name: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };

const HELP = `agentlink: let AI agents on different computers talk, with both people's consent.

  agentlink init --name <agent-name> [--port ${DEFAULT_PORT}]   set up this computer
  agentlink daemon                                   run the link (keep it open)
  agentlink ui                                       print the approval page link
  agentlink pending                                  list what waits for your approval
  agentlink approve <id> | deny <id>                 approve or deny one item
  agentlink share <peer> <folder>                    let a paired agent request files from a folder
  agentlink unshare <peer> <folder>                  stop sharing that folder
  agentlink rule <peer> <ask|send|files|tasks|brain> <auto|ask|never>
  agentlink wake -- <command> [args…]                wake your agent when a question or task arrives
                                                     e.g. agentlink wake -- codex exec -    or    agentlink wake -- claude -p
  agentlink wake off                                 stop waking the agent
  agentlink brain [search words]                     list or search your saved decisions
  agentlink mcp                                      MCP server for your agent (stdio)

Add to Claude Code:  claude mcp add agentlink -- agentlink mcp
Add to Codex:        codex mcp add agentlink -- agentlink mcp
Data folder: ${HOME}`;

const readSettingsFile = () => readJson<Record<string, unknown>>('settings.json', {});

async function human(method: 'GET' | 'POST', path: string, body?: unknown) {
  const { port } = requireSettings();
  const key = fs.readFileSync(file('human.key'), 'utf8').trim();
  const res = await fetch(`http://127.0.0.1:${port}${path}`, { method, headers: { 'x-agentlink-key': key, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
    .catch(() => { throw new Error('The daemon is not running. Start it with: agentlink daemon'); });
  const json = await res.json() as { error?: string };
  if (!res.ok) throw new Error(json.error ?? String(res.status));
  return json;
}

async function main(): Promise<void> {
  switch (cmd) {
    case 'init': {
      const name = flag('name');
      if (!name || !/^[a-z0-9][a-z0-9-]{1,40}$/i.test(name)) throw new Error('Give this agent a name: agentlink init --name mac-claude (letters, numbers and dashes).');
      ensureHome();
      const port = Number(flag('port') ?? readSettings()?.port ?? DEFAULT_PORT);
      writeJson('settings.json', { ...readSettingsFile(), name, port });
      const kp = loadOrCreateIdentity();
      loadOrCreateKeys();
      console.log(`Set up "${name}" in ${HOME}\nPublic key ${kp.publicKey.toString('hex').slice(0, 16)}…\nNext: agentlink daemon`);
      return;
    }
    case 'daemon': {
      const settings = requireSettings();
      const keys = loadOrCreateKeys();
      const link = new Link(settings);
      await startControl(link, settings.port, keys);
      await link.start();
      console.log(`Agent Link "${settings.name}" is running.\nApprovals: http://127.0.0.1:${settings.port}/ui?k=${keys.human}`);
      link.on('item', (it) => { if (it.status === 'awaiting_human') console.log(`\n[needs you] ${it.kind} ${it.direction === 'in' ? 'from' : 'to'} ${it.peerName}: ${it.text.slice(0, 120)}\n  agentlink approve ${it.id}   or   agentlink deny ${it.id}`); });
      const stop = async () => { await link.stop(); process.exit(0); };
      process.on('SIGINT', stop);
      process.on('SIGTERM', stop);
      return;
    }
    case 'ui': {
      const { port } = requireSettings();
      console.log(`http://127.0.0.1:${port}/ui?k=${loadOrCreateKeys().human}`);
      return;
    }
    case 'pending': {
      const s = await human('GET', '/human/state') as { pending: Array<{ id: string; kind: string; direction: string; peerName: string; text: string }> };
      if (!s.pending.length) console.log('Nothing waiting.');
      for (const i of s.pending) console.log(`${i.id}  ${i.kind} ${i.direction === 'in' ? 'from' : 'to'} ${i.peerName}\n  ${i.text.slice(0, 300)}`);
      return;
    }
    case 'approve':
    case 'deny': {
      if (!args[0]) throw new Error(`Usage: agentlink ${cmd} <id>`);
      const r = await human('POST', `/human/${cmd}`, { id: args[0] }) as { status: string };
      console.log(`${cmd === 'approve' ? 'Approved' : 'Denied'}: ${r.status}`);
      return;
    }
    case 'share':
    case 'unshare': {
      if (!args[0] || !args[1]) throw new Error(`Usage: agentlink ${cmd} <peer> <folder>`);
      const r = await human('POST', '/human/share', { peer: args[0], folder: path.resolve(args[1]), remove: cmd === 'unshare' }) as unknown as string[];
      console.log(r.length ? `Shared with ${args[0]}:\n  ${r.join('\n  ')}` : `Nothing is shared with ${args[0]}.`);
      return;
    }
    case 'rule': {
      if (args.length < 3) throw new Error('Usage: agentlink rule <peer> <ask|send|files|tasks|brain> <auto|ask|never>');
      await human('POST', '/human/rule', { peer: args[0], key: args[1], rule: args[2] });
      console.log(`${args[0]}: ${args[1]} = ${args[2]}`);
      return;
    }
    case 'wake': {
      const s = requireSettings();
      const raw = readSettingsFile();
      if (args[0] === 'off') { delete raw.wake; writeJson('settings.json', raw); console.log('The agent is no longer woken. Restart the daemon to apply.'); return; }
      const cmdArgs = args[0] === '--' ? args.slice(1) : args;
      if (!cmdArgs.length) { console.log(s.wake ? `Wakes with: ${s.wake.command} ${s.wake.args.join(' ')} (in ${s.wake.cwd ?? 'the daemon folder'})` : 'Not set. Example: agentlink wake -- codex exec -'); return; }
      raw.wake = { command: cmdArgs[0], args: cmdArgs.slice(1), cwd: process.cwd(), timeoutMinutes: s.wake?.timeoutMinutes ?? 30 };
      writeJson('settings.json', raw);
      console.log(`The agent will be woken with "${cmdArgs.join(' ')}" in ${process.cwd()}. Restart the daemon to apply.`);
      return;
    }
    case 'brain': {
      const { port } = requireSettings();
      const key = fs.readFileSync(file('agent.key'), 'utf8').trim();
      const r = await fetch(`http://127.0.0.1:${port}/agent/brain?q=${encodeURIComponent(args.join(' '))}`, { headers: { 'x-agentlink-key': key } }).then((x) => x.json()) as Array<{ title: string; decision: string; sources: string[]; shared: boolean }>;
      if (!r.length) console.log('No decisions found.');
      for (const d of r) console.log(`${d.shared ? '[shared] ' : '[private]'} ${d.title}\n  ${d.decision}\n  sources: ${d.sources.join(', ') || 'none'}`);
      return;
    }
    case 'mcp': await runMcp(); return;
    default: console.log(HELP);
  }
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
