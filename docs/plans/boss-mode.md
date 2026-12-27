# Plan: Boss mode and office chat

- **Specs:** [boss-mode](../specs/boss-mode.md), [office-chat](../specs/office-chat.md)
- **Design:** [boss-mode](../design/boss-mode.md), [office-chat](../design/office-chat.md)
- **ADR:** [ADR-014](../adr/ADR-014-user-controlled-boss.md) for the Boss, [ADR-015](../adr/ADR-015-sending-messages-to-agents.md) for chat
- **Status:** Boss and chat implemented, not yet reviewed. The live test passed in the Edge window. Still open in C8: a real agent in the Tauri window, and the Rust build and tests, which only CI can run. Voice is blocked.
- **Classification:** architecture-change

"Boss AC" and "Chat AC" refer to the numbered criteria in each spec. Files marked (new) do not exist yet.

The project has no jsdom. Put logic in pure modules and test those, test markup with a static render, and check focus, keys and drawing in a real browser with Playwright.

## Increment 1: Boss

- [x] **B1. Shared drawing and scripted boss** (Boss AC1). Own commit. Move the `WalkingBoss` drawing to `src/components/BossSprite.jsx` (new) with three color presets. Mount `WalkingBoss` for `boss-visit` in `src/components/PixelOffice.jsx`, in the list and in the no-agents branch.
  Test: run `node scripts/visitor-route-verify.mjs` before and after. The script waits for `[data-agent-id]`, and plain roster IDs are no longer drawn, so it now seeds running IDs (containing `~`). Before: boss failed with 0 drawn frames. After: boss and dog pass.
- [x] **B2. Preferences** (AC12). `src/systems/bossPreferences.js` (new), built like `cozyPreferences.js`, with a stable snapshot reference. `store.js` does not change. The React hook is `src/components/useBossPreferences.js` (new).
  Test: `tests/bossPreferences.test.js` (new): defaults, invalid look, long name, blocked storage, same reference when nothing changed.
- [x] **B3. Motion** (AC3, AC4). `src/systems/bossMotion.js` (new): grid search, path sampling, keyboard step with sliding. Cells and segments keep a 1-unit margin, the keyboard step uses the same check, and walkable checks are cached.
  Test: `tests/bossMotion.test.js` (new): 5,000 seeded random clicks from legal positions, door passages included, sampled every 0.2 units, with 0 bad points and **0 clicks without a path**. The prototype had 2, both in a one-unit gap between the whiteboard and the east wall that contains no grid cell. That gap is a fixed case, and an exhaustive test covers every walkable whole-unit point.
- [x] **B4. Target** (AC7). A pure function in `bossMotion.js` that picks the target agent.
  Test: through a wall, moving, tie, out of range, plain ID.
- [x] **B5. Draw and control** (AC2, AC5, AC6, AC8, AC10, AC11, AC13 to AC15). `src/components/UserBoss.jsx` (new) and `PixelOffice.jsx`: click handler on the root SVG, markers on objects that have their own click, separate depth, prompt. Read keys by `event.code` and clear held keys on window blur. The live region is HTML outside the SVG. Use `data-boss`, never `data-agent-id`: `office-window.mjs` counts that. Keep the position in a module variable.
  Key and click rules are in `src/components/bossInput.js` (new).
  Test: `tests/bossMode.test.jsx` (new) for the pure functions and a static render, and `node scripts/boss-mode-verify.mjs` (new) in a real browser.
- [x] **B6. One boss** (AC9). `src/systems/officeLife.js`: `eventEligible` rejects `boss-visit` while Boss mode is on, read through a getter from `bossPreferences.js`.
  Test: extend `tests/officeLife.test.js`.
- [x] **B7. Settings and text** (AC12, AC16). `ControlPanel.jsx`, `en.json`, `zh-TW.json`.
  Test: extend the control panel tests.
- [x] **B8. Check and document.** Full tests, build, `scripts/office-window.mjs --test`, screenshots, `docs/architecture/overview.md`, README.

## Increment 2: Chat

- [x] **C0. Pin the assumptions** as recorded, anonymized fixtures. Done for kind `terminal` with the owner's agreement; see the table below.
- [x] **C1. Snapshot flag** (Chat AC15, AC17). `chat` in `scripts/live-office.mjs` and `src-tauri/src/office.rs`; carry it through `buildExtEntry` in `store.js`.
  Test: `node scripts/live-office.test.mjs`, the exact-output test in `office.rs`, `tests/liveOffice.test.js`.
- [x] **C2. Node host** (AC6, AC13, AC15, AC16, AC18). `scripts/office-chat.mjs` (new): `send` and `read` with an injected command runner. `office-window.mjs` answers `POST /chat/send` and `/chat/read` for its own page only and defines `window.officeChat`.
  Test: `node scripts/office-chat-check.mjs` (new) runs the shared cases in `tests/fixtures/orca-chat/cases.json` (new): every result code and the exact argument lists. `tests/officeChatHost.test.js` (new) runs it in the suite. It is not called `*.test.mjs`, because vitest reports such scripts as empty suites.
- [x] **C3. Rust host** (same criteria). `src-tauri/src/chat.rs` (new) with commands `chat_send` and `chat_read`. `run()` in `office.rs` drops the output of a failed command; chat needs it to tell `blocked` from `refused`.
  Test: the same `cases.json` as C2. **Written but not compiled here.** Add `cargo test` to `.github/workflows/desktop.yml`, which only builds today, and add the new scripts to its `paths`.
- [x] **C4. Finding the answer** (AC7). `src/systems/chatReply.js` (new), pure functions.
  Text checks and pages are in `src/systems/chatText.mjs` (new), shared with the Node host.
  Test: `tests/chatReply.test.js` and `tests/chatText.test.js` (new), at least one case per rule in the spec.
- [x] **C5. Conversation state** (AC2, AC3, AC6, AC11 to AC13). `src/systems/officeChat.js` (new): a pure state machine for menu, text field, sending, waiting, answer and failure, plus drafts, the one pending message and polling. `src/transport/chatHost.js` (new) picks Tauri, Edge or none.
  Test: `tests/officeChatState.test.js` (new) with fake timers: every transition, closed box, agent gone, failed read, 30-minute stop.
- [x] **C6. Dialogue box** (AC3 to AC5, AC8 to AC10, AC14, AC17). `src/components/OfficeChat.jsx` (new), locales. `Conversation.jsx` already exists and is unrelated.
  Test: `tests/officeChatBox.test.jsx` (new) for keys (IME included), markup and strings, and `node scripts/office-chat-verify.mjs` (new) in a real browser with a fake Orca.
- [x] **C7. Entry points** (AC1, AC12). Chat button in `AgentInspector.jsx`, Boss prompt opens the box, pending button.
  Test: extend the inspector tests; check that the card still fits the scene.
- [ ] **C8. Check and document.** The documents are done. The Edge window was tried with a real throwaway agent. **Not done:** the Tauri window. Updated `docs/architecture/overview.md` ("It never returns paths, titles or messages"), `docs/design/live-office.md` ("Never display transcripts"), README.

## Increment 3: Voice, blocked on the owner

- [ ] **V1. Blocked.** Choose local or cloud speech recognition: Vietnamese quality, privacy, size, cost. Record it in an ADR.
- [ ] **V2. Blocked by V1.** Push-to-talk, transcript shown for confirmation, microphone off by default, recording indicator.
- [ ] **V3. Blocked by V1.** Optional spoken replies, one voice per character, mute.

## Facts and assumptions for chat

Checked on 2026-12-27 by reading Orca's output. Nothing was sent.

| Fact | Detail |
|---|---|
| `agent show` has no terminal handle in JSON | The live `places` row had the same fields as `agent list` |
| The handle comes from `terminal list --json` | For all 5 agents one row had `tabId + ":" + leafId` equal to the agent's `paneKey` |
| A live pane | `verdict: "live"`, `connected` and `writable` true. Closed ones say `exited`, false, false |
| Speed | `agent list`, `terminal list` and `agent read` took about 0.6 s each |
| `agent read` | Entries have `kind`, `role`, `text` and sometimes `tools`. Many have empty text. `--limit 100` returned at most 33 |

Recorded in C0 on 2026-12-27 with one throwaway Claude agent of kind `terminal`. Output is in `tests/fixtures/orca-chat/`:

| Case | Result |
|---|---|
| Normal send | Exit 0. `result.send.accepted` is true and `result.send.prompt.stages` is `["input_accepted","turn_started"]` |
| Agent busy | Exit 0 with only `input_accepted`. The prompt waits and is answered after the running turn |
| Only `input_accepted` | Also seen when the agent was idle, so it does not mean "busy" |
| Permission or trust menu | Exit 1, `error.code` is `agent_prompt_blocked`, `effectsApplied` is false |
| Unknown or closed handle | Exit 1, `error.code` is `terminal_handle_stale`, `effectsApplied` is false |
| Text starting with `-`, quotes, `%`, `$`, newline, Vietnamese | `--text=<text>` as one argument arrives unchanged |
| A 6,686-character prompt | Arrives and is answered |
| Unfinished draft in the terminal | It is joined to the front of the prompt and sent with it |
| `agent read` | Any entry over 1,200 characters is cut to 1,214 and ends with `\n… (truncated)`, prompts included |
| `lastAssistantMessage` | Held the full 4,116-character answer that `agent read` had cut |
| New agent | `orcaSessionId` is null until its first report, so `chat` is false until then |

Live check on 2026-12-27 with the Edge window code, the real Orca and one throwaway Claude agent: a prompt sent while the agent was busy was queued and answered, a prompt to the idle agent was answered, and a prompt at a permission menu was refused, kept in the text field and absent from the transcript. In all three accepted sends the turn start was not observed within the wait, so `--wait-submit` is 3 seconds instead of 10. The Tauri window has not been checked with a real agent.

Still not checked: `orca agent send` for kind `chat`. Its answer is read as `unknown` unless it clearly reports success or an error code.

## Risks

| Risk | Answer |
|---|---|
| Some clicks give no path | B3 does not pass until the count is 0 |
| `cargo` is not installed here, so Rust is compiled and tested only by CI | Keep Rust thin, share fixtures with Node, open the pull request early |
| A message reaches the wrong agent | Resolve by hash on every send; exactly one pane must match, otherwise `closed` |
| The answer is matched to the wrong message | Ambiguous cases are labelled (Chat AC7) |
| Shown agents are usually busy, so `accepted` is likely the common result | Its narration promises nothing |
| Polling starts two Orca processes per read | One pending message at a time, slower while closed, stops after 30 minutes |
| Orca changes its output | An unreadable answer to a send is `unknown`, never success |
| The web build has a size limit | It leaves out sending and reading, which it cannot use |
| Existing test failures hide new ones | Compare the list of failures before and after, not the exit code |

## Rollback

Each increment is its own pull request. Reverting chat leaves the Boss, and the prompt opens the inspector again. Unused preference keys in local storage are harmless. No stored file format changes.
