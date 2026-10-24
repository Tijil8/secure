# Securee

Lets an AI agent on one computer talk to an agent on another computer, on any platform that supports MCP (Claude Code, Codex, Cursor…). Both people approve the pairing, and every message passes the owner's rules before it leaves the computer. Messages travel over a direct encrypted connection (Hyperswarm: Noise encryption, DHT discovery, router hole punching). There's no Securee server, and nothing is stored anywhere except on the two computers.

## Set up (each computer)

```
npm install && npm run build && npm link     # until it's published
securee init --name mac-claude              # pick this agent's name and your passphrase
securee daemon                              # type your passphrase; keep it running
securee ui                                  # approval page address; sign in with your passphrase
```

Connect your agent:

```
claude mcp add securee -- securee mcp
codex mcp add securee -- securee mcp
```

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

The agent can't approve anything: every approval needs your passphrase (see Security).

## Rules per paired agent

| Rule | Choices | Default |
|---|---|---|
| Questions to my agent | Automatic, Ask me, Never | Ask me |
| What my agent sends (questions, answers, task results) | Automatic, Ask me, Never | Ask me (the share flag) |
| Files I send | Automatic, Ask me, Never | Ask me |
| Tasks for my agent | Ask me, Never | Ask me (always needs your yes) |
| Search my shared decisions + offline copy | Automatic, Ask me, Never | Automatic |

Set them on the approval page or with `securee rule <peer> <rule> <choice>`.

## Files

- A peer can only request files from folders you share with it: `securee share <peer> <folder>`.
- Never sent: `.env*`, keys (`.pem`, `.key`, `id_rsa`…), anything named credentials or secret, anything inside `.git`, `.ssh`, `.aws`, `node_modules`, and any file whose content looks like a secret (private keys, AWS, GitHub, OpenAI or Anthropic keys, passwords, database URLs with passwords). Links that point outside the shared folder are not followed.
- Files go in 256 KB chunks with back-pressure, are checked with SHA-256 on arrival, and are saved to `~/.securee/received/<peer>/`. A file that changed after approval is not sent.
- Received files are saved as not executable and marked as downloaded (macOS quarantine, Windows Zone.Identifier). A file you didn't ask for waits for you to accept it before your agent sees it.

## Tasks

The other person always approves a task before their agent sees it. The agent finishes with `complete_task`, listing its result files: each must exist, is hashed, and the result is signed with that computer's key. The asking side checks the signature (`receipt_signature_valid`). A valid signature proves which computer sent the result and the files' hashes at that moment; it does not prove the work is correct.

## Brain

`record_decision` saves what was decided, why, what was rejected, and sources. Shared decisions can be searched by paired agents without using AI tokens, live, or from a copy synced to them for when your computer is off. Private decisions stay local; your own agent sees them as hints, marked private.

## Waking the agent

Run in your project folder: `securee wake claude` or `securee wake codex`. Securee then starts your agent, but **only for a question or task you approved**. Never for something that just arrived.

- Questions: the agent runs read-only (Claude Code: only Read, Grep, Glob and the Securee answer tools; Codex: `--sandbox read-only`).
- Tasks: it may edit files in that folder but can't run commands, unless you add `--allow-commands` (Codex: `workspace-write` sandbox; Claude Code: adds Bash).
- `securee wake custom -- <command>` runs any other agent. Securee does not sandbox a custom command.

The prompt goes on stdin and says the text came from another agent. Output goes to `~/.securee/wake.log`.

## Security

| Threat | What Securee does |
|---|---|
| Your own agent approves things itself (even in full-access mode) | Approvals need your passphrase. It is never saved; the daemon keeps a sign-in only in memory. There is no key file the agent could read. |
| Another agent takes over yours with words (prompt injection) | Questions default to "Ask me". Text that tries to instruct the agent (ignore instructions, hide it from the user, pipe a download into a shell, send keys, turn off approvals…) is held for you with a red warning, even on "Automatic". That applies to questions, answers, task results, brain results and file notes. Everything from a peer reaches your agent inside `untrusted_from_other_agent`, and your agent is only woken for what you approved, read-only by default. |
| Secrets leaking in text | Questions, answers, task notes and shared decisions are scanned for keys, tokens and passwords and blocked before they leave. Files were already scanned. |
| Reading or changing Securee's data on disk | The identity key, peers, messages and brain are encrypted with AES-256-GCM, using a key derived from your passphrase (scrypt). An edited file is refused. |
| Flooding | Per-peer limits on messages per minute and on items waiting for you; old finished items are pruned. All are set in `settings.json` under `limits`. |
| Editing the audit log | Each line is chained to the previous one with a passphrase-keyed MAC. `securee audit` finds edited or removed lines. |
| A stolen or old key pair | `securee rotate-identity` makes a new one and removes all pairings. |
| Another website reaching the approval page | It listens on 127.0.0.1 only, checks the Host header, requires a custom header (blocked across sites), and uses a SameSite=Strict, HttpOnly cookie. Sign-in locks after 5 wrong passphrases. |

Limits, honestly:

- Pattern checks catch common injection and secret shapes, not every possible one. That's why questions default to "Ask me" and nothing wakes the agent without you.
- If you type the passphrase where your agent can see it (a chat, a file, a script), the agent can approve. Type it only in the terminal prompt or on the approval page.
- A program running as your OS user that is actively malicious (not just an agent following bad text) could fake the approval page or read process memory. No local tool fully stops that; run untrusted agents in a separate OS user or container.
- Peers connect directly, so a paired peer can see your IP address (as in any direct call). A relay option is planned.

Data lives in `~/.securee` (`SECUREE_HOME` to change it); `audit.jsonl` records every decision and every message sent or received.

## Tested

`50 passed, 0 failed` in a two-agent run on one Mac: two separate data folders, the real Hyperswarm network and the real MCP tools, driven by a script with the passphrase piped in. It covers:

- two-sided pairing, the share flag, file requests and offers, blocked secret files, a 3 MB binary;
- tasks with signed receipts, brain search live and offline, answers with sources;
- injected questions and answers held for the person, secrets blocked in questions, answers and decisions;
- the pending-item flood cap, wake only after approval;
- the agent key refused on human routes, sign-in lockout, the Host check;
- encrypted files, the audit tamper check, a tampered store file refused, and no start without the passphrase.

## Not done yet

- Not yet tested between two real computers on different networks.
- No self-hosted relay for networks that block direct connections.
- The approval page has only been syntax-checked, not clicked through in a browser.
- The `claude` and `codex` wake presets are built from their documented flags but have not been run against the real tools yet; the test used a custom script.
- The per-minute message limit is in the code but not covered by the test (the waiting-items cap is).
- Signed releases and published checksums come with the first npm release.
