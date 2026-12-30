import { describe, it, expect, vi, afterEach } from 'vitest'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import WallCalendar, { WALL_CALENDAR } from '../src/components/WallCalendar.jsx'
import MonthCard from '../src/components/MonthCard.jsx'
import { useOfficeStore } from '../src/systems/store.js'
import en from '../src/locales/en.json'
import zh from '../src/locales/zh-TW.json'

// Spec: docs/specs/living-office-time-and-seats.md, increment 5.
const wall = (props) => renderToStaticMarkup(<svg><WallCalendar dateKey="2026-12-28" {...props} /></svg>)

afterEach(() => vi.useRealTimers())

describe('wall calendar', () => {
  it('shows weekday, day and month, and fits on the wall between the two pictures', () => {
    const html = wall({ onOpen() {} })
    for (const text of ['MON', '28', 'DEC']) expect(html).toContain(`>${text}</text>`)
    const { x, y, w, h } = WALL_CALENDAR
    expect(y >= 138 && y + h <= 163).toBe(true)
    // Ornaments reach 21 units to each side; the pictures end at 254 and start at 430.
    expect(x - 21 > 254 && x + w + 21 < 430).toBe(true)
  })

  it('is a button only when it can open the month card', () => {
    expect(wall({ onOpen() {} })).toContain('role="button"')
    expect(wall({})).not.toContain('role="button"')
  })

  it('hangs ornaments only during a festival', () => {
    expect(wall({ festival: 'christmas' })).toContain('data-festival="christmas"')
    expect(wall({})).not.toContain('data-festival')
  })

  it('gets the new date from the minute clock at midnight', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 31, 23, 59))
    useOfficeStore.getState().updateTime()
    expect(useOfficeStore.getState().dateKey).toBe('2026-12-31')
    vi.setSystemTime(new Date(2027, 0, 1, 0, 0))
    useOfficeStore.getState().updateTime()
    expect(useOfficeStore.getState().dateKey).toBe('2027-01-01')
  })
})

describe('month card', () => {
  it('marks today, the holiday and the lunar date', () => {
    const html = renderToStaticMarkup(<MonthCard today="2026-02-20" onClose={() => {}} />)
    expect(html).toContain('February 2026')
    expect(html.match(/aria-current="date"/g)).toHaveLength(1)
    expect(html.match(/data-holiday/g)).toHaveLength(3)
    expect(html).toContain('<b>17</b> Tet')
    expect(html).toContain('1/1')
  })

  it('has the same calendar texts in both languages', () => {
    expect(Object.keys(zh.calendar)).toEqual(Object.keys(en.calendar))
    expect(Object.keys(zh.calendar.holidays)).toEqual(Object.keys(en.calendar.holidays))
  })
})
