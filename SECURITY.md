# Security policy

## Report a vulnerability

Do not describe a security problem in a public issue, pull request or comment.

1. Open the repository's [Security tab](https://github.com/VN-Vtuber-Phrolova/waifu-agent-office/security).
2. Choose **Report a vulnerability** and fill in the form. Only you and the maintainers can read it.

**If the button is missing,** open an issue with the **Docs, chore or question** form and only ask for a private contact. Do not say what the problem is or where it is. A maintainer will reply with a private way to continue.

A useful report says:

- what an attacker can do, and what they need first
- the steps to reproduce it
- the commit or version, your operating system, and how you ran the office (desktop app, `npm run dev`, `npm run serve` or Docker)

Remove tokens, prompts and private paths from logs and screenshots.

## Versions

Fixes go to the `dev` branch. Before you report, check that the problem still happens there.

## In scope

| Part | Examples of a security problem |
|---|---|
| Web server and dev server (`server.mjs`, `vite.config.mjs`) | A website reads or changes the office through your browser. A request gets past the Host check, the origin check or `OFFICE_API_TOKEN`. A request reads files outside `dist/`. |
| Hooks and setup (`public/hooks/`, `bin/cli.js`) | Event data runs as a command. A hook writes prompt text, raw commands, file contents or secrets to a status file. Setup or uninstall damages settings it does not own. |
| Status files and file bridge (`~/.claude/office-status*.json`, `public/hooks/generic-llm-bridge.js`) | A crafted status file or file name runs code, or makes the office read or write a file it should not. |
| Browser bridge and office page (`public/bridge.js`, `public/bridge.html`, `src/`) | Text from a status message runs as a script in the page. |
| Windows app and desktop view (`src-tauri/`, `scripts/live-office.mjs`, `scripts/office-window.mjs`) | Status data runs a program. Page content gets past the content security policy or calls native code it should not reach. |
| CI (`.github/workflows/`) | A pull request from a fork gets a secret or write access. |

## Known limits

These are how the project works today. They are not vulnerabilities on their own.

- `OFFICE_API_TOKEN` protects writes. Anyone who can reach the server can still read the status.
- `npm run serve` and `npm run dev` listen on your own computer only. The `--host` option opens them to your network. The launcher in `bin/cli.js` opens its dev server to the network unless you pass `--no-host`.
- Any program that runs under your user account can write status files, so it can show a fake agent.
- The Windows app is an unsigned preview.

For safe hosting, read the [deployment guide](docs/deployment/DEPLOYMENT.md).

## Out of scope

- Problems in Claude Code, Codex, Gemini CLI, Orca or another tool that the office only listens to. Report them to that tool's owner.
- The `npx github:KbWen/agent-virtual-office` commands. They run the upstream project, not this repository. Report the problem here too if this repository has the same code.
