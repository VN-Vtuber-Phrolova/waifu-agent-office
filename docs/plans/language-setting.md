# Plan: language setting

## Room extension

1. Repair fixtures in scripts/ui-text-audit.mjs and inspect screenshots.
2. Refresh OfficeChat titles and localize PixelOffice and TopDownFurniture per [floor plan](../design/office-rooms.md).
3. Run locale tests, browser audit and build. Check for collisions at narrow widths. Roll back only the room edits if labels obscure actors.

ADR: none, presentation stays inside the existing scene and locale system.

- **Spec:** [language-setting](../specs/language-setting.md)
- **ADR:** [ADR-016](../adr/ADR-016-fetch-one-language-file.md)
- **Classification:** feature
- **Status:** in progress

## Steps

| Step | Files | Check |
|---|---|---|
| 1. Language list, loading, preference | `src/utils/languages.json`, `src/locales/index.js`, `src/i18n.js`, `src/systems/dailyCard.js`, `src/main.jsx` | `tests/languageSetting.test.js` |
| 2. Vietnamese text | `src/locales/vi.json` | `tests/localeParity.test.js`, ambient lint, bubble width |
| 3. Setting, `L` key, role and preview texts | `ControlPanel.jsx`, `App.jsx`, `roleInfo.js`, `ChibiLobby.jsx`, Boss keys | Component tests, a real browser |
| 4. Server, dev server, CLI, hooks | `server.mjs`, `vite.config.mjs`, `bin/cli.js`, two hooks | Hook and server tests |
| 5. Review and full check | all | Full test run against the baseline, build, bundle budget, desktop build |

## Risks

- Tests that switch the language and read the text in the same step. They now wait for `setLocale`.
- Longer Vietnamese text in bubbles, buttons and the daily card. The bubble test gets a Vietnamese ceiling, and the panel is checked in a browser.
- PR #39 also changes the language files, `App.jsx` and `ControlPanel.jsx`. Whichever merges second has to be rebased, and its new strings need Vietnamese.

## Rollback

Revert the commits. A saved `vi` is unknown to the old code, which then detects the language again.

## Integration review

1. Isolate the standalone script exclusion in vitest.config.mjs and check production startup.
2. Fit both AgentCharacter text lines, guard cropped actors and exercise panel geometry.
3. Reconcile PixelOffice signs with the living-office calendar and add Vietnamese holidays. Test lunar boundaries, locale parity, browser captures, both builds and full Vitest.
4. Risk: duplicate signs and misplaced labels. Revert the integration commit to restore the language checkpoint.

ADR: none, reuses existing calendar, locale, crop and test configuration boundaries.
