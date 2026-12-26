# Plan: any-harness support

- **Spec:** [any-harness-support](../specs/any-harness-support.md)
- **ADR:** [ADR-012](../adr/ADR-012-open-harness-identity.md), proposed
- **Status:** not started. Needs the owner's answers to the open questions in the spec.
- **Classification:** architecture-change

Each step is one pull request and leaves the office working. Steps 1 and 2 can ship in either order, because old files keep today's rule.

## Steps

### Step 0. Check the one assumption

Print `ORCA_PANE_KEY` from inside a real hook of Claude Code and of one more installed harness, and compare it with `paneKey` in `orca agent list --json`. If it is missing, stop and return to ADR-012.

### Step 1. Reader (AC2, AC3, AC4, AC6)

| File | Change |
|---|---|
| `scripts/live-office.mjs` | Match by pane, require `sessionId`, use `OFFICE_STATUS_DIR` |
| `scripts/live-office.test.mjs` | The nine cases below, written first |

```js
const covered = data.orcaPane === undefined
  ? vendors.has(vendor)                                              // old writer: today's rule
  : data.orcaPane !== null && panes.get(data.orcaPane) === vendor    // panes: paneKey -> vendor, idle rows included
```

### Step 2. Existing writers (AC5)

| File | Change |
|---|---|
| `public/hooks/office-status-hook.js` | Add `schema`, `sessionId` (its existing digest) and `orcaPane` |
| `public/hooks/office-status-codex-hook.js`, `office-status-codex.js` | Same. The second also starts to use `OFFICE_STATUS_DIR` |
| `public/hooks/office-status-gemini.js` | Same |
| `src/server/antigravityWatcher.mjs` | Same, with `orcaPane: null` |

### Step 3. Emitter (AC7, AC8, AC9, AC12)

| File | Change |
|---|---|
| `public/hooks/office-status-emit.js` | New, one file, only Node built-ins |
| `tests/officeStatusEmit.test.js` | New. Runs the command with sample hook input for each ID field, no ID, an unknown status, broken JSON and extra private fields |
| `docs/INTEGRATIONS.md` | The interface, and settings for Qwen Code, Copilot CLI, Cursor and Cline |

Test one real session of an installed harness before the page calls it supported.

### Step 4. Names and looks (AC1, AC10, AC11)

| File | Change |
|---|---|
| `src/config/vendors.js` | New. `vendorLook(id)` returns `{ label, skin, tint }` with a neutral fallback |
| `src/server/scanSessions.mjs`, `src/inference/inferStatus.js` | Pass the cleaned vendor name through |
| `src/config/roleInfo.js`, `src/components/CharacterBody.jsx`, `Chibi.jsx`, `RunningAgents.jsx` | Ask `vendorLook` instead of checking for `codex` |
| `src/inference/idleGapInfer.js`, `src/systems/store.js` | Changing a status keeps the name and the vendor |

The neutral look changes visible UI, so it needs a page in `docs/design/` first. If the web view is dropped, skip `scanSessions.mjs` and `inferStatus.js`.

## Test cases

For `snapshot()` in step 1. "Today" and "New" are the number of characters.

| Case | Today | New |
|---|---|---|
| Same Codex session in Orca and in a file | 1 | 1 |
| Idle Codex in Orca, working Codex outside | 0 | 1 |
| Working Codex in Orca, second Codex outside | 1 | 2 |
| Codex started by Claude inside one pane | 2 | 2 |
| Orca says done, the file still says working | 0 | 0 |
| Old writer without the new fields | 0 | 0 |
| Webhook, API and file-watcher files | 3 | 0 |
| Unknown harness by file | 1 | 1 |
| Orca unavailable | 1 | 1 |

After every step run:

```bash
node scripts/live-office.test.mjs
npx vitest run
npm run build:desktop
node scripts/desktop-smoke.mjs
node scripts/office-window.mjs --test
```

`npx vitest run` had 53 failures before this work (F2 in the review). Compare the list of failures, not only the exit code.

## Risks

| Risk | Answer |
|---|---|
| A harness does not pass `ORCA_PANE_KEY` to hooks | Step 0 finds out first |
| A hook slows down or blocks the harness | AC8: always exit 0, two-second limit, test it |
| Private text reaches the status file | AC9: the emitter builds the file from a fixed field list, never by copying the input |
| Two names for one harness | The setup page gives Orca's name |
| Vendor docs change | Settings live on the user's side. Each example carries the date it was checked |

## Rollback

Revert the step's pull request. Readers ignore unknown fields and old files keep today's rule, so the steps can be reverted one by one, last step first. Status files expire by themselves after five minutes.
