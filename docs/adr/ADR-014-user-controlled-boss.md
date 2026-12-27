---
title: "ADR-014 — The Boss Is User Input, Not an Agent"
date: 2026-12-27
status: proposed
applies_to:
  - "src/components/PixelOffice.jsx"
  - "src/components/BossSprite.jsx"
  - "src/components/UserBoss.jsx"
  - "src/systems/bossMotion.js"
  - "src/systems/bossPreferences.js"
  - "src/systems/officeLife.js"
lifecycle:
  owner: VN-Vtuber-Phrolova
  review_cadence: on-event
  review_trigger: "the Boss gains a status, can affect agents, or is drawn in another renderer such as 3D"
  supersedes: null
  superseded_by: null
---

# ADR-014 — The Boss Is User Input, Not an Agent

Status: Proposed on 2026-12-27. Accepted when the owner merges the implementation.

## Context

Issue #14 asks for a character that the user controls. In this office an agent's position is a real signal ([ADR-005](ADR-005-no-user-drag-to-move-agents.md)), and events, counts, persistence and notifications all read `state.agents`.

## Decision

1. The Boss is not in `agents` or `externalStatus`. On/off, name and look live in their own small store, `bossPreferences.js`, built like `cozyPreferences.js`. The live position is in no store.
2. The user moves only the Boss. ADR-005 stands: nothing the Boss does changes an agent.
3. Click paths come from a breadth-first search over a grid, using `isOnFloor` and `isOnObstacle` with a 1-unit margin. Keyboard steps use the same check, so both follow one rule.
4. The Boss takes no door claims and passes through agents, like the other visitors and as [ADR-004](ADR-004-no-per-frame-agent-separation.md) accepts.
5. Only one boss exists at a time: Boss mode blocks the scripted `boss-visit`.

## Alternatives rejected

| Option | Why not |
|---|---|
| Put the Boss in `agents` with a flag | Every reader would need an exception, and a missed one would count the user as a working agent. |
| Preferences in `store.js` | Works, but the Boss needs nothing from the agent store, and separate code is easier to remove. |
| Employee routes (`calculateJourney`) | Built for known stops. In 20,000 random routes, 817 crossed furniture and 107 left the floor. |
| Employee routes with detours around the gate booth | 36 of 60,000 routes still stopped early. |
| Door claims for the Boss | The user could keep a real agent waiting at a door. |

## Consequences

- There are two pathfinders, one for employees and one for the Boss. Both read the same floor and furniture lists.
- In a prototype, 5,000 random clicks gave no point off the floor or in furniture. A path took 3 ms on average and 28 ms at worst, and was 11% shorter than an employee route. Two clicks gave no path: they were in a one-unit gap between the whiteboard and the east wall that contains no grid cell. The Boss now walks straight out of such a gap to the nearest visible cell, and a test covers every walkable whole-unit point.
- The Boss can overlap an agent or stand in a doorway with one.
- A 3D view must read the same preferences and keep its own position.
