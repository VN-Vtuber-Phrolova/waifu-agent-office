// spec_ref: docs/specs/boss-mode.md
import { afterEach, describe, expect, it, vi } from 'vitest'
import React from 'react'
import fs from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { bossKeyAction, heldDirection, ownsClick } from '../src/components/bossInput.js'

let fakeState = null
vi.mock('../src/systems/store', async (importOriginal) => {
  const real = await importOriginal()
  const useOfficeStore = (selector) => selector(fakeState)
  useOfficeStore.getState = () => fakeState
  useOfficeStore.setState = () => {}
  useOfficeStore.subscribe = () => () => {}
  return { ...real, useOfficeStore, __realStore: real.useOfficeStore }
})
const { __realStore } = await import('../src/systems/store')
const { updateBossPreferences } = await import('../src/systems/bossPreferences.js')
const { default: PixelOffice } = await import('../src/components/PixelOffice.jsx')
const { BossSettings } = await import('../src/components/SettingsPanel.jsx')

const scene = (over = {}, props = {}) => {
  fakeState = { ...__realStore.getInitialState(), ...over }
  return renderToStaticMarkup(<PixelOffice {...props} />)
}
const running = () => {
  const { agents } = __realStore.getInitialState()
  return {
    agents: { ...agents, 'claude-1~dev': { ...agents.dev, id: 'claude-1~dev' } },
    externalStatus: { 'claude-1~dev': { status: 'working', vendor: 'claude', expiresAt: Date.now() + 60_000 } },
  }
}
const visit = { activeEvent: { id: 'boss-visit', duration: 10000 } }

afterEach(() => updateBossPreferences({ enabled: false, name: '', look: 'navy' }))

describe('Boss keys (AC6)', () => {
  const inside = (matches) => ({ closest: (selector) => (selector.split(', ').some((s) => matches.includes(s)) ? {} : null) })
  const press = (over = {}, dialog = false) => bossKeyAction({ code: 'KeyW', target: inside([]), ...over }, dialog)

  it('reads arrows, WASD and E by physical key', () => {
    const codes = ['ArrowUp', 'KeyW', 'ArrowDown', 'KeyS', 'ArrowLeft', 'KeyA', 'ArrowRight', 'KeyD', 'KeyE']
    expect(codes.map((code) => press({ code }))).toEqual(['up', 'up', 'down', 'down', 'left', 'left', 'right', 'right', 'open'])
    expect(press({ code: 'KeyW', key: 'ư' })).toBe('up') // Vietnamese input method
  })
  it('leaves Space, L and every other key alone', () => {
    for (const code of ['Space', 'KeyL', 'Enter', 'Escape', 'Tab', undefined]) expect(press({ code })).toBe(null)
  })
  it('ignores typing fields, dialogs, modifiers and handled events', () => {
    for (const place of ['input', 'textarea', 'select', '[contenteditable="true"]', '[role="dialog"]']) {
      expect(press({ target: inside([place]) })).toBe(null)
    }
    for (const flag of ['ctrlKey', 'altKey', 'metaKey', 'defaultPrevented']) expect(press({ [flag]: true })).toBe(null)
    expect(press({}, true)).toBe(null)
    expect(press({ target: undefined })).toBe('up')
  })
  it('adds held keys, and opposite keys cancel out', () => {
    expect(heldDirection(new Set(['KeyW', 'ArrowRight']))).toEqual({ x: 1, y: -1 })
    expect(heldDirection(new Set(['KeyW', 'ArrowUp']))).toEqual({ x: 0, y: -1 })
    expect(heldDirection(new Set(['KeyA', 'KeyD']))).toEqual({ x: 0, y: 0 })
  })
})

describe('who owns a click (AC5)', () => {
  it('leaves clicks with their object, and takes the rest', () => {
    const on = (owner) => ({ closest: (selector) => (selector.split(', ').includes(owner) ? {} : null) })
    for (const owner of ['[data-agent-id]', '[data-office-pet]', '[data-scene-action]', '[role="button"]', '[role="dialog"]']) {
      expect(ownsClick(on(owner))).toBe(true)
    }
    expect(ownsClick(on('rect'))).toBe(false)
    expect(ownsClick(null)).toBe(false)
  })
  it('the whiteboard and the coffee machine are marked', () => {
    const html = scene()
    expect(html).toContain('data-scene-action="coffee"')
    expect(html).toContain('data-scene-action="whiteboard"')
  })
})

describe('the Boss in the scene', () => {
  it('off: no Boss, no prompt and no live region (AC1)', () => {
    expect(scene(running())).not.toMatch(/data-boss/)
  })
  it('on: one Boss at the entrance with the chosen name and look, also in an empty office (AC2)', () => {
    updateBossPreferences({ enabled: true, name: '<b>Ann</b>', look: 'plum' })
    for (const state of [running(), {}]) {
      const html = scene(state)
      expect(html.match(/data-boss="user"/g)).toHaveLength(1)
      expect(html).toContain('data-boss-look="plum"')
      expect(html).toContain('translate(115, 98.8)') // feet at (115, 115)
      expect(html).toContain('&lt;b&gt;Ann&lt;/b&gt;')
      expect(html.match(/<g[^>]*data-boss="user"[^>]*>/)[0]).not.toContain('data-agent-id')
      expect(html).toContain('data-boss-live')
    }
  })
  it('uses the default name when none is set', () => {
    updateBossPreferences({ enabled: true })
    expect(scene().match(/<g[^>]*data-boss="user"[^>]*>/)[0]).toMatch(/aria-label="(Boss|老闆)"/)
  })
  it('is absent in panel mode and in the roster view (AC14)', () => {
    updateBossPreferences({ enabled: true })
    expect(scene(running(), { mode: 'panel' })).not.toMatch(/data-boss/)
    expect(scene({ ...running(), rosterMode: true })).not.toMatch(/data-boss/)
  })
  it('draws the scripted boss only while Boss mode is off (AC1, AC9)', () => {
    for (const state of [running(), {}]) {
      expect(scene({ ...state, ...visit })).toContain('data-visitor="boss"')
      updateBossPreferences({ enabled: true })
      const html = scene({ ...state, ...visit })
      expect(html).not.toContain('data-visitor="boss"')
      expect(html.match(/data-boss="user"/g)).toHaveLength(1)
      updateBossPreferences({ enabled: false })
    }
  })
  it('writes nothing to the agent store and imports no transport (AC2, AC8)', () => {
    const source = ['components/UserBoss.jsx', 'components/bossInput.js', 'systems/bossMotion.js', 'systems/bossPreferences.js']
      .map((file) => fs.readFileSync(`src/${file}`, 'utf8')).join('\n')
    expect(source).not.toMatch(/setState\(|applyExternalStatus|transport\/|inference\/|setAgent|fetch\(/)
  })
})

describe('Boss settings (AC12, AC16)', () => {
  it('shows name and look only while the mode is on', () => {
    fakeState = __realStore.getInitialState()
    const off = renderToStaticMarkup(<BossSettings />)
    expect(off).toContain('aria-checked="false"')
    expect(off).not.toContain('data-boss-name')
    updateBossPreferences({ enabled: true, name: 'Ann', look: 'green' })
    const on = renderToStaticMarkup(<BossSettings />)
    expect(on).toMatch(/<input[^>]*maxLength="24"[^>]*value="Ann"|<input[^>]*value="Ann"[^>]*maxLength="24"/)
    expect(on.match(/role="radio"/g)).toHaveLength(3)
    expect(on).toMatch(/aria-checked="true" data-boss-look-option="green"/)
  })
  it('has every string in every language', () => {
    const [en, zh, vietnamese] = ['en', 'zh-TW', 'vi'].map((file) => JSON.parse(fs.readFileSync(`src/locales/${file}.json`, 'utf8')))
    const keys = (value, path = '') => (typeof value === 'object'
      ? Object.entries(value).flatMap(([key, child]) => keys(child, `${path}.${key}`)) : [path])
    for (const text of [zh, vietnamese]) expect(keys(text.boss)).toEqual(keys(en.boss))
    const used = fs.readFileSync('src/components/UserBoss.jsx', 'utf8') + fs.readFileSync('src/components/SettingsPanel.jsx', 'utf8')
    for (const [, key] of used.matchAll(/t\('boss\.(\w+)'/g)) expect(typeof en.boss[key]).toBe('string')
    for (const text of [en, zh, vietnamese]) expect(text.onboarding.shortcutBoss).toContain('WASD')
  })
})
