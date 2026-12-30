---
title: "ADR-016 — Fetch Only the Selected Language"
date: 2026-12-30
status: proposed
applies_to:
  - "src/i18n.js"
  - "src/locales/**"
  - "src/utils/languages.json"
  - "src/main.jsx"
lifecycle:
  owner: VN-Vtuber-Phrolova
  review_cadence: on-event
  review_trigger: "The build starts to split code, the office must run from a file:// address, or English stops being the fallback"
  supersedes: null
  superseded_by: null
---

# ADR-016 — Fetch Only the Selected Language

Status: Proposed on 2026-12-30. Accepted when the owner merges the implementation.

## Context

All languages were part of the single JavaScript bundle. On 2026-12-30 it had 598,318 bytes with a limit of 602,066. A Vietnamese file needs about 40 KB, and more languages are planned (#19). The build puts everything in one script on purpose (`codeSplitting: false`).

## Decision

1. `src/utils/languages.json` is the one list of languages. The app, server, dev server and CLI read it. It is in `src/utils` because the Docker image already contains that folder.
2. English stays in the bundle as the fallback. Every other `src/locales/<code>.json` becomes a separate file in the build and is fetched from the same origin when it is needed.
3. The first render waits for the selected language. If the file does not load, the app shows English. When a later change fails, the app keeps the language it shows.
4. Hooks keep their own texts. `setup` copies the hook file alone, so it cannot read the list. A test compares the two.

## Alternatives rejected

- **Raise the bundle limit.** Every user would download every language, and each new one would raise it again.
- **Dynamic `import()`.** It needs code splitting, which the build turns off, and the budget counts every JavaScript file.
- **Files in `public/`.** The desktop build does not copy that folder as a whole, and the names would have no content hash.

## Consequences

- `setLocale` is asynchronous. Tests that use another language wait for it.
- A language other than English needs one more request at the start. In the desktop app the file comes from the binary, so it works offline.
- Adding a language to the app needs one file and one list entry, plus texts in two hooks.
