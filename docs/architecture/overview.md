# Architecture overview

The office draws one character for each coding-agent session that is working. Two paths bring sessions in, and both end in the same store and the same UI:

- **Desktop path (Office Live).** A Windows window that shows sessions from Orca and from status files. This is what the fork ships.
- **Web path (inherited).** A Node server and a browser page that show the sessions of one project.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="diagrams/office-architecture-dark.png">
  <img alt="Agents reach the office through the Orca agent list or status files. The desktop path reads both and the web path reads status files. Both send sessions to the same store." src="diagrams/office-architecture-light.png" width="900">
</picture>

Interactive version with source links: [office-architecture.html](diagrams/office-architecture.html) (download it and open it in a browser). Source: [office-architecture.json](diagrams/office-architecture.json).

This page describes the code at commit `7549e44`. Where another document disagrees, trust the code.

## Modules

### Shared

| Module | What it does |
|---|---|
| Status contract, [`src/utils/statusContract.mjs`](../../src/utils/statusContract.mjs) | The allowed roles and statuses, field cleaning, sequence numbers and the five-minute lifetime. |
| Store, [`src/systems/store.js`](../../src/systems/store.js) | Holds every character. `applyExternalStatus` creates, updates and removes them. |
| Office UI, [`src/components/PixelOffice.jsx`](../../src/components/PixelOffice.jsx) | Picks the path when it mounts, then draws the characters. |
| Boss, [`src/components/UserBoss.jsx`](../../src/components/UserBoss.jsx) | The character the user walks around when Boss mode is on. Settings are in [`bossPreferences.js`](../../src/systems/bossPreferences.js), paths in [`bossMotion.js`](../../src/systems/bossMotion.js). |
| Dialogue box, [`src/components/OfficeChat.jsx`](../../src/components/OfficeChat.jsx) | Sends the user's prompts to an agent and shows its real answers. State and polling are in [`officeChat.js`](../../src/systems/officeChat.js), finding the answer in [`chatReply.js`](../../src/systems/chatReply.js), text checks and pages in [`chatText.mjs`](../../src/systems/chatText.mjs). |
| Settings, [`src/components/SettingsPanel.jsx`](../../src/components/SettingsPanel.jsx) | The panel behind the gear, in five groups ([design](../design/settings-panel.md)). Its rows, switches and cards are in [`settingsControls.jsx`](../../src/components/settingsControls.jsx). [`ControlPanel.jsx`](../../src/components/ControlPanel.jsx) keeps the gear, the first-run card and the bar of panel mode. |
| Labels, [`src/config/roleInfo.js`](../../src/config/roleInfo.js) | Turns a session's vendor, name and duty into the text on its label. |
| Languages, [`src/i18n.js`](../../src/i18n.js) | Picks the language and loads its texts from [`src/locales/`](../../src/locales). The one list of languages is [`src/utils/languages.json`](../../src/utils/languages.json) ([ADR-016](../adr/ADR-016-fetch-one-language-file.md)). |

### Desktop path

| Module | What it does |
|---|---|
| Reader, [`scripts/live-office.mjs`](../../scripts/live-office.mjs) | `readOffice()` reads Orca and the status files. `snapshot()` merges them into one list of working sessions. |
| Edge window, [`scripts/office-window.mjs`](../../scripts/office-window.mjs) | Opens the built page in Edge and answers its `/live` request from the reader. It opens no network port. |
| Tauri window, [`src-tauri/src/main.rs`](../../src-tauri/src/main.rs) | Runs the Rust port of the reader, [`office.rs`](../../src-tauri/src/office.rs), through the `office_snapshot` command. No Node process. |
| Tauri lifecycle, [`src-tauri/src/lifecycle.rs`](../../src-tauri/src/lifecycle.rs) | Tray icon, close to tray, one window for every launch, saved position and size. |
| Desktop transport, [`src/transport/liveOffice.js`](../../src/transport/liveOffice.js) | Polls the reader, adds display names and sends the full list to the store. |
| Chat host, [`scripts/office-chat.mjs`](../../scripts/office-chat.mjs) and [`chat.rs`](../../src-tauri/src/chat.rs) | `send` and `read` for one session, through the Orca CLI. Edge and Tauri versions of the same rules. |
| Names, [`src/transport/agentNames.mjs`](../../src/transport/agentNames.mjs) | Gives each session a name that stays the same while the window is open. |

### Web path

| Module | What it does |
|---|---|
| Hooks, [`public/hooks/`](../../public/hooks) | Run inside Claude Code, Codex and Gemini CLI. Each writes a status file. |
| Antigravity watcher, [`src/server/antigravityWatcher.mjs`](../../src/server/antigravityWatcher.mjs) | Reads Antigravity transcripts and writes status files. It runs only inside the web server or the Vite dev server. |
| Session scan, [`src/server/scanSessions.mjs`](../../src/server/scanSessions.mjs) | `scanAndMerge()` turns the status files of one project into one message. |
| Server, [`server.mjs`](../../server.mjs) | Serves the page, `/api/status`, `/api/event`, `/api/lang` and the live event stream. |
| Web transport, [`src/transport/webStatus.js`](../../src/transport/webStatus.js) | Receives messages by server-sent events, or by polling when those fail. |
| Status intake, [`src/inference/inferStatus.js`](../../src/inference/inferStatus.js) | Cleans, orders and expires messages before they reach the store. |

## Rules that callers depend on

**Characters**

- Only IDs that contain `~` are drawn as running sessions, for example `claude-3f2a~dev`. Plain IDs such as `dev` belong to the decorative roster and stay hidden (`isRunningAgentId` in [`roleInfo.js`](../../src/config/roleInfo.js), used in [`PixelOffice.jsx`](../../src/components/PixelOffice.jsx)).
- An update whose source is `multi-session` is a complete list. The store removes every session it does not contain, so never send a partial list with that source. A character that is crossing a door finishes first (`applyExternalStatus` in [`store.js`](../../src/systems/store.js)).

**Boss**

- The Boss is user input, not an agent. It is never in `agents` or `externalStatus`, and nothing it does changes an agent ([ADR-014](../adr/ADR-014-user-controlled-boss.md)).
- An object in the scene with its own click needs `data-scene-action`, unless it already has `role="button"`. Without it, the same click also walks the Boss there.

**Chat**

- The app never writes a line for a character. A name plate appears only above text that the host returned; everything else is narration ([ADR-015](../adr/ADR-015-sending-messages-to-agents.md)).
- Any unclear answer to a send is `unknown`, never success, and nothing is sent twice.
- `office-chat.mjs` and [`chat.rs`](../../src-tauri/src/chat.rs) must return the same result for the same Orca output. Both read [`cases.json`](../../tests/fixtures/orca-chat/cases.json); change all three together.
- Conversations are kept in memory only. Do not store or log them.
- Tests and scripts must pass their own command runner to `createChat`, so that they cannot reach a real agent.

**Status files**

- They live in `~/.claude/` and are named `office-status.json` or `office-status-<id>.json`.
- `_seq` is the time of the last write in milliseconds. Both readers ignore files whose `_seq` is more than five minutes old.
- Write to a temporary file, then rename it. The desktop reader skips a file it cannot parse and tries again on the next poll.

**Desktop reader**

- Only `working`, `planning`, `running` and `testing` count. Waiting, blocked and finished sessions leave the room (`busy` in [`live-office.mjs`](../../scripts/live-office.mjs)).
- Orca wins per vendor. If Orca lists any session of a vendor, even an idle one, that vendor's main hook sessions are skipped. Their helper agents still appear.
- If Orca fails, times out after five seconds or returns a partial list, only status files count.
- `live-office.mjs` (Edge window) and [`office.rs`](../../src-tauri/src/office.rs) (Tauri) must follow the same rules and return the same JSON. Change both together. Only the Rust reader reuses the last complete Orca list, for less than 15 seconds, when a read fails ([ADR-013](../adr/ADR-013-rust-desktop-reader.md)).
- It returns a vendor, a hashed ID, a status and whether the session can chat. It never returns paths, titles, messages or raw IDs. Only the chat calls return messages, for the one agent the user talks to.

**Web path**

- A file named `office-status-<id>.json` needs `_cwd`, and `_cwd` must be the server's project or a Git worktree of it. Otherwise the scan drops it (`projectMatcher` and `scanAndMerge` in [`scanSessions.mjs`](../../src/server/scanSessions.mjs)).
- Each session is drawn as one character that shows its most urgent agent. Helpers get their own characters.

## Seams

A seam is a place where you can swap behavior without editing the code around it.

| Seam | Interface | Adapters today |
|---|---|---|
| Status file | One JSON file per session in `~/.claude/` | Claude, Codex and Gemini hooks, Antigravity watcher, any other writer |
| Desktop host | `liveReader()` returns `{ mode, agents }` | Edge window (`window.readOfficeSnapshot`), Tauri (`office_snapshot`) |
| Chat host | `chatHost` has `send(session, text)` and `read(session)`, or is `null` | Edge window (`window.officeChat`), Tauri (`chat_send`, `chat_read`), none in the web version |
| Web transport | Raw status messages passed to the intake | Server-sent events, polling |
| Store intake | `applyExternalStatus(updates, meta)` | Desktop transport, web intake |

The desktop reader also merges two sources, Orca and status files, but that merge is written into `snapshot()` and is not a seam yet.

## One session, start to end

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="diagrams/desktop-session-dark.png">
  <img alt="An agent starts working, the desktop transport polls the reader every three seconds, and the character is added. When the agent goes idle, the next list is empty and the character is removed." src="diagrams/desktop-session-light.png" width="900">
</picture>

Interactive version: [desktop-session.html](diagrams/desktop-session.html). Source: [desktop-session.json](diagrams/desktop-session.json).

- The three-second wait starts after the previous read finishes, so a slow Orca call delays the next poll (`trackOffice` in [`liveOffice.js`](../../src/transport/liveOffice.js)).
- While the window is in the tray, the page is hidden and WebView2 slows its timers. Showing the window reads at once.
- The diagram shows the read step once. Every poll reads both sources again.
- If the read fails, the list is empty, the room clears and the window title says `Unavailable`.

## Where to start for common changes

| To change | Start in | Check with |
|---|---|---|
| Which sessions appear on the desktop | [`scripts/live-office.mjs`](../../scripts/live-office.mjs) and [`office.rs`](../../src-tauri/src/office.rs) | `node scripts/live-office.test.mjs` and `cargo test` |
| Which sessions appear on the web | [`src/server/scanSessions.mjs`](../../src/server/scanSessions.mjs) | [`tests/scanSessions.test.js`](../../tests/scanSessions.test.js) |
| A status, role or carried field | [`src/utils/statusContract.mjs`](../../src/utils/statusContract.mjs), then `buildExtEntry` in [`store.js`](../../src/systems/store.js) | [`tests/statusFieldsDriftGuard.test.js`](../../tests/statusFieldsDriftGuard.test.js) |
| Label text | [`src/config/roleInfo.js`](../../src/config/roleInfo.js) | Open the office |
| Character look per vendor | [`Chibi.jsx`](../../src/components/Chibi.jsx), [`CharacterBody.jsx`](../../src/components/CharacterBody.jsx), [`public/skins/`](../../public/skins) | Open the office |
| A language | [`src/utils/languages.json`](../../src/utils/languages.json), a file in [`src/locales/`](../../src/locales), and the texts in [`office-status-hook.js`](../../public/hooks/office-status-hook.js) and [`generic-llm-bridge.js`](../../public/hooks/generic-llm-bridge.js) | [`tests/hookLanguages.test.js`](../../tests/hookLanguages.test.js) for the hooks |
| Display names | [`src/config/agentNames.example.json`](../../src/config/agentNames.example.json) | `npm run build:desktop`, then open the office |
| A server route | [`server.mjs`](../../server.mjs) and [`vite.config.mjs`](../../vite.config.mjs), which repeats the routes for development | `npm test` |
| The desktop windows | [`office-window.mjs`](../../scripts/office-window.mjs), [`main.rs`](../../src-tauri/src/main.rs), [`lifecycle.rs`](../../src-tauri/src/lifecycle.rs) | `node scripts/office-window.mjs --test` and `node scripts/desktop-lifecycle.mjs <exe>` after a build |

## Known limits

- The web path knows only two vendors. Gemini and every other harness are shown as Claude there (`vendorOf` in [`scanSessions.mjs`](../../src/server/scanSessions.mjs), `sanitizeAgent` in [`inferStatus.js`](../../src/inference/inferStatus.js)).
- On the desktop, a status file written by the web server for a webhook or an API call is shown as a session, because the reader does not check what kind of source wrote it.
- The desktop reader always uses `~/.claude/`. It ignores `OFFICE_STATUS_DIR`, which the server and the Codex and Gemini hooks accept.
- A single web session whose source does not end in `-cli`, such as Antigravity or a plain `POST`, keeps a plain ID and is not drawn.
- `npm test` is not green at this commit. Six tests in `tests/scanSessions.test.js` still expect behavior from before the fork, so compare failures before and after your change.
