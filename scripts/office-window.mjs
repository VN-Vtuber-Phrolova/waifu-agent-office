import { chromium } from 'playwright'
import { resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readOffice, snapshot } from './live-office.mjs'
import { answerChat, createChat } from './office-chat.mjs'
import assert from 'node:assert/strict'

const origin = 'http://office.localhost'

// Serves the built office to one browser context, without a network port. Tests pass a fake `read`
// and `chat`, so they can never reach a real agent.
export async function openOffice(context, { read, chat }) {
  const root = resolve('src-tauri/dist')
  const page = context.pages()[0] || await context.newPage()
  await context.route('**/*', async route => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.origin !== origin) return route.abort()
    if (url.pathname === '/live') return route.fulfill({ json: await read() })
    if (url.pathname.startsWith('/chat/')) {
      // Only the office page itself may send: not a frame inside it, not another tab.
      const own = request.frame() === page.mainFrame()
      const answer = own && await answerChat(chat, request.method(), url.pathname, request.postData())
      return answer ? route.fulfill({ json: answer }) : route.abort()
    }
    const file = resolve(root, '.' + (url.pathname === '/' ? '/index.html' : url.pathname))
    if (!file.startsWith(root + sep)) return route.abort()
    await route.fulfill({ path: file }).catch(() => route.abort())
  })
  await page.addInitScript(() => {
    const post = async (path, body) => (await fetch(path, { method: 'POST', body: JSON.stringify(body) })).json()
    window.readOfficeSnapshot = async () => (await fetch('/live')).json()
    window.officeChat = {
      send: (session, text) => post('/chat/send', { session, text }),
      read: (session) => post('/chat/read', { session }),
    }
  })
  await page.goto(origin)
  return page
}

async function main() {
  const test = process.argv.includes('--test')
  const context = await chromium.launchPersistentContext('', {
    channel: 'msedge', headless: test, viewport: null,
    args: test ? [] : ['--app=about:blank', '--window-size=1200,800'],
  })
  let expected
  let empty = false
  try {
    const page = await openOffice(context, {
      read: async () => (expected = empty ? snapshot({ agents: [] }, []) : await readOffice()),
      // The test shows real agents, so its chat has no Orca behind it.
      chat: test ? createChat(async () => null) : createChat(),
    })
    if (test) {
      await page.waitForFunction(() => document.title.includes(' active '), null, { timeout: 12000 })
      const ids = await page.locator('[data-agent-id]').evaluateAll(nodes => nodes.map(n => n.dataset.agentId))
      console.log(expected.mode, expected.agents.length, 'expected,', ids.length, 'characters')
      assert.deepEqual(ids.sort(), expected.agents.map(a => a.agentId).sort())
      await page.locator('[data-settings-toggle]').click()
      await page.locator('[data-settings-tab="office"]').click()
      const titles = await page.locator('.roster .pill b').allTextContents()
      assert.equal(titles.length, ids.length)
      assert.equal(new Set(titles.map(t => t.split(' \u00b7 ')[0])).size, ids.length)
      for (const title of titles) assert.ok(await page.locator('[data-agent-id]').getByText(title, { exact: true }).count())
      console.log(titles)
      assert.deepEqual(await page.evaluate(() => window.officeChat.send('claude-0123456789abcdef', 'test')), { result: 'unavailable' })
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
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main()
