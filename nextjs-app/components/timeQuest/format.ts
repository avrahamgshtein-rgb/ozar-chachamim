import type { HeroKey } from './heroes'
import { FIG_H } from './figures'
import { viewSize, type Point } from './world'

/**
 * The children's format (round 28), as pure data.
 *
 * The owner asked to learn from the children's games on Steam. What all eight
 * of the studied games share, and ours lacked, is taken here as principle only
 * (nothing of their art, layout or characters): the world fills the screen and
 * the controls are a band of picture buttons under it; a bouncing marker over
 * the person to walk to instead of a sentence to read; a find is a small event;
 * the game opens as a game. Nothing here touches the DOM, so the test can hold
 * every rule (tests/timeQuestFormat.test.ts).
 */

// ---------- A. the frame: the world above, the dashboard under it ----------

/** The dashboard's measures, in CSS px. The CSS reads them from `frameLayout`. */
export const DASH = {
  /** The smallest round button: a child's fingertip, and then some. */
  button: 56,
  /** The one large action button. */
  action: 68,
  gap: 4,
  pad: 6,
  /** The short word under a picture. */
  word: 14,
  /** How far each arrow of the d-pad stands from its middle (a diamond of round keys). */
  arm: 46,
  /** From this width the dashboard is one slim row. */
  slimFrom: 640,
} as const

export type FrameMode = 'stack' | 'slim'
export interface FrameLayout {
  mode: FrameMode
  /** The dashboard's height, CSS px. */
  dashH: number
  /** The world's box, CSS px: the whole width, everything above the dashboard. */
  worldW: number
  worldH: number
  /** The world's share of the viewport height. */
  share: number
  /** The slice of the street the world shows in that box (world.ts). */
  view: { w: number; h: number }
  /** The traveller's height on screen, CSS px. */
  travellerPx: number
}

/** The d-pad as a diamond: its side, CSS px. */
export const PAD_SIDE = DASH.button + DASH.arm * 2

/**
 * One screen, no scroll: the dashboard takes what its buttons need and the
 * world takes the rest. A phone stacks the dashboard (the d-pad's diamond
 * beside two rows of keys); a wide screen lays it in one slim row.
 */
export function frameLayout(vw: number, vh: number): FrameLayout {
  const mode: FrameMode = vw >= DASH.slimFrom ? 'slim' : 'stack'
  const inner = mode === 'stack'
    ? Math.max(PAD_SIDE, (DASH.button + DASH.word) * 2 + DASH.gap)
    : DASH.button + DASH.word
  const dashH = inner + DASH.pad * 2
  const worldW = vw, worldH = Math.max(0, vh - dashH)
  const view = viewSize(worldW, worldH)
  return {
    mode, dashH, worldW, worldH,
    share: worldH / Math.max(1, vh),
    view,
    travellerPx: FIG_H * worldH / view.h,
  }
}

// ---------- C. where to go: the gold chevron ----------

export type ChevronDir = 'down' | 'up' | 'left' | 'right'
export interface ChevronPlace {
  /** Over the person (on screen) or at the edge of the world pointing the way. */
  kind: 'over' | 'edge'
  dir: ChevronDir
  /** The tip of the chevron, in buffer pixels. */
  x: number
  y: number
}

/** How far over the person's feet the chevron's tip stands: above the head and his sign. */
export const CHEVRON_LIFT = FIG_H + 9
/** How far from the window's edge an edge chevron keeps. */
export const CHEVRON_MARGIN = 6
/** About 1.5 bobs a second, 2 px. */
export const CHEVRON_HZ = 1.5
export const CHEVRON_BOB = 2

/** The bob at time t (seconds): 0..2 px, and 0 always in calm mode. */
export function chevronBob(t: number, calm: boolean): number {
  if (calm) return 0
  return Math.round((1 - Math.cos(2 * Math.PI * CHEVRON_HZ * t)) / 2 * CHEVRON_BOB)
}

/**
 * Where the chevron stands for a target at world point `target`, seen through
 * a window at `cam` of size `view`. On screen it hangs over the head pointing
 * down; off screen it sits at the nearest edge, pointing out towards him.
 */
export function chevronPlace(target: Point, cam: Point, view: { w: number; h: number }): ChevronPlace {
  const x = Math.round(target.x - cam.x)
  const y = Math.round(target.y - cam.y) - CHEVRON_LIFT
  const m = CHEVRON_MARGIN
  // Seen when the upper half of the figure is in the window. In a short
  // window (a phone on its side) the room above his head can be missing: the
  // chevron then sits as high as the window allows, over his head, rather than
  // pointing up at a person who is in plain sight.
  const feet = target.y - cam.y
  const inside = x >= m && x <= view.w - m && feet >= FIG_H / 2 && feet <= view.h
  if (inside) return { kind: 'over', dir: 'down', x, y: Math.max(m + 3, y) }
  // Off screen: the larger edge chevron on its dark plate, set in from the
  // edge so the plate and the 2 px bob towards the edge stay inside.
  const e = EDGE_INSET
  const cx = view.w / 2, cy = view.h / 2
  const dx = x - cx, dy = (target.y - cam.y - FIG_H / 2) - cy
  // The axis the person is further off along decides which edge he is behind.
  const sideways = Math.abs(dx) / view.w >= Math.abs(dy) / view.h
  const half = EDGE_HALF + 2
  const clampX = (v: number) => Math.max(half, Math.min(view.w - 1 - half, Math.round(v)))
  const clampY = (v: number) => Math.max(half, Math.min(view.h - 1 - half, Math.round(v)))
  if (sideways) {
    return dx > 0
      ? { kind: 'edge', dir: 'right', x: view.w - 1 - e, y: clampY(cy + dy) }
      : { kind: 'edge', dir: 'left', x: e, y: clampY(cy + dy) }
  }
  return dy > 0
    ? { kind: 'edge', dir: 'down', x: clampX(cx + dx), y: view.h - 1 - e }
    : { kind: 'edge', dir: 'up', x: clampX(cx + dx), y: e }
}

export interface PixelRect { x: number; y: number; w: number; h: number; color: string }

export const CHEVRON_GOLD = '#ffd36b'
export const CHEVRON_LIGHT = '#fff0b8'
export const CHEVRON_INK = '#241a07'

/**
 * The edge chevron, about 1.5 times the one over a head (16 x 10 against
 * 11 x 6), for a person off screen: it has to be found at the edge of the
 * window, on sand, grass or water alike, so it stands on a dark plate.
 */
const EDGE_ROWS: [number, number][][] = [
  [[-8, -1], [2, 9]],
  [[-8, -1], [2, 9]],
  [[-7, 0], [1, 8]],
  [[-7, 8]],
  [[-6, 7]],
  [[-5, 6]],
  [[-4, 5]],
  [[-3, 4]],
  [[-2, 3]],
  [[-1, 2]],
]
/** Half the edge chevron's width with its outline and plate (8 + 1 + PLATE_PAD). */
const PLATE_PAD = 2
const EDGE_HALF = 8 + 1 + PLATE_PAD
/** The tip's distance from the window's edge: the plate beyond it (1 + PAD), the bob (2), and 3 px of ground. */
const EDGE_INSET = 1 + PLATE_PAD + CHEVRON_BOB + 3
/** The plate behind the edge chevron: dark, so the gold reads on any ground. */
export const CHEVRON_PLATE = '#1c1406'

/**
 * The chevron pointing down, its tip at (0, 0): a broad arrowhead with a
 * notch in its top edge, so it reads as a chevron and not a triangle. Rows of
 * [from, to) columns, centred on 0.
 */
const CHEVRON_ROWS: [number, number][][] = [
  [[-5, -1], [2, 6]],
  [[-5, 0], [1, 6]],
  [[-4, 5]],
  [[-3, 4]],
  [[-2, 3]],
  [[-1, 2]],
]

/** The chevron as flat rectangles at its place, bob applied along where it points. */
export function chevronRects(place: ChevronPlace, bob: number): PixelRect[] {
  // Cells of the down-pointing shape, tip at (0,0): row r is r rows above the tip.
  const edge = place.kind === 'edge'
  const rows = edge ? EDGE_ROWS : CHEVRON_ROWS
  const body = new Set<string>()
  const top = rows.length - 1
  rows.forEach((spans, i) => {
    const dy = i - top
    for (const [a, b] of spans) for (let dx = a; dx < b; dx++) body.add(`${dx},${dy}`)
  })
  const turn = (dx: number, dy: number): [number, number] => {
    switch (place.dir) {
      case 'down': return [dx, dy]
      case 'up': return [dx, -dy]
      case 'right': return [dy, dx]
      case 'left': return [-dy, dx]
    }
  }
  const shift = place.dir === 'down' ? [0, bob] : place.dir === 'up' ? [0, -bob] : place.dir === 'right' ? [bob, 0] : [-bob, 0]
  const cells = [...body].map(k => k.split(',').map(Number) as [number, number])
  const out: PixelRect[] = []
  const at = (dx: number, dy: number, color: string) => {
    const [tx, ty] = turn(dx, dy)
    out.push({ x: place.x + tx + shift[0], y: place.y + ty + shift[1], w: 1, h: 1, color })
  }
  // The dark outline: every empty cell touching the body (by side or corner, so
  // the outline is one closed line and never leaves a lone dark pixel).
  const ring = new Set<string>()
  for (const [dx, dy] of cells) {
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const k = `${dx + ox},${dy + oy}`
      if (!body.has(k)) ring.add(k)
    }
  }
  if (edge) {
    // The plate: a block round the outline with its four corners cut, one
    // colour, drawn first. (A filled block holds no plus: every inner pixel's
    // corners are filled too.)
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
    for (const k of [...ring, ...body]) {
      const [dx, dy] = k.split(',').map(Number)
      x0 = Math.min(x0, dx); x1 = Math.max(x1, dx); y0 = Math.min(y0, dy); y1 = Math.max(y1, dy)
    }
    x0 -= PLATE_PAD; x1 += PLATE_PAD; y0 -= PLATE_PAD; y1 += PLATE_PAD
    for (let dy = y0; dy <= y1; dy++) for (let dx = x0; dx <= x1; dx++) {
      const corner = (dx === x0 || dx === x1) && (dy === y0 || dy === y1)
      if (!corner && !body.has(`${dx},${dy}`) && !ring.has(`${dx},${dy}`)) at(dx, dy, CHEVRON_PLATE)
    }
  }
  for (const k of ring) { const [dx, dy] = k.split(',').map(Number); at(dx, dy, CHEVRON_INK) }
  // Gold, with a lighter top edge over a head (the light falls from above, as
  // on the street); all saturated gold at the edge, like the pill's chevron.
  for (const [dx, dy] of cells) at(dx, dy, !edge && (dy === -top || !body.has(`${dx},${dy - 1}`)) ? CHEVRON_LIGHT : CHEVRON_GOLD)
  return out
}

// ---------- E. a find is a small event: a ring of sparkles ----------

export const SPARKLE_MS = 900
const SPARKLE_N = 10
/** A hollow diamond of radius 2: eight pixels round an empty middle (a filled one holds a plus). */
const DIAMOND: [number, number][] = [[0, -2], [1, -1], [2, 0], [1, 1], [0, 2], [-1, 1], [-2, 0], [-1, -1]]

/**
 * The sparkles of a find picked up, `age` ms after it, round world point
 * (x, y) given in buffer pixels. Hollow diamonds while the ring opens (seen on
 * a bright ground: the first ring of single pixels was measured lost there),
 * small ones and single pixels as it fades, each with a dark pixel below it so
 * it reads on sand. Calm mode: the ring stands still at one radius and then is gone.
 */
export function sparkleRects(age: number, x: number, y: number, colours: [string, string], calm: boolean): PixelRect[] {
  if (age < 0 || age >= SPARKLE_MS) return []
  const u = age / SPARKLE_MS
  const r = calm ? 14 : Math.round(5 + 19 * (1 - (1 - u) * (1 - u)))
  const out: PixelRect[] = []
  for (let i = 0; i < SPARKLE_N; i++) {
    const a = (i / SPARKLE_N) * Math.PI * 2 + (calm ? 0 : u * .6)
    const px = Math.round(x + Math.cos(a) * r), py = Math.round(y + Math.sin(a) * r * .8)
    const color = colours[i % 2]
    const size = calm ? 2 : u < .6 ? 2 : u < .82 ? (i % 2 === 0 ? 2 : 0) : 0
    if (size === 2) {
      for (const [dx, dy] of DIAMOND) out.push({ x: px + dx, y: py + dy, w: 1, h: 1, color })
      out.push({ x: px, y: py + 3, w: 1, h: 1, color: CHEVRON_INK })
    } else {
      out.push({ x: px, y: py, w: 1, h: 1, color }, { x: px, y: py + 1, w: 1, h: 1, color: CHEVRON_INK })
    }
  }
  return out
}

/** How long the find's name stands large on the screen. */
export const FIND_NAME_MS = 1600

// ---------- D. the opening ----------

/** The opening is for a first visit: the saved game has been read and holds no traveller. */
export const openingShown = (ready: boolean, savedHero: HeroKey | null): boolean => ready && savedHero === null

export type SoundChoice = 'sound' | 'quiet'
export interface SoundApi {
  /** The game's read-aloud switch (`ozar-quest-voice`). */
  setVoice: (on: boolean) => void
  /** Whether the site's music plays now. */
  musicPlaying: () => boolean
  /** The soundtrack's own toggle, so the 🎵 everywhere agrees. */
  toggleMusic: () => void
  /** The first words, spoken inside the press (iOS speaks only in a gesture). */
  speak: () => void
}

/**
 * The opening's sound choice. "With sound" turns the read-aloud on, the music
 * on through the soundtrack's own controller, and speaks the first words in
 * the same press; "quietly" does nothing at all: no storage is written, so a
 * visitor who never asked for sound has none.
 */
export function chooseSound(choice: SoundChoice, api: SoundApi): void {
  if (choice === 'quiet') return
  if (!api.musicPlaying()) api.toggleMusic()
  api.setVoice(true)
  api.speak()
}
