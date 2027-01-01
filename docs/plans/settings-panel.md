# Plan: settings panel

- **Spec:** [settings-panel](../specs/settings-panel.md)
- **Design:** [settings-panel](../design/settings-panel.md)
- **ADR:** none, it changes one component tree. Stores, stored keys and the locale system stay as they are.
- **Classification:** feature
- **Status:** in progress

## Steps

| Step | Files | Check |
|---|---|---|
| 1. Rows, switch, cards, icons | `src/components/settingsControls.jsx` | `tests/settingsPanel.test.jsx` |
| 2. Panel, groups and keys (design: Layout, Groups, Keys) | `src/components/SettingsPanel.jsx`, `settingsPopover.js` | same, `tests/settingsPopover.test.jsx` |
| 3. Gear opens the new panel, old popover removed | `src/components/ControlPanel.jsx` | `tests/controlPanelPresenceRail.test.jsx`, `tests/bossMode.test.jsx`, `tests/languageSetting.test.jsx` |
| 4. Strings | `src/locales/en.json`, `vi.json`, `zh-TW.json` | `tests/localeParity.test.js` |
| 5. Browser scripts open the right group | `scripts/ui-text-audit.mjs`, `pixel-appearance-verify.mjs`, `boss-mode-verify.mjs`, `desktop-smoke.mjs` and others that open the gear | Run each one that works on Linux |
| 6. Browser check of the criteria | `scripts/settings-panel-verify.mjs` | Passes, with screenshots |
| 7. Documents | README, `docs/README.md`, `docs/architecture/overview.md`, older design pages, `CHANGELOG.md` | Links resolve |
| 8. Independent review | all | Findings fixed or answered |

Steps 1 to 4 and steps 5 to 6 are done at the same time. They share only the attributes listed in the design.

## Risks

- Scripts and the Windows smoke test look for controls that now sit in another group. Step 5 covers them, but the Windows ones run only in CI.
- Longer Vietnamese text in the group list. Step 6 measures cut text in both languages.
- About 16 KB of JavaScript are left in the budget.

## Rollback

Revert the commits. Nothing stored changes, so the old popover reads the same values.
