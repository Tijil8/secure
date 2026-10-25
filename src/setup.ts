// One-command setup helpers: connect Secure to the agents installed on this computer, and open the approval page.
import { spawn, spawnSync } from 'node:child_process';

import { findAgent } from './agents.js';

const isWin = process.platform === 'win32';
const quote = (s: string) => (isWin ? `"${s}"` : s);

function run(cmd: string, args: string[]): { ok: boolean; out: string } {
  // On Windows, agent CLIs are .cmd files, which only start through the shell; quote paths for it.
  const r = spawnSync(cmd, isWin ? args.map((a) => (/\s/.test(a) ? quote(a) : a)) : args, { shell: isWin, encoding: 'utf8', timeout: 30_000 });
  return { ok: r.status === 0, out: `${r.stdout ?? ''}${r.stderr ?? ''}`.trim() };
}

/** Adds (or refreshes) the secure MCP server, removing the old "securee" one, in every agent CLI found. Uses this node and this file's full path, so desktop apps without node on PATH work too. */
export function connectAgents(cliPath: string): string[] {
  const server = [process.execPath, cliPath, 'mcp'];
  const report: string[] = [];
  const agents: Array<[string, 'claude' | 'codex', string[], string[]]> = [
    ['Claude Code', 'claude', ['mcp', 'remove', '--scope', 'user', 'secure'], ['mcp', 'add', '--scope', 'user', 'secure', '--', ...server]],
    ['Codex', 'codex', ['mcp', 'remove', 'secure'], ['mcp', 'add', 'secure', '--', ...server]],
  ];
  for (const [name, agent, remove, add] of agents) {
    const cmd = findAgent(agent);
    if (!cmd) continue;
    run(cmd, remove);
    run(cmd, remove.map((x) => x === 'secure' ? 'securee' : x));
    const r = run(cmd, add);
    report.push(r.ok ? `${name}: connected` : `${name}: could not connect (${r.out.split('\n')[0]})`);
  }
  if (!report.length) report.push(`No Claude Code or Codex found. For another agent, add an MCP server: command "${process.execPath}", arguments "${cliPath}" "mcp".`);
  return report;
}

export function openPage(url: string): void {
  const [cmd, args] = isWin ? ['cmd', ['/c', 'start', '""', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  spawn(cmd, args as string[], { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
}
