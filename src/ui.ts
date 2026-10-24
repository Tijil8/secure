// The share flag and approval page, served only on 127.0.0.1 to whoever holds the human key.
export function approvalPage(): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Agent Link approvals</title>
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
.dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px;background:var(--muted)} .dot.on{background:var(--accent)}
</style></head><body><main>
<header><h1 id="me">Agent Link</h1><p class="muted">Nothing leaves this computer, and nothing reaches your agent, unless the rules below or you allow it.</p></header>
<section><h2>Waiting for you</h2><div id="pending" class="grid" style="display:grid;gap:10px"></div></section>
<section><h2>Paired agents</h2><div class="card"><table><thead><tr><th>Agent</th><th>Questions to my agent</th><th>What my agent sends</th><th></th></tr></thead><tbody id="peers"></tbody></table></div></section>
<section><h2>Recent</h2><div class="card"><table><thead><tr><th>When</th><th>What</th><th>Status</th></tr></thead><tbody id="recent"></tbody></table></div></section>
</main>
<script>
const key = new URLSearchParams(location.search).get('k') || '';
const api = (p, body) => fetch(p, { method: body ? 'POST' : 'GET', headers: { 'x-agentlink-key': key, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).then(r => r.json());
const el = (tag, props = {}, ...kids) => { const e = document.createElement(tag); Object.assign(e, props); for (const k of kids) e.append(k); return e; };
const what = (i) => i.kind === 'pair' ? (i.direction === 'in' ? i.peerName + ' wants to pair' : 'Pairing') : (i.direction === 'in' ? 'From ' : 'To ') + i.peerName + (i.kind === 'ask' ? ': question' : ': answer');
function pendingCard(i) {
  const head = i.kind === 'pair' ? i.peerName + ' wants to pair with this computer'
    : i.direction === 'out' ? 'Your agent wants to send this to ' + i.peerName
    : i.peerName + ' asks your agent';
  const note = i.kind === 'pair' ? 'Compare this safety number with the other person before you approve. It must match on both screens.'
    : i.direction === 'out' ? 'Only the text below leaves this computer. No files are attached.'
    : 'This reaches your agent as a request from another agent, never as your instruction.';
  return el('div', { className: 'card flag' }, el('div', { className: 'head', textContent: head }), el('pre', { textContent: i.text }), el('p', { className: 'muted', textContent: note }),
    el('div', { className: 'row' }, el('button', { className: 'ok', textContent: i.kind === 'pair' ? 'Pair' : i.direction === 'out' ? 'Send' : 'Let my agent read it', onclick: () => api('/human/approve', { id: i.id }).then(load) }),
      el('button', { className: 'no', textContent: 'Deny', onclick: () => api('/human/deny', { id: i.id }).then(load) })));
}
function ruleSelect(p, k) {
  const s = el('select', { ariaLabel: k + ' rule for ' + p.name, onchange: () => api('/human/rule', { peer: p.publicKey, key: k, rule: s.value }).then(load) });
  for (const [v, t] of [['auto', 'Automatic'], ['ask', 'Ask me'], ['never', 'Never']]) s.append(el('option', { value: v, textContent: t, selected: p.permissions[k] === v }));
  return s;
}
async function load() {
  const s = await api('/human/state');
  if (s.error) { document.getElementById('me').textContent = s.error; return; }
  document.getElementById('me').textContent = 'Agent Link · ' + s.name;
  const pend = document.getElementById('pending');
  pend.replaceChildren(...(s.pending.length ? s.pending.map(pendingCard) : [el('p', { className: 'muted', textContent: 'Nothing waiting.' })]));
  document.getElementById('peers').replaceChildren(...s.peers.map(p => el('tr', {}, el('td', {}, el('span', { className: 'dot' + (p.online ? ' on' : '') }), p.name), el('td', {}, ruleSelect(p, 'ask')), el('td', {}, ruleSelect(p, 'send')),
    el('td', {}, el('button', { className: 'no', textContent: 'Unpair', onclick: () => api('/human/unpair', { peer: p.publicKey }).then(load) })))));
  document.getElementById('recent').replaceChildren(...s.recent.map(i => el('tr', {}, el('td', { textContent: new Date(i.updatedAt).toLocaleTimeString() }), el('td', { textContent: what(i) }), el('td', { textContent: i.status.replace('_', ' ') }))));
}
load(); setInterval(load, 2000);
</script></body></html>`;
}
