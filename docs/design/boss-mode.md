# Boss mode

Status: implemented. Spec: [boss-mode](../specs/boss-mode.md). Extends [barless-office](barless-office.md); no new on-screen button.

## Settings

The rows sit directly after "Character style".

```
off                              on
| Character style  [Classic|..] |  | Character style  [Classic|..] |
| Boss mode               [Off] |  | Boss mode                [On] |
| Language                 [EN] |  | Name  [Boss                 ] |
                                   | Look  (navy) (plum) (green)   |
                                   | Language                 [EN] |
```

- "Boss mode" is a `switch`. "Look" is a `radiogroup` with a text label per color, like "Pet skin".
- The name field shows the default name as its placeholder.

## Scene

```
walking                         in range
     [desk]                          [desk]
      Mai                             Mai
                                 +-----------+
                                 | E  Talk   |
        (Boss)                   +-----------+
         Name                      (Boss)
                                    Name
```

- The Boss uses the existing `WalkingBoss` drawing at the same scale, with three suit colors. The scripted boss shares the drawing. It looks the same in both character styles.
- It has a name tag and no status ring, status color or speech bubble.
- The prompt sits above the agent, stays inside the visible scene and is scaled like other labels. It reads "E  Talk" and opens the [dialogue box](office-chat.md). It is hidden while the inspector or the box is open.
- The prompt is a real button. It does not take focus when it appears.
- Clicking the floor shows no marker in this version.

## States

| State | Boss | Prompt |
|---|---|---|
| Boss mode off | Not drawn | None |
| No running agents | Drawn, can walk | None |
| Settings, dialogue box or inspector open | Stands still | Hidden |
| Office paused | Can walk | Shown |
| Reduced motion | No bob, no easing; a click moves it at once | Shown without animation |
| Roster view, panel mode | Not drawn | None |
