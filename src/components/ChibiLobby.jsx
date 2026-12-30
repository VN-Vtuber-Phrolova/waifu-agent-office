import React, { useState } from 'react'
import { useOfficeStore } from '../systems/store'
import { t, useLocale } from '../i18n'
import ChibiMotion from './ChibiMotion'
import { Sheet, useClock } from './ChibiSprites'

const scenes = [
  ['nap', 13000], ['walk', 5800], ['code', 8200], ['wave', 2600],
  ['chat', 7000], ['meeting', 6400], ['idle', 5200],
]

function Stage({ scene, duration, advance }) {
  const reduced = useOfficeStore(s => s.reducedMotion) || !!globalThis.window?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
  const paused = useOfficeStore(s => s.isPaused)
  const moving = scene === 'walk' || scene === 'nap'
  const ms = useClock(paused || reduced, moving ? 32 : 200)
  React.useEffect(() => { if (ms >= duration) advance() }, [ms, duration, advance])
  return ['claude','codex'].map((vendor,i) => {
    const time = reduced ? 6500 : ms - i * 270
    const start = 176 + i * 100
    const end = start + 203
    let action = scene
    let x = ['chat', 'meeting'].includes(scene) ? 283 + i * 84 : 270 + i * 110
    let left = i === 1 && ['code','wave'].includes(scene)
    let empty = false
    if (scene === 'nap') {
      const progress = Math.max(0,Math.min(1,(time-1700)/1750))
      empty = time < 3450 || time > 10600
      action = time < 1170 ? 'code' : time < 1700 ? 'idle' : time < 3450 ? 'run'
        : time < 10600 ? 'nap' : time < 12350 ? 'run' : 'idle'
      left = time >= 10600
      x = start + 203 * (left ? Math.max(0,1-(time-10600)/1750) : progress)
    }
    if (scene === 'walk') {
      left = time > 2600
      x = start + 203 * Math.max(0,1-Math.abs(time-2600)/2600)
      action = reduced || time < 0 || time > 5200 ? 'idle' : 'run'
    }
    return <g key={vendor} data-resting-vendor={vendor} data-action={action}>
      {empty && <g transform={`translate(${end} 126)`}><Sheet vendor={vendor} frame={4} size={82} /></g>}
      <g transform={`translate(${x} 126)`}>
        <ellipse rx="27" ry="4" fill="#332853" opacity=".2" />
        <ChibiMotion key={action} vendor={vendor} size={action === 'nap' ? 82 : 74} resting
          scene={action} left={left} still={reduced} />
        <rect x="-30" y="3" width="60" height="13" rx="7" fill="#fff" />
        <text y="12.5" textAnchor="middle" fontSize="9" fill="#373153">{i ? 'Codex' : 'Claude'}</text>
      </g>
    </g>
  })
}

export function ChibiLobby() {
  useLocale()
  const [index, setIndex] = useState(() => {
    const requested = new URLSearchParams(globalThis.window?.location?.search).get('motion')
    return Math.max(0, scenes.findIndex(([key]) => key === requested))
  })
  const [scene,duration] = scenes[index]
  const label = t(`preview.scenes.${scene}`)
  const next = () => setIndex(n => (n+1)%scenes.length)
  return <g data-chibi-preview={scene}>
    {['chat', 'meeting'].includes(scene) && <rect x="235" y="23" width="180" height="124" rx="15" fill="#fff4e6" stroke="#e1b990" pointerEvents="none" />}
    <Stage key={scene} scene={scene} duration={duration} advance={next} />
    <g role="button" tabIndex={0} aria-label={t('preview.aria').replace('{0}', label)} style={{cursor:'pointer'}}
      onClick={next} onKeyDown={e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); next() }
      }} transform="translate(166 28)">
      <rect x="-68" width="136" height="16" rx="8" fill="#393454" stroke="#fff" />
      <text y="11" fontSize="8.5" fill="white" textAnchor="middle">{t('preview.label').replace('{0}', label)} ›</text>
    </g>
  </g>
}
