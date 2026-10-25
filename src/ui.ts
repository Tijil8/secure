// The approval page, served only on 127.0.0.1; everything on it needs the passphrase sign-in, and every change needs a passkey touch.
export function approvalPage(): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Secure</title>
<style>
:root{--bg:#fafafa;--surface:#fff;--sunk:#f4f4f5;--ink:#0a0a0a;--ink2:#3f3f46;--muted:#71717a;--line:#e4e4e7;--line2:#d4d4d8;--inv:#0a0a0a;--inv-ink:#fafafa;--ok:#16a34a;--bad:#dc2626;--bad-soft:#fef2f2;--warn:#b45309;--warn-soft:#fffbeb;--ring:rgba(10,10,10,.08);--shadow:0 1px 2px rgba(0,0,0,.04),0 8px 24px -12px rgba(0,0,0,.08)}
@media (prefers-color-scheme:dark){:root{--bg:#09090b;--surface:#0f0f11;--sunk:#18181b;--ink:#fafafa;--ink2:#d4d4d8;--muted:#a1a1aa;--line:#27272a;--line2:#3f3f46;--inv:#fafafa;--inv-ink:#09090b;--ok:#4ade80;--bad:#f87171;--bad-soft:#1f1315;--warn:#fbbf24;--warn-soft:#1c1708;--ring:rgba(255,255,255,.08);--shadow:none;color-scheme:dark}}
*{box-sizing:border-box} [hidden]{display:none!important}
body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.55 ui-sans-serif,-apple-system,BlinkMacSystemFont,"Segoe UI",Inter,system-ui,sans-serif;-webkit-font-smoothing:antialiased}
body::before{content:"";position:fixed;inset:0;pointer-events:none;background-image:linear-gradient(var(--line) 1px,transparent 1px),linear-gradient(90deg,var(--line) 1px,transparent 1px);background-size:48px 48px;opacity:.35;-webkit-mask-image:radial-gradient(ellipse 80% 50% at 50% 0%,#000 40%,transparent 100%);mask-image:radial-gradient(ellipse 80% 50% at 50% 0%,#000 40%,transparent 100%)}
main{position:relative;max-width:880px;margin:0 auto;padding:0 20px 80px}
h1{font-size:15px;font-weight:600;margin:0;letter-spacing:-.02em} h2{font-size:20px;font-weight:600;letter-spacing:-.03em;margin:0} h3{font-size:14px;font-weight:600;margin:0;letter-spacing:-.01em}
p{margin:0} a{color:var(--ink);text-underline-offset:3px} .muted{color:var(--muted)} .small{font-size:12.5px}
code,.mono{font:12.5px ui-monospace,"SF Mono",Menlo,Consolas,monospace} code{background:var(--sunk);border:1px solid var(--line);padding:1px 6px;border-radius:6px}
.top{position:sticky;top:0;z-index:5;margin:0 -20px;padding:0 20px;background:color-mix(in srgb,var(--bg) 80%,transparent);backdrop-filter:saturate(1.4) blur(12px);-webkit-backdrop-filter:saturate(1.4) blur(12px)}
.bar{display:flex;align-items:center;gap:12px;height:60px}
.beam{position:relative;height:1px;background:var(--line);overflow:hidden}
.beam::after{content:"";position:absolute;top:0;left:-30%;width:30%;height:1px;background:linear-gradient(90deg,transparent,var(--ink),transparent);animation:beam 4.5s ease-in-out infinite}
@keyframes beam{0%{left:-30%}60%,100%{left:100%}}
@media (prefers-reduced-motion:reduce){.beam::after{animation:none;display:none}}
.mark{width:28px;height:28px;border-radius:8px;background:var(--inv);color:var(--inv-ink);display:grid;place-items:center;flex:none}
.pill{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--ink2);border:1px solid var(--line);border-radius:999px;padding:3px 10px;background:var(--surface);white-space:nowrap}
.dot{width:7px;height:7px;border-radius:50%;background:var(--muted);flex:none} .dot.on{background:var(--ok);box-shadow:0 0 0 3px color-mix(in srgb,var(--ok) 20%,transparent)}
.grow{flex:1}
nav.tabs{display:flex;gap:4px;padding:10px 0 0;overflow-x:auto;scrollbar-width:none}
nav.tabs button{border:0;background:none;border-radius:8px 8px 0 0;padding:8px 12px 10px;color:var(--muted);font-weight:500;position:relative;white-space:nowrap}
nav.tabs button[aria-selected=true]{color:var(--ink)} nav.tabs button[aria-selected=true]::after{content:"";position:absolute;left:10px;right:10px;bottom:-1px;height:2px;border-radius:2px;background:var(--ink)}
nav.tabs button:hover{color:var(--ink)}
.count{display:inline-grid;place-items:center;min-width:18px;height:18px;padding:0 5px;margin-left:6px;border-radius:999px;background:var(--inv);color:var(--inv-ink);font-size:11px;font-weight:600} .count:empty{display:none}
.page{padding-top:28px;display:grid;gap:16px}
.head{display:grid;gap:4px;margin-bottom:4px}
.card{background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:18px;display:grid;gap:14px;box-shadow:var(--shadow);transition:border-color .2s}
.card:hover{border-color:var(--line2)}
.card.alert{border-color:color-mix(in srgb,var(--bad) 45%,var(--line))} .card.alert .title{color:var(--bad)}
.card.hold{border-color:color-mix(in srgb,var(--warn) 45%,var(--line))}
.title{font-weight:600}
.warn{color:var(--bad);font-size:13.5px;display:flex;gap:8px} .warn::before{content:"!";display:inline-grid;place-items:center;flex:none;width:18px;height:18px;border-radius:50%;background:var(--bad);color:#fff;font-size:11px;font-weight:700;margin-top:1px}
.info{color:var(--warn);background:var(--warn-soft);border-radius:8px;padding:8px 12px;font-size:13px}
pre{white-space:pre-wrap;word-break:break-word;background:var(--sunk);border:1px solid var(--line);padding:12px 14px;border-radius:10px;margin:0;max-height:300px;overflow:auto;font:12.5px/1.6 ui-monospace,"SF Mono",Menlo,monospace}
.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
button{font:inherit;font-size:13.5px;font-weight:500;border-radius:9px;padding:7px 14px;border:1px solid var(--line);background:var(--surface);color:var(--ink);cursor:pointer;transition:background .15s,border-color .15s,transform .05s}
button:hover{border-color:var(--line2);background:var(--sunk)} button:active{transform:translateY(1px)} button:disabled{opacity:.4;cursor:not-allowed}
button.primary{background:var(--inv);border-color:var(--inv);color:var(--inv-ink)} button.primary:hover{opacity:.88;background:var(--inv)}
button.danger{color:var(--bad)} button.ghost{border-color:transparent;background:none;color:var(--muted)} button.ghost:hover{color:var(--ink);background:var(--sunk)}
button:focus-visible,input:focus-visible,select:focus-visible,summary:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
.field,select{font:inherit;font-size:13.5px;padding:7px 10px;border-radius:9px;border:1px solid var(--line);background:var(--surface);color:var(--ink)} .field{flex:1;min-width:200px}
.seg{display:inline-flex;padding:3px;border-radius:10px;background:var(--sunk);border:1px solid var(--line);gap:2px}
.seg button{border:0;background:none;padding:5px 11px;border-radius:7px;color:var(--muted);font-size:12.5px}
.seg button[aria-pressed=true]{background:var(--surface);color:var(--ink);box-shadow:0 1px 2px rgba(0,0,0,.08),0 0 0 1px var(--line)}
.rules{display:grid;gap:0}
.rule{display:flex;align-items:center;gap:16px;padding:11px 0;border-top:1px solid var(--line)} .rule:first-child{border-top:0}
.rule .what{flex:1;min-width:0} .rule .what .small{display:block}
@media (max-width:620px){.rule{flex-direction:column;align-items:flex-start;gap:8px}}
.sub{font-size:11.5px;font-weight:600;text-transform:uppercase;letter-spacing:.08em;color:var(--muted)}
.folders{display:grid;gap:6px} .page>*,.card>*,.folders>*{min-width:0}
.empty{color:var(--muted);font-size:13.5px;padding:28px;text-align:center;border:1px dashed var(--line2);border-radius:14px;background:var(--surface)}
.hist{display:grid}
.hrow{display:grid;grid-template-columns:72px 18px 1fr auto;gap:10px;align-items:center;padding:10px 4px;border-top:1px solid var(--line);cursor:pointer;border-radius:8px}
.hrow:first-child{border-top:0} .hrow:hover{background:var(--sunk)}
.hrow .t{color:var(--muted);font-size:12.5px;font-variant-numeric:tabular-nums} .hrow .arrow{color:var(--muted)} .hrow .sum{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.status{font-size:11.5px;border:1px solid var(--line);border-radius:999px;padding:2px 8px;color:var(--ink2);white-space:nowrap} .status.denied,.status.failed{color:var(--bad);border-color:color-mix(in srgb,var(--bad) 40%,var(--line))} .status.awaiting_human{color:var(--warn);border-color:color-mix(in srgb,var(--warn) 40%,var(--line))}
.detail{padding:4px 4px 14px 100px;display:grid;gap:10px} @media (max-width:620px){.detail{padding-left:4px}.hrow{grid-template-columns:60px 14px 1fr}.hrow .status{display:none}}
.gate{min-height:100vh;display:grid;place-items:center;position:relative}
.gate .card{max-width:400px;width:100%;padding:32px;gap:16px}
.gate .mark{width:40px;height:40px;border-radius:11px}
.gate input[type=password]{width:100%;font:inherit;padding:10px 12px;border-radius:10px;border:1px solid var(--line);background:var(--sunk);color:var(--ink)}
.gate button.primary{width:100%;padding:10px}
.toasts{position:fixed;right:20px;bottom:20px;z-index:20;display:grid;gap:8px;max-width:min(420px,calc(100vw - 40px))}
.toast{background:var(--inv);color:var(--inv-ink);border-radius:12px;padding:12px 16px;font-size:13.5px;box-shadow:0 12px 32px -8px rgba(0,0,0,.35);animation:rise .2s ease-out} .toast.err{background:var(--bad);color:#fff}
@keyframes rise{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
dialog{border:1px solid var(--line);border-radius:16px;padding:0;max-height:calc(100dvh - 32px);overflow:auto;background:var(--surface);color:var(--ink);width:min(520px,calc(100vw - 32px));box-shadow:0 30px 80px -20px rgba(0,0,0,.45)}
dialog::backdrop{background:rgba(0,0,0,.45);backdrop-filter:blur(3px)}
.dlg{padding:24px;display:grid;gap:16px}
.flow{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;counter-reset:step} .flow>div{border:1px solid var(--line);border-radius:10px;padding:10px;display:grid;gap:4px;align-content:start;position:relative} .flow>div::before{counter-increment:step;content:counter(step);font-size:11px;color:var(--ink2)} .flow b{font-size:13px} .flow span{font-size:12px;color:var(--ink2)}
.opts{display:grid;gap:8px;margin:0;padding:0;list-style:none} .opts li{display:grid;grid-template-columns:150px 1fr;gap:12px;font-size:13px} .opts li b{font-weight:600}
@media (max-width:640px){.flow{grid-template-columns:1fr}.opts li{grid-template-columns:1fr;gap:2px}}
.notes{margin:0;padding-left:18px;display:grid;gap:6px;color:var(--ink2)}
.progress{height:4px;border-radius:4px;background:var(--sunk);overflow:hidden} .progress i{display:block;height:100%;width:35%;background:var(--ink);border-radius:4px;animation:slide 1.2s ease-in-out infinite}
@keyframes slide{0%{transform:translateX(-100%)}100%{transform:translateX(300%)}}
.kbd{font:11px ui-monospace,monospace;border:1px solid var(--line);border-bottom-width:2px;border-radius:5px;padding:0 5px;color:var(--muted)}
</style></head><body><main>
<div class="gate" id="signin-wrap"><form id="signin" class="card" hidden><div class="mark">${lock()}</div><h2>Sign in to Secure</h2><p class="muted">Type your passphrase. Your agent never knows it, so only you can approve.</p>
<input id="pass" type="password" autocomplete="current-password" aria-label="Secure passphrase" placeholder="Passphrase"><button class="primary" type="submit">Sign in</button><p id="signin-err" class="warn" hidden></p></form>
<div id="setup" class="card" hidden><div class="mark">${lock()}</div><h2>Set up your passkey</h2>
<p class="muted">Every approval needs a touch of your passkey: Touch ID on a Mac, Windows Hello on a PC, or your phone. Your agent can't touch it, so it can't approve anything, even if it learns your passphrase.</p>
<button class="primary" id="pk-setup">Set up passkey</button><p id="pk-err" class="warn" hidden></p></div></div>

<div id="app" hidden>
<header class="top"><div class="bar"><div class="mark">${lock()}</div><h1 id="me">Secure</h1><span class="pill" id="online"><span class="dot"></span><span>No computers</span></span><span class="grow"></span>
<button class="ghost" id="update-open" hidden>Update available</button><button class="ghost" id="out">Sign out</button></div>
<nav class="tabs" role="tablist"><button role="tab" data-tab="inbox" aria-selected="true">Inbox<span class="count" id="pending-count"></span></button><button role="tab" data-tab="computers">Computers</button><button role="tab" data-tab="history">History</button><button role="tab" data-tab="brain">Brain</button><button role="tab" data-tab="settings">Settings</button></nav>
<div class="beam"></div></header>

<section class="page" data-page="inbox"><div class="head"><h2>Inbox</h2><p class="muted">Requests that wait for your yes. Nothing reaches your agent, and nothing leaves this computer, until you approve it here.</p></div><div id="pending" class="page" style="padding:0"></div></section>

<section class="page" data-page="computers" hidden><div class="head"><h2>Computers</h2><p class="muted">The computers paired with this one, what they may ask for, and how far your agent may reach for them.</p></div><div id="peers" class="page" style="padding:0"></div></section>

<section class="page" data-page="history" hidden><div class="head"><h2>History</h2><p class="muted">Every request asked of this computer and every answer it gave, newest first. Click a row for the details and your agent's log.</p></div>
<div class="card"><div class="row"><select id="hist-peer" aria-label="Show history for"><option value="">All computers</option></select><span class="grow"></span><button class="ghost" id="hist-refresh">Refresh</button></div><div id="history" class="hist"></div></div></section>

<section class="page" data-page="brain" hidden><div class="head"><h2>Brain</h2><p class="muted">Decisions your agent saved, with why and sources. Shared ones can be searched by paired computers, even while this one is off.</p></div><div id="brain" class="page" style="padding:0"></div></section>

<section class="page" data-page="settings" hidden><div class="head"><h2>Settings</h2><p class="muted">How your agent is started, updates, and your passkeys.</p></div>
<div class="card"><div class="row"><div class="grow"><h3>Wake your agent</h3><p class="muted small">Starts your agent by itself for a question or task you approved, so it answers without you opening it. Questions never change files.</p></div><button class="ghost" id="wake-help">How this works</button></div>
<p id="wake"></p>
<div class="row"><select id="wake-preset" aria-label="Agent to wake"><option value="off">Off: I tell my agent myself</option><option value="claude">Claude Code</option><option value="codex">Codex</option><option value="custom">Other agent (type its command)</option></select>
<input id="wake-cwd" class="field" placeholder="Folder where tasks may make changes, e.g. /Users/me/project" aria-label="Folder where tasks may make changes"></div>
<input id="wake-line" class="field" hidden placeholder="Command that runs your agent once, reading the prompt from stdin, e.g. gemini -p" aria-label="Agent command">
<p id="wake-last" class="small muted" hidden></p>
<div class="row"><label class="row small muted"><input type="checkbox" id="wake-cmds"> Tasks may run commands</label><label class="row small muted"><input type="checkbox" id="wake-net"> Tasks may use the internet</label>
<label class="row small muted" style="flex-wrap:nowrap">Stop a run after <input id="wake-min" class="field" type="number" min="1" max="10080" style="width:90px;flex:none;min-width:0" aria-label="Time limit in minutes"> minutes</label><span class="grow"></span><button class="primary" id="wake-save">Save</button></div></div>
<div class="card"><div><h3>Largest file</h3><p class="muted small">The biggest file this computer sends or accepts. A file moves only up to the smaller limit of the two computers, so the other person may need to raise theirs too: they are told when you raise yours.</p></div>
<div class="row"><input id="fl-mb" class="field" type="number" min="1" style="width:140px;flex:none;min-width:0" aria-label="Largest file in MB"><span class="muted small">MB</span><span class="muted small" id="fl-now"></span><span class="grow"></span><button class="primary" id="fl-save">Save</button></div></div>
<div class="card"><div class="row"><div class="grow"><h3>Updates</h3><p class="muted small" id="version"></p></div><button id="update-check">Check for updates</button></div></div>
<div class="card"><div class="row"><div class="grow"><h3>Passkeys</h3><p class="muted small" id="pk-count"></p></div><button id="pk-add">Add another passkey</button></div></div>
<div class="card"><div class="row"><div class="grow"><h3>Audit log</h3><p class="muted small" id="audit">Every decision and every byte in or out is logged, chained so an edit shows.</p></div><button id="audit-check">Check it</button></div></div>
</section>
</div>
</main>
<div class="toasts" id="toasts" aria-live="polite"></div>
<dialog id="wake-dlg" style="width:min(760px,calc(100vw - 32px))"><div class="dlg"><div class="row"><div class="mark">${lock()}</div><div class="grow"><h3>How waking your agent works</h3><p class="muted small">What happens when another computer asks your agent something.</p></div></div>
<div class="flow"><div><b>Request arrives</b><span>A question or a task from a paired computer.</span></div><div><b>You approve</b><span>With your passkey. Automatic questions skip this unless Secure flags them.</span></div><div><b>Secure starts your agent</b><span>Claude Code or Codex, in the background, inside its sandbox.</span></div><div><b>It does the work</b><span>Questions only read. Tasks change files only inside your folder.</span></div><div><b>Result goes back</b><span>An answer with sources, or a signed task result.</span></div></div>
<p class="sub" style="margin:0">The settings</p>
<ul class="opts"><li><b>Off</b><span>Nothing starts by itself. Approved requests wait until you open your agent and say "check Secure".</span></li>
<li><b>Claude Code / Codex</b><span>Secure starts that agent for you. What it may read is set per computer (Computers, then Reach).</span></li>
<li><b>Folder</b><span>Where tasks may change files, including every folder inside it. Nothing outside it can be changed. Questions never change files.</span></li>
<li><b>Tasks may run commands</b><span>Lets a task run tests, builds and scripts. Off: it can only read and edit files.</span></li>
<li><b>Tasks may use the internet</b><span>Lets a task open web pages and call online services.</span></li>
<li><b>Stop a run after</b><span>The longest one run may take before Secure stops it.</span></li></ul>
<div class="row"><span class="grow"></span><button class="primary" id="wake-dlg-close">Got it</button></div></div></dialog>
<dialog id="update-dlg"><div class="dlg"><div class="row"><div class="mark">${lock()}</div><div class="grow"><h3 id="dlg-title">Update</h3><p class="muted small" id="dlg-sub"></p></div></div>
<div id="dlg-notes-wrap"><p class="sub" style="margin-bottom:8px">What's new</p><ul class="notes" id="dlg-notes"></ul></div>
<p class="small"><a id="dlg-link" target="_blank" rel="noopener">See the exact code changes on npm</a></p>
<div id="dlg-progress" hidden><div class="progress"><i></i></div><p class="muted small" id="dlg-step" style="margin-top:8px"></p></div>
<p class="warn" id="dlg-err" hidden></p>
<div class="row"><span class="grow"></span><button class="ghost" id="dlg-close">Later</button><button class="primary" id="dlg-install">Install with passkey</button></div></div></dialog>
<script>
const NL = String.fromCharCode(10);
const api = (p, body) => fetch(p, { method: body ? 'POST' : 'GET', credentials: 'same-origin', headers: { 'x-secure-human': '1', 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).then(r => r.json());
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = document.createElement(tag); Object.assign(e, props); for (const k of kids) if (k != null) e.append(k); return e; };
const signin = $('signin'), app = $('app');
function toast(msg, err) { const t = el('div', { className: 'toast' + (err ? ' err' : ''), role: err ? 'alert' : 'status', textContent: msg }); $('toasts').append(t); setTimeout(() => t.remove(), err ? 7000 : 4500); }
const showErr = (id, msg) => { const e = $(id); e.textContent = msg || ''; e.hidden = !msg; };
signin.onsubmit = (e) => { e.preventDefault(); const p = $('pass'); api('/human/login', { passphrase: p.value }).then(r => { p.value = ''; showErr('signin-err', r.error); if (!r.error) load(); }); };
$('out').onclick = () => api('/human/logout', {}).then(load);

// Tabs
let tab = 'inbox';
try { tab = localStorage.getItem('secure-tab') || 'inbox'; } catch (e) {}
function show(t) { tab = t; try { localStorage.setItem('secure-tab', t); } catch (e) {}
  if (t === 'settings' && !app.hidden) { let seen = true; try { seen = !!localStorage.getItem('secure-wake-explained'); localStorage.setItem('secure-wake-explained', '1'); } catch (e) {} if (!seen) $('wake-dlg').showModal(); } for (const b of document.querySelectorAll('nav.tabs button')) b.setAttribute('aria-selected', String(b.dataset.tab === t)); for (const s of document.querySelectorAll('[data-page]')) s.hidden = s.dataset.page !== t; if (t === 'history') loadHistory(); }
for (const b of document.querySelectorAll('nav.tabs button')) b.onclick = () => show(b.dataset.tab);
$('wake-help').onclick = () => $('wake-dlg').showModal(); $('wake-dlg-close').onclick = () => $('wake-dlg').close();

// Passkeys: the server fixes exactly what will happen, then your touch confirms it.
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
async function act(action, body, quiet) {
  try {
    const ch = await api('/human/challenge', { action, body });
    if (ch.error) throw new Error(ch.error);
    const r = await api('/human/confirm', { id: ch.id, response: await touch(ch.options) });
    if (r && r.error) throw new Error(r.error);
    return r;
  } catch (e) { const m = e.name === 'NotAllowedError' ? 'Passkey cancelled. Nothing changed.' : (e.message || String(e)); if (!quiet) toast(m, true); return { error: m }; }
}
async function register(start) {
  const o = await start();
  if (o.error) throw new Error(o.error);
  const r = await api('/human/passkey/register', { id: o.id, response: await createPasskey(o.options) });
  if (r.error) throw new Error(r.error);
}
$('pk-setup').onclick = () => register(() => api('/human/passkey/options', {})).then(load, (e) => showErr('pk-err', e.message));
$('pk-add').onclick = () => register(() => act('add-passkey', {})).then(() => { toast('Passkey added.'); load(); }, (e) => toast(e.message, true));
$('audit-check').onclick = () => api('/human/audit').then(r => { $('audit').textContent = r.brokenAt ? 'Line ' + r.brokenAt + ' of ' + r.lines + ' fails the check: ' + r.reason + '.' : 'All ' + r.lines + ' lines check out: nothing was edited or removed.'; });

// Updates: a pop-up with what's new, the code changes, and the install progress.
const dlg = $('update-dlg');
function openUpdate() {
  const u = lastState.update_available; if (!u) return;
  $('dlg-title').textContent = 'Secure ' + u.latest; $('dlg-sub').textContent = 'You have ' + u.current + '. Nothing installs without your passkey.';
  $('dlg-notes').replaceChildren(...(u.notes && u.notes.length ? u.notes : ['See the code changes for details.']).map(n => el('li', { textContent: n })));
  $('dlg-link').href = u.changes; $('dlg-progress').hidden = true; showErr('dlg-err', ''); $('dlg-install').disabled = false; $('dlg-close').textContent = 'Later';
  if (!dlg.open) dlg.showModal();
}
$('update-open').onclick = openUpdate;
$('dlg-close').onclick = () => dlg.close();
let restarting = false;
$('dlg-install').onclick = async () => {
  const v = lastState.update_available.latest;
  $('dlg-install').disabled = true; showErr('dlg-err', ''); $('dlg-progress').hidden = false; $('dlg-step').textContent = 'Waiting for your passkey…';
  const p = act('update', { version: v }, true);
  setTimeout(() => { if (!$('dlg-progress').hidden && !restarting) $('dlg-step').textContent = 'Downloading and installing ' + v + '…'; }, 1500);
  const r = await p;
  if (r.error) { $('dlg-progress').hidden = true; showErr('dlg-err', r.error); $('dlg-install').disabled = false; return; }
  restarting = true; $('dlg-step').textContent = 'Installed. Restarting Secure in this window…'; $('dlg-close').textContent = 'Close';
};
setInterval(() => { if (restarting) api('/human/state').then((s) => { if (s.version && s.version !== lastState.version) { $('dlg-step').textContent = 'Done. Reloading…'; setTimeout(() => location.reload(), 600); } }, () => {}); }, 1500);
$('update-check').onclick = () => { const v = $('version'); v.textContent = 'Checking npm…'; api('/human/check-update', {}).then((r) => { if (r.update_available) { lastState.update_available = r.update_available; v.textContent = 'Secure ' + r.update_available.latest + ' is available.'; openUpdate(); } else v.textContent = 'You have the latest version (' + (lastState.version || '') + ').'; load(); }, () => { v.textContent = 'Could not reach npm. Try again later.'; }); };

// Wake
$('wake-preset').onchange = (e) => { $('wake-line').hidden = e.target.value !== 'custom'; };
$('fl-save').onclick = () => act('file-limit', { mb: Number($('fl-mb').value) }).then(r => { if (!r.error) toast('Saved. Paired computers are told your new limit.'); $('fl-mb').value = ''; load(); });
$('wake-save').onclick = () => { const preset = $('wake-preset').value; act('wake', { preset, cwd: $('wake-cwd').value || '/', line: $('wake-line').value, allowCommands: $('wake-cmds').checked, internet: $('wake-net').checked, timeoutMinutes: $('wake-min').value }).then(r => { if (!r.error) toast(preset === 'off' ? 'Your agent will not be woken.' : 'Saved. Your agent wakes for what you approve.'); load(); }); };

const LABEL = { pair: 'pairing', ask: 'question', reply: 'answer', file_request: 'file request', file: 'file', task: 'task', task_update: 'task result', brain_query: 'brain search', brain_result: 'brain results', task_reply: 'answer to task question', notice: 'notice' };
const kb = (n) => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : (n / 1024).toFixed(1) + ' KB';
function bodyOf(i) {
  const d = i.data || {};
  if (i.kind === 'brain_result') return JSON.stringify(d.results, null, 2);
  if (i.kind === 'file' && i.direction === 'in') return i.text + NL + 'SHA-256: ' + d.sha256;
  if (i.kind === 'file') return 'File: ' + d.abs + NL + 'Size: ' + kb(d.bytes) + NL + 'SHA-256: ' + d.sha256 + (d.note ? NL + 'Note: ' + d.note : '');
  return i.text + (d.sources && d.sources.length ? NL + NL + 'Sources:' + NL + d.sources.join(NL) : '') + (d.receipt ? NL + NL + 'Result files:' + NL + d.receipt.artifacts.map(a => a.path + ' (' + kb(a.bytes) + ')').join(NL) : '');
}
function pendingCard(i) {
  const d = i.data || {};
  const head = i.kind === 'pair' && i.direction === 'out' ? 'Your agent wants to join another computer'
    : i.kind === 'pair' ? i.peerName + ' wants to pair with this computer'
    : i.kind === 'file' && i.direction === 'in' ? i.peerName + ' sent your agent a file'
    : i.kind === 'reply' ? 'An answer from ' + i.peerName + ' was held before your agent reads it'
    : i.kind === 'task_update' ? 'A task result from ' + i.peerName + ' was held before your agent reads it'
    : i.kind === 'brain_result' ? 'Decisions from ' + i.peerName + ' were held before your agent reads them'
    : i.kind === 'file' ? 'Send a file to ' + i.peerName + (d.requestId ? ' (they asked for it)' : '')
    : i.kind === 'task' ? i.peerName + ' wants your agent to do a task'
    : i.kind === 'brain_query' ? i.peerName + ' wants to search your shared decisions'
    : i.direction === 'out' ? 'Your agent wants to send this ' + (LABEL[i.kind] || 'message') + ' to ' + i.peerName
    : i.peerName + ' asks your agent';
  const note = i.kind === 'pair' ? 'Read this safety number to the other person by phone or in person. It must match on both screens.'
    : i.kind === 'file' && i.direction === 'in' ? 'Checked against its checksum. Saved as not executable and marked as downloaded.'
    : i.kind === 'file' ? 'Only this one file leaves, exactly as checked. It is re-checked before sending.'
    : i.kind === 'task' ? 'Tasks can change files, so they always wait for you. If you approve, your agent does this on this computer.'
    : i.kind === 'brain_query' ? 'Only decisions you marked as shared can be returned.'
    : i.direction === 'out' ? 'Only the text below leaves this computer.'
    : 'This reaches your agent as a request from another computer, never as your instruction.';
  const yes = i.kind === 'pair' ? (i.direction === 'out' ? 'Join' : 'Pair') : i.kind === 'file' && i.direction === 'in' ? 'Give it to my agent' : i.direction === 'in' && ['reply', 'task_update', 'brain_result'].includes(i.kind) ? 'Let my agent read it' : i.kind === 'task' ? 'Approve task' : i.kind === 'brain_query' ? 'Allow search' : i.direction === 'out' ? 'Send' : 'Let my agent answer';
  const warnings = d.warnings || [];
  const ok = el('button', { className: 'primary', textContent: yes + ' · passkey', onclick: () => act('approve', { id: i.id }).then((r) => { if (r && !r.error) { toast('Approved.'); if (i.direction === 'in' && (i.kind === 'ask' || i.kind === 'task') && !lastState.wake) toast('Your agent is not woken automatically: tell it "check Secure".'); } load(); }) });
  const checks = [];
  if (i.kind === 'pair') { ok.disabled = true; const c = el('input', { type: 'checkbox', onchange: () => { ok.disabled = !c.checked; } }); checks.push(el('label', { className: 'row small' }, c, 'I compared the safety number with the other person and it matches')); }
  if (warnings.length) { ok.disabled = true; const c = el('input', { type: 'checkbox', onchange: () => { ok.disabled = !c.checked; } }); checks.push(el('label', { className: 'row small' }, c, 'I reviewed it and want to go ahead')); }
  return el('div', { className: 'card ' + (warnings.length ? 'alert' : 'hold') }, el('div', { className: 'title', textContent: head }),
    ...warnings.map(w => el('p', { className: 'warn', textContent: 'This ' + w + '. It needs your review.' })),
    el('pre', { textContent: bodyOf(i) }), el('p', { className: 'muted small', textContent: note }), ...checks,
    el('div', { className: 'row' }, ok, el('button', { className: 'danger', textContent: 'Deny', onclick: () => api('/human/deny', { id: i.id }).then(load) })));
}

const RULES = [
  ['ask', 'Questions to my agent', 'Their questions reach your agent. Requests for changes or secrets always wait for you.'],
  ['send', 'What my agent sends', 'Answers and messages your agent sends them. Anything that looks like a secret waits for you.'],
  ['files', 'Files they may take', 'Files they request from what your agent may read. Secret-looking files wait for you.'],
  ['tasks', 'Tasks for my agent', 'Work that can change files. Always waits for your review.'],
  ['brain', 'Search my shared decisions', 'They search decisions you marked as shared. Uses no AI.'],
];
function seg(options, value, onpick) {
  const s = el('div', { className: 'seg', role: 'group' });
  for (const [v, t] of options) s.append(el('button', { textContent: t, ariaPressed: String(v === value), onclick: () => { if (v !== value) onpick(v); } }));
  return s;
}
function peerCard(p) {
  const folder = el('input', { placeholder: '/full/path/to/folder', ariaLabel: 'Folder to share with ' + p.name, className: 'field' });
  const setRule = (k) => (v) => act('rule', { peer: p.publicKey, key: k, rule: v }).then(r => { if (!r.error) toast('Rule changed.'); load(true); });
  const setAccess = (reach, tools) => act('access', { peer: p.publicKey, reach, tools }).then(r => { if (!r.error) toast('Access changed.'); load(true); });
  return el('div', { className: 'card' },
    el('div', { className: 'row' }, el('span', { className: 'dot' + (p.online ? ' on' : '') }), el('h3', { textContent: p.name }), el('span', { className: 'muted small', textContent: p.online ? 'Online' : 'Offline' }),
      el('span', { className: 'muted small', textContent: p.brainCopy ? '· their decisions copied ' + new Date(p.brainCopy).toLocaleString() : '' }), el('span', { className: 'grow' }),
      el('button', { className: 'ghost danger', textContent: 'Unpair', onclick: () => act('unpair', { peer: p.publicKey }).then(load) })),
    el('p', { className: 'muted small', textContent: 'Files up to ' + Math.round(p.fileLimit.between / 1048576) + ' MB can move between you' + (p.fileLimit.theirs === null ? '.' : ': the smaller of your limit (' + Math.round(p.fileLimit.mine / 1048576) + ' MB) and theirs (' + Math.round(p.fileLimit.theirs / 1048576) + ' MB). Change yours in Settings.') }),
    el('div', {}, el('p', { className: 'sub', textContent: 'Rules' }), el('div', { className: 'rules' }, ...RULES.map(([k, t, help]) => el('div', { className: 'rule' },
      el('div', { className: 'what' }, el('span', { textContent: t }), el('span', { className: 'muted small', textContent: help })),
      seg(k === 'tasks' ? [['ask', 'Ask me'], ['never', 'Never']] : [['auto', 'Automatic'], ['ask', 'Ask me'], ['never', 'Never']], p.permissions[k], setRule(k)))))),
    el('div', {}, el('p', { className: 'sub', textContent: 'Your agent\\'s reach for ' + p.name }), el('div', { className: 'rules' },
      el('div', { className: 'rule' }, el('div', { className: 'what' }, el('span', { textContent: 'What it may read' }), el('span', { className: 'muted small', textContent: p.reach === 'computer' ? 'Any file on this computer, except Secure\\'s own keys.' : 'Only the folders below. Other folders are blocked by the agent\\'s sandbox.' })),
        seg([['folders', 'Shared folders'], ['computer', 'Whole computer']], p.reach, (v) => setAccess(v, p.tools))),
      el('div', { className: 'rule' }, el('div', { className: 'what' }, el('span', { textContent: 'Tools it may use' }), el('span', { className: 'muted small', textContent: p.tools === 'all' ? 'All its tools and connections (logs, databases, trackers) to answer.' : 'File reading only.' })),
        seg([['files', 'Files only'], ['all', 'All its tools']], p.tools, (v) => setAccess(p.reach, v))))),
    el('div', { className: 'folders' }, el('p', { className: 'sub', textContent: 'Shared folders' }),
      ...(p.shared.length ? p.shared.map(f => el('div', { className: 'row', style: 'flex-wrap:nowrap' }, el('code', { textContent: f, title: f, style: 'min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }), el('span', { className: 'grow' }), el('button', { className: 'ghost', textContent: 'Stop sharing', onclick: () => act('share', { peer: p.publicKey, folder: f, remove: true }).then(load) }))) : [el('p', { className: 'muted small', textContent: p.reach === 'computer' ? 'None needed: your agent may read the whole computer for them.' : 'None yet. Share a folder so your agent can answer from it.' })]),
      el('div', { className: 'row' }, folder, el('button', { textContent: 'Share folder', onclick: () => folder.value && act('share', { peer: p.publicKey, folder: folder.value }).then((r) => { if (!r.error) toast('Folder shared.'); load(true); }) }))));
}

function histRow(i) {
  const d = i.data || {};
  const sum = el('span', { className: 'sum' }, el('strong', { textContent: (LABEL[i.kind] || i.kind) + ' ' }), el('span', { className: 'muted', textContent: (i.direction === 'in' ? 'from ' : 'to ') + i.peerName + ' · ' + i.text.split(NL)[0].slice(0, 140) }));
  const row = el('div', { className: 'hrow', tabIndex: 0, role: 'button' }, el('span', { className: 't', textContent: new Date(i.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }), el('span', { className: 'arrow', textContent: i.direction === 'in' ? '↓' : '↑', title: i.direction === 'in' ? 'Received' : 'Sent' }), sum, el('span', { className: 'status ' + (d.remote === 'held' && i.status === 'sent' ? 'awaiting_human' : i.status), textContent: i.status === 'sent' && d.remote ? (d.remote === 'held' ? 'waiting for them' : 'approved by them') : i.status.replace('_', ' ') }));
  const detail = el('div', { className: 'detail', hidden: true });
  const open = () => {
    if (!detail.hidden) { detail.hidden = true; return; }
    const log = el('pre', { hidden: true });
    detail.replaceChildren(el('p', { className: 'muted small', textContent: new Date(i.createdAt).toLocaleString() + (i.note ? ' · ' + i.note : '') + (d.checked ? ' · checked: ' + d.checked : '') }),
      ...(d.warnings || []).map(w => el('p', { className: 'warn', textContent: 'This ' + w + '.' })), el('pre', { textContent: bodyOf(i) }),
      ...(i.hasLog ? [el('div', { className: 'row' }, el('button', { textContent: 'Show what your agent did', onclick: () => api('/human/agent-log?id=' + i.id).then(r => { log.textContent = r.log; log.hidden = false; }) }))] : []), log);
    detail.hidden = false;
  };
  row.onclick = open; row.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } };
  return [row, detail];
}
function loadHistory() {
  api('/human/history?peer=' + encodeURIComponent($('hist-peer').value)).then(list => { if (list.error) return; $('history').replaceChildren(...(list.length ? list.flatMap(histRow) : [el('p', { className: 'empty', textContent: 'Nothing yet. Requests and answers appear here.' })])); });
}
$('hist-peer').onchange = loadHistory; $('hist-refresh').onclick = loadHistory;

function brainCards(list) {
  if (!list.length) return [el('p', { className: 'empty', textContent: 'No decisions yet. Ask your agent to record one, for example: "record a decision: we use Postgres because…"' })];
  return list.slice().reverse().map(d => el('div', { className: 'card' }, el('div', { className: 'row' }, el('h3', { className: 'grow', textContent: d.title }),
    el('label', { className: 'row small muted' }, el('input', { type: 'checkbox', checked: d.shared, ariaLabel: 'Share ' + d.title, onchange: (e) => act('decision-shared', { id: d.id, shared: e.target.checked }).then(load) }), 'Shared')),
    el('p', { textContent: d.decision }), d.why ? el('p', { className: 'muted small', textContent: 'Why: ' + d.why }) : null, (d.sources || []).length ? el('p', { className: 'mono muted', textContent: d.sources.join(' · ') }) : null));
}

let pendingSig = '', peersSig = '', brainSig = '', wakeSig = '', lastState = {}, announced = '';
async function load(force) {
  const s = await api('/human/state');
  signin.hidden = s.error !== 'signin';
  const setup = $('setup');
  setup.hidden = !!s.error || s.passkeys > 0; app.hidden = !!s.error || !s.passkeys;
  $('signin-wrap').hidden = !app.hidden;
  if (s.error) { if (s.error !== 'signin') showErr('signin-err', s.error); return; }
  lastState = s;
  $('pk-count').textContent = s.passkeys + ' passkey(s). Adding another needs a touch of an existing one.';
  const vEl = $('version'); if (!/Checking|available|latest|reach/.test(vEl.textContent)) vEl.textContent = 'This computer runs Secure ' + s.version + '. New versions install only with your passkey.';
  $('update-open').hidden = !s.update_available;
  if (s.update_available && announced !== s.update_available.latest) { announced = s.update_available.latest; $('update-open').textContent = 'Update to ' + announced; }
  const on = s.peers.filter(p => p.online).length;
  $('online').replaceChildren(el('span', { className: 'dot' + (on ? ' on' : '') }), el('span', { textContent: s.peers.length ? on + ' of ' + s.peers.length + ' online' : 'No computers yet' }));
  $('me').textContent = s.name;
  const wl = $('wake-last'); wl.hidden = !s.wakeLast;
  if (s.wakeLast) { wl.textContent = 'Last run ' + new Date(s.wakeLast.at).toLocaleTimeString() + ': ' + s.wakeLast.message; wl.style.color = s.wakeLast.ok ? '' : 'var(--bad)'; }
  $('wake').textContent = s.wake ? 'Wakes ' + s.wake + '.' : 'Off. Approved requests wait until you tell your agent "check Secure".';
  if (document.activeElement !== $('wake-preset') && document.activeElement !== $('wake-cwd') && !$('wake-cwd').value && s.wakePreset) $('wake-preset').value = s.wakePreset;
  // Refill only when the saved values change, so a box you just ticked isn't reset before you save.
  const ws = JSON.stringify([s.wakeMinutes, s.wakeInternet, s.wakeCommands]);
  if (ws !== wakeSig) { wakeSig = ws; $('wake-min').value = s.wakeMinutes; $('wake-net').checked = s.wakeInternet; $('wake-cmds').checked = s.wakeCommands; }
  $('fl-mb').max = s.fileLimitMaxMB; $('fl-now').textContent = 'Now ' + Math.round(s.maxFileBytes / 1048576) + ' MB';
  // Redraw only what changed, so a half-read card or a typed path isn't reset every refresh.
  // Questions your agent is still checking stay out of the Inbox; they show up only if they need you.
  const waiting = s.pending.filter(i => !(i.data || {}).checking), checking = s.pending.length - waiting.length;
  const sig = JSON.stringify([checking, s.notices.map(n => n.id), waiting.map(i => [i.id, i.status, ((i.data || {}).warnings || []).length])]);
  $('pending-count').textContent = waiting.length || '';
  document.title = (waiting.length ? '(' + waiting.length + ') ' : '') + 'Secure';
  const notes = s.notices.map(n => el('div', { className: 'card' }, el('div', { className: 'row' }, el('p', { className: 'grow', textContent: n.text }), el('button', { className: 'ghost', textContent: 'Dismiss', onclick: () => api('/human/dismiss', { id: n.id }).then(() => load()) }))));
  if (sig !== pendingSig) { pendingSig = sig; $('pending').replaceChildren(...notes, ...(checking ? [el('p', { className: 'muted', textContent: 'Your agent is checking ' + (checking === 1 ? '1 question' : checking + ' questions') + ' for change or secret requests…' })] : []), ...(waiting.length ? waiting.map(pendingCard) : [el('p', { className: 'empty', textContent: 'Nothing waiting. New requests appear here.' })])); }
  const busy = document.activeElement && document.activeElement.tagName === 'INPUT' && document.activeElement.value;
  const psig = JSON.stringify(s.peers);
  if ((psig !== peersSig || force) && !busy) { peersSig = psig; $('peers').replaceChildren(...(s.peers.length ? s.peers.map(peerCard) : [el('p', { className: 'empty', textContent: 'No paired computers yet. Ask your agent to "create a Secure invite".' })])); }
  const hp = $('hist-peer'); if (hp.options.length !== s.peers.length + 1) { const v = hp.value; hp.replaceChildren(el('option', { value: '', textContent: 'All computers' }), ...s.peers.map(p => el('option', { value: p.name, textContent: p.name }))); hp.value = v; }
  const bsig = JSON.stringify(s.decisionsList);
  if (bsig !== brainSig) { brainSig = bsig; $('brain').replaceChildren(...brainCards(s.decisionsList)); }
}
show(tab);
load(); setInterval(() => load().catch(() => {}), 2000);
</script></body></html>`;
}

function lock(): string {
  return '<svg width="55%" height="55%" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
}
