---
status: draft
classification: architecture-change
source: "GitHub issue #14, phase 2, and the owner's request for a visual novel style chat"
primary_domain: ui-rendering
secondary_domains:
  - desktop
  - security
signal_tier: none
---

# Office chat

## Goal

Click a button to prompt the real coding agent behind a character, in a dialogue box like a visual novel or a Pokémon game. The user's text reaches the agent as a normal prompt, the agent does the work, and its real answer appears in the box. This is not scripted dialogue: the app writes no lines for a character.

- **Design:** [office-chat](../design/office-chat.md)
- **Plan:** [boss-mode](../plans/boss-mode.md)
- **Decision:** [ADR-015](../adr/ADR-015-sending-messages-to-agents.md)

## Opening

The inspector gets a "Chat" button, so chat works without Boss mode and without walking. In Boss mode, the prompt beside an agent opens the same box. Opening the box sends nothing and reads nothing from Orca.

## Who speaks

| Line | Name plate | Text |
|---|---|---|
| Character | Yes | Only text the agent really wrote |
| Narration | No, and styled differently | Everything the app says: waiting, status, errors |

The app never writes a line for a character, and never describes a delivered message as read or answered.

## Host interface

Both desktop hosts offer the same two calls. The web version has none, so its build leaves out the code for sending and reading (`CHAT_BUILT_IN` in `src/transport/chatHost.js`).

| Call | Returns |
|---|---|
| `send(session, text)` | `{ result }`, one of the codes below |
| `read(session)` | `{ ok, state, busy, entries, limited, last }` |

- `session` is the hashed ID from the snapshot. It must match `^[a-z0-9-]{1,24}-[0-9a-f]{16}$`.
- `ok` is false when the read failed. `state` is Orca's latest-turn state or `null` for unknown. `busy` comes from the agent list.
- `entries` holds `{ role, text }` for `user` and `assistant` messages with text, oldest first. Nothing else from Orca is passed on.
- `last` is `lastAssistantMessage` from the agent list, or `null`.
- Each snapshot agent gets `chat: true` when its row came from Orca with an `orcaSessionId`, otherwise `false`.

| `result` | Meaning | Narration says |
|---|---|---|
| `started` | The agent began a turn with the message | Delivered; {name} is working on it |
| `accepted` | Orca took the message; nothing more is known | Delivered; {name} may read it later |
| `blocked` | The agent shows a permission menu | Not sent; answer the question in {name}'s terminal first |
| `closed` | No live terminal | Not sent; {name}'s session is closed |
| `not_found` | Orca no longer lists the session (also its error `agent_unknown`) | Not sent; the session is gone |
| `refused` | Orca said no for another reason | Not sent; Orca refused the message |
| `invalid` | The text or ID failed the checks | Not sent; the reason |
| `unavailable` | Orca could not be reached before sending | Not sent; Orca is not available |
| `unknown` | The send timed out, its answer was unreadable, or it failed without saying that nothing was done (`effectsApplied: false`) | It may have been delivered; check the terminal before sending again |

## Sending

1. The host lists the agents again, hashes each row as the snapshot does, and finds the session among all rows, not only busy ones.
2. For kind `chat` it runs `orca agent send`. For kind `terminal` it finds the pane in `orca terminal list` and runs `orca terminal send --enter --wait-submit 3`. It never passes `--interrupt` or `--now`, and never answers a permission menu.
3. Text is normalized to `\n` line ends and stripped of control characters except newline and tab. It must hold 1 to 8,000 characters after trimming, because these are real prompts. That stays well under the 32,767-character limit of a Windows command line.
4. Text that starts with `/` or `!` is `invalid`: a terminal agent may run it as a command. The user can type commands in the terminal.
5. Nothing is ever sent twice by the app.

## Finding the answer

Orca's entries have no ID or time, and one read returns only a short tail (at most 33 entries were seen, whatever the limit). Entry text over 1,200 characters is cut and ends with `… (truncated)`, for prompts and answers alike.

1. Before sending, read once and remember all its entries as the baseline. The longest overlap between the baseline and a later read shows where the new entries begin. If the first read failed, no answer can be certain, so it is shown as unclear (rule 6).
2. After sending, read again 3 seconds after each read ends, or 10 seconds while the box is closed.
3. The **anchor** is the newest `user` entry after the baseline that contains the first 200 characters of the sent text, with whitespace collapsed. "Contains", not "starts with": an unfinished draft in the terminal is joined to the front of the prompt. If the baseline has left the tail, take the newest match. Once found, the anchor stays found even when it leaves the tail.
4. The **answer** is the last `assistant` text after the anchor and before the next `user` entry. It is final when another `user` entry follows it, when `state` is `done`, or when `state` is `null` and `busy` is false. In the last case, narration adds that Orca did not confirm the end of the turn.
5. If the answer was cut and `last` starts with its first 200 characters, show `last`, which is longer (up to 8,000 characters). Otherwise show the entry. If the shown text ends with the truncation mark, narration says that the full text is in the terminal.
6. **Ambiguous:** the agent is no longer busy, and there is either no anchor while `last` changed since the send, or an anchor without an answer of its own, for example when two queued messages were answered together. Narration says "This is {name}'s latest message. It may not be an answer to you.", then the text is shown.
7. After 30 minutes without an answer, checking stops. Narration says so and the menu offers "Check again" next to Talk.

This logic is one shared JavaScript module, not repeated in each host.

## Acceptance criteria

1. The Chat button in the inspector opens the box by mouse and by keyboard, with Boss mode on or off. In Boss mode, E and the prompt open it too.
2. Opening the box, Status and Leave start no Orca command.
3. The menu offers Talk, Last message, Status and Leave. While an answer is pending, "Stop waiting" replaces Talk.
4. A message is sent only by the Send button or Enter in the text field. Shift+Enter adds a line. Enter and Escape during IME composition do neither.
5. The text field names the agent and says that it can change files. A counter shows the 8,000 limit, and Send is off outside it.
6. Every `result` code shows its own narration, and none looks like an answer. After a failure, the text is still in the field.
7. A character line appears only for text returned by the host. A test covers each branch of "Finding the answer", including two identical messages in a row and an anchor that has left the tail.
8. Text appears letter by letter. The first click, Space or Enter completes the page and the next one advances. Long text is split into pages with a counter, and "Show all" gives it as one scrolling text.
9. With reduced motion, each page appears at once. Screen readers get the full text once, not letter by letter.
10. Focus moves into the box, stays inside, and returns to where it was. Escape leaves from every state and keeps the draft. Boss keys, Space-pause and L do nothing while the box is open.
11. If the agent leaves the room, the box stays open with the same name and look, and Status says that it is no longer shown in the office.
12. If the box is closed while an answer is pending, a small button shows "{name}: waiting" and then "{name}: replied". It reopens the box. A send that failed while the box was closed shows "{name}: not sent". One message can be pending at a time across the office; for another agent, Talk is hidden and narration says who is still being waited for.
13. Conversations live in memory only. Nothing is stored or logged, by the UI or by the hosts, including in errors.
14. Replies are rendered as plain text. Markup, links and scripts in them stay text.
15. The snapshot contains no message, path, title, raw session ID, pane key or terminal handle. The chat calls never return those IDs, paths or titles as fields.
16. Commands use fixed argument lists without a shell. Text that starts with `-`, or contains quotes, newlines or `--interrupt`, arrives as text.
17. When `chat` is false, or the host has no chat, the box says why and offers only Status and Leave.
18. Rust and Node return the same result for the same recorded Orca output.

## Non-goals

- Voice (issue #14, phase 3). It stays blocked until the owner chooses a speech engine.
- Approving permissions, stopping or steering a turn, starting agents, and messaging several agents at once.
- Canned small talk, relationship points or any other invented dialogue (ADR-007, ADR-008).
- Chat in the web version, on hook-only sessions and on helpers.

## Open questions for the owner

1. Should text that starts with `/` or `!` stay refused? Proposed: yes.
2. Is 8,000 characters enough for a prompt? Proposed: yes.
3. Waiting and blocked agents are not shown in the office, so they cannot be opened there. Should they appear? Proposed: decide separately.

## Domain Decisions

- [DECISION] Messages go to agents through a separate host call, not through the snapshot ([ADR-015](../adr/ADR-015-sending-messages-to-agents.md), proposed).
