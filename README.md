<div align="center">

<img src="public/skins/claude.png" width="120" alt="Claude chibi character">
<img src="public/skins/codex.png" width="120" alt="Codex chibi character">

# 🏢 Waifu Agent Office

**See which of your coding agents are working, at a glance.**

Every running agent becomes a chibi character in a small office. When it finishes, it leaves the room.

[![License: MIT](https://img.shields.io/badge/License-MIT-22c55e?style=for-the-badge)](LICENSE)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-ff69b4?style=for-the-badge)](#-contributing)
[![Platform: Windows](https://img.shields.io/badge/Windows-desktop-0078D4?style=for-the-badge)](#-quick-start)
[![Node.js 22+](https://img.shields.io/badge/Node.js-22%2B-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![React 19](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![Tauri 2](https://img.shields.io/badge/Tauri-2-FFC131?style=for-the-badge&logo=tauri&logoColor=black)](https://v2.tauri.app/)

**🇬🇧 English** · [🇻🇳 Tiếng Việt](README.vi.md)

[Quick start](#-quick-start) · [How it works](#-how-it-works) · [Connect an agent](#-connect-an-agent) · [Troubleshooting](#-troubleshooting) · [Contributing](#-contributing)

<img src="docs/assets/office-live-demo.gif" width="860" alt="Agents appear in the office when they start working, and one leaves when it finishes">

<sub>The real office view, with three simulated sessions.</sub>

</div>

---

## 💡 What is this?

You start several coding agents in different terminals, then lose track of which ones are still busy. Waifu Agent Office shows them all in one window.

| | |
|---|---|
| 👀 **One character per session** | Each working session gets a character, a name and a spot in the room. |
| 🟢 **Only real work** | Characters come from live agent status. Waiting, idle and finished sessions leave. |
| 🔍 **Click to inspect** | Select a character to see its details. |
| 🏷️ **Your own names** | Replace Alex, Blair, Casey and Drew with any names you like. |
| 🔒 **Stays on your PC** | The desktop view opens no HTTP server and shows an agent's messages only when you chat with it. |

## 🚀 Quick start

### Step 1. Install what you need

| Tool | Why |
|---|---|
| [Node.js 22 or newer](https://nodejs.org/) (includes npm) | Builds and runs the office |
| Microsoft Edge | Displays the office window |
| Orca *(recommended)* | Reports every agent it runs, with no extra setup |

### Step 2. Get the code

```powershell
git clone https://github.com/VN-Vtuber-Phrolova/waifu-agent-office.git
cd waifu-agent-office
```

### Step 3. Install and build

```powershell
npm.cmd ci
npm.cmd run build:desktop
```

### Step 4. Open the office

```powershell
.\Office-Live.cmd
```

Next time, just double-click **Office-Live.cmd**. Close the window to stop.

### Step 5. Try it

1. Give an agent in Orca a task.
2. Wait a few seconds. A character walks in and the count at the top goes up.
3. Click the character to inspect it.
4. Press <kbd>Space</kbd> to pause the animation. Your agent keeps working.

> [!TIP]
> Not using Orca? See [Connect an agent](#-connect-an-agent).

## 🧭 How it works

<p align="center">
  <a href="docs/architecture/overview.md">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/architecture/diagrams/office-architecture-dark.png">
      <img src="docs/architecture/diagrams/office-architecture-light.png" alt="Architecture: agents reach the office through the Orca agent list or status files, on a desktop path and a web path that share one store" width="820">
    </picture>
  </a>
</p>

1. **Agents report status**, either through Orca or by writing a small JSON file.
2. **The reader** ([`scripts/live-office.mjs`](scripts/live-office.mjs)) merges both sources and removes duplicates.
3. **The office** asks the reader again three seconds after each update, then adds or removes characters.

Four statuses count as working: `working`, `planning`, `running` and `testing`.

📐 More detail: [architecture overview](docs/architecture/overview.md)

## 🔌 Connect an agent

| Your agent | What to do |
|---|---|
| **Runs in Orca** | Nothing. Office Live shows every agent that `orca agent list --json` reports as working. |
| **Runs elsewhere** (Muse, DeepSeek, Cline, your own script...) | Have it write a status file, as shown below. |

> [!NOTE]
> Codex has its own character. Every other agent currently shares the Claude character, with its own name on the label. First-class support for more harnesses is specified in [any-harness support](docs/specs/any-harness-support.md) and is not built yet.

<details>
<summary><b>📄 Status file format</b></summary>

<br>

Write one JSON file per session to `%USERPROFILE%\.claude\office-status-<id>.json`:

```js
const status = {
  source: "my-harness",             // name shown on the label
  sessionId: "worker-01",           // keep it the same for the whole session
  _seq: Date.now(),                 // current time in ms, on every write
  agents: [{ status: "working" }]
}
```

- While working, rewrite the file at least once a minute. Office ignores files older than five minutes.
- When the task ends, write `idle` with a fresh `_seq`.
- Each file is one main session. See the [reader](scripts/live-office.mjs) for helper agents.

</details>

## 🎨 Make it yours

The gear in the bottom-right corner opens the settings. Changes show in the office right away, while the panel is open.

| Group | What is in it |
|---|---|
| **Office** | Running agents, pause, office or list view |
| **Appearance** | Theme, weather, lighting |
| **Characters** | Boss mode, office pet |
| **General** | Language, notifications, sound, small interactions |
| **Help** | Shortcuts, today's numbers, test panel |

<details>
<summary><b>🌐 Choose the language</b></summary>

<br>

Open the settings, choose **General**, and pick **Automatic**, **Tiếng Việt** or **English** under **Language**. Automatic follows your browser or system. The `L` key switches to the next language.

</details>

<details>
<summary><b>🏷️ Choose your own names</b></summary>

<br>

```powershell
if (!(Test-Path src/config/agentNames.local.json)) {
  Copy-Item src/config/agentNames.example.json src/config/agentNames.local.json
}
notepad src/config/agentNames.local.json
npm.cmd run build:desktop
.\Office-Live.cmd
```

Edit the list, save it, then let the last two commands rebuild and open the office. If there are more agents than names, Office adds a number, such as **Alex 2**.

</details>

<details>
<summary><b>🕴️ Play the Boss</b></summary>

<br>

Open the settings, choose **Characters** and turn on **Boss mode**, then pick a name and a look. Walk with the arrow keys or WASD, or click the floor. Next to an agent, press **E** to talk to it. Walking around does not affect your agents.

</details>

<details>
<summary><b>💬 Chat with an agent</b></summary>

<br>

Click an agent and press **Chat**, or walk up to it as the Boss and press **E**. Choose **Talk**, write a prompt and press Enter. It goes to the real agent, which can change files, and its real answer appears in the box.

- Works in the desktop view, for agents that run in Orca. Hook-only sessions cannot receive messages.
- Text that you left unsent in the agent's terminal is sent along with your prompt.
- Permission questions still have to be answered in the terminal.
- Nothing from the chat is saved.

</details>

> [!WARNING]
> Your name list is ignored by Git but is **included in the build**. Build from a clean checkout before sharing it.

## 🩺 Troubleshooting

The window title tells you where the data comes from:

| Title | Meaning | What to do |
|---|---|---|
| 🟢 `Orca + hooks` | Everything is connected. | Compare with `orca agent list --json`. |
| 🟡 `Hooks only` | Orca did not answer within five seconds, or its list was incomplete. | Check that Orca is running and that `%LOCALAPPDATA%\Programs\orca\resources\bin\orca.exe` exists. |
| 🔴 `Unavailable` | Office could not read any status. | Run `node scripts/office-window.mjs` and read the error. |

<details>
<summary><b>An agent is missing</b></summary>

<br>

When Orca lists a provider, Office skips status files from the same provider to avoid counting an agent twice. If Orca lists one Codex session, a separate Codex session outside Orca can stay hidden.

</details>

<details>
<summary><b>Every character disappeared for a moment</b></summary>

<br>

This can happen when Orca takes longer than five seconds to answer, for example on a busy PC. They return on the next successful read.

</details>

## 🛠️ Development

| I want to... | Command |
|---|---|
| Work on the web interface | `npm.cmd run dev`, then open the URL it prints |
| Build the desktop view | `npm.cmd run build:desktop` |
| Build the native app (needs Rust and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/)) | `cargo build --locked --manifest-path src-tauri/Cargo.toml` |

Before opening a pull request, build the desktop view and run:

```powershell
node scripts/live-office.test.mjs
node scripts/desktop-smoke.mjs
node scripts/office-window.mjs --test
```

<details>
<summary><b>📁 Project layout</b></summary>

<br>

```text
Office-Live.cmd      Opens the desktop office
scripts/             Status reader, window launcher, build and checks
src/                 The office itself (React + SVG)
src-tauri/           Native Windows app (Tauri)
public/              Characters, artwork and agent hooks
server.mjs           Web version, inherited from upstream
docs/                Specs, plans, decisions and architecture
```

</details>

## 🤝 Contributing

Bug reports, ideas, translations, docs and code are welcome, and you do not need to be in the organization.

1. Read [CONTRIBUTING.md](CONTRIBUTING.md). It covers setup, tests and your first pull request.
2. Open pull requests against `dev`.
3. Report security problems in private, as [SECURITY.md](SECURITY.md) explains.

Maintainers and AI agents also follow [AGENTS.md](AGENTS.md#documentation-rule-every-code-change), which says which spec, plan or ADR a change needs. The [documentation index](docs/README.md) lists them.

What changed and when: [CHANGELOG.md](CHANGELOG.md)

## 💖 Credits

Built on [KbWen/agent-virtual-office](https://github.com/KbWen/agent-virtual-office/tree/e6b05b82). This fork adds the sky theme, chibi characters, a Vietnamese translation and the live desktop roster.

**Character art:** a big thank-you to the netizens in China who shared the cute anime AI agent art these characters are based on. Codex helped fine-tune the images for this office. Did you make one of the originals? [Open an issue](https://github.com/VN-Vtuber-Phrolova/waifu-agent-office/issues/new/choose), and we will add your name or remove the image, as you prefer.

Released under the [MIT license](LICENSE), except the character images in `public/skins/`. The rights to the original art stay with its creators.
