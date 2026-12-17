import { HALL_PART_ORDER, type HallPartId } from './hallTypes'

/**
 * The Beit Midrash, drawn as rectangles (round 25).
 *
 * Pure data: a part that is not built is ABSENT from the list, never greyed in,
 * so the picture rises as the player earns it - a stone, then walls, then the
 * shelves, the lamp and the window inside them, then the roof that closes it.
 * Painter's order is the order of `HALL_PART_ORDER`, so the roof lies over the
 * top of the walls. The house is open at the front like a doll's house, so what
 * is inside is seen before the roof is on.
 *
 * Every colour is from `HALL_PALETTE`, in the warm earth tones of the stations'
 * props (props.ts), with a dark outline colour and a lighter top edge on each
 * piece, which is how this game's pixel art separates a thing from its ground.
 */
export const HALL_W = 96
export const HALL_H = 72

export const HALL_PALETTE = {
  outline: '#3a2616',
  stone: '#b7ab93', stoneLight: '#d3c8b0', stoneDark: '#857a65',
  mark: '#5c4027',
  plaster: '#e4cfa4', plasterDark: '#b09b73', brick: '#9c8869',
  inside: '#6a5238', insideDark: '#4f3a26',
  floor: '#8a6136', earth: '#6b5236', earthLight: '#8d7550',
  wood: '#9a6b3c', woodDark: '#6a4526', woodLight: '#c08a52',
  bookRed: '#a8453a', bookBlue: '#44628a', bookGreen: '#5d7f52', bookGold: '#d6a739', bookCream: '#efe0ba',
  chain: '#2c2a28',
  lampBody: '#d6a739', lampLight: '#fff0a8', lampFlame: '#f08a2c',
  glass: '#8fb6d6', glassLight: '#c4def0',
  roof: '#b2724a', roofDark: '#7b4a2c', roofLight: '#d08e60',
} as const
export type HallColor = typeof HALL_PALETTE[keyof typeof HALL_PALETTE]
const P = HALL_PALETTE

export interface HallRect { x: number; y: number; w: number; h: number; color: string; part: HallPartId }

export const HALL_PARTS: HallPartId[] = [...HALL_PART_ORDER]

/** Lamp geometry, shared with the canvas for its glow and flicker. */
export const HALL_LAMP = { x: 46, y: 35, w: 8, h: 8 }

type Draw = (rect: (x: number, y: number, w: number, h: number, color: string) => void) => void

const PARTS: Record<HallPartId, Draw> = {
  // The footing: courses of stone inside the wall line, the walls stand on it.
  cornerstone: r => {
    r(14, 58, 68, 9, P.outline)
    r(15, 59, 66, 7, P.stone)
    r(15, 59, 66, 2, P.stoneLight)
    r(15, 64, 66, 2, P.stoneDark)
    for (const x of [30, 46, 62]) r(x, 61, 1, 3, P.stoneDark)   // joints
    // plain dressed stone, with one small carved diamond in the middle
    r(47, 61, 2, 1, P.mark)
    r(46, 62, 4, 2, P.mark)
    r(47, 64, 2, 1, P.mark)
    r(14, 67, 68, 3, P.earth)                                    // the ground under it
    r(14, 67, 68, 1, P.earthLight)
  },
  walls: r => {
    r(14, 28, 68, 32, P.outline)
    r(20, 30, 56, 28, P.inside)            // the room, dim
    r(20, 30, 56, 3, P.insideDark)
    r(14, 28, 6, 30, P.plaster)            // side walls
    r(76, 28, 6, 30, P.plaster)
    r(14, 28, 2, 30, P.plasterDark)
    r(78, 28, 4, 30, P.plasterDark)
    for (const y of [36, 44, 51]) { r(14, y, 6, 1, P.brick); r(76, y, 6, 1, P.brick) }
    r(14, 57, 68, 3, P.floor)              // threshold, resting on the footing
    r(14, 57, 68, 1, P.woodLight)
  },
  shelves: r => {
    r(23, 34, 22, 23, P.woodDark)          // the case
    for (const y of [41, 48, 55]) { r(23, y, 22, 2, P.woodLight); r(23, y + 2, 22, 1, P.wood) }
    r(23, 34, 22, 1, P.woodLight)
    const books = [P.bookRed, P.bookBlue, P.bookGreen, P.bookGold, P.bookCream]
    for (const [row, y] of [[0, 36], [1, 43], [2, 50]] as const) {
      for (let i = 0; i < 5; i++) {
        const h = 4 + ((i + row) % 2)
        r(25 + i * 4, y + (5 - h), 3, h, books[(i + row * 2) % books.length])
      }
    }
  },
  lamp: r => {
    const { x, y, w, h } = HALL_LAMP
    r(x + 3, 30, 2, y - 30, P.chain)       // the chain from the beam
    r(x - 1, y - 1, w + 2, h + 2, P.outline)
    r(x, y, w, h, P.lampBody)
    r(x + 1, y + 1, w - 2, h - 2, P.lampLight)
    r(x + 2, y + 2, w - 4, h - 3, P.lampFlame)
    r(x + 1, y + h, w - 2, 1, P.woodDark)
  },
  window: r => {
    r(60, 35, 14, 20, P.outline)
    r(61, 36, 12, 18, P.wood)
    r(62, 37, 10, 16, P.glass)
    r(62, 37, 10, 3, P.glassLight)
    r(64, 37, 1, 16, P.wood)               // two bars, three panes: never a cross
    r(69, 37, 1, 16, P.wood)
    r(60, 55, 14, 2, P.woodLight)          // sill
  },
  roof: r => {
    for (let i = 0; i < 10; i++) {
      const half = 14 + 3 * i
      const y = 10 + 2 * i
      r(48 - half - 1, y, 2 * half + 2, 2, P.outline)
      r(48 - half, y, 2 * half, 2, i % 2 ? P.roofDark : P.roof)
    }
    r(40, 8, 16, 2, P.outline)
    r(41, 9, 14, 2, P.roofLight)
    r(6, 30, 84, 2, P.outline)             // the eave
    r(7, 30, 82, 1, P.roofLight)
  },
}

/** What is built, as rectangles in painter's order. An empty world is an empty list. */
export function hallRects(built: Record<HallPartId, boolean>): HallRect[] {
  const out: HallRect[] = []
  for (const part of HALL_PART_ORDER) {
    if (!built[part]) continue
    PARTS[part]((x, y, w, h, color) => { out.push({ x, y, w, h, color, part }) })
  }
  return out
}
