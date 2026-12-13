import type { Period } from '@/lib/types'
import { asWoman, type FigureStyle } from './figures'
import { SCENES } from './scenes'
import { CELL, type Facing, type Point, type StationMap, standable } from './world'

/**
 * The other sages of the century, standing about the station.
 *
 * The passers-by of `crowd.ts` are nobody: they walk, they carry no name and
 * nothing may be asked of them. These are the opposite. Each one is a real
 * entry of the roster, picked for the station by `lib/timeQuest.ts`, and the
 * traveller can walk up and be told the catalogue's own sentence about them
 * and sent to their page. What this file decides is only *where* each stands
 * and what they are wearing — the robe is costume, as the guide's is, and says
 * nothing about the person.
 *
 * They stand still. A sage who wandered would have to be chased to be asked,
 * and the point of them is that a century is populated, not that it is busy.
 */

export type Standing = {
  pos: Point
  face: Facing
  style: FigureStyle
  /** Which entry of the station's `locals` list this is. */
  index: number
}

/** A standing figure is the century's cloth again, and never the guide's own. */
function looks(period: Period): FigureStyle[] {
  const base = SCENES[period].guide
  const of = (robe: string, shade: string, head: string, skin: string, prop: FigureStyle['prop']): FigureStyle =>
    ({ ...base, robe, shade, head, headTrim: shade, skin, prop })
  return [
    of('#7a6aa8', '#4e4274', '#e8dcc4', '#dda176', 'scroll'),
    of('#a3663f', '#6d4226', '#d9cbb0', '#c98d63', 'staff'),
    of('#3f7f6a', '#275249', '#e3d9bd', '#e8b48c', 'quill'),
    of('#8a4a58', '#5d2f39', '#efe3c6', '#d79e72', 'lamp'),
  ]
}

/**
 * What the n-th sage of a station wears, woman or man. The one place this is
 * decided: the street (`placeLocals`) and the dialogue card's picture both call
 * it, so the figure a child walked up to and the face on the card can never be
 * two different drawings.
 */
export function localStyle(period: Period, index: number, feminine = false): FigureStyle {
  const dress = looks(period)
  const base = dress[index % dress.length]
  return feminine ? asWoman(base) : base
}

/** What a station's host wears: the century's guide, a woman when the roster says so. */
export function hostStyle(period: Period, feminine: boolean): FigureStyle {
  const guide = SCENES[period].guide
  return feminine ? asWoman(guide) : guide
}

function hash(seed: number, n: number) {
  let h = (seed * 2246822519 + n * 374761393) >>> 0
  h = (h ^ (h >>> 13)) * 2654435761 >>> 0
  return (h ^ (h >>> 16)) >>> 0
}

/** Standing still, a figure reads best turned towards the viewer or just off it. */
const POSES: Facing[] = ['south', 'southwest', 'southeast', 'south']

/**
 * Where the station's sages stand: on ground the traveller can share with them,
 * well apart from each other and from anything else that matters, and scattered
 * over the whole map rather than gathered by the gate. The order the open cells
 * are considered in is hashed, so the spots are spread but fixed: a station
 * looks the same on every visit, as its props and its passers-by do.
 */
/**
 * How much room a sage leaves around a point of interest. The world asks whoever
 * stands within 17 px of the traveller, and the host is asked first, so anyone
 * closer than this to her is mute. Two and a half times that range leaves the
 * ring clear even when the traveller stands between them.
 */
export const CLEAR_OF_POI = 44

/** The least distance between two standing sages: a figure's width (FIG_W, 18) and four pixels over. */
export const SHOULDER = 22

/**
 * `who[i].feminine` dresses the i-th sage as a woman.
 *
 * The roster says who is a woman (the tag נשים, read in `lib/timeQuest.ts`), and
 * fifteen of the sages standing in the eleven stations are. Before 2026-12-11
 * the costume was picked by century alone, so all fifteen were drawn with a
 * beard. The list is optional and short lists simply run out: a station that
 * says nothing about anyone gets what it got before.
 */
export function placeLocals(
  map: StationMap,
  period: Period,
  count: number,
  keepClearOf: Point[],
  seed = 23,
  apart = 52,
  who: { feminine: boolean }[] = [],
): Standing[] {
  if (count <= 0) return []
  const open: Point[] = []
  for (let cy = 0; cy < map.rows; cy++) {
    for (let cx = 0; cx < map.cols; cx++) {
      if (map.walk[cy * map.cols + cx] !== 1) continue
      const p = { x: cx * CELL + CELL / 2, y: cy * CELL + CELL / 2 }
      // He has to be reachable on foot, so the ground must take a body and not
      // only a point: a sage wedged in a one-cell nook could never be asked.
      if (standable(map, p.x, p.y)) open.push(p)
    }
  }
  if (!open.length) return []
  const order = open.map((p, i) => ({ p, key: hash(seed, i) })).sort((a, b) => a.key - b.key)
  const out: Standing[] = []
  // Two passes: the first keeps them properly apart, and the second, only if a
  // small station could not hold them all, settles for half the distance rather
  // than leaving a century with fewer people in it than the roster offers.
  // The room left around a point of interest does NOT relax with it. It used to,
  // and on the first station that put Leah seventeen pixels from the host: the
  // host wins any prompt inside her own talking range, so Leah could be walked
  // up to and never spoken to. A sage nobody can ask is worse than one fewer.
  for (const gap of [apart, apart / 2]) {
    for (const { p } of order) {
      if (out.length >= count) break
      if (keepClearOf.some(q => Math.hypot(q.x - p.x, q.y - p.y) < CLEAR_OF_POI)) continue
      if (out.some(s => Math.hypot(s.pos.x - p.x, s.pos.y - p.y) < gap)) continue
      const n = out.length
      out.push({
        pos: p,
        face: POSES[hash(seed + 5, n) % POSES.length],
        style: localStyle(period, n, Boolean(who[n]?.feminine)),
        index: n,
      })
    }
    if (out.length >= count) break
  }
  // A cramped station (the Tannaim street keeps only 24 cells clear of its six
  // points of interest) is not full yet, because the hashed order wastes ground.
  // Last, the cells are walked in reading order at the same floor as the second
  // pass: it adds people only where they fit, never closer than `SHOULDER`
  // (a figure's width and a hand's breadth: two never overlap, and the traveller
  // can still stand within `TALK` of one without standing on the other), never
  // nearer a point of interest, and never on a cell that is not `standable`.
  if (out.length < count) {
    for (const p of open) {
      if (out.length >= count) break
      if (keepClearOf.some(q => Math.hypot(q.x - p.x, q.y - p.y) < CLEAR_OF_POI)) continue
      if (out.some(s => Math.hypot(s.pos.x - p.x, s.pos.y - p.y) < Math.min(apart / 2, SHOULDER))) continue
      const n = out.length
      out.push({
        pos: p,
        face: POSES[hash(seed + 5, n) % POSES.length],
        style: localStyle(period, n, Boolean(who[n]?.feminine)),
        index: n,
      })
    }
  }
  return out
}

/** What a station keeps clear of: its points of interest and the spot the traveller starts on. */
export function keepClearOf(map: StationMap): Point[] {
  return [...Object.values(map.poi), map.spawn]
}

/**
 * How many sages the ground of this station honestly holds, by the very call the
 * game makes when it draws the street. The placement is a prefix sequence (asking
 * for fewer returns the first of the same people), so `lib/timeQuest.ts` sends
 * exactly this many and the counter, the station's light and the street agree.
 */
export function capacityOf(map: StationMap, period: Period): number {
  return placeLocals(map, period, Number.MAX_SAFE_INTEGER, keepClearOf(map)).length
}
