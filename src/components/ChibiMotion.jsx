import Conversation from './Conversation'
import { SpriteAction } from './ChibiSprites'
import { Puppet } from './ChibiScenes'
import React from 'react'
import { useOfficeStore } from '../systems/store'
import './ChibiMotion.css'

// Coordinates follow the two original 1254px skins. Keep the feet at the local origin.
const eyes = {
  claude: [[470, 475, -4], [762, 457, -4]],
  codex: [[520, 557, -11], [805, 503, -11]],
}

export default function ChibiMotion({ vendor, size, resting = false, walking = false, still = false, left = false, scene = 'idle' }) {
  const paused = useOfficeStore((s) => s.isPaused)
  const reduced = useOfficeStore((s) => s.reducedMotion)
  const blue = vendor === 'codex'
  const motion = still || reduced ? '' : 'chibi-live'
  const action = walking ? 'run' : scene
  if (['run','nap','code','wave'].includes(action)) {
    return <SpriteAction key={action} vendor={vendor} size={size} scene={action} left={left} still={still || reduced} />
  }
  if (scene === 'chat' || scene === 'meeting') return <Conversation meeting={scene === 'meeting'} vendor={vendor} size={size} still={still || reduced} />
  const acting = scene !== 'idle'
  const lids = (
    <g className="chibi-lids">
      {eyes[vendor].map(([x, y, angle]) => (
        <g key={x} transform={`translate(${x} ${y}) rotate(${angle})`}>
          <path fill="#fff0ec" d="M-104 5 Q-90 -81 0 -75 Q95 -75 101 4 Q95 66 0 62 Q-100 67 -104 5" />
          <path fill="none" stroke={blue ? '#51304c' : '#763839'} strokeWidth="17" strokeLinecap="round"
            d="M-78 18 Q0 -42 78 18 M-64 8 l-19 -9 M64 8 l19 -9" />
        </g>
      ))}
    </g>
  )
  const pose = acting ? 'scene' : resting ? vendor : 'focus'
  return (
    <g transform={`scale(${size / 1254})`} pointerEvents="none" aria-hidden="true"
      className={motion} style={{ '--play-chibi': paused ? 'paused' : 'running', '--blink': blue ? '4.1s' : '5.3s' }}>
      <g className={`chibi-pose chibi-${pose}`}>
        <g transform="translate(-627 -1254)">
          {acting ? <Puppet vendor={vendor} scene={scene} lids={lids} /> : <>
          <image href={`/skins/${vendor}.png`} width="1254" height="1254" />
          {lids}</>}
        </g>
      </g>
      {resting && !acting && <g transform={blue ? 'translate(475 -855)' : 'translate(-490 -860)'}>
        <g className="chibi-emote" stroke="white" strokeWidth="9" strokeLinejoin="round">
          {blue ? <path fill="#ffe580" d="M0 -96 Q10 -12 72 0 Q10 12 0 96 Q-10 12 -72 0 Q-10 -12 0 -96 M87 -115 l10 26 26 10 -26 10 -10 26 -10 -26 -26 -10 26 -10Z" />
            : <path fill="#ff7092" d="M0 56 C-159 -35 -40 -111 0 -48 C40 -111 159 -35 0 56Z" />}
        </g>
      </g>}
    </g>
  )
}
