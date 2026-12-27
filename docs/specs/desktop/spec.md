# Desktop office v1 — proposed specification

Target Windows 11 x64 first. An operator installs the office, opens it from Start and monitors local agents without launching a browser, terminal or Node server. Keep the existing web distribution available during migration. No Electron, cloud service, account or telemetry.

## Acceptance scenarios

1. On a clean machine with WebView2 available, install as a standard user. Disconnect the network and launch. Bundled React, SVG, fonts and skins render locally. With no agents, clearly label the preview and show zero live agents. Preview actions never write agent status.
2. On first launch select project folders explicitly. Until then show the preview and scan nothing. Remember approved roots locally and allow removal. Start Claude and Codex sessions in two selected projects. Show both within two seconds of a valid update. Preserve session identity, project filtering, role grouping, pause, language, keyboard controls and reduced motion. Use (project ID, session slug) as identity. Exclude unselected roots and never claim an unscoped file for multiple projects. Reject stale updates. A stopped session must not remove its peers.
3. Close hides the window to the tray after a first-use explanation. A second launch or tray Open restores the same window. Quit stops watchers, releases the port and exits. After sleep or restart, reconcile the current snapshot before displaying live counts. Restore window bounds on a connected monitor.
4. Existing file-based producers continue working. A user can explicitly enable HTTP compatibility on loopback port 5174. Show port conflicts and offer retry or file-only mode. Never terminate another process. Document setup for existing hooks that require Node separately.
5. Persist settings in per-user app data using atomic replacement. Offer explicit settings import via a versioned export from the web UI. Validate before replacing, back up first and recover from corrupt settings. Never import secrets or copy session transcripts. Uninstall leaves agent-owned files untouched.

## Progress

Scenario 3 is implemented, see [the plan](../../plans/desktop-tray-lifecycle.md), except for these parts. After sleep, a window that stayed open can show the old agents until the next poll, at most three seconds plus one read. There is no port to release, because HTTP compatibility does not exist yet. Restoring on a disconnected monitor relies on the window-state plugin and was not tested.

The installer exists, see [its plan](../../plans/desktop-installer.md). A first install needs a network only when WebView2 is missing. Not done from the release checks below: the performance targets, 150% DPI and a clean machine.

## Boundaries and release checks

Rust owns filesystem access, session normalization, lifecycle and optional HTTP. The UI receives sanitized snapshots and events through narrowly scoped IPC. No arbitrary path, shell or remote navigation capability. Treat labels as text. Keep compatibility writes authenticated, bound request sizes and reject untrusted origins. Redact local paths and payloads from logs.

Proposed targets on a documented reference PC: usable within 3 seconds of warm launch, under 2% average total CPU during five minutes hidden, no duplicate agents or accumulating timers after 20 hide/restore cycles. Measure the entire process tree. Test 100% and 150% DPI, offline startup, port conflict, malformed input and upgrade rollback.

Exception to the read-only boundary: the user can send a message to a running agent and read its reply, as specified in [office-chat](../office-chat.md) and [ADR-015](../../adr/ADR-015-sending-messages-to-agents.md) (proposed).

Out of scope: starting, stopping or approving agents, LAN sharing, automatic updates and macOS/Linux packaging. Confirm installer signing identity and whether first installation must also work offline before distribution.
