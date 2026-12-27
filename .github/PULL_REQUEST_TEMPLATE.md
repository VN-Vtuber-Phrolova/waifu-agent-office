<!-- New here? CONTRIBUTING.md explains the steps. Open this pull request against dev. -->

## What and why

<!-- What does this change, and what problem does it solve? A few sentences are enough. -->

Closes #

<!-- Put the issue number after the #. No issue? Delete the line above. -->

## How it was tested

<!-- Required. List the commands you ran and paste the end of their output, or the steps you did by hand. -->
<!-- If you could not run something, say so. A pull request without evidence is not merged. -->

## Screenshots

<!-- For visible changes: before and after. Otherwise delete this section. -->

## Checklist

- [ ] The pull request targets `dev` and does one thing.
- [ ] I ran `npm run build` and `npm test`, or this only changes documents.
- [ ] I added or updated a test for changed behavior, or said above why not.
- [ ] I updated any document this change makes wrong.
- [ ] I read the whole diff, and it has no secrets, private data or unrelated changes.

---

## For maintainers

<!-- Outside contributors: leave this part empty. The maintainer who takes the pull request fills it in. -->

**Classification:** <!-- tiny-fix, quick-win, feature, hotfix or architecture-change -->

**Records** (see the Documentation Rule in AGENTS.md; write "not needed" and why if one does not apply)

- Spec:
- Plan:
- ADR:

- [ ] `.agentcortex/bin/validate.sh` shows no new failure.
- [ ] `CHANGELOG.md` is updated if users will notice the change.
