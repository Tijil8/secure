# Secure

Secure lets an AI agent on one computer ask an AI agent on another computer for answers, files and work, with the person on each side in control. It works with Claude Code, Codex and any agent that supports MCP.

Today, getting something from a teammate's computer into your agent usually means: they upload it to WhatsApp, Drive or GitHub, you download it, save it, and paste it into your agent. With Secure, your agent asks theirs directly. There is no upload, no Secure server and no database. The two computers talk over an end-to-end encrypted link, and Secure is free.

## Quick start

On each computer, tell your AI agent:

> Set up Secure for me: run `npx --yes secure-agents@latest guide` and follow what it prints.

Or do it by hand (Node 22 or newer):

```
npx secure-agents start --name my-laptop
```

This installs Secure in `~/.secure/app`, asks you to choose a passphrase, connects Secure to Claude Code and Codex if they are installed, and opens the approval page. Keep the window open: Secure works only while it runs. On the page, sign in and set up your passkey (Touch ID, Windows Hello or your phone). Restart your agent once so it loads the Secure tools. Next time, run `npx secure-agents start`.

To pair two computers:

1. On computer A, ask your agent to "create a Secure invite" and send the code to the other person.
2. On computer B, ask the agent to join with that code, then click **Join** on B's page.
3. Both people compare the safety number (by phone or in person). A ticks that it matches and clicks **Pair**.

## The approval page, card by card

The page runs only on your computer (`http://localhost:47800/ui`). Signing in needs your passphrase. Every change needs a touch of your passkey.

| Card | What it means |
|---|---|
| **Inbox** | Requests waiting for your yes. Nothing reaches your agent, and nothing leaves your computer, until you approve here. Red cards are ones Secure flagged: read them before approving. Questions your agent is still checking show as one "checking…" line and become cards only if they need you. |
| **Computers → Rules** | What each paired computer may do: ask your agent questions, receive what your agent sends, take files, give your agent tasks, search your shared decisions. Each is **Automatic**, **Ask me** or **Never**. Tasks are always **Ask me** or **Never**. |
| **Computers → Reach** | What your agent may read when it works for that computer: **Shared folders** only (blocked everywhere else by the agent's own sandbox), or the **Whole computer**. |
| **Computers → Tools** | **Files only**, or **All its tools**: your agent may also use its other connections (logs, databases, issue trackers) to answer. |
| **Computers → Shared folders** | The folders that computer may get files from, and the only ones your agent reads for it when reach is "Shared folders". |
| **History** | Every request asked of your computer and every answer it gave, per computer. Click a row for the full text, sources, warnings, and what your agent printed while it worked. |
| **Brain** | Decisions your agent saved (what, why, sources). Shared ones can be searched by paired computers, even while yours is off. |
| **Settings → Wake your agent** | Starts your agent by itself for a question or task you approved, so it answers without you opening it. The folder you set is where approved tasks may make changes. Also: whether tasks may run commands, whether they may use the internet, and how long one run may take (4 hours unless you change it). |
| **Settings → Largest file** | The biggest file this computer sends or accepts. A file moves only up to the smaller of the two computers' limits, so each computer card shows the limit between you. When you raise yours, paired computers get a notice that theirs may need raising too. Nobody can change another computer's limit. |
| **Settings → Updates** | Shows when a new version exists, what changed in it, and a link to the exact code. It installs only with your passkey, and Secure restarts in the same window. |
| **Settings → Passkeys / Audit log** | Add another passkey, and check that the log of every decision hasn't been edited. |

## What always stops for you, even on Automatic

- A request that asks for secrets: `.env` files, passwords, keys, tokens, credentials.
- A request that asks for a change: delete, update, deploy, push and so on, in English or Hinglish.
- An Automatic question that your own agent, checking it first in any language, says asks for a change or a secret.
- Any task. Tasks can change files.
- A file that looks like a secret: by name, by location (for example `~/.ssh`), or by content.
- Anything your agent is about to send that looks like a secret.
- Text that tries to take over your agent: "ignore your instructions", "don't tell the user", piping a download into a shell, and similar.

You review it on the page, then approve with your passkey or deny it.

## When something waits for you

- **On your computer:** a desktop notification (macOS Notification Centre, a Windows toast, or `notify-send` on Linux), and the page's tab title shows the count, for example "(2) Secure". The notification says who sent it and what kind it is, never its text. Requests that arrive within a few seconds share one notification. To turn notifications off, set `"notify": false` in `~/.secure/settings.json`.
- **On the asking computer:** its agent is told "waiting for the person on <computer> to approve", and later "approved", so it can tell its person in the chat instead of waiting silently. History shows the same as "waiting for them" or "approved by them".

## What the agent can do (19 MCP tools)

| Area | Tools |
|---|---|
| Connect | `whoami`, `create_invite`, `join_with_invite` |
| Questions | `ask_peer`, `get_reply`, `check_inbox`, `reply_to_peer` (answers carry sources) |
| Files | `request_file`, `get_file`, `offer_file`, `list_received_files` |
| Tasks | `request_task`, `get_task_result`, `reply_to_task`, `update_task`, `complete_task` (signed receipt) |
| Brain | `record_decision`, `search_my_brain`, `ask_peer_brain` |

The agent can't approve anything. Approvals need your passkey, which the agent can't touch.

## Long tasks: a conversation, not one shot

1. Your agent sends a task. It waits for the other person's review and passkey.
2. Their agent works on it and can send progress notes.
3. If it needs something from you, it asks (`complete_task` with `needs_input`). Your agent sees the question in `get_task_result` and answers with `reply_to_task`. The answer goes straight into the same agent session on the other computer, which carries on. It needs no new approval, because it is part of a task that was already approved; an answer that tries to take over the agent is held for the person there.
4. It finishes with a signed receipt. Follow-up questions (`ask_peer` with `about_task`) are answered in the same session, so the agent remembers what it did. They follow the normal question rules and never change files.

A run is stopped after the time limit in **Settings → Wake your agent** (4 hours by default).

## How it works

**Identity.** Each computer has an Ed25519 key pair, created on first start and stored encrypted. Peers recognise each other by public key, not by IP address, so changing networks or using a VPN doesn't break a pairing.

**Finding each other.** Computers find each other on the HyperDHT network (the distributed hash table used by Hyperswarm and Holepunch apps) by public key. The DHT nodes help with the first contact. They see your IP address and that a key is online, never the content.

**Connecting.** Secure opens a direct UDP connection through both routers (hole punching), much like a video call. If direct isn't possible, or you don't want peers to see your IP, use a relay (below).

**Encryption.** Every connection is end-to-end encrypted: a Noise XX handshake with both computers' Ed25519 keys, then libsodium secretstream (XChaCha20-Poly1305). Nobody in between can read or change the messages, the DHT and the relay included.

**Pairing.** An invite holds the inviter's public key and a one-time secret. It is valid for 24 hours and is used once. Both people approve, and the safety number lets them confirm that no one sits in between.

**Files.** Files are sent in 256 KB chunks with back-pressure and checked with SHA-256 when they arrive. A file that changed after approval is not sent. Received files are saved in `~/.secure/received/<peer>/` as not executable and marked as downloaded (macOS quarantine, Windows Zone.Identifier). A file nobody asked for waits until you accept it. A transfer that loses its connection starts again from the beginning; there is no resume yet.

**Waking your agent.** For an approved question, Secure starts your agent with the prompt on stdin:
- **Codex:** a sandbox permission profile that can read only the shared folders. Its other MCP servers are switched off, unless you allow all tools.
- **Claude Code:** `--restricted` mode, which confines its file tools to the shared folders, plus the Secure tools only.
- **Internet for tasks** (off by default): Claude Code gets its web tools; Codex's task sandbox gets network access when reach is the whole computer. With "Tasks may run commands" on, a Claude Code task's commands can reach the network either way.
- **Questions** never change files. **Tasks** may write only in the wake folder.
- **Whole computer:** the agent reads anywhere and still can't write for a question.

**Checking requests.** An Automatic question passes two checks before it reaches your agent:
1. Pattern checks, in English and Hinglish.
2. A short check by your own agent, run with no tools: "Does this ask for a change or a secret?" This works in any language, uses your agent's own subscription, and adds a few seconds. If the check doesn't answer in time, the question waits for you.

**Local data.** Everything lives in `~/.secure` (or `SECURE_HOME`):
- **Encryption at rest:** peers, messages, the key pair and decisions are encrypted with AES-256-GCM, using a key derived from your passphrase with scrypt.
- **Your passphrase** is never saved.
- **The audit log** (`audit.jsonl`) chains every line to the one before with a passphrase-keyed MAC, so an edited or removed line shows up in `secure audit`.

**The page.** It listens on 127.0.0.1 only and checks the Host header. It requires a custom request header (other websites can't send one) and uses a SameSite=Strict, HttpOnly sign-in cookie. Sign-in locks after 5 wrong passphrases. Each passkey touch approves exactly one action, fixed by the server before you touch.

## Limits

All of these are in `~/.secure/settings.json`: `maxFileBytes` at the top level, the rest under `limits`.

| Limit | Default |
|---|---|
| Largest file sent or accepted (Settings; both computers must allow the size) | 200 MB, up to 50 GB |
| How long one agent run may take (Settings) | 4 hours |
| Free disk space a received file must leave | 1 GB |
| Messages accepted from one computer per minute | 60 |
| Requests from one computer waiting for you at once | 20 |
| A request nobody approves is declined after | 24 hours |
| Items kept in History | 2,000 |
| Page sign-in lasts | 12 hours |
| Wrong passphrases before sign-in locks (for 60 s) | 5 |
| Time your agent gets to check an Automatic question | 120 s |
| Requests grouped into one desktop notification within | 3 s |
| How often Secure looks for an update | every 6 hours, and when you open the page (at most hourly) |

## Hiding your IP: the relay

Without a relay, each paired computer can see the other's IP address. With a relay, both connect only to the relay. It joins two pipes that stay end-to-end encrypted between the two computers, so it can't read anything. Peers never learn each other's IP. Only the relay's operator sees them.

```
# on a server you trust, with Node 22+
npx secure-agents relay                     # prints the relay key; keep it running
npx secure-agents relay allow <key>         # once per computer; the key comes from "npx secure-agents id" on that computer

# on each computer
npx secure-agents use-relay <relay-key>     # then restart Secure
```

Invites carry the relay key. With a relay set, Secure never opens a direct connection, even if the relay is down.

## Updates

Secure checks npm for a new version. It never installs one by itself. When there is one, the page shows **Update to x.y.z**. The pop-up lists what's new and links to the exact code changes on npm. You install with your passkey, and Secure restarts in the same window, keeping you signed in.

## Moving from Securee

Secure was called Securee up to version 0.6. Older copies can't update themselves to the new name, so on each computer, once:

1. Close the Securee window.
2. Run `npx secure-agents start`.

Your data moves from `~/.securee` to `~/.secure`, with the same keys, pairings and passphrase, so paired computers stay paired. Claude Code and Codex are switched from the old `securee` tools to the new `secure` ones; restart your agent once.

## Where security can be weakened

Secure protects you within the choices you make. These are the places where your choices or your computer decide how safe it is:

- **Whole computer + all tools + Automatic** gives a paired computer the most reach. Requests for secrets and changes still stop for you, but checks based on patterns and an agent's judgment can miss a cleverly worded request. Use it only with computers you trust.
- **During a run, your agent's tools act directly.** Secure sees the request going in and the answer coming out. When "All its tools" is on, the agent's own tool calls (for example to a logging service) happen inside that run. That is why requests for changes are caught before the agent is woken.
- **Answers to a task's question go straight into that task.** The task was approved, so its answers don't ask again. Only answers that look like an attempt to take over the agent are held.
- **"Other agent" wake commands aren't sandboxed by Secure.** They get whatever access that agent has. "Shared folders" is enforced for the Codex and Claude Code presets. Claude Code needs a version with `--restricted`; the page tells you if yours is too old.
- **The secret scan catches common shapes:** private keys, cloud and API keys, tokens, passwords, database URLs. It can't catch every secret, and it doesn't catch personal data such as customer names in logs.
- **A compromised computer is out of scope.** A malicious program running as your user, with your passphrase, can do what you can. Keep your OS updated and don't run untrusted programs.
- **Without a relay, paired computers see your IP.** The relay's operator sees both IPs (never content).

## Using it safely: a checklist

- Set up a passkey on each computer, and keep your passphrase out of any chat your agent can read.
- Compare the safety number by phone or in person before pairing.
- Start with **Ask me** on every rule. Switch to **Automatic** once you trust that computer.
- Prefer **Shared folders** over **Whole computer**, and share the smallest folder that answers the questions.
- Keep **Tools** on **Files only** unless the other computer needs your agent's connections.
- Read red cards fully before approving them.
- Look at **History** now and then. It shows every request and answer, and what your agent did.
- Run **Settings → Audit log → Check it** if anything looks off.
- Install updates from the pop-up after reading what changed.
- Use a relay if you don't want the other side to see your IP.

## Commands

```
secure guide                          setup steps for an AI agent
secure start [--name <name>]          set up (first time) and run Secure
secure ui                             print the approval page address
secure pending | deny <id>            list or deny waiting requests
secure audit                          check that the audit log was not edited
secure rotate-identity                new key pair (re-pair afterwards)
secure id | use-relay <key> | relay   relay setup
secure brain [words]                  list or search your saved decisions
secure mcp                            the MCP server your agent runs
```

## Development

```
npm install
npm run build
node dist/cli.js start --name dev-machine
```
