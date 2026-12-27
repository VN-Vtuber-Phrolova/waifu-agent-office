import { describe, expect, it } from 'vitest'
import { getZone, isOnFloor, isOnObstacle, DOOR_SIDES } from '../src/systems/movementSystem.js'
import { BOSS_START, TALK_RANGE, canStand, followRoute, isClearLine, joinGrid, nearestStand, pickTarget, planRoute, stepBoss } from '../src/systems/bossMotion.js'

const legal = (p) => isOnFloor(p.x, p.y) && !isOnObstacle(p.x, p.y)

// Small seeded generator, so a failure can be repeated.
function seeded(seed) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function illegalSamples(route, step = 0.2) {
  let bad = 0
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1], b = route[i]
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / step))
    for (let k = 0; k <= n; k++) if (!legal({ x: a.x + (b.x - a.x) * k / n, y: a.y + (b.y - a.y) * k / n })) bad++
  }
  return bad
}

describe('Boss click routes', () => {
  it('5,000 random clicks from legal positions, doors included, all give a legal path', () => {
    const random = seeded(14)
    const doors = [[90, 133, 138, 168], [215, 394, 266, 424], [510, 394, 561, 424], [593, 187, 628, 233]]
    const failures = []
    for (let i = 0; i < 5000; i++) {
      let from
      do {
        const [x1, y1, x2, y2] = i % 5 === 0 ? doors[(i / 5) % 4] : [0, 0, 800, 560]
        from = { x: x1 + random() * (x2 - x1), y: y1 + random() * (y2 - y1) }
      } while (!canStand(from.x, from.y))
      const click = { x: random() * 800, y: random() * 560 }
      const route = planRoute(from, click)
      const end = route?.at(-1)
      const exact = !canStand(click.x, click.y) || (end?.x === click.x && end?.y === click.y)
      if (!route || !exact || illegalSamples(route)) failures.push({ from, click, route })
    }
    expect(failures).toEqual([])
  }, 60_000)

  // The prototype gave no path here: the gap between the whiteboard and the east wall is one unit
  // wide, so no 8-unit cell has its center in it.
  it('reaches and leaves the one-unit gap beside the whiteboard', () => {
    for (const y of [285, 310, 335]) {
      const gap = { x: 592, y }
      expect(canStand(gap.x, gap.y)).toBe(true)
      for (const [from, to] of [[gap, { x: 300, y: 290 }], [BOSS_START, gap]]) {
        const route = planRoute(from, to)
        expect(route.at(-1)).toEqual(to)
        expect(illegalSamples(route)).toBe(0)
      }
    }
  })

  // Exhaustive counterpart of the random test: the grid is one piece, and every whole-unit point the
  // Boss can stand on joins it.
  it('every walkable whole-unit point joins one connected grid', () => {
    const open = (c, r) => canStand(c * 8 + 4, r * 8 + 4)
    const seen = new Set(), queue = [[14, 14]]
    while (queue.length) {
      const [c, r] = queue.pop()
      if (seen.has(r * 100 + c) || !open(c, r)) continue
      seen.add(r * 100 + c)
      queue.push([c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1])
    }
    const apart = [], lost = []
    for (let r = 0; r < 70; r++) for (let c = 0; c < 100; c++) if (open(c, r) && !seen.has(r * 100 + c)) apart.push([c, r])
    let points = 0
    for (let y = 0; y <= 560; y++) for (let x = 0; x <= 800; x++) {
      if (!canStand(x, y)) continue
      points++
      if (!joinGrid({ x, y })) lost.push([x, y])
    }
    expect(points).toBeGreaterThan(300_000)
    expect(apart).toEqual([])
    expect(lost).toEqual([])
  }, 60_000)

  it('sends a click on furniture or a wall to the nearest walkable point', () => {
    expect(nearestStand({ x: 300, y: 290 })).toEqual({ x: 300, y: 290 })
    for (const click of [{ x: 705, y: 160 }, { x: 610, y: 300 }, { x: 0, y: 0 }, { x: 175, y: 490 }, { x: -50, y: 900 }]) {
      const at = nearestStand(click)
      expect(canStand(at.x, at.y)).toBe(true)
      const cx = Math.max(0, Math.min(800, click.x)), cy = Math.max(0, Math.min(560, click.y))
      const found = Math.hypot(at.x - cx, at.y - cy)
      let nearest = Infinity
      for (let y = 0; y <= 560; y++) for (let x = 0; x <= 800; x++) {
        if (canStand(x, y)) nearest = Math.min(nearest, Math.hypot(x - cx, y - cy))
      }
      expect(found).toBeCloseTo(nearest, 6)
    }
  })

  it('walks the corners in order and stops exactly at the end', () => {
    const route = [{ x: 100, y: 110 }, { x: 110, y: 110 }, { x: 110, y: 120 }]
    let state = followRoute(route[0], route.slice(1), 15)
    expect(state).toEqual({ pos: { x: 110, y: 115 }, rest: [{ x: 110, y: 120 }] })
    state = followRoute(state.pos, state.rest, 50)
    expect(state).toEqual({ pos: { x: 110, y: 120 }, rest: [] })
  })
})

describe('Boss keyboard steps', () => {
  it('never leaves the floor or enters furniture over a long random walk', () => {
    const random = seeded(7)
    let pos = { ...BOSS_START }, dir = { x: 1, y: 0 }
    const rooms = new Set()
    for (let i = 0; i < 40_000; i++) {
      if (i % 30 === 0) dir = { x: Math.floor(random() * 3) - 1, y: Math.floor(random() * 3) - 1 }
      pos = stepBoss(pos, dir, 1 + random() * 11)
      if (!legal(pos) || !canStand(pos.x, pos.y)) throw new Error(`illegal at ${JSON.stringify(pos)}`)
      rooms.add(getZone(pos.x, pos.y))
    }
    expect(rooms.size).toBeGreaterThan(1)
  })
  it('slides along an edge it meets diagonally', () => {
    const at = stepBoss({ x: 300, y: 130 }, { x: 1, y: 1 }, 40) // the north wall blocks downwards
    expect(at.x).toBeGreaterThan(320)
    expect(at.y).toBeLessThanOrEqual(133)
  })
  it('moves diagonally no faster than straight, and stays put without a direction', () => {
    const from = { x: 300, y: 60 }
    const straight = stepBoss(from, { x: 1, y: 0 }, 10), diagonal = stepBoss(from, { x: 1, y: 1 }, 10)
    expect(Math.hypot(diagonal.x - from.x, diagonal.y - from.y)).toBeCloseTo(straight.x - from.x, 6)
    expect(stepBoss(from, { x: 0, y: 0 }, 10)).toEqual(from)
    expect(stepBoss(from, { x: 1, y: 0 }, 0)).toEqual(from)
  })
  it('walks through every door in a straight line', () => {
    for (const sides of Object.values(DOOR_SIDES)) {
      const [a, b] = Object.values(sides)
      expect(isClearLine(a, b)).toBe(true)
    }
  })
})

describe('who the Boss can talk to', () => {
  const at = (x, y, extra = {}) => ({ position: { x, y }, isMoving: false, ...extra })
  const pick = (pos, agents, running = Object.keys(agents)) =>
    pickTarget(pos, agents, Object.fromEntries(running.map((id) => [id, { status: 'working' }])))
  const pos = { x: 300, y: 290 }

  it('picks the nearest running agent in range', () => {
    expect(pick(pos, { 'a~dev': at(330, 290), 'b~qa': at(310, 290) })).toBe('b~qa')
    expect(pick(pos, { 'a~dev': at(300 + TALK_RANGE, 290) })).toBe('a~dev')
    expect(pick(pos, { 'a~dev': at(301 + TALK_RANGE, 290) })).toBe(null)
  })
  it('breaks a tie by id', () => {
    expect(pick(pos, { 'b~dev': at(320, 290), 'a~dev': at(280, 290) })).toBe('a~dev')
  })
  it('skips moving agents, decorative ids and agents that are not running', () => {
    expect(pick(pos, { 'a~dev': at(310, 290, { isMoving: true }) })).toBe(null)
    expect(pick(pos, { dev: at(310, 290) })).toBe(null)
    expect(pick(pos, { 'a~dev': at(310, 290) }, [])).toBe(null)
    expect(pick(pos, {}, ['gone~dev'])).toBe(null)
  })
  it('does not reach through a wall', () => {
    expect(pick({ x: 588, y: 300 }, { 'a~dev': at(632, 300) })).toBe(null)
  })
})
