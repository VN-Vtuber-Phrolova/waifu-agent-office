# Settings panel

Status: in progress. Spec: [settings-panel](../specs/settings-panel.md). Replaces the popover in [barless-office](barless-office.md). The gear, its badge and its dot do not change.

## Pattern

Desktop settings windows (macOS System Settings, Windows 11 Settings, Discord) share one structure: groups on the left, one group on the right, label on the left of a row and control on the right. The panel uses that structure, but stays a floating panel without a backdrop, so the office itself is the preview.

## Layout

```
                 600 px
+-----------------------------------------------------+
| Settings                                        [x] |  44 px
+--------------+--------------------------------------+
| (i) Office   |  Character style                     |
|[(i)Appearance]  +-----------+ +-----------+         |
| (i) Characters  |  (drawn)  | |  (pixel)  |         |
| (i) General  |  | Classic  o| | Pixel     |         |  460 px in total,
| (i) Help     |  +-----------+ +-----------+         |  less in a short window.
|              |  Theme                               |  Only the right side scrolls.
|              |  [room] [room] [room] [room]         |
|              |  Season Default Winter Autumn        |
|              |  ----------------------------------  |
|              |  Weather animations           (  o)  |
|              |  Time-of-day lighting         (o  )  |
+--------------+--------------------------------------+
   152 px                                      [gear]
```

Below 640 px the groups become one row of icon over label at the top, and the panel takes the window width minus 12 px on each side.

## Groups

| Group | Key | Content, in order |
|---|---|---|
| Office | `office` | Clock, event and connection. Waiting notice. Running agents. Pause or Resume. View: Office, List. Workflow demo with Play. |
| Appearance | `look` | Character style cards. Theme cards. Weather. Lighting. |
| Characters | `characters` | Boss mode, then name and look while it is on. Office pet, then pet skin while it is on. |
| General | `general` | Language. Desktop notifications. Ambient soundscape. Small interactions. |
| Help | `help` | Shortcuts with key caps. Today's numbers, tokens and platform. For developers: Test panel. |

## Controls

| Control | Use | Details |
|---|---|---|
| Switch row | On or off | The whole row is a `button role="switch"`. Track 36 x 20 px, knob 16 px. On: blue track, knob right. Off: gray track, knob left. No "On" or "Off" text. |
| Segmented | 2 or 3 short choices: View, Boss look | `radiogroup`, or the pressed buttons that Character style already uses. The selected part is raised and has a stronger text color. |
| Picture card | A choice people judge by eye: style, theme, pet | Picture above, name below. Selected: 2 px blue border and a check mark, so color is not the only sign. |
| Select | Language | The native select stays, see [language-setting](language-setting.md). |
| Button | An action | A verb as text: Pause, Play, Enable. |

- A helper line below the label, 11 px and gray, explains only what the label does not: Boss mode, Small interactions, Workflow demo, and a blocked notification permission.
- Notifications are a browser permission, which the page cannot turn off. Granted shows "On" as plain text, not as a switch. Blocked says to allow it in the browser settings.
- Name and look of the Boss, and the pet skins, are indented below their switch.

## Look

- Existing sky palette (`gray-*` in `src/index.css`) and system font. The group list has a faint tint, the content is white. Borders are 1 px, and only the panel has a shadow.
- Icons are 16 px line drawings in one stroke width, drawn as inline SVG in `currentColor`. No emoji for controls. Pets may keep theirs, because they are pictures of the choice.
- No gradients, glow, pills or decorative badges. The theme card for "Follow the season" shows four season strips because that is its meaning.
- Type: title 14 px semibold, group heading 12 px semibold, row 13 px, helper 11 px.
- Spacing in steps of 4 px. Content padding 16 px.
- Motion: knob and background color, 120 ms. None with reduced motion.

## Theme pictures

A small room drawn in SVG: wall, window, floor and a desk, with the theme's own `fill` and `opacity` from `src/systems/theme.js` on top. The tint is stronger than in the scene so that it can be seen at this size.

## States

| State | Panel |
|---|---|
| Pixel characters loading | The Pixel card says so and keeps the old selection |
| Pixel characters failed | Warning on the card, announced by the live region, old selection kept |
| No running agents | "Running agents: 0" |
| An agent is waiting | Opens on Office with the red notice at the top |
| Notifications not supported | The row is left out |

## Keys

Focus starts on the selected group. Up, Down, Left, Right, Home and End move and select. Tab goes into the group, then to the close button's place in the order. Arrow keys inside the panel never move the Boss. Space on a control belongs to that control.

## Hooks for tests and scripts

`data-settings-toggle` (gear), `data-settings-panel`, `data-settings-close`, `data-settings-tab="<key>"` and `data-settings-group="<key>"`. The existing `data-appearance-*`, `data-boss-*`, `data-language-setting` and `data-attention-strip` stay, and so does `.roster`.
