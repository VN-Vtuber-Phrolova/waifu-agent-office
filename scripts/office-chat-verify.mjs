// Live check for the chat (docs/specs/office-chat.md) in a real browser, on the built desktop page.
// Orca is a fake that answers with recorded output, so nothing can reach a real agent.
// Usage: npm run build:desktop && node scripts/office-chat-verify.mjs [--out dir]
import { chromium } from 'playwright-core'
import { mkdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { snapshot } from './live-office.mjs'
import { createChat } from './office-chat.mjs'
import { openOffice } from './office-window.mjs'

const OUT = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : '.pet-shots/chat'
mkdirSync(OUT, { recursive: true })
let failed = 0
const check = (name, ok, detail) => {
  if (!ok) failed++
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail === undefined ? '' : ` (${JSON.stringify(detail)})`}`)
}
const recorded = (name) => {
  const { exitCode, stdout } = JSON.parse(readFileSync(new URL(`../tests/fixtures/orca-chat/${name}.json`, import.meta.url), 'utf8'))
  return { code: exitCode, stdout: JSON.stringify(stdout) }
}
const reply = (result) => ({ code: 0, stdout: JSON.stringify({ ok: true, result }) })
const error = (code) => ({ code: 1, stdout: JSON.stringify({ ok: false, error: { code, data: { effectsApplied: false } } }) })
const u = (text) => ({ kind: 'message', role: 'user', text })
const a = (text) => ({ kind: 'message', role: 'assistant', text })

function fakeOrca() {
  const row = (id, agent, over) => ({ orcaSessionId: id, kind: 'terminal', agent, state: 'working', hostId: 'local', paneKey: `tab-${id}:leaf`, title: 'secret', lastAssistantMessage: null, ...over })
  const orca = {
    // The third one has no session ID yet, so it cannot be messaged.
    agents: [row('one', 'claude'), row('two', 'codex'), row(null, 'claude', { paneKey: 'tab-x:leaf' })],
    panes: ['one', 'two'].map((id) => ({ handle: `term_${id}`, tabId: `tab-${id}`, leafId: 'leaf', verdict: 'live', connected: true, writable: true })),
    entries: [u('Earlier'), a('Earlier answer')],
    state: 'working',
    sendReply: recorded('send-accepted-only'),
    delay: 0,
    ran: [],
    async run(args) {
      orca.ran.push(args)
      const command = args.slice(0, 2).join(' ')
      if (command === 'agent list') return reply({ agents: orca.agents, truncated: false })
      if (command === 'terminal list') return reply({ terminals: orca.panes, truncated: false })
      if (command === 'agent read') return reply({ entries: orca.entries, limited: false, state: orca.state })
      if (command === 'terminal send') {
        await new Promise((done) => setTimeout(done, orca.delay))
        return orca.sendReply
      }
      throw new Error('unexpected command')
    },
    sent: () => orca.ran.filter((args) => args[1] === 'send').map((args) => args.find((arg) => arg.startsWith('--text=')).slice(7)),
  }
  return orca
}

const launch = () => chromium.launch({ headless: true }).catch(() => chromium.launch({ headless: true, channel: 'msedge' }))
async function open(browser, options = {}, boss = false) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, locale: 'en-US', ...options })
  await context.addInitScript((boss) => {
    localStorage.setItem('office-onboarded', '1')
    localStorage.setItem('office-lang', 'en')
    if (boss) localStorage.setItem('avo.boss', '{"enabled":true,"name":"Boss","look":"navy"}')
  }, boss)
  const orca = fakeOrca()
  const page = await openOffice(context, { read: async () => snapshot({ agents: orca.agents }, []), chat: createChat(orca.run) })
  page.on('pageerror', (e) => check('no page error', false, e.message))
  await page.waitForFunction((count) => document.querySelectorAll('[data-agent-id]').length === count, orca.agents.length)
  await page.waitForTimeout(400)
  return { page, orca, ...tools(page) }
}
function tools(page) {
  const box = page.locator('[data-office-chat]')
  const option = (name) => page.locator(`[data-chat-option="${name}"]`)
  const text = page.locator('[data-chat-text]')
  const agent = (vendor, n = 0) => page.locator(`[data-agent-id^="${vendor}"]`).nth(n)
  return {
    box, option, text, agent,
    field: page.locator('[data-office-chat] textarea'),
    note: page.locator('[data-chat-note]'),
    shot: (name) => page.screenshot({ path: path.join(OUT, `${name}.png`) }),
    view: () => box.getAttribute('data-office-chat'),
    focused: () => page.evaluate(() => { const e = document.activeElement; return e.dataset.chatOption || e.tagName.toLowerCase() }),
    async inspect(who) {
      await who.focus()
      await page.keyboard.press('Enter')
      await page.locator('[data-chat-open]').waitFor()
    },
    async openBox(who) {
      await this.inspect(who)
      await page.locator('[data-chat-open]').click()
      await box.waitFor()
    },
    async say(message) {
      await option('talk').click()
      await this.field.fill(message)
      await page.keyboard.press('Enter')
    },
  }
}
const LONG = Array.from({ length: 14 }, (_, i) => `Sentence number ${i + 1} says something about the work.`).join(' ')
const MARKUP = '<img src=x onerror="window.hacked=1"> <b>bold</b> [link](https://example.com) <script>window.hacked=1</script>'

// ── Opening, menu, focus ──
async function menu(browser) {
  const o = await open(browser)
  const { page, orca, box, option, note } = o
  const claudeId = await o.agent('claude').getAttribute('data-agent-id') // the order in the page follows depth, so it can change
  await o.inspect(page.locator(`[data-agent-id="${claudeId}"]`))
  await o.shot('1-inspector')
  const card = await page.locator('[data-chat-open]').boundingBox()
  check('AC1 the Chat button is inside the window', card.y > 0 && card.y + card.height < 860 && card.x > 0)
  await page.locator('[data-chat-open]').focus()
  await page.keyboard.press('Enter')
  await box.waitFor()
  check('AC1 the keyboard opens the box and closes the inspector', await page.locator('svg [role="dialog"]').count() === 0)
  check('AC10 focus is on the first option', await o.focused() === 'talk')
  await page.waitForTimeout(100)
  await o.shot('2-menu')
  for (const key of ['ArrowDown', 'ArrowDown']) await page.keyboard.press(key)
  const down = await o.focused()
  await page.keyboard.press('ArrowUp')
  const up = await o.focused()
  for (const key of ['ArrowDown', 'ArrowDown', 'ArrowDown']) await page.keyboard.press(key)
  check('AC3 arrows walk the menu and wrap', down === 'status' && up === 'last' && await o.focused() === 'talk')
  await page.keyboard.press('Shift+Tab')
  const back = await o.focused()
  await page.keyboard.press('Tab')
  check('AC10 Tab stays inside', back === 'leave' && await o.focused() === 'talk')
  await option('status').focus()
  await page.keyboard.press('Enter')
  check('Status says what the agent does', /: Working\./.test(await note.textContent()), await note.textContent())
  const language = await page.locator('[data-settings-toggle]').getAttribute('aria-label')
  await page.keyboard.press('l')
  await page.mouse.click(300, 200) // the scene behind the box
  await page.keyboard.press('Space')
  await page.keyboard.press('l')
  await page.waitForTimeout(150)
  check('AC10 L, Space and scene clicks do nothing behind the box', await box.count() === 1
    && await page.locator('[data-settings-toggle]').getAttribute('aria-label') === language && !/pause/i.test(language))
  await page.keyboard.press('Escape')
  await page.waitForTimeout(100)
  const focus = await page.evaluate(() => document.activeElement.dataset.agentId ?? document.activeElement.tagName)
  check('AC10 Escape closes it and focus is back on the agent', await box.count() === 0 && focus === claudeId, focus === claudeId ? undefined : { focus, claudeId })
  check('AC2 opening, Status and Leave ran no Orca command', orca.ran.length === 0, orca.ran)

  // The agent without a session ID.
  let without = 0
  for (let n = 0; n < 2; n++) {
    await o.openBox(o.agent('claude', n))
    if (/not managed by Orca/.test(await note.textContent())) {
      without++
      check('AC17 no channel: only Status and Leave', await page.locator('[data-chat-option]').count() === 2 && await option('talk').count() === 0)
      await o.shot('3-no-channel')
    }
    await page.keyboard.press('Escape')
  }
  check('AC17 exactly the agent without a session ID has no channel', without === 1)
}

// ── Text field and sending ──
async function field(browser) {
  const o = await open(browser)
  const { page, orca, option, note } = o
  await o.openBox(o.agent('codex'))
  await option('talk').focus()
  await page.keyboard.press('Enter')
  await page.waitForTimeout(80)
  check('the field starts empty and has focus', await o.focused() === 'textarea' && await o.field.inputValue() === '')
  check('AC5 it warns, counts, and Send is off', /can change files/.test(await o.box.textContent())
    && /0\/8000/.test(await o.box.textContent()) && await page.getByRole('button', { name: 'Send' }).isDisabled())
  await page.keyboard.press('Enter')
  await page.keyboard.type('wasd e l')
  await page.keyboard.press('Shift+Enter')
  await page.keyboard.type('line two')
  check('AC4 Shift+Enter adds a line, and Boss keys, Space and L are text', await o.field.inputValue() === 'wasd e l\nline two')
  await o.shot('4-talk')

  // An input method: its own Enter and Escape must neither send nor close.
  const ime = await page.context().newCDPSession(page)
  const imeKey = (key) => ime.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code: key, windowsVirtualKeyCode: 229 })
  await o.field.fill('')
  await ime.send('Input.imeSetComposition', { text: 'chào', selectionStart: 4, selectionEnd: 4 })
  const flag = page.evaluate(() => new Promise((done) => window.addEventListener('keydown', (e) => done(e.isComposing || e.keyCode === 229), { once: true, capture: true })))
  await page.waitForTimeout(30)
  await imeKey('Enter')
  const composing = await flag
  await imeKey('Escape')
  await page.waitForTimeout(80)
  check('AC4 Enter and Escape while composing do nothing', composing && await o.view() === 'talk' && orca.sent().length === 0)
  await ime.send('Input.insertText', { text: 'chào sếp' })
  check('the composed text arrives', await o.field.inputValue() === 'chào sếp')
  await page.keyboard.press('Escape')
  await o.openBox(o.agent('codex'))
  await option('talk').click()
  check('AC10 Escape keeps the draft', await o.field.inputValue() === 'chào sếp')

  // Every result. The text stays after each one that was not delivered.
  const results = {
    blocked: [recorded('send-prompt-blocked'), /asking for permission/], closed: [recorded('send-stale-handle'), /session is closed/],
    not_found: [error('agent_unknown'), /session is gone/], refused: [error('something_else'), /refused/],
    unavailable: [null, /not available/], unknown: [{ code: null, stdout: '' }, /may have been delivered/],
  }
  for (const [name, [answer, words]] of Object.entries(results)) {
    orca.sendReply = answer
    await o.field.focus()
    await page.keyboard.press('Enter')
    await page.locator(`[data-chat-note="${name}"]`).waitFor({ timeout: 5000 }).catch(() => {})
    const said = await note.textContent()
    if (name === 'blocked') await o.shot('5-not-sent')
    const edit = await o.focused() === 'edit'
    await page.keyboard.press('Enter')
    check(`AC6 ${name}: own narration, no name plate, text kept`, words.test(said) && edit && await page.locator('[data-chat-name]').count() === 0 && await o.field.inputValue() === 'chào sếp', said)
  }
  await o.field.fill('/clear')
  const before = orca.ran.length
  await page.getByRole('button', { name: 'Send' }).click()
  check('AC6 invalid: a command is refused without running Orca', /cannot start with/.test(await note.textContent()) && orca.ran.length === before)
  await option('edit').click()
  await o.field.fill('x'.repeat(8001))
  check('AC5 Send is off above the limit', await page.getByRole('button', { name: 'Send' }).isDisabled() && /8001\/8000/.test(await o.box.textContent()))
  await page.keyboard.press('Enter')
  check('AC5 Enter too', await o.view() === 'talk' && orca.ran.length === before)

  // Delivered.
  orca.sendReply = recorded('send-turn-started')
  orca.delay = 500
  const text = '--interrupt "Quoted" & %PATH% $HOME\nDòng hai'
  await o.field.fill(text)
  await page.keyboard.press('Enter')
  await page.waitForTimeout(150)
  check('AC6 it says that it is sending', /Sending/.test(await note.textContent()))
  await page.locator('[data-chat-note="started"]').waitFor()
  check('AC16 the text arrives unchanged, once', orca.sent().filter((sent) => sent === text).length === 1)
  check('AC3 Stop waiting replaces Talk', await option('stop').count() === 1 && await option('talk').count() === 0)
  await o.shot('6-waiting')
  await option('stop').click()
  await option('talk').click()
  check('the field is empty after a delivery', await o.field.inputValue() === '')
}

// ── Answers: typewriter, pages, markup ──
async function answers(browser) {
  const o = await open(browser)
  const { page, orca, text, option } = o
  await o.openBox(o.agent('codex'))
  await page.evaluate(() => {
    window.said = []
    const region = document.querySelector('[data-chat-live]')
    new MutationObserver(() => said.push(region.textContent)).observe(region, { childList: true, characterData: true, subtree: true })
  })
  await o.say('Hello')
  await page.locator('[data-chat-note="accepted"]').waitFor()
  orca.entries = [...orca.entries, u('Hello'), a(LONG)]
  orca.state = 'done'
  await text.waitFor({ timeout: 6000 })
  const plate = await page.locator('[data-chat-name]').textContent()
  check('AC7 the answer has the name plate', / · Codex$/.test(plate), plate)
  const visible = async () => (await text.locator('span span').first().textContent()).length
  const early = await visible()
  await page.waitForTimeout(200)
  const later = await visible()
  check('AC8 it appears letter by letter', early < later && later < 150, { early, later })
  await page.keyboard.press('Space')
  await page.waitForTimeout(40)
  const full = await visible()
  const pages = page.locator('[data-chat-page]')
  check('AC8 the first press completes the page', full > 150 && /^1\/[3-6]$/.test(await pages.textContent()), { full, page: await pages.textContent() })
  await o.shot('7-answer')
  await page.keyboard.press('Enter')
  check('AC8 the next one advances', /^2\//.test(await pages.textContent()))
  await text.click()
  await page.waitForTimeout(40)
  check('AC8 a click completes too', await visible() > 100)
  await page.getByRole('button', { name: 'Show all' }).click()
  check('AC8 Show all has the whole text', await page.locator('[data-chat-all]').textContent() === LONG)
  await o.shot('8-show-all')
  const said = await page.evaluate(() => said.filter((line) => line.startsWith('Sentence')))
  check('AC9 screen readers get the full text once', said.length === 1 && said[0] === LONG && await text.count() === 0)
  await page.getByRole('button', { name: 'Continue' }).click()
  check('the menu returns after the last page', await o.view() === 'menu' && await option('talk').count() === 1 && await o.focused() === 'talk')

  orca.entries = [a(MARKUP)]
  await option('last').click()
  await text.waitFor()
  await page.keyboard.press('Enter')
  await page.waitForTimeout(100)
  check('AC14 markup stays text', (await text.locator('span span').first().textContent()) === MARKUP
    && await o.box.locator('b, a, script, img[src="x"]').count() === 0 && await page.evaluate(() => window.hacked) === undefined)
  await o.shot('9-markup')
  await page.keyboard.press('Enter')

  // A held key must not run through everything.
  orca.entries = [a(LONG)]
  await option('last').click()
  await text.waitFor()
  for (let i = 0; i < 12; i++) await page.keyboard.down('Enter')
  await page.keyboard.up('Enter')
  check('a held key counts once', /^1\//.test(await pages.textContent()))
  await page.keyboard.press('Escape')
  check('Escape leaves from an answer', await o.box.count() === 0)
}

// ── Closed while pending, and an agent that leaves ──
async function pending(browser) {
  const o = await open(browser)
  const { page, orca, text, note } = o
  await o.openBox(o.agent('codex'))
  await o.say('Hello')
  await page.locator('[data-chat-note="accepted"]').waitFor()
  orca.agents = orca.agents.filter((row) => row.agent !== 'codex' || (row.state = 'done'))
  await page.waitForFunction(() => !document.querySelector('[data-agent-id^="codex"]'), null, { timeout: 10000 })
  await o.option('status').click()
  check('AC11 the agent left: the box stays, with its look, and says so', /no longer shown/.test(await note.textContent())
    && await o.box.locator('img[src="/skins/codex.png"]').count() === 1, await note.textContent())
  await page.keyboard.press('Escape')
  const button = page.locator('[data-chat-pending]')
  check('AC12 closed: a small button waits', /: waiting$/.test(await button.textContent()), await button.textContent())
  await o.shot('10-pending')
  const focus = await page.evaluate(() => document.activeElement.tagName)
  orca.entries = [...orca.entries, u('Hello'), a('Here it is.')]
  orca.state = 'done'
  await page.locator('[data-chat-pending="replied"]').waitFor({ timeout: 14000 })
  check('AC12 then it says replied, and focus did not move', /: replied$/.test(await button.textContent()) && await page.evaluate(() => document.activeElement.tagName) === focus)
  await button.click()
  await text.waitFor()
  await page.keyboard.press('Enter')
  await page.waitForTimeout(60)
  check('AC12 it opens the answer', /Here it is\./.test(await text.textContent()))
  await page.keyboard.press('Enter')
  await page.keyboard.press('Escape')
  check('then nothing is pending', await button.count() === 0)
  const stored = await page.evaluate(() => JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage), location.href]))
  check('AC13 AC15 nothing is stored, and no private field reached the page', !/Hello|Here it is|secret|term_|tab-/.test(stored)
    && !/secret|term_|tab-two/.test(await page.content()))
}

// ── Boss mode ──
async function boss(browser) {
  const o = await open(browser, {}, true)
  const { page, orca, box } = o
  const feet = () => page.evaluate(() => document.querySelector('[data-boss-body]').getAttribute('transform'))
  const prompt = page.locator('[data-boss-prompt^="codex"]')
  // Walk to the floor beside the agent. Agents move too, so go again when it is not there any more.
  let walks = 0
  for (; walks < 5 && !await prompt.isVisible(); walks++) {
    const beside = await o.agent('codex').evaluate((g, side) => {
      const [, x, y] = /translate\(([-\d.]+),\s*([-\d.]+)\)/.exec(g.getAttribute('transform')).map(Number)
      const p = new DOMPoint(x + side, y + 6).matrixTransform(g.ownerSVGElement.getScreenCTM())
      return [p.x, p.y]
    }, walks % 2 ? 40 : -40)
    await page.mouse.click(...beside)
    await page.waitForTimeout(150)
    if (await page.locator('svg [role="dialog"]').count()) await page.keyboard.press('Escape') // it hit an agent
    else await prompt.waitFor({ timeout: 5000 }).catch(() => {})
  }
  check('AC1 the prompt appears beside the agent', await prompt.isVisible(), { walks })
  await page.waitForFunction(() => document.querySelector('[data-boss="user"]').dataset.walking === '0')
  check('the prompt says Talk', /Talk/.test(await prompt.textContent()))
  await o.shot('11-boss-prompt')
  await page.keyboard.press('e')
  await box.waitFor()
  check('AC1 E opens the box, and the prompt is hidden at once', !await prompt.isVisible())
  const stood = await feet()
  for (const key of ['ArrowRight', 'd', 'e']) await page.keyboard.press(key, { delay: 80 })
  check('AC10 Boss keys do nothing while the box is open', await feet() === stood && await box.count() === 1)
  await o.shot('12-boss-box')
  await page.keyboard.press('Escape')
  await prompt.click()
  check('AC1 the prompt opens it by mouse', await box.count() === 1)
  await page.keyboard.press('Escape')
  await prompt.focus()
  await page.keyboard.press('Enter')
  await box.waitFor()
  await page.keyboard.press('Escape')
  await page.waitForTimeout(80)
  check('AC10 focus returns to the prompt', await page.evaluate(() => document.activeElement.hasAttribute('data-boss-prompt')))
  await page.keyboard.press('ArrowRight', { delay: 150 })
  check('the Boss walks again', await feet() !== stood)
  check('AC2 no Orca command', orca.ran.length === 0)
}

// ── Reduced motion in a narrow, dark window ──
async function small(browser) {
  const o = await open(browser, { viewport: { width: 480, height: 640 }, reducedMotion: 'reduce', colorScheme: 'dark' })
  const { page, orca, text } = o
  await o.openBox(o.agent('codex'))
  await page.waitForTimeout(80)
  await o.shot('13-small-menu')
  const inside = async () => {
    const r = await o.box.boundingBox()
    return r.x >= 0 && r.x + r.width <= 480 && r.y >= 0 && r.y + r.height <= 640
      && await o.box.evaluate((e) => [...e.querySelectorAll('button, textarea, .chat-body')].every((x) => x.getBoundingClientRect().right <= 480 && x.scrollWidth <= x.clientWidth + 1))
  }
  const menuFits = await inside()
  orca.entries = [a(`${LONG} ${'long-word-'.repeat(12)}`)]
  await o.option('last').click()
  await text.waitFor()
  check('AC9 reduced motion: the page is there at once', (await text.locator('span span').first().textContent()).length > 150)
  await o.shot('14-small-answer')
  const answerFits = await inside()
  await page.keyboard.press('Escape')
  await o.openBox(o.agent('codex'))
  await o.option('talk').click()
  await o.field.fill('Hello')
  await o.shot('15-small-talk')
  check('the box fits a 480 px window', menuFits && answerFits && await inside(), { menuFits, answerFits })
}

const groups = [pending, field, answers, menu, boss, small]
const lane = async () => {
  for (let group; (group = groups.shift());) {
    const browser = await launch()
    await group(browser).catch((e) => { failed++; console.error(`FAIL ${group.name}`, e) })
    await browser.close()
  }
}
await Promise.all([lane(), lane(), lane()])
console.log(failed ? `${failed} failed` : 'all passed')
process.exit(failed ? 1 : 0)
