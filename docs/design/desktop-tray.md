# Desktop tray

Native Windows elements only. Nothing changes inside the office window.

## Tray icon

The app icon with the tooltip `Waifu Agent Office`. A left click opens the office. A right click opens the menu:

```
┌──────────────────┐
│ Open             │
│──────────────────│
│ Quit             │
└──────────────────┘
```

## First close

A native message box on top of the office window. It appears until it has been confirmed once.

```
┌ Waifu Agent Office ────────────────────────────┐
│ (i) The office keeps running in the tray.      │
│     Click its icon to open it again.           │
│     Right-click the icon and choose Quit to    │
│     stop it.                                   │
│                                       [ OK ]   │
└────────────────────────────────────────────────┘
```

## States

| State | Close button | Second launch |
|---|---|---|
| First close | Message box, then hide | Shows the window |
| Later closes | Hide | Shows the window |
| Minimized | Hide | Restores and shows the window |
| No tray icon available | Quit | Starts again |
