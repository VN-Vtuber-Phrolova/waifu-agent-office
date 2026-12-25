import React, { useEffect, useState } from 'react'
import { useOfficeStore } from '../systems/store'

export function useClock(stopped, delay) {
  const [time, setTime] = useState(0)
  useEffect(() => {
    if (stopped) return
    let last = performance.now()
    const timer = setInterval(() => {
      const now = performance.now()
      const dt = Math.min(now - last, delay * 3)
      last = now
      if (!document.hidden) setTime(t => t + dt)
    }, delay)
    return () => clearInterval(timer)
  }, [stopped, delay])
  return time
}

// Anchor the different poses to the same floor line, even as the duvet rises.
const floor = {
  claude: [407,407,407,821,785,796,1207,1207,1207],
  codex: [407,407,407,827,784,813,1225,1225,1225],
}
const typing = [0,0,0,1,1,0,1,1,3,0,0,0,1,1,0,1,1,1,4,4,4,4,5,5,0,0]

export function Sheet({ vendor, frame, size, left = false, work = false }) {
  const side = work ? 512 : 418
  const narrow = work && vendor === 'claude'
  const x = (frame % 3) * (narrow ? 516 : side)
  const y = Math.floor(frame / 3) * side
  const height = work ? side : floor[vendor][frame] - y
  return (
    <g pointerEvents="none" transform={left ? 'scale(-1 1)' : undefined} data-sprite-frame={frame}>
      <svg x={-size/2} y={-size*height/side} width={size} height={size*height/side}
        viewBox={`${x} ${y} ${narrow ? 504 : side} ${height}`} overflow="hidden" preserveAspectRatio="none">
        <image href={`/skins/${vendor}-${work ? 'coding' : 'motion'}.png`}
          width={work ? 1536 : 1254} height={work ? 1024 : 1254} />
      </svg>
    </g>
  )
}

export function SpriteAction({ vendor, size, scene, left, still }) {
  const paused = useOfficeStore(s => s.isPaused)
  const ms = useClock(paused || still, scene === 'run' ? 85 : 110)
  if (scene === 'run') {
    return <Sheet vendor={vendor} size={size} frame={still ? 1 : Math.floor(ms / 105) % 4} left={left} />
  }
  if (scene === 'nap') {
    const frame = still ? 8 : ms < 940 ? 5 : ms < 1620 ? 6 : ms < 2410 ? 7 : 8
    const breath = frame === 8 && !still ? Math.sin(ms / 610) * .014 : 0
    return <g transform={`scale(1 ${1+breath})`}>
      <Sheet vendor={vendor} frame={frame} size={size} />
      {frame >= 7 && <text x={size*.22} y={-size*(.72 + breath*4)} fontSize={size*.14}
        fill="#fff" stroke="#59486e" strokeWidth={size*.027} paintOrder="stroke" fontWeight="bold">z</text>}
    </g>
  }
  const frame = scene === 'wave' ? (ms % 930 < 480 ? 2 : 5) :
    typing[(Math.floor(ms / 150) + (vendor === 'codex' ? 6 : 0)) % typing.length]
  return <Sheet vendor={vendor} size={size} frame={frame} work left={left} />
}
