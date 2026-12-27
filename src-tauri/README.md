# Windows desktop preview

This prototype opens the React office in a Tauri window using the installed WebView2 runtime. It shows the local lobby and scene controls. The window title identifies the preview. Closing the window keeps the office in the tray: click the icon to open it, or right-click it and choose Quit. Starting the app again shows the same window. It reads live sessions from Orca and local hook files in Rust (src/office.rs), so running it needs no Node. Node is only a build tool. It does not send language updates to hooks.

## Try a trusted CI build

Open the Desktop preview run for this branch and download the Windows preview artifact after the window check passes. Extract the archive and run the executable on Windows 11 x64 with WebView2 installed. This is an unsigned development build. Do not bypass operating system protections. The executable embeds the frontend and needs no adjacent dist directory.

## Build from source

Install [Windows prerequisites for Tauri](https://v2.tauri.app/start/prerequisites/), including MSVC C++ tools, a Windows SDK, Rust stable MSVC (1.94 or newer) and WebView2. Use Node 22 or newer for the build. From the repository root run:

~~~powershell
npm ci
npm run build:desktop
node scripts/desktop-smoke.mjs
cargo build --locked --manifest-path src-tauri/Cargo.toml
./src-tauri/target/debug/waifu-agent-office.exe
~~~

The smoke test uses installed Edge with intercepted requests. It verifies the preview renders and changes scenes using packaged files under the configured content security policy. CI additionally launches the actual executable, checks for a window and runs the lifecycle check:

~~~powershell
node scripts/desktop-lifecycle.mjs src-tauri/target/debug/waifu-agent-office.exe --strict
~~~

It closes, reopens, quits and restarts the real window. It uses the app's own data folder; the top of the script says how to build with a separate one. Quit a running office first. `--strict` fails when a step cannot run. CI leaves it out: WebView2 opens no debugging port there, so whether the hidden page stops its animations is only checked on a real PC. No check covers live session parity or installer readiness.

Repeat the desktop asset build before compiling frontend changes. The regular npm run build command still targets the web distribution. The desktop build copies only assets, skins and the favicon from public. The icon is a format conversion of public/favicon.svg.

## Build the installer

With the tools above, run:

~~~powershell
npm ci
npm run build:installer
~~~

The installer is in `src-tauri/target/release/bundle/nsis`. It installs for the current user without administrator rights and downloads WebView2 only when it is missing. It closes a running office first. Uninstalling leaves `~/.claude` alone.

The build collects the license texts of all bundled packages and stops if one is missing. It also stops when `src/config/agentNames.local.json` exists, so your personal names never reach other people.

To sign, import your code-signing certificate into the Windows certificate store, then set its thumbprint before the build. Keep the certificate file and its password outside this repository.

~~~powershell
$env:WINDOWS_CERTIFICATE_THUMBPRINT = '<40 hex digits>'
npm run build:installer
~~~

`node scripts/desktop-installer-check.mjs <setup.exe>` installs, upgrades and uninstalls for real. The top of the script says how to build a copy that cannot touch your own installation.

## Release

Run the **Desktop release** workflow by hand on `dev` or `main`. It builds the installer, installs, upgrades and uninstalls it, then creates a draft pre-release with its SHA-256. Try the draft's installer yourself, then publish the draft. Raise `version` in `Cargo.toml` before the next release.

The workflow signs when the repository secrets `WINDOWS_CERTIFICATE` (the `.pfx` file in base64) and `WINDOWS_CERTIFICATE_PASSWORD` exist. Otherwise the draft says that the installer is not signed.

## Dependency record

The host pins [tauri 2.13.1](https://crates.io/crates/tauri/2.13.1) and [tauri-build 2.8.1](https://crates.io/crates/tauri-build/2.8.1), both MIT OR Apache-2.0. The live session reader pins serde_json 1.0.157 and sha2 0.11.3, also MIT OR Apache-2.0 and already in the Tauri dependency tree. The window lifecycle pins the official plugins tauri-plugin-dialog 2.9.0, tauri-plugin-single-instance 2.5.5 and tauri-plugin-window-state 2.5.1, all Apache-2.0 OR MIT. The Rust lockfile fixes transitive versions. The installer carries the third-party notices. It does not contain the WebView2 runtime.
