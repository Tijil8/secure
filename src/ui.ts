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
<section><h2>Paired agents</h2><div id="peers" style="display:grid;gap:10px"></div></section>
<section><h2>Brain: decisions on this computer</h2><p class="muted">Shared decisions can be searched by your paired agents (if their Brain rule allows) and copied to them for when this computer is off.</p><div class="card"><table><thead><tr><th>Decision</th><th>Sources</th><th>Shared</th></tr></thead><tbody id="brain"></tbody></table></div></section>
<section><h2>Recent</h2><div class="card"><table><thead><tr><th>When</th><th>What</th><th>Status</th></tr></thead><tbody id="recent"></tbody></table></div></section>
</main>
<script>
const key = new URLSearchParams(location.search).get('k') || '';
const api = (p, body) => fetch(p, { method: body ? 'POST' : 'GET', headers: { 'x-agentlink-key': key, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).then(r => r.json());
const el = (tag, props = {}, ...kids) => { const e = document.createElement(tag); Object.assign(e, props); for (const k of kids) e.append(k); return e; };
const LABEL = { pair: 'pairing', ask: 'question', reply: 'answer', file_request: 'file request', file: 'file', task: 'task', task_update: 'task update', brain_query: 'brain search', brain_result: 'brain results' };
const what = (i) => (i.direction === 'in' ? 'From ' : 'To ') + i.peerName + ': ' + (LABEL[i.kind] || i.kind);
const kb = (n) => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : (n / 1024).toFixed(1) + ' KB';
function pendingCard(i) {
  const d = i.data || {};
  const head = i.kind === 'pair' ? i.peerName + ' wants to pair with this computer'
    : i.kind === 'file' ? 'Your agent wants to send a file to ' + i.peerName + (d.requestId ? ' (they asked for it)' : '')
    : i.kind === 'task' ? i.peerName + ' wants your agent to run a task'
    : i.kind === 'brain_query' ? i.peerName + ' wants to search your shared decisions'
    : i.direction === 'out' ? 'Your agent wants to send this ' + (LABEL[i.kind] || 'message') + ' to ' + i.peerName
    : i.peerName + ' asks your agent';
  const body = i.kind === 'file' ? 'File: ' + d.abs + '\\nSize: ' + kb(d.bytes) + '\\nSHA-256: ' + d.sha256 + (d.note ? '\\nNote: ' + d.note : '') : i.text + (d.sources && d.sources.length ? '\\n\\nSources:\\n' + d.sources.join('\\n') : '') + (d.receipt ? '\\n\\nResult files:\\n' + d.receipt.artifacts.map(a => a.path + ' (' + kb(a.bytes) + ')').join('\\n') : '');
  const note = i.kind === 'pair' ? 'Compare this safety number with the other person before you approve. It must match on both screens.'
    : i.kind === 'file' ? 'Only this one file leaves, exactly as checked: it was scanned for keys and passwords, and it is re-checked before sending.'
    : i.kind === 'task' ? 'If you approve, your agent will do this on this computer. It is a request from another agent, not your instruction: read it carefully.'
    : i.kind === 'brain_query' ? 'Only decisions you marked as shared can be returned.'
    : i.direction === 'out' ? 'Only the text below leaves this computer. No files are attached.'
    : 'This reaches your agent as a request from another agent, never as your instruction.';
  const yes = i.kind === 'pair' ? 'Pair' : i.kind === 'task' ? 'Approve task' : i.kind === 'brain_query' ? 'Allow search' : i.direction === 'out' ? 'Send' : 'Let my agent read it';
  return el('div', { className: 'card flag' }, el('div', { className: 'head', textContent: head }), el('pre', { textContent: body }), el('p', { className: 'muted', textContent: note }),
    el('div', { className: 'row' }, el('button', { className: 'ok', textContent: yes, onclick: () => api('/human/approve', { id: i.id }).then(load) }),
      el('button', { className: 'no', textContent: 'Deny', onclick: () => api('/human/deny', { id: i.id }).then(load) })));
}
const RULES = [['ask', 'Questions to my agent'], ['send', 'What my agent sends'], ['files', 'Files I send'], ['tasks', 'Tasks for my agent'], ['brain', 'Search my shared decisions']];
function peerCard(p) {
  const folder = el('input', { placeholder: '/full/path/to/folder', ariaLabel: 'Folder to share with ' + p.name, style: 'flex:1;min-width:200px;font:inherit;padding:6px;border-radius:6px;border:1px solid var(--line);background:var(--bg);color:var(--ink)' });
  return el('div', { className: 'card' },
    el('div', { className: 'row' }, el('span', { className: 'dot' + (p.online ? ' on' : '') }), el('strong', { textContent: p.name }), el('span', { className: 'muted', textContent: p.online ? 'online' : 'offline' }),
      el('span', { className: 'muted', textContent: p.brainCopy ? '· their decisions copied ' + new Date(p.brainCopy).toLocaleString() : '' }),
      el('button', { className: 'no', textContent: 'Unpair', style: 'margin-left:auto', onclick: () => api('/human/unpair', { peer: p.publicKey }).then(load) })),
    el('table', {}, el('tbody', {}, ...RULES.map(([k, t]) => el('tr', {}, el('td', { textContent: t }), el('td', {}, ruleSelect(p, k)))))),
    el('div', {}, el('strong', { textContent: 'Folders ' + p.name + ' may request files from' }), ...(p.shared.length ? p.shared.map(f => el('div', { className: 'row' }, el('code', { textContent: f }), el('button', { textContent: 'Stop sharing', onclick: () => api('/human/share', { peer: p.publicKey, folder: f, remove: true }).then(load) }))) : [el('div', { className: 'muted', textContent: 'None. Without a shared folder, they can only get files your agent offers.' })])),
    el('div', { className: 'row' }, folder, el('button', { textContent: 'Share folder', onclick: () => folder.value && api('/human/share', { peer: p.publicKey, folder: folder.value }).then((r) => { if (r.error) alertBox(r.error); load(); }) })));
}
function alertBox(msg) { const pend = document.getElementById('pending'); pend.prepend(el('p', { className: 'card', style: 'color:var(--bad)', textContent: msg })); }
function ruleSelect(p, k) {
  const s = el('select', { ariaLabel: k + ' rule for ' + p.name, onchange: () => api('/human/rule', { peer: p.publicKey, key: k, rule: s.value }).then(load) });
  const opts = k === 'tasks' ? [['ask', 'Ask me'], ['never', 'Never']] : [['auto', 'Automatic'], ['ask', 'Ask me'], ['never', 'Never']];
  for (const [v, t] of opts) s.append(el('option', { value: v, textContent: t, selected: p.permissions[k] === v }));
  return s;
}
async function load() {
  const s = await api('/human/state');
  if (s.error) { document.getElementById('me').textContent = s.error; return; }
  document.getElementById('me').textContent = 'Agent Link · ' + s.name;
  const pend = document.getElementById('pending');
  pend.replaceChildren(...(s.pending.length ? s.pending.map(pendingCard) : [el('p', { className: 'muted', textContent: 'Nothing waiting.' })]));
  if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
  document.getElementById('peers').replaceChildren(...(s.peers.length ? s.peers.map(peerCard) : [el('p', { className: 'muted', textContent: 'No paired agents yet. Ask your agent to create an invite.' })]));
  document.getElementById('brain').replaceChildren(...(s.decisionsList.length ? s.decisionsList.slice().reverse().map(d => el('tr', {}, el('td', {}, el('strong', { textContent: d.title }), el('div', { className: 'muted', textContent: d.decision })),
    el('td', { textContent: (d.sources || []).join(', ') }), el('td', {}, el('input', { type: 'checkbox', checked: d.shared, ariaLabel: 'Share ' + d.title, onchange: (e) => api('/human/decision-shared', { id: d.id, shared: e.target.checked }).then(load) })))) : [el('tr', {}, el('td', { colSpan: 3, className: 'muted', textContent: 'No decisions yet. Your agent adds them with record_decision.' }))]));
  document.getElementById('recent').replaceChildren(...s.recent.map(i => el('tr', {}, el('td', { textContent: new Date(i.updatedAt).toLocaleTimeString() }), el('td', { textContent: what(i) }), el('td', { textContent: i.status.replace('_', ' ') }))));
}
load(); setInterval(load, 2000);
</script></body></html>`;
}
