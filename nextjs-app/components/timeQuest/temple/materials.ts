/**
 * The colours and surfaces of a Temple window, and the geometry of its prims. The colours are ours (an
 * illustration): a scene names only a `Mat`. three.js is handed in; only its types are imported here.
 */
import type * as T from 'three'
import { cherubGeometries, CURTAIN_WIDTH, drapeCloth, drapeFittings } from './cloth'
import { ashlar, cloth, coals, crust, goldPanels, grains, marble, metal, parochet, paving, plaster, stoneBlock, timber, twist, type Painting } from './textures'
import type { Mat, Prim } from './types'

type Three = typeof import('three')
export type Merge = (geometries: T.BufferGeometry[], useGroups?: boolean) => T.BufferGeometry | null

/** `goldWall` is gold laid over architecture: dimmer than a vessel's, so the vessels stand out against it. */
/**
 * `goldFlat` is the lid of a vessel, lying under the light; `goldFigure` the burnished gold of the cherubim;
 * `marbleWhole` a single block of marble, with no joints.
 */
export type MatKey = Mat | 'goldWall' | 'goldFlat' | 'goldFigure' | 'marbleWhole'

// ---------- textures drawn on a canvas ----------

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
  if (repeat) { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8 }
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

/** The two textures of one painting: its colours, and its height, gloss and thread (read as plain numbers). */
function painted(THREE: Three, p: Painting): { map: T.CanvasTexture; data: T.CanvasTexture } | null {
  const put = (pixels: Uint8ClampedArray) => canvasTexture(THREE, p.w, p.h, g => {
    const img = g.createImageData(p.w, p.h)
    img.data.set(pixels)
    g.putImageData(img, 0, 0)
  })
  const map = put(p.color), data = put(p.data)
  if (!map || !data) return null
  data.colorSpace = THREE.NoColorSpace
  return { map, data }
}

interface Surface {
  color: number
  roughness: number
  metalness?: number
  emissive?: number
  emissiveIntensity?: number
  /** Reflects the room (metals and liquids). */
  env?: number
  /** How many amot one repeat of the drawn surface covers; without it the picture is laid on each prim's own faces. */
  tile?: number
  /** The drawn surface; its colours replace `color`, which stands in where there is no canvas. */
  paint?: (size: number, seed: number) => Painting
  bump?: number
  /** The picture is also what the surface gives off (embers). */
  glows?: boolean
}

const SURFACES: Record<MatKey, Surface> = {
  stone: { color: 0xd8c29a, roughness: 0.92, tile: 8, paint: (s, n) => ashlar(s, 0xd6bf94, n), bump: 3 },
  marble: { color: 0xf2ede2, roughness: 0.45, tile: 9, paint: (s, n) => marble(s, 0xf1ebdd, n), bump: 1.5 },
  pave: { color: 0xb8a078, roughness: 0.6, tile: 8, paint: (s, n) => paving(s, 0xc3a67e, n), bump: 2 },
  plaster: { color: 0xf1ece0, roughness: 0.95, tile: 8, paint: (s, n) => plaster(s, 0xf1ece0, n), bump: 1.2 },
  // the vessels are polished, paler than the walls, so they stand out against them
  gold: { color: 0xf7cd74, roughness: 0.2, metalness: 1, env: 1.05, paint: (s, n) => metal(s / 2, 0xf7cd74, 0.2, null, n), bump: 0.4 },
  goldWall: {
    // plates of gold over the wall: less of a mirror than a vessel, so a dim hall still reads as gold
    color: 0xcab47c, roughness: 0.42, metalness: 0.85, env: 0.75, emissive: 0x120f0a, tile: 10, paint: (s, n) => goldPanels(s, n), bump: 4,
  },
  // a flat lid seen from above burns out to white under a polished gold: this one is duller
  goldFlat: { color: 0xc79536, roughness: 0.55, metalness: 0.9, env: 0.6, emissive: 0x100900, paint: (s, n) => metal(s / 2, 0xc99a3c, 0.55, null, n), bump: 0.4 },
  // polished, with no glow of its own, so that its shadows stay deep and its ridges bright
  goldFigure: { color: 0xe3ad45, roughness: 0.3, metalness: 1, env: 1, emissive: 0x0a0500 },
  marbleWhole: { color: 0xf2ede2, roughness: 0.45, paint: (s, n) => stoneBlock(s / 2, 0xeae2d0, n), bump: 2 },
  silver: { color: 0xdfe3ea, roughness: 0.3, metalness: 1, env: 1, paint: (s, n) => metal(s / 2, 0xe2e6ec, 0.3, [160, 160, 158], n), bump: 0.4 },
  bronze: { color: 0xb87a45, roughness: 0.42, metalness: 1, env: 0.9, paint: (s, n) => metal(s / 2, 0xbd7f48, 0.4, [92, 96, 70], n), bump: 1 },
  wood: { color: 0x8a5a30, roughness: 0.7, tile: 4, paint: (s, n) => timber(s, 0x8d5d33, n), bump: 1.5 },
  cedar: { color: 0x9a4f2c, roughness: 0.65, tile: 4, paint: (s, n) => timber(s, 0x9c522e, n), bump: 1.5 },
  log: { color: 0x7a5434, roughness: 0.95, tile: 2, paint: (s, n) => timber(s, 0x7c5636, n), bump: 3 },
  linen: { color: 0xf3efe2, roughness: 0.92, tile: 1.6, paint: (s, n) => cloth(s / 2, 0xf4efe1, 40, n), bump: 1.2 },
  curtain: { color: 0x4f1d63, roughness: 0.86, emissive: 0xffffff, emissiveIntensity: 0.13 },
  bread: { color: 0xc8893f, roughness: 0.75, paint: (s, n) => crust(s / 2, n), bump: 3 },
  clay: { color: 0xa9603c, roughness: 0.85, paint: (s, n) => grains(s / 2, 0xa9603c, 0.82, 0.35, n), bump: 1.5 },
  oil: { color: 0xb38a1c, roughness: 0.15, metalness: 0.2, env: 0.6 },
  wine: { color: 0x4a1030, roughness: 0.15, metalness: 0.2, env: 0.5 },
  fire: { color: 0x331400, roughness: 1, emissive: 0xff8a1e, emissiveIntensity: 2.2 },
  ember: { color: 0x2a0d05, roughness: 1, emissive: 0xff4a0a, emissiveIntensity: 1.4, glows: true, paint: (s, n) => coals(s / 2, n), bump: 4 },
  ash: { color: 0x8d877e, roughness: 1, paint: (s, n) => grains(s / 2, 0x8d877e, 1, 0.6, n), bump: 3 },
  water: { color: 0x3d7f99, roughness: 0.08, metalness: 0.3, env: 1, tile: 4, paint: (s, n) => grains(s / 2, 0x3d7f99, 0.08, 0.12, n), bump: 0.35 },
  dark: { color: 0x14100c, roughness: 1 },
  wool: { color: 0xe9e2d0, roughness: 1, tile: 1.5, paint: (s, n) => grains(s / 2, 0xe9e2d0, 1, 0.22, n), bump: 3 },
  rope: { color: 0xb59a66, roughness: 1, paint: (s, n) => twist(s / 4, 0xb59a66, n), bump: 2 },
}

export const tileOf = (key: MatKey): number | undefined => (key === 'curtain' ? CURTAIN_WIDTH : SURFACES[key].tile)

/** How tall one repeat of the parochet's picture is on a wall of it (a drape stretches it over its own height). */
const CURTAIN_HEIGHT = 40

/**
 * Makes materials on demand, one per key (and one more per key for a hanging drape, which is two-sided and shaded in
 * its folds), and frees them with their textures.
 */
export function createMaterials(THREE: Three, opts: { roof: boolean; envMap: T.Texture | null; textureSize?: 512 | 1024 }) {
  const made = new Map<string, T.MeshStandardMaterial>()
  const textures: T.Texture[] = []
  const size = opts.textureSize ?? 512
  let env = opts.envMap
  // a roofed hall is dim: the stand-in room that the metals reflect is turned down. A picture of the hall itself is not.
  let envScale = opts.roof ? 0.55 : 1
  const reflect = (m: T.MeshStandardMaterial, strength: number) => {
    if (!env) { if (m.envMap) m.needsUpdate = true; m.envMap = null; return }
    if (!m.envMap) m.needsUpdate = true
    m.envMap = env
    m.envMapIntensity = strength * envScale
  }
  const paintings = new Map<MatKey, { map: T.CanvasTexture; data: T.CanvasTexture } | null>()
  const curtainPictures = () => {
    const seed = 71
    const colour = painted(THREE, parochet(size, size * 2, seed))
    const weave = painted(THREE, cloth(256, 0xffffff, 26, seed + 9))
    return colour && weave ? { colour, weave } : null
  }
  let curtain: ReturnType<typeof curtainPictures> | undefined
  const own = <X extends T.Texture>(t: X): X => { textures.push(t); return t }

  /** The parochet: its bands and borders over the whole cloth, and a fine weave of one amah laid over them. */
  function weaveCurtain(m: T.MeshStandardMaterial, drape: boolean) {
    if (curtain === undefined) {
      curtain = curtainPictures()
      if (curtain) for (const t of [curtain.colour.map, curtain.colour.data, curtain.weave.map, curtain.weave.data]) own(t)
    }
    if (!curtain) return
    const map = own(curtain.colour.map.clone())
    // a wall of it lies on world coordinates of ten amot by ten; a drape carries its own 0..1 up its height
    map.repeat.set(1, drape ? 1 : CURTAIN_WIDTH / CURTAIN_HEIGHT)
    const weave = own(curtain.weave.data.clone())
    weave.repeat.set(CURTAIN_WIDTH, drape ? CURTAIN_HEIGHT : CURTAIN_WIDTH)
    map.needsUpdate = true; weave.needsUpdate = true
    m.color.set(0xffffff)
    m.map = map
    m.emissiveMap = map
    m.bumpMap = weave; m.bumpScale = 1.4
    m.roughnessMap = weave; m.roughness = 0.95
    threadShade(m)
  }

  /**
   * Two things a great plate of gold needs. A lamp so near leaves a bright patch on it, so the walls take their light
   * from the rest. And the fine relief of its seams, smaller than a pixel from afar, sparkles as a net of dots: it
   * is flattened as a pixel comes to cover more of the picture, and the gloss dulled with it.
   */
  function wallShader(m: T.MeshStandardMaterial) {
    const lamp = 'getPointLightInfo( pointLight, geometryPosition, directLight );'
    m.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_begin>',
        THREE.ShaderChunk.lights_fragment_begin.replace(lamp, `${lamp} directLight.color *= 0.0;`))
        .replace('#include <normal_fragment_maps>', `#ifdef USE_BUMPMAP
  float wallFar = smoothstep( 0.005, 0.021, length( fwidth( vBumpMapUv ) ) );
  roughnessFactor = min( 1.0, roughnessFactor + 0.06 * wallFar );
#endif
${THREE.ShaderChunk.normal_fragment_maps.replace('dHdxy_fwd()', 'dHdxy_fwd() * ( 1.0 - wallFar )')}`)
    }
    m.customProgramCacheKey = () => 'temple-wall'
  }

  /** Multiplies the colour by the brightness of the single threads, so that near by one sees the weave. */
  function threadShade(m: T.MeshStandardMaterial) {
    m.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>',
        '#include <map_fragment>\n#ifdef USE_ROUGHNESSMAP\n diffuseColor.rgb *= 0.55 + 0.75 * texture2D( roughnessMap, vRoughnessMapUv ).b;\n#endif')
    }
    m.customProgramCacheKey = () => 'temple-threads'
  }

  return {
    get(key: MatKey, drape = false): T.MeshStandardMaterial {
      const id = drape ? `${key} drape` : key
      let m = made.get(id)
      if (m) return m
      const s = SURFACES[key]
      m = new THREE.MeshStandardMaterial({
        color: s.color, roughness: s.roughness, metalness: s.metalness ?? 0,
        emissive: s.emissive ?? 0x000000, emissiveIntensity: s.emissiveIntensity ?? 1,
      })
      if (drape) { m.vertexColors = true; m.side = THREE.DoubleSide }
      if (key === 'goldFigure') m.vertexColors = true
      if (key === 'goldWall') { m.vertexColors = true; wallShader(m) }
      if (key === 'curtain') weaveCurtain(m, drape)
      else if (s.paint) {
        if (!paintings.has(key)) {
          const seed = 7 + key.length * 131 + key.charCodeAt(0)
          const made2 = typeof document === 'undefined' ? null : painted(THREE, s.paint(size, seed))
          if (made2) { own(made2.map); own(made2.data) }
          paintings.set(key, made2)
        }
        const t = paintings.get(key)
        if (t) {
          m.color.set(0xffffff)
          m.map = t.map
          if (s.glows) { m.color.set(0x553322); m.emissive.set(0xffffff); m.emissiveMap = t.map }
          m.bumpMap = t.data; m.bumpScale = s.bump ?? 1
          m.roughnessMap = t.data; m.roughness = 1
          if (key === 'linen') threadShade(m)
        }
      }
      if (s.env) reflect(m, s.env)
      made.set(id, m)
      return m
    },
    /** Swaps what the metals reflect, on every material already made and to be made (a picture of the hall itself). */
    setEnv(map: T.Texture | null) {
      env = map
      envScale = 1
      for (const [id, m] of made) {
        const s = SURFACES[id.split(' ')[0] as MatKey]
        if (s.env) reflect(m, s.env)
      }
    },
    dispose() {
      for (const m of made.values()) m.dispose()
      for (const t of textures) t.dispose()
      textures.length = 0
      paintings.clear()
      curtain = undefined
      made.clear()
    },
  }
}
export type Materials = ReturnType<typeof createMaterials>

// ---------- prims to geometry ----------

/** Gold that covers more than 100 square amot, or runs longer than eight, is part of the building, not a vessel. */
export function matKey(p: Prim): MatKey {
  if (p.m === 'gold' && p.k === 'cherub') return 'goldFigure'
  if (p.m === 'marble' && p.k === 'box' && Math.max(...[0, 1, 2].map(i => p.hi[i] - p.lo[i])) < 5) return 'marbleWhole'
  if (p.m === 'gold' && p.k === 'box') {
    const s = [0, 1, 2].map(i => p.hi[i] - p.lo[i]).sort((a, b) => b - a)
    if (s[0] * s[1] > 100 || s[0] > 8) return 'goldWall'
    // a broad thin slab lying flat: a lid
    const high = p.hi[1] - p.lo[1]
    if (high <= 0.25 && high === s[2] && s[1] > 1) return 'goldFlat'
  }
  return p.m
}

const segments = (r: number) => (r < 0.15 ? 8 : r < 0.6 ? 16 : r < 3 ? 24 : 32)

/** A box smaller than this in every direction (and thicker than BEVEL_MIN) has its edges rounded, to catch the light. */
const BEVEL_MAX = 4
const BEVEL_MIN = 0.2

/** A box with rounded edges: it never grows beyond the box asked for. Indexed, like the plain one. */
function bevelBox(THREE: Three, w: number, h: number, d: number): T.BufferGeometry {
  const r = Math.min(0.07, Math.min(w, h, d) * 0.16)
  const half = [w / 2, h / 2, d / 2]
  const g = new THREE.BoxGeometry(w, h, d, 3, 3, 3)
  const pos = g.getAttribute('position'), normal = g.getAttribute('normal')
  for (let i = 0; i < pos.count; i++) {
    const p = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    const inner = [0, 1, 2].map(a => {
      const h2 = half[a]
      // the two inner grid lines of each face move out to the start of the rounding
      const at = Math.abs(p[a]) > h2 - 1e-6 ? p[a] : Math.sign(p[a]) * (h2 - r)
      return Math.max(-(h2 - r), Math.min(h2 - r, at))
    })
    const out = [0, 1, 2].map(a => (Math.abs(p[a]) > half[a] - 1e-6 ? Math.sign(p[a]) * half[a] : Math.sign(p[a]) * (half[a] - r)) - inner[a])
    const len = Math.hypot(out[0], out[1], out[2])
    if (len < 1e-9) continue
    pos.setXYZ(i, inner[0] + (out[0] / len) * r, inner[1] + (out[1] / len) * r, inner[2] + (out[2] / len) * r)
    normal.setXYZ(i, out[0] / len, out[1] / len, out[2] / len)
  }
  return g
}

/** One prim as a geometry in the scene's own coordinates, or null for a rod of no length. */
export function primGeometry(THREE: Three, p: Prim): T.BufferGeometry | null {
  if (p.k === 'drape') return drapeCloth(THREE, p)
  if (p.k === 'cherub') return mergeParts(THREE, cherubGeometries(THREE, p))
  if (p.k === 'box') {
    const size = [p.hi[0] - p.lo[0], p.hi[1] - p.lo[1], p.hi[2] - p.lo[2]]
    const bevel = Math.max(...size) < BEVEL_MAX && Math.min(...size) > BEVEL_MIN
    const g = bevel ? bevelBox(THREE, size[0], size[1], size[2]) : new THREE.BoxGeometry(size[0], size[1], size[2])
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
  const g = new THREE.SphereGeometry(1, big < 0.25 ? 12 : 24, big < 0.25 ? 8 : 16)
  g.scale(rx, ry, rz)
  g.translate(p.at[0], p.at[1], p.at[2])
  return g
}

/** Several indexed geometries (position, normal, uv) as one, so a figure of many parts is a single prim's geometry. */
function mergeParts(THREE: Three, parts: T.BufferGeometry[]): T.BufferGeometry {
  let verts = 0
  for (const g of parts) verts += g.getAttribute('position').count
  const attrs = { position: new Float32Array(verts * 3), normal: new Float32Array(verts * 3), uv: new Float32Array(verts * 2), color: new Float32Array(verts * 3) }
  const index: number[] = []
  let at = 0
  for (const g of parts) {
    for (const name of ['position', 'normal', 'uv', 'color'] as const) attrs[name].set(g.getAttribute(name).array as Float32Array, at * (name === 'uv' ? 2 : 3))
    const own = g.index!.array
    for (let i = 0; i < own.length; i++) index.push(own[i] + at)
    at += g.getAttribute('position').count
    g.dispose()
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(attrs.position, 3))
  out.setAttribute('normal', new THREE.BufferAttribute(attrs.normal, 3))
  out.setAttribute('uv', new THREE.BufferAttribute(attrs.uv, 2))
  out.setAttribute('color', new THREE.BufferAttribute(attrs.color, 3))
  out.setIndex(index)
  return out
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

/** How bright a golden wall is at a height and at a distance from the corner of its face: it fades up and aside. */
export function wallShade(y: number, fromCorner: number): number {
  const up = Math.min(1, Math.max(0, (y - 6) / 26))
  const aside = Math.min(1, Math.max(0, fromCorner / 6))
  return (1 - 0.55 * up * (2 - up)) * (0.55 + 0.45 * aside * (2 - aside))
}

/** A wall of gold, cut finely enough to carry its own fall of light in its vertex colours. */
function wallBox(THREE: Three, p: Extract<Prim, { k: 'box' }>): T.BufferGeometry {
  const size = [0, 1, 2].map(i => p.hi[i] - p.lo[i])
  const cuts = size.map(v => (v < 2 ? 1 : Math.ceil(v / 2.5)))
  const g = new THREE.BoxGeometry(size[0], size[1], size[2], cuts[0], cuts[1], cuts[2])
  g.translate((p.lo[0] + p.hi[0]) / 2, (p.lo[1] + p.hi[1]) / 2, (p.lo[2] + p.hi[2]) / 2)
  const pos = g.getAttribute('position'), normal = g.getAttribute('normal')
  const colour = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    const at = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    const n = [normal.getX(i), normal.getY(i), normal.getZ(i)]
    let corner = Infinity
    // the two level directions that lie along this face; a narrow pilaster or beam has no corners of its own
    for (const a of [0, 2]) if (Math.abs(n[a]) < 0.5 && size[a] > 8) corner = Math.min(corner, at[a] - p.lo[a], p.hi[a] - at[a])
    colour.fill(wallShade(at[1], corner), i * 3, i * 3 + 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colour, 3))
  return g
}

/** How far the hem of a hanging cloth moves in the draught, in amot. */
const SWAY = 0.045

/**
 * The prims as few meshes: one per material, and one per (group, material) for the groups a step can show or hide.
 * `animate` moves the hanging cloth to the clock `t` (seconds) and says whether there is any.
 */
export function buildPrimMeshes(THREE: Three, prims: Prim[], materials: Materials, merge: Merge): { meshes: T.Mesh[]; groups: Map<string, T.Mesh[]>; animate(t: number): boolean } {
  const buckets = new Map<string, { g: string; key: MatKey; drape: boolean; parts: T.BufferGeometry[] }>()
  const add = (g: string, key: MatKey, drape: boolean, geo: T.BufferGeometry) => {
    const id = `${g} ${key}${drape ? ' drape' : ''}`
    let b = buckets.get(id)
    if (!b) buckets.set(id, (b = { g, key, drape, parts: [] }))
    b.parts.push(geo)
  }
  for (const p of prims) {
    let geo = p.k === 'box' && matKey(p) === 'goldWall' ? wallBox(THREE, p) : primGeometry(THREE, p)
    if (!geo) continue
    if (p.k === 'drape') {
      add(p.g ?? '', p.m, true, geo)
      for (const part of drapeFittings(THREE, p)) add(p.g ?? '', 'gold', false, part)
      continue
    }
    const key = matKey(p)
    const tile = tileOf(key)
    if (tile) geo = worldUv(geo, tile)
    add(p.g ?? '', key, false, geo)
  }
  const meshes: T.Mesh[] = []
  const groups = new Map<string, T.Mesh[]>()
  const cloths: { mesh: T.Mesh; rest: Float32Array }[] = []
  for (const b of buckets.values()) {
    const merged = b.parts.length === 1 ? b.parts[0] : merge(b.parts, false)
    // should a merge ever fail, the parts are drawn one by one rather than lost
    const list = merged ? [merged] : b.parts
    if (merged && b.parts.length > 1) for (const part of b.parts) part.dispose()
    for (const geo of list) {
      const mesh = new THREE.Mesh(geo, materials.get(b.key, b.drape))
      mesh.matrixAutoUpdate = false
      meshes.push(mesh)
      if (b.drape) cloths.push({ mesh, rest: Float32Array.from(geo.getAttribute('position').array) })
      if (b.g) {
        mesh.visible = !b.g.endsWith('?')
        groups.set(b.g, [...(groups.get(b.g) ?? []), mesh])
      }
    }
  }
  const animate = (t: number): boolean => {
    for (const { mesh, rest } of cloths) {
      const pos = mesh.geometry.getAttribute('position'), uv = mesh.geometry.getAttribute('uv')
      const out = pos.array as Float32Array
      for (let i = 0; i < pos.count; i++) {
        // the rod holds the head still; the foot swings the most
        const free = 1 - uv.getY(i)
        out[i * 3 + 2] = rest[i * 3 + 2] + SWAY * free * free * (Math.sin(t * 0.7 + rest[i * 3] * 0.55) + 0.4 * Math.sin(t * 1.3 + rest[i * 3] * 1.4 + rest[i * 3 + 1] * 0.2))
      }
      pos.needsUpdate = true
    }
    return cloths.length > 0
  }
  return { meshes, groups, animate }
}
