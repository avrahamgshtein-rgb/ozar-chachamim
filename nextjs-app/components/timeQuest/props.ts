import type { Period } from '@/lib/types'
import { trace } from './figures'
import { CELL, type Cell, type StationMap } from './world'

/**
 * The things standing along the road.
 *
 * The illustration gives the street; this gives it objects standing *on* it, in
 * the same chunky pixels as the traveller, with a dark outline and a hard
 * contact shadow. That is the difference between a painting a character floats
 * over and a place he is walking through.
 *
 * Nothing here is a reconstruction. A jar beside a road is scenery, not a claim
 * about what stood in that town; the periods differ in what is plausible to see
 * (a palm sapling in the desert, a cypress in the Galilee), not in evidence.
 *
 * Placement is computed from the walk mask, never authored: a prop stands on a
 * cell the player cannot enter, at the near edge of the road, so it decorates
 * the kerb and can never block a path or shift a landmark.
 */

export const PROP_W = 16
export const PROP_H = 22
const BASE = PROP_H - 2

export type PropKind =
  | 'jar' | 'basket' | 'crate' | 'sack' | 'bench' | 'post' | 'bush' | 'rock' | 'pot' | 'palm' | 'cypress'

export type PropPalette = {
  wood: string; woodDark: string
  clay: string; clayDark: string
  cloth: string; clothDark: string
  leaf: string; leafDark: string
  stone: string; stoneDark: string
  light: string
}

type Ctx = CanvasRenderingContext2D
const px = (ctx: Ctx, colour: string, x: number, y: number, w = 1, h = 1) => {
  ctx.fillStyle = colour
  ctx.fillRect(x, y, w, h)
}

/** A rounded mass: rows of a shape given as half-widths from the base upward. */
function mass(ctx: Ctx, colour: string, shade: string, light: string, widths: number[], cx: number, base: number) {
  widths.forEach((half, i) => {
    const y = base - i
    px(ctx, colour, cx - half, y, half * 2, 1)
    px(ctx, shade, cx + half - 1, y, 1, 1)
  })
  const top = base - widths.length + 1
  px(ctx, light, cx - Math.max(1, widths[widths.length - 1] - 1), top, 1, 1)
}

const DRAW: Record<PropKind, (ctx: Ctx, p: PropPalette) => void> = {
  // A storage jar: shoulders wide, neck narrow, two ears.
  jar(ctx, p) {
    mass(ctx, p.clay, p.clayDark, p.light, [3, 4, 4, 4, 3, 3, 2, 2], 8, BASE)
    px(ctx, p.clay, 6, BASE - 9, 4, 1)
    px(ctx, p.clayDark, 4, BASE - 6, 1, 3)
    px(ctx, p.clayDark, 11, BASE - 6, 1, 3)
    px(ctx, p.light, 6, BASE - 5, 1, 3)
  },
  // Woven, so it is drawn as bands rather than a block.
  basket(ctx, p) {
    mass(ctx, p.wood, p.woodDark, p.light, [5, 5, 5, 4, 4], BASE > 0 ? 8 : 8, BASE)
    for (let i = 0; i < 3; i++) px(ctx, p.woodDark, 4, BASE - 1 - i * 2, 9, 1)
    px(ctx, p.cloth, 4, BASE - 5, 9, 1)
  },
  crate(ctx, p) {
    px(ctx, p.wood, 3, BASE - 8, 11, 9)
    px(ctx, p.woodDark, 3, BASE - 8, 11, 1)
    px(ctx, p.woodDark, 12, BASE - 8, 2, 9)
    px(ctx, p.woodDark, 3, BASE - 4, 11, 1)
    px(ctx, p.light, 4, BASE - 7, 1, 7)
  },
  sack(ctx, p) {
    mass(ctx, p.cloth, p.clothDark, p.light, [5, 5, 4, 4, 3, 2, 2], 8, BASE)
    px(ctx, p.clothDark, 6, BASE - 6, 4, 1)
    px(ctx, p.wood, 7, BASE - 7, 2, 1)
  },
  bench(ctx, p) {
    px(ctx, p.wood, 2, BASE - 5, 13, 3)
    px(ctx, p.woodDark, 2, BASE - 3, 13, 1)
    px(ctx, p.woodDark, 3, BASE - 2, 2, 3)
    px(ctx, p.woodDark, 12, BASE - 2, 2, 3)
    px(ctx, p.light, 2, BASE - 5, 13, 1)
  },
  post(ctx, p) {
    px(ctx, p.wood, 7, BASE - 13, 3, 14)
    px(ctx, p.woodDark, 9, BASE - 13, 1, 14)
    px(ctx, p.light, 7, BASE - 12, 1, 10)
    px(ctx, p.stone, 5, BASE - 1, 7, 2)
    px(ctx, p.stoneDark, 5, BASE, 7, 1)
  },
  bush(ctx, p) {
    mass(ctx, p.leaf, p.leafDark, p.light, [5, 6, 6, 5, 4, 2], 8, BASE)
    px(ctx, p.leafDark, 5, BASE - 3, 2, 1)
    px(ctx, p.light, 9, BASE - 4, 2, 1)
  },
  rock(ctx, p) {
    mass(ctx, p.stone, p.stoneDark, p.light, [6, 6, 5, 3], 8, BASE)
    px(ctx, p.stoneDark, 4, BASE - 1, 3, 1)
  },
  pot(ctx, p) {
    px(ctx, p.clay, 5, BASE - 4, 7, 5)
    px(ctx, p.clayDark, 5, BASE - 1, 7, 1)
    px(ctx, p.clay, 4, BASE - 5, 9, 1)
    px(ctx, p.leaf, 6, BASE - 9, 5, 4)
    px(ctx, p.leafDark, 9, BASE - 8, 2, 3)
    px(ctx, p.light, 7, BASE - 8, 1, 2)
  },
  // A young palm: a leaning trunk and fronds that fall away from it.
  palm(ctx, p) {
    for (let i = 0; i < 13; i++) px(ctx, i % 3 === 2 ? p.woodDark : p.wood, 8 - Math.floor(i / 6), BASE - i, 2, 1)
    px(ctx, p.leaf, 2, BASE - 15, 12, 1)
    px(ctx, p.leaf, 3, BASE - 16, 10, 1)
    px(ctx, p.leafDark, 1, BASE - 14, 4, 1)
    px(ctx, p.leafDark, 11, BASE - 14, 4, 1)
    px(ctx, p.leaf, 6, BASE - 18, 4, 2)
    px(ctx, p.light, 7, BASE - 17, 1, 1)
  },
  cypress(ctx, p) {
    mass(ctx, p.leaf, p.leafDark, p.light, [3, 3, 3, 3, 2, 2, 2, 2, 2, 1, 1, 1, 1, 1], 8, BASE)
    px(ctx, p.wood, 7, BASE, 2, 2)
  },
}

export const PROP_KINDS = Object.keys(DRAW) as PropKind[]

const PALETTE = (
  wood: string, woodDark: string, clay: string, clayDark: string,
  cloth: string, clothDark: string, leaf: string, leafDark: string,
  stone: string, stoneDark: string,
): PropPalette => ({
  wood, woodDark, clay, clayDark, cloth, clothDark, leaf, leafDark, stone, stoneDark,
  light: 'rgba(255,244,214,.72)',
})

/** The objects that suit a century's street, and the colours they are made of. */
export const SCENE_PROPS: Record<Period, { kinds: PropKind[]; palette: PropPalette }> = {
  patriarchs: {
    kinds: ['bush', 'rock', 'jar', 'basket', 'sack', 'post'],
    palette: PALETTE('#9a6b3c', '#6a4526', '#c07a4c', '#8a5130', '#e4cfa4', '#b09b73', '#7c9a52', '#4d6733', '#b7ab93', '#857a65'),
  },
  exodus: {
    kinds: ['palm', 'rock', 'jar', 'basket', 'post', 'sack'],
    palette: PALETTE('#a87c46', '#70502a', '#c98a58', '#8d5a33', '#efe0ba', '#b9a881', '#6fa36a', '#3f6b44', '#cbbfa4', '#948972'),
  },
  judges: {
    kinds: ['bush', 'rock', 'basket', 'jar', 'post', 'cypress'],
    palette: PALETTE('#8f6336', '#613f20', '#bb7347', '#85492a', '#e0caa0', '#ab956e', '#6e9448', '#43602c', '#b2a68e', '#807561'),
  },
  kings: {
    kinds: ['cypress', 'jar', 'bench', 'pot', 'post', 'rock'],
    palette: PALETTE('#8a6239', '#5d3f22', '#bb7a50', '#834f30', '#e7d3ac', '#b19c77', '#6b9350', '#3f5f32', '#c2b79f', '#8d836d'),
  },
  'second-temple': {
    kinds: ['jar', 'bench', 'pot', 'cypress', 'crate', 'post'],
    palette: PALETTE('#8d6539', '#5f4122', '#b87a52', '#7f4f32', '#eadcb8', '#b4a37e', '#64884b', '#3b572e', '#cdc3ab', '#968c75'),
  },
  tannaim: {
    kinds: ['jar', 'bench', 'pot', 'bush', 'crate', 'post'],
    palette: PALETTE('#8a6136', '#5c3e20', '#b2724a', '#7b4a2c', '#e5d5b0', '#af9e79', '#6c9050', '#405c31', '#c6bba3', '#908670'),
  },
  amoraim: {
    kinds: ['jar', 'crate', 'sack', 'bench', 'post', 'pot'],
    palette: PALETTE('#8a6540', '#5c4027', '#b67b57', '#7e4f34', '#e3d2ae', '#ab9a77', '#6d8c55', '#425a37', '#bfb49c', '#8a8069'),
  },
  geonim: {
    kinds: ['jar', 'crate', 'sack', 'bench', 'pot', 'post'],
    palette: PALETTE('#87613c', '#593d23', '#b07552', '#794a30', '#e1d0ad', '#a99874', '#6a8a53', '#405736', '#bcb199', '#878066'),
  },
  rishonim: {
    kinds: ['crate', 'bench', 'pot', 'post', 'jar', 'bush'],
    palette: PALETTE('#7f5a38', '#53371f', '#a96f4d', '#74462c', '#dbcaa8', '#a39270', '#64854f', '#3c5333', '#b8ad96', '#837b63'),
  },
  acharonim: {
    kinds: ['pot', 'bench', 'cypress', 'jar', 'crate', 'post'],
    palette: PALETTE('#7d5a3b', '#523921', '#a87150', '#73482e', '#d9c8a7', '#a1906f', '#5f8050', '#3a4f32', '#c0b59d', '#8b8369'),
  },
  modern: {
    kinds: ['bench', 'pot', 'crate', 'cypress', 'post', 'rock'],
    palette: PALETTE('#7a5a3d', '#4f3822', '#a37153', '#6e4730', '#d4c4a6', '#9c8c6d', '#5d7f52', '#374d31', '#bdb29b', '#877f67'),
  },
}

const CACHE = new Map<string, HTMLCanvasElement>()

/** One prop, drawn once per period and kept: a street of forty costs eleven draws. */
export function propSprite(period: Period, kind: PropKind): HTMLCanvasElement {
  const key = `${period}:${kind}`
  const held = CACHE.get(key)
  if (held) return held
  const canvas = document.createElement('canvas')
  canvas.width = PROP_W
  canvas.height = PROP_H
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingEnabled = false
  DRAW[kind](ctx, SCENE_PROPS[period].palette)
  trace(ctx)
  CACHE.set(key, canvas)
  return canvas
}

export type PlacedProp = { x: number; y: number; kind: PropKind; flip: boolean }

/** A stable number for a cell, so a street looks the same on every visit. */
function hash(seed: number, x: number, y: number) {
  let h = (seed * 374761393 + x * 668265263 + y * 2246822519) >>> 0
  h = (h ^ (h >>> 13)) * 1274126177 >>> 0
  return (h ^ (h >>> 16)) >>> 0
}

const blocked = (map: StationMap, cx: number, cy: number) =>
  cx < 0 || cy < 0 || cx >= map.cols || cy >= map.rows ? true : map.walk[cy * map.cols + cx] === 0

/**
 * Where the props stand.
 *
 * A slot is a cell the player cannot enter whose cell *below* he can: the near
 * kerb of the road, where an object sits in front of whatever is painted behind
 * it instead of on top of it. Slots are thinned so two props never crowd, and
 * none is placed within `clear` world pixels of a landmark, so the glowing gem
 * and the person you came to meet are never hidden behind a jar.
 */
export function placeProps(
  map: StationMap,
  period: Period,
  keepClearOf: { x: number; y: number }[],
  seed = 7,
  clear = 26,
): PlacedProp[] {
  const kinds = SCENE_PROPS[period].kinds
  const slot = (cx: number, cy: number) => {
    if (!blocked(map, cx, cy)) return false
    // The road must run past this cell on some side, and the cell must not be a
    // lone stone inside the road itself.
    const beside = !blocked(map, cx, cy + 1) || !blocked(map, cx - 1, cy) || !blocked(map, cx + 1, cy)
    if (!beside) return false
    if (!blocked(map, cx, cy - 1) && !blocked(map, cx, cy + 1)) return false
    const x = cx * CELL + CELL / 2, y = cy * CELL + CELL - 1
    return !keepClearOf.some(p => Math.hypot(p.x - x, p.y - y) < clear)
  }
  const add = (out: PlacedProp[], cx: number, cy: number) => {
    const pick = hash(seed + 977, cx, cy)
    out.push({
      x: cx * CELL + CELL / 2,
      y: cy * CELL + CELL - 1,
      kind: kinds[pick % kinds.length],
      flip: ((pick >>> 9) & 1) === 1,
    })
  }
  // Objects come in clusters, the way a yard has a jar beside a sack beside a
  // bush and then twenty paces of nothing. Spacing them evenly made a dotted
  // line of beads along the kerb, which reads as clutter rather than as a place.
  const out: PlacedProp[] = []
  const anchors: Cell[] = []
  for (let cy = 1; cy < map.rows - 1; cy++) {
    for (let cx = 1; cx < map.cols - 1; cx++) {
      if (!slot(cx, cy)) continue
      // Raised from 17 in 100 on 2026-12-11, at the owner's ask for a fuller
      // world, and the clusters allowed closer together with it. A prop still
      // only ever stands on a cell the player cannot enter, so a busier kerb
      // cannot narrow a road or hide a landmark.
      if (hash(seed, cx, cy) % 100 >= 27) continue
      if (anchors.some(([ax, ay]) => Math.abs(ax - cx) < 5 && Math.abs(ay - cy) < 4)) continue
      anchors.push([cx, cy])
      add(out, cx, cy)
      const extra = hash(seed + 31, cx, cy) % 4
      let put = 0
      for (const [dx, dy] of [[2, 0], [-2, 0], [3, 1], [-3, -1], [1, -1]] as const) {
        if (put >= extra) break
        if (!slot(cx + dx, cy + dy)) continue
        add(out, cx + dx, cy + dy)
        put++
      }
    }
  }
  return out
}
