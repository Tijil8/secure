// Finds agent CLIs even when they are not on PATH (e.g. Codex inside the ChatGPT desktop app).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export type AgentName = 'claude' | 'codex';
const isWin = process.platform === 'win32';
const home = os.homedir();

const KNOWN: Record<AgentName, string[]> = isWin
  ? {
      claude: [path.join(home, '.local', 'bin', 'claude.exe'), path.join(process.env.APPDATA ?? '', 'npm', 'claude.cmd')],
      codex: [path.join(process.env.APPDATA ?? '', 'npm', 'codex.cmd'), path.join(home, '.local', 'bin', 'codex.exe')],
    }
  : {
      claude: [path.join(home, '.claude', 'local', 'claude'), path.join(home, '.local', 'bin', 'claude'), '/opt/homebrew/bin/claude', '/usr/local/bin/claude'],
      codex: ['/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex', path.join(home, 'Applications', 'ChatGPT.app', 'Contents', 'Resources', 'codex-cli', 'CodexCLI.app', 'Contents', 'MacOS', 'codex'),
        '/Applications/Codex.app/Contents/Resources/codex', '/opt/homebrew/bin/codex', '/usr/local/bin/codex', path.join(home, '.local', 'bin', 'codex')],
    };

/** Full path of the agent's command, or null if it is not installed. */
export function findAgent(name: AgentName): string | null {
  const r = spawnSync(isWin ? 'where' : 'which', [name], { encoding: 'utf8' });
  const onPath = r.status === 0 ? r.stdout.split(/\r?\n/).map((l) => l.trim()).filter(Boolean) : [];
  const pick = isWin ? onPath.find((p) => /\.(cmd|exe)$/i.test(p)) ?? onPath[0] : onPath[0];
  if (pick) return pick;
  return KNOWN[name].find((p) => { try { return fs.statSync(p).isFile(); } catch { return false; } }) ?? null;
}
