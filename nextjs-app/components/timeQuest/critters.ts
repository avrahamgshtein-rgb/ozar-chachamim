import type { Period } from '@/lib/types'
import { CELL, type Point, type StationMap } from './world'

/**
 * The animals, and the birds over the road.
 *
 * A street with people on it and nothing else alive reads as a stage set. A goat
 * that takes four steps and puts its head down, a cat crossing in front of you,
 * a pair of birds going over — those cost nothing to look at and are the
 * difference between a painting with figures on it and somewhere that is going
 * on whether or not you are watching.
 *
 * Nothing here is a reconstruction, exactly as with the props: a goat beside a
 * road in the time of the Judges is scenery, not a claim about that town. The
 * periods differ only in what is unsurprising to see.
 *
 * They are drawn in the same depth list as the people, so the traveller passes
 * behind one that stands above him and in front of one below. Birds are not in
 * that list: they are over everything, as they are over everything outside.
 */

export const CRITTER_W = 14
export const CRITTER_H = 10

export type CritterKind = 'sheep' | 'goat' | 'donkey' | 'dog' | 'cat' | 'hen' | 'dove'

/**
 * Each animal is a pixel map of its body, head first on the RIGHT, with the
 * legs left out: the legs are drawn in code so they can take a step, and the
 * head box is given so it can be dropped a pixel to graze. A map is read as
 * written, so what is here is what appears on screen.
 *
 * b body, d its shade, h head, e eye, n muzzle/beak, t tail.
 */
export type Art = {
  rows: string[]
  /** x, y, w, h of the head inside the map: the part that dips when grazing. */
  head: [number, number, number, number]
  /** x of each leg, and the row the legs start on. */
  legs: number[]
  legTop: number
  colours: Record<string, string>
}

/** Every animal the world can show; the tests read the art through this list. */
export const CRITTER_KINDS: CritterKind[] = ['sheep', 'goat', 'donkey', 'dog', 'cat', 'hen', 'dove']

const ART: Record<CritterKind, Art> = {
  sheep: {
    rows: [
      '..............',
      '...bbbbbb.....',
      '..bbbbbbbb....',
      '.tbbbbbbbbhh..',
      '..bbbbbbbbhen.',
      '..dddddddd.hh.',
      '..............',
      '..............',
      '..............',
      '..............',
    ],
    head: [10, 3, 4, 3],
    legs: [3, 5, 8, 10],
    legTop: 6,
    colours: { b: '#efe7d6', d: '#c6bca8', h: '#3b3630', e: '#f4f1e8', n: '#5a524a', t: '#d9d0bd' },
  },
  goat: {
    rows: [
      '...........n..',
      '....bbbbb..h..',
      '.tbbbbbbbbhh..',
      '..bbbbbbbbhen.',
      '..dddddddd.h..',
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
    ],
    head: [10, 1, 4, 4],
    legs: [3, 5, 8, 10],
    legTop: 5,
    colours: { b: '#9a7049', d: '#6d4c30', h: '#4a3522', e: '#f0e4cd', n: '#c9b893', t: '#7d5736' },
  },
  donkey: {
    rows: [
      '..........hh..',
      '..........hh..',
      '.tbbbbbbbbhh..',
      '.tbbbbbbbbhen.',
      '..bbbbbbbbhh..',
      '..dddddddd....',
      '..............',
      '..............',
      '..............',
      '..............',
    ],
    head: [10, 0, 4, 5],
    legs: [3, 5, 8, 10],
    legTop: 6,
    colours: { b: '#8d8a84', d: '#5f5c57', h: '#6e6a64', e: '#efeae0', n: '#cfc8ba', t: '#4f4c48' },
  },
  dog: {
    rows: [
      '..............',
      '..........hh..',
      '.tbbbbbbbbhen.',
      '.tbbbbbbbbhh..',
      '..dddddddd....',
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
    ],
    head: [10, 1, 4, 3],
    legs: [3, 5, 8, 10],
    legTop: 5,
    colours: { b: '#b08350', d: '#7c5a34', h: '#8a6440', e: '#f3e9d6', n: '#3a2f24', t: '#946c3f' },
  },
  cat: {
    rows: [
      '..............',
      '.t........hh..',
      '.t.bbbbbbbhen.',
      '..bbbbbbbbhh..',
      '..dddddddd....',
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
    ],
    head: [10, 1, 4, 3],
    legs: [4, 6, 8, 10],
    legTop: 5,
    colours: { b: '#6f6a66', d: '#4a4643', h: '#5c5854', e: '#e8d87a', n: '#2e2b29', t: '#595450' },
  },
  hen: {
    rows: [
      '..........h...',
      '....bbbb..hh..',
      '...bbbbbb.hen.',
      '..tbbbbbb.hh..',
      '...dddddd.....',
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
    ],
    head: [10, 0, 4, 4],
    legs: [5, 8],
    legTop: 5,
    colours: { b: '#e8ddc6', d: '#bca98c', h: '#e0d2b6', e: '#2c2824', n: '#d4a03c', t: '#cbb795' },
  },
  dove: {
    rows: [
      '..............',
      '..........hh..',
      '...bbbbbbbhen.',
      '..tbbbbbbbhh..',
      '...dddddd.....',
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
    ],
    head: [10, 1, 4, 3],
    legs: [5, 8],
    legTop: 5,
    colours: { b: '#dfe3ea', d: '#aeb4bf', h: '#d4d9e2', e: '#2c2824', n: '#c98a4e', t: '#c2c8d2' },
  },
}

/** The pixel map of one animal, so a test can check it is readable as written. */
export const critterArt = (kind: CritterKind): Readonly<Art> => ART[kind]

/** What it is not surprising to meet, century by century. Scenery, not evidence. */
const BY_PERIOD: Record<Period, CritterKind[]> = {
  patriarchs: ['sheep', 'goat', 'donkey'],
  exodus: ['sheep', 'goat'],
  judges: ['goat', 'dog', 'hen'],
  kings: ['donkey', 'dove', 'hen'],
  'second-temple': ['dove', 'cat', 'hen'],
  tannaim: ['goat', 'cat', 'dog'],
  amoraim: ['cat', 'hen', 'donkey'],
  geonim: ['cat', 'dove', 'donkey'],
  rishonim: ['cat', 'dog', 'dove'],
  acharonim: ['cat', 'dog', 'hen'],
  modern: ['cat', 'dog', 'dove'],
}

const CACHE = new Map<string, HTMLCanvasElement>()

/**
 * One animal, as two frames side by side: standing and mid-step. The grazing
 * pose is the standing frame with the head box drawn a pixel lower, which is
 * all a lowered head is at this size.
 */
export function critterSprite(kind: CritterKind, graze: boolean): HTMLCanvasElement {
  const key = `${kind}:${graze ? 'g' : 's'}`
  const had = CACHE.get(key)
  if (had) return had
  const art = ART[kind]
  const canvas = document.createElement('canvas')
  canvas.width = CRITTER_W * 2
  canvas.height = CRITTER_H
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas
  for (let frame = 0; frame < 2; frame++) {
    const ox = frame * CRITTER_W
    art.rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const ch = row[x]
        if (ch === '.') continue
        const inHead = x >= art.head[0] && x < art.head[0] + art.head[2]
          && y >= art.head[1] && y < art.head[1] + art.head[3]
        ctx.fillStyle = art.colours[ch] ?? '#000'
        ctx.fillRect(ox + x, y + (graze && inHead ? 1 : 0), 1, 1)
      }
    })
    // Legs: in the standing frame they hang straight; in the stepping frame the
    // outer pair reaches forward and the inner pair back, which at four pixels
    // is the whole of a walk.
    ctx.fillStyle = art.colours.d ?? '#000'
    art.legs.forEach((lx, i) => {
      const lean = frame === 0 ? 0 : (i % 2 === 0 ? 1 : -1)
      ctx.fillRect(ox + lx + lean, art.legTop, 1, CRITTER_H - art.legTop - 2)
    })
  }
  CACHE.set(key, canvas)
  return canvas
}

export type Critter = {
  pos: Point
  /** Where it will not stray from: an animal has a patch, not a route. */
  home: Point
  kind: CritterKind
  /** true when it faces left, which is the sprite mirrored. */
  left: boolean
  aim: Point | null
  /** Seconds left of standing still; while grazing the head is down. */
  rest: number
  graze: boolean
  phase: number
  speed: number
}

function hash(seed: number, n: number) {
  let h = (seed * 2246822519 + n * 668265263) >>> 0
  h = (h ^ (h >>> 13)) * 374761393 >>> 0
  return (h ^ (h >>> 16)) >>> 0
}

/** How far from its patch an animal will wander, in world pixels. */
export const ROAM = 26

/**
 * A few animals on open ground, each far enough from the meeting and from the
 * markers that it never stands in front of what you came for, and far enough
 * from each other not to read as a herd of one body.
 */
export function placeCritters(
  map: StationMap,
  period: Period,
  count = 3,
  keepClearOf: Point[] = [],
  seed = 41,
): Critter[] {
  const open: Point[] = []
  for (let cy = 1; cy < map.rows - 1; cy++) {
    for (let cx = 1; cx < map.cols - 1; cx++) {
      if (map.walk[cy * map.cols + cx] !== 1) continue
      open.push({ x: cx * CELL + CELL / 2, y: cy * CELL + CELL - 1 })
    }
  }
  if (!open.length) return []
  const kinds = BY_PERIOD[period]
  const out: Critter[] = []
  for (let i = 0; out.length < count && i < count * 60; i++) {
    const p = open[hash(seed, i) % open.length]
    if (keepClearOf.some(q => Math.hypot(q.x - p.x, q.y - p.y) < 40)) continue
    if (out.some(c => Math.hypot(c.home.x - p.x, c.home.y - p.y) < 64)) continue
    out.push({
      pos: { ...p },
      home: { ...p },
      kind: kinds[hash(seed + 5, i) % kinds.length],
      left: ((hash(seed + 9, i) >>> 3) & 1) === 1,
      aim: null,
      rest: (hash(seed + 13, i) % 400) / 100,
      graze: true,
      phase: (hash(seed + 17, i) % 400) / 100,
      speed: 7 + (hash(seed + 21, i) % 5),
    })
  }
  return out
}

const walkable = (map: StationMap, p: Point) => {
  const cx = Math.floor(p.x / CELL), cy = Math.floor(p.y / CELL)
  if (cx < 0 || cy < 0 || cx >= map.cols || cy >= map.rows) return false
  return map.walk[cy * map.cols + cx] === 1
}

/**
 * One tick: stand (head down) a while, then pick somewhere inside the patch and
 * walk there in a straight line. Straight is right here — an animal crossing a
 * yard does not plan a route, and the patch is small enough that nothing to
 * walk around is inside it.
 */
export function stepCritters(critters: Critter[], map: StationMap, dt: number, time: number) {
  critters.forEach((c, i) => {
    if (c.rest > 0) {
      c.rest = Math.max(0, c.rest - dt)
      if (c.rest === 0) {
        const angle = (time * 1.7 + i * 2.39) % (Math.PI * 2)
        const reach = ROAM * (0.4 + ((time * 7 + i * 13) % 10) / 16)
        const aim = { x: c.home.x + Math.cos(angle) * reach, y: c.home.y + Math.sin(angle) * reach * .6 }
        c.aim = walkable(map, aim) ? aim : null
        if (!c.aim) c.rest = 1.5
        c.graze = false
      }
      return
    }
    if (!c.aim) { c.rest = 1.5; c.graze = true; return }
    const dx = c.aim.x - c.pos.x, dy = c.aim.y - c.pos.y
    const far = Math.hypot(dx, dy)
    const step = c.speed * dt
    if (far <= step) {
      c.pos = { ...c.aim }
      c.aim = null
      // Long enough to read as grazing rather than as a pause in a patrol.
      c.rest = 2.5 + (i % 3)
      c.graze = true
      return
    }
    const next = { x: c.pos.x + (dx / far) * step, y: c.pos.y + (dy / far) * step }
    if (!walkable(map, next)) { c.aim = null; c.rest = 1; c.graze = true; return }
    c.pos = next
    if (Math.abs(dx) > 0.6) c.left = dx < 0
    c.phase += dt * 6
  })
}

/* ------------------------------------------------------------------ birds */

export type Bird = { x: number; y: number; vx: number; phase: number; size: number }

/** How far over the ground a bird flies, in world pixels. */
export const BIRD_LIFT = 18

/**
 * Birds cross the top of the view and are gone. They are drawn over everything
 * and belong to the air, not to the ground, so they are deliberately not in the
 * depth list and never interact with anything.
 */
export function makeBirds(count = 4, worldH = 360, seed = 77, worldW = 640): Bird[] {
  const out: Bird[] = []
  for (let i = 0; i < count; i++) {
    const right = ((hash(seed, i) >>> 2) & 1) === 1
    out.push({
      // Spread down the whole world, not across the top of it: the camera is
      // only ever looking at a slice, and birds that all live in the first
      // seventy rows are birds nobody ever sees.
      x: (hash(seed + 3, i) % Math.max(1, worldW)),
      y: 20 + (hash(seed + 7, i) % Math.max(1, worldH - 40)),
      vx: (right ? 1 : -1) * (9 + (hash(seed + 11, i) % 7)),
      phase: (hash(seed + 15, i) % 600) / 100,
      size: 1 + (hash(seed + 19, i) % 2),
    })
  }
  return out
}

/** They drift across the world and come round again at the far edge. */
export function stepBirds(birds: Bird[], dt: number, worldW: number) {
  for (const b of birds) {
    b.x += b.vx * dt
    b.phase += dt * 6
    b.y += Math.sin(b.phase * .4) * dt * 3
    if (b.x < -20) b.x = worldW + 20
    if (b.x > worldW + 20) b.x = -20
  }
}
