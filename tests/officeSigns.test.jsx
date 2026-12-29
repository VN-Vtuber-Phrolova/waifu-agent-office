import { describe, it, expect } from 'vitest'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import PixelOffice from '../src/components/PixelOffice.jsx'

// Spec: docs/specs/living-office-time-and-seats.md, increment 1.
const html = renderToStaticMarkup(<PixelOffice />)

// Monospace glyphs are 0.6em wide; capitals rise about 0.75em and descenders drop about 0.2em.
function sign(label, scale = 1) {
  const m = html.match(new RegExp(`<text x="([\\d.]+)" y="([\\d.]+)"[^>]*font-size="([\\d.]+)"[^>]*>${label}</text>`))
  if (!m) throw new Error(`sign not rendered: ${label}`)
  const [x, y, size] = m.slice(1).map(Number)
  const half = (label.length * size * 0.6 * scale) / 2
  return { x1: x - half, x2: x + half, y1: y - size * 0.75 * scale, y2: y + size * 0.2 * scale, fill: m[0].match(/fill="([^"]+)"/)[1] }
}
const box = (x, y, w, h) => ({ x1: x, y1: y, x2: x + w, y2: y + h })
const hits = (a, b) => a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1
const inside = (a, b) => a.x1 >= b.x1 && a.x2 <= b.x2 && a.y1 >= b.y1 && a.y2 <= b.y2

const BOARD = box(160, 165, 78, 52)
const WINDOWS = [box(632, 14, 44, 26), box(696, 14, 44, 26), box(744, 14, 40, 26)]
const LABEL_MAX = 2.4 // labelTextScale ceiling in PixelOffice

describe('room signs stay readable', () => {
  it('PLANNING is clear of the sprint board and both planning desks', () => {
    for (const other of [BOARD, box(110, 221, 60, 38), box(230, 221, 60, 38)]) {
      expect(hits(sign('PLANNING'), other)).toBe(false)
    }
  })

  it.each([1, LABEL_MAX])('MEETING is clear of the windows and the outer wall at scale %s', (scale) => {
    const s = sign('MEETING', scale)
    expect(WINDOWS.some((w) => hits(s, w))).toBe(false)
    expect(inside(s, box(623, 10, 167, 408))).toBe(true)
  })

  it('NOTICE does not use its board color and is clear of the postcard', () => {
    expect(sign('NOTICE').fill).not.toBe('#8B7355')
    expect(hits(sign('NOTICE'), box(246, 65, 20, 16))).toBe(false)
  })

  it.each([['TODO', 160], ['DOING', 186], ['DONE', 212]])('%s fits its column at the largest board scale', (label, x) => {
    expect(inside(sign(label, 1.35), box(x, 175, 26, 10))).toBe(true)
  })

  it('SPRINT fits the header and leaves room for a three-digit count', () => {
    const s = sign('SPRINT', 1.35)
    expect(inside(s, box(160, 165, 78, 10))).toBe(true)
    expect(s.x2).toBeLessThan(234 - 3 * 6 * 0.6 * 1.35)
  })

  it('both poster lines fit the poster at its largest scale without touching', () => {
    const a = sign('SHIP IT', 1.5), b = sign('everyday', 1.5)
    const poster = box(15, 170, 50, 28)
    expect(inside(a, poster) && inside(b, poster)).toBe(true)
    expect(hits(a, b)).toBe(false)
  })
})
