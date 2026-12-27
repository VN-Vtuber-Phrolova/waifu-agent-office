# Plan: Windows installer

- **Spec:** [desktop](../specs/desktop/spec.md), scenario 1 and the uninstall rule in scenario 5
- **ADR:** none. NSIS was chosen in step 6 of the [desktop plan](../specs/desktop/plan.md).
- **Depends on:** [tray lifecycle](desktop-tray-lifecycle.md)
- **Classification:** feature
- **Status:** implemented. The release workflow has not run yet. Signing (AC6) is not tested: it needs a certificate

## Goal

One `-setup.exe` that a standard Windows user can run without administrator rights, and that carries the license notices we owe.

## Acceptance criteria

- AC1: `npm run build:installer` creates one NSIS installer. It installs for the current user, adds a Start menu entry and an uninstaller.
- AC2: The installed app passes the lifecycle check from its installed folder.
- AC3: Installing over an older copy, also while it runs in the tray, leaves one working copy.
- AC4: Uninstalling removes the program, its Start menu entry and its registry entry. It never touches `~/.claude`.
- AC5: The installed folder holds our license and the license text of every bundled package.
- AC6: A build with a certificate signs the app and the installer. A build without one says `UNSIGNED`.
- AC7: The build stops if personal display names (`agentNames.local.json`) would end up in the file.

## Steps

| Step | Files | Check |
|---|---|---|
| 1. Bundle settings in a file of their own | `src-tauri/tauri.bundle.conf.json`, `src-tauri/installer-hooks.nsh` (new) | A normal `cargo build` is unchanged |
| 2. Collect license notices | `scripts/third-party-notices.mjs` (new) | Fails when a package has no known license text |
| 3. Build command | `scripts/build-installer.mjs` (new), `package.json`, `package-lock.json` | Installer exists, version matches |
| 4. Install, upgrade and uninstall check | `scripts/desktop-installer-check.mjs` (new) | AC1 to AC5 on a real install |
| 5. Close a running copy | `src-tauri/src/lifecycle.rs`, `main.rs` | `cargo test`, AC3 |
| 6. Release workflow | `.github/workflows/desktop-release.yml` (new) | Manual run, creates a draft only |
| 7. Documents | `src-tauri/README.md`, `docs/README.md`, `docs/specs/desktop/spec.md`, `CHANGELOG.md` | Links resolve |

## Decisions

- The release workflow creates a draft. A person publishes it, because a download cannot be taken back from people who have it.
- The installer closes a running office by launching it with `--quit`. Windows' Restart Manager, the default, failed 2 of 3 times on a running copy.
- WebView2 is downloaded by the installer only when it is missing. Windows 11 already has it. A first install on a machine without it needs a network.
- The certificate stays in the Windows certificate store and is chosen by thumbprint. No key or password enters the repository.

## Risks

| Risk | Answer |
|---|---|
| Unsigned installers trigger SmartScreen, and Smart App Control blocks them | Sign, or say so in the release notes |
| Installing while the app runs in the tray | AC3 tests it |
| A crate changes its license | The notices script reads the locked versions at build time |

## Rollback

Delete the draft release and revert the pull request. An installed copy is removed with its uninstaller.

## Not included

Automatic updates, MSI, Microsoft Store, ARM64, start with Windows.
