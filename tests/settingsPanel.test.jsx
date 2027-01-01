// spec_ref: docs/specs/settings-panel.md
import React from 'react'
import fs from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { stubLocaleFetch } from './helpers/localeFetch.js'

// There is no DOM here, so the rendered elements are recorded and their handlers are called directly.
// `hooks` does the same for effects, and sets the first states of a component that cannot be clicked.
const { elements, record, hooks } = vi.hoisted(() => {
  const elements = []
  const record = (original) => (type, props, ...rest) => {
    if (typeof type === 'string') elements.push({ type, ...props })
    return original(type, props, ...rest)
  }
  return { elements, record, hooks: { effects: [], states: [], first: [] } }
})
vi.mock('react', async (load) => {
  const real = await load()
  return {
    ...real,
    useEffect: (effect) => { hooks.effects.push(effect) },
    useState: (initial) => {
      const index = hooks.states.length
      const [value] = real.useState(index in hooks.first ? hooks.first[index] : initial)
      const set = vi.fn()
      hooks.states.push(set)
      return [value, set]
    },
  }
})
vi.mock('react/jsx-dev-runtime', async (load) => { const real = await load(); return { ...real, jsxDEV: record(real.jsxDEV) } })
vi.mock('react/jsx-runtime', async (load) => { const real = await load(); return { ...real, jsx: record(real.jsx), jsxs: record(real.jsxs) } })

let state
vi.mock('../src/systems/store', async (load) => {
  const real = await load()
  const useOfficeStore = (selector) => selector(state)
  useOfficeStore.getState = () => state
  return { ...real, useOfficeStore, realStore: real.useOfficeStore }
})
const { realStore } = await import('../src/systems/store')
const { default: ControlPanel } = await import('../src/components/ControlPanel.jsx')
const { default: SettingsPanel } = await import('../src/components/SettingsPanel.jsx')
const { SETTINGS_GROUPS, openingGroup, rememberGroup, stepIn } = await import('../src/components/settingsPopover.js')
const { getBossPreferences, updateBossPreferences } = await import('../src/systems/bossPreferences.js')
const { getCozyInteractionsEnabled, setCozyInteractionsEnabled } = await import('../src/systems/cozyPreferences.js')

const { languagePreference, setLocale } = await import('../src/i18n.js')

const dotState = { level: 'live', tone: 'emerald', trouble: false, pulse: false, labelKey: 'ui.live' }
const noop = () => {}
function reset(first = []) {
  elements.length = 0
  Object.assign(hooks, { effects: [], states: [], first })
}
function show(group, { store = {}, ...props } = {}) {
  if (group) rememberGroup(group)
  state = { ...realStore.getInitialState(), ...store }
  reset()
  return renderToStaticMarkup(<SettingsPanel onClose={noop} waiting={0} attentionText="" dotState={dotState} calm={{}}
    platform="browser" showTest={false} onShowTest={noop} {...props} />)
}
const find = (match) => elements.find((element) => Object.entries(match).every(([key, value]) => element[key] === value))
// The switch with this label, by the text in its row.
const switchRow = (label) => {
  const text = (node) => (Array.isArray(node) ? node.map(text).join('') : typeof node === 'string' ? node : node?.props ? text(node.props.children) : '')
  return elements.find((element) => element.role === 'switch' && text(element.children).startsWith(label))
}

beforeEach(() => {
  rememberGroup('office')
  updateBossPreferences({ enabled: false, name: '', look: 'navy' })
  setCozyInteractionsEnabled(false)
  vi.unstubAllGlobals()
})

describe('groups (AC1, AC2)', () => {
  it('shows one of five groups, as a tab panel of its tab', () => {
    for (const group of SETTINGS_GROUPS) {
      const html = show(group)
      expect(html.match(/role="tab"/g)).toHaveLength(5)
      expect(html.match(/aria-selected="true"/g)).toHaveLength(1)
      expect([...html.matchAll(/data-settings-group="(\w+)"/g)].map(([, key]) => key)).toEqual([group])
      expect(html).toContain(`aria-labelledby="set-tab-${group}"`)
      expect(find({ role: 'tab', tabIndex: 0 })['data-settings-tab']).toBe(group)
      expect(html).toContain('role="dialog"')
    }
  })

  it('has every control that has an effect, in its group', () => {
    vi.stubGlobal('Notification', { permission: 'default' })
    updateBossPreferences({ enabled: true })
    const expected = {
      office: ['>Pause</button>', 'aria-label="View"', 'Running agents: 0', 'Connection status: Live'],
      look: ['aria-label="Theme"', 'Follow the season', 'Default', 'Winter', 'Autumn', 'Weather animations', 'Time-of-day lighting'],
      characters: ['data-boss-switch', 'data-boss-name', 'data-boss-look-option="plum"', 'Office pet', 'aria-label="Pet skin"', 'Robot vacuum', 'Hamster'],
      general: ['data-language-setting', 'Desktop notifications', '>Enable</button>', 'Ambient soundscape', 'Small interactions'],
      help: ['Keyboard shortcuts', '<kbd>L</kbd>', 'Done today', 'Blocked today', 'Platform', 'Browser', 'Test panel'],
    }
    for (const [group, parts] of Object.entries(expected)) {
      const html = show(group, { store: { officePet: true } })
      for (const part of parts) expect(html, `${group}: ${part}`).toContain(part)
    }
  })

  it('leaves out the two controls without an effect', () => {
    const html = SETTINGS_GROUPS.map((group) => show(group)).join('')
    expect(html).not.toMatch(/data-appearance|Character style|workflow/i)
  })

  it('shows the pet skins only while the pet is there', () => {
    expect(show('characters', { store: { officePet: false } })).not.toContain('aria-label="Pet skin"')
  })

  it('says what the browser decided about notifications, and leaves the row out without support', () => {
    expect(show('general')).not.toContain('Desktop notifications')
    vi.stubGlobal('Notification', { permission: 'granted' })
    expect(show('general')).toMatch(/Desktop notifications.*>On</)
    vi.stubGlobal('Notification', { permission: 'denied' })
    expect(show('general')).toMatch(/Desktop notifications.*browser settings or the system settings.*>Blocked</)
  })

  it('Help shows the numbers of today and the tokens', () => {
    const html = show('help', { store: {
      dailyDoneLedger: { counts: { a: 2, b: 3 } }, dailyBlockedLedger: { counts: { a: 7 } }, tokens: { ctx: 84210, out: 1320, model: 'some-model' },
    } })
    for (const fact of ['Done today</dt><dd>5<', 'Blocked today</dt><dd>7<', '<dd>84,210<', '<dd>1,320<', '<dd>some-model<']) expect(html).toContain(fact)
  })
})

describe('tab keys (AC8)', () => {
  it('arrows wrap around in both directions, Home and End go to the ends', () => {
    const at = (key, current) => stepIn(SETTINGS_GROUPS, current, { key })
    expect([at('ArrowDown', 'office'), at('ArrowRight', 'look'), at('ArrowUp', 'general'), at('ArrowLeft', 'look')]).toEqual(['look', 'characters', 'characters', 'office'])
    expect([at('ArrowDown', 'help'), at('ArrowUp', 'office'), at('Home', 'general'), at('End', 'look')]).toEqual(['office', 'help', 'office', 'help'])
    for (const key of ['Tab', ' ', 'Enter', 'a', 'constructor']) expect(at(key, 'look')).toBe(null)
    expect(stepIn(SETTINGS_GROUPS, 'look', { key: 'ArrowLeft', altKey: true })).toBe(null) // the browser's Back
  })

  it('a key selects the tab and moves the focus to it', () => {
    show('look')
    const tabs = SETTINGS_GROUPS.map(() => ({ focus: vi.fn() }))
    const event = { key: 'ArrowDown', preventDefault: vi.fn(), currentTarget: { children: tabs } }
    find({ role: 'tablist' }).onKeyDown(event)
    expect(event.preventDefault).toHaveBeenCalledOnce()
    expect(tabs.map(({ focus }) => focus.mock.calls.length)).toEqual([0, 0, 1, 0, 0])
    expect(openingGroup(0)).toBe('characters')
  })
})

describe('the group it opens on (AC9)', () => {
  it('is the last one used, and Office while an agent waits', () => {
    show('general')
    find({ 'data-settings-tab': 'help' }).onClick()
    expect(show()).toContain('data-settings-group="help"')
    const waiting = show(null, { waiting: 1, attentionText: 'Needs your attention: Mai' })
    expect(waiting).toContain('data-settings-group="office"')
    expect(waiting).toMatch(/data-attention-strip="1".*Needs your attention: Mai/)
    expect(show()).toContain('data-settings-group="help"')
  })
})

describe('controls', () => {
  it.each([
    ['look', 'Weather animations', 'weatherEffects', 'toggleWeatherEffects'],
    ['look', 'Time-of-day lighting', 'lightingEnabled', 'toggleLighting'],
    ['characters', 'Office pet', 'officePet', 'toggleOfficePet'],
    ['general', 'Ambient soundscape', 'soundscapeEnabled', 'toggleSoundscape'],
  ])('%s: %s is a switch for its whole row (AC3)', (group, label, field, action) => {
    for (const on of [true, false]) {
      const toggle = vi.fn()
      show(group, { store: { [field]: on, [action]: toggle } })
      const row = switchRow(label)
      expect(row.type).toBe('button')
      expect(row['aria-checked']).toBe(on)
      row.onClick()
      expect(toggle).toHaveBeenCalledOnce()
    }
  })

  it('Small interactions and the test panel switch too', () => {
    show('general')
    switchRow('Small interactions').onClick()
    expect(getCozyInteractionsEnabled()).toBe(true)
    const onShowTest = vi.fn()
    show('help', { onShowTest })
    switchRow('Test panel').onClick()
    expect(onShowTest).toHaveBeenCalledWith(true)
  })

  it('View names both choices and changes only on the other one (AC5)', () => {
    const toggleRosterMode = vi.fn()
    show('office', { store: { rosterMode: true, toggleRosterMode } })
    const [office, list] = elements.filter(({ role }) => role === 'radio')
    expect([office['aria-checked'], list['aria-checked']]).toEqual([false, true])
    list.onClick()
    expect(toggleRosterMode).not.toHaveBeenCalled()
    office.onClick()
    expect(toggleRosterMode).toHaveBeenCalledOnce()
  })

  it('a theme card has a drawn picture and a name, and the arrow keys choose (AC4)', () => {
    const setTheme = vi.fn()
    const html = show('look', { store: { theme: 'winter', setTheme } })
    expect(html.match(/<svg viewBox="0 0 96 60"/g)).toHaveLength(4)
    expect(html).not.toMatch(/<img|<image|url\(/)
    const radios = elements.filter(({ role }) => role === 'radio')
    expect(radios.map((radio) => radio['aria-checked'])).toEqual([false, false, true, false])
    expect(radios.map((radio) => radio.tabIndex)).toEqual([-1, -1, 0, -1])
    const cards = radios.map(() => ({ focus: vi.fn() }))
    find({ role: 'radiogroup' }).onKeyDown({ key: 'ArrowRight', preventDefault: noop, currentTarget: { children: cards } })
    expect(setTheme).toHaveBeenCalledWith('autumn')
    expect(cards[3].focus).toHaveBeenCalledOnce()
  })

  it('the close button closes', () => {
    const onClose = vi.fn()
    show('office', { onClose })
    find({ 'data-settings-close': true }).onClick()
    expect(onClose).toHaveBeenCalledOnce()
  })
})

describe('each control does what it says (AC2)', () => {
  // The real store actions, on the real store.
  const showReal = (group, store = {}) => {
    realStore.setState({ ...realStore.getInitialState(), ...store }, true)
    return show(group, { store: realStore.getState() })
  }

  it('Pause and Resume', () => {
    showReal('office')
    elements.find(({ children }) => children === 'Pause').onClick()
    expect(realStore.getState().isPaused).toBe(true)
    showReal('office', { isPaused: true })
    elements.find(({ children }) => children === 'Resume').onClick()
    expect(realStore.getState().isPaused).toBe(false)
  })

  it('Boss mode, name and look', () => {
    show('characters')
    find({ 'data-boss-switch': true }).onClick()
    expect(getBossPreferences().enabled).toBe(true)
    show('characters')
    find({ 'data-boss-name': true }).onChange({ target: { value: 'Ann ' } })
    find({ 'data-boss-look-option': 'plum' }).onClick()
    expect(getBossPreferences()).toEqual({ enabled: true, name: 'Ann', look: 'plum' })
  })

  it('pet skin', () => {
    showReal('characters', { officePet: true, petType: 'cat' })
    elements.filter(({ role }) => role === 'radio')[3].onClick()
    expect(realStore.getState().petType).toBe('rabbit')
  })

  it('language', async () => {
    stubLocaleFetch()
    show('general')
    find({ 'data-language-setting': true }).onChange({ target: { value: 'vi' } })
    expect(languagePreference()).toBe('vi')
    await setLocale('en')
  })

  it('Enable asks the browser and shows its answer', async () => {
    const requestPermission = vi.fn(async () => 'granted')
    vi.stubGlobal('Notification', { permission: 'default', requestPermission })
    show('general')
    await elements.find(({ children }) => children === 'Enable').onClick()
    expect(requestPermission).toHaveBeenCalledOnce()
    expect(hooks.states.some((set) => set.mock.calls.flat().includes('granted'))).toBe(true)
  })
})

describe('ControlPanel and the panel', () => {
  // The first two states of ControlPanel are the test panel and the settings.
  const open = ({ test = false, ...store } = {}) => {
    state = { ...realStore.getInitialState(), ...store }
    reset([test, true])
    return renderToStaticMarkup(<ControlPanel />)
  }

  it('moves the focus to the selected tab on opening (AC8)', () => {
    open()
    const tab = { focus: vi.fn() }
    find({ role: 'dialog' }).ref.current = { querySelector: (selector) => (selector === '[role="tab"][aria-selected="true"]' ? tab : null) }
    vi.stubGlobal('document', { addEventListener: noop, removeEventListener: noop })
    hooks.effects.forEach((effect) => effect())
    expect(tab.focus).toHaveBeenCalledOnce()
  })

  it('opens on Office when an agent waits (AC9)', () => {
    rememberGroup('general')
    expect(open()).toContain('data-settings-group="general"')
    const agents = { 'claude-a~dev': { ...realStore.getInitialState().agents.dev, id: 'claude-a~dev' } }
    expect(open({ agents, externalStatus: { 'claude-a~dev': { status: 'awaiting-approval' } } })).toContain('data-settings-group="office"')
  })

  it('the Test panel switch opens the test panel', () => {
    rememberGroup('help')
    expect(open()).not.toContain('Set agent status to change behavior weights')
    switchRow('Test panel').onClick()
    expect(hooks.states[0]).toHaveBeenCalledWith(true)
    expect(open({ test: true })).toContain('Set agent status to change behavior weights')
    expect(switchRow('Test panel')['aria-checked']).toBe(true)
  })

  it('lies above the activity feed while it is open', () => {
    expect(open()).toMatch(/^<div class="fixed[^"]* z-\[60\]"/)
  })
})

it('every string exists in every language (AC13)', () => {
  const used = ['SettingsPanel', 'settingsControls', 'RunningAgents'].map((file) => fs.readFileSync(`src/components/${file}.jsx`, 'utf8')).join('\n')
  const keys = [...used.matchAll(/\bt\('([\w.]+)'/g)].map(([, key]) => key).concat(SETTINGS_GROUPS.map((key) => `settings.groups.${key}`))
  expect(keys.length).toBeGreaterThan(40)
  for (const language of ['en', 'vi', 'zh-TW']) {
    const text = JSON.parse(fs.readFileSync(`src/locales/${language}.json`, 'utf8'))
    for (const key of keys) expect(typeof key.split('.').reduce((value, part) => value?.[part], text), `${language}: ${key}`).toBe('string')
  }
})
