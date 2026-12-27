// Drives the built Tauri window through close, tray, second launch, quit and restart.
// Usage: node scripts/desktop-lifecycle.mjs <path to waifu-agent-office.exe> [--strict]
// Some machines lack a tray, and GitHub's do not let WebView2 open its debugging port, which is the
// only way to read the page's state. Those steps are then skipped and named. --strict fails instead.
// It uses the app's own data folder. Build with another identifier to keep yours untouched:
//   TAURI_CONFIG='{"identifier":"com.example.officelifecycletest"}' cargo build ...
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'

const exe = process.argv[2]
assert(exe, 'Pass the path of the built executable')
const PORT = 9333
const TITLE = 'Waifu Agent Office - Desktop Preview'
// Win32 messages, and the ones tray-icon 0.27 uses for its own hidden window.
const WM_CLOSE = 0x10, WM_KEYDOWN = 0x100, WM_LBUTTONUP = 0x202, WM_RBUTTONUP = 0x205
const VK_RETURN = 0x0d, VK_UP = 0x26, WM_USER_TRAYICON = 6002, TDM_CLICK_BUTTON = 0x466, IDOK = 1

// One PowerShell process answers every window question; starting one per call takes a second each.
const shell = spawn('powershell', ['-NoProfile', '-NonInteractive', '-Command', `
Add-Type @'
using System; using System.Text; using System.Runtime.InteropServices;
public static class W {
  delegate bool Each(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(Each f, IntPtr l);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, int[] r);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int w, int t, uint f);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
  public static string List(uint pid) {
    var o = new StringBuilder();
    EnumWindows((h, l) => { uint p; GetWindowThreadProcessId(h, out p); if (p == pid) {
      var c = new StringBuilder(256); var t = new StringBuilder(256); var r = new int[4];
      GetClassName(h, c, 256); GetWindowText(h, t, 256); GetWindowRect(h, r);
      o.Append(h).Append('\\t').Append(c).Append('\\t').Append(t).Append('\\t').Append(IsWindowVisible(h) ? 1 : 0)
       .Append('\\t').Append(IsIconic(h) ? 1 : 0).Append('\\t').Append(string.Join(",", r)).Append('|'); } return true; }, IntPtr.Zero);
    return o.ToString();
  }
}
'@
while ($null -ne ($line = [Console]::In.ReadLine())) { [Console]::Out.WriteLine([string](Invoke-Expression $line)) }
`], { stdio: ['pipe', 'pipe', 'inherit'] })
const answers = createInterface({ input: shell.stdout })[Symbol.asyncIterator]()
const ask = async (line) => { shell.stdin.write(line + '\n'); return (await answers.next()).value }
const post = (h, message, w = 0, l = 0) => ask(`[W]::PostMessage(${h}, ${message}, ${w}, ${l})`)
const windows = async (app) => (await ask(`[W]::List(${app.pid})`)).split('|').filter(Boolean).map((row) => {
  const [handle, kind, title, visible, minimized, rect] = row.split('\t')
  return { handle, kind, title, visible: visible === '1', minimized: minimized === '1', rect }
})
const main = async (app) => (await windows(app)).find((w) => w.title === TITLE)
const dialog = async (app) => (await windows(app)).find((w) => w.kind === '#32770' && w.visible)
const tray = async (app) => (await windows(app)).find((w) => w.kind === 'tray_icon_app')

async function until(what, check, ms = 15000) {
  const end = Date.now() + ms
  for (;;) {
    const value = await check()
    if (value) return value
    if (Date.now() > end) throw new Error('Timed out: ' + what)
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
}

const apps = []
function stop(code) {
  for (const app of apps) if (!exited(app)) app.kill()
  shell.kill()
  process.exit(code)
}
setTimeout(() => { console.error('Error: no result after 60 seconds'); stop(1) }, 60000)
function launch() {
  const app = spawn(exe, { stdio: 'ignore', env: {
    ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=' + PORT,
  } })
  apps.push(app)
  return app
}
const exited = (app) => app.exitCode !== null
const step = (text) => console.log('ok - ' + text)
function skip(text) {
  assert(!process.argv.includes('--strict'), 'Not checked: ' + text)
  console.log('SKIPPED - ' + text)
}

// Playwright would keep the page "visible" (focus emulation), so ask WebView2 directly.
let seen = 'nothing'
async function visibility() {
  const pages = await fetch(`http://127.0.0.1:${PORT}/json/list`).then((r) => r.json())
    .catch((error) => { seen = 'no debugging port: ' + (error.cause?.code ?? error.message); return [] })
  const url = pages.find((p) => p.type === 'page')?.webSocketDebuggerUrl
  if (!url) return null
  seen = 'a page that does not answer'
  const socket = new WebSocket(url)
  try {
    const state = await new Promise((resolve) => {
      socket.onerror = () => resolve(null)
      setTimeout(resolve, 2000, null) // a page that is starting or closing may never answer
      socket.onopen = () => socket.send(JSON.stringify({
        id: 1, method: 'Runtime.evaluate', params: { expression: 'document.visibilityState' },
      }))
      socket.onmessage = ({ data }) => resolve(JSON.parse(data).result?.result?.value ?? null)
    })
    if (state) seen = state
    return state
  } finally {
    socket.close()
  }
}

try {
  let app = launch()
  let window = await until('first window', async () => { const w = await main(app); return w?.visible && w })
  const readable = await until('debugging port', visibility, 10000).then(() => true, () => {
    if (!seen.startsWith('no debugging port')) throw new Error('The page does not answer: ' + seen)
    return false
  })
  const pageIs = (state) => readable && until('page reports ' + state, async () => (await visibility()) === state)
  await pageIs('visible')
  step('the window opens')

  await post(window.handle, WM_CLOSE)
  const outcome = await until('the first close', async () =>
    (exited(app) && 'quit') || (await dialog(app)) || ((await main(app))?.visible === false && 'hidden'))
  if (outcome === 'quit') {
    assert.equal(app.exitCode, 0, 'The app crashed on close')
    step('closing quits when there is no tray icon')
    skip('all tray steps, no tray icon on this machine')
  } else {
    if (outcome === 'hidden') {
      step('close hides at once, because the notice was confirmed in an earlier run')
    } else {
      assert((await main(app)).visible, 'The office stays visible behind the notice')
      await post(outcome.handle, TDM_CLICK_BUTTON, IDOK)
      await until('hidden after the notice', async () => !(await main(app))?.visible)
      step('the first close explains the tray, then hides')
    }
    await pageIs('hidden')
    assert(!exited(app))
    if (readable) step('the hidden page reports itself hidden')
    else skip('page visibility, WebView2 opened no debugging port')

    const second = launch()
    await until('second launch ends', () => exited(second))
    await until('window shown by the second launch', async () => (await main(app)).visible)
    await pageIs('visible')
    step('a second launch shows the same window and ends')

    await ask(`[W]::ShowWindow(${window.handle}, 6)`)
    await until('minimized', async () => (await main(app)).minimized)
    await post(window.handle, WM_CLOSE)
    await until('hidden without a notice', async () => !(await main(app))?.visible)
    assert.equal(await dialog(app), undefined)
    await post((await tray(app)).handle, WM_USER_TRAYICON, 0, WM_LBUTTONUP)
    await until('restored', async () => { const w = await main(app); return w.visible && !w.minimized })
    step('a tray click restores a minimized window')

    await ask(`[W]::SetWindowPos(${window.handle}, 0, 60, 70, 900, 640, 0x14)`)
    const { rect } = await until('moved', async () => { const w = await main(app); return w.rect.startsWith('60,70,') && w })
    await post(window.handle, WM_CLOSE)
    await until('hidden', async () => !(await main(app))?.visible)
    const icon = (await tray(app)).handle
    await post(icon, WM_USER_TRAYICON, 0, WM_RBUTTONUP)
    await until('tray menu', async () => (await windows(app)).some((w) => w.kind === '#32768' && w.visible))
    await post(icon, WM_KEYDOWN, VK_UP) // the last item is Quit
    await post(icon, WM_KEYDOWN, VK_RETURN)
    await until('quit', () => exited(app))
    assert.equal(app.exitCode, 0)
    step('Quit in the tray menu ends the app')

    app = launch()
    window = await until('window after restart', async () => { const w = await main(app); return w?.visible && w })
    await until('same place and size', async () => (await main(app)).rect === rect)
    step('after quitting while hidden, the next start is visible in the same place')
  }
  stop(0)
} catch (error) {
  console.error(error)
  // Enough to tell a missing debugging port from a page in the wrong state.
  console.error('Last page state:', seen)
  for (const app of apps) console.error('App', app.pid, 'exit code', app.exitCode, exited(app) ? '' : await windows(app))
  console.error(await ask(`(Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe'" | Where-Object CommandLine -match 'embedded-browser-webview=' | ForEach-Object { "$($_.ProcessId) started $($_.CreationDate.ToString('HH:mm:ss.fff')) port=$($_.CommandLine -match '--remote-debugging-port=${PORT}')" }) -join '; '`))
  stop(1)
}
