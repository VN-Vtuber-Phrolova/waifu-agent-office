// Looks at every screen of the office in each language and reports text problems:
//   language  text on screen that is not in the language files, so it cannot be translated
//   overlap   two texts printed over each other
//   small     text below 9 px on screen
//   cut       text that leaves its box, the window or the scene
// Usage: npx vite --port 5391 --strictPort   then   node scripts/ui-text-audit.mjs [--url URL] [--out dir] [--strict]
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const arg = (name, fallback) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : fallback)
const URL_BASE = arg('--url', 'http://127.0.0.1:5391/')
const OUT = arg('--out', '.pet-shots/ui-text')
const LANGS = ['en', 'vi']
const SIZES = [[1280, 860], [1920, 1080], [900, 640]]
// Product names, file names, key caps and symbols, which stay the same in every language.
const NEUTRAL = /^(…|▾|✕|z|WC|Edit|Bash|\d+s|✏️ [\w.-]+|❌ test|[WASDLE↑↓←→]|Claude|Codex|Vivina Flodiva.*|npx .*|[\d\s:/.,%·×+✓✗▶⏸⚙?☰■▼›–-]*|\p{Extended_Pictographic}+)$/u

mkdirSync(OUT, { recursive: true })
const strings = (value) => (typeof value === 'object' ? Object.values(value).flatMap(strings) : [value])
const known = Object.fromEntries(LANGS.map((lang) => [lang,
  // Intl produces the wall calendar's localized month and weekday abbreviations.
  [...strings(JSON.parse(readFileSync(`src/locales/${lang}.json`, 'utf8'))),
    ...['weekday', 'month'].flatMap(part => Array.from({ length: 12 }, (_, i) =>
      new Intl.DateTimeFormat(lang, { [part]: 'short' }).format(new Date(2026, i, i + 1)).toUpperCase()))]
    .map((text) => new RegExp(text.split(/\{\w+\}/).map((part) => part.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*'), 'u'))
    .filter((re) => re.source.length > 1 && re.source !== '.*')]))

// Agents in several states, standing still at their desks.
async function stage(page) {
  await page.evaluate(async () => {
    // Vite appends a timestamp after a hot update. Import the same store as the scene.
    const moduleUrl = (name) => performance.getEntriesByType('resource')
      .find(entry => new URL(entry.name).pathname === '/src/systems/' + name + '.js')?.name
    const { useOfficeStore: store } = await import(moduleUrl('store'))
    const { __setRng, makeMulberry32 } = await import(moduleUrl('rng'))
    __setRng(makeMulberry32(21))
    window.auditStore = store
    store.setState({ reducedMotion: true })
    store.getState().applyExternalStatus([
      { agentId: 'web~dev', status: 'working', task: 'Edit', label: '✏️ App.jsx', vendor: 'claude' },
      { agentId: 'web~qa', status: 'blocked', task: 'Bash', label: '❌ test', reasonCode: 'test-run-failed', vendor: 'codex' },
      { agentId: 'api~pm', status: 'awaiting-approval', task: 'Bash', label: '⏳', vendor: 'claude' },
      { agentId: 'api~ops', status: 'done', task: 'Bash', label: '✅', vendor: 'codex' },
    ])
  })
  await page.waitForTimeout(700)
}
// One screen per group of the settings panel, with the Boss on so that his name and look are there too.
const settingsScreen = (group) => async (page) => {
  await page.evaluate(() => localStorage.setItem('avo.boss', '{"enabled":true,"name":"","look":"navy"}'))
  await page.reload()
  await page.locator('[data-settings-toggle]').click()
  await page.locator(`[data-settings-tab="${group}"]`).click()
  await page.locator(`[data-settings-group="${group}"]`).waitFor()
}
const SCREENS = {
  empty: async () => {},
  ...Object.fromEntries(['office', 'look', 'characters', 'general', 'help'].map((group) => [`settings-${group}`, settingsScreen(group)])),
  help: async (page) => { await page.evaluate(() => localStorage.removeItem('office-onboarded')); await page.reload(); await page.locator("[data-settings-toggle]").waitFor() },
  agents: stage,
  inspector: async (page) => { await stage(page); await page.locator('[data-agent-id="web~qa"]').first().dispatchEvent('click') },
  feed: async (page) => { await stage(page); await page.locator('[data-feed-toggle]').first().click() },
  roster: async (page) => {
    await stage(page)
    await page.evaluate(() => window.auditStore.getState().toggleRosterMode())
  },
}

// Every visible text with its box and the box that cuts it.
const collect = () => {
  const found = []
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const node = walker.currentNode
    const text = node.parentElement?.closest("text")?.getAttribute("aria-label") || node.textContent.trim()
    const el = node.parentElement
    if (!text || !el || el.closest('script, style, option, .sr-only, title, desc')) continue
    const range = document.createRange()
    range.selectNodeContents(node)
    const box = range.getBoundingClientRect()
    if (box.width < 1 || box.height < 1 || !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue
    const svgText = el.closest('text')
    const size = parseFloat(getComputedStyle(el).fontSize) * (svgText ? svgText.getScreenCTM().a : 1)
    // Text under an open panel is covered, not mixed up with it.
    const top = document.elementsFromPoint(box.x + box.width / 2, box.y + box.height / 2)[0]
    const panel = top?.closest('[role="dialog"], .fixed')
    if (panel && !panel.contains(el)) continue
    const line = svgText ?? el
    let cut = box.left < -1 || box.top < -1 || box.right > innerWidth + 1 || box.bottom > innerHeight + 1
    if (!svgText && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'visible') cut = true
    found.push({ text, size: Math.round(size * 10) / 10, cut, line: [...document.querySelectorAll('*')].indexOf(line), x: box.x, y: box.y, w: box.width, h: box.height })
  }
  return found
}
const overlap = (a, b) => {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
  return w > 3 && h > Math.min(a.h, b.h) * 0.35
}

const problems = new Map()
const report = (kind, text, where) => {
  const key = `${kind}\t${text}`
  problems.set(key, [...(problems.get(key) ?? []), where])
}
const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'msedge' }))
async function visit(lang, [width, height]) {
  for (const [name, open] of Object.entries(SCREENS)) {
    const context = await browser.newContext({ viewport: { width, height }, locale: lang, reducedMotion: 'reduce' })
    await context.addInitScript((lang) => {
      performance.setResourceTimingBufferSize(2000)
      if (sessionStorage.getItem('ready')) return
      sessionStorage.setItem('ready', '1')
      localStorage.setItem('office-lang', lang)
      localStorage.setItem('office-onboarded', '1')
    }, lang)
    // Keep real sessions out of screenshots and prevent polling from evicting fixtures.
    await context.route('**/api/status**', route => route.abort())
    const page = await context.newPage()
    page.setDefaultTimeout(10000)
    const where = `${lang} ${width} ${name}`
    page.on('pageerror', (error) => report('error', error.message, where))
    try {
      await page.goto(URL_BASE)
      await page.locator('[data-settings-toggle]').waitFor()
      await open(page)
      if (['agents', 'feed', 'inspector'].includes(name)) await page.locator('[data-agent-id="web~qa"]').first().waitFor()
      if (await page.locator('html').getAttribute('lang') !== lang) throw Error('Wrong language')
      await page.waitForTimeout(400)
      if (name === 'empty' || name === 'agents') {
        const signs = await page.locator('[data-room] text').allTextContents()
        if (signs.length !== 5 || new Set(signs).size !== 5) throw Error('Expected five distinct room signs')
      }
      await page.screenshot({ path: path.join(OUT, `${lang}-${width}-${name}.png`) })
      const texts = await page.evaluate(collect)
      for (const item of texts) {
        if (!NEUTRAL.test(item.text) && !known[lang].some((re) => re.test(item.text))) report('language', item.text, where)
        if (item.size < 9 && /\p{L}{2}/u.test(item.text)) report('small', item.text, `${where} ${item.size}px`)
        if (item.cut) report('cut', item.text, where)
      }
      texts.forEach((a, i) => texts.slice(i + 1).forEach((b) => {
        if (a.line !== b.line && overlap(a, b)) report('overlap', `${a.text} × ${b.text}`, where)
      }))
    } catch (error) {
      report('error', error.message.split('\n')[0], where)
    }
    await context.close()
  }
}
await Promise.all(LANGS.flatMap((lang) => SIZES.map((size) => visit(lang, size))))
await browser.close()

const lines = [...problems].sort(([a], [b]) => a.localeCompare(b)).map(([key, where]) => `${key}\t${where.length}×  ${where.slice(0, 3).join(' | ')}`)
writeFileSync(path.join(OUT, 'report.tsv'), lines.join('\n') + '\n')
console.log(lines.join('\n') || 'No text problems found')
if (process.argv.includes('--strict') && lines.length) process.exit(1)
