/**
 * server.mjs static caching: only Vite's content-hashed bundles may be `immutable`.
 * Runs a copy of the server in a temp package root with a fixture dist/, so it needs neither
 * a real build nor the developer's home directory.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { spawn } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'

let base
let proc

beforeAll(async () => {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), 'avo-static-cache-')))
  cpSync(path.resolve('server.mjs'), path.join(root, 'server.mjs'))
  cpSync(path.resolve('src/server'), path.join(root, 'src/server'), { recursive: true })
  cpSync(path.resolve('src/utils'), path.join(root, 'src/utils'), { recursive: true })
  for (const file of [
    'index.html',
    'assets/index-Dk3_a-9Z.js',
    'assets/characters/pixel-v1/dev-walk-side-0.png',
    'hooks/office-status-hook.js',
  ]) {
    const full = path.join(root, 'dist', file)
    mkdirSync(path.dirname(full), { recursive: true })
    writeFileSync(full, 'fixture')
  }
  const port = await new Promise((resolve, reject) => {
    const probe = createServer()
    probe.on('error', reject)
    probe.listen(0, '127.0.0.1', () => {
      const { port: free } = probe.address()
      probe.close(() => resolve(free))
    })
  })
  base = `http://127.0.0.1:${port}`
  proc = spawn(process.execPath, ['server.mjs', `--port=${port}`, '--no-open'], {
    cwd: root,
    stdio: 'ignore',
    env: { ...process.env, HOME: root, USERPROFILE: root, OFFICE_STATUS_DIR: path.join(root, 'status'), OFFICE_ANTIGRAVITY_MODE: 'off', OFFICE_API_TOKEN: '' },
  })
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(`${base}/api/health`)).ok) return } catch {}
    await new Promise(r => setTimeout(r, 100))
  }
  throw new Error('fixture server did not start')
}, 20_000)

afterAll(() => { proc?.kill() })

const cacheControl = async file => {
  const res = await fetch(`${base}/${file}`)
  expect(res.status).toBe(200)
  return res.headers.get('cache-control')
}

describe('static Cache-Control', () => {
  it('keeps content-hashed bundles immutable', async () => {
    expect(await cacheControl('assets/index-Dk3_a-9Z.js')).toContain('immutable')
  })

  it.each([
    'assets/characters/pixel-v1/dev-walk-side-0.png',
    'hooks/office-status-hook.js',
  ])('revalidates %s, whose URL does not change with its content', async file => {
    expect(await cacheControl(file)).toBe('no-cache')
  })
})
