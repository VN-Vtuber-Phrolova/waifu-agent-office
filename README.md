# Waifu Agent Office

**English** · [Tiếng Việt](README.vi.md)

See which coding agents are working without switching between terminals. Office Live gives each active session a character, a name and a spot in the room. Click a character to inspect it. When the last session finishes, the room clears.

![Office Live showing Casey on Claude and Blair and Drew on Codex](docs/design/office-live.png)

*Windows desktop view with three simulated sessions. The two Codex sessions have different names so you can follow them as they move.*

## Open Office Live on Windows

You need [Node.js](https://nodejs.org/) 22 or newer, npm and Microsoft Edge. Open PowerShell in the root of this checkout. Use this fork’s launcher to get the desktop roster.

```powershell
npm.cmd ci
npm.cmd run build:desktop
.\Office-Live.cmd
```

The launcher opens a separate Edge window. It uses the bundled interface and needs no local HTTP server. On later runs, double-click **Office-Live.cmd**. Close the window to stop monitoring.

**Try it.** Start a task in Orca, then watch the count above the room. If the welcome card appears, select **Got it!**. Click the new character to open its inspector. Press **Space** to pause or resume the animation. Your agent keeps working.

## How to read the count

Office checks again three seconds after each update. It counts sessions marked `working`, `planning`, `running` or `testing`. Waiting, idle and finished sessions leave the room. A terminal can stay open after its character disappears.

| Window title | What to check |
| --- | --- |
| `Orca + hooks` | Orca returned a complete list. Compare the active sessions with `orca agent list --json`. |
| `Hooks only` | Orca was unavailable or its list was incomplete. Check that Orca is running and that the CLI exists at `%LOCALAPPDATA%\Programs\orca\resources\bin\orca.exe`. |
| `Unavailable` | Office could not read the snapshot. Run `node scripts/office-window.mjs` from PowerShell to check for launch errors. |

**Missing a session?** When Orca reports a provider, Office skips top-level hook sessions from that provider to avoid duplicates. For example, an independent Codex session can be hidden while Orca lists another Codex session. Helpers with distinct IDs are counted separately.

## Connect another harness

Have the harness write one JSON file per session to `%USERPROFILE%\.claude\office-status-<id>.json`. Use a stable ID and set `_seq` to the current Unix time in milliseconds on every write. This JavaScript example builds the payload.

```js
const status = {
  source: "my-harness",
  sessionId: "worker-01",
  _seq: Date.now(),
  agents: [{ status: "working" }]
}
```

Refresh the file at least once a minute while working. Write `idle` with a fresh timestamp when the task ends. Office ignores files after five minutes without an update. Each file represents one main session. See the [reader](scripts/live-office.mjs) for helper handling.

## Choose your own names

Office picks names at random and keeps them stable across updates in the same window. If all names are in use, it adds numbers such as **Alex 2**. These names only appear in Office.

Copy the [example list](src/config/agentNames.example.json) once, then edit the local JSON array and rebuild.

```powershell
if (!(Test-Path src/config/agentNames.local.json)) {
  Copy-Item src/config/agentNames.example.json src/config/agentNames.local.json
}
notepad src/config/agentNames.local.json
npm.cmd run build:desktop
.\Office-Live.cmd
```

**Before sharing a build**, use a clean checkout. Git ignores the local list, but the desktop build embeds its contents.

## Development

- **Web interface** — Run `npm.cmd run dev` and open the URL printed by Vite. For the Orca roster, use the Windows launcher above.
- **Native Windows build** — With Rust and the Tauri Windows prerequisites installed, run `npm.cmd run build:desktop`, then `cargo build --locked --manifest-path src-tauri/Cargo.toml`. The native reader expects Node at `%ProgramFiles%\nodejs\node.exe`.
- **Before a pull request** — Build the desktop interface, then run the checks below. The Edge test compares the displayed characters with the snapshot and checks that an empty update clears the room.

```powershell
node scripts/live-office.test.mjs
node scripts/desktop-smoke.mjs
node scripts/office-window.mjs --test
```

[Desktop design and limitations](docs/specs/live-office.md) · [Contributor instructions](AGENTS.md) · [Changelog](CHANGELOG.md)

Based on [KbWen/agent-virtual-office](https://github.com/KbWen/agent-virtual-office/tree/e6b05b82). This fork adds the sky theme, chibi characters, Vietnamese role labels and the live desktop roster. [MIT license](LICENSE).
