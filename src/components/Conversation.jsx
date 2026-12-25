import React, { useId } from 'react'
import { useOfficeStore } from '../systems/store'
import { useClock } from './ChibiSprites'

// Milliseconds within one speaking turn. The gesture spans several syllables.
const beats = [[160,0],[370,1],[490,0],[720,2],[920,1],[1190,0],[1350,1],[1650,2],[1830,1],[2100,0],[2310,1],[3000,0]]

export default function Conversation({ vendor, size, still, meeting = false }) {
  const id = useId().replace(/:/g, '')
  const paused = useOfficeStore(s => s.isPaused)
  const reduced = still || window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const time = useClock(paused || reduced, 55)
  const blue = vendor === 'codex'
  const phase = (time + (blue ? 3000 : 0)) % 6000
  const mouth = reduced ? 0 : beats.find(([end]) => phase < end)?.[1] ?? 0
  const gesture = !reduced && phase >= 490 && phase < 1830
  const row = blue ? 512 : 0
  const floor = blue ? 496 : 482
  const lip = blue ? [233, 218] : [284, 192]
  const atlas = <image href="/skins/conversation.png" width="1536" height="1024" />
  return (
    <svg x={-size/2} y={-size*floor/512} width={size} height={size}
      viewBox="0 0 512 512" overflow="hidden" pointerEvents="none" data-chat-mouth={mouth}>
      <defs>
        <filter id={id} colorInterpolationFilters="sRGB">
          <feComponentTransfer><feFuncA type="linear" slope="1.12" intercept="-.12" /></feComponentTransfer>
        </filter>
      </defs>
      <g filter={`url(#${id})`}>
        <svg width="512" height="512" viewBox={`${gesture ? 1024 : 0} ${row} 512 512`} overflow="hidden">{atlas}</svg>
        <svg x={lip[0]} y={lip[1]} width="44" height="26" overflow="hidden"
          viewBox={`${lip[0] + mouth*512} ${row + lip[1]} 44 26`}>{atlas}</svg>
      </g>
      {!reduced && phase >= 160 && phase < 2370 && (
        <g transform={blue ? 'translate(60 120)' : 'translate(450 120)'}>
          <rect x="-49" y="-30" width="98" height="60" rx="30" fill="white" stroke="#67485d" strokeWidth="5" />
          {meeting ? (
            <path d="M-29 13 L-12 -5 L2 6 L27 -14 M10 -14 H27 V3" fill="none"
              stroke="#338879" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
          ) : [-22,0,22].map(x => <circle key={x} cx={x} cy={4*Math.sin(phase/115-x/18)} r="7"
            fill={blue ? '#4569a5' : '#c36140'} />)}
        </g>
      )}
    </svg>
  )
}
