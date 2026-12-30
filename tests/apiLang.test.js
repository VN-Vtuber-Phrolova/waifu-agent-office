/**
 * POST /api/lang and `--lang=` accept exactly the codes in src/utils/languages.json
 * (docs/specs/language-setting.md AC10). Boots the real server.mjs and the real Vite dev server.
 * HOME and USERPROFILE point at a temporary folder, so the real ~/.claude is never written.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { spawn, spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import LANGUAGES from '../src/utils/languages.json'

const ROOT = path.resolve(import.meta.dirname, '..')
const CODES = LANGUAGES.map(l => l.code)

let temp, serverScript
const env = home => ({ ...process.env, HOME: home, USERPROFILE: home, OFFICE_API_TOKEN: '', OFFICE_STATUS_DIR: '', OFFICE_DISABLE_FILE_WATCHER: '1' })

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = createServer()
    srv.on('error', reject)
    srv.listen(0, '127.0.0.1', () => { const { port } = srv.address(); srv.close(() => resolve(port)) })
  })
}

beforeAll(() => {
  // server.mjs only needs a dist/index.html, so a copy runs without a build (as staticCacheHeaders does).
  temp = mkdtempSync(path.join(tmpdir(), 'avo-api-lang-'))
  const app = path.join(temp, 'app')
  mkdirSync(path.join(app, 'dist'), { recursive: true })
  writeFileSync(path.join(app, 'dist', 'index.html'), '<!doctype html>')
  for (const p of ['server.mjs', 'src/server', 'src/utils']) cpSync(path.join(ROOT, p), path.join(app, p), { recursive: true })
  serverScript = path.join(app, 'server.mjs')
})
afterAll(() => { rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) })

const viteScript = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js')
describe.each([
  ['server.mjs', port => [serverScript, `--port=${port}`, '--no-open']],
  ['vite.config.mjs', port => [viteScript, '--host', '127.0.0.1', '--port', String(port), '--strictPort']],
])('POST /api/lang on %s', (name, args) => {
  let child, base, home, langFile, output = ''
  const post = body => fetch(`${base}/api/lang`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body })

  beforeAll(async () => {
    home = path.join(temp, `home-${name}`)
    mkdirSync(home)
    langFile = path.join(home, '.claude', 'office-lang')
    const port = await freePort()
    base = `http://127.0.0.1:${port}`
    child = spawn(process.execPath, args(port), { cwd: ROOT, env: env(home), stdio: ['ignore', 'pipe', 'pipe'] })
    for (const s of [child.stdout, child.stderr]) s.on('data', d => { output += d })
    const deadline = Date.now() + 30_000
    while (Date.now() < deadline) {
      if (await fetch(`${base}/api/status`).then(r => r.ok, () => false)) return
      await new Promise(r => setTimeout(r, 150))
    }
    throw new Error(`${name} did not start:\n${output}`)
  }, 40_000)
  afterAll(async () => {
    if (!child || child.exitCode !== null) return
    const closed = new Promise(r => child.once('close', r))
    child.kill('SIGKILL')
    await closed
  })

  it.each(['xx', 'constructor', '__proto__', 'EN', ''])('refuses %j and writes nothing', async code => {
    const res = await post(code)
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ ok: false, error: 'Invalid lang' })
    expect(existsSync(langFile)).toBe(false)
  })

  it.each(CODES)('accepts %s and writes it for the hooks', async code => {
    const res = await post(code)
    expect(res.status).toBe(200)
    expect(readFileSync(langFile, 'utf-8')).toBe(code)
  })
})

describe('--lang=', () => {
  // --help and a refused language both exit before anything starts.
  const cli = (...args) => spawnSync(process.execPath, [path.join(ROOT, 'bin', 'cli.js'), ...args], { cwd: temp, env: env(temp), encoding: 'utf-8', timeout: 20_000 })

  it.each(CODES)('the CLI accepts %s', code => {
    expect(cli(`--lang=${code}`, '--help').status).toBe(0)
  })

  it('the CLI refuses an unknown language and names the known ones, also in its help', () => {
    const r = cli('--lang=xx', '--help')
    expect(r.status).toBe(1)
    expect(r.stderr).toContain(`Use one of: ${CODES.join(', ')}.`)
    expect(cli('--help').stdout).toContain(`Language: ${CODES.join(', ')} (default`)
  })

  it.each(['xx', 'constructor'])('server.mjs refuses %s', code => {
    const r = spawnSync(process.execPath, [serverScript, `--lang=${code}`, '--no-open'], { cwd: temp, env: env(temp), encoding: 'utf-8', timeout: 20_000 })
    expect(r.status).toBe(1)
    expect(r.stderr).toContain(`Use one of: ${CODES.join(', ')}.`)
  })

  it.each(CODES)('server.mjs puts %s in the address it prints', async code => {
    const child = spawn(process.execPath, [serverScript, `--port=${await freePort()}`, `--lang=${code}`, '--no-open'], { cwd: temp, env: env(temp) })
    let out = ''
    try {
      await new Promise((resolve, reject) => {
        child.once('close', () => reject(new Error(out)))
        for (const s of [child.stdout, child.stderr]) s.on('data', d => { out += d; if (out.includes(`?lang=${code}`)) resolve() })
      })
    } finally { child.kill('SIGKILL') }
  }, 20_000)
})
