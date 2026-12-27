# Plan: tray, single instance and window restore

- **Spec:** [desktop](../specs/desktop/spec.md), scenario 3
- **Design:** [desktop-tray](../design/desktop-tray.md)
- **ADR:** none. It follows step 5 of the accepted [desktop plan](../specs/desktop/plan.md) and stays inside `src-tauri`.
- **Issue:** follow-up named in #6. #6 itself was delivered by PR #7.
- **Classification:** feature
- **Status:** implemented

## Goal

Closing the window keeps the office in the tray. Opening the app again, or choosing Open, brings the same window back with current agents.

## Acceptance criteria

- AC1: The first close explains that the office keeps running in the tray, then hides the window. Later closes hide it at once.
- AC2: A second launch, a click on the tray icon, or Open in its menu shows the same window. There is never a second office process.
- AC3: Quit in the tray menu ends the process.
- AC4: If the tray icon cannot be created, closing the window quits. If Windows only delays the icon, a second launch still shows the window.
- AC4b: Closing the window right after it appears behaves like any other close.
- AC5: Position, size and maximized state survive a restart. A window saved on a monitor that is gone opens where Windows places it. An app quit while hidden opens visible.
- AC6: While the window is hidden the page reports itself hidden, so its decorative clocks stop. On restore the agents are read at once, not at the next poll.

## Steps

| Step | Files | Check |
|---|---|---|
| 1. Add the plugins, pinned | `src-tauri/Cargo.toml`, `Cargo.lock` | `cargo build --locked` |
| 2. Tray, close, second launch, window state | `src-tauri/src/lifecycle.rs` (new), `main.rs`, `tauri.conf.json` | `cargo test`, then the lifecycle check |
| 3. Read at once when the page becomes visible | `src/transport/liveOffice.js` | `tests/liveOffice.test.js` |
| 4. Check the real executable | `scripts/desktop-lifecycle.mjs` (new) | Run by hand; adding it to CI is a separate change |
| 5. Documents | `src-tauri/README.md`, `docs/architecture/overview.md`, `docs/README.md`, `docs/specs/desktop/spec.md`, `CHANGELOG.md` | Links resolve |

## Decisions

- Use the official Tauri plugins for single instance, window state and the message box. The alternative was our own Win32 calls, which need `unsafe` code for the same result.
- Leave visibility out of the saved window state. The plugin saves it by default, so quitting from the tray would make the next launch invisible.
- Hide the WebView2 page together with the window. Hiding only the window left the page `visible` in a test build, with its clocks running.
- Create the window hidden and show it after setup. While WebView2 starts, a visible window can be closed before Tauri delivers events: 8 of 10 early closes ended the app.
- Do not ask Windows for the icon's position to find out if a tray exists. That call stalled a close.
- Save the window state on every hide too. An app that lives in the tray is often ended by a Windows shutdown, not by Quit.

## Risks

| Risk | Answer |
|---|---|
| People think the app closed | The first close explains it |
| Chromium slows timers in a hidden page to one poll a minute | Wanted: less CPU. AC6 reads at once on restore |
| A plugin raises the minimum Rust version | Recorded in `Cargo.toml` and the README |

## Rollback

Revert the pull request. The app then ignores the two small files it left in its own app data folder.

## Not included

Settings import and recovery (the rest of step 5), the installer (step 6, needs the owner's signing decision), start with Windows, HTTP compatibility.
