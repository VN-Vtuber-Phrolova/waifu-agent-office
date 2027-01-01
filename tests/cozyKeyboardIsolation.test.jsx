import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ effects: [], pause: vi.fn(), setLocale: vi.fn(), listeners: {} }))
vi.mock('react', async original => ({ ...await original(), useEffect: fn => env.effects.push(fn) }))
vi.mock('../src/components/PixelOffice', () => ({ default: () => null }))
vi.mock('../src/components/ControlPanel', () => ({ default: () => null }))
vi.mock('../src/components/ActivityFeed', () => ({ default: () => null }))
vi.mock('../src/components/SkyPage.jsx', () => ({ default: ({ children }) => children }))
vi.mock('../src/systems/platformDetect', () => ({ detectPlatform: () => 'browser', getPlatformConfig: () => ({}) }))
vi.mock('../src/systems/store', () => ({ useOfficeStore: { getState: () => ({ togglePause: env.pause }) } }))
vi.mock('../src/i18n', () => ({
  setLocale: env.setLocale,
  nextLanguage: () => 'vi',
}))
import App from '../src/App.jsx'

afterEach(() => vi.unstubAllGlobals())
it('global pause ignores consumed and native interactive keys but retains background Space', () => {
  vi.stubGlobal('window', {
    location: { search: '' },
    addEventListener: (name, handler) => { env.listeners[name] = handler },
    removeEventListener: vi.fn(),
  })
  renderToStaticMarkup(<App />)
  const cleanups = env.effects.map(fn => fn())
  const event = { key: ' ', target: { tagName: 'BUTTON' }, preventDefault: vi.fn() }
  env.listeners.keydown({ ...event, defaultPrevented: true })
  expect(env.pause).not.toHaveBeenCalled()
  env.listeners.keydown({ ...event, defaultPrevented: false })
  expect(env.pause).not.toHaveBeenCalled()
  expect(event.preventDefault).not.toHaveBeenCalled()
  // Space scrolls the focused Help group of the settings.
  const help = { tagName: 'DIV', closest: (selector) => (selector.includes('[role="tabpanel"]') ? help : null) }
  env.listeners.keydown({ ...event, target: help, defaultPrevented: false })
  expect(env.pause).not.toHaveBeenCalled()
  expect(event.preventDefault).not.toHaveBeenCalled()
  env.listeners.keydown({ ...event, target: { tagName: 'BODY' }, defaultPrevented: false })
  expect(env.pause).toHaveBeenCalledOnce()

  const repeatSpace = {
    key: ' ', repeat: true, defaultPrevented: false,
    target: { tagName: 'BODY' }, preventDefault: vi.fn(),
  }
  env.listeners.keydown(repeatSpace)
  expect(repeatSpace.preventDefault).toHaveBeenCalledOnce()
  expect(env.pause).toHaveBeenCalledOnce()

  env.listeners.keydown({ key: 'L', repeat: false, defaultPrevented: false, target: { tagName: 'BODY' } })
  env.listeners.keydown({ key: 'L', repeat: true, defaultPrevented: false, target: { tagName: 'BODY' } })
  // In a select, letters jump to an option.
  env.listeners.keydown({ key: 'l', repeat: false, defaultPrevented: false, target: { tagName: 'SELECT' } })
  expect(env.setLocale).toHaveBeenCalledOnce()
  expect(env.setLocale).toHaveBeenCalledWith('vi')

  // Browser/shell chords (Ctrl+L = address bar, Cmd+L, Alt+L, Ctrl+Space) are not office shortcuts.
  for (const modifier of ['ctrlKey', 'metaKey', 'altKey']) {
    const chordSpace = { key: ' ', [modifier]: true, defaultPrevented: false, target: { tagName: 'BODY' }, preventDefault: vi.fn() }
    env.listeners.keydown({ key: 'l', [modifier]: true, defaultPrevented: false, target: { tagName: 'BODY' } })
    env.listeners.keydown(chordSpace)
    expect(chordSpace.preventDefault).not.toHaveBeenCalled()
  }
  expect(env.setLocale).toHaveBeenCalledOnce()
  expect(env.pause).toHaveBeenCalledOnce()

  const repeatedButtonSpace = {
    key: ' ', repeat: true, defaultPrevented: false,
    target: { tagName: 'BUTTON' }, preventDefault: vi.fn(),
  }
  env.listeners.keydown(repeatedButtonSpace)
  expect(repeatedButtonSpace.preventDefault).not.toHaveBeenCalled()
  expect(env.pause).toHaveBeenCalledOnce()
  cleanups.forEach(fn => fn?.())
})
