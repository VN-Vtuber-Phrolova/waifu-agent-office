// Movement of the user-controlled Boss (ADR-014). Pure: no React, no store, nothing written.
// Click routes and keyboard steps share one rule: the feet stay at least one unit inside the floor
// and outside furniture. Points are checked on whole units and cached, and segments are sampled every
// unit, so the margin also covers what lies between two samples.
import { getZone, isOnFloor, isOnObstacle } from './movementSystem.js'
import { WALK_SPEED } from './constants.js'
import { isRunningAgentId } from '../config/roleInfo.js'

export const BOSS_START = Object.freeze({ x: 115, y: 115 })
export const BOSS_SPEED = WALK_SPEED * 2
export const TALK_RANGE = 48
const WIDTH = 800
const HEIGHT = 560

const checked = new Uint8Array((WIDTH + 1) * (HEIGHT + 1)) // 0 unknown, 1 walkable, 2 blocked
const free = (x, y) => isOnFloor(x, y) && !isOnObstacle(x, y)

export function canStand(x, y) {
  const px = Math.round(x), py = Math.round(y)
  if (!(px >= 0 && px <= WIDTH && py >= 0 && py <= HEIGHT)) return false
  const key = py * (WIDTH + 1) + px
  if (!checked[key]) {
    checked[key] = free(px - 1, py - 1) && free(px + 1, py - 1) && free(px - 1, py + 1) && free(px + 1, py + 1) ? 1 : 2
  }
  return checked[key] === 1
}

export function isClearLine(a, b) {
  const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y))
  for (let i = 0; i <= steps; i++) {
    const k = steps ? i / steps : 0
    if (!canStand(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k)) return false
  }
  return true
}

// ─── Click routes: breadth-first search over a grid of 8-unit cells ───
const CELL = 8
const COLS = WIDTH / CELL
const ROWS = HEIGHT / CELL
const center = (i) => ({ x: (i % COLS) * CELL + CELL / 2, y: Math.floor(i / COLS) * CELL + CELL / 2 })
let cells = null
const openCells = () => (cells ||= Array.from({ length: COLS * ROWS }, (_, i) => canStand(center(i).x, center(i).y)))

function neighbours(i) {
  const col = i % COLS
  return [col > 0 && i - 1, col < COLS - 1 && i + 1, i - COLS, i + COLS]
    .filter((n) => n !== false && openCells()[n])
}

// The nearest point the Boss can stand on, searched in growing squares around the click.
export function nearestStand(point) {
  const cx = Math.max(0, Math.min(WIDTH, point.x)), cy = Math.max(0, Math.min(HEIGHT, point.y))
  if (canStand(cx, cy)) return { x: cx, y: cy }
  const ox = Math.round(cx), oy = Math.round(cy)
  let best = null, bestDistance = Infinity
  for (let r = 1; r <= WIDTH && r - 1 <= bestDistance; r++) {
    const visit = (x, y) => {
      const distance = Math.hypot(x - cx, y - cy)
      if (distance < bestDistance && canStand(x, y)) { best = { x, y }; bestDistance = distance }
    }
    for (let d = -r; d <= r; d++) { visit(ox + d, oy - r); visit(ox + d, oy + r); visit(ox - r, oy + d); visit(ox + r, oy + d) }
  }
  return best
}

// The closest open cell within two cells that can be reached from a point in a straight line, or -1.
function cellNear(point) {
  const col = Math.floor(point.x / CELL), row = Math.floor(point.y / CELL)
  let best = -1, bestDistance = Infinity
  for (let r = Math.max(0, row - 2); r <= Math.min(ROWS - 1, row + 2); r++) {
    for (let c = Math.max(0, col - 2); c <= Math.min(COLS - 1, col + 2); c++) {
      const i = r * COLS + c, at = center(i), distance = Math.hypot(at.x - point.x, at.y - point.y)
      if (openCells()[i] && distance < bestDistance && isClearLine(point, at)) { best = i; bestDistance = distance }
    }
  }
  return best
}

// How a point joins the grid: { cell, via } where `via` are the corners in between. The gap between the
// whiteboard and the east wall is one unit wide and holds no cell, so from there it first goes straight
// along an axis until a cell is in view.
export function joinGrid(point) {
  const cell = cellNear(point)
  if (cell >= 0) return { cell, via: [] }
  let best = null
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    for (let d = 1; canStand(point.x + dx * d, point.y + dy * d); d++) {
      const corner = { x: point.x + dx * d, y: point.y + dy * d }
      const at = cellNear(corner)
      if (at < 0) continue
      if (!best || d < best.d) best = { cell: at, via: [corner], d }
      break
    }
  }
  return best
}

// Corner points from `from` to the walkable point nearest to `to`. Null only if there is no way.
export function planRoute(from, to) {
  const goal = nearestStand(to)
  if (!goal) return null
  if (isClearLine(from, goal)) return [{ ...from }, goal]
  const entry = joinGrid(from), exit = joinGrid(goal)
  if (!entry || !exit) return null
  const start = entry.cell, end = exit.cell
  const next = new Int32Array(COLS * ROWS).fill(-1)
  const queue = [end]
  next[end] = end
  for (let head = 0; head < queue.length && next[start] < 0; head++) {
    for (const n of neighbours(queue[head])) if (next[n] < 0) { next[n] = queue[head]; queue.push(n) }
  }
  if (next[start] < 0) return null
  const steps = [{ ...from }, ...entry.via]
  for (let i = start; ; i = next[i]) { steps.push(center(i)); if (i === end) break }
  steps.push(...exit.via, goal)
  // Drop every step that a straight walk can skip.
  const route = [steps[0]]
  for (let i = 2; i < steps.length; i++) {
    if (!isClearLine(route[route.length - 1], steps[i])) route.push(steps[i - 1])
  }
  route.push(goal)
  return route
}

// Walks `distance` along the remaining corners. `rest` is empty on arrival.
export function followRoute(pos, corners, distance) {
  let { x, y } = pos
  const rest = corners.slice()
  while (rest.length) {
    const gap = Math.hypot(rest[0].x - x, rest[0].y - y)
    if (gap > distance) {
      x += (rest[0].x - x) * distance / gap
      y += (rest[0].y - y) * distance / gap
      break
    }
    distance -= gap
    ;({ x, y } = rest.shift())
  }
  return { pos: { x, y }, rest }
}

// One keyboard step, taken a unit at a time. Blocked diagonally, it slides along the free axis.
export function stepBoss(pos, dir, distance) {
  const length = Math.hypot(dir.x, dir.y)
  let { x, y } = pos
  if (!length || !(distance > 0)) return { x, y }
  const count = Math.ceil(distance)
  const dx = dir.x / length * distance / count, dy = dir.y / length * distance / count
  for (let i = 0; i < count; i++) {
    if (canStand(x + dx, y + dy)) { x += dx; y += dy }
    else if (dx && canStand(x + dx, y)) x += dx
    else if (dy && canStand(x, y + dy)) y += dy
    else break
  }
  return { x, y }
}

// ─── Who the Boss can talk to ───
// Moving agents are left out: the store holds their next waypoint, not the position on screen.
export function pickTarget(pos, agents, externalStatus) {
  let best = null, bestDistance = Infinity
  for (const id of Object.keys(externalStatus || {}).filter(isRunningAgentId).sort()) {
    const agent = agents?.[id]
    if (!agent?.position || agent.isMoving) continue
    const distance = Math.hypot(agent.position.x - pos.x, agent.position.y - pos.y)
    if (distance <= TALK_RANGE && distance < bestDistance
      && getZone(agent.position.x, agent.position.y) === getZone(pos.x, pos.y)) {
      best = id
      bestDistance = distance
    }
  }
  return best
}
