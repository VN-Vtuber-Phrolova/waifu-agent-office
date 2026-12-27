---
title: "ADR-012 — Open Harness Identity Through the Status File"
date: 2026-12-26
status: proposed
applies_to:
  - "scripts/live-office.mjs"
  - "src/server/scanSessions.mjs"
  - "src/inference/inferStatus.js"
  - "src/config/roleInfo.js"
  - "public/hooks/**"
lifecycle:
  owner: VN-Vtuber-Phrolova
  review_cadence: on-event
  review_trigger: "status file fields, source matching with Orca, or how an unknown harness looks changes"
  supersedes: null
  superseded_by: null
---

# ADR-012 — Open Harness Identity Through the Status File

Status: Proposed on 2026-12-26. It is accepted when the owner merges the implementation of [the spec](../specs/any-harness-support.md).

## Context

The office was built for Claude and Codex. The name of the harness became a branch in code: the web view turns every vendor except Codex into Claude, and about a dozen places in `src/` name `'codex'`. New harnesses appear faster than this repository can add branches for them.

The desktop reader already accepts any name. It merges two sources, the Orca agent list and the status files in `~/.claude/`, but it removes duplicates by vendor. One idle Codex in Orca therefore hides every other Codex on the machine.

ADR-003 already asks for one `office-status` contract for all platforms. It does not say who may write it, which names are allowed, or how to match it with Orca.

## Decision

1. **The status file is the seam.** `office-status-<source>-<digest>.json` is a small interface with a `schema` number. Hooks, watchers and other tools are adapters that write it. Orca stays a second source in the desktop reader.
2. **A harness name is data.** Any name is valid. Code may look up a label or art for a name, but an unknown name must work without an entry and must not look like another vendor.
3. **One emitter serves every harness.** The harness's settings map its events to our statuses. Vendor event names do not enter this repository.
4. **Duplicates are removed by session.** A writer copies `ORCA_PANE_KEY` into the file. The reader hides the file's session only when Orca lists the same vendor in that pane.
5. **Only sessions are drawn.** A file without `sessionId` is not a session, except for the four older writers until they are updated.

This refines ADR-003 and does not replace it. The desktop reader and the web scan may still apply different policies, for example the web shows one project. Both must read the same fields with the same meaning.

## Alternatives rejected

| Option | Why not |
|---|---|
| One adapter module per harness in this repository | Each new harness needs a code change and a release here. Vendor event names would live here and go stale. |
| Push status to a local listener (HTTP or named pipe) | The desktop window has no listener by design. It would add a port, a token and a startup order, and events are lost while the office is closed. |
| Orca only | It already works and costs nothing, but it misses every session outside Orca and every harness Orca does not list, such as Cline. |
| Keep removing duplicates by vendor | It hides real sessions. |
| Scan processes or read transcripts | It guesses, which ADR-008 forbids, and it reads private content. |

## Consequences

- A new harness needs a few lines of settings on the user's side.
- The field list becomes a promise. Removing or changing a field needs a new `schema` number.
- If a harness is named differently in its settings and in Orca, its session appears twice. The setup page must give the name Orca uses.
- The rule in decision 4 depends on harnesses passing `ORCA_PANE_KEY` to their hooks. It was seen in a Claude Code shell, not yet inside a hook. Step 0 of the plan checks this before any code is written. If it fails, decision 4 returns to the owner.
- Two readers of the same files remain. Merging them (called A1 in the spec) waits until the owner decides whether the web view stays.

## Evidence

- A prototype of decision 4 gave the expected count in nine synthetic cases. Today's rule is wrong in three of them. The cases are listed in [the plan](../plans/any-harness-support.md#test-cases).
- `ORCA_PANE_KEY` from one live session matched exactly one row of `orca agent list --json`.
- The desktop reader drew `qwen-code`, `opencode` and `cline` from synthetic files without a code change.
