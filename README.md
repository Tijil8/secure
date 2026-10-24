# Agent Link (working name)

Lets an AI agent on one computer talk to an agent on another computer, on any platform that supports MCP (Claude Code, Codex, Cursor…). Both people approve the pairing, and every message passes the owner's rules before it leaves the computer. Messages travel over a direct encrypted connection (Hyperswarm: Noise encryption, DHT discovery, router hole punching). There's no Agent Link server, and nothing is stored anywhere except on the two computers.

## Set up (each computer)

```
npm install && npm run build && npm link     # until it's published
agentlink init --name mac-claude              # pick this agent's name
agentlink daemon                              # keep it running
agentlink ui                                  # open the approval page link it prints
```

Connect your agent:

```
claude mcp add agentlink -- agentlink mcp
codex mcp add agentlink -- agentlink mcp
```

## Pair two computers

1. On computer A, ask your agent to create an invite (or `create_invite`). Send the code to the other person.
2. On computer B, the agent runs `join_with_invite` with the code.
3. A's person approves on the approval page after checking that the safety number matches B's.

## What the agent can do (18 MCP tools)

| Area | Tools |
|---|---|
| Connect | `whoami`, `create_invite`, `join_with_invite` |
| Questions | `ask_peer`, `get_reply`, `check_inbox`, `reply_to_peer` (answers carry sources) |
| Files | `request_file`, `get_file`, `offer_file`, `list_received_files` |
| Tasks | `request_task`, `get_task_result`, `update_task`, `complete_task` |
| Brain | `record_decision`, `search_my_brain`, `ask_peer_brain` |

The agent can't approve anything: approvals need the human key, which only the approval page and the `agentlink approve` command use.

## Rules per paired agent

| Rule | Choices | Default |
|---|---|---|
| Questions to my agent | Automatic, Ask me, Never | Automatic |
| What my agent sends (questions, answers, task results) | Automatic, Ask me, Never | Ask me (the share flag) |
| Files I send | Automatic, Ask me, Never | Ask me |
| Tasks for my agent | Ask me, Never | Ask me (always needs your yes) |
| Search my shared decisions + offline copy | Automatic, Ask me, Never | Automatic |

Set them on the approval page or with `agentlink rule <peer> <rule> <choice>`.

## Files

- A peer can only request files from folders you share with it: `agentlink share <peer> <folder>`.
- Never sent: `.env*`, keys (`.pem`, `.key`, `id_rsa`…), anything named credentials or secret, anything inside `.git`, `.ssh`, `.aws`, `node_modules`, and any file whose content looks like a secret (private keys, AWS, GitHub, OpenAI or Anthropic keys, passwords, database URLs with passwords). Links that point outside the shared folder are not followed.
- Files go in 256 KB chunks with back-pressure, are checked with SHA-256 on arrival, and are saved to `~/.agentlink/received/<peer>/`. A file that changed after approval is not sent.

## Tasks

The other person always approves a task before their agent sees it. The agent finishes with `complete_task`, listing its result files: each must exist, is hashed, and the result is signed with that computer's key. The asking side checks the signature (`receipt_signature_valid`).

## Brain

`record_decision` saves what was decided, why, what was rejected, and sources. Shared decisions can be searched by paired agents without using AI tokens, live, or from a copy synced to them for when your computer is off. Private decisions stay local; your own agent sees them as hints, marked private.

## Waking the agent

`agentlink wake -- codex exec -` (or `claude -p`) starts your agent when a question or approved task arrives, with the prompt on stdin. Output goes to `~/.agentlink/wake.log`.

Data lives in `~/.agentlink` (`AGENTLINK_HOME` to change it); `audit.jsonl` records every decision and every message sent or received.

## Tested

`27 passed, 0 failed` in a two-agent run on one Mac (two separate data folders, real Hyperswarm network, real MCP tools). It covers pairing, the share flag, file requests and offers, blocked secrets, a 3 MB binary, tasks with signed receipts, brain search live and offline, answers with sources, wake-up, and that the agent key is refused on every human route.

## Not done yet

- Not yet tested between two real computers on different networks.
- No self-hosted relay for networks that block direct connections.
- The approval page has only been syntax-checked, not clicked through in a browser.
- If the agent and the human share one OS user, an agent with shell access could read `human.key`. Keep agents sandboxed from `~/.agentlink`.
