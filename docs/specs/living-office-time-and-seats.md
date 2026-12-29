# Living office: signs, seats, day and season, calendar

- **Status:** approved by the owner on 2026-12-27. Increments 1, 3, 4 and 5 are implemented. Issue #18 Part 1 covers those four increments. Part 2 (increment 2) remains proposed after the tray and Boss mode merges (#17 and #31).
- **Design:** [living-office](../design/living-office.md)
- **Plan:** [living-office-time-and-seats](../plans/living-office-time-and-seats.md)

## Goal

The room should look lived in: readable signs, characters that use the furniture and walk in and out, and a view that follows the real date and time.

## What was measured (2026-12-27, `--mode desktop`, staged sessions)

- Live sessions have ids such as `claude-1~dev`. `HOME_POSITIONS` only knows `dev`, so a live session has no desk. Over 42 seconds three of them typed while standing in the hallway and none was seated.
- A session that ended was removed 0.3 seconds after the staged list changed, at the next poll, with no exit.
- The meeting table draws chairs at x 681, 705 and 729. `MEETING_CHAIRS` puts people at x 660, 700 and 745. Sofas are drawings only.
- `lighting.js` already tints the room by hour. At 23:00 the page behind the room is still a daytime sky, and petals and butterflies are the same all year.

## Increment 1: readable signs (implemented)

1. No room sign is drawn on top of the sprint board, a window or the postcard, at any label scale the scene uses.
2. `NOTICE` contrasts with its board.
3. Text on the sprint board and the poster grows when the window is small, and stays inside its board.
4. Sizes at a large window stay close to what they were.

## Increment 2: seats, arriving and leaving (proposed)

1. Each live session holds one free desk for its whole life. When desks run out: meeting chairs, then sofa, then the hallway as today.
2. A character sits exactly on a drawn seat, and no two share one.
3. A new session walks in from the entrance. When a session ends, the character rests on a sofa for about one minute, then walks out before removal. It has no working ring and is not counted as active.
4. With reduced motion, arriving and leaving are a fade.

## Increment 3: day and night

1. The page background, the window glass and the room tint are computed from the same local time, in 10-minute steps.
2. Daytime looks as it did before. No step between two updates is a visible jump.
3. The room tint keeps its 0.38 limit and stays below characters, status rings and labels.
4. With lighting turned off, the page keeps the daytime sky.

## Increment 4: seasons

1. The theme picker gains "Follow the season". It is the start value for people who never chose a theme. A saved or new manual choice always wins.
2. Seasons are by month, northern hemisphere: spring March to May, summer June to August, autumn September to November, winter December to February. The days around Tet count as spring.
3. Spring shows petals and butterflies, summer leaves and butterflies, autumn fallen leaves, winter snowflakes. They do not move, take no clicks and have no status meaning.
4. While following the season, small ornaments hang beside the calendar around Tet, Mid-Autumn and Christmas.

An earlier upstream note declined automatic season tints because the theme was a deliberate choice. This keeps that choice: only people who never made one get the automatic setting.

## Increment 5: calendar

1. A wall calendar on the north wall shows the local weekday, day and month, and changes at midnight without a reload.
2. Clicking it, or Enter or Space on it, opens a month card with today, lunar dates and holidays marked. Weeks start on Monday. Escape or the close button closes it and returns focus.
3. Lunar dates use the Vietnamese calendar (UTC+7) and are computed locally.
4. Marked days: New Year, Tet (3 days), Hung Kings, Reunification Day, Labor Day, National Day, Mid-Autumn, Christmas.
5. The compact panel shows the calendar but does not open the card.

## Non-goals

External calendars (Google, Outlook), weather from the internet, and moving a working agent away from its desk for decoration.
