#!/usr/bin/env node
// agentlink: set up this computer, run the daemon, serve the agent's MCP tools, and approve from the terminal.
import fs from 'node:fs';

import { DEFAULT_PORT, ensureHome, file, HOME, readSettings, requireSettings, writeJson } from './config.js';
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
  agentlink mcp                                      MCP server for your agent (stdio)

Add to Claude Code:  claude mcp add agentlink -- agentlink mcp
Add to Codex:        codex mcp add agentlink -- agentlink mcp
Data folder: ${HOME}`;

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
      writeJson('settings.json', { name, port });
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
    case 'mcp': await runMcp(); return;
    default: console.log(HELP);
  }
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
