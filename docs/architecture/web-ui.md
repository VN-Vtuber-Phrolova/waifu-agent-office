# Web UI reference

How the inherited web UI classifies signals, infers status, draws weather and colors the room. Read [overview.md](overview.md) first: it describes the whole system and wins where the two disagree.

These sections were written upstream in English for v1.1.0 to v1.7.0 and moved here from `docs/ARCHITECTURE.md` and `docs/DESIGN_SPEC.md` when this fork dropped its Chinese documents. They were not re-checked line by line against today's code, except for one correction: a blocked agent is not changed to `awaiting-approval` after 90 seconds.

## Classifier and inference layer (v1.1.0, 2026-05-29)

v1.1.0 adds **a classification pipeline above the existing store
subscriptions and a polling-based inference layer alongside the existing
SSE/poll integration**.

```
                                          ┌─────────────────────────┐
                                          │   Hook events (status)  │
                                          └────────────┬────────────┘
                                                       │
                                                       ▼
                                          ┌─────────────────────────┐
                                          │  inferStatus.applyMessage │
                                          └────────────┬────────────┘
                                                       │
                          ┌────────────────────────────┼────────────────────────────┐
                          ▼                            ▼                            ▼
              ┌──────────────────────┐  ┌─────────────────────────┐  ┌──────────────────────────┐
              │  applyExternalStatus │  │   pushEventBatch (mood)  │  │  startWorkflowHandoffs   │
              │  (store mutation)    │  │   moodEngine sliding-win │  │  (subscription watcher)  │
              └──────────┬───────────┘  └────────────┬─────────────┘  └────────────┬─────────────┘
                         │                            │                            │
                         │              ┌─────────────┴─────────────┐               │
                         ▼              ▼                           ▼               ▼
                  ┌─────────────┐ ┌──────────────┐         ┌──────────────┐ ┌──────────────────┐
                  │decideBehavior│ │moodToWeather │         │  Weather     │ │  addHandoff      │
                  │  resolver   │ │  delegator   │         │  Overlay     │ │  (subtle: true)  │
                  └──────┬──────┘ └──────┬───────┘         └──────────────┘ └──────────────────┘
                         │               │
                         ▼               ▼
                ┌──────────────┐ ┌──────────────┐
                │ classifyTask │ │ classifyMood │
                │  + Role +    │ │              │
                │  Workflow    │ │              │
                └──────────────┘ └──────────────┘

Meanwhile, two polling watchers run on a separate cadence:

  desktopNotifier (5s tick)     idleGapInfer (10s tick)
  ──────────────────────         ──────────────────────
  blocked ≥ 30s                  working+45s gap → 'thinking'
  + tab.hidden
  + permission granted           Routes inferred status back through
  → browser Notification         applyExternalStatus(meta.source='idle-gap-infer')
```

### Layer 1 — Standards-aligned classifier (`src/systems/classify.js`)

**Four-tier waterfall.** Every raw signal (task name, status, mood,
role, workflow) is classified into a `{ tier, family, severity, visualLabel, a11yLabel, raw }` shape:

- **Tier 0** — Built-in registry: Claude Code's 11 canonical tools
  (Bash / Read / Edit / Write / Grep / Glob / Task / WebFetch /
  WebSearch / NotebookEdit / ExitPlanMode) + TodoRead / TodoWrite.
  Hand-mapped to FAMILIES.
- **Tier 3** — Verb heuristic: word-boundary regex on the tool name
  using **[W3C Activity Streams 2.0](https://www.w3.org/TR/activitystreams-vocabulary/)
  verb taxonomy** (Read / Create / Update / Delete / Search / Execute /
  Auth / Communicate / Navigate / Dispatch / Memory). Word-boundary
  matters: `redo` must not match `read*`, `delegate` must not match
  `delete*`. Tested explicitly.
- **Tier 4** — MCP namespace: `mcp__server__tool` is parsed into
  `(server, tool)`; the inner tool name is then re-classified via
  Tier 3 verbs so the *family* bubbles up (`mcp__notion__create_page`
  → `family: CREATE, subFamily: notion`). Was Tier 4 → flat EXTERNAL
  in initial #A2; promoted to inner-verb routing in the follow-up fix.
- **Tier 5** — Unknown: preserves the raw string, truncates the
  visualLabel to 16 chars, marks `family: 'unknown'`. Also notifies
  `unknownLog` (see Layer 4 below).

**The 4-priority resolver** (`decideBehavior({task, role, status, workflow})`)
combines four classifier outputs in a strict precedence order:

```
status > workflow > role > family-default
```

Rationale: a `blocked` agent must look confused regardless of role
or workflow (status is immediate reality); a `/ship` phase overrides
QA's default magnifier with a deploy-button (phase context is more
specific than role); a `qa` role overrides the default typing
animation with `magnifier` (role describes how this agent works).

**Role profiles** are derived from **AgentCortex skill associations**
(`.agent/skills/`):
- `pm`, `arch` own writing-plans, dispatching-parallel-agents → CREATE/UPDATE
  bias toward `gantt-chart`
- `qa`, `checker` own test-driven-development, red-team-adversarial,
  verification-before-completion → EXECUTE/READ/SEARCH bias toward `magnifier`
- `ops` owns finishing-a-development-branch → EXECUTE bias toward
  `deploy-button`
- `gate` owns auth-security, red-team-adversarial → EXECUTE bias toward
  `shield-verify`; READ/SEARCH toward `magnifier`
- `designer` owns frontend-patterns → CREATE/UPDATE bias toward `whiteboard`
- `dev`/`worker` are generalists with zero overrides (byte-identical to pre-#A2.1)

### Layer 2 — Mood-driven weather (`src/components/TopDownFurniture.jsx`)

`moodToWeather(mood)` delegates to `classifyMood(mood).family` so the
mapping lives in one place:

| mood | weather family | visual |
|---|---|---|
| `frustrated` | rain | 5 raindrop `<line>` per window with CSS `weather-raindrop-fall` |
| `stuck` | thunderstorm | rain + lightning `<rect>` flash, opacity capped 0.35 |
| `rushing` | cloudy | 2 drifting `<ellipse>` per window |
| `smooth`/`intense`/`normal`/`idle`/`unknown` | clear | null overlay |

12 `WallWindow` instances each receive `weather` and `reducedMotion`
props. Photosensitivity safety: lightning fires twice per 5-second
cycle and caps opacity at 0.35 — well below the 3 Hz seizure threshold.

CSP compatibility (#27): `@keyframes` definitions live in
`src/index.css` (bundled by Vite into the regular stylesheet) instead
of an inline `<style>` tag inside the SVG, so strict `style-src 'self'`
environments serve the animations without `'unsafe-inline'`.

### Layer 3 — Inference modules (`src/inference/`)

Two polling watchers extend the existing SSE/poll status integration
without modifying it:

- **`desktopNotifier.js`** — 5-second tick. Per-agent tracks
  `blockedSince[id]` timestamp and `notifiedFor[id]` dedupe marker.
  When an agent stays `status === 'blocked'` ≥ 30 seconds AND
  `document.hidden === true` AND `Notification.permission === 'granted'`,
  fires `new Notification()` with `tag: office-blocked-<agentId>` so
  the OS replaces older notifications for the same agent. Transition
  out of blocked clears both maps so the next episode is independent.
  jsdom-safe: every browser-API access is `typeof`-checked.
- **`idleGapInfer.js`** — 10-second tick. Subscribes to the store with
  a `(status, task)` signature so the watcher re-stamps `lastUpdatedAt`
  only on meaningful changes (not on 60 Hz movement ticks). When
  `now - lastUpdatedAt[id] ≥ 45s` AND status is `working`, injects
  `status: 'thinking'` through `applyExternalStatus(meta.source =
  'idle-gap-infer')`. A blocked agent stays blocked.
  Reversibility by construction: real hook events flow through the
  same `applyExternalStatus` and overwrite the inferred state, no
  cleanup needed. Closes [Pixel Agents'](https://github.com/pablodelucca/pixel-agents)
  publicly admitted heuristic gap with deliberately conservative
  thresholds (the 30-60s typical `npm test` doesn't misfire).
- **`workflowHandoff.js`** — subscription watcher (not polling).
  Maps 7 specific `activeWorkflow` phase transitions to
  `(fromRole, toRole)` pairs and fires `addHandoff(from, to, {subtle: true})`.
  `subtle` flag tells `FlyingDocument` to render the calm variant
  (no sparkle, 60° rotation, no scale pulse) so workflow handoffs
  coexist with organic officeLife pass-document handoffs without
  visual clash.

### Layer 4 — Self-improving classifier (`src/systems/unknownLog.js`)

Dev-mode aggregator following the **LangSmith auto-clustering pattern**:
every Tier 5 fallback from any `classify*` function records the raw
input into a per-kind bucket (task / status / mood / role / workflow,
capped at 200 entries per kind, oldest-evict). Exposes
`window.__office_unknownLog` (raw Maps) and `window.__office_logUnknowns()`
(sorted console reporter) for DevTools introspection. Production
zero-cost: `isDevMode()` returns false when `import.meta.env.PROD ===
true` and `recordUnknown` becomes a no-op.

Operational pattern: over time, high-frequency entries in the log are
candidates for promotion to Tier 0 in `classify.js`. The
`feedback_classification_rigor` memory note also reminds future
classifier work to check `.agent/skills/` + `.agent/workflows/` before
defaulting to generic W3C verbs.

### Per-feature specs

Detailed rationale + acceptance criteria + rollback for each shipped
piece live in `docs/specs/`:
- [classifier-foundation](../specs/classifier-foundation.md) · [classifier-wiring](../specs/classifier-wiring.md) · [classifier-unknown-log](../specs/classifier-unknown-log.md) · [mcp-inner-verb-fix](../specs/mcp-inner-verb-fix.md)
- [weather-system](../specs/weather-system.md) · [csp-compatibility](../specs/csp-compatibility.md)
- [desktop-notifications](../specs/desktop-notifications.md) · [idle-gap-inference](../specs/idle-gap-inference.md) · [workflow-handoff-arrows](../specs/workflow-handoff-arrows.md)
- [tool-inventory-label](../specs/tool-inventory-label.md) · [perf-metrics-chip](../specs/perf-metrics-chip.md)

## Brand & interaction wave (2026-06-14)

Player-facing additions shipped after v1.4.0. Both are pure-logic-first and honesty-bound (numbers/quips derive only from real signals; the live office store is never faked).

### Shareable daily card (`src/systems/dailyCard.js`, AVO-115)

Client-side `canvas` → PNG "cozy postcard" of the day. Split design: pure `buildCardModel(input)` (copy + number selection, empty-day variant, `safeCount` integer guard so the body can never render a fractional/garbage number) is vitest-testable; `renderDailyCard` paints it to a canvas (DOM-only, Playwright-verified — vitest has no canvas). Honest by construction: numbers come only from the existing `dailyDoneLedger` / `dailyBlockedLedger` + live `mood` (no new counters; `store.js` untouched). Opt-in Share in the ⚙ menu; download + feature-detected Web Share. Spec: [shareable-daily-card](../specs/shareable-daily-card.md).

### Poke / acknowledge (`src/systems/pokeReaction.js` + `AgentCharacter.jsx`, AVO-158)

An honest in-place "it noticed you" reaction layered onto the existing agent click (Model A — no new gesture; decided in ADR-005 after user drag-to-move was rejected). Pure `pickPokeReaction(status, history, now)` maps the agent's REAL status to a quip pool (idle fallback, no cross-status leak) and computes cozy repeat-escalation (3rd → longer bob, 5th → brief turn-away, reset after 10 s idle). The component fires a reduced-motion-gated `<animateTransform>` bob (`aria-hidden`) + a `role=status aria-live` quip bubble that preempts the ambient bubble slot. **ZERO position/status write** — guarded by a store-level no-mutation test + a live DOM proof (status + transform unchanged across a poke). Click = inspector + poke; `Space` = poke-only; right-click = poke + `preventDefault`. Spec: [poke-acknowledge](../specs/poke-acknowledge.md); decision: ADR-005.

### Per-feature specs (cont.)

- [shareable-daily-card](../specs/shareable-daily-card.md) · [poke-acknowledge](../specs/poke-acknowledge.md) · ADR-005 (user drag rejected → poke redirect)

## Visual signals (v1.1.0, 2026-05-29)

v1.1.0 introduces four new visual
signals plus a CSP compatibility fix, all designed to obey the user
brief **"clear and easy to read, never flashy"**.

### Bottom-status `✓N / ✗M` metric chip (#6)

A short label in the `ControlPanel` Full + Panel modes showing today's
completed and blocked count, both pulled from the new `dailyDoneLedger`
and `dailyBlockedLedger`.

- Color: emerald `text-emerald-600 dark:text-emerald-400` for `✓N`,
  red `text-red-600 dark:text-red-400` for `✗M`, separated by a muted
  ` / ` divider.
- Tooltip via `title=` carries the full i18n string
  (`ui.todayMetricsTooltip`).
- A11y: `<span className="sr-only">` mirror for screen readers,
  `aria-hidden="true"` on the icon spans.
- Atomic day rollover: both ledgers reset together via a shared
  `dayChanged` gate that ORs each ledger's staleness — caught a latent
  drift bug during deep review (see [perf-metrics-chip](../specs/perf-metrics-chip.md)).

### Window weather (#14)

Mood drives the weather visible through all 12 `WallWindow` instances:

| `store.mood` | Weather | Visual |
|---|---|---|
| `frustrated` | rain | 5 raindrops × 12 windows, stroke `#5478A0` @ 0.85 opacity |
| `stuck` | thunderstorm | rain + lightning `<rect>` flash at 0.35 opacity / 5s cycle |
| `rushing` | cloudy | 2 drifting cloud `<ellipse>` per window |
| `smooth` / `intense` / `normal` / `idle` / `<unknown>` | clear | overlay returns null |

Design tuning:
- **Raindrop contrast**: original `#A4BCD6` @ 0.7 opacity was nearly
  invisible against the daytime sky `#87CEEB` (~1.1:1 contrast).
  Mid-slate `#5478A0` @ 0.85 hits ~2.6:1 in day, ~6:1 at night —
  still subtle enough to read as "drizzle" not "downpour".
- **Photosensitivity safety**: lightning fires twice per 5-second
  cycle, opacity capped at 0.35 — well below the 3 Hz seizure
  threshold. Documented in the spec.
- **reducedMotion**: drops every `animation` style prop, leaving
  static decorative raindrops/clouds in place. No motion at all.
- **CSP compatibility (#27)**: `@keyframes` rules live in
  `src/index.css` and bundle to the regular stylesheet — strict
  `style-src 'self'` environments work without `'unsafe-inline'`.

The whiteboard handwriting animation (#15) was pre-existing at
`PixelOffice.jsx:169` `WhiteboardAnimation` (subscribes `activeEvent`,
triggers on `eureka`, animates 3 lines + circle + `!` over 3000ms via
`stroke-dashoffset`). Closure-documented in the v1.1.0 wave; no new
work needed.

### Per-agent tool inventory label (AVO-103)

A small monospace pill above each agent character showing the current
tool the agent is running.

- Position: `y=-29` in the inverse-scaled name-tag group (below the
  name tag, above the head — visible but never blocking the face).
- Style: 7px monospace text `fill="#E8E8E8"` on a `fill="#1a1a1a"`
  rounded rect at `opacity="0.55"`. Low contrast, no animation, no
  colour coding.
- Source of label: `classifyTask(task).visualLabel` — built-ins show
  concise names (`Bash`, `Read`, `Edit`, `Notebook`, `Plan`), MCP
  tools collapse to `server::tool` (`mcp__notion__create_page` →
  `notion::create`).
- Returns null when `externalStatus[id]?.task` is absent → idle agents
  stay clean.

Why understated: in real Claude Code sessions the office shows 7+
labels at once. Bright icons or animation would compete with the agent
characters themselves; a quiet pill at consistent position reads at a
glance and disappears into the background otherwise.

### Workflow handoff arrows (AVO-105)

When `activeWorkflow` flips between specific phase pairs (`/spec-intake
→ /spec`, `/spec → /plan`, `/plan → /implement`, `/implement → /test`,
`/implement → /review`, `/test → /review`, `/review → /ship`),
`workflowHandoff` fires the existing `addHandoff` between the
role pair that semantically owns that transition. Reuses the existing
`FlyingDocument` paper-arc animation infrastructure.

Visual variants (`subtle` prop on `FlyingDocument`):

|   | Organic (officeLife pass-document) | Workflow (AVO-105) |
|---|---|---|
| Rotation | 360° | **60°** |
| Scale pulse | 1 → 1.3 → 1 | **none** |
| Sparkle trail | gold `circle` × 2, opacity fade | **none** |
| Duration | 800ms | 800ms (same) |
| Paper SVG | same white `rect` with line strokes | same |

Two styles coexist in the same frame because workflow handoffs fire
more frequently and would feel noisy if they sparkled. Organic
handoffs (the rare PM → all "look what I made" moment) keep their
celebratory animation.

### Desktop notifications (#8) — non-visual signal

For completeness: when an agent stays blocked ≥ 30 seconds with the
tab hidden and Notification permission granted, the office fires a
browser-level `Notification` (`tag: office-blocked-<agentId>` so the
OS replaces older notifications for the same agent). The
`ControlPanel` 🔔 button is the user-gesture handler for permission
request (modern browsers reject auto-requests). i18n: `notify.*`
keys in every language file, with separate tooltip and aria state maps.

### Status-bar metric pill, 🔔 button, and platform badge — composition

The bottom `ControlPanel` is the canonical place new status pills land.
Order, left to right:

1. Clock
2. Agent row (per-character bubble + status dot)
3. activeEvent indicator
4. Status source pill (`Live` / fallback / offline)
5. **`✓N / ✗M` metric chip** (v1.1.0)
6. Platform badge (`Browser` / `Claude CLI` / `Antigravity` / ...)
7. **🔔 notification permission button** (v1.1.0)
8. Language setting (now in the settings panel, see the [spec](../specs/language-setting.md))
9. Pause / Run / Test / Info buttons

New pills go between platform badge and the action buttons so they're
visible but don't disrupt the existing button cluster.

### Per-feature specs

Detailed acceptance criteria + rollback for each visual addition:
- [perf-metrics-chip](../specs/perf-metrics-chip.md) · [weather-system](../specs/weather-system.md) · [csp-compatibility](../specs/csp-compatibility.md)
- [tool-inventory-label](../specs/tool-inventory-label.md) · [workflow-handoff-arrows](../specs/workflow-handoff-arrows.md) · [desktop-notifications](../specs/desktop-notifications.md)

## Sky, seasons and calendar

- `src/systems/sky.js` holds one set of color keyframes for the page background (`SkyPage.jsx`) and the window glass. `lighting.js` tints the room. All three use `skyClock`, the local time in 10-minute steps.
- `src/systems/calendar.js` computes Vietnamese lunar dates, holidays, festivals and seasons from the store's `dateKey`. It works offline.
- The theme `auto` ("Follow the season") picks the existing winter or autumn tint and the floor decor. It is the start value until the user picks a theme.
- `WallCalendar.jsx` is the calendar on the wall. `MonthCard.jsx` is the month view it opens.

Spec: [living-office-time-and-seats](../specs/living-office-time-and-seats.md).

## Office palette — change the look without breaking legibility

Every colour of the room shell (floors, walls, door openings, outer frame), the team signs and the agent inspector card lives in one pure module, **`src/systems/officePalette.js`** (`SCENE`, `SIGNS`, `CARD`). Components reference the tokens instead of repeating the hex, and the room-shell rects carry no literal fill at all, so a door opening follows the floor token of the room it opens into. Furniture art, sprites, speech bubbles and the day/night + theme overlays keep their own homes (`TopDownFurniture.jsx`, `AgentCharacter.jsx`, `BehaviorBubble.jsx`, `lighting.js`, `theme.js`).

A pretty palette is not allowed to hurt the product's first job — reading agent status at a glance — so `tests/officePalette.test.js` enforces five rules. Each failure says what to change:

| Rule | What it protects | Threshold |
|---|---|---|
| R1 | The main floor never camouflages a status hue (solid `STATUS_COLORS` vs floor) | ≥ 1.2:1 |
| R2 | Walls still separate every room they border | ≥ 1.5:1 |
| R3 | Inspector text on paper and the name over each role's header tint (all roles in `src/config/characters.json`); the close ✕ icon over that tint | text ≥ 4.5:1 (WCAG AA), icon ≥ 3:1 |
| R4 | `STATUS_COLORS` appears in the inspector only on the status dot, never as text (aliases included) | source check |
| R5 | No palette hex repeated as a literal; no literal `fill` on any room-shell rect | source check |

`STATUS_COLORS` (`src/systems/constants.js`) is deliberately **not** a palette token: status colours carry meaning, so a restyle adapts the floor to them, never the reverse. R1 is honest about its limit: rings are drawn below full opacity and pulse (50% peak at base effort, up to 100% at max effort), so what you see on screen is usually lower than the solid number (working amber is 1.25:1 solid and about 1.13:1 at 50%). It keeps a floor from camouflaging a status hue; the name pill still carries status at full strength. Every rule is also tested against a real past mistake so it provably fails when it should: the old `#C8A878` floor (working amber 1.04:1), a rejected `#A39C89` wall (1.03:1 against research), the pre-palette status line coloured with `STATUS_COLORS`, and the pre-palette door literal `fill="#9898B0"`.

To try a new look: edit the tokens, run `npx vitest run tests/officePalette.test.js`, then take a real screenshot with `node scripts/staged-capture.mjs`, which runs against an isolated status directory so your own live agent traffic cannot repaint the scene. Spec: [calm-stationery-palette](../specs/calm-stationery-palette.md).
