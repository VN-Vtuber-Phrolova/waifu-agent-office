---
title: "ADR-013 — Tauri Host with a Native Rust Reader"
date: 2026-12-26
status: proposed
applies_to:
  - "src-tauri/**"
  - "scripts/live-office.mjs"
  - "src/transport/liveOffice.js"
lifecycle:
  owner: VN-Vtuber-Phrolova
  review_cadence: on-event
  review_trigger: "the desktop framework, the snapshot format or the reader rules change"
  supersedes: null
  superseded_by: null
---

# ADR-013 — Tauri Host with a Native Rust Reader

Status: Proposed on 2026-12-26. Accepted when the owner merges the implementation.

## Context

The Tauri window started `node.exe` for every poll and ran `scripts/live-office.mjs` as text. Users needed Node installed in one fixed folder, which contradicts the [desktop plan](../specs/desktop/plan.md). The owner wants a light install and application logic in Rust.

## Decision

1. Keep Tauri 2 and the React scene. Logic that touches the machine lives in Rust, starting with `src-tauri/src/office.rs`.
2. The snapshot format does not change, so the UI does not know which reader produced it.
3. A failed or truncated Orca read reuses the last complete one for less than 15 seconds. A complete empty list still clears the office at once.
4. The Edge launcher keeps the JavaScript reader until the Tauri app replaces it.

## Alternatives rejected

| Option | Why not |
|---|---|
| Electron | Ships its own Chromium. |
| Leptos or Dioxus in Tauri | Still uses WebView2, and the UI and simulation would need rewriting. |
| egui, Slint or Bevy | Avoids a webview, but every SVG scene and animation must be rebuilt. |
| Keep starting Node | Needs Node on every machine and starts a process for each poll. |

## Consequences

- Two readers must follow the same rules. A Rust test pins the exact output of the script for one input. A rule change, including [ADR-012](ADR-012-open-harness-identity.md), must update both.
- A finished agent can stay visible for up to 15 seconds, plus one read, while Orca fails.
- Building the app still needs Node and the MSVC tools. Hooks still need Node.
