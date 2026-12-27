# Office chat

Status: implemented, not yet reviewed. Spec: [office-chat](../specs/office-chat.md).

## Layout

An HTML box along the bottom of the window, over the scene and the gear, at most 960 px wide. The portrait uses the character's existing picture (`public/skins/<vendor>.png`). Below 640 px the portrait shrinks to a small picture beside the name.

```
+--------------------------------------------------------------+
|                        office scene                          |
|   ,-------.                                                  |
|   |       |                                                  |
|   | large |  +--------------+                                |
|   | face  |  | Mai - Claude |  <- name plate                 |
| +-+-------+--+--------------+------------------------------+ |
| | I moved the check into the reader and added two tests.   | |
| | Both pass.                                               | |
| |                                      [Show all]  1/3  v  | |
| +----------------------------------------------------------+ |
+--------------------------------------------------------------+
```

## States

Menu, right after opening. The first line is narration: no name plate, italic, muted color.

```
+----------------------------------------------+----------------+
| Mai is working.                              | > Talk         |
|                                              |   Last message |
|                                              |   Status       |
|                                              |   Leave        |
+----------------------------------------------+----------------+
```

Talk:

```
+------------------------------------------------------------+
| Message to Mai. This is a real coding agent and it can     |
| change files. Text left in its terminal is sent too.       |
| +--------------------------------------------------------+ |
| | Can you run the tests again?                           | |
| +--------------------------------------------------------+ |
| 28/8000                                  [Back]   [Send]   |
+------------------------------------------------------------+
```

Sending, then waiting. Both are narration.

```
| Sending...                                   |                |

| Delivered. Mai may read it later.            | > Stop waiting |
| Waiting for an answer...                     |   Last message |
|                                              |   Status       |
|                                              |   Leave        |
```

Answer: the layout at the top, with the name plate. After the last page the menu returns.

Unclear answer: one narration page, then the text with the name plate.

```
| This is Mai's latest message. It may not be  |
| an answer to you.                         v  |
```

Not sent. The draft is kept.

```
| Not sent. Mai is asking for permission.      | > Edit         |
| Answer it in the terminal first.             |   Leave        |
```

No answer after 30 minutes:

```
| No answer found yet. Checking has stopped.   | > Check again  |
|                                              |   Talk         |
|                                              |   Last message |
|                                              |   Status       |
|                                              |   Leave        |
```

No channel (web version, hook-only session, helper):

```
| Messages can't reach Mai: this session is    | > Status       |
| not managed by Orca.                         |   Leave        |
```

Closed with an answer pending: a button at the bottom left of the scene.

```
[ Mai: waiting ]        [ Mai: replied ]        [ Mai: not sent ]
```

## Keys

| Where | Key | Does |
|---|---|---|
| Text | Click, Space, Enter | Completes the page, then advances |
| Menu | Up, Down, Enter | Chooses. Tab also works |
| Text field | Enter / Shift+Enter | Sends / new line |
| Anywhere | Escape | Leaves, unless an IME is composing |

## Rules

- About 30 ms per letter. A page holds about 220 characters and breaks at a line, sentence or word.
- The visible animated text is hidden from screen readers. A separate live region gets the whole message once.
- The box is a modal dialog labelled with the agent's name.
- An answer that arrives never moves focus. With the box closed, only the button changes: no sound and no system notification.
- The portrait does not change expression with the text, because no real signal supports a mood.
- Vendors other than Codex use the Claude picture today, so the name plate also shows the vendor.
