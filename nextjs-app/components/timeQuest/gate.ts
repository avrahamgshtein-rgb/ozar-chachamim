import type { Period } from '@/lib/types'
import { SCENES } from './scenes'

/**
 * The passage through the gate of time (round 27).
 *
 * The game is named after this moment and, until now, did not show it: a right
 * answer put the next station on the screen in under a second. This module is
 * the passage, as pure data: which phase a time is in, what is drawn at that
 * time and what text stands over it. It touches no DOM; `GatePassage.tsx`
 * paints the rectangles into a buffer the size of the world's own
 * (`world.ts::viewSize`), so the gate is drawn in the same pixels as the
 * street it opens out of.
 *
 * Three phases:
 * - open (0-0.9 s): the world darkens in steps and a round-headed doorway grows
 *   from the middle of the stage, a gold rim two pixels wide round a paler
 *   inside, a few flecks rising in it;
 * - through (0.9-3.2 s): the door grows past the edges and we are in a corridor
 *   of doorways streaming outward from the centre, the colours stepping from
 *   the century we leave to the one we enter; the station switches under cover
 *   at 3.0 s, so the new street is loaded and painted before it is shown;
 * - arrive (3.2-4.2 s): one pale-gold flash, the corridor closes into one
 *   doorway over the new station and the doorway thins to nothing.
 *
 * Everything is flat colour in integer pixels; colours step in at most six
 * levels; nothing is a cross (a plus-shaped sparkle is one: flecks are single
 * pixels or 2x2 squares), which `tests/timeQuestGate.test.ts` checks on every
 * frame it draws.
 */

export const GATE = {
  open: 900,
  through: 3200,
  total: 4200,
  /** When the station index changes, under cover of the corridor. */
  switchAt: 3000,
  /** A tap before this is the tail of the answer click, not a wish to skip. */
  skipFrom: 600,
  /** When "tap to skip" is shown. */
  hintFrom: 1200,
  flashAt: 3200,
  /** Three frames at 60 Hz. */
  flashMs: 50,
  /** When the origin era gives way to the destination's in the text. */
  eraSwap: 2000,
} as const

/** Calm mode: no motion at all, a still card over a dimmed stage. */
export const CALM_GATE = { total: 900, switchAt: 450, skipFrom: 600 } as const

export type GatePhase = 'open' | 'through' | 'arrive' | 'done'

export const gateLength = (calm: boolean): number => calm ? CALM_GATE.total : GATE.total
export const switchTime = (calm: boolean): number => calm ? CALM_GATE.switchAt : GATE.switchAt

export function gatePhase(t: number, calm: boolean): GatePhase {
  if (t >= gateLength(calm)) return 'done'
  if (calm) return 'open'
  return t < GATE.open ? 'open' : t < GATE.through ? 'through' : 'arrive'
}

/** A tap at time t ends the passage (true) or is ignored (false). */
export const canSkip = (t: number, calm: boolean): boolean =>
  t >= (calm ? CALM_GATE.skipFrom : GATE.skipFrom) && t < gateLength(calm)

// ---------- text ----------

export interface GateEnd { era: string; name: string; years: string }
export interface GateText {
  /** The era name in the middle of the corridor. */
  era: string | null
  /** "שער n מתוך N". */
  count: string | null
  /** The new station's name and the catalogue's own years string, on arrival. */
  arrive: { name: string; years: string } | null
  /** Calm mode's still card. */
  card: { title: string; era: string } | null
  hint: boolean
}

/**
 * What is written over the passage at time t. Every word is the catalogue's
 * (the era names, the station's name, its years as the station shows them) or
 * one of two fixed lines; no number is rolled or made up.
 */
export function gateText(t: number, calm: boolean, from: { era: string }, to: GateEnd, n: number, total: number): GateText {
  const none: GateText = { era: null, count: null, arrive: null, card: null, hint: false }
  if (t < 0 || t >= gateLength(calm)) return none
  if (calm) return { ...none, card: { title: 'השער נפתח', era: to.era } }
  const hint = t >= GATE.hintFrom
  if (t < GATE.open) return { ...none, hint }
  if (t < GATE.through) {
    return { ...none, hint, era: t < GATE.eraSwap ? from.era : to.era, count: `שער ${n} מתוך ${total}` }
  }
  return { ...none, hint, arrive: { name: to.name, years: to.years } }
}

// ---------- colour ----------

export interface GatePalette {
  rim: string
  inner: string
  bg: string
  rings: [string, string, string]
  core: string
  /** Derived, in five steps: the door's light from its inside to its centre. */
  light: [string, string, string, string, string]
  /** Derived: the corridor's depth, from its walls to the light at its end. */
  depth: [string, string, string, string]
  /** Derived: the shadowed inner edge of each ring colour. */
  shade: [string, string, string]
}

/** The door's rim: the game's own gold (`--gold` in TimeQuest.module.css). */
export const GOLD = '#f0c267'
export const FLASH = '#ffe6a0'
const DARK = '#07090d'
const WHITE = '#ffffff'

const hex = (c: string): [number, number, number] => {
  const v = c.replace('#', '')
  return [0, 2, 4].map(i => parseInt(v.slice(i, i + 2), 16)) as [number, number, number]
}
/** a towards b by k (0..1), rounded to a whole colour. */
export function mix(a: string, b: string, k: number): string {
  const x = hex(a), y = hex(b)
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join('')
}

/** A century's own colours for the passage, from its scene (scenes.ts). */
export function paletteOf(period: Period): GatePalette {
  const s = SCENES[period]
  return derive({
    rim: GOLD,
    inner: mix(s.glow, WHITE, .35),
    bg: mix(s.tint, DARK, .8),
    rings: [s.glow, s.tint, mix(s.tint, DARK, .45)],
    core: mix(s.glow, WHITE, .55),
  })
}

type Base = Pick<GatePalette, 'rim' | 'inner' | 'bg' | 'rings' | 'core'>
function derive(b: Base): GatePalette {
  return {
    ...b,
    light: [b.inner, mix(b.inner, b.core, .25), mix(b.inner, b.core, .5), mix(b.inner, b.core, .75), b.core],
    depth: [b.bg, mix(b.bg, b.rings[2], .5), mix(b.bg, b.rings[1], .45), mix(b.bg, b.core, .55)],
    shade: b.rings.map(c => mix(c, b.bg, .5)) as [string, string, string],
  }
}

/** How many levels the colours step through on the way: never a smooth fade. */
export const PALETTE_STEPS = 6

/** How far from the origin's colours to the destination's at time t, in steps. */
export function blendAt(t: number): number {
  const p = Math.min(1, Math.max(0, (t - GATE.open) / (GATE.switchAt - GATE.open)))
  return Math.min(PALETTE_STEPS - 1, Math.floor(p * PALETTE_STEPS)) / (PALETTE_STEPS - 1)
}

export function gatePalette(t: number, from: Period, to: Period): GatePalette {
  const a = paletteOf(from), b = paletteOf(to), k = blendAt(t)
  if (k === 0) return a
  if (k === 1) return b
  return derive({
    rim: GOLD,
    inner: mix(a.inner, b.inner, k),
    bg: mix(a.bg, b.bg, k),
    rings: [0, 1, 2].map(i => mix(a.rings[i], b.rings[i], k)) as [string, string, string],
    core: mix(a.core, b.core, k),
  })
}

// ---------- drawing ----------

export interface GateRect { x: number; y: number; w: number; h: number; color: string }
export interface GateFrame {
  /** Black laid over the world, 0..1, in steps. */
  dim: number
  rects: GateRect[]
  /** The one flash of arrival, or null. */
  flash: { color: string; alpha: number } | null
  /** How many doorways are drawn (0 in calm mode). */
  arches: number
}

/** How dark the street goes behind the gate. */
const DIM = .72
const step = (u: number, n: number) => Math.min(n, Math.max(0, Math.floor(u * n))) / n
const clamp01 = (u: number) => Math.min(1, Math.max(0, u))
const frac = (u: number) => u - Math.floor(u)

/**
 * The unit doorway: half-width 1, straight sides from 1.2 below the centre up
 * to 0.4 above it, then a half-circle of radius 1. Scaled about the vanishing
 * point, every doorway holds every smaller one, so the corridor nests.
 * Returns the half-width in pixels of the doorway at row y, or -1 outside.
 */
function halfWidth(y: number, cy: number, sx: number, sy: number): number {
  if (sx <= 0 || sy <= 0) return -1
  const rel = (y + .5 - cy) / sy
  if (rel > 1.2) return -1
  if (rel >= -.4) return Math.floor(sx)
  const d = -.4 - rel
  if (d > 1) return -1
  return Math.floor(sx * Math.sqrt(1 - d * d))
}

type Span = { x0: number; x1: number }

/** Merge runs of identical spans down the rows into rectangles. */
function emit(out: GateRect[], rows: Span[][], color: string) {
  let open = new Map<string, GateRect>()
  rows.forEach((spans, y) => {
    const next = new Map<string, GateRect>()
    for (const s of spans) {
      if (s.x1 <= s.x0) continue
      const key = `${s.x0},${s.x1}`
      const prev = open.get(key)
      if (prev) { prev.h++; next.set(key, prev) } else {
        const r = { x: s.x0, y, w: s.x1 - s.x0, h: 1, color }
        out.push(r); next.set(key, r)
      }
    }
    open = next
  })
}

const clipSpan = (x0: number, x1: number, w: number): Span => ({ x0: Math.max(0, x0), x1: Math.min(w, x1) })

/** A filled doorway. */
function fillDoor(out: GateRect[], W: number, H: number, cx: number, cy: number, sx: number, sy: number, color: string) {
  const rows: Span[][] = []
  for (let y = 0; y < H; y++) {
    const hw = halfWidth(y, cy, sx, sy)
    rows.push(hw >= 1 ? [clipSpan(cx - hw, cx + hw, W)] : [])
  }
  emit(out, rows, color)
}

/**
 * A doorway's rim, t pixels thick. `open` leaves the threshold out, as the
 * corridor's doorways have none: they stand on the floor.
 */
function ringDoor(out: GateRect[], W: number, H: number, cx: number, cy: number, sx: number, sy: number, t: number, color: string, open = false) {
  const rows: Span[][] = []
  for (let y = 0; y < H; y++) {
    const ho = halfWidth(y, cy, sx, sy)
    if (ho < 1) { rows.push([]); continue }
    let hi = halfWidth(y, cy, sx - t, sy - t)
    if (open && hi < 1 && y > cy && sx - t >= 1) hi = Math.floor(sx - t)
    rows.push(hi >= 1
      ? [clipSpan(cx - ho, cx - hi, W), clipSpan(cx + hi, cx + ho, W)]
      : [clipSpan(cx - ho, cx + ho, W)])
  }
  emit(out, rows, color)
}

/** Scale at which a doorway about the centre covers the whole stage. */
function coverScale(W: number, H: number, cx: number, cy: number): number {
  return Math.ceil(Math.max(W - cx, cx, (cy + 1) / 1.4 + 1, (H - cy) / 1.2) * 1.15) + 2
}

/** A small deterministic hash, so a fleck is where it was last frame. */
const hash = (i: number) => frac(Math.sin(i * 127.1 + 311.7) * 43758.5453)

/** The corridor of doorways streaming outward, smaller than `limit`. */
function corridor(out: GateRect[], W: number, H: number, cx: number, cy: number, t: number, pal: GatePalette, limit: number): number {
  const RINGS = 10, PERIOD = 1000, MIN = 2
  const max = coverScale(W, H, cx, cy) * 1.25
  const flow = (t - GATE.open) / PERIOD
  // The light at the end of the corridor, in four flat steps.
  const deep = Math.min(limit, Math.max(10, Math.round(Math.min(W, H) * .16)))
  ;[1, .72, .48, .28].forEach((k, i) => {
    const s = Math.round(deep * k)
    if (s >= 2) fillDoor(out, W, H, cx, cy, s, s, pal.depth[i])
  })
  fillDoor(out, W, H, cx, cy, Math.min(limit, 4), Math.min(limit, 4), pal.core)
  let drawn = 0
  // Far ones first, so a near doorway lies over a far one.
  const rings: { s: number; id: number }[] = []
  for (let i = 0; i < RINGS; i++) {
    const phase = flow + i / RINGS
    const s = MIN * Math.pow(max / MIN, frac(phase))
    const id = Math.floor(phase) * RINGS + i
    rings.push({ s, id })
  }
  rings.sort((a, b) => a.s - b.s)
  for (const { s, id } of rings) {
    // A doorway a few pixels across is not round but a knot of pixels (one made
    // a plus in the test): the far ones are lost in the light at the end.
    if (s >= limit || s < 8) continue
    const thick = Math.max(1, Math.round(s * .07))
    // A doorway keeps its colour all the way out: nothing flickers. A near one
    // has a shadowed inner edge, the way the street's things have an outline.
    const c = ((id % 3) + 3) % 3
    ringDoor(out, W, H, cx, cy, s, s, thick, pal.rings[c], true)
    if (thick >= 3) ringDoor(out, W, H, cx, cy, s - thick, s - thick, 1, pal.shade[c], true)
    drawn++
  }
  return drawn
}

/** Flecks of the destination's air, streaming out of the corridor. */
function streamFlecks(out: GateRect[], W: number, H: number, cx: number, cy: number, t: number, color: string, limit: number) {
  const N = 34
  const reach = Math.hypot(W, H) / 2 + 4
  for (let j = 0; j < N; j++) {
    const phase = frac((t - GATE.open) / 1100 + j / N)
    const r = 3 * Math.pow(reach / 3, phase)
    if (r > limit * 1.1) continue
    const a = hash(j) * Math.PI * 2
    const x = Math.round(cx + Math.cos(a) * r), y = Math.round(cy + Math.sin(a) * r * .8)
    const size = phase > .62 ? 2 : 1
    if (x < 0 || y < 0 || x + size > W || y + size > H) continue
    out.push({ x, y, w: size, h: size, color })
  }
}

/** The few flecks that rise inside the opening door. */
function risingFlecks(out: GateRect[], W: number, H: number, cx: number, cy: number, s: number, t: number, color: string) {
  if (s < 8) return
  const N = 7
  const bottom = cy + 1.2 * s, top = cy - 1.2 * s
  for (let j = 0; j < N; j++) {
    const u = frac(t / 1300 + hash(j + 40))
    const y = Math.round(bottom - (bottom - top) * u)
    const x = Math.round(cx + (hash(j + 80) * 2 - 1) * (s - 4))
    if (halfWidth(y, cy, s - 3, s - 3) < Math.abs(x - cx) + 1) continue
    if (x < 0 || y < 0 || x >= W || y >= H) continue
    out.push({ x, y, w: 1, h: 1, color })
  }
}

export interface GateEnds { from: Period; to: Period }

/**
 * The destination's air, as the flecks' colour. Where a century's air is the
 * very colour of one of its doorways (modern: rain and light are both
 * #dcefff) the fleck is lifted a step, so a fleck beside a doorway is never
 * one shape with it.
 */
export function fleckColour(to: Period, pal: GatePalette): string {
  const air = SCENES[to].airColour
  const used = [pal.bg, pal.core, pal.inner, pal.rim, ...pal.rings, ...pal.light, ...pal.depth, ...pal.shade].map(c => c.toLowerCase())
  return used.includes(air.toLowerCase()) ? mix(air, WHITE, .5) : air
}

/**
 * Everything drawn at time t into a W x H buffer (the world's own size). The
 * vanishing point is the middle of the stage, a little below centre so the
 * door stands on the ground.
 */
export function gateFrame(t: number, W: number, H: number, ends: GateEnds, calm: boolean): GateFrame {
  const frame = passageFrame(t, W, H, ends, calm)
  // The words stand on a dark band in the upper third from the moment there
  // are words: never on the light at the end of the corridor (round 27's review).
  if (!calm && t >= GATE.open && t < GATE.total) textBand(frame.rects, W, H)
  return frame
}

/** Where the words of the passage stand, as fractions of the stage's height. */
export const TEXT_BAND = { top: .05, bottom: .28 } as const
export const BAND_COLOURS = ['#0b0d13', '#6a5530'] as const
const [BAND, BAND_EDGE] = BAND_COLOURS

/** The band itself: flat dark, one muted-gold line on each edge. */
export function textBand(out: GateRect[], W: number, H: number) {
  const y0 = Math.round(H * TEXT_BAND.top), y1 = Math.round(H * TEXT_BAND.bottom)
  out.push({ x: 0, y: y0, w: W, h: y1 - y0, color: BAND })
  out.push({ x: 0, y: y0, w: W, h: 1, color: BAND_EDGE })
  out.push({ x: 0, y: y1 - 1, w: W, h: 1, color: BAND_EDGE })
}

/** The doorway's size when it stands whole on the street (before and after the corridor). */
export const doorScale = (W: number, H: number): number => Math.max(8, Math.round(Math.min(H * .3, W * .22)))

/**
 * The traveller and his companion crossing (round 27's review: the child must
 * see himself cross). Their own street figures (figures.ts), placed here:
 * - open: they walk up the street into the doorway, seen from behind;
 * - through: they are in the corridor, walking on into the light, smaller in
 *   steps (never under half size: 16 of the sprite's 32 rows);
 * - arrive: they step out of the closing doorway towards us, and stand there
 *   until the passage ends and the street's own traveller is shown again.
 * The street's traveller and companion are not drawn while the passage is up
 * (WorldCanvas `away`): one of him on the screen at every moment.
 * Calm mode: they stand still under the card. `x` is the figure's middle and
 * `y` its feet, in buffer pixels; `scale` multiplies the 22x32 sprite.
 */
export interface GateWalker {
  who: 'hero' | 'mate'
  x: number
  y: number
  scale: number
  facing: 'north' | 'south'
  frame: number
}

/** The smallest the pair is drawn in the corridor. */
export const WALKER_MIN_SCALE = .5

export function gateWalkers(t: number, W: number, H: number, calm: boolean): GateWalker[] {
  if (t < 0 || t >= gateLength(calm)) return []
  const cx = Math.floor(W / 2), cy = Math.floor(H * .52)
  const S1 = doorScale(W, H)
  const sill = Math.round(cy + 1.2 * S1)
  const pair = (x: number, y: number, scale: number, facing: 'north' | 'south', frame: number, behind: number, mateFrame = (frame + 1) % 4): GateWalker[] => [
    { who: 'mate', x: x + Math.round(10 * scale), y: y + behind, scale, facing, frame: mateFrame },
    { who: 'hero', x: x - Math.round(6 * scale), y, scale, facing, frame },
  ]
  if (calm) return pair(cx, Math.min(H - 3, Math.round(H * .9)), 1, 'south', 0, 0, 0)
  const walk = Math.floor(t / 125) % 4
  if (t < GATE.open) {
    const u = t / GATE.open
    const from = Math.min(H - 10, sill + 34)
    const y = Math.round(from + (sill - 1 - from) * u)
    return pair(cx, y, 1, 'north', walk, 8)
  }
  if (t < GATE.through) {
    const p = (t - GATE.open) / (GATE.through - GATE.open)
    const scale = p < .35 ? 1 : p < .7 ? .75 : WALKER_MIN_SCALE
    // On towards the light, along the corridor's floor; a two-frame bob.
    const y = Math.round(sill - 1 - (sill - 1 - (cy + 10)) * p)
    const bob = Math.floor(t / 180) % 2
    return pair(cx, y, scale, 'north', bob, 0, 1 - bob)
  }
  // They stay until the passage ends: the street's own traveller is hidden
  // for the whole passage (WorldCanvas `away`), so there is one of him, always.
  const v = (t - GATE.through) / 700
  const y = Math.round(sill + 16 * Math.min(1, v))
  return pair(cx, y, 1, 'south', v < 1 ? walk : 0, -7)
}

function passageFrame(t: number, W: number, H: number, ends: GateEnds, calm: boolean): GateFrame {
  const rects: GateRect[] = []
  const frame: GateFrame = { dim: 0, rects, flash: null, arches: 0 }
  if (t < 0 || t >= gateLength(calm)) return frame
  if (calm) { frame.dim = DIM; return frame }

  const cx = Math.floor(W / 2), cy = Math.floor(H * .52)
  const pal = gatePalette(t, ends.from, ends.to)
  const S1 = doorScale(W, H)
  const cover = coverScale(W, H, cx, cy)

  if (t < GATE.open) {
    const u = t / GATE.open
    frame.dim = DIM * step(u, 4)
    const s = Math.round(S1 * (1 - (1 - u) * (1 - u)))
    if (s >= 3) {
      // The light inside the door, brighter towards its middle, in five flat
      // steps (three left it a flat cream shape at 300 ms: round 27's review).
      ;[1, .8, .6, .4, .2].forEach((k, i) => {
        const r = Math.round((s - 2) * k)
        if (r >= 2) fillDoor(rects, W, H, cx, cy, r, r, pal.light[i])
      })
      ringDoor(rects, W, H, cx, cy, s, s, 2, pal.rim)
      frame.arches = 1
      risingFlecks(rects, W, H, cx, cy, s, t, pal.rim)
    }
    return frame
  }

  if (t < GATE.through) {
    frame.dim = DIM
    // The door grows past the edges: until it has, the dimmed street is still
    // seen round it.
    const s = Math.round(S1 * Math.pow(4, (t - GATE.open) / 400))
    if (s < cover) {
      fillDoor(rects, W, H, cx, cy, s - 2, s - 2, pal.bg)
      frame.arches = 1 + corridor(rects, W, H, cx, cy, t, pal, s - 2)
      streamFlecks(rects, W, H, cx, cy, t, fleckColour(ends.to, pal), s - 2)
      ringDoor(rects, W, H, cx, cy, s, s, 2, pal.rim)
    } else {
      rects.push({ x: 0, y: 0, w: W, h: H, color: pal.bg })
      frame.arches = corridor(rects, W, H, cx, cy, t, pal, Infinity)
      streamFlecks(rects, W, H, cx, cy, t, fleckColour(ends.to, pal), Infinity)
    }
    return frame
  }

  // Arrive: the corridor closes into one doorway over the new station, which
  // then thins to a slit and is gone; the street comes up from dark in steps.
  if (t < GATE.flashAt + GATE.flashMs) frame.flash = { color: FLASH, alpha: .55 }
  frame.dim = DIM * (1 - step((t - GATE.through) / (GATE.total - GATE.through), 4))
  const CLOSE = 400, THIN = 500
  const u = clamp01((t - GATE.through) / CLOSE)
  const s = Math.round(cover * Math.pow(S1 / cover, u))
  const v = clamp01((t - GATE.through - CLOSE) / THIN)
  const sx = Math.round(s * (1 - v))
  if (sx >= 1) {
    if (sx > 2) {
      fillDoor(rects, W, H, cx, cy, sx - 2, s - 2, pal.bg)
      if (v === 0) frame.arches += corridor(rects, W, H, cx, cy, t, pal, s - 2)
    }
    ringDoor(rects, W, H, cx, cy, sx, s, 2, pal.rim)
    frame.arches += 1
  }
  return frame
}
