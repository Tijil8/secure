// The share flag and approval page, served only on 127.0.0.1; everything on it needs the passphrase sign-in.
export function approvalPage(): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Securee approvals</title>
<style>
:root{--bg:#f6f5f2;--surface:#fff;--sunk:#efede8;--ink:#1c1b19;--muted:#6d6a63;--line:#e4e1da;--accent:#2f5d50;--accent-ink:#fff;--accent-soft:#e3ece8;--warn:#9a5b13;--warn-soft:#f8eedd;--bad:#a8352c;--bad-soft:#f8e4e1;--shadow:0 1px 2px rgba(28,27,25,.05),0 4px 16px rgba(28,27,25,.04)}
@media (prefers-color-scheme:dark){:root{--bg:#121413;--surface:#1a1d1c;--sunk:#151817;--ink:#e8e6e1;--muted:#9a978f;--line:#2a2e2c;--accent:#7cc0a9;--accent-ink:#0f1a16;--accent-soft:#1d2b26;--warn:#e2a95e;--warn-soft:#2b2318;--bad:#ef8f86;--bad-soft:#2e1c1a;--shadow:none;color-scheme:dark}}
*{box-sizing:border-box} [hidden]{display:none!important}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.55 ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased}
main{max-width:760px;margin:0 auto;padding:0 16px 64px}
h1{font-size:15px;font-weight:600;margin:0;letter-spacing:-.01em} h2{font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:.08em;color:var(--muted);margin:0 0 10px;display:flex;align-items:center;gap:8px}
p{margin:0} a{color:var(--accent)} .muted{color:var(--muted)} code{font:12.5px ui-monospace,Menlo,monospace;background:var(--sunk);padding:2px 6px;border-radius:4px}
section{margin-top:36px}
.top{position:sticky;top:0;z-index:2;background:color-mix(in srgb,var(--bg) 88%,transparent);backdrop-filter:blur(8px);display:flex;align-items:center;gap:10px;padding:16px 0;border-bottom:1px solid var(--line)}
.mark{width:26px;height:26px;border-radius:7px;background:var(--accent);color:var(--accent-ink);display:grid;place-items:center;flex:none}
.top .sub{margin-left:auto}
.lede{margin-top:20px;color:var(--muted);font-size:14px}
.card{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:16px;display:grid;gap:12px;box-shadow:var(--shadow)}
.stack{display:grid;gap:12px}
.flag .head{font-weight:600}
.flag{border-left:3px solid var(--warn)} .danger{border-left:3px solid var(--bad);background:linear-gradient(var(--bad-soft),var(--surface) 90px)} .danger .head{color:var(--bad)}
.warn{color:var(--bad);font-weight:500;font-size:14px} .warn:empty{display:none}
pre{white-space:pre-wrap;word-break:break-word;background:var(--sunk);padding:12px;border-radius:8px;margin:0;max-height:260px;overflow:auto;font:13px/1.5 ui-monospace,Menlo,monospace}
.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
button,select{font:inherit;font-size:14px;border-radius:8px;padding:7px 14px;border:1px solid var(--line);background:var(--surface);color:var(--ink);cursor:pointer;transition:background .15s,border-color .15s}
button:hover,select:hover{border-color:var(--muted)} button:disabled{opacity:.45;cursor:not-allowed}
button.ok{background:var(--accent);border-color:var(--accent);color:var(--accent-ink);font-weight:500} button.ok:hover{filter:brightness(1.08)}
button.no{color:var(--bad)} button.ghost{border-color:transparent;background:none;color:var(--muted)} button.ghost:hover{color:var(--ink)}
button:focus-visible,select:focus-visible,input:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.field{flex:1;min-width:200px;font:inherit;font-size:14px;padding:8px 10px;border-radius:8px;border:1px solid var(--line);background:var(--sunk);color:var(--ink)}
table{width:100%;border-collapse:collapse;font-size:14px} td,th{text-align:left;padding:9px 4px;border-bottom:1px solid var(--line);vertical-align:top} tr:last-child td{border-bottom:0} th{color:var(--muted);font-weight:500;font-size:12.5px}
.dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--muted)} .dot.on{background:#3aa676;box-shadow:0 0 0 3px color-mix(in srgb,#3aa676 25%,transparent)}
.badge{background:var(--warn);color:var(--surface);border-radius:999px;font-size:11px;padding:1px 7px;letter-spacing:0} .badge:empty{display:none}
.empty{color:var(--muted);font-size:14px;padding:18px;text-align:center;border:1px dashed var(--line);border-radius:12px}
.gate{min-height:100vh;display:grid;place-items:center}
.gate .card{max-width:420px;width:100%;padding:28px;gap:16px}
.gate .mark{width:40px;height:40px;border-radius:10px}
.gate h2{font-size:18px;text-transform:none;letter-spacing:-.01em;color:var(--ink);margin:0}
.gate input[type=password]{width:100%;font:inherit;padding:10px 12px;border-radius:8px;border:1px solid var(--line);background:var(--sunk);color:var(--ink)}
.gate button.ok{width:100%;padding:10px}
.rules td:last-child{text-align:right}
.note{color:var(--ink);background:var(--accent-soft);border:1px solid var(--line);border-radius:10px;padding:10px 14px;font-size:14px}
.toast{color:var(--bad);background:var(--bad-soft);border:1px solid var(--line);border-radius:10px;padding:10px 14px;font-size:14px}
</style></head><body><main>
<div class="gate" id="signin-wrap"><form id="signin" class="card" hidden><div class="mark"><svg width="55%" height="55%" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg></div><h2>Sign in to Securee</h2><p class="muted">Type your passphrase. Your agent never knows it, so only you can approve.</p>
<input id="pass" type="password" autocomplete="current-password" aria-label="Securee passphrase" placeholder="Passphrase"><button class="ok" type="submit">Sign in</button><p id="signin-err" class="warn"></p></form>
<div id="setup" class="card" hidden><div class="mark"><svg width="55%" height="55%" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg></div><h2>Set up your passkey</h2>
<p class="muted">Every approval needs a touch of your passkey: Touch ID on a Mac, Windows Hello on a PC, or your phone. Your agent can't touch it, so it can't approve anything, even if it learns your passphrase.</p>
<button class="ok" id="pk-setup">Set up passkey</button><p id="pk-err" class="warn"></p></div></div>
<div id="app" hidden>
<header class="top"><div class="mark"><svg width="55%" height="55%" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg></div><h1 id="me">Securee</h1><button id="out" class="ghost sub">Sign out</button></header>
<p class="lede">Nothing leaves this computer, and nothing reaches your agent, unless the rules below or you allow it.</p>
<div id="update" class="card flag" hidden style="margin-top:20px"><div class="head" id="update-head"></div><p>Read <a id="update-link" target="_blank" rel="noopener">exactly what changed in the code</a> before installing. Nothing updates without your passkey.</p><div class="row"><button class="ok" id="update-install">Install update</button></div><p id="update-msg" class="muted"></p></div>
<section><h2>Waiting for you <span class="badge" id="pending-count"></span></h2><div id="pending" class="stack"></div></section>
<section><h2>Paired agents</h2><div id="peers" class="stack"></div></section>
<section><h2>Brain</h2><div class="card"><p class="muted">Decisions on this computer. Shared ones can be searched by your paired agents (if their Brain rule allows) and copied to them for when this computer is off.</p><table><thead><tr><th>Decision</th><th>Sources</th><th>Shared</th></tr></thead><tbody id="brain"></tbody></table></div></section>
<section><h2>Recent</h2><div class="card"><table><thead><tr><th>When</th><th>What</th><th>Status</th></tr></thead><tbody id="recent"></tbody></table></div></section>
<section><h2>Wake your agent</h2><div class="card"><p id="wake"></p>
<div class="row"><select id="wake-preset" aria-label="Agent to wake"><option value="off">Off</option><option value="claude">Claude Code</option><option value="codex">Codex</option><option value="custom">Other agent (type its command)</option></select>
<input id="wake-cwd" class="field" placeholder="/full/path/to/project" aria-label="Project folder"></div>
<input id="wake-line" class="field" hidden placeholder="Command that runs your agent once, reading the prompt from stdin, e.g. gemini -p" aria-label="Agent command">
<p id="wake-last" class="muted" hidden></p>
<div class="row"><label class="row muted"><input type="checkbox" id="wake-cmds"> tasks may run commands</label><button id="wake-save" style="margin-left:auto">Save</button></div>
<p class="muted">Only for questions and tasks you approve. Questions run read-only.</p></div></section>
<section><h2>Updates</h2><div class="card"><div class="row"><p class="muted" id="version" style="flex:1"></p><button id="update-check">Check for updates</button></div></div></section>
<section><h2>Passkeys</h2><div class="card"><div class="row"><p class="muted" id="pk-count" style="flex:1"></p><button id="pk-add">Add another passkey</button></div></div></section>
</div>
</main>
<script>
const api = (p, body) => fetch(p, { method: body ? 'POST' : 'GET', credentials: 'same-origin', headers: { 'x-securee-human': '1', 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).then(r => r.json());
const signin = document.getElementById('signin'), app = document.getElementById('app');
signin.onsubmit = (e) => { e.preventDefault(); const p = document.getElementById('pass'); api('/human/login', { passphrase: p.value }).then(r => { p.value = ''; document.getElementById('signin-err').textContent = r.error || ''; if (!r.error) load(); }); };
document.getElementById('out').onclick = () => api('/human/logout', {}).then(load);
const b64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
const u64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).split('+').join('-').split('/').join('_').replace(/=+$/, '');
async function createPasskey(o) {
  const c = await navigator.credentials.create({ publicKey: { ...o, challenge: b64(o.challenge), user: { ...o.user, id: b64(o.user.id) }, excludeCredentials: (o.excludeCredentials || []).map(x => ({ ...x, id: b64(x.id) })) } });
  return { id: c.id, rawId: u64(c.rawId), type: c.type, clientExtensionResults: c.getClientExtensionResults(), authenticatorAttachment: c.authenticatorAttachment || undefined,
    response: { clientDataJSON: u64(c.response.clientDataJSON), attestationObject: u64(c.response.attestationObject), transports: c.response.getTransports ? c.response.getTransports() : [] } };
}
async function touch(o) {
  const c = await navigator.credentials.get({ publicKey: { ...o, challenge: b64(o.challenge), allowCredentials: (o.allowCredentials || []).map(x => ({ ...x, id: b64(x.id) })) } });
  return { id: c.id, rawId: u64(c.rawId), type: c.type, clientExtensionResults: c.getClientExtensionResults(), authenticatorAttachment: c.authenticatorAttachment || undefined,
    response: { clientDataJSON: u64(c.response.clientDataJSON), authenticatorData: u64(c.response.authenticatorData), signature: u64(c.response.signature), userHandle: c.response.userHandle ? u64(c.response.userHandle) : undefined } };
}
// Each protected action: the server fixes exactly what will happen, then your touch confirms it.
async function act(action, body) {
  try {
    const ch = await api('/human/challenge', { action, body });
    if (ch.error) throw new Error(ch.error);
    const r = await api('/human/confirm', { id: ch.id, response: await touch(ch.options) });
    if (r && r.error) throw new Error(r.error);
    return r;
  } catch (e) { alertBox(e.message || String(e)); return { error: String(e) }; }
}
async function register(start) {
  const o = await start();
  if (o.error) throw new Error(o.error);
  const r = await api('/human/passkey/register', { id: o.id, response: await createPasskey(o.options) });
  if (r.error) throw new Error(r.error);
}
document.getElementById('pk-setup').onclick = () => register(() => api('/human/passkey/options', {})).then(load, (e) => { document.getElementById('pk-err').textContent = e.message; });
document.getElementById('pk-add').onclick = () => register(() => act('add-passkey', {})).then(load, (e) => alertBox(e.message));
document.getElementById('update-install').onclick = () => { const v = document.getElementById('update-install').dataset.version; document.getElementById('update-msg').textContent = 'Installing…'; act('update', { version: v }).then(r => { document.getElementById('update-msg').textContent = r && !r.error ? 'Installed ' + r.installed + '. ' + r.next : ''; }); };
setInterval(() => { if (/restarting/.test(document.getElementById('update-msg').textContent) && lastState.version) api('/human/state').then((s) => { if (s.version && s.version !== lastState.version) location.reload(); }, () => {}); }, 1500);
document.getElementById('update-check').onclick = () => { const v = document.getElementById('version'); v.textContent = 'Checking npm…'; api('/human/check-update', {}).then((r) => { v.textContent = r.update_available ? 'Securee ' + r.update_available.latest + ' is available: see the banner at the top.' : 'You have the latest version (' + (lastState.version || '') + ').'; load(); }, () => { v.textContent = 'Could not reach npm. Try again later.'; }); };
document.getElementById('wake-preset').onchange = (e) => { document.getElementById('wake-line').hidden = e.target.value !== 'custom'; };
document.getElementById('wake-save').onclick = () => { const preset = document.getElementById('wake-preset').value; act('wake', { preset, cwd: document.getElementById('wake-cwd').value || '/', line: document.getElementById('wake-line').value, allowCommands: document.getElementById('wake-cmds').checked }).then(load); };
const el = (tag, props = {}, ...kids) => { const e = document.createElement(tag); Object.assign(e, props); for (const k of kids) e.append(k); return e; };
const LABEL = { pair: 'pairing', ask: 'question', reply: 'answer', file_request: 'file request', file: 'file', task: 'task', task_update: 'task update', brain_query: 'brain search', brain_result: 'brain results' };
const what = (i) => (i.direction === 'in' ? 'From ' : 'To ') + i.peerName + ': ' + (LABEL[i.kind] || i.kind);
const kb = (n) => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : (n / 1024).toFixed(1) + ' KB';
function pendingCard(i) {
  const d = i.data || {};
  const head = i.kind === 'pair' && i.direction === 'out' ? 'Your agent wants to join another computer with an invite code'
    : i.kind === 'pair' ? i.peerName + ' wants to pair with this computer'
    : i.kind === 'file' && i.direction === 'in' ? i.peerName + ' sent your agent a file'
    : i.kind === 'reply' ? 'An answer from ' + i.peerName + ' was held before your agent reads it'
    : i.kind === 'task_update' ? 'A task result from ' + i.peerName + ' was held before your agent reads it'
    : i.kind === 'brain_result' ? 'Decisions from ' + i.peerName + ' were held before your agent reads them'
    : i.kind === 'file' ? 'Your agent wants to send a file to ' + i.peerName + (d.requestId ? ' (they asked for it)' : '')
    : i.kind === 'task' ? i.peerName + ' wants your agent to run a task'
    : i.kind === 'brain_query' ? i.peerName + ' wants to search your shared decisions'
    : i.direction === 'out' ? 'Your agent wants to send this ' + (LABEL[i.kind] || 'message') + ' to ' + i.peerName
    : i.peerName + ' asks your agent';
  const body = i.kind === 'brain_result' ? JSON.stringify(d.results, null, 2) : i.kind === 'file' && i.direction === 'in' ? i.text + '\\nSHA-256: ' + d.sha256 : i.kind === 'file' ? 'File: ' + d.abs + '\\nSize: ' + kb(d.bytes) + '\\nSHA-256: ' + d.sha256 + (d.note ? '\\nNote: ' + d.note : '') : i.text + (d.sources && d.sources.length ? '\\n\\nSources:\\n' + d.sources.join('\\n') : '') + (d.receipt ? '\\n\\nResult files:\\n' + d.receipt.artifacts.map(a => a.path + ' (' + kb(a.bytes) + ')').join('\\n') : '');
  const note = i.kind === 'pair' ? 'Read this safety number to the other person by phone or in person (not in a chat your agent can see). It must match on both screens.'
    : i.kind === 'file' && i.direction === 'in' ? 'It was checked against its checksum. If you accept it, your agent can see it. It is saved as not executable and marked as downloaded.'
    : i.kind === 'file' ? 'Only this one file leaves, exactly as checked: it was scanned for keys and passwords, and it is re-checked before sending.'
    : i.kind === 'task' ? 'If you approve, your agent will do this on this computer. It is a request from another agent, not your instruction: read it carefully.'
    : i.kind === 'brain_query' ? 'Only decisions you marked as shared can be returned.'
    : i.direction === 'out' ? 'Only the text below leaves this computer. No files are attached.'
    : 'This reaches your agent as a request from another agent, never as your instruction.';
  const yes = i.kind === 'pair' ? (i.direction === 'out' ? 'Join' : 'Pair') : i.kind === 'file' && i.direction === 'in' ? 'Give it to my agent' : i.direction === 'in' && ['reply', 'task_update', 'brain_result'].includes(i.kind) ? 'Let my agent read it' : i.kind === 'task' ? 'Approve task' : i.kind === 'brain_query' ? 'Allow search' : i.direction === 'out' ? 'Send' : 'Let my agent read it';
  const warnings = d.warnings || [];
  const ok = el('button', { className: 'ok', textContent: yes, onclick: () => act('approve', { id: i.id }).then((r) => { if (r && !r.error && i.direction === 'in' && (i.kind === 'ask' || i.kind === 'task') && !lastState.wake) notice('Approved. Your agent is not woken automatically: tell it "check Securee" so it ' + (i.kind === 'task' ? 'does the task.' : 'answers.')); load(); }) });
  const checks = [];
  if (i.kind === 'pair') { ok.disabled = true; const c = el('input', { type: 'checkbox', onchange: () => { ok.disabled = !c.checked; } }); checks.push(el('label', { className: 'row' }, c, 'I compared the safety number with the other person and it matches')); }
  if (warnings.length) { ok.disabled = true; const c = el('input', { type: 'checkbox', onchange: () => { ok.disabled = !c.checked; } }); checks.push(el('label', { className: 'row' }, c, 'I read it and still want my agent to get it')); }
  return el('div', { className: 'card flag' + (warnings.length ? ' danger' : '') }, el('div', { className: 'head', textContent: head }),
    ...warnings.map(w => el('p', { className: 'warn', textContent: 'Warning: this ' + w + '. It may be trying to take over your agent.' })),
    el('pre', { textContent: body }), el('p', { className: 'muted', textContent: note }), ...checks,
    el('div', { className: 'row' }, ok,
      el('button', { className: 'no', textContent: 'Deny', onclick: () => api('/human/deny', { id: i.id }).then(load) })));
}
const RULES = [['ask', 'Questions to my agent'], ['send', 'What my agent sends'], ['files', 'Files I send'], ['tasks', 'Tasks for my agent'], ['brain', 'Search my shared decisions']];
function peerCard(p) {
  const folder = el('input', { placeholder: '/full/path/to/folder', ariaLabel: 'Folder to share with ' + p.name, className: 'field' });
  return el('div', { className: 'card' },
    el('div', { className: 'row' }, el('span', { className: 'dot' + (p.online ? ' on' : '') }), el('strong', { textContent: p.name }), el('span', { className: 'muted', textContent: p.online ? 'Online' : 'Offline' }),
      el('span', { className: 'muted', textContent: p.brainCopy ? '· their decisions copied ' + new Date(p.brainCopy).toLocaleString() : '' }),
      el('button', { className: 'no', textContent: 'Unpair', style: 'margin-left:auto', onclick: () => act('unpair', { peer: p.publicKey }).then(load) })),
    el('table', { className: 'rules' }, el('tbody', {}, ...RULES.map(([k, t]) => el('tr', {}, el('td', { textContent: t }), el('td', {}, ruleSelect(p, k)))))),
    el('p', { className: 'muted', textContent: 'Automatic still stops for you when a message looks like it is trying to take over your agent or contains a secret.' }),
    el('div', {}, el('strong', { textContent: 'Folders ' + p.name + ' may request files from' }), ...(p.shared.length ? p.shared.map(f => el('div', { className: 'row' }, el('code', { textContent: f }), el('button', { textContent: 'Stop sharing', onclick: () => act('share', { peer: p.publicKey, folder: f, remove: true }).then(load) }))) : [el('p', { className: 'muted', textContent: 'None. Without a shared folder, they can only get files your agent offers.' })])),
    el('div', { className: 'row' }, folder, el('button', { textContent: 'Share folder', onclick: () => folder.value && act('share', { peer: p.publicKey, folder: folder.value }).then((r) => { if (r.error) alertBox(r.error); load(); }) })));
}
function notice(msg) { const pend = document.getElementById('pending'); pendingSig = ''; pend.prepend(el('p', { className: 'note', role: 'status', textContent: msg })); }
function alertBox(msg) { const pend = document.getElementById('pending'); pendingSig = ''; pend.prepend(el('p', { className: 'toast', role: 'alert', textContent: msg })); }
function ruleSelect(p, k) {
  const s = el('select', { ariaLabel: k + ' rule for ' + p.name, onchange: () => act('rule', { peer: p.publicKey, key: k, rule: s.value }).then((r) => { if (r && r.error) s.value = p.permissions[k]; s.blur(); load(); }) });
  for (const [v, t] of [['auto', 'Automatic'], ['ask', 'Ask me'], ['never', 'Never']]) s.append(el('option', { value: v, textContent: t, selected: p.permissions[k] === v }));
  return s;
}
let pendingSig = '', lastState = {};
async function load() {
  const s = await api('/human/state');
  signin.hidden = s.error !== 'signin';
  const setup = document.getElementById('setup');
  setup.hidden = !!s.error || s.passkeys > 0; app.hidden = !!s.error || !s.passkeys;
  document.getElementById('signin-wrap').hidden = !app.hidden;
  if (!s.error) document.getElementById('pk-count').textContent = s.passkeys + ' passkey(s) set up. Adding another needs a touch of an existing one.';
  if (s.error) { if (s.error !== 'signin') document.getElementById('signin-err').textContent = s.error; return; }
  lastState = s;
  const vEl = document.getElementById('version'); if (!/Checking|available|latest|reach/.test(vEl.textContent)) vEl.textContent = 'This computer runs Securee ' + s.version + '.';
  const wl = document.getElementById('wake-last'); wl.hidden = !s.wakeLast;
  if (s.wakeLast) { wl.textContent = new Date(s.wakeLast.at).toLocaleTimeString() + ' · ' + s.wakeLast.message; wl.style.color = s.wakeLast.ok ? '' : 'var(--bad)'; }
  const up = document.getElementById('update'); up.hidden = !s.update_available;
  if (s.update_available) { document.getElementById('update-head').textContent = 'Securee ' + s.update_available.latest + ' is available (you have ' + s.update_available.current + ')'; document.getElementById('update-link').href = s.update_available.changes; document.getElementById('update-install').dataset.version = s.update_available.latest; }
  document.getElementById('wake').textContent = s.wake ? 'Wakes your agent only for what you approve: ' + s.wake : 'Your agent is not woken automatically.';
  document.getElementById('me').textContent = 'Securee · ' + s.name;
  // Redraw the waiting cards only when they change, so a tick or a half-read card isn't reset every refresh.
  const pend = document.getElementById('pending');
  const sig = JSON.stringify(s.pending.map(i => [i.id, i.status]));
  document.getElementById('pending-count').textContent = s.pending.length || '';
  if (sig !== pendingSig) { pendingSig = sig; pend.replaceChildren(...(s.pending.length ? s.pending.map(pendingCard) : [el('p', { className: 'empty', textContent: 'Nothing waiting. New requests appear here.' })])); }
  if (document.activeElement && ['INPUT', 'SELECT'].includes(document.activeElement.tagName)) return;
  document.getElementById('peers').replaceChildren(...(s.peers.length ? s.peers.map(peerCard) : [el('p', { className: 'empty', textContent: 'No paired agents yet. Ask your agent to create an invite.' })]));
  document.getElementById('brain').replaceChildren(...(s.decisionsList.length ? s.decisionsList.slice().reverse().map(d => el('tr', {}, el('td', {}, el('strong', { textContent: d.title }), el('div', { className: 'muted', textContent: d.decision })),
    el('td', { textContent: (d.sources || []).join(', ') }), el('td', {}, el('input', { type: 'checkbox', checked: d.shared, ariaLabel: 'Share ' + d.title, onchange: (e) => act('decision-shared', { id: d.id, shared: e.target.checked }).then(load) })))) : [el('tr', {}, el('td', { colSpan: 3, className: 'muted', textContent: 'No decisions yet. Your agent adds them with record_decision.' }))]));
  document.getElementById('recent').replaceChildren(...s.recent.map(i => el('tr', {}, el('td', { textContent: new Date(i.updatedAt).toLocaleTimeString() }), el('td', { textContent: what(i) }), el('td', { textContent: i.status.replace('_', ' ') }))));
}
load(); setInterval(() => load().catch(() => {}), 2000);
</script></body></html>`;
}
