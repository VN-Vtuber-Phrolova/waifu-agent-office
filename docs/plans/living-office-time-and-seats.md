# Plan: living office

- **Spec:** [living-office-time-and-seats](../specs/living-office-time-and-seats.md)
- **Classification:** increment 1 is a quick-win. Increments 2 to 5 are features.
- **ADR:** none for increment 1, it only moves and scales text. Increment 2 needs one, because seat ownership affects the store, movement and rendering.

## Increment 1

| Step | Files | Test |
|---|---|---|
| Move `PLANNING` and `MEETING`; recolor `NOTICE`; center `SPRINT`; scale board and poster text | `src/components/PixelOffice.jsx` | `tests/officeSigns.test.jsx` |
| Correct the comment that says `PLANNING` sits on the board | `src/systems/officePalette.js`, `docs/specs/calm-stationery-palette.md` | `tests/officePalette.test.js` |

Risk: a sign could meet a name tag. Name tags are drawn above signs, so status stays readable.
Rollback: revert the commit. No stored data changes.

## Increments 3 to 5

ADR: none. Everything is presentation, computed from the clock, and reverting the commit removes it. The changed start value for the theme is explained in the spec.

| Step | Files | Test |
|---|---|---|
| 1. One sky for page, windows and tint | `src/systems/sky.js`, `src/components/SkyPage.jsx` (new); `App.jsx`, `index.css`, `PixelOffice.jsx`, `TopDownFurniture.jsx` | `tests/sky.test.jsx` |
| 2. Date in the store; lunar dates, holidays, seasons | `src/systems/calendar.js` (new), `src/systems/store.js` | `tests/calendar.test.js` against published Tet and Mid-Autumn dates |
| 3. Season theme and floor decor | `src/systems/theme.js`, `src/components/SkyDecor.jsx`, `ControlPanel.jsx`, locales | `tests/seasons.test.jsx`, `tests/theme.test.js` |
| 4. Wall calendar, month card, ornaments | `src/components/WallCalendar.jsx`, `MonthCard.jsx` (new), `PixelOffice.jsx`, locales | `tests/wallCalendar.test.jsx`, browser check |

Risks: the room is redrawn six times an hour instead of once; the bundle grows (10% budget); lunar rules are easy to get wrong, so they are checked against published dates.
Rollback: revert the commit. A saved theme of `auto` is ignored by the older code, which falls back to Default.

## Increment 2 (seats), later

It touches `store.js`, `movementSystem.js` and `PixelOffice.jsx`. Boss mode and tray support have merged. Before coding Part 2, record seat ownership, sofa overflow and reconnect behavior in an ADR. Add a sitting pose and test concurrent arrivals, immediate removal from active counts, reduced motion and timed exits using a fake clock. The owner chose: a finished agent rests on a sofa for about a minute, then leaves.
