// Installs, upgrades and uninstalls the built installer on this PC, for the current user.
// Usage: node scripts/desktop-installer-check.mjs <path to -setup.exe> [--expect-tray]
// Give the build a test productName and identifier so that it cannot touch a real installation:
//   node scripts/build-installer.mjs --config '{"productName":"Office Installer Test","identifier":"com.example.officeinstallertest"}'
import assert from 'node:assert/strict'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { existsSync, readdirSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, join } from 'node:path'

const setup = process.argv[2]
assert(setup, 'Pass the path of the installer')
const name = basename(setup).split('_')[0]
const step = (text) => console.log('ok - ' + text)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const powershell = (command) => execFileSync('powershell', ['-NoProfile', '-Command', command], { encoding: 'utf8' }).trim()
const registered = () => {
  const text = powershell(`Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' -ErrorAction SilentlyContinue |
    Where-Object DisplayName -eq '${name}' | Select-Object DisplayVersion, InstallLocation, Publisher | ConvertTo-Json -Compress`)
  return text ? JSON.parse(text) : null
}
const menu = join(process.env.APPDATA, 'Microsoft/Windows/Start Menu/Programs')
const shortcuts = () => [menu, join(menu, name)].filter(existsSync)
  .flatMap((d) => readdirSync(d).filter((f) => f === name + '.lnk'))
const hooks = () => {
  const folder = join(homedir(), '.claude')
  return existsSync(folder) ? readdirSync(folder).filter((f) => /^(settings.*\.json|hooks|office-status-hook\.js)$/.test(f)).sort().join() : 'none'
}

assert.equal(registered(), null, `${name} is already installed. Uninstall it, or build the check with another productName.`)
const before = hooks()

const install = () => assert.equal(spawnSync(setup, ['/S']).status, 0, 'The installer failed')
install()
const entry = registered()
assert(entry, 'No uninstall entry for the current user')
const folder = entry.InstallLocation.replace(/"/g, '')
const exe = join(folder, 'waifu-agent-office.exe')
assert(folder.toLowerCase().startsWith(process.env.LOCALAPPDATA.toLowerCase()), 'Installed outside the user profile: ' + folder)
assert(existsSync(exe))
assert.equal(shortcuts().length, 1)
step(`installed ${entry.DisplayVersion} for the current user, with a Start menu entry`)

for (const file of ['LICENSE.txt', 'THIRD-PARTY-NOTICES.txt']) assert(statSync(join(folder, file)).size > 500, file)
step('license files are installed')

const lifecycle = () => assert.equal(spawnSync(process.execPath,
  ['scripts/desktop-lifecycle.mjs', exe, ...process.argv.slice(3)], { stdio: 'inherit' }).status, 0, 'The lifecycle check failed')
lifecycle()
step('the installed app passes the lifecycle check')

// The lifecycle check has confirmed the notice, so this close goes straight to the tray.
const running = spawn(exe, { stdio: 'ignore' })
await sleep(3000)
powershell(`(Get-Process -Id ${running.pid}).CloseMainWindow()`)
await sleep(1000)
assert.equal(running.exitCode, null, 'The app did not stay in the tray')
install()
for (let i = 0; i < 50 && running.exitCode === null; i++) await sleep(100)
assert.notEqual(running.exitCode, null, 'The old copy still runs after the upgrade')
assert.equal(shortcuts().length, 1)
assert(registered())
lifecycle()
step('installing over a copy in the tray leaves one working copy')

const last = spawn(exe, { stdio: 'ignore' })
await sleep(3000)
// NSIS copies its uninstaller to a temporary folder and returns early, so wait for the result.
spawnSync(join(folder, 'uninstall.exe'), ['/S'])
for (let i = 0; i < 150 && (existsSync(exe) || registered()); i++) await sleep(200)
assert(!existsSync(exe), 'The program is still there')
assert.notEqual(last.exitCode, null, 'The app still runs after uninstalling')
assert.equal(registered(), null)
assert.equal(shortcuts().length, 0)
assert.equal(hooks(), before)
step('uninstalled without touching the agents\' own files')
