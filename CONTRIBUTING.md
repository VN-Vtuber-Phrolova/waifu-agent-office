# Contributing

Thank you for helping. You do not need to be in the organization, and you do not need to ask first for a small change.

Waifu Agent Office is a pixel-art office that shows AI coding agents while they work. It has a web version (React and Vite) and a Windows app (Tauri). The [README](README.md) shows what it does.

Please follow the [code of conduct](CODE_OF_CONDUCT.md). Report security problems as [SECURITY.md](SECURITY.md) explains, not in a public issue.

## Ways to help

- Report a bug, or add details to a report that is already open.
- Suggest an idea or ask a question.
- Improve a translation or a document.
- Fix a bug or build a feature.
- Try an open pull request and say what you saw.

## Find or open an issue

Search the [open issues](https://github.com/VN-Vtuber-Phrolova/waifu-agent-office/issues) first. Issues with the label [`good first issue`](https://github.com/VN-Vtuber-Phrolova/waifu-agent-office/labels/good%20first%20issue) or [`help wanted`](https://github.com/VN-Vtuber-Phrolova/waifu-agent-office/labels/help%20wanted) are good places to start. Comment on an issue before you work on it, so two people do not do the same job.

If nothing matches, [open a new issue](https://github.com/VN-Vtuber-Phrolova/waifu-agent-office/issues/new/choose). A title looks like this:

- `bug(desktop): the window opens off the screen after a monitor is removed`
- `feat(languages): use the whole office in Korean`

[Issue titles and labels](AGENTS.md#issue-titles-and-labels) lists every type and area. If you are not sure, choose the closest one. A maintainer can fix the title and adds the labels.

**Small change?** You can open a pull request without an issue. **Big change?** Open an issue first and agree on the idea, so your work is not wasted.

## Set up the project

You need [Git](https://git-scm.com/) and [Node.js 22 or newer](https://nodejs.org/), which includes npm.

1. [Fork the repository](https://github.com/VN-Vtuber-Phrolova/waifu-agent-office/fork) on GitHub.
2. Clone your fork. Replace `YOUR-USERNAME`:

   ```bash
   git clone https://github.com/YOUR-USERNAME/waifu-agent-office.git
   cd waifu-agent-office
   git remote add upstream https://github.com/VN-Vtuber-Phrolova/waifu-agent-office.git
   ```

3. Create a branch from the latest `dev`:

   ```bash
   git fetch upstream
   git switch -c fix/short-name --no-track upstream/dev
   ```

4. Install the dependencies:

   ```bash
   npm ci
   ```

On Windows, if PowerShell refuses to run `npm`, type `npm.cmd` instead.

> [!TIP]
> Your email address becomes public in every commit. To hide it, turn on **Keep my email addresses private** in your [GitHub email settings](https://github.com/settings/emails). Then copy the `noreply` address shown there and run `git config user.email "YOUR-NOREPLY-ADDRESS"` in the project folder before your first commit.

## Run it

```bash
npm run dev
```

Open the address it prints. The page updates when you save a file.

You do not need a running agent to see characters. Open `/bridge.html` on the same address in a second tab, pick a preset such as **Solo Dev**, and look at the office tab.

To work on the Windows app, follow [src-tauri/README.md](src-tauri/README.md). It also needs Rust and the Windows build tools.

## Test it

Build once before the tests, because some of them start the real server and need the built files:

```bash
npm run build
npm test
```

`npm test` reports "No test suite found" for `scripts/live-office.test.mjs`. That file is a plain Node script, so ignore the message.

Some tests already fail on `dev`, and GitHub does not run `npm test` on pull requests yet, so paste your result in the pull request. If a failure does not look related to your change, run the same file on a clean `dev` branch. If it fails there too, name it in your pull request and carry on.

To run one test file while you work:

```bash
npx vitest run tests/theme.test.js
```

If your change touches the desktop view (`src/`, `src-tauri/` or the desktop scripts) and you have Windows with Microsoft Edge, run these too:

```bash
npm run build:desktop
node scripts/live-office.test.mjs
node scripts/desktop-smoke.mjs
```

If you cannot run them, say so in the pull request. CI runs them on Windows.

Add or update a test when you change behavior. The tests are in `tests/`.

## Commit

Commit messages use [Conventional Commits](https://www.conventionalcommits.org/): `type(scope): what changed`.

```text
fix(desktop): keep the window on a connected screen
docs: explain how to run one test
```

A bug fix is `fix` in a commit and in a pull request title, even though its issue is titled `bug(...)`.

## Open a pull request

1. Push your branch to your fork: `git push -u origin fix/short-name`.
2. Open a pull request against **`dev`**, not `main`. Only maintainers release to `main`.
3. Fill in the template: what changed and why, the issue it closes, and how you tested it. Add screenshots if people can see the change.
4. Open it as a draft if it is not finished. The Windows build check skips drafts.

**What happens next**

- If this is your first contribution, a maintainer must approve the CI run. Until then the checks wait. This is normal and does not mean something is wrong.
- A maintainer reviews the change and may ask for edits. Push new commits to the same branch.
- Small pull requests are the easiest to review. Keep each one to a single topic, and leave unrelated cleanup out.

**You do not have to write a spec, plan or ADR.** [AGENTS.md](AGENTS.md#documentation-rule-every-code-change) asks for these records with code changes. The maintainer who takes your pull request makes sure they land with it. You can leave the maintainer part of the template empty.

## Using AI agents

You can use AI agents. They read [AGENTS.md](AGENTS.md) for the project's rules. You are still responsible for the result: read the whole diff, run the tests yourself, and be ready to explain the change.

## License

This project uses the [MIT license](LICENSE). By contributing, you agree that your work is released under the same license. Only send code, art and text that you have the right to share.
