// Which keys and clicks belong to the Boss. Pure, so they are testable without a DOM.

// Physical keys: Vietnamese input methods change `event.key` but not `event.code`.
const KEYS = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  KeyE: 'open',
}
const DIRECTIONS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }
const TYPING = 'input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="dialog"]'
const OWNERS = '[data-agent-id], [data-office-pet], [data-scene-action], [role="button"], [role="dialog"]'

// 'up' | 'down' | 'left' | 'right' | 'open', or null when the key is not for the Boss.
export function bossKeyAction(event, dialogOpen = false) {
  if (dialogOpen || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey) return null
  if (event.target?.closest?.(TYPING)) return null
  return KEYS[event.code] || null
}

// Sums the held keys, so opposite keys cancel out.
export function heldDirection(codes) {
  let x = 0, y = 0
  for (const action of new Set([...codes].map((code) => KEYS[code]))) {
    const [dx, dy] = DIRECTIONS[action] || [0, 0]
    x += dx
    y += dy
  }
  return { x, y }
}

// True when something in the scene has its own action for this click.
export function ownsClick(target) {
  return Boolean(target?.closest?.(OWNERS))
}
