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

## What the agent can do (MCP tools)

`whoami`, `create_invite`, `join_with_invite`, `ask_peer`, `get_reply`, `check_inbox`, `reply_to_peer`.
The agent can't approve anything: approvals need the human key, which only the approval page and the `agentlink approve` command use.

## Rules per paired agent

- Questions to my agent: Automatic, Ask me or Never (default Automatic).
- What my agent sends: Automatic, Ask me or Never (default Ask me: the share flag).

Data lives in `~/.agentlink` (`AGENTLINK_HOME` to change it); `audit.jsonl` records every decision and every message sent or received.

## Not built yet

File transfer, tasks, the shared decision log ("brain") with offline copy, and a relay for networks where hole punching fails.
