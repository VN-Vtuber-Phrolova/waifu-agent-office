import React from 'react'

// Original chibi characters (not copied from any artwork). Actor-local units: feet at (0,0), about 40 tall.
const LOOKS = {
  claude: { line: '#7A3B2A', hair: '#F08A45', shine: '#FFB77A', eye: '#B45A1E', outfit: '#FFF4E6' },
  codex: { line: '#1F4560', hair: '#37B7B0', shine: '#8FE3DC', eye: '#1D7F8C', outfit: '#2C4766' },
}

function Eyes({ status, color }) {
  const arc = { fill: 'none', stroke: color, strokeWidth: 1.1, strokeLinecap: 'round' }
  if (status === 'done') return <path d="M-7 -21q2.5 -3 5 0M2 -21q2.5 -3 5 0" {...arc} />
  if (status === 'blocked') return <path d="M-7 -23l4 2l-4 2M7 -23l-4 2l4 2" {...arc} />
  return (
    <g>
      {[-4.6, 4.6].map((x) => (
        <g key={x}>
          <ellipse cx={x} cy={-21} rx={2.1} ry={2.8} fill={color} />
          <circle cx={x - 0.7} cy={-22.2} r={0.9} fill="#fff" />
        </g>
      ))}
    </g>
  )
}

export default function Chibi({ vendor = 'claude', accent = '#F08A45', status = 'idle', bob = false }) {
  const v = vendor === 'codex' ? 'codex' : 'claude'
  const c = LOOKS[v]
  const edge = { stroke: c.line, strokeWidth: 0.9, strokeLinejoin: 'round' }
  return (
    <g data-body="chibi" data-vendor={v} style={{ pointerEvents: 'none' }}>
      <ellipse cx={0} cy={1} rx={10} ry={3} fill="rgba(0,0,0,0.15)" />
      <g className={bob ? 'avo-pixel-walk-bob' : undefined}>
        {/* back hair */}
        {v === 'claude'
          ? <path d="M-13 -28C-18 -18 -12 -12 -16 -5C-11 -6 -9 -8 -8 -10L8 -10C9 -7 12 -5 16 -6C12 -12 18 -20 13 -28Z" fill={c.hair} {...edge} />
          : <path d="M-13 -28C-16 -18 -15 -12 -11 -10L11 -10C15 -12 16 -18 13 -28Z" fill={c.hair} {...edge} />}
        {/* body and legs */}
        <path d="M-4 -3v4M4 -3v4" stroke={c.line} strokeWidth="2.6" strokeLinecap="round" />
        <path d="M-6 -13L6 -13L9 -2L-9 -2Z" fill={c.outfit} {...edge} />
        {/* scarf in the role colour, so roles stay tellable apart */}
        <path d="M-8 -13.5Q0 -9.5 8 -13.5L8 -10.5Q0 -6.5 -8 -10.5Z" fill={accent} {...edge} />
        <path d="M5 -10l3 6l-3 0.5l-2 -5.5Z" fill={accent} {...edge} />
        {/* face */}
        <ellipse cx={0} cy={-23} rx={11.5} ry={11} fill="#FFE6D5" {...edge} />
        <Eyes status={status} color={c.eye} />
        <ellipse cx={-7.6} cy={-17.6} rx={2} ry={1.1} fill="#FF9E9E" opacity="0.7" />
        <ellipse cx={7.6} cy={-17.6} rx={2} ry={1.1} fill="#FF9E9E" opacity="0.7" />
        <path d="M-1.6 -16.6q1.6 2 3.2 0" fill="none" stroke={c.line} strokeWidth="0.8" strokeLinecap="round" />
        {/* fringe */}
        <path d="M-12.5 -22C-15 -40 15 -40 12.5 -22C10 -25 9 -27 8 -30C7 -26 5 -24.5 3 -24C3 -26 2.5 -28 2 -29C0 -25 -4 -24 -6 -24C-6 -26 -6 -27 -6.5 -28C-8 -25 -10 -23 -12.5 -22Z" fill={c.hair} {...edge} />
        <path d="M-7 -33q7 -3.5 14 0" fill="none" stroke={c.shine} strokeWidth="1.6" strokeLinecap="round" />
        {v === 'claude' ? (
          <g transform="translate(9 -31)">
            {[0, 45, 90, 135].map((r) => <ellipse key={r} rx={4.6} ry={1.4} transform={`rotate(${r})`} fill="#FFC83D" />)}
            <circle r={1.7} fill="#B45A1E" />
          </g>
        ) : (
          <g>
            <path d="M0 -36C-1 -42 5 -44 7 -40" fill="none" stroke={c.hair} strokeWidth="1.8" strokeLinecap="round" />
            <rect x={5} y={-33} width={9} height={6} rx={2} fill="#fff" {...edge} />
            <path d="M6.8 -31.6l1.8 1.6l-1.8 1.6M9.8 -28.6h2.4" fill="none" stroke={c.line} strokeWidth="0.8" />
          </g>
        )}
      </g>
    </g>
  )
}
