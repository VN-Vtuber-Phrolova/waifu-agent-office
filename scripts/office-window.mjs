import { chromium } from 'playwright'
import { resolve, sep } from 'node:path'
import { readOffice, snapshot } from './live-office.mjs'
import assert from 'node:assert/strict'

const test = process.argv.includes('--test')
const context = await chromium.launchPersistentContext('', {
  channel: 'msedge', headless: test, viewport: null,
  args: test ? [] : ['--app=about:blank', '--window-size=1200,800'],
})
const page = context.pages()[0] || await context.newPage()
const root = resolve('src-tauri/dist')
const origin = 'http://office.localhost'
let expected
let empty = false
try {
  await context.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (url.origin !== origin) return route.abort()
    if (url.pathname === '/live') {
      expected = empty ? snapshot({ agents: [] }, []) : await readOffice()
      return route.fulfill({ json: expected })
    }
    const file = resolve(root, '.' + (url.pathname === '/' ? '/index.html' : url.pathname))
    if (!file.startsWith(root + sep)) return route.abort()
    await route.fulfill({ path: file }).catch(() => route.abort())
  })
  await page.addInitScript(() => {
    window.readOfficeSnapshot = async () => (await fetch('/live')).json()
  })
  await page.goto(origin)
  if (test) {
    await page.waitForFunction(() => document.title.includes(' active '), null, { timeout: 12000 })
    const ids = await page.locator('[data-agent-id]').evaluateAll(nodes => nodes.map(n => n.dataset.agentId))
    console.log(expected.mode, expected.agents.length, 'expected,', ids.length, 'characters')
    assert.deepEqual(ids.sort(), expected.agents.map(a => a.agentId).sort())
    await page.locator('[data-settings-toggle]').click()
    const titles = await page.locator('.roster .pill b').allTextContents()
    assert.equal(titles.length, ids.length)
    assert.equal(new Set(titles.map(t => t.split(' \u00b7 ')[0])).size, ids.length)
    for (const title of titles) assert.ok(await page.locator('[data-agent-id]').getByText(title, { exact: true }).count())
    console.log(titles)
    empty = true
    await page.waitForFunction(() => document.title.includes(' 0 active ') &&
      !document.querySelector('[data-agent-id], [data-chibi-preview]'), null, { timeout: 10000 })
    console.log('Empty snapshot cleared all characters.')
  } else {
    await page.waitForEvent('close', { timeout: 0 })
  }
} finally {
  await context.close()
}
