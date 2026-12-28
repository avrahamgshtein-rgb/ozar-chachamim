/**
 * What the figures hold. Each thing is built around the point where the hand takes it, or, for a thing carried on
 * both arms, around the middle between the two hands.
 */
import type * as T from 'three'
import { smooth, type Geom } from './figureGeom'
import type { Carry } from './types'

const GOLD = 0xe8b23c, SILVER = 0xd3d9e2, WOODEN = 0x7a5434, COAL = 0xff6a14, BREAD = 0xc98f45, CRUST = 0xa96d2e, CLOTH = 0xe7ddc4, IRON = 0x5a5048, INCENSE = 0x9b7340, FRANKINCENSE = 0xf1e7c4

export type Hand = 'right' | 'left' | 'both'
export interface Held { hand: Hand; cloth: T.BufferGeometry[]; shine: T.BufferGeometry[]; fire?: [number, number, number] }

/** A bowl or cup: its profile turned round, with a rim. */
function bowl(g: Geom, r: number, h: number, hex: number, cx = 0, cy = 0, cz = 0) {
  return [
    g.lathe(smooth([
      { y: cy, rx: r * 0.5, rz: r * 0.5 }, { y: cy + h * 0.3, rx: r * 0.86, rz: r * 0.86 }, { y: cy + h, rx: r, rz: r },
    ], 3).map(a => ({ ...a, cx, cz })), { seg: 24, colour: hex, capBottom: true }),
    g.lathe([{ y: cy + h, rx: r * 1.05, rz: r * 1.05 }, { y: cy + h * 1.08, rx: r * 0.97, rz: r * 0.97 }, { y: cy + h * 0.55, rx: r * 0.7, rz: r * 0.7 }].map(a => ({ ...a, cx, cz })), { seg: 24, colour: hex }),
  ]
}

/** A heap of small grains or embers. */
function heap(g: Geom, r: number, y: number, z: number, colours: number[]) {
  const out: T.BufferGeometry[] = [g.ball(r * 0.85, r * 0.45, r * 0.85, 0, y, z, colours[0], 12, 8)]
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4, d = r * 0.8 * Math.sqrt((i + 0.5) / 16)
    out.push(g.ball(r * 0.16, r * 0.13, r * 0.16, Math.cos(a) * d, y + r * 0.4 * (1 - d / r) + 0.01, z + Math.sin(a) * d, colours[i % colours.length], 5, 4))
  }
  return out
}

/** The long-handled pan of gold, the handle back towards the hand. */
function firePan(g: Geom, metal: number) {
  const z = 0.5
  return {
    shine: [...bowl(g, 0.24, 0.11, metal, 0, -0.06, z), g.rod([0, 0, z - 0.22], [0, 0, -0.14], 0.03, metal, 8), g.ball(0.045, 0.045, 0.045, 0, 0, -0.16, metal)],
    cloth: heap(g, 0.2, 0.02, z, [COAL, 0xff9a2a, 0x8a2a10]),
  }
}

/** The incense spoon: a deep oval bowl with a heap in it. */
function incenseSpoon(g: Geom) {
  return {
    shine: [...bowl(g, 0.17, 0.11, GOLD, 0, -0.05, 0.14), g.rod([0, 0.02, -0.02], [0, 0.02, -0.18], 0.026, GOLD, 8)],
    cloth: heap(g, 0.14, 0.05, 0.14, [INCENSE, 0xb08a50, 0x6e4f2c]),
  }
}

function loaf(g: Geom, y: number) {
  const body = g.lathe(smooth([
    { y: y - 0.03, rx: 0.4, rz: 0.19 }, { y, rx: 0.45, rz: 0.23 }, { y: y + 0.028, rx: 0.4, rz: 0.19 }, { y: y + 0.038, rx: 0.16, rz: 0.08 },
  ], 2), { seg: 20, colour: (t, h) => Math.sin(t * 7 + h * 90) > 0.6 ? CRUST : BREAD, capTop: true, capBottom: true })
  // the ends turned up (the shape the loaves are described with)
  return [body, g.ball(0.035, 0.048, 0.17, -0.43, y + 0.028, 0, CRUST, 8, 6), g.ball(0.035, 0.048, 0.17, 0.43, y + 0.028, 0, CRUST, 8, 6)]
}

export function carried(g: Geom, carry: Carry): Held[] {
  const one = (hand: Hand, shine: T.BufferGeometry[], cloth: T.BufferGeometry[] = [], fire?: [number, number, number]): Held => ({ hand, shine, cloth, fire })
  switch (carry) {
    case 'none': return []
    case 'kuz': return [one('both', [
      g.lathe(smooth([{ y: -0.16, rx: 0.09, rz: 0.09 }, { y: -0.04, rx: 0.17, rz: 0.17 }, { y: 0.1, rx: 0.13, rz: 0.13 }, { y: 0.2, rx: 0.06, rz: 0.06 }, { y: 0.3, rx: 0.09, rz: 0.09 }], 4), { seg: 24, colour: GOLD, capBottom: true }),
      g.rod([0.12, 0.02, 0], [0.26, 0.22, 0], 0.028, GOLD),
      g.rod([-0.12, 0.08, 0], [-0.2, 0.2, 0], 0.02, GOLD), g.rod([-0.2, 0.2, 0], [-0.08, 0.24, 0], 0.02, GOLD),
    ])]
    case 'teni': return [one('both', [
      ...bowl(g, 0.34, 0.24, GOLD, 0, -0.12, 0),
      g.rod([-0.34, 0.12, 0], [-0.2, 0.34, 0], 0.022, GOLD), g.rod([-0.2, 0.34, 0], [0.2, 0.34, 0], 0.022, GOLD), g.rod([0.2, 0.34, 0], [0.34, 0.12, 0], 0.022, GOLD),
    ])]
    case 'pan': { const p = firePan(g, SILVER); return [one('right', p.shine, p.cloth)] }
    case 'gold-pan': { const p = firePan(g, GOLD); return [one('right', p.shine, p.cloth)] }
    case 'spoon': { const s = incenseSpoon(g); return [one('right', s.shine, s.cloth)] }
    case 'pan-spoon': {
      const p = firePan(g, GOLD), s = incenseSpoon(g)
      return [one('right', p.shine, p.cloth), one('left', s.shine, s.cloth)]
    }
    case 'left-spoon': { const s = incenseSpoon(g); return [one('left', s.shine, s.cloth)] }
    case 'tray': return [one('both',
      [g.box(1, 0.05, 0.56, 0, 0, 0, GOLD), g.box(1.04, 0.07, 0.035, 0, 0.05, -0.28, GOLD), g.box(1.04, 0.07, 0.035, 0, 0.05, 0.28, GOLD), g.box(0.035, 0.07, 0.56, -0.5, 0.05, 0, GOLD), g.box(0.035, 0.07, 0.56, 0.5, 0.05, 0, GOLD)],
      [g.ball(0.4, 0.09, 0.2, 0, 0.05, 0, CLOTH, 16, 8)])]
    case 'log': return [one('right', [], [
      g.rod([0, 0, -0.85], [0, 0, 0.85], 0.17, WOODEN, 12),
      g.rod([0, 0, -0.862], [0, 0, -0.851], 0.155, 0xc39a68, 12), g.rod([0, 0, 0.851], [0, 0, 0.862], 0.155, 0xc39a68, 12),
    ])]
    case 'cup': return [one('both', [...bowl(g, 0.18, 0.16, GOLD, 0, 0.02, 0), g.tube(0.035, 0.035, 0.14, 0, -0.04, 0, GOLD, 10), g.ball(0.055, 0.04, 0.055, 0, -0.04, 0, GOLD), g.tube(0.07, 0.13, 0.05, 0, -0.12, 0, GOLD, 24)])]
    case 'torch': return [one('right', [], [
      g.tube(0.06, 0.045, 1.3, 0, 0.3, 0, WOODEN, 8), g.tube(0.14, 0.08, 0.2, 0, 1.02, 0, IRON, 12), ...heap(g, 0.12, 1.13, 0, [COAL, 0xff9a2a]),
    ], [0, 1.36, 0])]
    case 'trumpet': return [one('both', [
      g.rod([0, 0, -0.12], [0, 0, 0.8], 0.032, SILVER, 10),
      g.lathe(smooth([{ y: 0, rx: 0.035, rz: 0.035 }, { y: 0.16, rx: 0.07, rz: 0.07 }, { y: 0.26, rx: 0.19, rz: 0.19 }], 4), { seg: 20, colour: SILVER }).rotateX(Math.PI / 2).translate(0, 0, 0.78),
    ])]
    case 'cymbal': return (['right', 'left'] as const).map((hand, i) => {
      const s = i ? -1 : 1
      return one(hand, [
        g.rod([s * 0.02, 0, 0], [s * 0.06, 0, 0], 0.24, GOLD, 28),
        g.ball(0.07, 0.09, 0.09, s * 0.05, 0, 0, GOLD),
      ])
    })
    case 'harp': return [one('both', [...[-0.2, -0.12, -0.04, 0.04, 0.12, 0.2].map(x => g.rod([x, -0.18, 0], [x, 0.6, 0], 0.006, GOLD, 4))], [
      g.rod([-0.3, -0.18, 0], [-0.36, 0.5, 0], 0.045, WOODEN, 8), g.rod([0.3, -0.18, 0], [0.36, 0.5, 0], 0.045, WOODEN, 8),
      g.rod([-0.36, 0.5, 0], [-0.26, 0.68, 0], 0.035, WOODEN, 8), g.rod([0.36, 0.5, 0], [0.26, 0.68, 0], 0.035, WOODEN, 8),
      g.rod([-0.33, 0.6, 0], [0.33, 0.6, 0], 0.028, WOODEN, 8),
      g.ball(0.34, 0.17, 0.09, 0, -0.24, 0, WOODEN, 20, 10),
    ])]
    case 'keys': return [one('right', [], [
      // the ring, as a run of short bars
      ...Array.from({ length: 12 }, (_, i) => {
        const a = i / 12 * Math.PI * 2, b = (i + 1) / 12 * Math.PI * 2
        return g.rod([Math.cos(a) * 0.13, Math.sin(a) * 0.13, 0], [Math.cos(b) * 0.13, Math.sin(b) * 0.13, 0], 0.022, GOLD)
      }),
      g.rod([-0.06, -0.12, 0], [-0.08, -0.46, 0], 0.022, IRON), g.rod([0.06, -0.12, 0], [0.09, -0.52, 0], 0.022, IRON),
      g.box(0.1, 0.05, 0.03, 0.14, -0.49, 0, IRON), g.box(0.09, 0.05, 0.03, -0.12, -0.42, 0, IRON),
    ])]
    case 'bread': return [one('both', [], loaf(g, 0.05))]
    case 'loaves': return [one('both', [], [0, 1, 2, 3, 4, 5].flatMap(i => loaf(g, i * 0.09)))]
    case 'bazach': return [one('both', bowl(g, 0.19, 0.13, GOLD, 0, -0.05, 0), heap(g, 0.16, 0.06, 0, [FRANKINCENSE, 0xe2d3a2]))]
    case 'flags': return [one('right', [], [
      g.tube(0.028, 0.028, 1.2, 0, 0.4, 0, WOODEN, 8), g.box(0.03, 0.46, 0.7, 0, 0.7, 0.37, 0xf4f1e8), g.box(0.034, 0.06, 0.7, 0, 0.86, 0.37, 0x2b3f8c), g.box(0.034, 0.06, 0.7, 0, 0.54, 0.37, 0x2b3f8c),
    ])]
  }
}
