import React from 'react'
import { t, useLocale } from '../i18n'
import { parseKey } from '../systems/calendar.js'

export const WALL_CALENDAR = { x: 325, y: 140, w: 34, h: 21 }

// Small static ornaments, hung on both sides of the calendar.
const ORNAMENTS = {
  tet: (
    <g>
      <path d="M0 -7V-4M0 5V8" stroke="#C8962E" strokeWidth="1" />
      <rect x={-4.5} y={-4} width={9} height={9} rx={3.5} fill="#D9342B" stroke="#A8231C" strokeWidth="0.5" />
      <circle cy={0.5} r={2} fill="#FFD75E" />
    </g>
  ),
  midAutumn: (
    <g>
      <path d="M0 -8V-6M0 6V9" stroke="#C8962E" strokeWidth="1" />
      <path d="M0 -6.5L1.8 -2.2 6.3 -2 2.8 0.9 4 5.3 0 2.8 -4 5.3 -2.8 0.9 -6.3 -2 -1.8 -2.2Z" fill="#FFB52E" stroke="#D9342B" strokeWidth="0.8" />
    </g>
  ),
  christmas: (
    <g>
      <circle r={5} fill="none" stroke="#2E7D46" strokeWidth="3" />
      <path d="M0 5L-3.5 2.6V7.4ZM0 5L3.5 2.6V7.4Z" fill="#D9342B" />
      <circle cx={-3.6} cy={-3.4} r={0.9} fill="#FFD75E" />
      <circle cx={4} cy={-3} r={0.9} fill="#FFD75E" />
    </g>
  ),
}

// Wall calendar on the partition wall. Without `onOpen` it is only a picture (compact panel).
const WallCalendar = React.memo(function WallCalendar({ dateKey, festival = null, onOpen }) {
  const lang = useLocale()
  const { year, month, day } = parseKey(dateKey)
  const date = new Date(year, month - 1, day)
  const part = (options) => new Intl.DateTimeFormat(lang, options).format(date)
  const { x, y, w, h } = WALL_CALENDAR
  const activate = (event) => {
    event.stopPropagation()
    event.currentTarget.focus()
    onOpen()
  }
  const button = onOpen ? {
    role: 'button', tabIndex: 0, style: { cursor: 'pointer' }, onClick: activate,
    'aria-label': `${t('calendar.open', 'Open the calendar')}: ${part({ dateStyle: 'full' })}`,
    onKeyDown: (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return
      event.preventDefault()
      if (!event.repeat) activate(event)
    },
  } : { role: 'img', 'aria-label': part({ dateStyle: 'full' }) }
  return (
    <>
      {ORNAMENTS[festival] && (
        <g data-festival={festival} aria-hidden="true" pointerEvents="none">
          <g transform={`translate(${x - 14} ${y + 10})`}>{ORNAMENTS[festival]}</g>
          <g transform={`translate(${x + w + 14} ${y + 10})`}>{ORNAMENTS[festival]}</g>
        </g>
      )}
      <g data-wall-calendar={dateKey} {...button}>
        {onOpen && <title>{t('calendar.open', 'Open the calendar')}</title>}
        <rect x={x - 5} y={y - 2} width={w + 10} height={h + 4} fill="transparent" pointerEvents="all" />
        <rect x={x} y={y} width={w} height={h} rx={2} fill="#FFFFFF" stroke="#C9D8E6" strokeWidth="0.6" />
        <path d={`M${x} ${y + 7.5}V${y + 2}a2 2 0 0 1 2 -2H${x + w - 2}a2 2 0 0 1 2 2V${y + 7.5}Z`} fill="#D9453D" />
        <g fontFamily="'Segoe UI', system-ui, sans-serif" textAnchor="middle" fontWeight="bold" pointerEvents="none">
          <text x={x + w / 2} y={y + 6.7} fontSize="8.2" fill="#FFFFFF">{part({ weekday: 'short' }).toUpperCase()}</text>
          <text x={x + 10} y={y + 18} fontSize="11" fill="#1F3A5F">{day}</text>
          <text x={x + 24.5} y={y + 17.8} fontSize="8.2" textLength="16" lengthAdjust="spacingAndGlyphs" fill="#52677F">{part({ month: 'short' }).toUpperCase()}</text>
        </g>
      </g>
    </>
  )
})

export default WallCalendar
