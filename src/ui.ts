// The share flag and approval page, served only on 127.0.0.1; everything on it needs the passphrase sign-in.
export function approvalPage(): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Securee approvals</title>
<style>
:root{--bg:#f2f4f6;--card:#fff;--ink:#15202b;--muted:#5b6875;--line:#d6dce2;--accent:#0e6e66;--warn:#a8661a;--warn-soft:#f6ead9;--bad:#a3322b}
@media (prefers-color-scheme:dark){:root{--bg:#11171d;--card:#182129;--ink:#e4eaef;--muted:#98a6b3;--line:#2b3742;--accent:#4fc2b6;--warn:#e0a65a;--warn-soft:#3a2c19;--bad:#ec8a82;color-scheme:dark}}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;padding:24px max(16px,env(safe-area-inset-left))}
main{max-width:860px;margin:0 auto;display:grid;gap:20px}
h1{font-size:1.4rem;margin:0} h2{font-size:1.05rem;margin:0 0 8px}
.muted{color:var(--muted)} code{font:12px ui-monospace,Menlo,monospace}
.card{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:14px;display:grid;gap:8px}
.flag{border:1.5px solid var(--warn)} .flag .head{background:var(--warn-soft);margin:-14px -14px 0;padding:10px 14px;border-radius:7px 7px 0 0;font-weight:700}
pre{white-space:pre-wrap;word-break:break-word;background:var(--bg);padding:10px;border-radius:6px;margin:0;max-height:260px;overflow:auto;font:13px/1.45 ui-monospace,Menlo,monospace}
.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
button,select{font:inherit;border-radius:6px;padding:6px 12px;border:1px solid var(--line);background:var(--bg);color:var(--ink);cursor:pointer}
button.ok{background:var(--accent);border-color:var(--accent);color:var(--card)} button.no{color:var(--bad)}
table{width:100%;border-collapse:collapse;font-size:14px} td,th{text-align:left;padding:6px 8px;border-bottom:1px solid var(--line);vertical-align:top} th{color:var(--muted);font-weight:600}
.danger{border:2px solid var(--bad)} .danger .head{background:var(--bad);color:var(--card)} .warn{color:var(--bad);font-weight:600;margin:0}
input[type=password]{font:inherit;padding:8px;border-radius:6px;border:1px solid var(--line);background:var(--bg);color:var(--ink);min-width:260px}
.dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px;background:var(--muted)} .dot.on{background:var(--accent)}
</style></head><body><main>
<form id="signin" class="card" hidden><h2>Sign in</h2><p class="muted">Type your Securee passphrase. Your agent never knows it, so only you can approve.</p>
<div class="row"><input id="pass" type="password" autocomplete="current-password" aria-label="Securee passphrase"><button class="ok" type="submit">Sign in</button></div><p id="signin-err" class="warn"></p></form>
<div id="setup" class="card flag" hidden><div class="head">Set up your passkey</div>
<p>Every approval needs a touch of your passkey: Touch ID on a Mac, Windows Hello on a PC, or your phone. Your agent can't touch it, so it can't approve anything, even if it learns your passphrase.</p>
<div class="row"><button class="ok" id="pk-setup">Set up passkey</button></div><p id="pk-err" class="warn"></p></div>
<div id="app" hidden style="display:grid;gap:20px">
<header><h1 id="me">Securee</h1><button id="out" style="float:right">Sign out</button><p class="muted">Nothing leaves this computer, and nothing reaches your agent, unless the rules below or you allow it.</p></header>
<div id="update" class="card flag" hidden><div class="head" id="update-head"></div><p>Read <a id="update-link" target="_blank" rel="noopener">exactly what changed in the code</a> before installing. Nothing updates without your passkey.</p><div class="row"><button class="ok" id="update-install">Install update</button></div><p id="update-msg" class="muted"></p></div>
<section><h2>Waiting for you</h2><div id="pending" class="grid" style="display:grid;gap:10px"></div></section>
<section><h2>Paired agents</h2><div id="peers" style="display:grid;gap:10px"></div></section>
<section><h2>Brain: decisions on this computer</h2><p class="muted">Shared decisions can be searched by your paired agents (if their Brain rule allows) and copied to them for when this computer is off.</p><div class="card"><table><thead><tr><th>Decision</th><th>Sources</th><th>Shared</th></tr></thead><tbody id="brain"></tbody></table></div></section>
<section><h2>Recent</h2><div class="card"><table><thead><tr><th>When</th><th>What</th><th>Status</th></tr></thead><tbody id="recent"></tbody></table></div></section>
<section><h2>Wake your agent</h2><div class="card"><p class="muted" id="wake"></p>
<div class="row"><select id="wake-preset" aria-label="Agent to wake"><option value="claude">Claude Code</option><option value="codex">Codex</option><option value="off">Off</option></select>
<input id="wake-cwd" placeholder="/full/path/to/project" aria-label="Project folder" style="flex:1;min-width:200px;font:inherit;padding:6px;border-radius:6px;border:1px solid var(--line);background:var(--bg);color:var(--ink)">
<label class="row"><input type="checkbox" id="wake-cmds"> tasks may run commands</label><button id="wake-save">Save</button></div>
<p class="muted">Only for questions and tasks you approve. Questions run read-only.</p></div></section>
<section><h2>Passkeys</h2><div class="card"><p class="muted" id="pk-count"></p><div class="row"><button id="pk-add">Add another passkey</button></div></div></section>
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
document.getElementById('wake-save').onclick = () => { const preset = document.getElementById('wake-preset').value; act('wake', { preset, cwd: document.getElementById('wake-cwd').value || '/', allowCommands: document.getElementById('wake-cmds').checked }).then(load); };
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
  const ok = el('button', { className: 'ok', textContent: yes, onclick: () => act('approve', { id: i.id }).then(load) });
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
  const folder = el('input', { placeholder: '/full/path/to/folder', ariaLabel: 'Folder to share with ' + p.name, style: 'flex:1;min-width:200px;font:inherit;padding:6px;border-radius:6px;border:1px solid var(--line);background:var(--bg);color:var(--ink)' });
  return el('div', { className: 'card' },
    el('div', { className: 'row' }, el('span', { className: 'dot' + (p.online ? ' on' : '') }), el('strong', { textContent: p.name }), el('span', { className: 'muted', textContent: p.online ? 'online' : 'offline' }),
      el('span', { className: 'muted', textContent: p.brainCopy ? '· their decisions copied ' + new Date(p.brainCopy).toLocaleString() : '' }),
      el('button', { className: 'no', textContent: 'Unpair', style: 'margin-left:auto', onclick: () => act('unpair', { peer: p.publicKey }).then(load) })),
    el('table', {}, el('tbody', {}, ...RULES.map(([k, t]) => el('tr', {}, el('td', { textContent: t }), el('td', {}, ruleSelect(p, k)))))),
    el('div', {}, el('strong', { textContent: 'Folders ' + p.name + ' may request files from' }), ...(p.shared.length ? p.shared.map(f => el('div', { className: 'row' }, el('code', { textContent: f }), el('button', { textContent: 'Stop sharing', onclick: () => act('share', { peer: p.publicKey, folder: f, remove: true }).then(load) }))) : [el('div', { className: 'muted', textContent: 'None. Without a shared folder, they can only get files your agent offers.' })])),
    el('div', { className: 'row' }, folder, el('button', { textContent: 'Share folder', onclick: () => folder.value && act('share', { peer: p.publicKey, folder: folder.value }).then((r) => { if (r.error) alertBox(r.error); load(); }) })));
}
function alertBox(msg) { const pend = document.getElementById('pending'); pendingSig = ''; pend.prepend(el('p', { className: 'card', style: 'color:var(--bad)', textContent: msg })); }
function ruleSelect(p, k) {
  const s = el('select', { ariaLabel: k + ' rule for ' + p.name, onchange: () => act('rule', { peer: p.publicKey, key: k, rule: s.value }).then(load) });
  const opts = k === 'tasks' || k === 'ask' ? [['ask', 'Ask me'], ['never', 'Never']] : [['auto', 'Automatic'], ['ask', 'Ask me'], ['never', 'Never']];
  for (const [v, t] of opts) s.append(el('option', { value: v, textContent: t, selected: p.permissions[k] === v }));
  return s;
}
let pendingSig = '';
async function load() {
  const s = await api('/human/state');
  signin.hidden = s.error !== 'signin';
  const setup = document.getElementById('setup');
  setup.hidden = !!s.error || s.passkeys > 0; app.hidden = !!s.error || !s.passkeys;
  if (!s.error) document.getElementById('pk-count').textContent = s.passkeys + ' passkey(s) set up. Adding another needs a touch of an existing one.';
  if (s.error) { if (s.error !== 'signin') document.getElementById('signin-err').textContent = s.error; return; }
  const up = document.getElementById('update'); up.hidden = !s.update_available;
  if (s.update_available) { document.getElementById('update-head').textContent = 'Securee ' + s.update_available.latest + ' is available (you have ' + s.update_available.current + ')'; document.getElementById('update-link').href = s.update_available.changes; document.getElementById('update-install').dataset.version = s.update_available.latest; }
  document.getElementById('wake').textContent = s.wake ? 'Wakes your agent only for what you approve: ' + s.wake : 'Your agent is not woken automatically.';
  document.getElementById('me').textContent = 'Securee · ' + s.name;
  // Redraw the waiting cards only when they change, so a tick or a half-read card isn't reset every refresh.
  const pend = document.getElementById('pending');
  const sig = JSON.stringify(s.pending.map(i => [i.id, i.status]));
  if (sig !== pendingSig) { pendingSig = sig; pend.replaceChildren(...(s.pending.length ? s.pending.map(pendingCard) : [el('p', { className: 'muted', textContent: 'Nothing waiting.' })])); }
  if (document.activeElement && ['INPUT', 'SELECT'].includes(document.activeElement.tagName)) return;
  document.getElementById('peers').replaceChildren(...(s.peers.length ? s.peers.map(peerCard) : [el('p', { className: 'muted', textContent: 'No paired agents yet. Ask your agent to create an invite.' })]));
  document.getElementById('brain').replaceChildren(...(s.decisionsList.length ? s.decisionsList.slice().reverse().map(d => el('tr', {}, el('td', {}, el('strong', { textContent: d.title }), el('div', { className: 'muted', textContent: d.decision })),
    el('td', { textContent: (d.sources || []).join(', ') }), el('td', {}, el('input', { type: 'checkbox', checked: d.shared, ariaLabel: 'Share ' + d.title, onchange: (e) => act('decision-shared', { id: d.id, shared: e.target.checked }).then(load) })))) : [el('tr', {}, el('td', { colSpan: 3, className: 'muted', textContent: 'No decisions yet. Your agent adds them with record_decision.' }))]));
  document.getElementById('recent').replaceChildren(...s.recent.map(i => el('tr', {}, el('td', { textContent: new Date(i.updatedAt).toLocaleTimeString() }), el('td', { textContent: what(i) }), el('td', { textContent: i.status.replace('_', ' ') }))));
}
load(); setInterval(load, 2000);
</script></body></html>`;
}
