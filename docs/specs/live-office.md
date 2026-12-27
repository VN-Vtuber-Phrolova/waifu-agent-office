# Desktop live sessions
Enable desktop-only polling through a read-only Tauri command. The command reads Orca directly and needs no Node.
Use complete Orca snapshots first per vendor, then fresh Office hook files for uncovered vendors.
Collapse repeated session IDs. Expire hooks after five minutes. Do not expose paths or messages.
The snapshot stays that way. Chat adds a `chat` flag per agent and reads messages through a separate call: see [office-chat](office-chat.md) (proposed).
Verify zero, waiting, done, duplicates, fallback, expiry, and removal in the existing UI.
Keep normal web behavior unchanged. Provide a local app-window launcher for machines without Rust.

## Windows handoff
Run npm ci and npm run build:desktop once, then open Office-Live.cmd with Edge installed.
This launcher uses Playwright routing in an isolated browser window without an HTTP listener.
Close the window to stop. The launcher needs Node; the Tauri command does not.
The command ports scripts/live-office.mjs to src-tauri/src/office.rs. Keep both in step.
When an Orca read fails or is truncated, it reuses the last complete read for up to 15 seconds.
A complete empty list still clears the office at once.
See scripts/live-office.mjs and src/transport/liveOffice.js. Run node scripts/live-office.test.mjs,
node scripts/office-window.mjs --test and node scripts/desktop-smoke.mjs after building.
Orca is authoritative for each reported vendor, including inactive sessions. Standalone sessions
from the same vendor may be hidden. Other harnesses can write ~/.claude/office-status-<id>.json
with source, _seq (current Unix milliseconds), sessionId and agents: [{status:"working"}].
Write an idle snapshot on completion. Helpers use distinct IDs. No process scanning.
Native Windows compilation remains unverified on this host.
Randomly assign distinct display names to sessions. Preserve assignments across refreshes. Add numbered suffixes after all available names are occupied. Display only, never rename the upstream agent.

Copy src/config/agentNames.example.json to src/config/agentNames.local.json for personal names.
The local file is ignored by Git. Rebuild after editing. Without it, the example names are used.
Local desktop builds embed the configured names. Use a clean checkout for distributed builds.
