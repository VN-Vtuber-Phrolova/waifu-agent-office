# Plan: open contribution

- **Spec:** [open-contribution](../specs/open-contribution.md)
- **ADR:** none, the changes are documents and one CI file and are easy to reverse.
- **Classification:** quick-win
- **Status:** steps 1, 3, 4 and 5 done; step 2 waits

## Steps

| Step | Files | Check |
|---|---|---|
| 1. Contributor documents | `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, `README.md`, `README.vi.md`, `.github/PULL_REQUEST_TEMPLATE.md` | Links resolve, commands exist in `package.json` |
| 2. Test workflow, on its own branch `ci/pull-request-tests` | `.github/workflows/tests.yml` | The same commands pass locally, YAML parses. On 2026-12-27 about 47 tests fail on unmodified `dev`, so it waits for them |
| 3. Issue rule and forms | `AGENTS.md`, `.github/ISSUE_TEMPLATE/*` | Labels in the templates match the spec, `validate.sh` shows no new failure |
| 4. Labels and existing issues | GitHub, no files | Originals saved first, then titles, labels and bodies compared after the edit |
| 5. Index | `docs/README.md` | Links resolve |

## Risks

- A workflow that runs code from forks. It uses `pull_request`, never `pull_request_target`, with `contents: read` and no secrets.
- Losing text when an issue is reformatted. The original titles, bodies and labels are saved before the edit.

## Rollback

Revert the commits. Restore the issues from the saved originals. New labels can be deleted without touching the issues.
