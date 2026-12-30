// Calendar facts for the scene (spec: docs/specs/living-office-time-and-seats.md). Pure and offline.
// Dates are local day keys, 'YYYY-MM-DD', as kept in the store.

const pad = (n) => String(n).padStart(2, '0')
export const toKey = (year, month, day) => `${year}-${pad(month)}-${pad(day)}`
export function parseKey(key) {
  const [year, month, day] = String(key).split('-').map(Number)
  return { year, month, day }
}

// ── Vietnamese lunar calendar, UTC+7 ──
// Ho Ngoc Duc's algorithm, after Meeus. Browsers only offer the Chinese calendar (UTC+8), which
// gives another Tet in some years, such as 2007 and 2030.
const TZ = 7 / 24
const RAD = Math.PI / 180
const SYNODIC = 29.530588853

const julianDay = (y, m, d) => Math.floor(Date.UTC(y, m - 1, d) / 86400000) + 2440588

function newMoonDay(k) {
  const t = k / 1236.85, t2 = t * t, t3 = t2 * t
  const mean = 2415020.75933 + 29.53058868 * k + 0.0001178 * t2 - 0.000000155 * t3
    + 0.00033 * Math.sin((166.56 + 132.87 * t - 0.009173 * t2) * RAD)
  const m = (359.2242 + 29.10535608 * k - 0.0000333 * t2 - 0.00000347 * t3) * RAD
  const mp = (306.0253 + 385.81691806 * k + 0.0107306 * t2 + 0.00001236 * t3) * RAD
  const f = (21.2964 + 390.67050646 * k - 0.0016528 * t2 - 0.00000239 * t3) * RAD
  const c = (0.1734 - 0.000393 * t) * Math.sin(m) + 0.0021 * Math.sin(2 * m)
    - 0.4068 * Math.sin(mp) + 0.0161 * Math.sin(2 * mp) - 0.0004 * Math.sin(3 * mp)
    + 0.0104 * Math.sin(2 * f) - 0.0051 * Math.sin(m + mp) - 0.0074 * Math.sin(m - mp)
    + 0.0004 * Math.sin(2 * f + m) - 0.0004 * Math.sin(2 * f - m) - 0.0006 * Math.sin(2 * f + mp)
    + 0.001 * Math.sin(2 * f - mp) + 0.0005 * Math.sin(2 * mp + m)
  const deltaT = -0.000278 + 0.000265 * t + 0.000262 * t2
  return Math.floor(mean + c - deltaT + 0.5 + TZ)
}

// Which twelfth of the ecliptic the sun is in at local midnight, 0 to 11.
function sunSector(jd) {
  const t = (jd - 0.5 - TZ - 2451545) / 36525, t2 = t * t
  const m = (357.5291 + 35999.0503 * t - 0.0001559 * t2 - 0.00000048 * t * t2) * RAD
  const l = 280.46645 + 36000.76983 * t + 0.0003032 * t2
    + (1.9146 - 0.004817 * t - 0.000014 * t2) * Math.sin(m)
    + (0.019993 - 0.000101 * t) * Math.sin(2 * m) + 0.00029 * Math.sin(3 * m)
  return Math.floor((((l % 360) + 360) % 360) / 30)
}

// First day of the lunar month that contains the winter solstice.
function month11(year) {
  const k = Math.floor((julianDay(year, 12, 31) - 2415021) / SYNODIC)
  const nm = newMoonDay(k)
  return sunSector(nm) >= 9 ? newMoonDay(k - 1) : nm
}

function leapOffset(a11) {
  const k = Math.floor((a11 - 2415021.076998695) / SYNODIC + 0.5)
  let i = 1, last, sector = sunSector(newMoonDay(k + i))
  do {
    last = sector
    i += 1
    sector = sunSector(newMoonDay(k + i))
  } while (sector !== last && i < 14)
  return i - 1
}

export function lunarDate(key) {
  const { year, month, day } = parseKey(key)
  const jd = julianDay(year, month, day)
  // A mean lunation can put even the estimated new moon after the local date.
  let k = Math.floor((jd - 2415021.076998695) / SYNODIC) + 1
  let start = newMoonDay(k)
  while (start > jd) start = newMoonDay(--k)
  let a11 = month11(year), b11 = a11
  if (a11 >= start) a11 = month11(year - 1)
  else b11 = month11(year + 1)
  const diff = Math.floor((start - a11) / 29)
  let lunarMonth = diff + 11
  let leap = false
  if (b11 - a11 > 365) {
    const offset = leapOffset(a11)
    if (diff >= offset) {
      lunarMonth = diff + 10
      leap = diff === offset
    }
  }
  if (lunarMonth > 12) lunarMonth -= 12
  return { day: jd - start + 1, month: lunarMonth, leap }
}

// ── Holidays ──
const SOLAR = { '1-1': 'newYear', '4-30': 'reunification', '5-1': 'labor', '9-2': 'nationalDay', '12-25': 'christmas' }
const LUNAR = { '1-1': 'tet', '2-1': 'tet', '3-1': 'tet', '10-3': 'hungKings', '15-8': 'midAutumn' } // day-month

// Holiday ids for a day; names are in the locales under calendar.holidays.
export function holidaysOn(key) {
  const { month, day } = parseKey(key)
  const lunar = lunarDate(key)
  return [SOLAR[`${month}-${day}`], !lunar.leap && LUNAR[`${lunar.day}-${lunar.month}`]].filter(Boolean)
}

// The holiday the room is decorated for, a few days around it, or null.
export function festivalOn(key) {
  const { month, day } = parseKey(key)
  if (month === 12 && day >= 18 && day <= 26) return 'christmas'
  const lunar = lunarDate(key)
  if (lunar.leap) return null
  if ((lunar.month === 12 && lunar.day >= 23) || (lunar.month === 1 && lunar.day <= 7)) return 'tet'
  if (lunar.month === 8 && lunar.day >= 10 && lunar.day <= 16) return 'midAutumn'
  return null
}

export function seasonOn(key) {
  if (festivalOn(key) === 'tet') return 'spring'
  return ['winter', 'spring', 'summer', 'autumn'][Math.floor((parseKey(key).month % 12) / 3)]
}

// Weeks of a month, Monday first; null marks a cell outside the month.
export function monthWeeks(year, month) {
  const lead = (new Date(year, month - 1, 1).getDay() + 6) % 7
  const days = new Date(year, month, 0).getDate()
  const cells = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)]
  while (cells.length % 7) cells.push(null)
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7))
}
