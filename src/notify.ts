// Desktop notifications when something waits for the person. They say who and what kind, never the request's text.
import { spawn } from 'node:child_process';

import type { Item } from './store.js';

const WHAT: Partial<Record<Item['kind'], string>> = { pair: 'a pairing', ask: 'a question', task: 'a task', file: 'a file', file_request: 'a file request', reply: 'an answer', task_update: 'a task result', brain_query: 'a decisions search', brain_result: 'decisions' };

const WIN_TOAST = `
[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] > $null
$x = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent([Windows.UI.Notifications.ToastTemplateType]::ToastText02)
$t = $x.GetElementsByTagName('text'); $t.Item(0).InnerText = 'Secure'; $t.Item(1).InnerText = $env:SECURE_NOTE
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe').Show([Windows.UI.Notifications.ToastNotification]::new($x))`;

/** Shows one notification through the OS; the text goes in as an argument or variable, never into a script. */
export function desktopNotify(text: string): void {
  const run = (cmd: string, args: string[], env?: NodeJS.ProcessEnv) => {
    try { spawn(cmd, args, { stdio: 'ignore', windowsHide: true, env: { ...process.env, ...env } }).on('error', () => {}).unref(); } catch { /* no notifier on this system */ }
  };
  if (process.platform === 'darwin') run('osascript', ['-e', 'on run argv', '-e', 'display notification (item 1 of argv) with title "Secure" sound name "Glass"', '-e', 'end run', text]);
  else if (process.platform === 'win32') run('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(WIN_TOAST, 'utf16le').toString('base64')], { SECURE_NOTE: text });
  else run('notify-send', ['Secure', text]);
}

export const clean = (name: string) => name.replace(/[^\w .@-]/g, '').slice(0, 40) || 'a paired computer';

export function describeWaiting(items: Item[], port: number): string {
  const first = items[0];
  const who = [...new Set(items.map((i) => i.kind === 'pair' ? 'a new computer' : clean(i.peerName)))].join(', ');
  const what = items.length === 1 ? WHAT[first.kind] ?? 'a request' : `${items.length} requests`;
  return `${what[0].toUpperCase()}${what.slice(1)} from ${who} ${items.length === 1 ? 'waits' : 'wait'} for your approval. Open http://localhost:${port}/ui`;
}

/** Groups requests that arrive close together into one notification. */
export class Notifier {
  private batch: Item[] = [];
  private timer: NodeJS.Timeout | null = null;
  constructor(private enabled: () => boolean, private groupSeconds: number, private port: number, private stillWaiting: (id: string) => boolean, private send: (text: string) => void = desktopNotify) {}

  add(it: Item): void {
    if (!this.enabled() || this.batch.some((i) => i.id === it.id)) return;
    this.batch.push(it);
    this.timer ??= setTimeout(() => this.flush(), this.groupSeconds * 1000);
    this.timer.unref?.();
  }

  private flush(): void {
    const items = this.batch.filter((i) => this.stillWaiting(i.id));
    this.batch = []; this.timer = null;
    if (items.length) this.send(describeWaiting(items, this.port));
  }
}
