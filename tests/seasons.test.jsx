import { describe, it, expect, vi, afterEach } from 'vitest'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import SkyDecor from '../src/components/SkyDecor.jsx'
import { decorSeason, resolveTheme } from '../src/systems/theme.js'

// Spec: docs/specs/living-office-time-and-seats.md, increment 4.
afterEach(() => { vi.unstubAllGlobals(); vi.resetModules() })

describe('following the season', () => {
  it('uses the season tint only in autumn and winter', () => {
    expect(['spring', 'summer', 'autumn', 'winter'].map((s) => resolveTheme('auto', s))).toEqual(['default', 'default', 'autumn', 'winter'])
  })

  it('lets a manual theme win over the season', () => {
    expect(resolveTheme('autumn', 'winter')).toBe('autumn')
    expect(decorSeason('autumn', 'winter')).toBe('autumn')
    expect(decorSeason('default', 'winter')).toBe('spring')
    expect(decorSeason('auto', 'winter')).toBe('winter')
  })

  it.each([[null, 'auto'], ['default', 'default'], ['winter', 'winter'], ['removed-theme', 'default']])(
    'starts from saved theme %s as %s', async (saved, expected) => {
      const storage = { getItem: (k) => (k === 'avo.theme' ? saved : null), setItem() {}, removeItem() {} }
      vi.stubGlobal('localStorage', storage)
      vi.stubGlobal('document', { getElementById: () => null })
      vi.stubGlobal('window', { localStorage: storage, location: { search: '' }, addEventListener() {}, matchMedia: () => ({ matches: false }) })
      vi.resetModules()
      const { useOfficeStore } = await import('../src/systems/store.js')
      expect(useOfficeStore.getState().theme).toBe(expected)
    })

  it('draws different decor per season, still and without butterflies in the cold half', () => {
    const html = Object.fromEntries(['spring', 'summer', 'autumn', 'winter'].map((s) => [s, renderToStaticMarkup(<svg><SkyDecor season={s} /></svg>)]))
    expect(new Set(Object.values(html)).size).toBe(4)
    for (const h of Object.values(html)) expect(h).not.toContain('<animate')
    expect(html.spring).toContain('#8FD0FF')
    expect(html.winter).not.toContain('#8FD0FF')
    expect(html.autumn).not.toContain('#8FD0FF')
  })
})
