---
status: draft
classification: feature
source: "GitHub issue #14, phase 1"
primary_domain: ui-rendering
secondary_domains:
  - office-runtime
signal_tier: none
---

# Boss mode

## Goal

The user plays the Boss: one character with their own name and look, which they walk around the office and up to working agents. Talking to an agent is specified in [office-chat](office-chat.md).

- **Design:** [boss-mode](../design/boss-mode.md)
- **Plan:** [boss-mode](../plans/boss-mode.md)
- **Decision:** [ADR-014](../adr/ADR-014-user-controlled-boss.md)

## Behavior

**Turning it on.** Characters in the settings panel has a "Boss mode" switch, off by default. When it is on, a name field and three looks appear under it. An empty name shows the localized default ("Boss" in English).

**Moving.** Arrow keys or WASD walk the Boss. Clicking the floor walks it there. Speed is constant, about twice `WALK_SPEED`. A key press cancels a click route. Keys are read by physical position (`event.code`), because Vietnamese input methods change `event.key`.

**Meeting an agent.** One agent at a time can be the target. It must be running, not moving, in the same room and within range (start with 48 scene units). The nearest one wins, ties broken by ID. Moving agents are excluded because the store holds their next waypoint, not the position on screen. The target shows a prompt; E or a click on the prompt opens the [dialogue box](office-chat.md).

**The scripted boss.** With Boss mode off, `boss-visit` draws its walking boss again. Commit f7f0728 removed that without explanation, leaving only a banner.

## Acceptance criteria

1. With Boss mode off, the scene and keys are unchanged, except that `boss-visit` draws its boss.
2. With it on, one Boss with the chosen name and look appears in the entrance at (115, 115), also when no agent is running. It is absent from `agents`, `externalStatus`, the running list, counts, notifications, the feed, the saved snapshot and status files. Its element has `data-boss` and never `data-agent-id`.
3. Every click on the scene, from every legal position (door passages included), gives a path. A click on a wall or furniture goes to the nearest walkable point. No sampled point of a path is off the floor or inside a collider.
4. Keyboard movement uses the same walkable check and never enters a wall or furniture. Moving diagonally into an edge slides along it. Held keys are released when the window loses focus.
5. One click never does two things. Agents, whiteboard, coffee machine, deploy button, postcard, star and pet keep their action and do not move the Boss. While the inspector is open, a click on the scene only closes it.
6. Boss keys do nothing in inputs, text areas, selects or an open dialog, with Ctrl, Alt or Meta, or on an event already handled. Space still pauses and L still switches language.
7. The prompt appears only for the target defined above and disappears when any condition stops being true. A polite live region, in HTML outside the SVG, announces an agent once after it has been the target for about 500 ms.
8. Walking up to an agent or opening the prompt changes no agent's position, status, behavior or bubble, and fires no poke quip.
9. There are never two bosses. `boss-visit` cannot start while Boss mode is on. Turning Boss mode on during a visit removes the scripted boss at once and ends the event with its banner and reactions.
10. With reduced motion, a click places the Boss at the end point, and held keys move it without bob or easing.
11. Pausing the office does not stop the Boss.
12. On/off, name and look survive a reload. The name is plain text, trimmed, at most 24 characters. If storage is blocked, they last for the session.
13. The Boss's position is never in a store or in storage. Switching to the roster and back keeps it for the session.
14. In roster view the Boss is hidden and its keys are off. In `mode=panel` there is no Boss.
15. The Boss is painted in front of agents above it and behind agents below it, independently of the dog.
16. Every new string exists in `en.json` and `zh-TW.json`. Help lists the Boss keys.

## Non-goals

- Moving, assigning or stopping agents (ADR-005).
- Agents noticing, greeting or turning to the Boss: no real signal supports it.
- Uploading a picture of the Boss, 3D mode (#15), and a "Walk over" button on the running-agent rows.
- A `vi` locale (review item F12).

## Domain Decisions

- [DECISION] The Boss is user input outside the agent store, and only one boss exists at a time ([ADR-014](../adr/ADR-014-user-controlled-boss.md)).
