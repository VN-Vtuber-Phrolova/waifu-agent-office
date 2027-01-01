import { describe, expect, it, vi } from 'vitest'
import { SETTINGS_POPOVER_STYLE, isOutsideSettings, SETTINGS_PANEL_STYLE, focusSelectedTab, handleSettingsKey } from '../src/components/settingsPopover.js'

const node = (inside = []) => ({ contains: (t) => inside.includes(t), focus: vi.fn() })

describe('settings popover (AVO-208/209)', () => {
  it('gear mousedown is not outside, so the gear click can close an open menu', () => {
    const gearBtn = {}, item = {}, other = {}
    const menu = node([item]), gear = node([gearBtn])
    expect(isOutsideSettings(gearBtn, menu, gear)).toBe(false)
    expect(isOutsideSettings(item, menu, gear)).toBe(false)
    expect(isOutsideSettings(other, menu, gear)).toBe(true)
  })
  it('open moves focus to the selected tab', () => {
    const tab = { focus: vi.fn() }
    const panel = { querySelector: vi.fn(() => tab) }
    expect(focusSelectedTab(panel)).toBe(true)
    expect(panel.querySelector).toHaveBeenCalledWith('[role="tab"][aria-selected="true"]')
    expect(tab.focus).toHaveBeenCalledOnce()
    expect(focusSelectedTab({ querySelector: () => null })).toBe(false)
    expect(focusSelectedTab(null)).toBe(false)
  })
  it('Escape closes and returns focus to gear; other keys do nothing', () => {
    const close = vi.fn(), gear = node()
    expect(handleSettingsKey({ key: 'a' }, close, gear)).toBe(false)
    expect(close).not.toHaveBeenCalled()
    const esc = { key: 'Escape', stopPropagation: vi.fn() }
    expect(handleSettingsKey(esc, close, gear)).toBe(true)
    expect(esc.stopPropagation).toHaveBeenCalledOnce() // the inspector's window listener must not also close
    expect(close).toHaveBeenCalledOnce()
    expect(gear.focus).toHaveBeenCalledOnce()
  })
  it('panel and first-run card are viewport-bounded, and the card scrolls', () => {
    expect(SETTINGS_PANEL_STYLE.height).toMatch(/100d?vh/)
    expect(SETTINGS_POPOVER_STYLE.maxHeight).toMatch(/100d?vh/)
    expect(SETTINGS_POPOVER_STYLE.overflowY).toBe('auto')
  })
})
