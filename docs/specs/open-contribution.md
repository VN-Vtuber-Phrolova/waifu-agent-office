---
status: draft
title: "Open contribution and issue rules"
created: 2026-12-27
---

# Spec: open contribution

- **Status:** Draft
- **Plan:** [open-contribution](../plans/open-contribution.md)

## Goal

Someone outside the organization can report a problem, understand an existing issue, and send a pull request without asking a maintainer how.

## Acceptance criteria

- AC1: `CONTRIBUTING.md` takes a newcomer from fork to pull request against `dev`, with setup and test commands that work.
- AC2: An outside contributor does not have to write a spec, plan or ADR. The maintainer who takes the pull request makes sure the records land with it.
- AC3: `SECURITY.md` and `CODE_OF_CONDUCT.md` exist and name no personal email.
- AC4: The `tests/` suite runs on ready pull requests to `dev` that can affect it, with a read-only token and no secrets, so it is safe for forks. Waits until the tests that already fail on `dev` pass.
- AC5: `AGENTS.md` defines issue titles, issue bodies and labels. The issue templates follow it.
- AC6: Every existing issue follows the rule, and no information from its original text is lost.

## Issue scheme

**Title:** `type(area): what is wrong, or what should be possible`

| Type | Use it when | Type label |
|---|---|---|
| `bug` | Something that should work does not | `bug` |
| `feat` | Something new, or a change in behavior | `enhancement` |
| `docs` | Only documentation changes | `documentation` |
| `chore` | CI, build, dependencies or cleanup that users do not see | `chore` |
| `question` | A decision or an answer is needed before any work | `question` |

| Area | Covers | Area label |
|---|---|---|
| `office` | The office scene, characters, themes, panels and Boss mode | `area: office` |
| `desktop` | The Tauri app, tray, installer and window | `area: desktop` |
| `languages` | Translations, fonts, text direction and locale | `area: languages` |
| `integrations` | Hooks, status API and support for each agent tool | `area: integrations` |
| `tooling` | CI, scripts, tests and repository rules | `area: tooling` |

**Other labels, only when true:** `epic` (tracks several issues), `blocked` (waits for another issue, named in the body), `needs info` (waits for the reporter), `priority: high` (data loss, security, or the app does not start), `good first issue`, `help wanted`, `accessibility`, `ui`, `duplicate`, `invalid`, `wontfix`.

**Body sections:** a bug has `Problem`, `Steps to reproduce`, `Expected`, `Environment`, `Done when`. Every other type has `Problem`, `What to do`, `Done when`; `Not included` and `Depends on` are optional.

## Non-goals

- Changing GitHub repository settings, rulesets or collaborators.
- Renaming pull requests or commits. They keep Conventional Commits, where a bug fix is `fix`.
- A bot that enforces the title format.
