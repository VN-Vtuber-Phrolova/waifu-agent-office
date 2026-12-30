import { describe, it, expect } from 'vitest'
import { festivalOn, holidaysOn, lunarDate, monthWeeks, seasonOn, toKey } from '../src/systems/calendar.js'

// Spec: docs/specs/living-office-time-and-seats.md, increments 4 and 5.
describe('Vietnamese lunar calendar', () => {
  it.each([['2054-05-07', '2054-05-08'], ['2062-04-09', '2062-04-10']])(
    'keeps %s in the preceding lunar month', (last, next) => {
      expect([29, 30]).toContain(lunarDate(last).day)
      expect(lunarDate(next).day).toBe(1)
    })
  // 2007 and 2030 are years where the Vietnamese and Chinese dates differ.
  it.each(['2007-02-17', '2020-01-25', '2023-01-22', '2024-02-10', '2025-01-29', '2026-02-17', '2027-02-06', '2028-01-26', '2029-02-13', '2030-02-02'])(
    'Tet falls on %s', (key) => {
      expect(lunarDate(key)).toEqual({ day: 1, month: 1, leap: false })
      expect(holidaysOn(key)).toContain('tet')
    })

  it.each(['2023-09-29', '2024-09-17', '2025-10-06', '2026-09-25', '2027-09-15'])('Mid-Autumn falls on %s', (key) => {
    expect(holidaysOn(key)).toContain('midAutumn')
  })

  it.each(['2024-04-18', '2025-04-07', '2026-04-26'])('Hung Kings falls on %s', (key) => {
    expect(holidaysOn(key)).toContain('hungKings')
  })

  it('knows the leap months of 2023 (second) and 2025 (sixth)', () => {
    expect(lunarDate('2023-03-22')).toEqual({ day: 1, month: 2, leap: true })
    expect(lunarDate('2025-07-25')).toEqual({ day: 1, month: 6, leap: true })
  })

  it('runs without gaps for 30 years: days count up and each year has one Tet', () => {
    let prev = null
    const tet = {}
    for (const d = new Date(2020, 0, 1); d.getFullYear() < 2050; d.setDate(d.getDate() + 1)) {
      const key = toKey(d.getFullYear(), d.getMonth() + 1, d.getDate())
      const cur = lunarDate(key)
      if (prev) expect(cur.day === prev.day + 1 || (cur.day === 1 && prev.day >= 29), key).toBe(true)
      if (cur.day === 1 && cur.month === 1 && !cur.leap) tet[d.getFullYear()] = (tet[d.getFullYear()] || 0) + 1
      prev = cur
    }
    expect(Object.values(tet)).toEqual(Array(30).fill(1))
  })
})

describe('seasons, festivals and month layout', () => {
  it.each([['2026-03-01', 'spring'], ['2026-06-01', 'summer'], ['2026-09-01', 'autumn'], ['2026-12-01', 'winter'], ['2026-01-15', 'winter']])(
    '%s is %s', (key, season) => expect(seasonOn(key)).toBe(season))

  it('counts the days around Tet as spring', () => {
    expect(festivalOn('2026-02-16')).toBe('tet')
    expect(seasonOn('2026-02-16')).toBe('spring')
    expect(seasonOn('2026-02-27')).toBe('winter')
  })

  it('decorates around Christmas and Mid-Autumn only', () => {
    expect(festivalOn('2026-12-25')).toBe('christmas')
    expect(festivalOn('2026-12-27')).toBe(null)
    expect(festivalOn('2026-09-25')).toBe('midAutumn')
    expect(festivalOn('2026-07-01')).toBe(null)
  })

  it('lays out weeks from Monday, including a leap February', () => {
    expect(monthWeeks(2026, 12)[0]).toEqual([null, 1, 2, 3, 4, 5, 6])
    expect(monthWeeks(2028, 2).flat().filter(Boolean)).toHaveLength(29)
    expect(monthWeeks(2026, 12).every((w) => w.length === 7)).toBe(true)
  })
})
