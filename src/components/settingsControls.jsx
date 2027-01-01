import React, { useId } from 'react'
import { healthDotDetail } from './controlPanelLabels.js'
import { stepIn } from './settingsPopover.js'
import { t } from '../i18n'

// Building blocks of the settings panel (docs/design/settings-panel.md). Styles: `.set-*` in index.css.

const ICONS = {
  office: 'M3 14V2.75h7V14M10 6.5h3V14M1.75 14h12.5M5.25 5.5h2.5M5.25 8.25h2.5M5.25 11h2.5',
  look: 'M8 1.75a6.25 6.25 0 1 0 0 12.5c1.1 0 1.5-.8 1.2-1.6-.4-1.2.4-2.15 1.6-2.15h1.3c1.25 0 2.15-.95 2.15-2.25C14.25 4.6 11.5 1.75 8 1.75ZM5 8.5v.01M6.25 5.25v.01M10 5.25v.01',
  characters: 'M8 7.75a2.9 2.9 0 1 0 0-5.8 2.9 2.9 0 0 0 0 5.8ZM2.5 14.25c.35-2.7 2.5-4.25 5.5-4.25s5.15 1.55 5.5 4.25',
  general: 'M1.75 5h5.5M11.25 5h3M9.25 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM1.75 11h2.5M8.25 11h6M6.25 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  help: 'M8 14.25a6.25 6.25 0 1 0 0-12.5 6.25 6.25 0 0 0 0 12.5ZM6.1 6.25a1.9 1.9 0 1 1 2.75 1.7c-.6.3-.85.65-.85 1.3M8 11.5v.01',
  close: 'M4 4l8 8M12 4l-8 8',
  check: 'M3.5 8.5l3 3 6-7',
  warning: 'M8 2.25l6.25 11H1.75ZM8 6.5v3M8 11.5v.01',
}

export function Icon({ name, size = 16 }) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={name === 'check' ? 2 : 1.5}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
      <path d={ICONS[name]} />
    </svg>
  )
}

export function Section({ title, children }) {
  const id = useId()
  return (
    <section className="set-section" aria-labelledby={title ? id : undefined}>
      {title && <h3 id={id} className="set-heading">{title}</h3>}
      {children}
    </section>
  )
}

// A label with a control that is not a switch.
export function Row({ label, help, children }) {
  return (
    <div className="set-row">
      <span>{label}{help && <small>{help}</small>}</span>
      {children}
    </div>
  )
}

export function SwitchRow({ label, help, checked, onChange, ...rest }) {
  const id = useId()
  return (
    <button type="button" role="switch" aria-checked={checked} {...rest} className="set-row set-switch" onClick={() => onChange(!checked)}
      aria-labelledby={id} aria-describedby={help ? `${id}-help` : undefined}>
      <span><span id={id}>{label}</span>{help && <small id={`${id}-help`}>{help}</small>}</span>
      <span className="set-track" aria-hidden="true"><span /></span>
    </button>
  )
}

// One choice out of a few. One Tab stop, and the arrow keys choose, as in a native radio group.
export function Choices({ label, value, options, onChange, className, attribute }) {
  const ids = options.map(({ id }) => id)
  const stop = ids.includes(value) ? value : ids[0]
  const onKeyDown = (event) => {
    const next = stepIn(ids, stop, event)
    if (!next) return
    event.preventDefault()
    onChange(next)
    event.currentTarget.children[ids.indexOf(next)].focus()
  }
  return (
    <div role="radiogroup" aria-label={label} className={className} onKeyDown={onKeyDown}>
      {options.map(({ id, name, picture }) => (
        <button key={id} type="button" role="radio" aria-checked={value === id} {...(attribute && { [attribute]: id })}
          tabIndex={id === stop ? 0 : -1} onClick={() => onChange(id)}>
          {picture}
          <span>{name}</span>
          {className !== 'set-segments' && value === id && <i><Icon name="check" size={10} /></i>}
        </button>
      ))}
    </div>
  )
}

// AVO-130: ONE health dot replacing the 2–4 connection/integration pills that used to render
// side-by-side. `dot` comes from the pure `healthDotState` helper. Glance contract: a calm state
// (live/idle) shows the dot alone with detail on hover/focus; a trouble state (offline/degraded/
// fallback) auto-shows its inline label so a real problem is never hidden behind an interaction.
// Fully keyboard-operable: the dot is a focusable button and focus reveals the detail tooltip.
export const HEALTH_TONE = {
  red:     { bg: 'bg-red-500',                  text: 'text-red-600 dark:text-red-400' },
  amber:   { bg: 'bg-amber-500',                text: 'text-amber-600 dark:text-amber-400' },
  emerald: { bg: 'bg-emerald-500',              text: 'text-emerald-600 dark:text-emerald-400' },
  gray:    { bg: 'bg-gray-400 dark:bg-gray-500', text: 'text-gray-500 dark:text-gray-400' },
}

// `showDetail` keeps the text visible: inside the scrolling panel a tooltip would be clipped.
export function HealthDot({ dot, reducedMotion, calm, showDetail = false }) {
  const tone = HEALTH_TONE[dot.tone] || HEALTH_TONE.gray
  const detail = healthDotDetail(dot, t, calm)
  const summary = `${t('aria.health', 'Connection status')}: ${detail}`
  return (
    <div className="relative group shrink-0">
      <button
        type="button"
        className="flex items-center gap-1 rounded px-0.5 focus:outline-none focus-visible:ring-1 focus-visible:ring-gray-400 dark:focus-visible:ring-gray-500"
        aria-label={summary}
        title={detail}
      >
        <span className={`inline-block w-1.5 h-1.5 rounded-full ${tone.bg} ${dot.pulse && !reducedMotion ? 'animate-pulse' : ''}`} aria-hidden="true" />
        {(dot.trouble || showDetail) && <span data-health-detail className={`${showDetail ? 'text-[11px]' : 'text-[10px]'} font-medium ${tone.text}`}>{detail}</span>}
      </button>
      {!dot.trouble && !showDetail && (
        <span
          role="tooltip"
          className="pointer-events-none absolute bottom-full right-0 mb-1 whitespace-nowrap rounded bg-gray-800 text-white dark:bg-gray-200 dark:text-gray-900 px-1.5 py-0.5 text-[10px] opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
        >
          {detail}
        </span>
      )}
    </div>
  )
}
