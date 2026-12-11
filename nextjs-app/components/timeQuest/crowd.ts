import type { Period } from '@/lib/types'
import type { FigureStyle } from './figures'
import { SCENES } from './scenes'
import { CELL, type Facing, type Point, type StationMap, facingOf, findPath, smoothPath } from './world'

/**
 * The people who are not in the story.
 *
 * A street with one traveller and one teacher on it is a diagram. These are
 * passers-by: they walk a route of their own, stop, turn and go back. They
 * cannot be spoken to, carry no name and are attached to no sage — they are
 * there so the place looks inhabited, and nothing about them is a claim.
 *
 * Their routes are computed once from the same walk mask the player uses, so
 * nobody strolls through a wall, and the seed is fixed, so a street looks the
 * same on every visit.
 */

export type Walker = {
  pos: Point
  face: Facing
  style: FigureStyle
  route: Point[]
  leg: number
  back: boolean
  wait: number
  phase: number
  speed: number
  moving: boolean
}

/** A passer-by is the century's costume in another cloth, never the guide's own. */
function costumes(period: Period): FigureStyle[] {
  const base = SCENES[period].guide
  const shift = (robe: string, shade: string, head: string, skin: string): FigureStyle => ({
    ...base, robe, shade, head, skin, prop: 'none',
  })
  return [
    shift('#6d6a84', '#45435a', '#cfc6b4', '#d79e72'),
    shift('#8d5f52', '#5d3a32', '#e3d7bd', '#c98d63'),
    shift('#4f6e6a', '#32494a', '#d8cdb3', '#e0ab80'),
    shift('#7b6f95', '#4e4463', '#e6dcc2', '#cf9568'),
    shift('#9a7b4a', '#64502f', '#d2c7ad', '#edb98b'),
  ]
}

function hash(seed: number, n: number) {
  let h = (seed * 2654435761 + n * 40503) >>> 0
  h = (h ^ (h >>> 15)) * 2246822519 >>> 0
  return (h ^ (h >>> 13)) >>> 0
}

/**
 * Two or three walkers per street, each on a real path between two open cells
 * that are far enough apart to be a walk rather than a shuffle, and far enough
 * from the meeting that nobody crowds the person you came to see.
 */
export function makeCrowd(map: StationMap, period: Period, count = 3, seed = 11): Walker[] {
  const open: Point[] = []
  for (let cy = 0; cy < map.rows; cy++) {
    for (let cx = 0; cx < map.cols; cx++) {
      if (map.walk[cy * map.cols + cx] === 1) open.push({ x: cx * CELL + CELL / 2, y: cy * CELL + CELL / 2 })
    }
  }
  if (open.length < 8) return []
  const looks = costumes(period)
  const out: Walker[] = []
  for (let i = 0; out.length < count && i < count * 24; i++) {
    const a = open[hash(seed, i * 2) % open.length]
    const b = open[hash(seed, i * 2 + 1) % open.length]
    if (Math.hypot(a.x - b.x, a.y - b.y) < 70) continue
    if (Math.hypot(a.x - map.poi.guide.x, a.y - map.poi.guide.y) < 40) continue
    const route = smoothPath(map, a, findPath(map, a, b))
    if (route.length < 3) continue
    out.push({
      // He starts ON the route, not at the cell it was computed from. Starting
      // at `a` and aiming at route[1] skipped route[0] and walked a line nobody
      // had checked; in a wide world with a one-cell seam between two streets
      // that line went through a wall, which the crowd test caught.
      pos: { ...route[0] },
      face: 'south',
      style: looks[out.length % looks.length],
      route,
      leg: 1,
      back: false,
      wait: (hash(seed, i + 99) % 300) / 100,
      phase: (hash(seed, i + 7) % 400) / 100,
      speed: 17 + (hash(seed, i + 31) % 9),
      moving: false,
    })
  }
  return out
}

/** One tick of the street: walk the route, pause at the end, turn and go back. */
export function stepCrowd(walkers: Walker[], dt: number) {
  for (const w of walkers) {
    if (w.wait > 0) {
      w.wait = Math.max(0, w.wait - dt)
      w.moving = false
      continue
    }
    const aim = w.route[w.leg]
    if (!aim) { w.moving = false; continue }
    const dx = aim.x - w.pos.x, dy = aim.y - w.pos.y
    const far = Math.hypot(dx, dy)
    const step = w.speed * dt
    if (far <= step) {
      w.pos = { ...aim }
      w.leg += w.back ? -1 : 1
      if (w.leg >= w.route.length || w.leg < 0) {
        w.back = !w.back
        w.leg += w.back ? -2 : 2
        w.wait = 1.2 + (w.phase % 2)
      }
    } else {
      w.pos = { x: w.pos.x + (dx / far) * step, y: w.pos.y + (dy / far) * step }
      w.face = facingOf(dx, dy, w.face)
    }
    w.moving = true
    w.phase += dt * 7
  }
}
