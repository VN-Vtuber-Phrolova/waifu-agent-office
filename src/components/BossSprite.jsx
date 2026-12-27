import React from 'react'

export const BOSS_SUITS = { navy: '#2C3E50', plum: '#6B3A5E', green: '#2F5D46' }

// The boss drawing, shared by the scripted visit and the user's Boss. Origin at the chest, feet at y = 12.
export default function BossSprite({ look = 'navy', bob = false }) {
  return (
    <>
      <ellipse cx={0} cy={12} rx={8} ry={3} fill="rgba(0,0,0,0.15)" />
      <g className={bob ? 'avo-pixel-walk-bob' : undefined}>
        {/* Suit and tie */}
        <rect x={-6} y={-4} width={12} height={14} rx={2} fill={BOSS_SUITS[look] || BOSS_SUITS.navy} />
        <line x1={0} y1={-2} x2={0} y2={6} stroke="#C0392B" strokeWidth="1.5" />
        {/* Head */}
        <circle cx={0} cy={-10} r={6} fill="#F5D0A9" />
        {/* Hair (slicked back) */}
        <path d="M-6,-12 Q0,-18 6,-12" fill="#333" />
        {/* Glasses */}
        <line x1={-5} y1={-11} x2={5} y2={-11} stroke="#333" strokeWidth="0.8" />
        <circle cx={-3} cy={-11} r={2.5} fill="none" stroke="#333" strokeWidth="0.8" />
        <circle cx={3} cy={-11} r={2.5} fill="none" stroke="#333" strokeWidth="0.8" />
        {/* Serious expression */}
        <line x1={-2} y1={-8} x2={2} y2={-8} stroke="#8B6548" strokeWidth="0.8" />
        {/* Clipboard */}
        <rect x={6} y={-2} width={6} height={8} rx={1} fill="#C8A060" stroke="#A08040" strokeWidth="0.5" />
        <line x1={7} y1={1} x2={11} y2={1} stroke="#666" strokeWidth="0.5" />
        <line x1={7} y1={3} x2={10} y2={3} stroke="#666" strokeWidth="0.5" />
      </g>
    </>
  )
}
