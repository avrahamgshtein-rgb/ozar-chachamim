/**
 * The colours and surfaces of a Temple window, and the geometry of its prims. The colours are ours (an
 * illustration): a scene names only a `Mat`. three.js is handed in; only its types are imported here.
 */
import type * as T from 'three'
import type { Mat, Prim } from './types'

type Three = typeof import('three')
export type Merge = (geometries: T.BufferGeometry[], useGroups?: boolean) => T.BufferGeometry | null

/** `goldWall` is gold laid over architecture: dimmer than a vessel's, so the vessels stand out against it. */
export type MatKey = Mat | 'goldWall'

// ---------- textures drawn on a canvas ----------

function seeded(seed: number): () => number {
  let s = seed
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646 }
}

/** A canvas texture, or null where there is no canvas to draw on. */
export function canvasTexture(THREE: Three, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat = true): T.CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  const g = c.getContext('2d')
  if (!g) return null
  draw(g)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  if (repeat) { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4 }
  return t
}

/** A soft round glow: `stops` are [place, css colour] from the centre out. */
export function glowTexture(THREE: Three, stops: [number, string][]): T.CanvasTexture | null {
  return canvasTexture(THREE, 64, 64, g => {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    for (const [at, colour] of stops) grad.addColorStop(at, colour)
    g.fillStyle = grad
    g.fillRect(0, 0, 64, 64)
  }, false)
}

const grey = (v: number) => `rgb(${v | 0},${v | 0},${v | 0})`

function speckle(g: CanvasRenderingContext2D, rnd: () => number, n: number, alpha: number) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = rnd() < 0.5 ? `rgba(0,0,0,${alpha})` : `rgba(255,255,255,${alpha})`
    g.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 3, 1 + rnd() * 3)
  }
}

/** Dressed stones in courses: `rows` courses, `per` stones in each, every other course shifted by half. */
function courses(g: CanvasRenderingContext2D, rnd: () => number, rows: number, per: number, base: number, spread: number) {
  const h = 256 / rows, w = 256 / per
  g.fillStyle = grey(base - 55)
  g.fillRect(0, 0, 256, 256)
  for (let r = 0; r < rows; r++) {
    const shift = r % 2 ? w / 2 : 0
    for (let i = 0; i < per; i++) {
      g.fillStyle = grey(base + (rnd() - 0.5) * spread)
      const x = i * w + shift
      g.fillRect(x + 1.5, r * h + 1.5, w - 3, h - 3)
      // the stone that runs off the right edge comes back on the left
      if (x + w > 256) g.fillRect(x - 256 + 1.5, r * h + 1.5, w - 3, h - 3)
    }
  }
  speckle(g, rnd, 1400, 0.06)
}

interface Surface {
  color: number
  roughness: number
  metalness?: number
  emissive?: number
  emissiveIntensity?: number
  /** Reflects the room (metals and liquids). */
  env?: number
  /** A drawn surface, and how many amot one repeat of it covers. */
  tile?: number
  draw?: (g: CanvasRenderingContext2D, rnd: () => number) => void
}

const grain = (g: CanvasRenderingContext2D, rnd: () => number) => {
  g.fillStyle = grey(225); g.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 220; i++) {
    g.fillStyle = `rgba(60,30,0,${0.05 + rnd() * 0.16})`
    g.fillRect(rnd() * 256, rnd() * 256, 40 + rnd() * 120, 1 + rnd() * 2)
  }
}

const SURFACES: Record<MatKey, Surface> = {
  stone: { color: 0xd8c29a, roughness: 0.92, tile: 8, draw: (g, r) => courses(g, r, 4, 2, 225, 45) },
  marble: {
    color: 0xf2ede2, roughness: 0.45, tile: 9, draw: (g, r) => {
      courses(g, r, 3, 2, 240, 18)
      g.lineWidth = 1.2
      for (let i = 0; i < 26; i++) {
        g.strokeStyle = `rgba(90,110,140,${0.1 + r() * 0.18})`
        let x = r() * 256, y = r() * 256
        g.beginPath(); g.moveTo(x, y)
        for (let k = 0; k < 6; k++) { x += r() * 30 - 8; y += r() * 20 - 10; g.lineTo(x, y) }
        g.stroke()
      }
    },
  },
  pave: { color: 0xb8a078, roughness: 0.85, tile: 8, draw: (g, r) => courses(g, r, 4, 4, 222, 55) },
  plaster: {
    color: 0xf1ece0, roughness: 0.95, tile: 8, draw: (g, r) => {
      g.fillStyle = grey(235); g.fillRect(0, 0, 256, 256); speckle(g, r, 2600, 0.05)
    },
  },
  gold: { color: 0xffcb57, roughness: 0.3, metalness: 1, env: 1.1, emissive: 0x2a1800 },
  goldWall: {
    // plates of gold over the wall: less of a mirror than a vessel, so a dim hall still reads as gold
    color: 0xf0bd4e, roughness: 0.42, metalness: 0.62, env: 1.2, emissive: 0x4a2f06, tile: 10,
    draw: (g, r) => {
      g.fillStyle = grey(196); g.fillRect(0, 0, 256, 256)
      for (let row = 0; row < 2; row++) for (let i = 0; i < 2; i++) {
        const x = i * 128 + (row ? 64 : 0), y = row * 128
        for (const dx of [0, -256]) {
          const grad = g.createLinearGradient(x + dx, y, x + dx + 128, y + 128)
          const v = 232 + (r() - 0.5) * 14
          grad.addColorStop(0, grey(v + 14)); grad.addColorStop(0.5, grey(v)); grad.addColorStop(1, grey(v - 16))
          g.fillStyle = grad
          g.fillRect(x + dx + 1.5, y + 1.5, 125, 125)
        }
      }
      speckle(g, r, 500, 0.03)
    },
  },
  silver: { color: 0xdfe3ea, roughness: 0.32, metalness: 1, env: 1 },
  bronze: { color: 0xb87a45, roughness: 0.42, metalness: 1, env: 0.9 },
  wood: { color: 0x8a5a30, roughness: 0.8, tile: 4, draw: grain },
  cedar: { color: 0x9a4f2c, roughness: 0.7, tile: 4, draw: grain },
  log: { color: 0x7a5434, roughness: 0.95, tile: 2, draw: grain },
  linen: { color: 0xf3efe2, roughness: 0.95 },
  curtain: {
    color: 0xffffff, roughness: 0.92, emissive: 0x12061a, tile: 5, draw: (g, r) => {
      // threads of blue, purple, scarlet and linen twisted together (Exodus 26:31): a weave, no bands and no figures
      const threads = ['#27357f', '#27357f', '#5c1f74', '#5c1f74', '#5c1f74', '#96203a', '#96203a', '#d9cfb8']
      g.fillStyle = '#4f1d63'; g.fillRect(0, 0, 256, 256)
      for (let x = 0; x < 256; x += 2) {
        for (let y = 0; y < 256;) {
          const len = 10 + r() * 46
          g.fillStyle = threads[(r() * threads.length) | 0]
          g.globalAlpha = 0.5 + r() * 0.4
          g.fillRect(x, y, 2, len)
          y += len
        }
      }
      g.globalAlpha = 1
      // the long soft shadows of the cloth's own folds
      for (let i = 0; i < 6; i++) {
        const x = r() * 256, w = 14 + r() * 22
        const grad = g.createLinearGradient(x, 0, x + w, 0)
        grad.addColorStop(0, 'rgba(0,0,0,0)'); grad.addColorStop(0.5, 'rgba(0,0,0,0.22)'); grad.addColorStop(1, 'rgba(0,0,0,0)')
        g.fillStyle = grad; g.fillRect(x, 0, w, 256)
      }
    },
  },
  bread: { color: 0xc8893f, roughness: 0.85 },
  clay: { color: 0xa9603c, roughness: 0.85 },
  oil: { color: 0xb38a1c, roughness: 0.15, metalness: 0.2, env: 0.6 },
  wine: { color: 0x4a1030, roughness: 0.15, metalness: 0.2, env: 0.5 },
  fire: { color: 0x331400, roughness: 1, emissive: 0xff8a1e, emissiveIntensity: 2.2 },
  ember: { color: 0x2a0d05, roughness: 1, emissive: 0xff4a0a, emissiveIntensity: 1.4 },
  ash: { color: 0x8d877e, roughness: 1 },
  water: { color: 0x3d7f99, roughness: 0.08, metalness: 0.3, env: 1 },
  dark: { color: 0x14100c, roughness: 1 },
  wool: { color: 0xe9e2d0, roughness: 1 },
  rope: { color: 0xb59a66, roughness: 1 },
}

export const tileOf = (key: MatKey): number | undefined => SURFACES[key].tile

/** Makes materials on demand, one per key, and frees them with their textures. */
export function createMaterials(THREE: Three, opts: { roof: boolean; envMap: T.Texture | null }) {
  const made = new Map<MatKey, T.MeshStandardMaterial>()
  return {
    get(key: MatKey): T.MeshStandardMaterial {
      let m = made.get(key)
      if (m) return m
      const s = SURFACES[key]
      m = new THREE.MeshStandardMaterial({
        color: s.color, roughness: s.roughness, metalness: s.metalness ?? 0,
        emissive: s.emissive ?? 0x000000, emissiveIntensity: s.emissiveIntensity ?? 1,
      })
      if (s.draw && s.tile) {
        const seed = 7 + key.length * 131 + key.charCodeAt(0)
        const map = canvasTexture(THREE, 256, 256, g => s.draw!(g, seeded(seed)))
        if (map) m.map = map
      }
      if (s.env && opts.envMap) {
        m.envMap = opts.envMap
        // a roofed hall is dim: the room that the metals reflect is turned down
        m.envMapIntensity = s.env * (opts.roof ? 0.55 : 1)
      }
      made.set(key, m)
      return m
    },
    dispose() {
      for (const m of made.values()) { m.map?.dispose(); m.dispose() }
      made.clear()
    },
  }
}
export type Materials = ReturnType<typeof createMaterials>

// ---------- prims to geometry ----------

/** Gold that covers more than 100 square amot is a wall, not a vessel. */
export function matKey(p: Prim): MatKey {
  if (p.m === 'gold' && p.k === 'box') {
    const s = [0, 1, 2].map(i => p.hi[i] - p.lo[i]).sort((a, b) => b - a)
    if (s[0] * s[1] > 100) return 'goldWall'
  }
  return p.m
}

const segments = (r: number) => (r < 0.15 ? 6 : r < 0.6 ? 10 : r < 3 ? 16 : 24)

/** One prim as a geometry in the scene's own coordinates, or null for a rod of no length. */
export function primGeometry(THREE: Three, p: Prim): T.BufferGeometry | null {
  if (p.k === 'box') {
    const g = new THREE.BoxGeometry(p.hi[0] - p.lo[0], p.hi[1] - p.lo[1], p.hi[2] - p.lo[2])
    g.translate((p.lo[0] + p.hi[0]) / 2, (p.lo[1] + p.hi[1]) / 2, (p.lo[2] + p.hi[2]) / 2)
    return g
  }
  if (p.k === 'slope') {
    // a box whose top edge at the low end is pressed down to the floor of the box
    const g = new THREE.BoxGeometry(p.hi[0] - p.lo[0], p.hi[1] - p.lo[1], p.hi[2] - p.lo[2])
    g.translate((p.lo[0] + p.hi[0]) / 2, (p.lo[1] + p.hi[1]) / 2, (p.lo[2] + p.hi[2]) / 2)
    const pos = g.getAttribute('position')
    const axis = p.up[0] === 'x' ? 0 : 2
    const lowEnd = p.up[1] === '+' ? p.lo[axis] : p.hi[axis]
    for (let i = 0; i < pos.count; i++) {
      const along = axis === 0 ? pos.getX(i) : pos.getZ(i)
      if (Math.abs(pos.getY(i) - p.hi[1]) < 1e-6 && Math.abs(along - lowEnd) < 1e-6) pos.setY(i, p.lo[1] + 0.02)
    }
    g.computeVertexNormals()
    return g
  }
  if (p.k === 'cyl') {
    const top = p.rTop ?? p.r
    const g = new THREE.CylinderGeometry(top, p.r, p.h, segments(Math.max(p.r, top)))
    g.translate(p.at[0], p.at[1] + p.h / 2, p.at[2])
    return g
  }
  if (p.k === 'rod') {
    const d = new THREE.Vector3(p.b[0] - p.a[0], p.b[1] - p.a[1], p.b[2] - p.a[2])
    const len = d.length()
    if (len < 1e-6) return null
    const g = new THREE.CylinderGeometry(p.r, p.r, len, segments(p.r))
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(len)))
    g.translate((p.a[0] + p.b[0]) / 2, (p.a[1] + p.b[1]) / 2, (p.a[2] + p.b[2]) / 2)
    return g
  }
  const [rx, ry, rz] = typeof p.r === 'number' ? [p.r, p.r, p.r] : p.r
  const big = Math.max(rx, ry, rz)
  const g = new THREE.SphereGeometry(1, big < 0.25 ? 8 : 16, big < 0.25 ? 6 : 12)
  g.scale(rx, ry, rz)
  g.translate(p.at[0], p.at[1], p.at[2])
  return g
}

/**
 * Lays a drawn surface by world position: each triangle is projected along the axis its face looks down most, so
 * courses of stone run on from one prim to the next and nothing stretches. Returns an unindexed geometry.
 */
export function worldUv(g: T.BufferGeometry, tile: number): T.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g
  if (out !== g) g.dispose()
  const pos = out.getAttribute('position'), uv = out.getAttribute('uv')
  for (let i = 0; i + 2 < pos.count; i += 3) {
    const ax = pos.getX(i), ay = pos.getY(i), az = pos.getZ(i)
    const bx = pos.getX(i + 1) - ax, by = pos.getY(i + 1) - ay, bz = pos.getZ(i + 1) - az
    const cx = pos.getX(i + 2) - ax, cy = pos.getY(i + 2) - ay, cz = pos.getZ(i + 2) - az
    const nx = Math.abs(by * cz - bz * cy), ny = Math.abs(bz * cx - bx * cz), nz = Math.abs(bx * cy - by * cx)
    for (let k = i; k < i + 3; k++) {
      const x = pos.getX(k), y = pos.getY(k), z = pos.getZ(k)
      if (ny >= nx && ny >= nz) uv.setXY(k, x / tile, z / tile)
      else if (nx >= nz) uv.setXY(k, z / tile, y / tile)
      else uv.setXY(k, x / tile, y / tile)
    }
  }
  return out
}

/** The prims as few meshes: one per material, and one per (group, material) for the groups a step can show or hide. */
export function buildPrimMeshes(THREE: Three, prims: Prim[], materials: Materials, merge: Merge): { meshes: T.Mesh[]; groups: Map<string, T.Mesh[]> } {
  const buckets = new Map<string, { g: string; key: MatKey; parts: T.BufferGeometry[] }>()
  for (const p of prims) {
    let geo = primGeometry(THREE, p)
    if (!geo) continue
    const key = matKey(p)
    const tile = tileOf(key)
    if (tile) geo = worldUv(geo, tile)
    const id = `${p.g ?? ''} ${key}`
    let b = buckets.get(id)
    if (!b) buckets.set(id, (b = { g: p.g ?? '', key, parts: [] }))
    b.parts.push(geo)
  }
  const meshes: T.Mesh[] = []
  const groups = new Map<string, T.Mesh[]>()
  for (const b of buckets.values()) {
    const merged = b.parts.length === 1 ? b.parts[0] : merge(b.parts, false)
    // should a merge ever fail, the parts are drawn one by one rather than lost
    const list = merged ? [merged] : b.parts
    if (merged && b.parts.length > 1) for (const part of b.parts) part.dispose()
    for (const geo of list) {
      const mesh = new THREE.Mesh(geo, materials.get(b.key))
      mesh.matrixAutoUpdate = false
      meshes.push(mesh)
      if (b.g) {
        mesh.visible = !b.g.endsWith('?')
        groups.set(b.g, [...(groups.get(b.g) ?? []), mesh])
      }
    }
  }
  return { meshes, groups }
}
