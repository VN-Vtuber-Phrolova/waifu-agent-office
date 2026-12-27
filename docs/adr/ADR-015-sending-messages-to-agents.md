---
title: "ADR-015 — Sending the User's Messages to Agents Through Orca"
date: 2026-12-27
status: proposed
applies_to:
  - "src-tauri/src/**"
  - "scripts/live-office.mjs"
  - "scripts/office-window.mjs"
  - "src/transport/**"
lifecycle:
  owner: VN-Vtuber-Phrolova
  review_cadence: on-event
  review_trigger: "Orca's send or read commands change, another host or a voice input is added, or anything other than an explicit user action could send"
  supersedes: null
  superseded_by: null
---

# ADR-015 — Sending the User's Messages to Agents Through Orca

Status: Proposed on 2026-12-27. Accepted when the owner merges the implementation.

## Context

The desktop office was read-only: its specification excluded executing agents and its reader returned no messages. Chat ([spec](../specs/office-chat.md)) needs both. A message goes to a coding agent that can change files, so this is a security boundary.

On the owner's machine all five agents are of kind `terminal`. `orca agent send` accepts only kind `chat`.

## Decision

1. The UI sends a hashed session ID and text, nothing else. The host lists agents again, finds the session by hash, and runs Orca with a fixed argument list and no shell. The UI has no general command access.
2. Kind `chat` uses `orca agent send`. Kind `terminal` uses `orca terminal send --enter --wait-submit`. Orca's help tells agents not to type into each other's terminals. Here the sender is the person who owns the terminal and pressed Send.
3. The host never interrupts, steers or answers a permission menu, and never sends twice.
4. Text that starts with `/` or `!` is refused, because a terminal agent may run it as a command.
5. The snapshot stays free of messages and gains only a `chat` flag. A separate `read` call returns message text for one session, after the user asks for it or sends a message.
6. The host returns filtered entries, and one shared JavaScript module finds the answer in them.
7. Both kinds are followed by reading. `orca agent wait` is not used: it covers only kind `chat` and would add a second path.
8. Text is kept in memory only and never logged.

## Alternatives rejected

| Option | Why not |
|---|---|
| Support only kind `chat` | None of the owner's agents could be reached. |
| `orca orchestration send` | Needs a caller terminal and arrives as mail from another agent, not as the user's message. |
| Give the UI raw session IDs or terminal handles | A fault in the UI could then target anything Orca manages. |
| Find the answer inside each host | The same rules twice, and Rust cannot be tested on the development machine. |
| Read the terminal screen | Repainted output cannot be turned into reliable messages. |

## Consequences

- The office can now cause work, file changes and cost. Every send needs an explicit user action.
- Agent text reaches the UI while a chat is open or an answer is pending. It is untrusted and shown as plain text.
- The answer is matched by text, so it can be ambiguous. The UI then says so instead of guessing.
- An unfinished draft in the agent's terminal is submitted together with the message (confirmed on 2026-12-27). Orca does not report the draft, so the UI mentions this beside the text field.
- Rust and Node must follow the same rules, as in [ADR-013](ADR-013-rust-desktop-reader.md).
