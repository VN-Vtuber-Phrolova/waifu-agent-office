# Desktop migration plan

[Acceptance criteria](spec.md) · Proposed architecture for review · No dependencies installed by this PR.

## Decision

Use [Tauri 2](https://v2.tauri.app/concept/architecture/) with a Rust host and the Windows system WebView2. Bundle Vite output locally. Keep React, Zustand and SVG components, introduce TypeScript at the transport boundary and convert JSX incrementally. This preserves rendering and keyboard handling. It also means the UI remains web technology inside a desktop window. A pure Rust renderer would require rebuilding the office and its animations.

No Electron or Node sidecar. Node remains a build tool. Inventory external hook runtime requirements separately. Before adding packages, pin exact versions, review Rust and npm transitive licenses, WebView2 redistribution conditions and installer tooling. Record the results with the lockfiles.

## Independent PRs in order

1. **Freeze the contract.** Inventory server.mjs, vite.config.mjs, bin/cli.js and current consumers in src. Capture synthetic fixtures for /api/status, /api/status/stream, /api/event, /api/lang and /api/health. Include invalid payloads, expiry, concurrent writers, duplicate IDs and Windows paths. Record baseline Windows test failures and isolate them before using CI as a gate.
2. **Separate transport.** Introduce src/transport/office.ts with snapshot, subscribe, setLanguage and connection state. Keep HTTP/SSE in a web adapter. Inject a fake adapter into the existing store. Prove browser behavior and subscription cleanup with fixture tests.
3. **Desktop prototype.** Add src-tauri with a local-only window, scoped permissions and a desktop adapter. Test bundled /skins paths, SVG clipping, high DPI, keyboard focus and reduced motion on an offline Windows VM. Ship no public installer yet. Stop if a basic packaged build cannot render the same scenes.
4. **Rust data path.** Implement session scanning, normalization, expiry and event ordering in src-tauri/src. Subscribe before snapshot, buffer deltas, discard revisions at or below the snapshot and resync on gaps. Reconcile on resume and watcher errors. Compare Rust output against step 1 fixtures. Keep HTTP compatibility opt-in with authenticated producers and migration instructions. Ensure one writer per status source.
5. **Desktop lifecycle.** Add tray, single instance, hide/restore, explicit quit, settings import and recovery. Pause decorative clocks while hidden while keeping agent state current. Test missing monitors, corrupt files and concurrent launches.
6. **Packaging and acceptance.** Follow the [Windows installer guide](https://v2.tauri.app/distribute/windows-installer/). Test an NSIS installer, WebView2 detection, clean install, upgrade, uninstall and rollback. Record startup, CPU and memory on the same reference machine. Publish only after signing and the spec checks pass.

## Rollback

Keep the web adapter, CLI and server releasable through desktop acceptance. On a failed pilot, quit desktop, restore the previous settings backup and restart the web version against the original session files. Verify identical live counts. Retiring web distribution is a separate owner decision.
