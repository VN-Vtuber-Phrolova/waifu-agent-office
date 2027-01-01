import assert from 'node:assert/strict'
import { resolve, sep } from 'node:path'
import { chromium } from 'playwright'
import { readFile } from 'node:fs/promises'

const root = resolve('src-tauri/dist')
const config = JSON.parse(await readFile('src-tauri/tauri.conf.json', 'utf8'))
const browser = await chromium.launch({ channel: 'msedge' })
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await page.route('**/*', async route => {
    const url = new URL(route.request().url())
    const file = resolve(root, '.' + (url.pathname === '/' ? '/index.html' : url.pathname))
    if (url.origin !== 'http://tauri.localhost' || !file.startsWith(root + sep)) {
      errors.push(url.href)
      return route.abort()
    }
    try {
      await route.fulfill({ path: file, headers: { 'Content-Security-Policy': config.app.security.csp } })
    } catch {
      errors.push(url.pathname)
      await route.abort()
    }
  })
  await page.goto('http://tauri.localhost/')
  await page.locator('[data-chibi-preview]').waitFor({ timeout: 10000 })
  await page.locator('[data-chibi-preview] [role="button"]').press('Enter')
  await page.locator('[data-chibi-preview="walk"]').waitFor({ timeout: 3000 })
  // The language file is fetched under the real CSP, and the choice survives a restart.
  await page.locator('[data-settings-toggle]').click()
  await page.locator('[data-settings-tab="general"]').click()
  await page.locator('[data-language-setting]').selectOption('vi')
  await page.locator('html[lang="vi"]').waitFor({ state: 'attached', timeout: 3000 })
  await page.reload()
  await page.getByRole('button', { name: /^Xem thử/ }).waitFor({ timeout: 10000 })
  assert.deepEqual(errors, [])
  console.log('Desktop preview loaded and changed scene and language from bundled assets.')
} finally {
  await browser.close()
}
