/**
 * Small geometry helpers for the figures: smooth lathed shapes with modelled folds, painted by vertex, and simple
 * solids in the same form. Every geometry is indexed with position, normal and colour only, so any of them merge.
 * three.js is handed in.
 */
import type * as T from 'three'

export type Three = typeof import('three')

/** One cross-section of a lathed shape: an ellipse of radii `rx`, `rz` at height `y`, centred at (`cx`, `cz`). */
export interface Ring { y: number; rx: number; rz: number; cx?: number; cz?: number }

export interface LatheOpts {
  seg?: number
  /** Angles in radians, 0 to the front (+z), growing towards +x. The default is all the way round. */
  from?: number
  to?: number
  /** Multiplies the radius: folds of cloth. */
  fold?: (theta: number, y: number) => number
  /** The colour (hex) of the vertex, or of the cell when `hard`. */
  colour: number | ((theta: number, y: number, cell: [number, number]) => number)
  /** A darkening factor per vertex (under the chin, inside folds). */
  shade?: (theta: number, y: number) => number
  capTop?: boolean
  capBottom?: boolean
  /** Each cell has its own colour (a woven check, stripes), with the smooth normals kept. */
  hard?: boolean
}

/** Catmull-Rom between the given rings, `n` steps to each gap. */
export function smooth(rings: Ring[], n = 3): Ring[] {
  const out: Ring[] = []
  const at = (i: number) => rings[Math.max(0, Math.min(rings.length - 1, i))]
  const keys = ['y', 'rx', 'rz', 'cx', 'cz'] as const
  for (let i = 0; i < rings.length - 1; i++) {
    for (let s = 0; s < n; s++) {
      const t = s / n
      const r = {} as Record<string, number>
      for (const k of keys) {
        const p0 = at(i - 1)[k] ?? 0, p1 = at(i)[k] ?? 0, p2 = at(i + 1)[k] ?? 0, p3 = at(i + 2)[k] ?? 0
        r[k] = 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t)
      }
      out.push(r as unknown as Ring)
    }
  }
  out.push({ ...rings[rings.length - 1] })
  return out
}

export function geomKit(THREE: Three) {
  const tmp = new THREE.Color()
  const rgb = (hex: number, k = 1): [number, number, number] => {
    tmp.setHex(hex)
    return [tmp.r * k, tmp.g * k, tmp.b * k]
  }

  const paint = (g: T.BufferGeometry, hex: number) => {
    const n = g.getAttribute('position').count
    const data = new Float32Array(n * 3)
    const c = rgb(hex)
    for (let i = 0; i < n; i++) data.set(c, i * 3)
    g.deleteAttribute('uv')
    g.setAttribute('color', new THREE.BufferAttribute(data, 3))
    return g
  }

  const make = (pos: number[], col: number[], index: number[], normal?: number[]) => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    g.setIndex(index)
    if (normal) g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
    else g.computeVertexNormals()
    return g
  }

  /** Rings listed from the bottom upwards, so that the faces look outwards. */
  const lathe = (rings: Ring[], o: LatheOpts): T.BufferGeometry => {
    const seg = o.seg ?? 32
    const from = o.from ?? 0, to = o.to ?? Math.PI * 2
    const closed = o.to === undefined && o.from === undefined
    const cols = closed ? seg : seg + 1
    const theta = (j: number) => from + (to - from) * (j / seg)
    const colourOf = (j: number, i: number, y: number): number => typeof o.colour === 'number' ? o.colour : o.colour(theta(j), y, [j, i])
    const pos: number[] = [], col: number[] = [], index: number[] = []
    rings.forEach((r, i) => {
      for (let j = 0; j < cols; j++) {
        const a = theta(j), f = o.fold ? o.fold(a, r.y) : 1
        pos.push((r.cx ?? 0) + Math.sin(a) * r.rx * f, r.y, (r.cz ?? 0) + Math.cos(a) * r.rz * f)
        col.push(...rgb(o.hard ? 0xffffff : colourOf(j, i, r.y), o.shade ? o.shade(a, r.y) : 1))
      }
    })
    const at = (i: number, j: number) => i * cols + (j % cols)
    const quads = closed ? seg : seg
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < quads; j++) {
      const a = at(i, j), b = at(i, j + 1), c = at(i + 1, j), d = at(i + 1, j + 1)
      index.push(a, b, c, b, d, c)
    }
    for (const [cap, i] of [[o.capBottom, 0], [o.capTop, rings.length - 1]] as const) {
      if (!cap) continue
      const r = rings[i], centre = pos.length / 3
      pos.push(r.cx ?? 0, r.y, r.cz ?? 0)
      col.push(...rgb(o.hard ? colourOf(0, i, r.y) : colourOf(0, i, r.y), o.shade ? o.shade(0, r.y) : 1))
      for (let j = 0; j < quads; j++) {
        if (i === 0) index.push(centre, at(i, j + 1), at(i, j))
        else index.push(centre, at(i, j), at(i, j + 1))
      }
    }
    const smoothed = make(pos, col, index)
    if (!o.hard) return smoothed
    // one set of corners to each cell, the normals taken from the smooth surface
    const n = smoothed.getAttribute('normal')
    const hp: number[] = [], hc: number[] = [], hn: number[] = [], hi: number[] = []
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < quads; j++) {
      const y = (rings[i].y + rings[i + 1].y) / 2
      const corners = [at(i, j), at(i, j + 1), at(i + 1, j), at(i + 1, j + 1)]
      const k = hp.length / 3
      const shade = o.shade ? o.shade(theta(j + 0.5), y) : 1
      const colour = rgb(typeof o.colour === 'number' ? o.colour : o.colour(theta(j + 0.5), y, [j, i]), shade)
      for (const v of corners) {
        hp.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2])
        hn.push(n.getX(v), n.getY(v), n.getZ(v))
        hc.push(...colour)
      }
      hi.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
    }
    smoothed.dispose()
    return make(hp, hc, hi, hn)
  }

  const ball = (rx: number, ry: number, rz: number, x: number, y: number, z: number, hex: number, w = 10, h = 6) =>
    paint(new THREE.SphereGeometry(1, w, h).scale(rx, ry, rz).translate(x, y, z), hex)
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, hex: number) =>
    paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex)
  const tube = (top: number, bottom: number, h: number, x: number, y: number, z: number, hex: number, seg = 12) =>
    paint(new THREE.CylinderGeometry(top, bottom, h, seg).translate(x, y, z), hex)
  /** A square stone cut in facets: flat sides sloping up to a smaller square face, looking along +z, or +y with `up`. */
  const gem = (size: number, depth: number, x: number, y: number, z: number, hex: number, up = false) => {
    const g = new THREE.BoxGeometry(size, size, depth)
    const p = g.getAttribute('position')
    for (let i = 0; i < p.count; i++) if (p.getZ(i) > 0) p.setXY(i, p.getX(i) * 0.55, p.getY(i) * 0.55)
    g.computeVertexNormals()
    if (up) g.rotateX(-Math.PI / 2)
    return paint(g.translate(x, y, z), hex)
  }
  /** A round bar from one point to another. */
  const rod = (a: [number, number, number], b: [number, number, number], r: number, hex: number, seg = 6) => {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const len = d.length()
    const g = new THREE.CylinderGeometry(r, r, len, seg)
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()))
    g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2)
    return paint(g, hex)
  }
  /** A flat band of width `w` along a path; the material draws both of its sides. */
  const ribbon = (path: [number, number, number][], w: number, hex: number) => {
    const pos: number[] = [], col: number[] = [], index: number[] = []
    const c = rgb(hex)
    path.forEach((p, i) => {
      for (const side of [-1, 1]) {
        pos.push(p[0] + side * w / 2, p[1], p[2])
        col.push(...c)
      }
      if (i) {
        const k = (i - 1) * 2
        index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
      }
    })
    return make(pos, col, index)
  }

  return { rgb, paint, lathe, ball, box, tube, gem, rod, ribbon }
}

export type Geom = ReturnType<typeof geomKit>
