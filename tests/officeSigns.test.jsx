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
function plaque(id) {
  const m = html.match(new RegExp('data-room="' + id + '" transform="translate\\((\\d+) (\\d+)\\)"[^>]*><rect[^>]*width="(\\d+)"'))
  if (!m) throw Error('Missing plaque: ' + id)
  const [x, y, width] = m.slice(1).map(Number)
  return box(x - width / 2, y - 10, width, 14)
}

describe('localized room signs stay readable', () => {
  it('keeps the studio clear of the board and planning desks', () => {
    for (const obstacle of [BOARD, box(110, 221, 60, 38), box(230, 221, 60, 38)]) {
      expect(hits(plaque('studio'), obstacle)).toBe(false)
    }
  })
  it('places the meeting plaque between windows and table', () => {
    for (const window of WINDOWS) expect(hits(plaque('meeting'), window)).toBe(false)
    expect(plaque('meeting').y2).toBeLessThan(70)
  })
  it.each([['Next', 160], ['Busy', 186], ['Done', 212]])('%s fits its column', (label, x) => {
    expect(inside(sign(label), box(x, 175, 26, 10))).toBe(true)
  })
  it('leaves room for a three-digit count', () => {
    const title = sign('Tasks')
    expect(inside(title, box(160, 165, 78, 10))).toBe(true)
    expect(title.x2).toBeLessThan(234 - 3 * 6 * 0.6)
  })
  it('uses a checkmark instead of overlapping poster and notice lettering', () => {
    expect(html).toContain('M25 187l8 6 18-13')
    expect(html).not.toMatch(/>(NOTICE|SHIP IT|everyday|PLANNING|MEETING)</)
  })
})
