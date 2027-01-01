// Live check for the settings panel (docs/specs/settings-panel.md): every control, the keys, the memory
// of the last group, the size limits, reduced motion and the free scene, in a real browser. Own dev
// server on an empty OFFICE_STATUS_DIR; no real agent is read or changed.
// Usage: node scripts/settings-panel-verify.mjs [--out dir] [--port n]
import { chromium } from 'playwright-core'
import { spawn } from 'child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import path from 'path'

const arg = (n, f) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : f }
const OUT = arg('--out', '.pet-shots/settings')
const PORT = Number(arg('--port', '5195'))
const base = `http://localhost:${PORT}`
mkdirSync(OUT, { recursive: true })
const statusDir = mkdtempSync(path.join(tmpdir(), 'avo-settings-'))
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', String(PORT), '--strictPort'], { env: { ...process.env, OFFICE_STATUS_DIR: statusDir, OFFICE_DISABLE_FILE_WATCHER: '1' }, stdio: 'ignore' })
const launch = () => chromium.launch({ headless: true }).catch(() => chromium.launch({ headless: true, channel: 'msedge' }))
let failed = 0, passed = 0
const check = (name, ok, detail = '') => {
  if (ok) passed++
  else failed++
  // Measurements are only worth reading when something is wrong.
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok || detail === '' ? '' : ` (${typeof detail === 'string' ? detail : JSON.stringify(detail)})`}`)
}

const GROUPS = ['office', 'look', 'characters', 'general', 'help']
const AGENTS = { 'claude-a~dev': 'dev', 'claude-b~qa': 'qa', 'codex-c~arch': 'arch', 'claude-d~designer': 'designer' }
const BOSS_ON = { 'avo.boss': '{"enabled":true,"name":"","look":"navy"}' }
const en = JSON.parse(readFileSync('src/locales/en.json', 'utf8'))

async function open(browser, { storage = {}, init, lang = 'en', ...options } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 }, ...options })
  const page = await ctx.newPage()
  page.setDefaultTimeout(8000)
  page.on('pageerror', (e) => check('no page error', false, e.message))
  // Only on the first load: a reload has to keep what the panel stored.
  await page.addInitScript((storage) => {
    if (sessionStorage.getItem('ready')) return
    sessionStorage.setItem('ready', '1')
    for (const [key, value] of Object.entries(storage)) localStorage.setItem(key, value)
  }, { 'office-onboarded': '1', 'office-lang': lang, ...storage })
  if (init) await page.addInitScript(init)
  await page.goto(`${base}/`)
  await gear(page).waitFor()
  await page.evaluate(async (AGENTS) => {
    window.store = (await import('/src/systems/store.js')).useOfficeStore
    const mv = await import('/src/systems/movementSystem.js')
    const s = store.getState()
    const agents = { ...s.agents }, externalStatus = {}
    for (const [id, role] of Object.entries(AGENTS)) {
      const home = mv.HOME_POSITIONS[role]
      agents[id] = { ...agents[role], id, status: 'working', behavior: 'typing', position: { ...home }, targetPosition: { ...home }, isMoving: false }
      externalStatus[id] = { status: 'working', vendor: id.split('-')[0], changedAt: Date.now() }
    }
    store.setState({ agents, externalStatus })
  }, AGENTS)
  return page
}
const gear = (page) => page.locator('[data-settings-toggle]')
const tab = (page, key) => page.locator(`[data-settings-tab="${key}"]`)
const inGroup = (page, key) => page.locator(`[data-settings-group="${key}"]`)
const isOpen = async (page) => await page.locator('[data-settings-panel]').count() === 1
const choose = async (page, key) => { await tab(page, key).click(); await inGroup(page, key).waitFor() }
const openAt = async (page, key) => { if (!await isOpen(page)) await gear(page).click(); await choose(page, key) }
const saved = (page, key) => page.evaluate((key) => localStorage.getItem(key), key)
const state = (page, key) => page.evaluate((key) => store.getState()[key], key)
const settle = (page) => page.waitForTimeout(100)
const shot = (page, name) => page.screenshot({ path: path.join(OUT, `${name}.png`) })
const waiting = (page, on) => page.evaluate((status) => store.setState((s) => ({
  agents: { ...s.agents, 'claude-b~qa': { ...s.agents['claude-b~qa'], status } },
  externalStatus: { ...s.externalStatus, 'claude-b~qa': { ...s.externalStatus['claude-b~qa'], status } },
})), on ? 'awaiting-approval' : 'working')
const focused = (page) => page.evaluate(() => {
  const el = document.activeElement
  return el.dataset.settingsTab ?? (el.hasAttribute('data-settings-toggle') ? 'gear' : el.hasAttribute('data-settings-close') ? 'close'
    : el.closest('[data-settings-group]') ? 'group' : el.tagName)
})
const isPicked = async (locator) => await locator.getAttribute('aria-checked') === 'true'

// A switch is clicked on the text of its label, then near both ends of its row. `read` returns what
// has to change with it: the state of the office, the stored value and what is drawn.
async function checkSwitch(page, group, name, read, { on, off }) {
  const row = group.getByRole('switch', { name, exact: true })
  const at = async () => JSON.stringify([await row.getAttribute('aria-checked'), ...await read()])
  const want = (value) => JSON.stringify([String(value), ...(value ? on : off)])
  let value = await isPicked(row)
  const steps = [
    ['a click on its label text', () => row.getByText(name, { exact: true }).click()],
    ['a click on the left end of its row', () => row.click({ position: { x: 4, y: 6 } })],
    ['a click on the right end of its row', async () => row.click({ position: { x: (await row.boundingBox()).width - 4, y: 6 } })],
    ['Space', async () => { await row.focus(); await page.keyboard.press('Space') }],
  ]
  for (const [how, act] of steps) {
    value = !value
    await act()
    await settle(page)
    check(`AC2 AC3 "${name}" turns ${value ? 'on' : 'off'} with ${how}`, await at() === want(value), `${await at()}, want ${want(value)}`)
  }
  check(`AC6 the panel stays open after "${name}"`, await isOpen(page))
}

async function officeGroup(browser) {
  const page = await open(browser)
  await gear(page).click()
  const g = inGroup(page, 'office')
  check('AC1 the first time it opens on Office', await g.count() === 1 && await tab(page, 'office').getAttribute('aria-selected') === 'true')
  const tabs = await page.locator('[data-settings-tab]').evaluateAll((n) => n.map((el) => el.dataset.settingsTab))
  check('AC1 five groups, in order', tabs.join() === GROUPS.join(), tabs)
  for (const key of GROUPS) {
    await choose(page, key)
    const shown = await page.locator('[data-settings-group]').evaluateAll((n) => n.map((el) => el.dataset.settingsGroup))
    check(`AC1 only ${key} is shown`, shown.join() === key, shown)
    const text = await page.locator('[data-settings-panel]').innerText()
    check(`"Left out": no workflow demo and no character style in ${key}`, !/workflow|character style|classic|pixel/i.test(text) && await page.locator('[data-appearance-option], [data-appearance-status]').count() === 0, text)
  }
  await choose(page, 'office')
  check('AC2 the clock and the connection', /\d\d:\d\d/.test(await g.innerText()) && await g.getByRole('button', { name: en.aria.health }).count() === 1)
  const event = await page.evaluate(async () => {
    store.setState({ activeEvent: { id: 'dog-visit', duration: 18000 } })
    return (await import('/src/i18n.js')).eventName('dog-visit')
  })
  check('AC2 the current event', await g.getByText(event).isVisible(), event)
  check('AC2 the running agents', await page.locator('.roster .pill').count() === 4)
  await waiting(page, true)
  await settle(page)
  check('AC2 the waiting notice', await g.locator('[data-attention-strip]').isVisible())

  for (const [name, paused] of [[en.aria.pause, true], [en.aria.resume, false]]) {
    await g.getByRole('button', { name, exact: true }).click()
    await settle(page)
    check(`AC2 AC6 "${name}" applies, is stored and leaves the panel open`, await state(page, 'isPaused') === paused && await saved(page, 'office-paused') === String(paused) && await isOpen(page))
  }
  const view = (name) => g.getByRole('radio', { name, exact: true })
  check('AC5 View shows that Office is active', await isPicked(view('Office')) && !await isPicked(view('List')))
  for (const [name, other, list, stored] of [['List', 'Office', true, 'roster'], ['Office', 'List', false, 'office']]) {
    await view(name).click()
    await settle(page)
    const office = await page.locator('svg [data-scene-action]').count() > 0
    check(`AC2 AC5 AC6 View ${name} applies, is stored and leaves the panel open`, await isPicked(view(name)) && !await isPicked(view(other)) && await state(page, 'rosterMode') === list && await saved(page, 'office-view') === stored && office === !list && await isOpen(page))
    await view(name).click()
    await settle(page)
    check(`AC5 a second click on ${name} changes nothing`, await state(page, 'rosterMode') === list)
  }
}

// How far the knob is from the left end of its switch.
const knobX = (row) => row.evaluate((el) => {
  const knob = [...el.querySelectorAll('*')].map((n) => n.getBoundingClientRect()).filter((r) => r.width >= 12 && r.width <= 20 && Math.abs(r.width - r.height) < 1).at(-1)
  return knob && Math.round(knob.x - el.getBoundingClientRect().x)
})
async function lookGroup(browser) {
  const page = await open(browser, { storage: { 'avo.theme': 'default' } })
  await openAt(page, 'office')
  await page.waitForTimeout(500)
  const files = []
  page.on('request', (r) => { if (!r.url().startsWith('data:') && !/\/api\//.test(r.url())) files.push(r.url()) })
  await choose(page, 'look')
  await page.waitForTimeout(500)
  check('AC4 the pictures load nothing from the network', files.length === 0, files)
  const g = inGroup(page, 'look')
  const TINTS = { winter: 'rgb(150,180,210)', autumn: 'rgb(214,150,96)' }
  // Lighting first: at night it may use up the tint of a theme.
  await checkSwitch(page, g, en.settings.lighting, async () => [await state(page, 'lightingEnabled'), await saved(page, 'avo.lighting.enabled')], { on: [true, 'on'], off: [false, 'off'] })
  const marks = (card) => card.locator('svg').count()
  for (const id of ['winter', 'autumn', 'auto', 'default']) {
    const name = en.settings.themeNames[id]
    const card = g.getByRole('radio', { name, exact: true })
    const before = await marks(card)
    check(`AC4 theme "${name}" has a picture and a visible name`, before === 1 && await card.getByText(name).isVisible())
    await card.click()
    await settle(page)
    const drawn = await page.evaluate((tints) => tints.filter((fill) => [...document.querySelectorAll('svg rect')].some((r) => r.getAttribute('fill') === fill && !r.closest('[data-settings-panel]'))), Object.values(TINTS))
    const tint = id === 'auto' ? true : drawn.join() === (TINTS[id] ?? '')
    check(`AC2 AC6 theme "${name}" applies, is stored and leaves the panel open`, await isPicked(card) && await state(page, 'theme') === id && await saved(page, 'avo.theme') === id && tint && await isOpen(page), { drawn })
    check(`"${name}" is the only one selected, with a mark besides its border`, await g.getByRole('radio', { checked: true }).count() === 1 && await marks(card) === before + 1)
  }
  await checkSwitch(page, g, en.settings.weather, async () => [await state(page, 'weatherEffects'), await saved(page, 'office-weather')], { on: [true, 'on'], off: [false, 'off'] })
  const weather = g.getByRole('switch', { name: en.settings.weather })
  const knob = {}
  for (let i = 0; i < 2; i++) {
    await weather.click()
    await page.waitForTimeout(250)
    knob[await weather.getAttribute('aria-checked')] = await knobX(weather)
  }
  check('AC3 the knob is at the right when on and at the left when off', knob.true - knob.false >= 14, knob)
}

async function charactersGroup(browser) {
  const page = await open(browser)
  await openAt(page, 'characters')
  const g = inGroup(page, 'characters')
  const boss = page.locator('[data-boss="user"]')
  const details = g.locator('[data-boss-name], [data-boss-look-option]')
  check('AC2 no name or look while Boss mode is off', await details.count() === 0)
  await checkSwitch(page, g, en.boss.mode, async () => [JSON.parse(await saved(page, 'avo.boss') ?? '{}').enabled, await boss.count(), await details.count()], { on: [true, 1, 4], off: [false, 0, 0] })
  await g.locator('[data-boss-switch]').click()
  await g.locator('[data-boss-name]').click()
  await page.keyboard.type('Big boss l ')
  for (const look of ['plum', 'green', 'navy']) {
    const option = g.locator(`[data-boss-look-option="${look}"]`)
    await option.click()
    await settle(page)
    check(`AC2 Boss look ${look} applies and is stored`, await isPicked(option) && await boss.getAttribute('data-boss-look') === look && JSON.parse(await saved(page, 'avo.boss')).look === look && (await option.innerText()).trim() === en.boss.looks[look])
  }
  check('AC2 the Boss name applies and is stored', await boss.getAttribute('aria-label') === 'Big boss l' && JSON.parse(await saved(page, 'avo.boss')).name === 'Big boss l')
  check('AC2 typing in the name does not pause or change the language', await state(page, 'isPaused') === false && await page.locator('html').getAttribute('lang') === 'en')

  const pet = page.locator('[data-office-pet]')
  const skins = g.getByRole('radiogroup', { name: en.settings.petSkin }).getByRole('radio')
  await checkSwitch(page, g, en.settings.pet, async () => [await state(page, 'officePet'), await saved(page, 'office-pet'), await pet.count(), await skins.count()], { on: [true, 'on', 1, 6], off: [false, 'off', 0, 0] })
  // The cat is the default, which is stored only after another choice.
  const [cat, ...others] = Object.entries(en.settings.skin)
  for (const [id, label] of [...others, cat, others[0]]) {
    const card = skins.and(g.getByRole('radio', { name: label, exact: true }))
    await card.click()
    await settle(page)
    check(`AC2 AC6 pet skin "${label}" applies, is stored and leaves the panel open`, await isPicked(card) && await pet.getAttribute('data-pet-type') === id && await saved(page, 'office-pet-type') === id && await isOpen(page))
  }
  await page.reload()
  await gear(page).waitFor()
  check('AC2 the choices survive a reload', await boss.getAttribute('aria-label') === 'Big boss l' && await pet.getAttribute('data-pet-type') === others[0][0])
}

// A stand-in for the browser's permission, which a page can ask for but not set.
const permission = (first) => `window.Notification = class { static permission = '${first}'; static async requestPermission() { return (Notification.permission = 'granted') } }`
async function generalGroup(browser) {
  const page = await open(browser, { init: permission('default') })
  await openAt(page, 'general')
  const g = inGroup(page, 'general')
  await checkSwitch(page, g, en.settings.soundscape, async () => [await state(page, 'soundscapeEnabled'), await saved(page, 'avo.sound.enabled')], { on: [true, 'on'], off: [false, 'off'] })
  await checkSwitch(page, g, en.cozy.enable, async () => [await saved(page, 'avo.cozyInteractions')], { on: ['1'], off: ['0'] })
  const enable = (page) => inGroup(page, 'general').getByRole('button', { name: en.settings.enable })
  check('AC2 notifications can be enabled', await enable(page).count() === 1 && await g.getByText(en.settings.notifications).isVisible())
  await enable(page).click()
  await settle(page)
  check('AC8 the focus stays in the panel after Enable', await focused(page) === 'group', await focused(page))
  check('AC2 granted notifications say "On" as text, not as a switch', await enable(page).count() === 0 && await g.getByText(en.settings.on, { exact: true }).isVisible()
    && await g.getByRole('switch', { name: en.settings.notifications }).count() === 0 && await isOpen(page))
  const language = g.locator('[data-language-setting]')
  for (const [value, title] of [['vi', 'Cài đặt'], ['en', 'Settings'], ['auto', 'Settings']]) {
    await language.selectOption(value)
    await page.waitForFunction((title) => document.querySelector('[data-settings-toggle]').getAttribute('aria-label').startsWith(title), title).catch(() => {})
    const now = { html: await page.locator('html').getAttribute('lang'), gear: await gear(page).getAttribute('aria-label'), stored: await saved(page, 'office-lang'), shown: await language.inputValue() }
    check(`AC2 AC6 language ${value} applies, is stored and leaves the panel open`, now.html === (value === 'auto' ? 'en' : value) && now.gear.startsWith(title) && now.stored === (value === 'auto' ? null : value) && now.shown === value && await isOpen(page), now)
  }
  const blocked = await open(browser, { init: permission('denied') })
  await openAt(blocked, 'general')
  const text = await inGroup(blocked, 'general').innerText()
  check('blocked notifications say so, and where to allow them', text.includes(en.settings.blocked) && /browser settings/i.test(text) && await enable(blocked).count() === 0, text)
  await shot(blocked, 'general-blocked')
  const none = await open(browser, { init: 'delete window.Notification' })
  await openAt(none, 'general')
  check('notifications are left out where the browser has none', await inGroup(none, 'general').getByText(en.settings.notifications).count() === 0)
}

async function helpGroup(browser) {
  const page = await open(browser)
  await page.evaluate(() => store.setState((s) => ({
    dailyDoneLedger: { ...s.dailyDoneLedger, counts: { dev: 7 } }, dailyBlockedLedger: { ...s.dailyBlockedLedger, counts: { qa: 3 } }, tokens: { ctx: 45200, out: 812, model: 'test-model' },
  })))
  await openAt(page, 'help')
  const g = inGroup(page, 'help')
  const text = await g.innerText(), caps = await g.locator('kbd').allInnerTexts()
  check('AC15 key caps for Space, L, E, WASD and the arrows', ['Space', 'L', 'E', 'W', 'A', 'S', 'D', '↑', '↓', '←', '→'].every((key) => caps.includes(key)), caps)
  check("AC15 today's numbers, tokens and platform", ['7', '3', '45,200', '812', 'test-model', en.ui.platforms.browser].every((part) => text.split('\n').includes(part)), text)
  const testPanel = page.getByText(en.ui.testHint)
  await checkSwitch(page, g, en.settings.testPanel, async () => [await testPanel.count()], { on: [1], off: [0] })
  await g.getByRole('switch', { name: en.settings.testPanel }).click()
  await page.locator('[data-settings-close]').click()
  check('AC2 the test panel outlives the settings', await testPanel.isVisible())
  await page.getByRole('button', { name: en.statusLabels.blocked, exact: true }).first().click()
  check('AC2 and sets a status', await page.evaluate(() => Object.keys(store.getState().externalStatus).some((id) => store.getState().agents[id].status === 'blocked')))

  const first = await open(browser, { storage: { 'office-onboarded': '' } })
  const card = first.getByText(en.onboarding.description)
  check('AC15 the first-run card shows', await card.isVisible() && await first.getByText(en.onboarding.shortcutPause).isVisible())
  await first.getByRole('button', { name: en.onboarding.gotIt }).click()
  check('AC15 and goes away for good', await card.count() === 0 && await saved(first, 'office-onboarded') === '1')
}

async function keyboard(browser) {
  const page = await open(browser, { storage: BOSS_ON })
  const boss = () => page.locator('[data-boss-body]').getAttribute('transform')
  await gear(page).focus()
  await page.keyboard.press('Enter')
  await settle(page)
  const stood = await boss()
  check('AC8 opening focuses the selected tab', await focused(page) === 'office', await focused(page))
  check('AC8 tabs for a screen reader', await page.evaluate(() => {
    const list = document.querySelector('[data-settings-panel] [role="tablist"]'), tabs = [...document.querySelectorAll('[data-settings-tab]')]
    const shown = document.querySelector('[data-settings-panel] [role="tabpanel"]'), on = tabs.filter((t) => t.getAttribute('aria-selected') === 'true')
    return tabs.every((t) => t.getAttribute('role') === 'tab' && list.contains(t)) && on.length === 1 && tabs.filter((t) => t.tabIndex === 0).length === 1
      && !!shown.id && on[0].getAttribute('aria-controls') === shown.id && !!on[0].id && shown.getAttribute('aria-labelledby') === on[0].id
  }))
  check('AC7 AC8 a named dialog, not a modal one', await page.getByRole('dialog', { name: en.aria.settings }).count() === 1 && await page.locator('[aria-modal="true"]').count() === 0)
  const keys = [['ArrowDown', 'look'], ['ArrowRight', 'characters'], ['ArrowUp', 'look'], ['ArrowLeft', 'office'], ['End', 'help'], ['ArrowDown', 'office'], ['ArrowUp', 'help'], ['Home', 'office']]
  for (const [key, want] of keys) {
    await page.keyboard.press(key)
    await settle(page)
    check(`AC8 ${key} moves to ${want} and selects it`, await focused(page) === want && await inGroup(page, want).count() === 1 && await tab(page, want).getAttribute('aria-selected') === 'true', await focused(page))
  }
  for (const key of GROUPS) {
    await choose(page, key)
    await tab(page, key).focus()
    await page.keyboard.press('Tab')
    check(`AC8 Tab goes from the tab into ${key}`, await focused(page) === 'group', await focused(page))
  }
  // Tab through a whole group, with arrow keys on every control.
  await choose(page, 'characters')
  await tab(page, 'characters').focus()
  const reached = []
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press('Tab')
    if (await focused(page) !== 'group') break
    reached.push(await page.evaluate(() => { const el = document.activeElement; return el.dataset.bossLookOption ? 'look' : el.hasAttribute('data-boss-name') ? 'name' : el.getAttribute('role') }))
    for (const key of ['ArrowDown', 'ArrowDown', 'ArrowLeft']) await page.keyboard.press(key)
  }
  check('AC8 Tab stops once at each control of Characters, then at Close', reached.join() === 'switch,name,look,switch,radio' && await focused(page) === 'close', [...reached, await focused(page)])
  check('the arrow keys choose in a group of choices', JSON.parse(await saved(page, 'avo.boss')).look === 'plum' && await state(page, 'petType') === 'vacuum', { boss: await saved(page, 'avo.boss'), pet: await state(page, 'petType') })
  await page.waitForTimeout(150)
  check('AC8 arrow keys in the panel do not move the Boss', await boss() === stood, { stood, now: await boss() })

  for (const key of ['office', 'general']) {
    await openAt(page, key)
    await page.keyboard.press('Tab')
    await page.keyboard.press('Escape')
    await settle(page)
    check(`AC8 Escape from ${key} closes and returns focus to the gear`, !await isOpen(page) && await focused(page) === 'gear', await focused(page))
  }
  for (const [how, act] of [['a click on Close', () => page.locator('[data-settings-close]').click()], ['Enter on Close', () => page.locator('[data-settings-close]').press('Enter')]]) {
    await openAt(page, 'look')
    await act()
    await settle(page)
    check(`AC8 ${how} closes and returns focus to the gear`, !await isOpen(page) && await focused(page) === 'gear', await focused(page))
  }
  await gear(page).click()
  const expanded = await gear(page).getAttribute('aria-expanded')
  await gear(page).click()
  check('a second click on the gear closes, and aria-expanded follows', expanded === 'true' && !await isOpen(page) && await gear(page).getAttribute('aria-expanded') === 'false')
}

async function memory(browser) {
  const page = await open(browser)
  await openAt(page, 'general')
  for (const [how, close] of [['Escape', () => page.keyboard.press('Escape')], ['the close button', () => page.locator('[data-settings-close]').click()], ['an outside click', () => page.mouse.click(30, 400)]]) {
    await close()
    await settle(page)
    const closed = !await isOpen(page)
    await gear(page).click()
    await settle(page)
    check(`AC8 AC9 ${how} closes it, and it reopens on the last group with focus on its tab`, closed && await inGroup(page, 'general').count() === 1 && await focused(page) === 'general', { closed, focus: await focused(page) })
  }
  await waiting(page, true)
  await settle(page)
  check('a new waiting agent does not change the group that is open', await inGroup(page, 'general').count() === 1)
  await page.keyboard.press('Escape')
  await gear(page).click()
  await settle(page)
  check('AC9 with a waiting agent it opens on Office, with the notice', await inGroup(page, 'office').count() === 1 && await focused(page) === 'office' && await inGroup(page, 'office').locator('[data-attention-strip]').isVisible())
  await shot(page, 'office-waiting')
  await page.keyboard.press('Escape')
  await waiting(page, false)
  await gear(page).click()
  await settle(page)
  check('AC9 and on the last group again when nobody waits', await inGroup(page, 'general').count() === 1)
}

// The panel lies over the scene without a backdrop.
async function freeScene(browser) {
  const page = await open(browser)
  await page.evaluate(() => store.setState({ isPaused: true }))
  const above = (page) => page.evaluate(() => {
    const seen = {}
    const p = document.querySelector('[data-settings-panel]')?.getBoundingClientRect()
    for (let x = 15; x < innerWidth; x += 40) for (let y = 15; y < innerHeight; y += 40) {
      if (p && x > p.left - 10 && x < p.right + 10 && y > p.top - 10 && y < p.bottom + 10) continue
      const el = document.elementFromPoint(x, y)
      seen[`${x},${y}`] = el.closest('svg, button')?.tagName ?? el.tagName
    }
    return seen
  })
  const before = await above(page)
  await openAt(page, 'look')
  const now = await above(page)
  const covered = Object.keys(now).filter((at) => now[at] !== before[at])
  check('AC7 nothing new lies over the scene beside the panel', Object.keys(now).length > 100 && covered.length === 0, covered.slice(0, 5).map((at) => `${at}: ${now[at]}, was ${before[at]}`))
  const spot = await page.evaluate(() => [...document.querySelectorAll('[data-agent-id]')].flatMap((n) => {
    const r = (n.querySelector('[data-body-hit]') ?? n).getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2
    return n.contains(document.elementFromPoint(x, y)) ? [{ id: n.dataset.agentId, x, y }] : []
  })[0])
  if (!spot) return check('AC7 an agent beside the panel is free', false)
  await page.mouse.click(spot.x, spot.y)
  await settle(page)
  const opened = await state(page, 'selectedAgent') === spot.id || await page.locator('[data-office-chat], svg [role="dialog"]').count() > 0
  check('AC7 AC8 a click on an agent beside the panel reaches it and closes the panel', !await isOpen(page) && opened, { spot, opened })
}

// Texts and boxes of the open panel, measured in the page.
const measure = () => {
  const p = document.querySelector('[data-settings-panel]'), r = p.getBoundingClientRect()
  const bad = { outside: [], sideways: [], cut: [], small: [], low: [] }
  if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) bad.outside.push([r.left, r.top, r.right, r.bottom].map(Math.round).join())
  if (document.documentElement.scrollWidth > innerWidth) bad.sideways.push(`page ${document.documentElement.scrollWidth}`)
  const label = (el) => `${el.tagName.toLowerCase()} "${(el.textContent || el.dataset.bossName || '').trim().slice(0, 40)}"`
  const visible = (el) => !el.closest('svg, .sr-only, option') && el.checkVisibility()
  for (const el of [p, ...p.querySelectorAll('*')].filter(visible)) {
    const { overflowX, overflowY, fontSize } = getComputedStyle(el)
    const wide = el.scrollWidth > el.clientWidth + 1, field = /^(INPUT|SELECT)$/.test(el.tagName)
    if (/auto|scroll/.test(overflowX) && wide && !field) bad.sideways.push(`${label(el)} ${el.scrollWidth} > ${el.clientWidth}`)
    if (/hidden|clip/.test(overflowX) && wide && el.textContent) bad.cut.push(`${label(el)} needs ${el.scrollWidth} px of width, has ${el.clientWidth}`)
    if (/hidden|clip/.test(overflowY) && el.scrollHeight > el.clientHeight + 1 && el.textContent) bad.cut.push(`${label(el)} needs ${el.scrollHeight} px of height, has ${el.clientHeight}`)
    if (el.getAttribute('role') === 'switch' && el.getBoundingClientRect().height < 35.9) bad.low.push(`${label(el)} ${el.getBoundingClientRect().height}`)
    if (field && parseFloat(fontSize) < 11) bad.small.push(`${label(el)} ${fontSize}`)
  }
  const lines = []
  const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const el = walker.currentNode.parentElement, text = walker.currentNode.textContent.trim().slice(0, 40)
    if (!text || !visible(el)) continue
    const range = document.createRange()
    range.selectNodeContents(walker.currentNode)
    const b = range.getBoundingClientRect()
    if (parseFloat(getComputedStyle(el).fontSize) < 11) bad.small.push(`"${text}" ${getComputedStyle(el).fontSize}`)
    // The nearest thing with an edge: a key cap, a button or card, the group, the panel.
    const box = el.closest('button, kbd, [data-settings-group], [data-settings-panel]')
    const e = box.getBoundingClientRect(), group = box.matches('[data-settings-group]')
    if (b.left < e.left - 1 || b.right > e.right + 1 || !group && (b.top < e.top - 1 || b.bottom > e.bottom + 1)) bad.cut.push(`"${text}" leaves its ${box.tagName.toLowerCase()} by ${Math.round(Math.max(e.left - b.left, b.right - e.right, e.top - b.top, b.bottom - e.bottom))} px`)
    for (const line of range.getClientRects()) lines.push({ text, el, line, inside: !!el.closest('[data-settings-group]') })
  }
  lines.forEach((a, i) => lines.slice(i + 1).forEach((b) => {
    const w = Math.min(a.line.right, b.line.right) - Math.max(a.line.left, b.line.left), h = Math.min(a.line.bottom, b.line.bottom) - Math.max(a.line.top, b.line.top)
    // The title and the tabs stay in place, so a scrolled text may have the same coordinates.
    if (a.el !== b.el && a.inside === b.inside && w > 3 && h > 5) bad.cut.push(`"${a.text}" lies over "${b.text}"`)
  }))
  return bad
}
// Scrolled to its end, the last thing in the group is in view.
const reachEnd = () => {
  const g = document.querySelector('[data-settings-group]')
  g.scrollTop = g.scrollHeight
  const last = g.lastElementChild.getBoundingClientRect(), box = g.getBoundingClientRect()
  const seen = document.elementFromPoint(last.x + last.width / 2, last.bottom - 2)
  return last.bottom <= box.bottom + 1 && !!seen && g.contains(seen)
}
const named = (name, job) => Object.defineProperty(job, 'name', { value: name })
const sizes = [[1200, 800], [720, 480], [375, 667]].flatMap(([width, height]) => ['en', 'vi'].map((lang) => named(`${width}x${height} ${lang}`, async (browser) => {
  const page = await open(browser, { lang, viewport: { width, height }, init: permission('default'), storage: BOSS_ON })
  await page.evaluate(() => store.setState({ isPaused: true, activeEvent: { id: 'dog-visit', duration: 18000 }, tokens: { ctx: 1245200, out: 81200, model: 'claude-opus-test' } }))
  await waiting(page, true)
  // The longest texts an agent brings: a long name, a name without spaces, a long status.
  await page.evaluate(() => store.setState(({ externalStatus: s }) => ({ externalStatus: { ...s,
    'claude-a~dev': { ...s['claude-a~dev'], task: 'mcp__playwright__navigate', displayName: 'Nguyễn Hoàng Bảo Trân Đặng Thị Kim' },
    'claude-b~qa': { ...s['claude-b~qa'], task: 'update', displayName: 'Averyverylongsinglewordnamewithoutspaces' } } })))
  const where = `${width}x${height} ${lang}`
  for (const key of GROUPS) {
    await openAt(page, key)
    await page.waitForTimeout(250) // the color of the tab has changed by then
    const bad = await page.evaluate(measure)
    check(`AC10 ${where} ${key}: inside the window, no horizontal scrolling`, !bad.outside.length && !bad.sideways.length, [...bad.outside, ...bad.sideways])
    check(`AC10 ${where} ${key}: no cut or covered text`, !bad.cut.length, bad.cut)
    check(`AC12 ${where} ${key}: switch rows of 36 px, text of 11 px`, !bad.low.length && !bad.small.length, [...bad.low, ...bad.small])
    await shot(page, `${width}-${lang}-${key}`)
    check(`AC10 ${where} ${key}: its end can be reached`, await page.evaluate(reachEnd))
  }
})))

// Windows high contrast removes background colors, so the state needs system colors and an edge.
async function highContrast(browser) {
  const page = await open(browser, { forcedColors: 'active' })
  await openAt(page, 'general')
  const row = inGroup(page, 'general').getByRole('switch', { name: en.settings.soundscape })
  const look = () => row.locator('.set-track').evaluate((el) => {
    const [track, knob] = [el, el.firstElementChild].map((n) => getComputedStyle(n))
    return { edge: track.boxShadow !== 'none', track: track.backgroundColor, knob: knob.backgroundColor, x: el.firstElementChild.getBoundingClientRect().x }
  })
  const off = await look()
  await row.click()
  await page.waitForFunction(() => document.querySelector('[data-settings-group] [aria-checked="true"]')?.getAnimations({ subtree: true }).length === 0)
  const on = await look()
  check('AC3 AC11 high contrast: a switch shows its state', off.edge && off.track !== on.track && off.x !== on.x && [off, on].every((v) => v.track !== v.knob), { off, on })
  await shot(page, 'high-contrast')
}

async function shortWindow(browser) {
  const page = await open(browser, { viewport: { width: 720, height: 480 } })
  await openAt(page, 'help')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Space')
  await page.waitForTimeout(400)
  check('Space scrolls Help and does not pause the office', await inGroup(page, 'help').evaluate((el) => el.scrollTop) > 0 && !await state(page, 'isPaused'))
  await page.keyboard.press('Escape')
  await page.locator('[data-feed-toggle]').first().click()
  await gear(page).click()
  check('the open activity feed does not cover the close button', await page.locator('[data-settings-close]').evaluate((el) => {
    const box = el.getBoundingClientRect()
    return el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))
  }))
}

// With and without reduced motion, so that the first result cannot come from looking in the wrong place.
const moving = () => {
  const p = document.querySelector('[data-settings-panel]')
  const longest = (list) => Math.max(...list.split(',').map(parseFloat))
  const found = [p, ...p.querySelectorAll('*')].flatMap((el) => [null, '::before', '::after'].flatMap((part) => {
    const s = getComputedStyle(el, part)
    const moves = s.animationName !== 'none' && longest(s.animationDuration) > 0 ? s.animationName
      : s.transitionProperty !== 'none' && longest(s.transitionDuration) > 0 ? `${s.transitionProperty} ${s.transitionDuration}` : ''
    return moves ? [`${el.tagName}${part ?? ''} ${moves}`] : []
  }))
  const running = p.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').map((a) => a.animationName ?? a.transitionProperty)
  return { found: [...new Set(found)], running }
}
async function reducedMotion(browser) {
  for (const reduced of [true, false]) {
    const page = await open(browser, { reducedMotion: reduced ? 'reduce' : 'no-preference', storage: BOSS_ON })
    await page.evaluate(() => store.setState((s) => ({ activeEvent: { id: 'dog-visit', duration: 18000 }, integrationHealth: { ...s.integrationHealth, state: 'offline' } })))
    await gear(page).click()
    const all = []
    for (const key of GROUPS) {
      await choose(page, key)
      const row = inGroup(page, key).getByRole('switch').first()
      if (await row.count()) await row.click()
      const now = await page.evaluate(moving)
      all.push(...now.found)
      if (reduced) check(`AC11 reduced motion: nothing moves in ${key}`, !now.found.length && !now.running.length, now)
    }
    if (!reduced) check('without reduced motion the switches do move', all.length > 0)
  }
}

// Contrast of each text of the panel with the color behind it.
const contrast = () => {
  const ctx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })
  const paint = (colors) => { for (const c of ['#fff', ...colors]) { ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1) } return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3) }
  const light = (rgb) => rgb.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0)
  const low = []
  for (const el of document.querySelectorAll('[data-settings-panel] *')) {
    if (el.closest('svg, .sr-only, option') || !el.checkVisibility() || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue
    const layers = []
    for (let up = el; up; up = up.parentElement) layers.unshift(getComputedStyle(up).backgroundColor)
    const [a, b] = [light(paint(layers)), light(paint([...layers, getComputedStyle(el).color]))].sort((x, y) => y - x)
    const ratio = (a + 0.05) / (b + 0.05)
    if (ratio < 4.5) low.push(`"${el.textContent.trim().slice(0, 30)}" ${ratio.toFixed(2)}`)
  }
  return low
}
const schemes = ['light', 'dark'].map((colorScheme) => named(colorScheme, async (browser) => {
  const page = await open(browser, { colorScheme, init: permission('default'), storage: BOSS_ON })
  await page.evaluate(() => store.setState({ isPaused: true }))
  await waiting(page, true)
  for (const key of GROUPS) {
    await openAt(page, key)
    await page.mouse.move(5, 5) // so that no hover color is measured
    await page.waitForTimeout(200)
    await shot(page, `${colorScheme}-${key}`)
    const low = await page.evaluate(contrast)
    check(`AC11 ${colorScheme} ${key}: text has a contrast of 4.5 or more`, !low.length, low)
  }
}))

try {
  for (let up = false, end = Date.now() + 40000; !up;) {
    if (Date.now() > end) throw new Error('dev server did not start')
    try { up = (await fetch(base + '/')).ok } catch { await new Promise((r) => setTimeout(r, 300)) }
  }
  // Each part has its own context, so its own storage and office. A few run at the same time.
  const browser = await launch()
  const jobs = [lookGroup, keyboard, charactersGroup, generalGroup, officeGroup, memory, helpGroup, freeScene, reducedMotion, highContrast, shortWindow, ...sizes, ...schemes]
  const lane = async () => {
    for (let job; (job = jobs.shift());) await job(browser).catch((error) => check(`${job.name} ran to its end`, false, error.stack.split('\n').filter((l) => !/node_modules/.test(l)).slice(0, 5).join(' ')))
  }
  await Promise.all([lane(), lane(), lane(), lane()])
  await browser.close()
} catch (error) {
  failed++
  console.error(error)
} finally {
  server.kill()
  try { rmSync(statusDir, { recursive: true, force: true }) } catch { /* the server may still hold it */ }
}
console.log(failed ? `${failed} failed, ${passed} passed` : `all ${passed} passed`)
process.exit(failed ? 1 : 0)
