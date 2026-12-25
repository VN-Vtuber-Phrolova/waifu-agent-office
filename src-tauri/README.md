# Windows desktop preview

This prototype opens the React office in a Tauri window using the installed WebView2 runtime. It shows the local lobby and scene controls. The window title identifies the preview. It does not read live sessions, send language updates to hooks or need a Node server. Continue using the web build for live monitoring.

## Try a trusted CI build

Open the Desktop preview run for this branch and download the Windows preview artifact after the window check passes. Extract the archive and run the executable on Windows 11 x64 with WebView2 installed. This is an unsigned development build. Do not bypass operating system protections. The executable embeds the frontend and needs no adjacent dist directory.

## Build from source

Install [Windows prerequisites for Tauri](https://v2.tauri.app/start/prerequisites/), including MSVC C++ tools, a Windows SDK, Rust stable MSVC (1.92 or newer) and WebView2. Use Node 22 or newer for the build. From the repository root run:

~~~powershell
npm ci
npm run build:desktop
node scripts/desktop-smoke.mjs
cargo build --locked --manifest-path src-tauri/Cargo.toml
./src-tauri/target/debug/waifu-agent-office.exe
~~~

The smoke test uses installed Edge with intercepted requests. It verifies the preview renders and changes scenes using packaged files under the configured content security policy. CI additionally launches the actual executable and checks for a window. Neither check establishes tray behavior, live session parity or installer readiness.

Repeat the desktop asset build before compiling frontend changes. The regular npm run build command still targets the web distribution. The desktop build copies only assets, skins and the favicon from public. The icon is a format conversion of public/favicon.svg.

## Dependency record

The host pins [tauri 2.13.1](https://crates.io/crates/tauri/2.13.1) and [tauri-build 2.8.1](https://crates.io/crates/tauri-build/2.8.1), both MIT OR Apache-2.0. The Rust lockfile fixes transitive versions. Review third-party notices and WebView2 distribution terms before shipping an installer. No WebView2 runtime is redistributed by this preview.
