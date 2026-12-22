import React from 'react'

// Original, static decoration (clouds, petals, butterflies). Drawn under furniture and agents,
// carries no status meaning, and never takes pointer events.
const CLOUDS = [[150, 245, 1.1], [470, 362, 0.9], [300, 96, 0.8], [120, 505, 0.7], [690, 250, 0.7]]
const PETALS = [[60, 210, -25], [250, 260, 30], [355, 372, -50], [505, 225, 15], [190, 80, 40], [420, 108, -15],
  [262, 470, 20], [590, 535, -35], [660, 215, 55], [755, 260, -20], [315, 185, -40], [95, 355, 35]]
const BUTTERFLIES = [[285, 232, 1], [515, 100, 0.8], [130, 385, 0.7]]

export default function SkyDecor() {
  return (
    <g aria-hidden="true" style={{ pointerEvents: 'none' }}>
      {CLOUDS.map(([x, y, k]) => (
        <g key={`c${x}`} transform={`translate(${x} ${y}) scale(${k})`} fill="#D6EEFF" opacity="0.7">
          <ellipse cx="0" cy="6" rx="42" ry="11" />
          <circle cx="-14" cy="1" r="13" />
          <circle cx="8" cy="-4" r="17" />
          <circle cx="24" cy="3" r="10" />
        </g>
      ))}
      {PETALS.map(([x, y, r]) => (
        <path key={`p${x}-${y}`} transform={`translate(${x} ${y}) rotate(${r})`}
          d="M0 -5C4 -4 5 1 1 5L0 3L-1 5C-5 1 -4 -4 0 -5Z" fill="#FFB7D0" opacity="0.75" />
      ))}
      {BUTTERFLIES.map(([x, y, k]) => (
        <g key={`b${x}`} transform={`translate(${x} ${y}) scale(${k}) rotate(-12)`} opacity="0.8">
          <path d="M0 0C-5 -12 -17 -10 -13 -2C-18 6 -5 11 0 2Z" fill="#8FD0FF" />
          <path d="M0 0C5 -12 17 -10 13 -2C18 6 5 11 0 2Z" fill="#B7A6E8" />
          <rect x="-0.8" y="-5" width="1.6" height="11" rx="0.8" fill="#47688C" />
        </g>
      ))}
    </g>
  )
}
