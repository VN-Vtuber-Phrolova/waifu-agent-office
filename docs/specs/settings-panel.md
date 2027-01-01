---
status: draft
title: "Find and change a setting at a glance"
created: 2027-01-01
---

# Spec: settings panel

- **Status:** Draft
- **Requested by:** the owner, 2027-01-01
- **Plan:** [settings-panel](../plans/settings-panel.md)
- **Design:** [settings-panel](../design/settings-panel.md)

## Problem

Every control sits in one list of 18 rows, 288 px wide.

- On/Off looks like a label, so people cannot tell that it can be clicked.
- "View" and "Run workflow" show a symbol, not what will happen.
- Themes are unnamed color dots, and character styles are two words without a picture.
- Live status, daily settings and developer tools have the same weight. "Small interactions" is on its own below the test panel.
- Help replaces the panel with another popover.

## Goal

People find a setting by its group, see what each choice looks like, and see the office change while the panel is open.

## Acceptance criteria

- AC1: The gear opens a panel with five groups: Office, Appearance, Characters, General and Help. One group shows at a time.
- AC2: Every control of the old popover is still there and has the same effect and the same stored value.
- AC3: An on/off setting is a switch that shows its state by position as well as color. A click anywhere on its row changes it.
- AC4: Character styles and themes are cards with a picture and a name. The pictures load nothing from the network beyond the files the app already ships.
- AC5: View offers Office and List by name, and shows which one is active.
- AC6: A setting applies at once and the panel stays open. Only "Play" for the workflow demo closes it, because the demo plays in the scene.
- AC7: The panel does not cover the scene with a backdrop and does not block it.
- AC8: The groups are tabs for a screen reader. Arrow keys, Home and End move between them, and Tab goes into the group. Opening moves focus to the selected tab. Escape and the close button return focus to the gear. An outside click closes the panel.
- AC9: It reopens on the group used last in this session. When an agent is waiting for the user, it opens on Office.
- AC10: It fits a 720 x 480 window, the smallest desktop window, and a 375 x 667 phone without horizontal scrolling or cut text, in English and Vietnamese.
- AC11: Light and dark both work. With reduced motion nothing in the panel animates.
- AC12: A switch row is at least 36 px high, and no text is below 11 px.
- AC13: Every new string exists in English, Vietnamese and Traditional Chinese.
- AC14: The JavaScript stays inside `scripts/bundle-budget.json` without a new baseline.
- AC15: Help shows the shortcuts, today's numbers and the platform inside the panel. The first-run card is unchanged.

## Non-goals

- New settings, a search field, or a separate settings window in the desktop app.
- The compact panel mode (`?mode=panel`), which has no settings.
- The look of the gear button, its badge and its connection dot.
