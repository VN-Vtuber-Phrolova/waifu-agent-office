---
status: draft
title: "Choose the app language in the settings panel"
created: 2026-12-30
---

# Spec: language setting

- **Status:** Draft
- **Issue:** #21, with the parts of #20 and #23 it needs
- **Plan:** [language-setting](../plans/language-setting.md)
- **Design:** [language-setting](../design/language-setting.md)
- **ADR:** [ADR-016](../adr/ADR-016-fetch-one-language-file.md)

## Goal

Choose the language of the whole app in the settings panel. The first version offers Vietnamese and English.

## Acceptance criteria

- AC1: The settings panel has a **Language** setting with Automatic, Tiếng Việt and English, by native name. It replaces the `EN`/`ZH` button.
- AC2: Automatic is the default. It takes the first offered language the browser asks for, for example `vi-VN` to `vi`, and falls back to English.
- AC3: A choice changes the whole app at once, without a restart. `<html lang>` matches the language on screen.
- AC4: The choice survives a restart in the web and desktop versions. If storage is blocked, it lasts for the session.
- AC5: Someone who already chose `en` or `zh-TW` keeps that choice. Traditional Chinese is listed only for someone who has it.
- AC6: It works by mouse, keyboard and screen reader. Keys pressed in the setting do not trigger office shortcuts.
- AC7: `L` switches to the next listed language and saves it. It never selects Automatic. Help says so.
- AC8: Every English string has a Vietnamese one with the same placeholders. A missing string shows in English. A test reports missing keys and fails on unknown keys and lost placeholders.
- AC9: Role names, duties and preview scenes follow the language. They were Vietnamese in every language.
- AC10: The server, the CLI (`--lang=vi`) and the hooks accept every language in the list. Hook labels have Vietnamese texts.
- AC11: If a language file does not load, the app stays usable in the language it already shows.
- AC12: The JavaScript stays inside `scripts/bundle-budget.json` without a new baseline.

## Speech bubbles

Vietnamese bubbles follow ADR-007: ambient lines stay open-ended and claim no result that no signal supports.

## Non-goals

- Other languages (#24, #25, #26) and right-to-left layout (#27).
- The rest of #20: a contributor guide, a test for text hard-coded in components, plural rules.
- The desktop tray menu.

## Room extension

All five rooms convey their purpose in English and Vietnamese. Changing language updates the scene and pending chat. Audit empty and occupied screens at three viewport sizes.
- Agents' own words, session names and names the user entered.

## Known limits

- Automatic no longer selects Traditional Chinese, because it is not offered. Setting `offered` to `true` in `src/utils/languages.json` brings it back.
- Hooks learn the language when someone makes a choice. Until then they write English labels, as before.
- A `?lang=` in the address, which `--lang` adds, wins over the saved choice.

## Integration acceptance

Calendar labels and automatic seasons follow the selected language. Lunar days stay positive. Agent labels fit the visible crop without covering speech or showing detached names. The distributed CLI must start without Vitest. Only the standalone live-office script is excluded from Vitest.
