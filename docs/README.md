# Documentation index

Start here before you change code. The rule that says which documents a change needs is in [AGENTS.md](../AGENTS.md#documentation-rule-every-code-change).

## Where things live

| Folder or file | Holds | Write one when |
|---|---|---|
| [architecture/overview.md](architecture/overview.md) | How the system fits together today | A module, its interface or the data path changes |
| [architecture/web-ui.md](architecture/web-ui.md) | Reference for the inherited web UI: classifier, weather, colors | The web UI changes |
| [specs/](specs/) | What a feature must do | Before any behavior change |
| [plans/](plans/) | How a feature will be built, step by step | Before the first code edit |
| [adr/](adr/) | Decisions and the options that were rejected | A choice affects several modules or is hard to undo |
| [design/](design/) | Layouts and wireframes | Before changing visible UI |
| [reviews/](reviews/) | Dated review reports | After a review |
| [INTEGRATIONS.md](INTEGRATIONS.md) | Status API, hooks and per-harness setup for the web version | A harness integration changes |
| [deployment/DEPLOYMENT.md](deployment/DEPLOYMENT.md) | Hosting the web version | Hosting changes |

## Current work

| Topic | Spec | Plan | ADR |
|---|---|---|---|
| Any-harness support | [spec](specs/any-harness-support.md) | [plan](plans/any-harness-support.md) | [ADR-012](adr/ADR-012-open-harness-identity.md) |
| Live desktop roster and Rust reader | [spec](specs/live-office.md) | [plan](plans/rust-desktop-and-barless-office.md) | [ADR-013](adr/ADR-013-rust-desktop-reader.md) |
| Boss mode | [spec](specs/boss-mode.md) | [plan](plans/boss-mode.md) | [ADR-014](adr/ADR-014-user-controlled-boss.md) |
| Office chat | [spec](specs/office-chat.md) | [plan](plans/boss-mode.md) | [ADR-015](adr/ADR-015-sending-messages-to-agents.md) |
| Living office: signs, seats, day, season, calendar | [spec](specs/living-office-time-and-seats.md) | [plan](plans/living-office-time-and-seats.md) | |
| Windows desktop app | [spec](specs/desktop/spec.md) | [plan](specs/desktop/plan.md) | |
| Tray, single instance and window restore | [spec](specs/desktop/spec.md), scenario 3 | [plan](plans/desktop-tray-lifecycle.md) | |
| Windows installer | [spec](specs/desktop/spec.md), scenario 1 | [plan](plans/desktop-installer.md) | |
| Settings panel | [spec](specs/settings-panel.md) | [plan](plans/settings-panel.md) | |
| App language | [spec](specs/language-setting.md) | [plan](plans/language-setting.md) | [ADR-016](adr/ADR-016-fetch-one-language-file.md) |
| Open contribution and issue rules | [spec](specs/open-contribution.md) | [plan](plans/open-contribution.md) | |

Specs named `avo-*` and most others in `specs/` describe features inherited from upstream. They still explain live code, so they stay. Shipped specs are history; trust the code where they differ.

## Removed upstream history

On 2026-12-26 this fork removed 211 Markdown files. Most only recorded upstream's past work: archived work logs, finished review reports and two shipped logs. The rest were Chinese documents. Documents in this repository are written in English or Vietnamese.

- `docs/ARCHITECTURE.md` and `docs/DESIGN_SPEC.md` were partly in English. That part is now in [architecture/web-ui.md](architecture/web-ui.md).
- Upgrading the AgentCortex framework brings its `*_zh-TW.md` files back. Delete them again after an upgrade.

Older documents still mention some removed files by path. To read one:

```bash
git show 7549e44:docs/specs/_shipped-log.md
```

To list them all:

```bash
git diff --name-only --diff-filter=D 7549e44 HEAD -- '*.md'
```
