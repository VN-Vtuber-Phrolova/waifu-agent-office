import React from 'react'
import { describe, expect, it, vi } from 'vitest'

// SSR cannot click the gear, so `open` starts the popover open: showSettings is the second useState.
async function renderControlPanelWithMockStore(overrides = {}, { open = true, mode = 'full' } = {}) {
  vi.resetModules()
  vi.doMock('react', async (orig) => {
    const actual = await orig()
    let calls = 0
    const useState = (init) => actual.useState(++calls === 2 && init === false ? open : init)
    return { ...actual, default: actual, useState }
  })

  const statusColors = {
    idle: '#888',
    working: '#EF9F27',
    done: '#5CB88A',
    blocked: '#E24B4A',
    planning: '#8B7FD6',
    'awaiting-approval': '#1E9FD4',
  }

  const mockState = {
    agents: {
      's1~dev': {
        id: 's1~dev',
        status: 'idle',
        behavior: 'reading-screen',
        color: '#1D9E75',
      },
    },
    isPaused: false,
    officeCalm: { mode: "unknown", eligibleSince: null },
    experienceFlags: { calmEnabled: false },
    togglePause: () => {},
    rosterMode: false,
    toggleRosterMode: () => {},
    weatherEffects: false,
    toggleWeatherEffects: () => {},
    lightingEnabled: false,
    toggleLighting: () => {},
    soundscapeEnabled: false,
    toggleSoundscape: () => {},
    officePet: false,
    toggleOfficePet: () => {},
    petType: 'cat',
    setPetType: () => {},
    theme: 'classic',
    setTheme: () => {},
    mood: 'normal',
    watchdogRestarts: 0,
    triggerWorkflow: () => {},
    activeEvent: null,
    hour: 9,
    minute: 5,
    externalStatus: {
      's1~dev': { status: 'done', task: 'Edit', vendor: 'codex', displayName: 'Casey', duty: 'dev' },
    },
    statusSource: 'external',
    tokens: {},
    integrationHealth: { state: 'online' },
    reducedMotion: true,
    dailyDoneLedger: { counts: {} },
    dailyBlockedLedger: { counts: {} },
    ...overrides,
  }

  const storeHook = (selector) => selector(mockState)
  storeHook.setState = () => {}
  storeHook.getState = () => mockState

  vi.doMock('../src/systems/store', () => ({
    STATUS_COLORS: statusColors,
    useOfficeStore: storeHook,
  }))
  vi.doMock('../src/systems/store.js', () => ({
    STATUS_COLORS: statusColors,
    useOfficeStore: storeHook,
  }))
  vi.doMock('../src/i18n', () => ({
    behaviorLabel: (behavior) => behavior,
    charName: (id) => ({ 's1~dev': 'Casey' }[id] || id),
    t: (_key, fallback) => fallback,
    setLocale: () => {},
    availableLocales: () => ['en', 'zh-TW'],
    useLocale: () => 'en',
    eventName: (id) => id,
  }))
  vi.doMock('../src/i18n.js', () => ({
    behaviorLabel: (behavior) => behavior,
    charName: (id) => ({ 's1~dev': 'Casey' }[id] || id),
    t: (_key, fallback) => fallback,
    setLocale: () => {},
    availableLocales: () => ['en', 'zh-TW'],
    useLocale: () => 'en',
    eventName: (id) => id,
  }))

  const { renderToStaticMarkup } = await import('react-dom/server')
  const { default: ControlPanel } = await import('../src/components/ControlPanel.jsx')
  return { html: renderToStaticMarkup(<ControlPanel mode={mode} />), statusColors }
}

describe('ControlPanel - floating gear and popover', () => {
  it('closed: only the gear is rendered, without badge when nobody needs attention', async () => {
    const { html } = await renderControlPanelWithMockStore({}, { open: false })
    expect(html).toContain('aria-label="Settings"')
    expect(html).toContain('aria-expanded="false"')
    expect(html).not.toContain('data-attention-badge')
    expect(html).not.toContain('class="roster"')
    expect(html).not.toContain('data-appearance-status')
  })

  it('open: the Boss mode switch is off and sits between Character style and Language', async () => {
    const { html } = await renderControlPanelWithMockStore()
    expect(html).toMatch(/aria-checked="false" data-boss-switch/)
    const at = ['data-appearance-status', 'data-boss-switch', 'aria-label="Switch language"'].map((part) => html.indexOf(part))
    expect(at.every((index) => index > 0)).toBe(true)
    expect(at).toEqual([...at].sort((a, b) => a - b))
  })

  it('closed: badge, accessible name and live region report blocked agents and connection trouble', async () => {
    const { html } = await renderControlPanelWithMockStore({
      externalStatus: { 's1~dev': { status: 'blocked' } },
      integrationHealth: { state: 'offline' },
    }, { open: false })
    expect(html).toMatch(/data-attention-badge="true"[^>]*>1</)
    expect(html).toContain('aria-label="Settings · Waiting on you: Casey · Connection status: offline"')
    expect(html).toContain('aria-live="polite">Waiting on you: Casey<')
  })

  it('open: holds every control and the running agents with name, vendor, duty and status', async () => {
    const { html, statusColors } = await renderControlPanelWithMockStore()
    expect(html).toContain('09:05')
    expect(html).toContain('Connection status: live')
    expect(html).toContain('<span>Pause</span>')
    expect(html).toContain('data-appearance-option="pixel"')
    expect(html).toContain('<b>Casey · Codex</b> Developer')
    expect(html).toContain('done')
    expect(html).toContain(`background-color:${statusColors.done}`)
  })

  it('panel mode keeps its own bar and has no floating gear', async () => {
    const { html } = await renderControlPanelWithMockStore({}, { open: false, mode: 'panel' })
    expect(html).toContain('aria-label="Pause"')
    expect(html).toContain('role="tooltip"')
    expect(html).not.toContain('data-settings-toggle')
  })
})
