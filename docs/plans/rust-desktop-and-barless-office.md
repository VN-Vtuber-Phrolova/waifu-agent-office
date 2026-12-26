# Plan: Rust desktop reader and barless office

- **Specs:** [live-office](../specs/live-office.md), [desktop](../specs/desktop/spec.md), [control-bar-reduction](../specs/control-bar-reduction.md)
- **Design:** [barless-office](../design/barless-office.md)
- **ADR:** [ADR-013](../adr/ADR-013-rust-desktop-reader.md)
- **Status:** implemented. This page was written after the code, because the documentation rule reached `dev` while the work was in progress.
- **Classification:** architecture-change

## Steps

| Step | Files | Test |
|---|---|---|
| 1. Port the reader | `src-tauri/src/office.rs`, `main.rs`, `Cargo.toml`, `Cargo.lock` | `cargo test` for the module |
| 2. Replace both bars with one settings button | `src/App.jsx`, `ControlPanel.jsx`, `RunningAgents.jsx`, `ActivityFeed.jsx`, `index.css`, locales | `tests/controlPanel*.test.*`, `tests/activityFeedBounds.test.jsx` |
| 3. Keep agents when a read fails; keep inferred status on unchanged polls | `src/transport/liveOffice.js` | `tests/liveOffice.test.js` |
| 4. Compare commands that contain `;` correctly | `src/inference/idleGapInfer.js` | `tests/idleGapTaskSeparator.test.js` |
| 5. Do not lose edits or revive finished roles in the file bridge | `public/hooks/generic-llm-bridge.js` | `tests/genericLlmBridgeLifecycle.test.js` |
| 6. Cache only content-hashed files forever | `server.mjs` | `tests/staticCacheHeaders.test.js` |

## Risks

- The two readers can drift apart. See ADR-013.
- Past 15 seconds of Orca failure, the reader still returns `Hooks only` and characters can disappear.

## Rollback

Revert the pull request. No stored data or file format changes.

## Not included

Installer, tray, WebP skins, Rust hooks, Boss mode (#14) and 3D mode (#15).
