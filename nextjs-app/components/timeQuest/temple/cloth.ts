/**
 * The two prims whose shape is more than a solid: the hanging cloth (a parochet) in soft pleats, and the winged
 * figure on the kaporet. three.js is handed in; only its types are imported here.
 */
import type * as T from 'three'
import type { Prim } from './types'

type Three = typeof import('three')
type Drape = Extract<Prim, { k: 'drape' }>
type Cherub = Extract<Prim, { k: 'cherub' }>

/** One repeat of the drape's colour texture is this many amot wide; its height is the whole cloth. */
export const CURTAIN_WIDTH = 10
/** How far a looped cloth is drawn back at the floor, and the height by which it has closed again (amot). */
export const LOOP_OPEN = 2.5
export const LOOP_TOP = 9
const HOOK_AT = 1.5

const smooth = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x) }

/** How far the edge of a looped cloth stands from the end of the box at height `y` above its foot. */
export function loopOffset(y: number, width: number): number {
  const open = Math.min(LOOP_OPEN, width * 0.4)
  if (y <= HOOK_AT) return open * (0.96 + 0.04 * smooth(y / HOOK_AT))
  return open * (1 - smooth((y - HOOK_AT) / (LOOP_TOP - HOOK_AT)))
}

/** The cloth itself: one pleated sheet, seen from both sides, shaded in its folds by its vertex colours. */
export function drapeCloth(THREE: Three, p: Drape): T.BufferGeometry {
  const [x0, y0, z0] = p.lo, [x1, y1, z1] = p.hi
  const w = x1 - x0, h = y1 - y0, mid = (z0 + z1) / 2
  // half the box, and never less than a pleat one can see: a very thin box is overstepped by a few hundredths
  const depth = Math.max((z1 - z0) / 2 * 0.9, Math.min(0.22, w * 0.02))
  const cols = Math.min(150, Math.max(24, Math.round(w * 7.5)))
  const rows = 58
  const nx = cols + 1, ny = rows + 1
  const pos = new Float32Array(nx * ny * 3), uv = new Float32Array(nx * ny * 2), col = new Float32Array(nx * ny * 3)
  const pleats = Math.max(3, Math.round(w / 1.45))
  const rod = Math.min(0.5, h * 0.03)
  for (let j = 0; j < ny; j++) {
    // the rows are closer together near the foot, where the cloth is drawn back
    const t = j / rows
    const y = h * (0.55 * t * t + 0.45 * t)
    const v = y / h
    const off = p.loop ? loopOffset(y, w) : 0
    for (let i = 0; i < nx; i++) {
      const u = i / cols
      const rest = x0 + u * w
      // the drawn-back side is gathered: the near columns bunch up against the new edge
      const fromEnd = p.loop === 'x+' ? 1 - u : u
      const kept = off * Math.pow(1 - fromEnd, 1.6)
      const x = p.loop === 'x-' ? rest + kept : p.loop === 'x+' ? rest - kept : rest
      const phase = u * pleats + 0.16 * Math.sin(u * 17.3) + 0.09 * Math.sin(u * 39.1 + 2) + 0.05 * Math.sin(v * 5 + u * 9)
      const fold = Math.sin(phase * Math.PI * 2)
      const shape = Math.sign(fold) * Math.pow(Math.abs(fold), 0.75)
      // deeper folds at the bottom, shallow where the rod gathers them, and no two the same
      const vary = 0.72 + 0.28 * Math.sin(phase * 2.1 + 1.3)
      const amp = depth * (0.55 + 0.45 * (1 - v)) * vary * (y > h - rod * 3 ? 0.6 : 1)
      const gathered = off > 0 ? (off / LOOP_OPEN) * Math.pow(1 - fromEnd, 3) : 0
      const z = mid + shape * amp + gathered * depth * 0.12
      const k = j * nx + i
      pos[k * 3] = x; pos[k * 3 + 1] = y0 + Math.min(h - rod, y); pos[k * 3 + 2] = z
      uv[k * 2] = (rest - x0) / CURTAIN_WIDTH; uv[k * 2 + 1] = v
      // the folds keep their own shadow, and the foot and the top are a little darker
      const shade = (0.45 + 0.55 * smooth(shape * 0.5 + 0.5)) * (0.9 + 0.1 * smooth(v * 6)) * (1 - gathered * 0.25)
      col[k * 3] = shade; col[k * 3 + 1] = shade; col[k * 3 + 2] = shade
    }
  }
  const index: number[] = []
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1
    index.push(a, b, c, b, d, c)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/** The gold that holds the cloth: the rod along its top with rings, and the hook of a looped side. */
export function drapeFittings(THREE: Three, p: Drape): T.BufferGeometry[] {
  const [x0, y0, z0] = p.lo, [x1, y1, z1] = p.hi
  const w = x1 - x0, h = y1 - y0, mid = (z0 + z1) / 2
  const rod = Math.min(0.18, (z1 - z0) * 0.4, h * 0.02)
  const out: T.BufferGeometry[] = []
  const bar = new THREE.CylinderGeometry(rod * 0.55, rod * 0.55, w, 12)
  bar.rotateZ(Math.PI / 2)
  bar.translate((x0 + x1) / 2, y1 - rod, mid)
  out.push(bar)
  const rings = Math.max(3, Math.round(w / 1.45))
  for (let i = 0; i <= rings; i++) {
    const ring = new THREE.TorusGeometry(rod * 0.75, rod * 0.22, 6, 12)
    ring.rotateY(Math.PI / 2)
    ring.translate(x0 + rod + (w - 2 * rod) * (i / rings), y1 - rod, mid)
    out.push(ring)
  }
  if (p.loop) {
    const off = loopOffset(HOOK_AT, w)
    const side = p.loop === 'x-' ? 1 : -1
    const edge = p.loop === 'x-' ? x0 + off : x1 - off
    const cord = new THREE.TorusGeometry(0.28, 0.06, 8, 20)
    cord.scale(1, 1, Math.min(1, (z1 - z0) / 0.6))
    cord.translate(edge + side * 0.16, y0 + HOOK_AT, mid)
    out.push(cord)
    const knob = new THREE.SphereGeometry(Math.min(0.11, (z1 - z0) / 2), 10, 8)
    knob.translate(edge - side * 0.02, y0 + HOOK_AT, mid)
    out.push(knob)
  }
  return out
}

/**
 * A closed surface swept along rings: `point(i, j)` gives point `j` of ring `i`. The rings close on themselves (so the
 * normals run smoothly all round), and rings that shrink to a point close the ends. `shade` darkens a point.
 */
function loft(
  THREE: Three, rings: number, round: number,
  point: (i: number, j: number) => V, shade: (i: number, j: number) => number = () => 1,
): T.BufferGeometry {
  const n = (rings + 1) * round
  const pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3)
  for (let i = 0; i <= rings; i++) for (let j = 0; j < round; j++) {
    const k = i * round + j
    pos.set(point(i, j), k * 3)
    uv[k * 2] = j / round; uv[k * 2 + 1] = i / rings
    col.fill(shade(i, j), k * 3, k * 3 + 3)
  }
  const index: number[] = []
  for (let i = 0; i < rings; i++) for (let j = 0; j < round; j++) {
    const a = i * round + j, b = i * round + ((j + 1) % round), c = a + round, d = b + round
    index.push(a, c, b, b, c, d)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

type V = [number, number, number]

/** Catmull-Rom through `pts`, t from 0 to 1. */
function curve(pts: V[], t: number): V {
  const n = pts.length - 1
  const s = Math.min(n - 1, Math.floor(t * n)), f = t * n - s
  const at = (k: number) => pts[Math.min(n, Math.max(0, k))]
  const out: V = [0, 0, 0]
  for (let a = 0; a < 3; a++) {
    const p0 = at(s - 1)[a], p1 = at(s)[a], p2 = at(s + 1)[a], p3 = at(s + 2)[a]
    out[a] = 0.5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f * f * f)
  }
  return out
}

/** The two edges of a wing (for the side `s`), from the shoulder blade to the tip, which leans in towards the fellow's. */
const LEAD = (s: number): V[] => [[-0.06, 0.52, s * 0.03], [-0.21, 0.76, s * 0.022], [-0.11, 0.975, s * 0.014], [0.19, 1.0, s * 0.012], [0.525, 0.885, s * 0.016]]
const TRAIL = (s: number): V[] => [[-0.12, 0.27, s * 0.09], [-0.34, 0.49, s * 0.22], [-0.22, 0.75, s * 0.29], [0.11, 0.81, s * 0.26], [0.5, 0.8, s * 0.13]]
/** The three rows of feathers: where each ends across the wing, how many it shows along it, how high it lies. */
const ROWS = [{ at: 0.34, feathers: 12, lift: 0.009 }, { at: 0.64, feathers: 10, lift: 0.0075 }, { at: 1, feathers: 9, lift: 0 }]

/**
 * One wing as a single closed skin with thickness: a round leading edge, three rows of feathers in shallow steps and
 * a softly scalloped trailing edge. No feather stands apart and there is no hole in it.
 */
function wing(THREE: Three, s: number): T.BufferGeometry {
  const lead = LEAD(s), trail = TRAIL(s)
  const rings = 76, side = 28
  const scallop = (u: number, feathers: number) => Math.sqrt(Math.abs(Math.sin(Math.PI * feathers * u)))
  const mid = (u: number, v: number): V => {
    const a = curve(lead, u), b = curve(trail, u)
    // the edge of the last row dips between one feather and the next
    const reach = v * (0.87 + 0.13 * scallop(u, ROWS[2].feathers))
    // the sheet swells a little outwards, like a cupped wing
    const swell = Math.sin(Math.PI * v) * Math.sin(Math.PI * u) * 0.035 * s
    return [a[0] + (b[0] - a[0]) * reach, a[1] + (b[1] - a[1]) * reach, a[2] + (b[2] - a[2]) * reach + swell]
  }
  const soft = (t: number) => smooth(t * 0.5 + 0.5)
  const relief = (u: number, v: number) => {
    let thick = 0, shade = 1
    for (let r = 0; r < 2; r++) {
      const row = ROWS[r]
      const end = row.at + 0.055 * (scallop(u, row.feathers) - 0.6)
      // a row lies on the next: thicker above its edge, and a line of shadow just below it
      thick += (row.lift - ROWS[r + 1].lift) * soft((end - v) / 0.04)
      const below = v - end
      shade *= 1 - 0.5 * Math.max(0, 1 - Math.abs(below - 0.04) / 0.075)
    }
    // the parting between two feathers of a row, fading from one row into the next
    let seam = 0
    for (let r = 0; r < ROWS.length; r++) {
      const from = r ? ROWS[r - 1].at : 0.06
      const here = smooth((v - from) / 0.08) * (r < 2 ? smooth((ROWS[r].at - v) / 0.08) : 1)
      seam += here * Math.pow(1 - Math.abs(Math.sin(Math.PI * ROWS[r].feathers * u)), 2.5)
    }
    return { thick: thick - seam * 0.0035, shade: shade * (1 - seam * 0.36) }
  }
  const at = (j: number) => {
    // round the section: out along one face from the leading edge, back along the other
    const upper = j <= side
    return { v: (upper ? j : 2 * side - j) / side, face: upper ? 1 : -1 }
  }
  return outward(loft(THREE, rings, side * 2, (i, j) => {
    const u = i / rings, { v, face } = at(j)
    const p = mid(u, v)
    const e = 0.004
    const u1 = Math.min(1, u + e), u0 = Math.max(0, u - e)
    const du = mid(u1, v), d0 = mid(u0, v), dv = mid(u, Math.min(1, v + e)), d1 = mid(u, Math.max(0, v - e))
    const tu = [du[0] - d0[0], du[1] - d0[1], du[2] - d0[2]], tv = [dv[0] - d1[0], dv[1] - d1[1], dv[2] - d1[2]]
    let n = [tu[1] * tv[2] - tu[2] * tv[1], tu[2] * tv[0] - tu[0] * tv[2], tu[0] * tv[1] - tu[1] * tv[0]]
    const len = Math.hypot(n[0], n[1], n[2])
    // one orientation over the whole sheet: turning it from point to point would crease the ridge, where it lies flat
    n = len > 1e-9 ? n.map(c => c / len) : [0, 0, s]
    // round at the leading edge, thin at the trailing edge, nothing at the two ends of the span
    const ends = i === 0 || i === rings ? 0 : Math.min(1, Math.sin(Math.PI * (0.03 + u * 0.94)) * 2.5)
    const body = Math.pow(v, 0.35) * (1 - 0.62 * v)
    const bead = v < 0.12 ? Math.sin(Math.PI * v / 0.12) * 0.006 : 0
    const t = (0.03 * body + bead + (v > 0 && v < 1 ? relief(u, v).thick : 0)) * ends * face
    return [p[0] + n[0] * t, p[1] + n[1] * t, p[2] + n[2] * t]
  }, (i, j) => relief(i / rings, at(j).v).shade))
}

/** A closed skin wound so that it faces outwards (the two wings of a figure are mirror images, so wound oppositely). */
function outward(g: T.BufferGeometry): T.BufferGeometry {
  const pos = g.getAttribute('position'), index = g.index!.array as Uint16Array | Uint32Array
  let volume = 0
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t], index[t + 1], index[t + 2]]
    volume += pos.getX(a) * (pos.getY(b) * pos.getZ(c) - pos.getZ(b) * pos.getY(c))
      + pos.getY(a) * (pos.getZ(b) * pos.getX(c) - pos.getX(b) * pos.getZ(c))
      + pos.getZ(a) * (pos.getX(b) * pos.getY(c) - pos.getY(b) * pos.getX(c))
  }
  if (volume < 0) {
    for (let t = 0; t < index.length; t += 3) [index[t + 1], index[t + 2]] = [index[t + 2], index[t + 1]]
    g.computeVertexNormals()
  }
  return g
}

/** How much fuller the robed figure is than the slender measures below. */
const STOUT = 1.22

/**
 * One cherub as separate geometries, in its own frame (+x towards its fellow, feet at y 0, height 1): a slender
 * robed figure, a veiled head bowed towards the kaporet, and two broad wings from the shoulder blades that rise above
 * the head and sweep forward. It has no face: the veil is closed all round.
 */
function cherubParts(THREE: Three): T.BufferGeometry[] {
  const out: T.BufferGeometry[] = []
  const round = 40
  // the robe: upright and slender, falling in long folds, with sloping shoulders: [height, half width, half depth, forward]
  const body: [number, number, number, number][] = [
    [0, 0.001, 0.001, -0.01], [0.001, 0.115, 0.098, -0.01], [0.02, 0.118, 0.1, -0.01], [0.09, 0.104, 0.087, -0.012],
    [0.2, 0.09, 0.072, -0.012], [0.32, 0.084, 0.066, -0.01], [0.41, 0.096, 0.07, -0.006], [0.48, 0.11, 0.07, -0.002],
    [0.53, 0.1, 0.062, 0.006], [0.56, 0.062, 0.048, 0.014], [0.58, 0.001, 0.001, 0.02],
  ]
  out.push(loft(THREE, body.length - 1, round, (i, j) => {
    const [y, w, d, x] = body[i]
    const a = (j / round) * Math.PI * 2
    const fold = 1 + 0.09 * Math.sin(a * 10) * Math.max(0, 1 - y / 0.46)
    return [x + Math.cos(a) * d * fold * STOUT, y, Math.sin(a) * w * fold * STOUT]
  }, (i, j) => (body[i][0] < 0.4 ? 0.76 + 0.24 * Math.sin((j / round) * Math.PI * 20) : 1)))
  // the veil: one smooth hood over a head bowed forward and down, falling over the shoulders and far down the back
  const veil: [number, number, number, number][] = [
    [0.3, 0.001, 0.001, -0.07], [0.34, 0.05, 0.012, -0.076], [0.43, 0.09, 0.028, -0.062], [0.5, 0.106, 0.06, -0.016],
    [0.545, 0.09, 0.068, 0.002], [0.59, 0.064, 0.064, 0.026], [0.635, 0.062, 0.068, 0.045], [0.685, 0.064, 0.072, 0.055],
    [0.72, 0.054, 0.06, 0.056], [0.745, 0.034, 0.038, 0.052], [0.757, 0.001, 0.001, 0.048],
  ]
  out.push(loft(THREE, veil.length - 1, round, (i, j) => {
    const [y, w, d, x] = veil[i]
    const a = (j / round) * Math.PI * 2
    // the crown leans over: what is in front hangs lower
    const hang = y > 0.6 ? -Math.cos(a) * d * 0.24 : 0
    return [x + Math.cos(a) * d * STOUT, y + hang, Math.sin(a) * w * STOUT]
  }))
  out.push(wing(THREE, -1), wing(THREE, 1))
  return out
}

/** The cherub standing on `at`, `h` high, turned along x towards its fellow. */
export function cherubGeometries(THREE: Three, p: Cherub): T.BufferGeometry[] {
  const parts = cherubParts(THREE)
  for (const g of parts) {
    if (p.look === 'x-') g.rotateY(Math.PI)
    g.scale(p.h, p.h, p.h)
    g.translate(p.at[0], p.at[1], p.at[2])
  }
  return parts
}
