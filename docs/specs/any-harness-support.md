---
status: draft
classification: architecture-change
source: internal
primary_domain: hook-integration
secondary_domains:
  - office-runtime
  - ui-rendering
signal_tier: none
---

# Any-harness support

## Goal

Any coding agent can appear in the office under its own name, whichever harness runs it: Muse Code, DeepSeek Harness, Cline, Qwen Code, Cursor, OpenCode, Copilot CLI, or one that does not exist yet. Adding a harness takes settings in that harness. It takes no code change here.

## Today

There are two ways in, described in [the architecture overview](../architecture/overview.md):

| Way in | State |
|---|---|
| The harness runs inside Orca, and Orca lists it | Works on the desktop with any name, but the character looks like Claude |
| The harness writes `~/.claude/office-status-<id>.json` | Works on the desktop, but each author writes the file by hand. The web view calls every harness except Codex "Claude" |

Five gaps, with evidence in [the code review](../reviews/2026-12-26-code-review.md) (F1 to F15):

1. No supported command writes the file.
2. One Orca session hides every session of the same vendor outside Orca, even when it is idle.
3. `webhook`, `api` and `file-watcher` files are drawn as agents (F5).
4. The web view knows two vendors (F3).
5. An unknown vendor borrows Claude's look (F3), and every label can turn into "Claude · Developer" for a few seconds (F15).

## The status file

This is the interface. Everything else is an adapter that writes it or reads it. [ADR-012](../adr/ADR-012-open-harness-identity.md) says why.

```json
{
  "schema": 1,
  "source": "qwen-code",
  "sessionId": "9f2c1e",
  "_seq": 1766726400000,
  "_cwd": "D:/work/app",
  "orcaPane": null,
  "agents": [{ "role": "dev", "status": "working" }],
  "helpers": []
}
```

| Field | Rule |
|---|---|
| `schema` | `1`. A reader ignores fields it does not know. |
| `source` | Any harness name. Use the name Orca reports when there is one. Readers lowercase it, drop `-cli`, keep `a-z`, `0-9` and `-`, and cut it at 24 characters. |
| `sessionId` | Required. Opaque and the same for the whole session. |
| `_seq` | Unix milliseconds. Every write is higher than the last. |
| `_cwd` | Needed by the web view only, which shows one project. |
| `orcaPane` | The value of `ORCA_PANE_KEY`, or `null` outside Orca. A missing field means an old writer. |
| `agents[].status` | One of the statuses in `src/utils/statusContract.mjs`. |

Rules for every writer:

- One file per session, named `office-status-<source>-<digest of the session ID>.json`.
- Write a temporary file, then rename it.
- Write `idle` when the session ends. A file with no write for five minutes no longer counts.
- Never write prompts, replies, file contents or tokens.

## The emitter

One command writes the file for any harness that can run a command from a hook:

```bash
node office-status-emit.js --source qwen-code --status working
```

It reads the hook's JSON from standard input to find the session ID. The harness's own settings decide which event means which status, so vendor event names never enter this repository.

## Acceptance criteria

**Status file and readers**

- AC1: A status file with a harness name that appears nowhere in this repository is drawn on the desktop and on the web, with that name on its label.
- AC2: A hook session is hidden only when Orca lists the same vendor in the same pane. An idle Codex in Orca no longer hides a working Codex outside Orca.
- AC3: A file without `orcaPane` follows today's per-vendor rule, so existing hooks keep working before they are updated.
- AC4: A file without `sessionId` is drawn only when its normalized source is `claude`, `codex`, `gemini` or `antigravity`. Files from `webhook`, `api` and `file-watcher` are never drawn on the desktop.
- AC5: The Claude, Codex, Gemini and Antigravity writers send `schema`, `sessionId` and `orcaPane`.
- AC6: The desktop reader uses `OFFICE_STATUS_DIR` when it is set, as the web server and the emitter do.

**Emitter**

- AC7: The emitter finds the session ID in `session_id`, `sessionId`, `conversation_id` or `taskId`, or in the field named by `--session-key`. It stores a digest, never the raw ID.
- AC8: The emitter always exits with code 0, prints nothing to standard output and finishes within two seconds, so it can never block or steer the harness. With no session ID or an unknown status it writes nothing and says why on standard error.
- AC9: The file contains only the fields in the table above, whatever the hook sends.

**Look**

- AC10: An unknown vendor gets a neutral look and its own name. It never gets the Claude name, art or color.
- AC11: A session keeps its vendor and display name when its status is inferred (F15).

**Documentation**

- AC12: `docs/INTEGRATIONS.md` has the interface and a settings example for each harness marked "read" below. A harness is called "supported" only after a real session of it was seen in the office. Until then the page says "not tested".

## Harnesses

Checked on 2026-12-26. Nothing in this table was tested with a real session.

| Harness | How it calls the emitter | Session ID | Evidence |
|---|---|---|---|
| Qwen Code | Hooks in `settings.json` | `session_id` | [Official docs](https://qwenlm.github.io/qwen-code-docs/en/users/features/hooks/), read |
| GitHub Copilot CLI | `.github/hooks/*.json` | `sessionId` | [Official reference](https://docs.github.com/en/copilot/reference/hooks-reference), read |
| Cursor | `hooks.json` | `conversation_id` | [Official docs](https://cursor.com/docs/hooks), read |
| Cline | Hook scripts named after the event | `taskId` | [Cline repository](https://github.com/cline/cline/blob/main/sdk/examples/hooks/README.md), read. Windows support is unclear: a search excerpt of the [user docs](https://docs.cline.bot/features/hooks) says macOS and Linux only |
| Muse Code | Lifecycle hooks | Not confirmed | [Official docs](https://dev.meta.ai/docs/muse-code/extending) list the events. Sources disagree on where the hook file goes |
| OpenCode | A few lines of plugin code | Not confirmed | [Plugin docs](https://opencode.ai/docs/plugins), search summary only |
| DeepSeek Harness | A plugin, or its Claude Code / Codex hook bridge | Not confirmed | [Repository](https://github.com/deepseek-ai/deepseek-harness), search summary only |

Orca 1.4.316 also ships its own hooks for about 25 harnesses, including Muse, DeepSeek (`dsh`), Qwen Code, Cursor and Copilot. Inside Orca those need no emitter. Cline is not on that list, so it needs the emitter.

## Non-goals

- A plug-in loader or an adapter registry in this repository.
- A public library or `exports` map (ADR-009).
- Cost, token or history dashboards (ADR-006).
- Scanning processes or reading transcripts to guess who is running.
- Starting, stopping or answering agents.
- Status from other machines, except what Orca already reports.
- Custom art for each new harness. The neutral look is enough.
- One shared reader for the desktop and the web. It is a separate change (A1 in ADR-012).

## Constraints

- `scripts/live-office.mjs` stays a single file that imports only Node built-ins. `src-tauri/src/main.rs` embeds its text and runs it with `node --eval`.
- The emitter is a single file too, because hooks are copied out of the repository.
- The desktop window opens no network port.
- No fabricated state (ADR-008). A missing signal means no character.

## Known limits

- The same vendor started inside its own pane, such as `claude -p` run by Claude, counts once.
- If `source` does not match the name Orca uses, one session appears twice.
- A crashed session stays for up to five minutes.
- A session whose hooks stay silent for five minutes disappears while it still works. Connect the emitter to tool events too, not only to the start and the end.
- When one Orca read fails, a session changes from its Orca ID to its file ID, so its character is replaced (see F7).

## Open questions for the owner

1. Should waiting and blocked sessions stay in the desktop room? They leave it today, although they are the ones that need attention.
2. Does the web view stay supported? If not, the web part of AC1 and all of its work can be dropped.
3. Which harness is tested first? OpenCode and Copilot are already installed on the owner's PC.

## File relationship

EXTENDS [live-office.md](live-office.md), which defines the desktop reader. It changes that spec's rule "Orca is authoritative for each reported vendor" once AC2 ships.

## Domain Decisions

- [DECISION] The status file is the seam for every harness. A harness name is data, never a branch in code.
- [DECISION] Orca and status files are matched by session, using `ORCA_PANE_KEY`, not by vendor.
- [CONSTRAINT] A file that does not come from a session must not be drawn as one.
- [TRADEOFF] A crashed session may linger for five minutes. In return there is no listener, port or background process.
