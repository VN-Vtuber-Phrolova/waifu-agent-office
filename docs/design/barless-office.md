# Barless office

Status: implemented. Since 2027-01-01 the content of the popover follows [settings-panel](settings-panel.md); the gear and the rest of this page still apply. Supersedes the resting bar in `docs/specs/control-bar-reduction.md`.

## Problem

The header pills, the running-agent row and the bottom control bar took height from the scene.

## Wireframe

```
closed                                  open
+------------------------------[feed]+  +------------------------------[feed]+
|                                    |  |                    +-------------+ |
|            office scene            |  |                    | 09:05  Live | |
|          (fills the window)        |  |                    | ! attention | |
|                                    |  |                    | agent list  | |
|                                    |  |                    | pause/style | |
|                                    |  |                    | settings... | |
|                                    |  |                    +-----------v-+ |
|                             [gear]2|  |                             [gear] |
+------------------------------------+  +------------------------------------+
```

## Rules

- One 40 px round gear, bottom-right. The activity-feed button stays top-right.
- Red count badge: agents that are blocked or awaiting approval. Small dot: connection trouble.
  Both are also part of the gear's accessible name; new attention is announced by a live region.
- Popover order, replaced by [groups](settings-panel.md#groups): clock, event and connection; attention; running agents; pause; character style;
  then the existing settings.
- The popover is limited to the space between the two buttons and scrolls inside.
- Opening moves focus into the popover. Escape closes it and returns focus to the gear. An outside
  click closes it.
- Help and the dev test panel float; neither reserves layout space.
- A visually hidden `h1` names the page. `mode="panel"` is unchanged.
