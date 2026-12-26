---
doc_state: snapshot
title: Code review and improvement list
date: 2026-12-26
scope: full-repo at 7549e44
---

# Code review and improvement list (2026-12-26)

Snapshot of commit `7549e44`. Nothing listed here is fixed by the pull request that adds this file, except the CI trigger noted under F2.

## Summary
1. **Web view draws nothing** when the only source is a webhook, a `POST /api/status`, the generic bridge or Antigravity: the data is accepted, the room stays on the preview.
2. **Tests are red and nothing runs them**: 53 failed / 3140 passed; commit f7f0728 deleted `ci.yml`, `security.yml` and `sim-soak.yml`; the remaining Windows workflow runs no unit tests.
3. **Harness identity is binary**: web labels every non-Codex harness "Claude", and both views only have Claude and Codex art. Fix this before adding Muse, DeepSeek or Cline.
4. Desktop path: phantom "file-watcher"/"webhook" characters, settings lost on every launch, and two different file contracts for desktop and web.
5. Dependencies are fine (`npm audit` 0, Tauri crates current). No new security hole found in `server.mjs`, the Tauri command or file reading.

## Findings (ordered by value)

### F1. Web never draws agents with bare role ids (high, S)
- **Where:** `src/config/roleInfo.js:24` (`isRunningAgentId = id.includes('~')`), `src/components/PixelOffice.jsx:888-894`, `ControlPanel.jsx:103`, `NarrowRoster.jsx:178,217`, `src/server/scanSessions.mjs:328`.
- **Scenario:** CI calls `POST /api/event {"event":"build-failed"}`, or the only session is Antigravity, or `generic-llm-bridge.js` posts (`public/hooks/generic-llm-bridge.js:129`). A single status file whose `source` does not end in `-cli` passes through with role `ops`/`dev`, without `~`, so every component filters it out. The postMessage and URL-hash channels also use bare ids (from reading the code). The lobby preview keeps playing as if nobody is working.
- **Reproduced** with `scanAndMerge` on synthetic files:
  ```
  post-generic   source=cline ids=["dev"] ON SCREEN=0
  webhook        source=webhook ids=["dev"] ON SCREEN=0
  antigravity    source=antigravity ids=["dev"] ON SCREEN=0
  gemini         source=multi-session ids=["gemini-x~dev"] ON SCREEN=1
  claude         source=multi-session ids=["main~dev"] ON SCREEN=1
  ```
- **Refutation tried:** no other render path for bare ids; `tests/narrowRosterOrder.test.jsx` fails with "expected +0 to be 8" for the same reason. A second live session turns the merge path on and hides the bug, which is why it is easy to miss.
- **Fix:** treat "has a non-idle `externalStatus` entry" as running instead of testing for `~` (or give every channel a composite id).

### F2. 53 failing tests, and the CI that ran them was removed (high, M)
- **Where:** `.github/workflows/desktop.yml:5,19-22`; deleted in f7f0728: `ci.yml` (vitest, render/pack/docker smoke, bundle budget), `security.yml` (Semgrep, TruffleHog, npm audit), `sim-soak.yml`.
- **Scenario:** any regression in scanner, server, hooks or store merges green.
- **Output** (`npx vitest run`, Windows, Node 24.22.1; run a second time with the JSON reporter to group failures):
  ```
   Test Files  20 failed | 171 passed (191)
        Tests  53 failed | 3140 passed | 59 skipped (3252)
  ```
  | Cause | Tests | Files |
  |---|---|---|
  | `CharacterBody` always draws chibi (`CharacterBody.jsx:73-76`) | 21 | characterBody 15, seatedAtDesk 5, pixelStateMatrix 1 |
  | Scanner rewrites roles to `slug~dev`, `-cli` single session merged, `helpers=[]` (`scanSessions.mjs:328,369,447`) | 16 | scanSessions 6, googleAdapters 5, codexNativeHook 4, projectRoot 1 |
  | `~`-only filter (F1) | 8 | narrowRosterOrder 6, nowTick 1, controlPanelPresenceRail 1 |
  | New palette colours/literals | 4 | officePalette 3, offHoursScene 1 |
  | `App` now renders `RunningAgents`, store mock is not callable | 1 | cozyKeyboardIsolation |
  | Not root-caused; the fork did not change that code (maybe Windows-specific) | 3 | antigravityWatcher 2, viteDevServerParity 1 |

  The cause column comes from the assertions plus `git diff e6b05b8 HEAD`; the upstream commit was not re-run.
- **Also:** 4 suites could not run without `dist/` (serverTransportE2E, serverProjectRootE2E, serverCrashHardening, sseClientCap). `scripts/live-office.test.mjs` is collected by vitest and fails with "No test suite found" (run by node it passes: `Snapshot checks passed` / `Name checks passed`).
- **Gaps in the remaining workflow:** no `vitest`, no `live-office.test.mjs`, no `office-window.mjs --test`; no run on push. The `paths` filter also omitted `scripts/live-office.mjs`, which is compiled into the exe (`src-tauri/src/main.rs:18`); that is fixed together with this report, and `live-office.test.mjs` now runs there. `desktop-smoke.mjs` waits for the preview lobby, which only renders when there is no live reader (`PixelOffice.jsx:1447`); the Tauri app always has one (`liveOffice.js:6-9`), so the shipped live path and the `invoke` call are untested.
- **Fix:** restore a `test` job (`npm ci`, `npm run build`, `npm test`) that runs only when code changes, and secret scanning; exclude `scripts/**` from vitest; then update or delete tests per intended behaviour. Some failures may be real regressions (helpers are now emptied in multi-session mode), so decide one by one.

### F3. Harness identity collapses to Claude/Codex (high, M)
- **Where:** `scanSessions.mjs:134-136`, `src/inference/inferStatus.js:99`, `src/config/roleInfo.js:19`, `src/components/CharacterBody.jsx:31`, `Chibi.jsx:26`, `RunningAgents.jsx:21`.
- **Scenario:** a Gemini or Cline session on web is titled "Claude · Developer". On desktop the title says "Casey · cline" but the character is Claude's art and colour.
- **Fix:** one harness registry (id, aliases, label, colour, sprite set, neutral fallback) and pass the vendor string through. A new skin currently needs `<id>.png`, `<id>-coding.png`, `<id>-motion.png`, a row in the shared `conversation.png` atlas (`Conversation.jsx:17-20`), eye coordinates (`ChibiMotion.jsx:9-12`) and floor offsets (`ChibiSprites.jsx:21-24`); allow a harness to have none.

### F4. Desktop and web accept different status files (medium, M)
- **Where:** `scripts/live-office.mjs:9,40,43` vs `scanSessions.mjs:24,348`, `inferStatus.js:90-91`; README "Connect another harness".
- **Scenario:** a harness follows the README example (`agents:[{status:"working"}]`, no `role`, no `_cwd`). Desktop shows it; web drops it because a role is mandatory. An id containing `.` matches the desktop regex but not the web one. `OFFICE_STATUS_DIR` moves web, Gemini and Codex files, but desktop still reads `~/.claude`. Desktop ignores `thinking`, `blocked`, `awaiting-approval`.
- **Fix:** one normaliser used by both and one documented schema. Constraint: `main.rs:17-20` runs `live-office.mjs` through `node --eval`, so it must stay free of relative imports (or add a bundling step) before it can share a registry.

### F5. Phantom characters named after non-harness sources (medium, S)
- **Where:** `scripts/live-office.mjs:29-31`; `vite.config.mjs` writes `source:'file-watcher'` to `~/.claude/office-status.json`.
- **Scenario:** Office Live is open while `npm run dev` runs; editing a file adds a character called "file-watcher". A webhook or POST adds "webhook"/"api".
- **Reproduced:** `file-watcher -> ['file-watcher']`, `webhook -> ['webhook']`, `api -> ['api']`.
- **Fix:** skip those source values in `snapshot()`.

### F6. Office-Live forgets all settings on every launch (medium, S)
- **Where:** `scripts/office-window.mjs:7` (`launchPersistentContext('')` = temporary profile).
- **Scenario:** language, theme, pet, sound, dismissed welcome card and daily counts reset each time.
- **Fix:** a fixed profile directory under `%LOCALAPPDATA%\waifu-agent-office`; keep the temporary one for `--test`.

### F7. One slow or failed Orca call empties the room (medium, S)
- **Where:** `scripts/live-office.mjs:56-58`, `src/transport/liveOffice.js:18-19`.
- **Scenario:** `orca agent list` exceeds 5 s once; all Orca-only sessions disappear and respawn on the next poll. **Measured on 2026-12-26** with Orca 1.4.316 and three working agents on a busy PC: 2 of 20 sequential reads passed the 5 s limit and returned `Hooks only 0`. Typical reads took 0.7 to 1.3 s. In the same way `node scripts/office-window.mjs --test` can pass with `0 expected, 0 characters`, so it should require at least one agent or say that it checked nothing.
- **Fix:** keep the last complete Orca snapshot for one or two failed polls, marked as stale.

### F8. Features silently broken by the chibi swap (medium, S-M)
- Classic/Pixel setting does nothing to characters: `ControlPanel.jsx:492` still offers it, `CharacterBody.jsx:73-76` ignores `appearance`; the pixel pack is still preloaded when selected (`characterAppearance.js:236`) and copied into the exe (`build-desktop.mjs:6`).
- "Boss Walk-by": everyone rushes to their desk (`officeLife.js:595`) but the boss is never drawn (`PixelOffice.jsx:1455`; `WalkingBoss` at `:404` has no caller).
- **Fix:** remove the toggle, the event and the pack, or wire them back.

### F9. Fragile environment assumptions in the desktop reader (low, S)
- `src-tauri/src/main.rs:7-8`: Node only at `%ProgramFiles%\nodejs\node.exe`; nvm, fnm, Volta or per-user installs get an empty room titled "Unavailable" with no reason (path is documented in the README, the silence is the problem).
- `scripts/live-office.mjs:55`: `join(process.env.LOCALAPPDATA, ...)` throws off Windows, so the hooks-only fallback never runs.
- **Fix:** fall back to `node` on PATH, show the error text, guard `LOCALAPPDATA`.

### F10. Large unattributed art (low, S)
- `public/skins/*.png`: 7 files, 16.5 MB, 1.8-2.9 MB each, drawn about 40 px tall, embedded in the exe and web build. `pixel-v1` has `PROVENANCE.md`; `skins` has none, in an MIT repo.
- **Fix:** downscale or convert to WebP; add provenance.

### F11. Packaging still points upstream (low, S)
- `package.json:2,46,51-54`: name `agent-virtual-office`, author and URLs of KbWen. `npx agent-virtual-office` installs upstream, not this fork.
- `package.json:83`: the `esbuild` override is inert (no esbuild in the lockfile).
- `package.json:79`: `playwright` is a devDependency but `Office-Live.cmd` needs it at run time.
- **Fix:** rename, set `"private": true`, drop the override.

### F12. UI strings bypass i18n (low, M)
- `roleInfo.js:2-11`, `RunningAgents.jsx:16-17`, `ChibiLobby.jsx:6-10` are Vietnamese only; `src/locales` has `en` and `zh-TW`, so pressing L gives a mixed UI. Fix: add a `vi` locale and move the strings.

### F13. With `--host`, status is readable without the token (low, S, inherited)
- `server.mjs:378-389` and the SSE route `server.mjs:631-664` never call `isAuthorized`; labels contain file names and shell commands, so anyone on the LAN can read them. Writes are protected when a token is set and there is a warning when it is not (`server.mjs:712-715`). Fix: optional read auth, or say so in the warning.

### F14. Stale desktop README (low, S)
- `src-tauri/README.md:3` says the app does not read live sessions; `main.rs:3-30` does.

### F15. Desktop labels turn into "Claude · Developer" about every 50 seconds (medium, S)
- **Where:** `src/inference/idleGapInfer.js:52-60`, `buildExtEntry` in `src/systems/store.js:452-477`. Found by the architecture pass, not by the main review.
- **Scenario:** the store erases every field an update leaves out. The idle-gap module copies a fixed list of fields that lacks `displayName`, `vendor`, `duty` and `isSub`. The desktop reader sends no task, so the 45-second silence rule always fires.
- **Reproduced** with the real store and idle-gap module, time scaled 1:30: "Casey · Codex", then "Claude · Developer", then "Casey · Codex" at the next poll.
- **Fix:** add a store action that changes only the status, and skip this inference on the desktop path.

**Documented behaviour, not defects** (`docs/specs/live-office.md:14-15`, README): a standalone session is hidden when Orca reports the same vendor, even if that Orca session is idle (reproduced: 0 characters); blocked and awaiting-approval sessions leave the desktop room. The second hides the sessions that most need attention; worth revisiting in the next spec.

**Security, checked with no finding:** `server.mjs` Host/Origin/token/rate-limit/body-size/path-traversal guards (unchanged by the fork); the Tauri command takes no arguments, uses fixed paths, strips `NODE_OPTIONS`, under a strict CSP; the desktop reader skips non-files and files over 1 MB and exposes only a sanitised vendor and hashed ids; the launcher route blocks other origins and checks the resolved path.

## Dependencies
`npm outdated`:
```
Package               Current  Wanted  Latest
@tailwindcss/vite       4.3.3   4.3.5   4.3.5
@vitejs/plugin-react    6.0.5   6.4.0   6.4.0
playwright             1.62.1  1.66.1  1.66.1
react                  19.2.8  19.3.1  19.3.1
react-dom              19.2.8  19.3.1  19.3.1
tailwindcss             4.3.3   4.3.5   4.3.5
vite                    8.2.6   8.2.6   8.4.6
vitest                 4.1.12  4.1.12   5.1.2
zustand                5.0.15   5.1.1   5.1.1
```
`npm audit`: `found 0 vulnerabilities`
- **Worth it, after F2 is green:** the patch/minor batch (tailwind, plugin-react, react, zustand, playwright).
- **Not now:** vitest 5 (major, suite already red). Vite 8.4 needs the `~8.2.6` pin lifted on purpose; audit is clean, so no urgency.
- **Cargo:** `tauri =2.13.1` and `tauri-build =2.8.1` are the newest stable releases on index.crates.io (both need Rust 1.92). Nothing to upgrade.

## How it runs
- **Desktop (Edge):** `Office-Live.cmd` → `scripts/office-window.mjs` (serves `src-tauri/dist` by request interception, `/live` → `readOffice()`) → `window.readOfficeSnapshot`.
- **Desktop (Tauri):** `main.rs` `office_snapshot` → `node --eval` of `live-office.mjs` → `invoke`.
- **Then:** `liveOffice.js` `trackOffice` polls every 3 s → `store.applyExternalStatus` → `PixelOffice` → `AgentCharacter` → `CharacterBody` → `ChibiMotion`. Sources: `orca agent list --json` (any `agent` name) plus `~/.claude/office-status*.json` (any `source`).
- **Web:** `npm run dev` (`vite.config.mjs`) or `server.mjs` (also `bin/cli.js`) → hooks / POST / Antigravity watcher write status files → `scanAndMerge` → `/api/status` + SSE → `webStatus.js` → `inferStatus.js` → `routeExternalAgents` → store. Only `codex-cli` is recognised as Codex; everything else renders as Claude.

## Harness / vendor hard-coding
| Location (file:line) | What is fixed |
|---|---|
| `src/server/scanSessions.mjs:135,305` | `codex-cli` else claude; bare-file dedup only for `claude-cli` |
| `src/inference/inferStatus.js:99,239,562` | vendor whitelist codex/claude; `HOOK_ORIGIN`; single-file snapshot sources |
| `public/bridge.js:46,58-60` | `HOOK_ORIGIN` copy; codex/claude/antigravity detection |
| `public/bridge.html:98-123` | per-harness setup cards |
| `src/systems/platformDetect.js:25-48,67-100` | platform ids and configs: claude-cli, claude-desktop, codex-app, codex-cli, antigravity |
| `src/config/roleInfo.js:16,19` | display names Codex/Claude |
| `src/App.jsx:72-73` | header pills "Claude Code", "Codex" |
| `src/components/CharacterBody.jsx:31` | art vendor codex else claude |
| `src/components/Chibi.jsx:5-6,26,34,52` | palettes and hair/accessory per two vendors |
| `src/components/ChibiLobby.jsx:18,46` | preview cast Claude + Codex |
| `src/components/ChibiMotion.jsx:10-11,17`, `ChibiSprites.jsx:22-23,29,60`, `ChibiScenes.jsx:38`, `Conversation.jsx:13` | per-vendor sprite geometry, colours, timing |
| `src/components/ChibiMotion.css:2-3,8`, `ChibiScenes.css:5,16` | `.chibi-claude/.chibi-codex`, `.puppet-codex` |
| `src/components/RunningAgents.jsx:13,21` | default `claude`; pill colour |
| `src/locales/en.json:298-302,311` (same keys in `zh-TW.json`) | platform names and description |
| `src/server/antigravityWatcher.mjs:171,189,208,254` | `~/.gemini/antigravity`, `antigravity` source and file name |
| `server.mjs:86,105,458`; `vite.config.mjs:37,220,532,849` | `~/.claude` status and lang paths; Antigravity watcher start |
| `scripts/live-office.mjs:40,55` | `~/.claude`; Orca executable path |
| `public/hooks/office-status-hook.js:367,1590,1644,1707,1731,1984`, `office-status-hook.sh:22,225`, `hooks-config.json:2` | Claude producer |
| `public/hooks/office-status-codex.js:135,172,186`, `office-status-codex-hook.js:223` | Codex producer |
| `public/hooks/office-status-gemini.js:266,286-287` | Gemini producer |
| `public/hooks/generic-llm-bridge.js:155-171,221-239` | yields to `claude-cli` only |
| `bin/cli.js:55,228-230,232-266,568,790,951,1086` | per-harness setup/uninstall for Claude, Codex, Gemini |
| `index.html:7,13,20`; `package.json:4,33-38` | marketing text and keywords |

## Unused or fork-irrelevant files
Grep scope: `src scripts tests .github package.json docs public bin server.mjs vite.config.mjs`.

| File | Proof | Advice |
|---|---|---|
| `scripts/deploy_brain.sh`, `.ps1`, `.cmd` | `git grep "scripts/deploy_brain"` over the whole repo: no hits. `.agentcortex/bin/validate.sh:31-39` and `.agentcortex-manifest:215-217` use `installers/`. `scripts/deploy_brain.sh:5` points to `scripts/agentcortex/`, which does not exist | delete |
| `scripts/door-contention-check.mjs`, `pixel-appearance-verify.mjs` | `git grep -F <name>`: no hits | manual tools; delete or document |
| `scripts/visitor-route-verify.mjs`, `capture-office-lore-preview.mjs` | only a dated review / one spec mention them | same |
| `output/playwright/*.png` (3) | `git grep` for each file name: no hits | delete |
| `WalkingBoss` (`PixelOffice.jsx:404`) | `git grep "<WalkingBoss"`: no hits | see F8 |
| `PixelBody` + `public/assets/characters/pixel-v1/` | `git grep "<PixelBody"`: only `tests/characterBody.test.jsx` | see F8 |
| `src/utils/normalizePost.js` | imported only by tests (`git grep "utils/normalizePost.js'"`); runtime uses `.mjs` | keep (test shim) |
| `Dockerfile`, `docker-compose.yml`, `docs/deployment/` | web-only; the fork ships the Windows view (judgement, not a grep) | keep only if web stays supported |

## Not checked
- No web build, no `cargo build` (cargo is not installed), no `cargo audit`, no run of the Tauri window. The desktop build, `live-office.test.mjs`, `desktop-smoke.mjs` and `office-window.mjs --test` were run separately and passed.
- The webview behaviour in F8 comes from code reading.
- Possible unhandled rejection when the launcher window closes during a `/live` request (`office-window.mjs:22`): not verified, not counted.
- Hook installers (`bin/cli.js`) and the Claude/Codex/Gemini hook internals were only skimmed.
