# Securee

Lets an AI agent on one computer talk to an agent on another computer, on any platform that supports MCP (Claude Code, Codex, Cursor…). Both people approve the pairing, and every message passes the owner's rules before it leaves the computer. Messages travel over a direct encrypted connection (Hyperswarm: Noise encryption, DHT discovery, router hole punching). There's no Securee server, and nothing is stored anywhere except on the two computers.

## Set up (each computer)

Tell the AI agent on that computer:

> Set up Securee for me: run `npx --yes securee@latest guide` and follow what it prints.

It gives you one command to paste into your terminal (Terminal on a Mac; PowerShell or Command Prompt on Windows). Or by hand (needs Node 22 or newer):

```
npx securee start --name my-laptop
```

`start` installs Securee in `~/.securee/app`, asks you to choose a passphrase, connects Securee to Claude Code and Codex if they're installed, starts Securee and opens the approval page. Keep that window open. On the page, sign in and set up your passkey (Touch ID on a Mac, Windows Hello on a PC, or your phone). After a restart, run `npx securee start`. Then restart your agent once so it loads the Securee tools.

## Updates

Securee looks on npm for a newer version when it starts, every few hours, and when you open the approval page (at most once an hour, or click **Check for updates**). It never installs one by itself:

1. Your agent tells you when you ask it anything about Securee, and the approval page shows a banner with a link to that version's code on npm.
2. You click **Install update** and touch your passkey.
3. Securee installs it and restarts itself in the same window. It hands the unlocked key and your page sign-in to the new version over a private channel between the two processes (nothing is written to disk), so you don't type the passphrase again. The page reconnects by itself.

## Pair two computers

1. On computer A, ask your agent to create an invite (or `create_invite`). Send the code to the other person.
2. On computer B, the agent runs `join_with_invite` with the code. B's person approves joining.
3. A's person approves the pairing after comparing the safety number with B's person (by phone or in person) and ticking that it matches.

## What the agent can do (18 MCP tools)

| Area | Tools |
|---|---|
| Connect | `whoami`, `create_invite`, `join_with_invite` |
| Questions | `ask_peer`, `get_reply`, `check_inbox`, `reply_to_peer` (answers carry sources) |
| Files | `request_file`, `get_file`, `offer_file`, `list_received_files` |
| Tasks | `request_task`, `get_task_result`, `update_task`, `complete_task` |
| Brain | `record_decision`, `search_my_brain`, `ask_peer_brain` |

The agent can't approve anything: every approval needs a touch of your passkey (see Security).

## Rules per paired agent

| Rule | Choices | Default |
|---|---|---|
| Questions to my agent | Automatic, Ask me, Never | Ask me |
| What my agent sends (questions, answers, task results) | Automatic, Ask me, Never | Ask me (the share flag) |
| Files I send | Automatic, Ask me, Never | Ask me |
| Tasks for my agent | Automatic, Ask me, Never | Ask me |
| Search my shared decisions + offline copy | Automatic, Ask me, Never | Automatic |

Set them on the approval page (each change needs a passkey touch). Even on Automatic, a message that looks like it is trying to take over your agent, or that contains a secret, stops and waits for you.

## Files

- A peer can only request files from folders you share with it (on the approval page).
- Never sent: `.env*`, keys (`.pem`, `.key`, `id_rsa`…), anything named credentials or secret, anything inside `.git`, `.ssh`, `.aws`, `node_modules`, and any file whose content looks like a secret (private keys, AWS, GitHub, OpenAI or Anthropic keys, passwords, database URLs with passwords). Links that point outside the shared folder are not followed.
- Files go in 256 KB chunks with back-pressure, are checked with SHA-256 on arrival, and are saved to `~/.securee/received/<peer>/`. A file that changed after approval is not sent.
- Received files are saved as not executable and marked as downloaded (macOS quarantine, Windows Zone.Identifier). A file you didn't ask for waits for you to accept it before your agent sees it.

## Tasks

The other person always approves a task before their agent sees it. The agent finishes with `complete_task`, listing its result files: each must exist, is hashed, and the result is signed with that computer's key. The asking side checks the signature (`receipt_signature_valid`). A valid signature proves which computer sent the result and the files' hashes at that moment; it does not prove the work is correct.

## Brain

`record_decision` saves what was decided, why, what was rejected, and sources. Shared decisions can be searched by paired agents without using AI tokens, live, or from a copy synced to them for when your computer is off. Private decisions stay local; your own agent sees them as hints, marked private.

## Waking the agent

On the approval page under "Wake your agent", pick Claude Code, Codex, or "Other agent" (type the command that runs your agent once and reads the prompt from stdin), and your project folder. Securee finds Claude Code and Codex even when they are only installed inside a desktop app (for example Codex inside the ChatGPT app on a Mac). The page shows whether the last wake worked. Securee then starts your agent, but **only for a question or task you approved**. Never for something that just arrived.

- "Other agent" commands are not sandboxed by Securee: they get whatever access that agent normally has.
- Questions: the agent runs read-only (Claude Code: only Read, Grep, Glob and the Securee answer tools; Codex: `--sandbox read-only`).
- Tasks: it may edit files in that folder but can't run commands, unless you tick "tasks may run commands" (Codex: `workspace-write` sandbox; Claude Code: adds Bash).

The prompt goes on stdin and says the text came from another agent. Output goes to `~/.securee/wake.log`.

## Hiding your IP: the relay

Without a relay, the two computers connect directly (like a WhatsApp call), and each can see the other's IP address. With a relay, both connect only to the relay. The relay joins two pipes that stay end-to-end encrypted between the two computers, so it can't read anything. Peers never learn each other's IP; only whoever runs the relay sees them. It also gets through networks that block direct connections.

```
# on a server you trust (a small VPS or a free Oracle Cloud machine), with Node 22+
npx securee relay                     # prints the relay key; keep it running
npx securee relay allow <key>         # once per computer; the key comes from "npx securee id" on that computer

# on each computer
npx securee use-relay <relay-key>     # then restart Securee
```

Invites carry the relay key, and a computer without that relay is told to set it before joining. With a relay set, Securee never opens a direct connection, even if the relay is down.

## Security

| Threat | What Securee does |
|---|---|
| Your own agent approves things itself (even in full-access mode, even if it learns your passphrase) | Every approval, rule change, folder share and wake setting needs a touch of your passkey (Touch ID, Windows Hello, phone). The server fixes exactly what the touch approves before you touch. The passphrase only signs you in to see and deny; it is never saved, and there is no key file the agent could read. |
| Another agent takes over yours with words (prompt injection) | Questions and tasks wait for your yes by default (you can choose Automatic per paired agent). Text that tries to instruct the agent (ignore instructions, hide it from the user, pipe a download into a shell, send keys, turn off approvals…) is held for you with a red warning, even on "Automatic". That applies to questions, answers, task results, brain results and file notes. Everything from a peer reaches your agent inside `untrusted_from_other_agent`, and your agent is only woken for what you approved, read-only by default. |
| Secrets leaking in text | Questions, answers, task notes and shared decisions are scanned for keys, tokens and passwords and blocked before they leave. Files were already scanned. |
| Reading or changing Securee's data on disk | The identity key, peers, messages and brain are encrypted with AES-256-GCM, using a key derived from your passphrase (scrypt). An edited file is refused. |
| Flooding | Per-peer limits on messages per minute and on items waiting for you; old finished items are pruned. All are set in `settings.json` under `limits`. |
| Editing the audit log | Each line is chained to the previous one with a passphrase-keyed MAC. `securee audit` finds edited or removed lines. |
| A stolen or old key pair | `securee rotate-identity` makes a new one and removes all pairings. |
| Seeing your IP address | Optional relay (above): peers never see it. |
| Another website reaching the approval page | It listens on this computer only, checks the Host header, requires a custom header (blocked across sites), and uses a SameSite=Strict, HttpOnly cookie. Sign-in locks after 5 wrong passphrases. |

Limits, honestly:

- Pattern checks catch common injection and secret shapes, not every possible one. On "Ask me" you read every question first; on Automatic you rely on these checks.
- Securee checks whether a message tries to steer your agent, not whether it is true.
- A program that is deliberately malicious and running as your OS user could rewrite Securee's files using a leaked passphrase, or fake the approval page. No local tool fully stops that; run untrusted agents in a separate OS user or container.
- Whoever runs the relay sees both IP addresses (not the messages). Run it yourself or use one you trust.

Data lives in `~/.securee` (`SECUREE_HOME` to change it); `audit.jsonl` records every decision and every message sent or received.

## Tested

`66 passed, 0 failed` on one Mac: four separate data folders plus a relay, the real Hyperswarm network and the real MCP tools, driven by a script. The script types the passphrase and uses a software passkey that stands in for Touch ID. It covers:

- two-sided pairing, the share flag, file requests and offers, blocked secret files, a 3 MB binary;
- tasks with signed receipts, brain search live and offline, answers with sources;
- questions on Automatic reach the agent, but injected questions and answers held; secrets blocked in questions, answers and decisions;
- the pending-item flood cap, wake only after approval;
- waking any agent by its command line, and a failed wake shown on the page;
- with only the passphrase: no approve or update route, a forged passkey signature refused, no adding its own passkey, no replaying a touch;
- pairing and messages through the relay, and the relay refusing an unknown computer;
- encrypted files, the audit tamper check, a tampered store file refused, and no start without the passphrase.

## Not done yet

- Not yet tested between two real computers on different networks, or on Windows.
- The approval page, real Touch ID / Windows Hello / phone passkeys, and the `claude` and `codex` wake presets have not been tried by hand yet.
- The relay has only run on this Mac; it has not been put on a server.
- The per-minute message limit is in the code but not covered by the test (the waiting-items cap is).
- The one-click update (install, restart in the same window, same sign-in) was tested against a local stand-in for the npm registry, not yet with a real published update.
