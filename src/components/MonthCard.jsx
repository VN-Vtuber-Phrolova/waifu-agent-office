import React, { useId, useState } from 'react'
import { t, useLocale } from '../i18n'
import { holidaysOn, lunarDate, monthWeeks, parseKey, toKey } from '../systems/calendar.js'
import { cozyButtonClass, cozyPopoverClass, useCozyPopover } from './useCozyPopover.js'

const NAMES = {
  newYear: 'New Year', tet: 'Tet', hungKings: 'Hung Kings Day', reunification: 'Reunification Day',
  labor: 'Labor Day', nationalDay: 'National Day', midAutumn: 'Mid-Autumn', christmas: 'Christmas',
}

export default function MonthCard({ today, onClose, reducedMotion = false }) {
  const lang = useLocale()
  const titleId = useId()
  const closeRef = useCozyPopover(onClose)
  const now = parseKey(today)
  const [shown, setShown] = useState({ year: now.year, month: now.month })
  const { year, month } = shown
  const move = (by) => {
    const d = new Date(year, month - 1 + by, 1)
    setShown({ year: d.getFullYear(), month: d.getMonth() + 1 })
  }
  const format = (options, d) => new Intl.DateTimeFormat(lang, options).format(d)
  const weeks = monthWeeks(year, month)
  const name = (id) => t(`calendar.holidays.${id}`, NAMES[id])
  const holidays = weeks.flat().filter(Boolean)
    .map((day) => ({ day, names: holidaysOn(toKey(year, month, day)).map(name) }))
    .filter((h) => h.names.length)
  const navClass = `${cozyButtonClass} !px-2.5 !py-1`
  return (
    <section role="dialog" aria-modal="false" aria-labelledby={titleId} className={cozyPopoverClass} data-month-card={`${year}-${month}`}
      style={{ width: 'min(340px, calc(100vw - 24px))', animation: reducedMotion ? 'none' : 'cozy-card-lift 180ms ease-out' }}>
      <div className="flex items-center gap-1.5">
        <h2 id={titleId} aria-live="polite" className="flex-1 text-sm font-semibold">{format({ month: 'long', year: 'numeric' }, new Date(year, month - 1, 1))}</h2>
        <button type="button" className={navClass} onClick={() => move(-1)} aria-label={t('calendar.previous', 'Previous month')}>‹</button>
        <button type="button" className={navClass} onClick={() => setShown({ year: now.year, month: now.month })}>{t('calendar.today', 'Today')}</button>
        <button type="button" className={navClass} onClick={() => move(1)} aria-label={t('calendar.next', 'Next month')}>›</button>
        <button type="button" ref={closeRef} className={navClass} onClick={onClose} aria-label={t('cozy.close', 'Close')}>×</button>
      </div>
      <table className="mt-3 w-full table-fixed border-separate border-spacing-0.5 text-center text-sm">
        {/* 1 January 2024 was a Monday. */}
        <thead><tr>{Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i)).map((d) => (
          <th key={d.getDate()} scope="col" abbr={format({ weekday: 'long' }, d)} className="pb-1 text-xs font-normal text-stone-500 dark:text-stone-300">{format({ weekday: 'short' }, d)}</th>
        ))}</tr></thead>
        <tbody>{weeks.map((week, w) => (
          <tr key={w}>{week.map((day, i) => {
            if (!day) return <td key={i} />
            const key = toKey(year, month, day)
            const lunar = lunarDate(key)
            const isToday = key === today
            const isHoliday = holidaysOn(key).length > 0
            return (
              <td key={i} aria-current={isToday ? 'date' : undefined} data-holiday={isHoliday || undefined}
                className={`rounded-md py-0.5 leading-tight ${isToday ? 'bg-[#1F3A5F] font-semibold text-white' : isHoliday ? 'bg-red-100 font-semibold text-red-800 dark:bg-red-900/50 dark:text-red-100' : ''}`}>
                {day}
                <span className={`block text-[10px] font-normal ${isToday || isHoliday ? '' : 'text-stone-500 dark:text-stone-300'}`}>
                  <span className="sr-only">{t('calendar.lunar', 'lunar')} </span>{lunar.day === 1 ? `1/${lunar.month}` : lunar.day}
                </span>
              </td>
            )
          })}</tr>
        ))}</tbody>
      </table>
      {holidays.length > 0 && (
        <ul className="mt-2 border-t border-stone-200 pt-2 text-xs dark:border-stone-600">
          {holidays.map((h) => <li key={h.day}><b>{h.day}</b> {h.names.join(', ')}</li>)}
        </ul>
      )}
    </section>
  )
}
