// One sky for the page background and the windows (spec: docs/specs/living-office-time-and-seats.md).
// Pure: a local clock in fractional hours in, colors out. The room tint lives in lighting.js and is
// sampled at the same clock.

// top / mid / bottom: page gradient. cloud: page clouds. glass: window panes. stars: 0..1.
// 9:00 to 16:00 equals the plain daytime sky that .sky-page falls back to in index.css.
const DAY = { top: [22, 155, 244], mid: [124, 201, 251], bottom: [232, 246, 255], cloud: [255, 255, 255], glass: [135, 206, 235], stars: 0 }
const NIGHT = { top: [7, 11, 36], mid: [19, 26, 69], bottom: [42, 53, 104], cloud: [50, 60, 104], glass: [10, 10, 42], stars: 1 }
const KEYFRAMES = [
  { h: 0, ...NIGHT },
  { h: 5, ...NIGHT },
  { h: 6, top: [58, 72, 132], mid: [176, 132, 160], bottom: [255, 200, 168], cloud: [214, 176, 190], glass: [120, 98, 140], stars: 0.2 },
  { h: 7, top: [74, 146, 212], mid: [168, 196, 226], bottom: [255, 226, 196], cloud: [255, 240, 228], glass: [240, 190, 160], stars: 0 },
  { h: 9, ...DAY },
  { h: 16, ...DAY },
  { h: 17, top: [62, 132, 214], mid: [190, 190, 214], bottom: [255, 214, 160], cloud: [255, 236, 214], glass: [255, 190, 130], stars: 0 },
  { h: 18, top: [72, 88, 162], mid: [236, 138, 104], bottom: [255, 190, 130], cloud: [250, 186, 160], glass: [255, 136, 68], stars: 0 },
  { h: 19, top: [30, 34, 88], mid: [98, 70, 128], bottom: [180, 110, 130], cloud: [116, 88, 134], glass: [42, 34, 84], stars: 0.5 },
  { h: 20, ...NIGHT },
  { h: 24, ...NIGHT },
]

// Store selector: local time in 10-minute steps, so the room is redrawn six times an hour.
export function skyClock({ hour, minute }) {
  return hour + (Number.isFinite(minute) ? Math.floor(minute / 10) / 6 : 0)
}

export function skyAt(clock) {
  const n = Number(clock)
  const h = Number.isFinite(n) ? ((n % 24) + 24) % 24 : 12
  const i = KEYFRAMES.findIndex((k, idx) => idx > 0 && h <= k.h)
  const a = KEYFRAMES[i - 1], b = KEYFRAMES[i]
  const f = (h - a.h) / (b.h - a.h)
  const mix = (x, y) => x + (y - x) * f
  const color = (key) => `rgb(${a[key].map((v, c) => Math.round(mix(v, b[key][c]))).join(', ')})`
  return {
    top: color('top'), mid: color('mid'), bottom: color('bottom'), cloud: color('cloud'), glass: color('glass'),
    stars: Math.round(mix(a.stars, b.stars) * 100) / 100,
  }
}

export function skyVars(clock) {
  const s = skyAt(clock)
  return {
    '--sky-top': s.top, '--sky-mid': s.mid, '--sky-bottom': s.bottom, '--sky-cloud': s.cloud,
    '--sky-star': `rgba(255, 255, 255, ${s.stars})`,
  }
}
