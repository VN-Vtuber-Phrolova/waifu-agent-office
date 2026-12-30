import { describe, it, expect } from 'vitest'
import React from 'react'
import { readFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { skyAt, skyClock, skyVars } from '../src/systems/sky.js'
import { getLightingOverlay, MAX_OPACITY } from '../src/systems/lighting.js'
import { WallWindow } from '../src/components/TopDownFurniture.jsx'

// Spec: docs/specs/living-office-time-and-seats.md, increment 3.
const STEPS = Array.from({ length: 144 }, (_, i) => i / 6)
const rgb = (c) => c.match(/\d+/g).map(Number)
const hex = (h) => (h.length === 4 ? [...h.slice(1)].map((c) => parseInt(c + c, 16)) : [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)))

describe('sky', () => {
  it('midday equals the daytime defaults in index.css', () => {
    const css = readFileSync('src/index.css', 'utf8')
    const day = skyVars(12)
    for (const name of ['top', 'mid', 'bottom', 'cloud']) {
      const fallback = css.match(new RegExp(`var\\(--sky-${name}, (#[0-9a-f]+)\\)`))[1]
      expect(rgb(day[`--sky-${name}`]), name).toEqual(hex(fallback))
    }
    expect(skyAt(12).stars).toBe(0)
  })

  it('changes gradually all day, midnight included', () => {
    for (const [i, clock] of STEPS.entries()) {
      const a = skyAt(clock), b = skyAt(STEPS[(i + 1) % STEPS.length])
      for (const key of ['top', 'mid', 'bottom', 'cloud', 'glass']) {
        const jump = Math.max(...rgb(a[key]).map((v, c) => Math.abs(v - rgb(b[key])[c])))
        expect(jump, `${key} at ${clock}`).toBeLessThanOrEqual(36)
      }
    }
  })

  it('has a dark starry night and survives a bad clock', () => {
    expect(skyAt(23)).toEqual(skyAt(2))
    expect(skyAt(23).stars).toBe(1)
    expect(Math.max(...rgb(skyAt(23).top))).toBeLessThan(60)
    expect(skyAt(undefined)).toEqual(skyAt(12))
  })

  it('moves in 10-minute steps', () => {
    expect(skyClock({ hour: 18, minute: 9 })).toBe(18)
    expect(skyClock({ hour: 18, minute: 30 })).toBe(18.5)
    expect(skyClock({ hour: 18 })).toBe(18)
  })

  it('keeps the room tint within its limit at every step', () => {
    for (const clock of STEPS) expect(getLightingOverlay(clock).opacity).toBeLessThanOrEqual(MAX_OPACITY)
  })

  it('paints the window glass from the same sky', () => {
    expect(renderToStaticMarkup(<svg><WallWindow x={0} y={0} hour={18} clock={18.5} /></svg>)).toContain(`fill="${skyAt(18.5).glass}"`)
  })
})
