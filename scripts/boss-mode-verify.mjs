// Live check for Boss mode (docs/specs/boss-mode.md): keys, clicks, prompt, paint order and settings
// in a real browser. Own dev server on an empty OFFICE_STATUS_DIR; no real agent is read or changed.
// Usage: node scripts/boss-mode-verify.mjs [--out dir] [--port n]
import { chromium } from 'playwright-core'
import { spawn } from 'child_process'
import { mkdirSync, mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import path from 'path'

const arg = (n, f) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : f }
const OUT = arg('--out', '.pet-shots/boss')
const PORT = Number(arg('--port', '5197'))
const base = `http://localhost:${PORT}`
mkdirSync(OUT, { recursive: true })
const statusDir = mkdtempSync(path.join(tmpdir(), 'avo-boss-'))
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', String(PORT), '--strictPort'], { env: { ...process.env, OFFICE_STATUS_DIR: statusDir, OFFICE_DISABLE_FILE_WATCHER: '1' }, stdio: 'ignore' })
const launch = () => chromium.launch({ headless: true }).catch(() => chromium.launch({ headless: true, channel: 'msedge' }))
let failed = 0
const check = (name, ok, detail = '') => {
  if (!ok) failed++
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail === '' ? '' : ` (${typeof detail === 'string' ? detail : JSON.stringify(detail)})`}`)
}

const AGENTS = { 'claude-a~dev': 'dev', 'claude-b~qa': 'qa', 'codex-c~arch': 'arch', 'claude-d~designer': 'designer' }

async function open(browser, options = {}, query = '?lang=en', seed = true) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, ...options })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => check('no page error', false, e.message))
  await page.addInitScript(() => localStorage.setItem('office-onboarded', '1'))
  await load(page, query, seed)
  return page
}
async function load(page, query = '?lang=en', seed = true) {
  await page.goto(`${base}/${query}`)
  await page.waitForSelector('svg [data-scene-action]')
  await page.evaluate(async ({ AGENTS, seed }) => {
    window.store = (await import('/src/systems/store.js')).useOfficeStore
    window.mv = await import('/src/systems/movementSystem.js')
    window.prefs = await import('/src/systems/bossPreferences.js')
    const s = store.getState()
    const agents = { ...s.agents }, externalStatus = {}
    for (const [id, role] of seed ? Object.entries(AGENTS) : []) {
      const home = mv.HOME_POSITIONS[role]
      agents[id] = { ...agents[role], id, status: 'working', behavior: 'typing', position: { ...home }, targetPosition: { ...home }, isMoving: false }
      externalStatus[id] = { status: 'working', vendor: id.split('-')[0], changedAt: Date.now() }
    }
    store.setState({ isPaused: true, agents, externalStatus })
  }, { AGENTS, seed })
  if (seed) await page.waitForSelector('[data-agent-id]')
}
// Feet of the Boss in scene units, read from what is drawn.
const at = (page) => page.evaluate(() => {
  const g = document.querySelector('[data-boss-body]')
  const m = g && /translate\(([-\d.]+),\s*([-\d.]+)\)/.exec(g.getAttribute('transform'))
  return m && { x: +m[1], y: +m[2] + 16.2 }
})
const client = (page, x, y) => page.evaluate(([x, y]) => {
  const p = new DOMPoint(x, y).matrixTransform(document.querySelector('svg[viewBox="0 0 800 560"]').getScreenCTM())
  return [p.x, p.y]
}, [x, y])
const clickScene = async (page, x, y) => page.mouse.click(...await client(page, x, y))
const near = (a, b, d = 0.6) => a && b && Math.hypot(a.x - b.x, a.y - b.y) <= d
const hold = async (page, key, ms) => { await page.keyboard.down(key); await page.waitForTimeout(ms); await page.keyboard.up(key); await page.waitForTimeout(60) }
// Standing still for 12 drawn frames, however long a frame takes.
async function rest(page) {
  await page.evaluate(() => new Promise((done) => {
    let still = 0
    const tick = () => {
      const boss = document.querySelector('[data-boss="user"]')
      still = !boss || boss.dataset.walking === '1' ? 0 : still + 1
      if (still > 12) done()
      else requestAnimationFrame(tick)
    }
    tick()
  }))
  return at(page)
}
const walk = async (page, x, y) => { await clickScene(page, x, y); return rest(page) }
const group = (page, key) => page.locator(`[data-settings-tab="${key}"]`).click()
const dialogs = (page) => page.locator('[role="dialog"]').count()
const shot = (page, name) => page.screenshot({ path: path.join(OUT, `${name}.png`) })
// What an agent shows, without the parts that belong to the office clock.
const agentsNow = (page) => page.evaluate(() => JSON.stringify(Object.values(store.getState().agents).map(({ id, position, targetPosition, status, behavior, expression, bubble, isMoving, facing }) =>
  ({ id, position, targetPosition, status, behavior, expression, bubble, isMoving, facing }))))

async function openBoss(browser) {
  const page = await open(browser)
  await page.evaluate(() => prefs.updateBossPreferences({ enabled: true, name: 'Sep we sad', look: 'plum' }))
  await page.waitForSelector('[data-boss="user"]')
  return page
}
async function watchFrames(page) {
  await page.evaluate(() => {
    window.seen = { bad: 0, frames: 0, order: 0 }
    const tick = () => {
      const g = document.querySelector('[data-boss="user"]'), body = g?.querySelector('[data-boss-body]')
      if (body) {
        const m = /translate\(([-\d.]+),\s*([-\d.]+)\)/.exec(body.getAttribute('transform'))
        const x = +m[1], y = +m[2] + 16.2
        seen.frames++
        if (!mv.isOnFloor(x, y) || mv.isOnObstacle(x, y)) seen.bad++
        const row = [...g.parentNode.children]
        for (const n of row.filter((n) => n.hasAttribute('data-agent-id'))) {
          const ay = +/,\s*([-\d.]+)\)/.exec(n.getAttribute('transform'))[1]
          // 3 units of slack: the order follows on the next frame.
          if (row.indexOf(n) < row.indexOf(g) ? ay > y + 3 : ay < y - 3) seen.order++
        }
      }
      requestAnimationFrame(tick)
    }
    tick()
  })
}
async function checkFrames(page, label, atLeast) {
  const seen = await page.evaluate(() => window.seen)
  check(`AC3 AC4 no drawn frame off the floor or in furniture, ${label}`, seen.bad === 0 && seen.frames > atLeast, seen)
  check(`AC15 painted in depth order in every frame, ${label}`, seen.order === 0)
}

async function settings(browser) {
  const page = await open(browser)
  // ── Off ──
  await hold(page, 'd', 200)
  await clickScene(page, 300, 290)
  check('AC1 off: no Boss, prompt or live region', await page.locator('[data-boss], [data-boss-prompt], [data-boss-live]').count() === 0)
  await page.evaluate(() => store.setState({ activeEvent: { id: 'boss-visit', duration: 10000 } }))
  await page.waitForTimeout(2500)
  check('AC1 off: boss-visit draws its boss', await page.locator('[data-visitor="boss"]').count() === 1)
  await shot(page, '1-scripted-boss')
  await page.evaluate(() => prefs.updateBossPreferences({ enabled: true }))
  await page.waitForTimeout(100)
  check('AC9 turning it on removes the scripted boss at once', await page.locator('[data-visitor="boss"]').count() === 0 && await page.locator('[data-boss="user"]').count() === 1)
  check('AC9 the banner about him ends too', await page.evaluate(() => store.getState().activeEvent) === null && await page.getByText('Boss Walk-by').count() === 0)
  await page.evaluate(() => prefs.updateBossPreferences({ enabled: false }))

  // ── Settings ──
  const count = () => page.locator('.roster .pill').count()
  await page.locator('[data-settings-toggle]').click()
  await group(page, 'office')
  const before = await count()
  await group(page, 'characters')
  await page.locator('[data-boss-switch]').click()
  check('AC2 appears at the entrance', near(await at(page), { x: 115, y: 115 }), await at(page))
  await page.locator('[data-boss-name]').click()
  await page.keyboard.type('Sep we sad  ')
  await page.keyboard.press('ArrowRight')
  await page.locator('[data-boss-look-option="plum"]').click()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowLeft') // the keys choose a look: back to plum
  await page.waitForTimeout(200)
  check('AC6 typing a name and keys in the open settings do not move the Boss', near(await at(page), { x: 115, y: 115 }))
  check('AC6 Space in the name field does not pause or resume', await page.evaluate(() => store.getState().isPaused) === true)
  check('AC12 name is trimmed, look applies', await page.locator('[data-boss="user"]').evaluate((g) => g.getAttribute('aria-label') + '|' + g.dataset.bossLook) === 'Sep we sad|plum')
  await shot(page, '2-settings')
  await group(page, 'office')
  check('AC2 the running list does not count the Boss', before === 4 && await count() === 4, { before, after: await count() })
  await clickScene(page, 300, 60)
  await page.waitForTimeout(300)
  check('AC5 a click that closes the settings does not walk', await dialogs(page) === 0 && near(await at(page), { x: 115, y: 115 }))
}

async function keys(browser) {
  const page = await openBoss(browser)
  // ── Keys ──
  // Timed inside the page, frame by frame, so that the other groups do not disturb the result.
  const timing = page.evaluate(() => new Promise((done) => {
    const x = () => +/translate\(([-\d.]+)/.exec(document.querySelector('[data-boss-body]').getAttribute('transform'))[1]
    const from = x()
    let moving = null
    const tick = (now) => {
      if (moving === null && x() !== from) moving = { now, x: x() }
      if (moving && now - moving.now > 500) done((x() - moving.x) / (now - moving.now) * 1000)
      else requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }))
  await page.keyboard.down('d')
  const speed = await timing
  await page.keyboard.up('d')
  check('AC4 a held key walks right, at about 120 units a second', speed > 85 && speed < 135, Math.round(speed))
  check('AC11 it walks while the office is paused', await page.evaluate(() => store.getState().isPaused) === true && speed > 85)
  await hold(page, 'ArrowUp', 1500)
  const top = await at(page)
  check('AC4 stops at the wall', top.y > 14 && top.y < 18, top)
  await page.keyboard.down('ArrowUp')
  await hold(page, 'ArrowRight', 400)
  await page.keyboard.up('ArrowUp')
  const slid = await at(page)
  check('AC4 slides along the wall', slid.x > top.x + 15 && Math.abs(slid.y - top.y) < 1.5, slid)
  await page.keyboard.down('a')
  await page.waitForTimeout(100)
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await page.waitForTimeout(50)
  const blurred = await at(page)
  await page.waitForTimeout(300)
  check('AC4 a held key is released when the window loses focus', near(await at(page), blurred, 0.01))
  await page.keyboard.up('a')
  const still = await at(page)
  for (const chord of ['Control+ArrowRight', 'Alt+ArrowDown', 'Shift+Tab']) await page.keyboard.press(chord)
  check('AC6 modifier chords do nothing', near(await at(page), still))
  const lang = await page.evaluate(() => document.documentElement.lang + localStorage.getItem('office-locale'))
  await page.evaluate(() => document.activeElement?.blur())
  await page.keyboard.press('Space')
  const resumed = await page.evaluate(() => store.getState().isPaused) === false
  await page.keyboard.press('Space')
  await page.keyboard.press('l')
  await page.waitForTimeout(100)
  const changed = await page.locator('[data-settings-toggle]').getAttribute('aria-label')
  await page.keyboard.press('l')
  check('AC6 Space still pauses and L still switches language', resumed && !changed.startsWith('Settings'), { changed, lang })
}

async function floorClicks(browser) {
  const page = await openBoss(browser)
  // ── Clicks ──
  await watchFrames(page)
  for (const [x, y] of [[300, 290], [705, 300], [240, 520], [700, 480], [240, 385]]) {
    check(`AC3 a floor click walks to (${x}, ${y})`, near(await walk(page, x, y), { x, y }), await at(page))
  }
  const table = await walk(page, 610, 380)
  check('AC3 a click on a wall walks to the nearest floor', near(table, { x: 610, y: 380 }, 20), table)
  await clickScene(page, 300, 180)
  await page.waitForTimeout(400)
  await hold(page, 'ArrowLeft', 80)
  const cancelled = await at(page)
  await page.waitForTimeout(400)
  check('a key press cancels a click route', near(await at(page), cancelled, 0.01) && !near(cancelled, { x: 300, y: 180 }, 5))
  await checkFrames(page, 'while walking', 500)
}

async function ownClicks(browser) {
  const page = await openBoss(browser)
  await walk(page, 300, 180)
  await page.evaluate(async () => (await import('/src/systems/cozyPreferences.js')).setCozyInteractionsEnabled(true))
  const spot = await at(page)
  const targets = {
    whiteboard: '[data-scene-action="whiteboard"]', 'coffee machine': '[data-scene-action="coffee"]',
    postcard: '[data-scene-cozy="postcard"]', star: '[data-scene-cozy="star"]', pet: '[data-office-pet]',
    plant: '[data-cozy-plant]', agent: '[data-agent-id="codex-c~arch"]',
  }
  for (const [name, selector] of Object.entries(targets)) {
    const box = await page.locator(selector).first().boundingBox()
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await page.waitForTimeout(250)
    check(`AC5 clicking the ${name} does not move the Boss`, near(await at(page), spot, 0.01))
    await page.keyboard.press('Escape')
    await page.waitForTimeout(80)
  }
  await page.locator('text=GO').first().click()
  await page.waitForTimeout(200)
  check('AC5 clicking the deploy button does not move the Boss', near(await at(page), spot, 0.01))
  await page.evaluate(async () => {
    (await import('/src/systems/cozyPreferences.js')).setCozyInteractionsEnabled(false)
    store.setState({ activeEvent: null })
  })
  const pet = await page.locator('[data-office-pet]').boundingBox()
  await page.mouse.click(pet.x + pet.width / 2, pet.y + pet.height / 2)
  await page.waitForTimeout(200)
  check('AC5 also with small interactions off, the pet keeps its click', near(await at(page), spot, 0.01))
}

async function promptAndBox(browser) {
  const page = await openBoss(browser)
  // ── Prompt and inspector ──
  const agentsBefore = await agentsNow(page)
  await page.evaluate(() => {
    window.said = []
    const region = document.querySelector('[data-boss-live]')
    new MutationObserver(() => { if (region.textContent) said.push(region.textContent) }).observe(region, { childList: true, characterData: true, subtree: true })
  })
  await walk(page, 375, 385)
  const prompt = page.locator('[data-boss-prompt]')
  check('AC7 the prompt appears for the agent in range', await prompt.getAttribute('data-boss-prompt') === 'claude-a~dev')
  await page.waitForTimeout(700)
  const live = await page.locator('[data-boss-live]').textContent()
  check('AC7 the live region announces it, outside the SVG', /is in range\. Press E/.test(live) && await page.locator('svg [data-boss-live]').count() === 0, live)
  await shot(page, '3-prompt')
  await page.keyboard.press('e')
  await page.waitForTimeout(150)
  const box = page.locator('[data-office-chat]')
  check('E opens the dialogue box and hides the prompt', await box.count() === 1 && !await prompt.isVisible())
  check('AC8 no quip', await page.locator('[data-agent-id] [role="status"]').count() === 0)
  await shot(page, '4-dialogue-box')
  const stood = await at(page)
  await hold(page, 'ArrowRight', 300)
  check('the Boss stands still while the box is open', near(await at(page), stood, 0.01))
  await clickScene(page, 80, 290)
  await page.waitForTimeout(300)
  check('a scene click with the box open does nothing', await box.count() === 1 && near(await at(page), stood, 0.01))
  await page.keyboard.press('Escape')
  await page.waitForTimeout(50)
  check('Escape closes it and the prompt returns at once', await dialogs(page) === 0 && await prompt.isVisible())
  await prompt.click()
  await page.waitForTimeout(150)
  check('a click on the prompt opens the box', await box.count() === 1 && near(await at(page), stood, 0.01))
  await page.keyboard.press('Escape')
  await page.waitForTimeout(700)
  const said = await page.evaluate(() => window.said.filter((text) => text.startsWith('Developer')))
  check('AC7 announced once, not again when the box closes', said.length === 1, said)
  await prompt.focus()
  await page.keyboard.press('Enter')
  await page.waitForTimeout(150)
  check('Enter on the prompt opens it too', await box.count() === 1)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(100)
  check('focus returns to the prompt', await page.evaluate(() => document.activeElement?.hasAttribute('data-boss-prompt')))
  await page.evaluate(() => store.getState().setSelectedAgent('claude-a~dev'))
  await page.waitForTimeout(80)
  check('the inspector hides the prompt too', await page.locator('svg [role="dialog"]').count() === 1 && !await prompt.isVisible())
  await clickScene(page, 80, 290)
  await page.waitForTimeout(300)
  check('AC5 a scene click with the inspector open only closes it', await dialogs(page) === 0 && near(await at(page), stood, 0.01))
  check('AC8 no agent changed', await agentsNow(page) === agentsBefore)
  await page.evaluate(() => store.setState((s) => ({ agents: { ...s.agents, 'claude-a~dev': { ...s.agents['claude-a~dev'], isMoving: true } } })))
  await page.waitForTimeout(80)
  check('AC7 the prompt goes when the agent starts moving', await prompt.count() === 0)
  await page.evaluate(() => store.setState((s) => ({ agents: { ...s.agents, 'claude-a~dev': { ...s.agents['claude-a~dev'], isMoving: false } } })))
}

async function paintAndRoster(browser) {
  const page = await openBoss(browser)
  // ── Paint order, with the dog on screen ──
  await watchFrames(page)
  await page.evaluate(() => store.setState({ activeEvent: { id: 'dog-visit', duration: 18000 } }))
  await walk(page, 340, 300)
  await shot(page, '5-behind-with-dog')
  for (const [x, y] of [[395, 300], [395, 180], [300, 385]]) await walk(page, x, y)
  await page.evaluate(() => store.setState({ activeEvent: null }))
  const order = () => page.evaluate(() => {
    const row = [...document.querySelector('[data-boss="user"]').parentNode.children]
    return row.findIndex((n) => n.dataset.agentId === 'claude-a~dev') < row.findIndex((n) => n.dataset.boss)
  })
  const inFront = await order()
  await page.evaluate(() => store.setState((s) => ({ agents: { ...s.agents, 'claude-a~dev': { ...s.agents['claude-a~dev'], position: { x: 340, y: 392 }, targetPosition: { x: 340, y: 392 } } } })))
  await page.waitForTimeout(100)
  check('AC15 the order follows an agent that moves while the Boss stands still', inFront === true && await order() === false)
  await checkFrames(page, 'with the dog', 300)

  // ── Roster, storage, reload ──
  const parked = await at(page)
  const roster = (on) => page.evaluate((on) => store.setState({ rosterMode: on }), on)
  await roster(true)
  await page.waitForTimeout(100)
  const hidden = await page.locator('[data-boss], [data-boss-live]').count() === 0
  await hold(page, 'd', 300)
  await roster(false)
  await page.waitForSelector('[data-boss="user"]')
  check('AC13 AC14 hidden in the roster with its keys off, and back in the same place', hidden && near(await at(page), parked, 0.01))
  await page.waitForTimeout(2200) // autosave
  const saved = await page.evaluate(() => ({ boss: localStorage.getItem('avo.boss'), others: Object.entries(localStorage).filter(([k, v]) => k !== 'avo.boss' && /boss|Sep we sad/i.test(k + v)).map(([k]) => k), inStore: Object.keys(store.getState()).filter((k) => /boss/i.test(k)) }))
  check('AC2 AC13 only the settings are saved', saved.boss === '{"enabled":true,"name":"Sep we sad","look":"plum"}' && !saved.others.length && !saved.inStore.length, saved)
  await load(page)
  check('AC12 on, name and look survive a reload; the position does not', near(await at(page), { x: 115, y: 115 }) && await page.locator('[data-boss="user"]').evaluate((g) => g.getAttribute('aria-label') + '|' + g.dataset.bossLook) === 'Sep we sad|plum')
  await page.goto(`${base}/?lang=en&mode=panel`)
  await page.waitForSelector('svg [data-scene-action]')
  await page.waitForTimeout(300)
  check('AC14 no Boss in panel mode', await page.locator('[data-boss], [data-boss-prompt], [data-boss-live]').count() === 0)
}

async function reducedMotion(browser) {
  // ── Reduced motion and an empty office ──
  const page = await open(browser, { reducedMotion: 'reduce' }, '?lang=en', false)
  await page.locator('[data-settings-toggle]').click()
  await group(page, 'help')
  check('AC16 the help lists the Boss keys', await page.getByText('Walk in Boss mode').isVisible() && await page.getByText('Talk to an agent in Boss mode').isVisible())
  await shot(page, '8-help')
  await page.reload()
  await load(page, '?lang=en', false)
  await page.evaluate(() => prefs.updateBossPreferences({ enabled: true }))
  await page.waitForSelector('[data-boss="user"]')
  check('AC2 the Boss is there in an empty office', await page.locator('[data-agent-id]').count() === 0 && near(await at(page), { x: 115, y: 115 }))
  await clickScene(page, 300, 290)
  await page.waitForTimeout(60)
  check('AC10 reduced motion: a click places the Boss at once', near(await at(page), { x: 300, y: 290 }), await at(page))
  await page.keyboard.down('ArrowRight')
  await page.waitForTimeout(300)
  const bob = await page.locator('[data-boss] .avo-pixel-walk-bob').count()
  await page.keyboard.up('ArrowRight')
  check('AC10 reduced motion: held keys walk without a bob', (await at(page)).x > 315 && bob === 0, await at(page))
  await shot(page, '6-empty-reduced')
}

async function smallWindow(browser) {
  // ── A narrow window: labels grow, the name stays inside ──
  const page = await open(browser, { viewport: { width: 480, height: 420 } })
  await page.evaluate(() => prefs.updateBossPreferences({ enabled: true, name: 'A very long boss name 24', look: 'green' }))
  await page.waitForSelector('[data-boss="user"]')
  await page.waitForTimeout(700)
  await walk(page, 20, 540)
  const fits = await page.evaluate(() => {
    const t = document.querySelector('[data-boss="user"] text').getBoundingClientRect(), s = document.querySelector('svg[viewBox="0 0 800 560"]').getBoundingClientRect()
    return t.left >= s.left - 1 && t.bottom <= s.bottom + 1
  })
  check('the name stays inside a small window', fits)
  await walk(page, 170, 400)
  await shot(page, '7-small')
}

try {
  for (let up = false, end = Date.now() + 40000; !up;) {
    if (Date.now() > end) throw new Error('dev server did not start')
    try { up = (await fetch(base + '/')).ok } catch { await new Promise((r) => setTimeout(r, 300)) }
  }
  // Each group has its own browser, so its own storage, office and drawing process. They run at the same
  // time, a few at once: with more, frames get too slow for a walking check.
  const groups = [floorClicks, paintAndRoster, keys, promptAndBox, ownClicks, settings, reducedMotion, smallWindow]
  const lane = async () => {
    for (let group; (group = groups.shift());) {
      const browser = await launch()
      await group(browser).catch((error) => { failed++; console.error(`FAIL ${group.name}`, error) })
      await browser.close()
    }
  }
  await Promise.all([lane(), lane(), lane(), lane()])
} catch (error) {
  failed++
  console.error(error)
} finally {
  server.kill()
  try { rmSync(statusDir, { recursive: true, force: true }) } catch { /* the server may still hold it */ }
}
console.log(failed ? `${failed} failed` : 'all passed')
process.exit(failed ? 1 : 0)
