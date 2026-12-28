/**
 * What the figures wear and what they look like: bodies, robes, heads and head coverings, as lists of geometries.
 * A drawing for children and not a reconstruction: no face has eyes or a mouth.
 *
 * The High Priest's eight garments follow Exodus 28 and Rambam, Klei HaMikdash 8-9. Choices of ours, where the
 * texts give no picture: the colours of the twelve stones, the number of pomegranates and bells drawn (the hem is
 * drawn with fewer than the seventy-two the Rambam counts, so that they read), and the folds. Nothing is written
 * on the tzitz or the stones (too small to read; the Name is never drawn).
 *
 * The frame: the feet at y = 0, the hips at HIP. `lower` is in that frame; `upper` is measured from the hips;
 * `head` from the neck.
 */
import type * as T from 'three'
import { smooth, type Geom, type Ring, type LatheOpts } from './figureGeom'
import type { ActorKind } from './types'

export const HIP = 1.9, NECK = 1.12, SHOULDER = 0.87, SHOULDER_X = 0.4, UPPER_ARM = 0.62, FOREARM = 0.52

export type Human = Exclude<ActorKind, 'lamb'>

export const GOLD = 0xe8b23c, WHITE = 0xf3efe4, BLUE = 0x2a3f96, PURPLE = 0x662a78, SCARLET = 0xa3243a, LINEN = 0xebe6d6
const GOLD_THREAD = 0xd9a93a

export interface Look { skin: number; hair: number }
export const SKINS = [0xdcb08a, 0xcfa17a, 0xe6bf9b]
export const HAIR = [0x2e2119, 0x4a3324, 0x6d665e]
export const OLD_HAIR = [0xc4bfb4, 0x9a948b, 0xdedad0]

/** Which geometries are matte cloth and which catch the light. */
export interface Parts { cloth: T.BufferGeometry[]; shine: T.BufferGeometry[] }
export interface Dress { lower: Parts; upper: Parts; head: Parts; sleeve: { upper: T.BufferGeometry[]; fore: T.BufferGeometry[] } }

const TAU = Math.PI * 2
/** Marks a piece as of the checked weave. */
function woven(geo: T.BufferGeometry, check: boolean): T.BufferGeometry {
  geo.userData.weave = check
  return geo
}
const none = (): Parts => ({ cloth: [], shine: [] })

/** Folds: soft ridges that deepen from `top` down to `bottom`. */
function folds(top: number, bottom: number, depth: number, phase = 0) {
  return (theta: number, y: number) => {
    const t = Math.max(0, Math.min(1, (top - y) / (top - bottom)))
    return 1 + depth * t * (0.6 * Math.sin(theta * 8 + phase) + 0.4 * Math.sin(theta * 13 + 2 * phase + 1.7))
  }
}
/** The dark inside the folds, and a little towards the floor. */
function inFold(fold: (t: number, y: number) => number, floor = 0.9) {
  return (theta: number, y: number) => {
    const f = fold(theta, y) - 1
    return Math.min(1.04, 1 + Math.min(0, f) * 2.6) * (y < 0.6 ? floor + (1 - floor) * Math.max(0, y / 0.6) : 1)
  }
}

/** The long tunic, from the hem to a little above the hips. */
function skirt(g: Geom, colour: LatheOpts['colour'], opts: { check?: boolean; covered?: boolean } = {}): T.BufferGeometry {
  let rings = smooth([
    { y: 0.2, rx: 0.5, rz: 0.43 }, { y: 0.45, rx: 0.47, rz: 0.4 }, { y: 0.9, rx: 0.42, rz: 0.34 },
    { y: 1.4, rx: 0.38, rz: 0.3 }, { y: 1.9, rx: 0.37, rz: 0.28 }, { y: 2.0, rx: 0.34, rz: 0.25 },
  ], 2)
  // under the robe of blue only the foot of the tunic is seen
  if (opts.covered) rings = rings.filter(r => r.y < 1.2)
  const fold = folds(2.0, 0.2, 0.11)
  return woven(g.lathe([{ y: 0.3, rx: 0.4, rz: 0.34 }, ...rings], { seg: 44, fold, colour, shade: inFold(fold, 0.82) }), !!opts.check)
}

/** Chest, shoulders sloping to the neck. Measured from the hips. */
function torso(g: Geom, colour: LatheOpts['colour'], grow = 0, check = false): T.BufferGeometry {
  const rings = smooth([
    { y: -0.12, rx: 0.37, rz: 0.285 }, { y: 0.22, rx: 0.33, rz: 0.245 }, { y: 0.56, rx: 0.39, rz: 0.285, cz: 0.01 },
    { y: 0.82, rx: 0.47, rz: 0.27 }, { y: 0.94, rx: 0.5, rz: 0.2 }, { y: 1.03, rx: 0.31, rz: 0.18 }, { y: 1.1, rx: 0.15, rz: 0.15 }, { y: 1.16, rx: 0.11, rz: 0.12 },
  ], 2).map(r => ({ ...r, rx: r.rx + grow, rz: r.rz + grow }))
  const fold = (t: number, y: number) => 1 + 0.035 * Math.max(0, 1 - Math.abs(y - 0.3) * 2) * Math.sin(t * 9 + y * 6)
  // the sides under the arms stay a little darker, and so does what the beard covers
  const shade = (t: number, y: number) => (1 - 0.22 * Math.pow(Math.abs(Math.sin(t)), 6) * (y < 0.85 ? 1 : 0))
    * (1 + Math.min(0, fold(t, y) - 1) * 3) * (y > 0.86 && Math.cos(t) > 0.3 ? 0.86 : 1)
  return woven(g.lathe(rings, { seg: 30, fold, colour, shade, capTop: true }), check)
}

/** Arm pieces hang down from their joint: the shoulder, and the elbow. */
function sleeves(g: Geom, colour: number, skin: number, check = false) {
  const fold = (t: number, y: number) => 1 + 0.07 * Math.sin(t * 5 + y * 9)
  const shade = (t: number, y: number) => 1 + Math.min(0, fold(t, y) - 1) * 2
  const up = g.lathe(smooth([
    { y: -UPPER_ARM - 0.04, rx: 0.11, rz: 0.11 }, { y: -0.36, rx: 0.115, rz: 0.12 }, { y: -0.12, rx: 0.135, rz: 0.14 },
    { y: 0.02, rx: 0.13, rz: 0.14 }, { y: 0.1, rx: 0.06, rz: 0.07 },
  ], 2), { seg: 14, fold, colour, shade, capTop: true })
  const fore = g.lathe(smooth([
    { y: -FOREARM + 0.04, rx: 0.135, rz: 0.165, cz: -0.035 }, { y: -0.32, rx: 0.125, rz: 0.14, cz: -0.015 },
    { y: -0.12, rx: 0.115, rz: 0.12 }, { y: 0.04, rx: 0.105, rz: 0.11 },
  ], 2), { seg: 14, fold, colour, shade })
  // the inside of the cuff, so that the sleeve is not a hollow pipe
  const cuff = g.lathe([{ y: -FOREARM + 0.04, rx: 0.135, rz: 0.165, cz: -0.035 }, { y: -FOREARM + 0.1, rx: 0.052, rz: 0.052 }].reverse(), { seg: 16, colour, shade: () => 0.55 })
  // the round of the shoulder, filling the armhole
  const joint = g.ball(0.135, 0.11, 0.14, 0, -0.02, 0, colour, 8, 5)
  for (const piece of [up, joint, fore]) woven(piece, check)
  return { upper: [up, joint], fore: [fore, cuff, ...hand(g, skin)] }
}

/** A hand with the fingers together and a thumb, hanging from the wrist. */
function hand(g: Geom, skin: number): T.BufferGeometry[] {
  const y = -FOREARM
  return [
    g.tube(0.055, 0.048, 0.16, 0, y + 0.03, 0, skin, 10),
    g.ball(0.042, 0.095, 0.068, 0, y - 0.1, 0.004, skin, 10, 8),
    ...[-0.042, -0.014, 0.014, 0.042].map((dz, i) => g.ball(0.024, 0.066 - (i === 0 || i === 3 ? 0.01 : 0), 0.0165, 0.004, y - 0.19, dz, skin, 6, 6)),
    g.ball(0.022, 0.06, 0.022, 0.006, y - 0.11, 0.072, skin, 6, 6),
  ]
}

/** A bare foot and the covered leg above it, hanging from the hip. */
export function leg(g: Geom, skin: number, trousers: number): T.BufferGeometry[] {
  return [
    g.tube(0.12, 0.07, HIP - 0.3, 0, -(HIP - 0.3) / 2, 0, trousers, 10),
    g.tube(0.065, 0.06, 0.24, 0, -HIP + 0.2, 0, skin, 8),
    g.ball(0.085, 0.065, 0.19, 0, -HIP + 0.065, 0.08, skin, 12, 8),
    ...[-0.05, -0.018, 0.015, 0.048].map((x, i) => g.ball(0.022, 0.026, 0.04, x, -HIP + 0.03, 0.255 - Math.abs(i - 1) * 0.012, skin, 6, 4)),
  ]
}

// ---------- heads ----------

/** The head: a soft face with a brow, a nose and ears, hair and a beard. No eyes and no mouth. */
function head(g: Geom, look: Look, beard: number): T.BufferGeometry[] {
  const { skin, hair } = look
  const skull = g.lathe(smooth([
    { y: 0, rx: 0.06, rz: 0.06, cz: 0.1 }, { y: 0.05, rx: 0.135, rz: 0.15, cz: 0.04 }, { y: 0.14, rx: 0.175, rz: 0.195, cz: 0.012 },
    { y: 0.25, rx: 0.196, rz: 0.212 }, { y: 0.34, rx: 0.2, rz: 0.222 }, { y: 0.43, rx: 0.165, rz: 0.185 }, { y: 0.49, rx: 0.07, rz: 0.08 },
  ], 2), {
    seg: 22, colour: skin, capTop: true, capBottom: true,
    // the hollows of the eyes, as soft shadow only
    shade: (t, y) => 1 - 0.13 * Math.max(0, 1 - Math.abs(y - 0.265) * 20) * Math.max(0, 1 - Math.abs(Math.abs(Math.sin(t)) - 0.42) * 3) * (Math.cos(t) > 0 ? 1 : 0),
  })
  const out = [
    skull,
    g.ball(0.028, 0.07, 0.042, 0, 0.22, 0.2, skin, 10, 8),
    g.ball(0.042, 0.028, 0.034, 0, 0.176, 0.215, skin, 10, 8),
    // the brows, in the colour of the skin: a shadow under them, and never a drawn line that would read as an eye
    g.ball(0.066, 0.02, 0.032, -0.064, 0.302, 0.188, skin, 12, 8),
    g.ball(0.066, 0.02, 0.032, 0.064, 0.302, 0.188, skin, 12, 8),
    g.ball(0.032, 0.07, 0.05, -0.198, 0.23, -0.005, skin, 8, 6),
    g.ball(0.032, 0.07, 0.05, 0.198, 0.23, -0.005, skin, 8, 6),
    // hair at the back and the sides
    g.lathe(smooth([
      { y: 0.02, rx: 0.13, rz: 0.15, cz: -0.02 }, { y: 0.12, rx: 0.2, rz: 0.215, cz: -0.012 }, { y: 0.28, rx: 0.216, rz: 0.232 },
      { y: 0.42, rx: 0.185, rz: 0.205 }, { y: 0.5, rx: 0.07, rz: 0.08 },
    ], 2), { seg: 14, from: 1.75, to: TAU - 1.75, colour: hair, capTop: true, fold: (t, y) => 1 + 0.025 * Math.sin(t * 17 + y * 30), shade: t => 0.88 + 0.12 * Math.sin(t * 17) }),
    // sidelocks before the ears
    g.ball(0.026, 0.095, 0.035, -0.186, 0.14, 0.072, hair, 8, 8),
    g.ball(0.026, 0.095, 0.035, 0.186, 0.14, 0.072, hair, 8, 8),
  ]
  // the beard, from the cheeks down on to the chest, and the moustache over it
  const long = beard
  const lock = (t: number, y: number) => 1 + 0.06 * Math.sin(t * 15 + y * 9) + 0.03 * Math.sin(t * 29 - y * 40)
  out.push(g.lathe(smooth([
    { y: -0.3 * long, rx: 0.02, rz: 0.02, cz: 0.205 }, { y: -0.2 * long, rx: 0.095, rz: 0.06, cz: 0.19 }, { y: -0.07 * long, rx: 0.15, rz: 0.095, cz: 0.15 },
    { y: 0.03, rx: 0.175, rz: 0.15, cz: 0.085 }, { y: 0.095, rx: 0.19, rz: 0.19, cz: 0.038 }, { y: 0.15, rx: 0.196, rz: 0.2, cz: 0.006 },
    { y: 0.21, rx: 0.194, rz: 0.19, cz: -0.012 },
  ], 2), {
    seg: 26, from: -2.0, to: 2.0, colour: hair, fold: lock,
    shade: (t, y) => 1 + Math.min(0, lock(t, y) - 1) * 2.4,
  }))
  out.push(
    g.ball(0.08, 0.03, 0.035, -0.052, 0.135, 0.212, hair, 8, 6),
    g.ball(0.08, 0.03, 0.035, 0.052, 0.135, 0.212, hair, 8, 6),
  )
  return out
}

/** Linen wound round and round: `turns` sets how the windings climb. */
function wound(g: Geom, rings: Ring[], colour: number, turns: number, rise: number, deep = 0.085): T.BufferGeometry {
  const wind = (t: number, y: number) => 1 + deep * Math.abs(Math.sin(t * turns / 2 + y * rise)) - deep / 2
  return g.lathe(smooth(rings, 3), { seg: 28, colour, fold: wind, capTop: true, capBottom: true, shade: (t, y) => 1 + Math.min(0, wind(t, y) - 1) * 4 })
}

/** The ordinary priest's migbaat: wound high, like a hat. */
const migbaat = (g: Geom, colour: number) => [
  wound(g, [
    { y: 0.34, rx: 0.212, rz: 0.234 }, { y: 0.4, rx: 0.238, rz: 0.258 }, { y: 0.52, rx: 0.232, rz: 0.25, cz: -0.008 },
    { y: 0.66, rx: 0.19, rz: 0.2, cz: -0.02 }, { y: 0.75, rx: 0.11, rz: 0.12, cz: -0.025 }, { y: 0.785, rx: 0.04, rz: 0.045, cz: -0.025 },
  ], colour, 2, 26, 0.17),
  // the last turn of the linen, round the brow
  g.lathe([{ y: 0.365, rx: 0.236, rz: 0.256 }, { y: 0.405, rx: 0.252, rz: 0.272 }, { y: 0.44, rx: 0.24, rz: 0.26 }], { seg: 24, colour, shade: (_t, y) => y < 0.38 ? 0.86 : 1 }),
]
/** The High Priest's mitznefet: the same linen, wound broad and low, as one binds. */
const mitznefet = (g: Geom, colour: number) => [
  wound(g, [
    { y: 0.375, rx: 0.214, rz: 0.236 }, { y: 0.44, rx: 0.268, rz: 0.284 }, { y: 0.54, rx: 0.285, rz: 0.298, cz: -0.012 },
    { y: 0.62, rx: 0.25, rz: 0.262, cz: -0.02 }, { y: 0.665, rx: 0.14, rz: 0.15, cz: -0.02 },
  ], colour, 3, 42),
]

/** The golden plate on the forehead, from ear to ear, tied behind with a blue cord. */
function tzitz(g: Geom): Parts {
  const plate = g.lathe([{ y: 0.338, rx: 0.214, rz: 0.242 }, { y: 0.421, rx: 0.232, rz: 0.262 }], { seg: 24, from: -1.62, to: 1.62, colour: 0xf2c24a })
  const cord = g.lathe([{ y: 0.362, rx: 0.214, rz: 0.242 }, { y: 0.39, rx: 0.222, rz: 0.248 }], { seg: 20, from: 1.62, to: TAU - 1.62, colour: BLUE })
  return { cloth: [cord], shine: [plate] }
}

// ---------- garments ----------

/** A girdle wound a few times round, its embroidery, and two ends hanging in front. */
function avnet(g: Geom, embroidered: boolean): { band: T.BufferGeometry[]; ends: T.BufferGeometry[] } {
  const colours = [BLUE, PURPLE, SCARLET]
  const ridge = (t: number, y: number) => 1 + 0.03 * Math.abs(Math.sin(y * 48 + t * 0.7))
  const band = g.lathe(smooth([
    { y: 0.1, rx: 0.355, rz: 0.27 }, { y: 0.14, rx: 0.372, rz: 0.288 }, { y: 0.2, rx: 0.37, rz: 0.286 }, { y: 0.27, rx: 0.368, rz: 0.284 }, { y: 0.31, rx: 0.34, rz: 0.256 },
  ], 2), {
    seg: 36, hard: true, fold: ridge,
    colour: (_t, y, [j]) => embroidered && y > 0.16 && y < 0.25 ? (j % 2 ? colours[(j >> 1) % 3] : WHITE) : LINEN,
  })
  const end = (x: number, low: number) => {
    const out: T.BufferGeometry[] = []
    const z = (y: number) => 0.31 + 0.15 * Math.max(0, (HIP - y) / HIP)
    const ys = [HIP + 0.14, HIP - 0.3, HIP - 0.7, low + 0.14, low]
    // a shade apart from the tunic, so the ends are seen against it
    out.push(g.ribbon(ys.map(y => [x, y, z(y)]), 0.12, 0xe3ddcd))
    if (embroidered) {
      out.push(g.ribbon(ys.slice(0, 4).map(y => [x, y, z(y) + 0.004]), 0.026, PURPLE))
      colours.forEach((c, i) => out.push(g.ribbon([[x, low + 0.12 - i * 0.04, z(low + 0.12) + 0.006], [x, low + 0.095 - i * 0.04, z(low + 0.095) + 0.006]], 0.12, c)))
    }
    return out
  }
  return { band: [band], ends: [...end(0.05, 0.85), ...end(0.19, 1.05)] }
}

/** The robe of blue, without sleeves, to the shins, with pomegranates and golden bells round its hem. */
function meil(g: Geom): { upper: Parts; lower: Parts } {
  const upper = none(), lower = none()
  const fold = folds(2.0, 0.72, 0.09, 1.3)
  const shade = inFold(fold, 1)
  const rings = smooth([
    { y: 0.72, rx: 0.52, rz: 0.45 }, { y: 1.0, rx: 0.47, rz: 0.39 }, { y: 1.4, rx: 0.42, rz: 0.34 }, { y: 1.9, rx: 0.405, rz: 0.315 }, { y: 2.02, rx: 0.37, rz: 0.285 },
  ], 2)
  // the two halves part at the sides, below the arms
  const side = (t: number) => Math.abs(Math.sin(t)) > 0.996 ? 0.5 : 1
  lower.cloth.push(g.lathe([{ y: 0.78, rx: 0.44, rz: 0.38 }, ...rings], { seg: 40, fold, colour: BLUE, shade: (t, y) => shade(t, y) * side(t) }))
  upper.cloth.push(torso(g, BLUE, 0.028))
  // the woven collar
  upper.cloth.push(g.lathe([{ y: 1.04, rx: 0.305, rz: 0.21 }, { y: 1.1, rx: 0.2, rz: 0.19 }, { y: 1.15, rx: 0.135, rz: 0.146 }], { seg: 24, colour: 0x4258b4 }))
  const n = 16
  for (let i = 0; i < n * 2; i++) {
    const t = (i + 0.5) / (n * 2) * TAU
    const f = fold(t, 0.72)
    const x = Math.sin(t) * 0.53 * f, z = Math.cos(t) * 0.46 * f
    if (i % 2) {
      lower.cloth.push(g.lathe([
        { y: 0.565, rx: 0.02, rz: 0.02 }, { y: 0.59, rx: 0.045, rz: 0.045 }, { y: 0.635, rx: 0.05, rz: 0.05 }, { y: 0.685, rx: 0.028, rz: 0.028 }, { y: 0.725, rx: 0.008, rz: 0.008 },
      ].map(r => ({ ...r, cx: x, cz: z })), { seg: 6, hard: true, capBottom: true, colour: (_t, _y, [j]) => [BLUE, PURPLE, SCARLET][j % 3] === BLUE ? 0x4a62c8 : [BLUE, PURPLE, SCARLET][j % 3] }))
    } else {
      lower.shine.push(g.lathe([
        { y: 0.59, rx: 0.055, rz: 0.055 }, { y: 0.605, rx: 0.042, rz: 0.042 }, { y: 0.655, rx: 0.033, rz: 0.033 }, { y: 0.725, rx: 0.008, rz: 0.008 },
      ].map(r => ({ ...r, cx: x, cz: z })), { seg: 7, colour: 0xf2c24a, capTop: true }))
    }
  }
  return { upper, lower }
}

/** The woven stuff of the ephod and the breastplate: gold thread among blue, purple, scarlet and linen. */
const WEAVE = [GOLD_THREAD, BLUE, BLUE, GOLD_THREAD, PURPLE, PURPLE, GOLD_THREAD, SCARLET, SCARLET, GOLD_THREAD, LINEN]
const weave: LatheOpts['colour'] = (_t, _y, [j]) => WEAVE[j % WEAVE.length]

/** The ephod: behind, from under the arms to the feet; its band tied in front; two shoulder pieces with a stone each. */
function ephod(g: Geom): { upper: Parts; lower: Parts } {
  const upper = none(), lower = none()
  const fold = folds(2.0, 0.3, 0.04, 2.2)
  const back = { from: Math.PI - 1.2, to: Math.PI + 1.2, seg: 33, hard: true, fold, colour: weave, shade: inFold(fold, 1) }
  lower.cloth.push(g.lathe(smooth([
    { y: 0.34, rx: 0.575, rz: 0.51 }, { y: 0.72, rx: 0.55, rz: 0.48 }, { y: 1.0, rx: 0.5, rz: 0.42 }, { y: 1.4, rx: 0.45, rz: 0.37 }, { y: 1.95, rx: 0.425, rz: 0.338 }, { y: 2.1, rx: 0.39, rz: 0.305 },
  ], 2), back))
  lower.shine.push(g.lathe([{ y: 0.32, rx: 0.58, rz: 0.515 }, { y: 0.4, rx: 0.578, rz: 0.513 }], { from: back.from, to: back.to, seg: 33, fold, colour: GOLD }))
  upper.cloth.push(g.lathe(smooth([
    { y: 0.16, rx: 0.392, rz: 0.305 }, { y: 0.42, rx: 0.412, rz: 0.318 }, { y: 0.66, rx: 0.453, rz: 0.318 },
  ], 2), { ...back, fold: undefined, shade: undefined }))
  // the band, tied in front
  upper.cloth.push(g.lathe(smooth([{ y: 0.15, rx: 0.39, rz: 0.308 }, { y: 0.22, rx: 0.392, rz: 0.31 }, { y: 0.31, rx: 0.385, rz: 0.303 }], 2), { seg: 44, hard: true, colour: weave }))
  upper.shine.push(g.lathe([{ y: 0.145, rx: 0.398, rz: 0.316 }, { y: 0.165, rx: 0.398, rz: 0.316 }], { seg: 40, colour: GOLD }),
    g.lathe([{ y: 0.29, rx: 0.394, rz: 0.311 }, { y: 0.31, rx: 0.392, rz: 0.309 }], { seg: 40, colour: GOLD }),
    g.ball(0.07, 0.055, 0.04, 0, 0.23, 0.325, GOLD))
  for (const s of [-1, 1]) {
    upper.cloth.push(g.ribbon([[s * 0.02, 0.21, 0.335], [s * 0.07, -0.05, 0.355], [s * 0.09, -0.33, 0.4]], 0.075, PURPLE))
    upper.shine.push(g.ribbon([[s * 0.02, 0.21, 0.339], [s * 0.07, -0.05, 0.359], [s * 0.09, -0.33, 0.404]], 0.018, GOLD))
    const path: [number, number, number][] = [[s * 0.3, 0.62, -0.31], [s * 0.3, 0.9, -0.262], [s * 0.3, 1.005, -0.14], [s * 0.3, 1.025, 0], [s * 0.3, 1.005, 0.14], [s * 0.29, 0.9, 0.262], [s * 0.27, 0.78, 0.305]]
    upper.cloth.push(g.ribbon(path, 0.15, BLUE))
    for (const [dx, c] of [[-0.04, SCARLET], [0.04, PURPLE]] as const) upper.cloth.push(g.ribbon(path.map(p => [p[0] + dx, p[1] + 0.006, p[2] * 1.015]), 0.03, c))
    for (const dx of [-0.07, 0, 0.07]) upper.shine.push(g.ribbon(path.map(p => [p[0] + dx, p[1] + 0.008, p[2] * 1.02]), 0.012, GOLD))
    // the shoham stone, squared, in its setting of gold, on the shoulder
    upper.shine.push(
      g.box(0.17, 0.05, 0.17, s * 0.3, 1.045, 0, GOLD),
      g.gem(0.12, 0.06, s * 0.3, 1.1, 0, 0x2f7d6c, true),
    )
  }
  return { upper, lower }
}

const STONES = [0xc22b2b, 0xd9c23a, 0x2f9e58, 0x35b5b0, 0x2548b8, 0xe9ecf2, 0xd97a2a, 0x8a8f99, 0x8a3fae, 0x6fc28a, 0x2b2b33, 0x8e3f2e]

/** The breastplate: a span square, four rows of three stones in settings of gold, held by golden chains above. */
function choshen(g: Geom): Parts {
  const out = none()
  const y = 0.56, z = 0.35, w = 0.46
  WEAVE.slice(0, 10).forEach((c, i) => out.cloth.push(g.box(w / 10, w, 0.035, -w / 2 + (i + 0.5) * w / 10, y, z - 0.01, c)))
  for (const s of [-1, 1]) {
    out.shine.push(g.box(0.025, w + 0.025, 0.05, s * w / 2, y, z, GOLD), g.box(w + 0.025, 0.025, 0.05, 0, y + s * w / 2, z, GOLD))
    // the chains above, and the blue cords below
    out.shine.push(g.rod([s * w / 2, y + w / 2, z + 0.01], [s * 0.3, 0.9, 0.29], 0.016, GOLD), g.rod([s * 0.3, 0.9, 0.29], [s * 0.3, 1.05, 0.06], 0.016, GOLD))
    out.shine.push(g.ball(0.028, 0.028, 0.02, s * w / 2, y + w / 2, z + 0.025, GOLD), g.ball(0.028, 0.028, 0.02, s * w / 2, y - w / 2, z + 0.025, GOLD))
    out.cloth.push(g.rod([s * w / 2, y - w / 2, z], [s * 0.28, 0.27, 0.27], 0.013, 0x3a55c0))
  }
  STONES.forEach((c, i) => {
    const sx = (i % 3 - 1) * 0.135, sy = y + (1.5 - Math.floor(i / 3)) * 0.105
    out.shine.push(g.box(0.094, 0.094, 0.018, sx, sy, z + 0.016, GOLD), g.gem(0.078, 0.034, sx, sy, z + 0.042, c))
  })
  return out
}

function join(into: Parts, from: Parts) {
  into.cloth.push(...from.cloth)
  into.shine.push(...from.shine)
}

export function dress(g: Geom, kind: Human, look: Look): Dress {
  const lower = none(), upper = none(), crown = none()
  const skin = look.skin
  const check = kind === 'priest' || kind === 'high-priest'
  let sleeve: Dress['sleeve']
  let beard = 1
  if (kind === 'priest' || kind === 'high-priest' || kind === 'high-priest-linen') {
    lower.cloth.push(skirt(g, WHITE, { check, covered: kind === 'high-priest' }))
    // the robe of blue covers the whole body of the tunic
    if (kind !== 'high-priest') upper.cloth.push(torso(g, WHITE, 0, check))
    sleeve = sleeves(g, WHITE, skin, check)
    if (kind === 'high-priest') {
      const m = meil(g)
      join(upper, m.upper); join(lower, m.lower)
      const e = ephod(g)
      join(upper, e.upper); join(lower, e.lower)
      join(upper, choshen(g))
      crown.cloth.push(...mitznefet(g, WHITE))
      join(crown, tzitz(g))
      beard = 1.05
    } else {
      // the linen girdle of the Day of Atonement is of linen alone (Leviticus 16:4)
      const a = avnet(g, kind === 'priest')
      upper.cloth.push(...a.band)
      lower.cloth.push(...a.ends)
      crown.cloth.push(...(kind === 'priest' ? migbaat(g, WHITE) : mitznefet(g, WHITE)))
    }
  } else if (kind === 'levite') {
    const robe = 0x8093ad, band = 0x2f3d66
    lower.cloth.push(skirt(g, (_t, y) => y > 0.26 && y < 0.42 ? band : robe))
    upper.cloth.push(torso(g, robe))
    sleeve = sleeves(g, robe, skin)
    upper.cloth.push(g.lathe(smooth([{ y: 0.11, rx: 0.36, rz: 0.275 }, { y: 0.2, rx: 0.375, rz: 0.29 }, { y: 0.29, rx: 0.355, rz: 0.27 }], 3), { seg: 36, colour: band }))
    lower.cloth.push(g.ribbon([[0.1, 2.0, 0.32], [0.11, 1.5, 0.37], [0.12, 1.1, 0.42]], 0.11, band))
    // a cloth wound about the head, its end behind
    crown.cloth.push(wound(g, [
      { y: 0.34, rx: 0.215, rz: 0.238 }, { y: 0.41, rx: 0.247, rz: 0.265 }, { y: 0.52, rx: 0.232, rz: 0.248 }, { y: 0.59, rx: 0.15, rz: 0.16 }, { y: 0.62, rx: 0.05, rz: 0.05 },
    ], 0x46578a, 3, 38))
    crown.cloth.push(g.ribbon([[0, 0.4, -0.262], [0, 0.18, -0.27], [0, -0.1, -0.31]], 0.16, 0x46578a))
  } else {
    const robe = 0xcdbd9c, cloak = 0x74503a, veil = 0xe4dbc6
    lower.cloth.push(skirt(g, robe))
    upper.cloth.push(torso(g, robe))
    sleeve = sleeves(g, cloak, skin)
    // a mantle over the shoulders, open in front
    const fold = folds(2.0, 0.5, 0.08, 0.6)
    lower.cloth.push(g.lathe(smooth([
      { y: 0.48, rx: 0.54, rz: 0.48 }, { y: 1.0, rx: 0.47, rz: 0.4 }, { y: 1.5, rx: 0.42, rz: 0.34 }, { y: 1.95, rx: 0.405, rz: 0.315 },
    ], 2), { seg: 32, from: 0.55, to: TAU - 0.55, fold, colour: (t, y) => y < 0.62 || Math.cos(t) > 0.8 ? 0x3f2c22 : cloak, shade: inFold(fold, 1) }))
    upper.cloth.push(g.lathe(smooth([
      { y: 0.0, rx: 0.405, rz: 0.315 }, { y: 0.35, rx: 0.385, rz: 0.3 }, { y: 0.66, rx: 0.45, rz: 0.32 }, { y: 0.86, rx: 0.485, rz: 0.3 }, { y: 1.0, rx: 0.42, rz: 0.245 }, { y: 1.12, rx: 0.18, rz: 0.18 },
    ], 2), { seg: 26, from: 0.55, to: TAU - 0.55, colour: (t) => Math.cos(t) > 0.8 ? 0x3f2c22 : cloak }))
    upper.cloth.push(g.lathe([{ y: 0.14, rx: 0.36, rz: 0.275 }, { y: 0.26, rx: 0.36, rz: 0.275 }], { seg: 32, colour: 0x6b5138 }))
    // a linen covering over the head and down the back
    crown.cloth.push(g.lathe(smooth([
      { y: -0.2, rx: 0.34, rz: 0.26, cz: -0.08 }, { y: 0.02, rx: 0.27, rz: 0.245, cz: -0.04 }, { y: 0.25, rx: 0.245, rz: 0.258 }, { y: 0.42, rx: 0.232, rz: 0.255 }, { y: 0.53, rx: 0.15, rz: 0.17 }, { y: 0.56, rx: 0.04, rz: 0.05 },
    ], 2), { seg: 22, from: 1.3, to: TAU - 1.3, colour: (_t, y) => y > -0.14 && y < -0.08 ? 0x6b5138 : veil, fold: (t, y) => 1 + 0.04 * Math.sin(t * 9 + y * 3) * Math.max(0, 0.4 - y) * 2, capTop: true }))
    crown.cloth.push(g.lathe(smooth([{ y: 0.37, rx: 0.226, rz: 0.25 }, { y: 0.44, rx: 0.245, rz: 0.27 }, { y: 0.53, rx: 0.2, rz: 0.222 }, { y: 0.575, rx: 0.09, rz: 0.1 }], 2), { seg: 24, colour: veil, capTop: true }))
    beard = 1.45
  }
  crown.cloth.push(...head(g, look, beard))
  return { lower, upper, head: crown, sleeve }
}
