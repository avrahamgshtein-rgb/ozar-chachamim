/**
 * The 3D engine of a Temple window: builds a scene's geometry, lights, flames and figures, turns and moves the
 * eyes, plays a service's steps and tells the window where its DOM labels go. three.js is handed in by the
 * caller (loaded dynamically there); the two helpers from its examples are loaded dynamically here.
 *
 * The canvas gets `data-temple-ready="1"` after the first frame and `data-temple-stand` on every arrival.
 */
import type * as T from 'three'
import { anglesTo, clampPitch, crossing, floorAt, glideEase, planGlide, primBounds, project, turn, verticalFov, type GlidePlan, type Pose6, type Velocity, type View } from './camera'
import { buildFigure, createFigureKit, type Figure } from './figures3d'
import { buildPrimMeshes, canvasTexture, createMaterials, glowTexture, type Merge } from './materials'
import { createPost, type Post } from './post'
import { createGovernor, startTier, tierSettings, type Tier } from './quality'
import { roundedPath, stateAfter, stepWalks, WALK_RAMP_SECONDS, type ActorState, type SceneState, type Walk } from './serviceState'
import type { LabelSpot, Service, Stand, TempleEngine, TempleEngineOptions, Vec3 } from './types'

type Three = typeof import('three')

/** What the Heichal's wall colour is multiplied by (linear). */
const HEICHAL_GOLD: [number, number, number] = [0.88, 0.82, 0.66]
const HAZE_PUFFS = 72, HAZE_FILL_SECONDS = 5, HAZE_CLEAR_SECONDS = 9
const SMOKE_PUFFS = 20, SMOKE_HEIGHT = 14, SMOKE_SECONDS = 13
/** The eyes in the child's hand: the turn of one arrow press, how fast a flick may spin and how soon it stops. */
const KEY_TURN = 0.16, SPIN_MAX = 1.6, FRICTION = 3.5
/** How fast a turned figure swings round, and how long easing may take before a step is over anyway. */
const BODY_TURN = 3, SETTLE_SECONDS = 3
const REFLECT_EXPOSURE = 2.2

export async function createTempleEngine(THREE: Three, opts: TempleEngineOptions): Promise<TempleEngine> {
  const { canvas, scene: data } = opts
  const [{ mergeGeometries }, { RoomEnvironment }] = await Promise.all([
    import('three/examples/jsm/utils/BufferGeometryUtils.js'),
    import('three/examples/jsm/environments/RoomEnvironment.js'),
  ])
  const merge = mergeGeometries as unknown as Merge

  let renderer: T.WebGLRenderer
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  } catch {
    throw new Error('no-webgl')
  }
  const touch = typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0
  const memory = typeof navigator !== 'undefined' ? (navigator as { deviceMemory?: number }).deviceMemory : undefined
  const governor = createGovernor(startTier({ width: canvas.clientWidth || 1280, touch, memory }))
  let settings = tierSettings(governor.tier)
  const pixelRatio = () => Math.min(window.devicePixelRatio || 1, settings.pixelRatio)
  canvas.dataset.templeQuality = governor.tier
  renderer.setPixelRatio(pixelRatio())
  renderer.outputColorSpace = THREE.SRGBColorSpace
  // Neutral keeps the gold golden, the linen white and the colours of the curtain as woven; ACES bleaches them
  renderer.toneMapping = data.roof ? THREE.NeutralToneMapping : THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = data.roof ? 1.0 : 0.9

  // what the metals reflect until the hall itself has been photographed, and if it cannot be
  let envTarget: T.WebGLRenderTarget | null = null
  try {
    const pmrem = new THREE.PMREMGenerator(renderer)
    const room = new RoomEnvironment()
    envTarget = pmrem.fromScene(room as unknown as T.Scene, 0.04)
    ;(room as unknown as { dispose?(): void }).dispose?.()
    pmrem.dispose()
  } catch (error) {
    console.warn('temple: no reflections', error)
  }

  let calm = opts.calm
  let disposed = false
  const owned: { dispose(): void }[] = []
  const own = <X extends { dispose(): void } | null>(x: X): X => { if (x) owned.push(x); return x }

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 2500)
  camera.rotation.order = 'YXZ'

  const materials = createMaterials(THREE, { roof: data.roof, envMap: envTarget?.texture ?? null, textureSize: settings.textureSize })
  const built = buildPrimMeshes(THREE, data.prims, materials, merge)
  // the Heichal is the better lit of the two golden rooms, and its walls washed to the colour of plaster: they are
  // given a deeper gold
  if (data.id === 'heichal') materials.get('goldWall').color.multiply(new THREE.Color().setRGB(...HEICHAL_GOLD))
  for (const mesh of built.meshes) { scene.add(mesh); own(mesh.geometry) }
  const hasCloth = built.animate?.(0) ?? false

  // the middle of the room as the eyes know it: where reflections are photographed and lamps are pulled towards
  const first = data.stands.find(s => s.id === data.start) ?? data.stands[0]
  const heart: Vec3 = [first.at[0], floorAt(data.prims, first.at[0], first.at[1]) + 8, (first.at[1] + first.look[2]) / 2]
  /** The lights that throw shadows, which a slower device turns off. */
  const shadowLights: (T.DirectionalLight | T.SpotLight)[] = []
  const shade = (light: T.DirectionalLight | T.SpotLight, radius: number) => {
    if (!renderer.shadowMap) return
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    light.castShadow = settings.shadowMap > 0
    if (settings.shadowMap) light.shadow.mapSize.set(settings.shadowMap, settings.shadowMap)
    light.shadow.radius = radius
    shadowLights.push(light)
    for (const mesh of built.meshes) { mesh.castShadow = true; mesh.receiveShadow = true }
  }

  // ---------- textures of light and shade ----------
  const coreMap = own(glowTexture(THREE, [[0, 'rgba(255,252,225,1)'], [0.35, 'rgba(255,196,80,0.95)'], [1, 'rgba(255,90,0,0)']]))
  const haloMap = own(glowTexture(THREE, [[0, 'rgba(255,170,70,0.3)'], [0.4, 'rgba(255,130,30,0.1)'], [1, 'rgba(255,90,0,0)']]))
  const shadeMap = own(glowTexture(THREE, [[0, 'rgba(255,255,255,0.9)'], [0.6, 'rgba(255,255,255,0.55)'], [1, 'rgba(255,255,255,0)']]))
  const smokeMap = own(glowTexture(THREE, [[0, 'rgba(235,230,222,0.75)'], [0.45, 'rgba(210,204,196,0.4)'], [1, 'rgba(190,185,180,0)']]))

  // ---------- light and air ----------
  let sky: T.Mesh | null = null
  let sun: T.Sprite | null = null
  /** The light that comes with the looker, a little to one side, so that what is seen has a lit half and a shaded one. */
  let fill: T.DirectionalLight | null = null
  if (data.roof) {
    scene.background = new THREE.Color(0x0d0904)
    scene.fog = new THREE.Fog(0x140d04, 40, 150)
    // artistic licence: a broad, soft, warm fill with no shadow, so that every floor and the white linen are seen
    scene.add(new THREE.HemisphereLight(0xfff7ee, 0xa89070, 1.3))
    const above = new THREE.DirectionalLight(0xfff6ea, 0.4)
    above.position.set(0, 1, 0)
    fill = new THREE.DirectionalLight(0xfffaf4, 1.45)
    scene.add(above, fill)
    // the light of the door in the east (+z), and one soft lamp of it that throws the shadows
    const door = new THREE.DirectionalLight(0xffdca0, 0.35)
    door.position.set(6, 26, 80)
    scene.add(door)
    const floor = floorAt(data.prims, heart[0], heart[2])
    const lx = first.at[0] + 4, lz = first.at[1] + (first.look[2] - first.at[1]) * 0.15
    let ceiling = data.size.hi[1]
    for (const p of data.prims) {
      if (p.k !== 'box' || p.g || lx < p.lo[0] || lx > p.hi[0] || lz < p.lo[2] || lz > p.hi[2]) continue
      if (p.lo[1] > floor + data.eye + 3) ceiling = Math.min(ceiling, p.lo[1])
    }
    const shaft = new THREE.SpotLight(0xffe4bc, 2, 0, 1.15, 0.85, 0)
    shaft.position.set(lx, floor + Math.min(26, Math.max(6, (ceiling - floor) * 0.66)), lz)
    shaft.target.position.set(first.look[0] - 2, floor, first.look[2] + 6)
    shaft.shadow.camera.near = 2
    shaft.shadow.camera.far = 160
    shaft.shadow.bias = -0.0004
    shaft.shadow.normalBias = 0.05
    scene.add(shaft, shaft.target)
    shade(shaft, 5)
  } else {
    const horizon = 0xefe0c4
    scene.background = new THREE.Color(horizon)
    scene.fog = new THREE.Fog(horizon, 110, 640)
    scene.add(new THREE.HemisphereLight(0xc4dcff, 0xa88a60, 0.95))
    // the morning sun, east-south-east: +z is east, -x is south
    const morning = new THREE.DirectionalLight(0xffd9a0, 2.3)
    morning.position.set(-45, 55, 100)
    // real shadows in the open courts: the altar, the ramp and the people stand on the ground and not on a picture
    if (renderer.shadowMap) {
      const cx = (data.size.lo[0] + data.size.hi[0]) / 2, cz = (data.size.lo[2] + data.size.hi[2]) / 2
      const reach = Math.min(110, Math.max(30, Math.hypot(data.size.hi[0] - data.size.lo[0], data.size.hi[2] - data.size.lo[2]) / 2))
      // high enough that the court's own walls do not lay the whole floor in shade
      morning.position.set(cx - 100, 140, cz + 90)
      morning.target.position.set(cx, 0, cz)
      scene.add(morning.target)
      const cam = morning.shadow.camera
      cam.left = -reach; cam.right = reach; cam.top = reach; cam.bottom = -reach; cam.near = 1; cam.far = 520
      cam.updateProjectionMatrix()
      morning.shadow.bias = -0.0006
      morning.shadow.normalBias = 0.06
      shade(morning, 4)
    }
    scene.add(morning)

    const dome = own(new THREE.SphereGeometry(900, 24, 32))
    const pos = dome.getAttribute('position')
    // warm at the horizon, pale above it, deeper blue overhead
    const stops: [number, T.Color][] = [[0, new THREE.Color(horizon)], [60, new THREE.Color(0xd5ded9)], [200, new THREE.Color(0x9dbfdc)], [480, new THREE.Color(0x689bd2)], [900, new THREE.Color(0x4a7cbd)]]
    const mix = new THREE.Color()
    const colours = new Float32Array(pos.count * 3)
    for (let i = 0; i < pos.count; i++) {
      const y = Math.max(0, pos.getY(i))
      let n = 1
      while (n < stops.length - 1 && y > stops[n][0]) n++
      mix.copy(stops[n - 1][1]).lerp(stops[n][1], Math.min(1, (y - stops[n - 1][0]) / (stops[n][0] - stops[n - 1][0])))
      colours[i * 3] = mix.r; colours[i * 3 + 1] = mix.g; colours[i * 3 + 2] = mix.b
    }
    dome.setAttribute('color', new THREE.BufferAttribute(colours, 3))
    sky = new THREE.Mesh(dome, own(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false })))
    sky.renderOrder = -2
    scene.add(sky)
  }

  // ---------- flames ----------
  // a flame: a teardrop with a dark blue root, an orange body and a pale heart
  const flameMap = own(canvasTexture(THREE, 64, 128, g => {
    const drop = (w: number, tip: number, base: number) => {
      g.beginPath()
      g.moveTo(32, tip)
      g.bezierCurveTo(32 + w * 0.35, tip + (base - tip) * 0.35, 32 + w, base - (base - tip) * 0.4, 32 + w * 0.75, base - w * 0.55)
      g.bezierCurveTo(32 + w * 0.55, base + w * 0.05, 32 - w * 0.55, base + w * 0.05, 32 - w * 0.75, base - w * 0.55)
      g.bezierCurveTo(32 - w, base - (base - tip) * 0.4, 32 - w * 0.35, tip + (base - tip) * 0.35, 32, tip)
      g.fill()
    }
    const paint = (stops: [number, string][]) => {
      const grad = g.createLinearGradient(0, 0, 0, 128)
      for (const [at, colour] of stops) grad.addColorStop(at, colour)
      g.fillStyle = grad
    }
    paint([[0, 'rgba(255,120,20,0.25)'], [0.45, 'rgba(255,135,25,0.85)'], [0.78, 'rgba(255,150,40,0.95)'], [0.9, 'rgba(90,70,160,0.9)'], [1, 'rgba(20,20,80,0.7)']])
    drop(24, 3, 122)
    paint([[0.2, 'rgba(255,200,70,0.4)'], [0.55, 'rgba(255,212,100,1)'], [0.82, 'rgba(255,185,80,0.9)'], [0.92, 'rgba(70,90,190,0.6)']])
    drop(17, 30, 117)
    paint([[0.4, 'rgba(255,245,205,0.2)'], [0.68, 'rgba(255,250,230,1)'], [0.86, 'rgba(255,235,180,0.8)']])
    drop(9, 55, 108)
  }, false))
  // four flickering rhythms shared by all the flames
  const sprite = (map: T.Texture | null, blending: T.Blending) => own(new THREE.SpriteMaterial({ map, color: 0xffffff, blending, depthWrite: false, transparent: true, fog: false }))
  const coreMats = [0, 1, 2, 3].map(() => sprite(flameMap, THREE.NormalBlending))
  const haloMats = [0, 1, 2, 3].map(() => sprite(haloMap, THREE.AdditiveBlending))
  for (const m of coreMats) m.toneMapped = false
  let lamps = 0
  const flames = data.flames.map((f, i) => {
    const core = new THREE.Sprite(coreMats[i % 4]), halo = new THREE.Sprite(haloMats[i % 4])
    core.position.set(f.at[0], f.at[1] + f.size * 0.45, f.at[2])
    halo.position.copy(core.position)
    core.scale.set(f.size * 0.82, f.size * 1.75, 1)
    halo.scale.set(f.size * 2.6, f.size * 2.6, 1)
    scene.add(halo, core)
    let lamp: T.PointLight | null = null
    // gentle, and in a room pulled away from the wall it stands by, so that no white spot is burnt into the gold
    const power = data.roof ? 1.5 + 3 * Math.min(f.size, 5) : 8 + 10 * Math.min(f.size, 5)
    if (f.light && lamps < 3) {
      lamps++
      lamp = new THREE.PointLight(0xffbd78, power, 60, 1.7)
      const pull = data.roof ? 0.65 : 0
      lamp.position.set(f.at[0] + (heart[0] - f.at[0]) * pull, f.at[1] + f.size + (data.roof ? 2 : 0), f.at[2] + (data.roof ? 1.2 : 0))
      scene.add(lamp)
    }
    return { f, core, halo, lamp, power, on: !f.off }
  })

  // ---------- smoke ----------
  interface Plume { at: Vec3; on: boolean; phase: number; puffs: { s: T.Sprite; m: T.SpriteMaterial }[] }
  const plumes = new Map<string, Plume>()
  const placePuffs = (p: Plume, time: number) => {
    for (let i = 0; i < p.puffs.length; i++) {
      const { s, m } = p.puffs[i]
      const t = (time / SMOKE_SECONDS + i / SMOKE_PUFFS + p.phase) % 1
      // thick and narrow where it starts, spreading and thinning as it climbs and slows
      const spread = 0.25 + 2.6 * t * t
      s.position.set(p.at[0] + Math.sin(i * 2.4 + p.phase * 6 + t * 3) * spread, p.at[1] + Math.pow(t, 0.85) * SMOKE_HEIGHT, p.at[2] + Math.cos(i * 1.7 + p.phase * 4 + t * 2) * spread)
      s.scale.setScalar(0.7 + t * 5.4)
      m.rotation = i * 1.3 + t * (i % 2 ? 0.9 : -0.9)
      m.opacity = 0.6 * Math.min(1, t * 7) * Math.pow(1 - t, 1.3)
    }
  }
  // four censers' worth of smoke in one room fills it: a soft body of large puffs around the plumes, never past a
  // wall or a curtain
  interface Haze { lo: Vec3; hi: Vec3; puffs: { s: T.Sprite; m: T.SpriteMaterial; at: Vec3; size: number }[] }
  let haze: Haze | null = null
  let hazeOn = false, hazeFull = 0
  const hazeBox = (points: Vec3[]): { lo: Vec3; hi: Vec3 } => {
    const mid = [0, 1, 2].map(i => points.reduce((sum, q) => sum + q[i], 0) / points.length) as Vec3
    const lo: Vec3 = [Math.min(...points.map(q => q[0])) - 9, Math.min(...points.map(q => q[1])), Math.min(...points.map(q => q[2])) - 9]
    const hi: Vec3 = [Math.max(...points.map(q => q[0])) + 9, lo[1] + 15, Math.max(...points.map(q => q[2])) + 9]
    for (const p of data.prims) {
      if (p.k !== 'drape' && !(p.k === 'box' && p.hi[1] - p.lo[1] > 15)) continue
      for (const axis of [0, 2] as const) {
        const other = axis === 0 ? 2 : 0
        if (mid[other] < p.lo[other] || mid[other] > p.hi[other]) continue
        if (p.hi[axis] <= mid[axis]) lo[axis] = Math.max(lo[axis], p.hi[axis])
        else if (p.lo[axis] >= mid[axis]) hi[axis] = Math.min(hi[axis], p.lo[axis])
      }
    }
    return { lo, hi }
  }
  const makeHaze = (points: Vec3[]): Haze => {
    const { lo, hi } = hazeBox(points)
    const puffs: Haze['puffs'] = []
    for (let i = 0; i < HAZE_PUFFS; i++) {
      const m = own(new THREE.SpriteMaterial({ map: smokeMap, color: 0xd6cbbb, depthWrite: false, transparent: true, opacity: 0 }))
      const s = new THREE.Sprite(m)
      scene.add(s)
      // spread evenly and without chance (the golden ratios), thicker towards the floor
      const u = (i * 0.618) % 1, v = (i * 0.755) % 1, w = (i * 0.5698 + 0.13) % 1
      const size = 6 + 3 * ((i * 0.337) % 1)
      const pad = Math.min(size * 0.3, (hi[0] - lo[0]) / 4, (hi[2] - lo[2]) / 4)
      puffs.push({ s, m, size, at: [lo[0] + pad + u * (hi[0] - lo[0] - 2 * pad), lo[1] + 1.5 + Math.pow(v, 1.4) * (hi[1] - lo[1] - 3), lo[2] + pad + w * (hi[2] - lo[2] - 2 * pad)] })
    }
    return { lo, hi, puffs }
  }
  const placeHaze = (time: number) => {
    if (!haze) return
    for (let i = 0; i < haze.puffs.length; i++) {
      const { s, m, at, size } = haze.puffs[i]
      // the low puffs come first, as smoke that rises and spreads
      const k = Math.min(1, Math.max(0, hazeFull * 1.6 - (at[1] - haze.lo[1]) / 25))
      s.visible = k > 0
      s.position.set(at[0] + 0.8 * Math.sin(time * 0.23 + i), at[1] + 0.4 * Math.sin(time * 0.17 + i * 2.1) - (1 - k) * 2, at[2] + 0.8 * Math.cos(time * 0.19 + i * 1.3))
      s.scale.setScalar(size * (0.6 + 0.4 * k))
      m.rotation = i + time * (i % 2 ? 0.05 : -0.05)
      // a puff right before the eyes would be a blank wall: it thins as one comes near
      const near = Math.hypot(at[0] - eye[0], at[1] - eye[1], at[2] - eye[2])
      m.opacity = 0.26 * k * Math.min(1, Math.max(0, (near - 3) / 8))
    }
  }
  const setSmoke = (points: Vec3[]) => {
    hazeOn = points.length >= 4
    if (hazeOn && !haze) haze = makeHaze(points)
    if (calm) hazeFull = hazeOn ? 1 : 0
    placeHaze(clock)
    for (const p of plumes.values()) p.on = false
    for (const at of points) {
      const key = at.join(',')
      let p = plumes.get(key)
      if (!p) {
        p = { at, on: true, phase: (plumes.size * 0.37) % 1, puffs: [] }
        for (let i = 0; i < SMOKE_PUFFS; i++) {
          const m = own(new THREE.SpriteMaterial({ map: smokeMap, color: data.roof ? 0xc4b9aa : 0xd6d2cc, depthWrite: false, transparent: true, opacity: 0 }))
          const s = new THREE.Sprite(m)
          scene.add(s)
          p.puffs.push({ s, m })
        }
        plumes.set(key, p)
      }
      p.on = true
    }
    for (const p of plumes.values()) {
      for (const q of p.puffs) q.s.visible = p.on
      if (p.on) placePuffs(p, clock)
    }
  }

  // ---------- figures, shade, stand markers ----------
  const kit = createFigureKit(THREE, merge, { glow: coreMap, shadow: shadeMap })
  const figures = new Map<string, Figure>()
  for (const a of data.actors) {
    const figure = buildFigure(THREE, a.kind, kit)
    figures.set(a.id, figure)
    figure.root.traverse(o => {
      const mesh = o as T.Mesh
      if (mesh.isMesh && !(mesh.material as T.Material).transparent) mesh.castShadow = mesh.receiveShadow = true
    })
    scene.add(figure.root)
  }

  // a soft disc under whatever small thing stands on the floor, all of them one mesh
  const discs: T.BufferGeometry[] = []
  for (const p of data.prims) {
    if (p.g || discs.length >= 60) continue
    let x = 0, z = 0, base = 0, r = 0
    if (p.k === 'cyl') { x = p.at[0]; z = p.at[2]; base = p.at[1]; r = p.h > 0.4 && p.r < 5 ? p.r * 1.5 : 0 }
    else if (p.k === 'box') {
      const w = p.hi[0] - p.lo[0], d = p.hi[2] - p.lo[2]
      x = p.lo[0] + w / 2; z = p.lo[2] + d / 2; base = p.lo[1]
      r = w < 8 && d < 8 && p.hi[1] - p.lo[1] > 0.8 ? Math.hypot(w, d) * 0.65 : 0
    }
    if (r <= 0 || Math.abs(base - floorAt(data.prims, x, z)) > 0.1) continue
    discs.push(new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2).translate(x, base + 0.03, z))
  }
  if (discs.length) {
    const merged = merge(discs, false)
    if (merged) scene.add(new THREE.Mesh(own(merged), own(new THREE.MeshBasicMaterial({ map: shadeMap, color: 0x000000, transparent: true, opacity: shadeMap ? (shadowLights.length ? 0.3 : 0.45) : 0.15, depthWrite: false }))))
    for (const d of discs) d.dispose()
  }

  if (sky) {
    sun = new THREE.Sprite(own(new THREE.SpriteMaterial({ map: haloMap, color: 0xfff0c8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true })))
    sun.scale.set(420, 420, 1)
    sun.renderOrder = -1
    scene.add(sun)
  }

  const ringGeo = own(new THREE.RingGeometry(0.55, 0.85, 32).rotateX(-Math.PI / 2))
  const ringMat = own(new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false }))
  const stands = new Map<string, Stand>(data.stands.map(s => [s.id, s]))
  const eyeOf = (s: Stand): Vec3 => [s.at[0], floorAt(data.prims, s.at[0], s.at[1]) + data.eye + (s.lift ?? 0), s.at[1]]
  const rings = new Map(data.stands.map(s => {
    const ring = new THREE.Mesh(ringGeo, ringMat)
    ring.position.set(s.at[0], floorAt(data.prims, s.at[0], s.at[1]) + 0.07, s.at[1])
    scene.add(ring)
    return [s.id, ring]
  }))

  // ---------- the eyes ----------
  const startStand = stands.get(data.start) ?? data.stands[0]
  let stand = startStand.id
  const eye: Vec3 = eyeOf(startStand)
  let { yaw, pitch } = anglesTo(eye, startStand.look)
  // the turn still owed to the child's hand or to a key, and the spin a flick leaves behind
  let oweX = 0, oweY = 0, oweRate = 18, vx = 0, vy = 0
  let width = 0, height = 0

  interface Glide { plan: GlidePlan; t: number; walk: boolean; arrive: string | null; done: Promise<void>; waiting: (() => void)[] }
  let glide: Glide | null = null
  const pose: Pose6 = { eye: [0, 0, 0], yaw: 0, pitch: 0 }

  // ---------- walls taken down for a view from outside ----------
  const cutBoxes = new Map<string, { lo: Vec3; hi: Vec3 }[]>()
  for (const p of data.prims) {
    if (!p.g) continue
    const list = cutBoxes.get(p.g)
    if (list) list.push(primBounds(p))
    else cutBoxes.set(p.g, [primBounds(p)])
  }
  const cutOf = (id: string) => new Set(stands.get(id)?.cut ?? [])
  const cutNow = cutOf(stand)
  /** Groups to take down (or put back) at a time of the glide under way. */
  let cutPlan: { g: string; at: number; on: boolean }[] = []

  const showGroups = () => {
    for (const [g, meshes] of built.groups) {
      const visible = shown.groups[g] !== false && !cutNow.has(g)
      for (const mesh of meshes) mesh.visible = visible
    }
    dirty = true
  }
  const setCut = (ids: Set<string>) => {
    cutPlan = []
    cutNow.clear()
    for (const g of ids) cutNow.add(g)
    showGroups()
  }
  const planCut = (g: Glide, id: string) => {
    const next = cutOf(id)
    cutPlan = []
    for (const name of new Set([...cutNow, ...next])) {
      if (cutNow.has(name) === next.has(name)) continue
      const on = next.has(name)
      const at = crossing(g.plan, cutBoxes.get(name) ?? [])
      cutPlan.push({ g: name, on, at: at ? (on ? at[0] : at[1]) : 0.5 })
    }
  }

  let serving = false
  const showRings = () => {
    const to = stands.get(stand)?.to ?? []
    // while a service is shown a ring on the floor would look like one of its vessels
    for (const [id, ring] of rings) ring.visible = !serving && to.includes(id)
  }

  const arrived = (id: string) => {
    stand = id
    showRings()
    setCut(cutOf(id))
    canvas.dataset.templeStand = id
    opts.onStand(id)
  }

  const poseEyes = (g: Glide, k: number) => {
    g.plan.at(k, pose)
    eye[0] = pose.eye[0]; eye[1] = pose.eye[1]; eye[2] = pose.eye[2]
    yaw = pose.yaw
    pitch = clampPitch(pose.pitch)
    let changed = false
    for (let i = cutPlan.length - 1; i >= 0; i--) {
      const c = cutPlan[i]
      if (k < c.at) continue
      if (c.on) cutNow.add(c.g)
      else cutNow.delete(c.g)
      cutPlan.splice(i, 1)
      changed = true
    }
    if (changed) showGroups()
  }

  const release = (waiting: (() => void)[]) => { for (const resolve of waiting) resolve() }

  const endGlide = () => {
    const g = glide
    if (!g) return
    glide = null
    poseEyes(g, 1)
    dirty = labelsDirty = true
    if (g.arrive) arrived(g.arrive)
    release(g.waiting)
  }

  /** How fast the eyes are moving in the glide under way, so that a new one can take over without a jolt. */
  const speed = (g: Glide): Velocity | null => {
    const h = 0.01, k = Math.min(1 - h, g.t / g.plan.seconds)
    const a: Pose6 = { eye: [0, 0, 0], yaw: 0, pitch: 0 }, b: Pose6 = { eye: [0, 0, 0], yaw: 0, pitch: 0 }
    g.plan.at(k, a); g.plan.at(k + h, b)
    const per = h * g.plan.seconds
    const cap = (v: number, max: number) => Math.max(-max, Math.min(max, v))
    return {
      eye: [0, 1, 2].map(i => cap((b.eye[i] - a.eye[i]) / per, 5)) as Vec3,
      yaw: cap((b.yaw - a.yaw) / per, 1.3), pitch: cap((b.pitch - a.pitch) / per, 1),
    }
  }

  const startGlide = (to: Vec3, look: Vec3, walk: boolean, arrive: string | null): Promise<void> => {
    // one under way is left where it is, and whoever waited for it waits for this one, so no promise hangs
    const old = glide
    const carried = old && !calm ? speed(old) : null
    glide = null
    oweX = oweY = vx = vy = 0
    const plan = planGlide({ eye, yaw, pitch }, to, anglesTo(to, look), walk, carried)
    let resolve!: () => void
    const done = new Promise<void>(r => { resolve = r })
    glide = { plan, t: 0, walk, arrive, done, waiting: [...(old?.waiting ?? []), resolve] }
    if (arrive) planCut(glide, arrive)
    dirty = labelsDirty = true
    if (calm) endGlide()
    return done
  }

  // ---------- services ----------
  let shown: SceneState = stateAfter(data, null, -1)
  interface Walker extends Walk { at: Vec3; dir: Vec3; out?: boolean }
  interface Playing { after: SceneState; walks: Walker[]; t: number; seconds: number; settling: number | null; resolve(): void }
  let playing: Playing | null = null
  /** Where each turning figure is turning to. */
  const headings = new Map<string, number>()

  const headingOf = (a: ActorState): number | null => {
    const dx = a.look[0] - a.at[0], dz = a.look[2] - a.at[2]
    return Math.hypot(dx, dz) > 1e-6 ? Math.atan2(dx, dz) : null
  }

  const placeFigure = (id: string, figure: Figure, a: ActorState, instant: boolean) => {
    figure.root.position.set(a.at[0], a.at[1], a.at[2])
    const to = headingOf(a)
    headings.delete(id)
    if (to !== null) {
      if (instant) figure.root.rotation.y = to
      else headings.set(id, to)
    }
    figure.root.visible = !a.hidden
    figure.walk(null)
    figure.setPose(a.pose, a.carry, instant)
  }

  /** Put the scene in a state: at once, or with the figures easing into it. */
  const apply = (state: SceneState, instant = true) => {
    shown = state
    for (const [id, figure] of figures) placeFigure(id, figure, state.actors[id], instant)
    flames.forEach((fl, i) => {
      fl.on = state.flameOn[i]
      fl.core.visible = fl.halo.visible = fl.on
      if (fl.lamp) fl.lamp.intensity = fl.on ? fl.power : 0
    })
    showGroups()
    setSmoke(state.smoke)
    dirty = true
  }

  /** Turn and ease the figures by `dt`; true while any of them is still moving. */
  const easeFigures = (dt: number): boolean => {
    let moving = false
    for (const [id, figure] of figures) {
      const to = headings.get(id)
      if (to !== undefined) {
        const d = turn(figure.root.rotation.y, to)
        if (Math.abs(d) < 0.01) { figure.root.rotation.y = to; headings.delete(id) }
        else {
          const by = d * (1 - Math.exp(-6 * dt))
          figure.root.rotation.y += Math.max(-BODY_TURN * dt, Math.min(BODY_TURN * dt, by))
          moving = true
        }
      }
      if (figure.update(dt)) moving = true
    }
    return moving
  }

  const endStep = () => {
    const p = playing
    if (!p) return
    playing = null
    apply(p.after)
    p.resolve()
  }

  /** Drop a step under way without applying its end. */
  const cancelStep = () => {
    const p = playing
    playing = null
    p?.resolve()
  }

  /** One frame of a step: first the walks, then everyone easing into how the step leaves him. */
  const advanceStep = (p: Playing, dt: number) => {
    p.t += dt
    if (p.settling === null) {
      for (const w of p.walks) {
        const figure = figures.get(w.actor)
        if (!figure) continue
        if (p.t < w.after) continue
        // one who waited takes up his walking stance only as he sets out
        if (w.after > 0 && !w.out) { w.out = true; figure.setPose('stand', p.after.actors[w.actor].carry, false) }
        const k = Math.min(1, (p.t - w.after) / w.seconds)
        const distance = w.length * glideEase(k, WALK_RAMP_SECONDS / w.seconds)
        roundedPath(w.path, w.length, distance, w.at, w.dir)
        figure.root.position.set(w.at[0], w.at[1], w.at[2])
        if (Math.hypot(w.dir[0], w.dir[2]) > 1e-6) {
          // walking backwards he keeps his face to the Holy of Holies, which is west (-z), stepping aside as needed
          if (k < 1) headings.set(w.actor, w.back ? Math.PI : Math.atan2(w.dir[0], w.dir[2]))
        }
        // the phase of a walk backwards runs down
        figure.walk(k < 1 ? (w.back ? w.length - distance : distance) : null)
      }
      easeFigures(dt)
      if (p.t >= p.seconds) {
        p.settling = 0
        apply(p.after, false)
      }
      return
    }
    p.settling += dt
    const moving = easeFigures(dt)
    if (!moving || p.settling > SETTLE_SECONDS) {
      playing = null
      apply(p.after)
      p.resolve()
    }
  }

  // ---------- pointer and keys ----------
  let drag: { id: number; x: number; y: number; at: number } | null = null

  const look = (dyaw: number, dpitch: number) => {
    yaw += dyaw
    pitch = clampPitch(pitch + dpitch)
    dirty = labelsDirty = true
  }
  // dragging takes hold of the world, so the head turns against the finger
  const perPixel = () => (camera.fov * Math.PI / 180) / Math.max(1, height)

  const takeOver = () => {
    vx = vy = 0
    // the child's own hand wins over a turn of the eyes that is still playing
    if (glide && !glide.arrive) { const g = glide; glide = null; release(g.waiting) }
  }
  const onDown = (e: PointerEvent) => {
    if (e.button !== 0 || drag) return
    takeOver()
    oweX = oweY = 0
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp }
    try { canvas.setPointerCapture(e.pointerId) } catch { /* the pointer is already gone */ }
    canvas.focus?.({ preventScroll: true })
  }
  const onMove = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y
    const seconds = Math.max(0.008, (e.timeStamp - drag.at) / 1000)
    drag.x = e.clientX; drag.y = e.clientY; drag.at = e.timeStamp
    // during a walk the finger is followed (so nothing jumps after it) but the walk keeps the eyes
    if (glide) return
    const ax = dx * perPixel(), ay = dy * perPixel()
    if (calm) { look(ax, ay); return }
    oweX += ax; oweY += ay; oweRate = 18
    const cap = (v: number) => Math.max(-SPIN_MAX, Math.min(SPIN_MAX, v))
    vx = cap(vx * 0.5 + (ax / seconds) * 0.5)
    vy = cap(vy * 0.5 + (ay / seconds) * 0.5)
    dirty = true
  }
  const onUp = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return
    // a finger that rested before lifting leaves no spin behind
    if (e.type !== 'pointerup' || e.timeStamp - drag.at > 90) vx = vy = 0
    drag = null
  }
  const KEYS: Record<string, [number, number]> = { ArrowLeft: [KEY_TURN, 0], ArrowRight: [-KEY_TURN, 0], ArrowUp: [0, KEY_TURN], ArrowDown: [0, -KEY_TURN] }
  const onKey = (e: KeyboardEvent) => {
    const k = KEYS[e.key]
    if (!k || e.altKey || e.ctrlKey || e.metaKey) return
    e.preventDefault()
    takeOver()
    if (glide) return
    if (calm) { look(k[0], k[1]); return }
    // a held key piles up, but never far ahead of what is seen
    const cap = (v: number) => Math.max(-0.5, Math.min(0.5, v))
    oweX = cap(oweX + k[0]); oweY = cap(oweY + k[1]); oweRate = 7
    dirty = true
  }
  canvas.style.touchAction = 'none'
  canvas.style.display = 'block'
  if (!canvas.style.width) canvas.style.width = '100%'
  if (!canvas.style.height) canvas.style.height = '100%'
  if (!canvas.hasAttribute('tabindex')) canvas.tabIndex = 0
  canvas.addEventListener('pointerdown', onDown)
  canvas.addEventListener('pointermove', onMove)
  canvas.addEventListener('pointerup', onUp)
  canvas.addEventListener('pointercancel', onUp)
  canvas.addEventListener('keydown', onKey)

  // ---------- the finishing, and stepping down where it is too slow ----------
  let post: Post | null = null
  if (settings.post) {
    try {
      post = await createPost(THREE, renderer, scene, camera, data.roof)
    } catch (error) {
      console.warn('temple: no post effects', error)
    }
  }

  // ---------- size ----------
  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight
    if (!(w > 0 && h > 0) || (w === width && h === height)) return
    width = w; height = h
    renderer.setSize(w, h, false)
    post?.setSize(w, h, pixelRatio())
    camera.aspect = w / h
    camera.fov = verticalFov(w / h)
    camera.updateProjectionMatrix()
    dirty = labelsDirty = true
  }

  const stepDown = (tier: Tier) => {
    settings = tierSettings(tier)
    canvas.dataset.templeQuality = tier
    renderer.setPixelRatio(pixelRatio())
    renderer.setSize(width, height, false)
    if (!settings.post) { post?.dispose(); post = null }
    post?.setSize(width, height, pixelRatio())
    for (const light of shadowLights) {
      light.castShadow = settings.shadowMap > 0
      if (settings.shadowMap) light.shadow.mapSize.set(settings.shadowMap, settings.shadowMap)
      light.shadow.map?.dispose()
      light.shadow.map = null
    }
    dirty = true
  }

  // ---------- labels ----------
  const view: View = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, vfov: 60, w: 0, h: 0 }
  const point = { x: 0, y: 0, visible: false }
  const spotAt: Vec3 = [0, 0, 0]
  const emitLabels = () => {
    view.x = eye[0]; view.y = eye[1]; view.z = eye[2]; view.yaw = yaw; view.pitch = pitch
    view.vfov = camera.fov; view.w = width; view.h = height
    const moving = !!glide?.arrive
    // new objects each time: the window keeps them in its state
    const spots: LabelSpot[] = []
    const add = (id: string, kind: LabelSpot['kind'], at: Vec3) => {
      project(view, at, point)
      spots.push({ id, kind, x: point.x, y: point.y, visible: point.visible && !moving })
    }
    for (const t of data.things) add(t.id, 'thing', t.at)
    for (const id of stands.get(stand)?.to ?? []) {
      const ring = rings.get(id)
      if (!ring) continue
      spotAt[0] = ring.position.x; spotAt[1] = ring.position.y; spotAt[2] = ring.position.z
      add(id, 'stand', spotAt)
    }
    opts.onLabels(spots)
  }

  // ---------- the loop ----------
  let dirty = true, labelsDirty = true, ready = false
  let raf = 0, last = 0, clock = 0, since = 0, full = false

  const step = (now: number) => {
    const dt = last ? Math.min(0.25, Math.max(0, (now - last) / 1000)) : 0
    const busy = !!(glide || playing || oweX || oweY || (!drag && (vx || vy)))
    const ambient = !calm && (hasCloth || flames.some(f => f.on) || shown.smoke.length > 0 || hazeFull > 0 || (stands.get(stand)?.to.length ?? 0) > 0)
    const measuring = ready && ambient && governor.measuring(since)
    if (ready && !dirty && !busy && !ambient) { last = now; full = false; return }
    // about thirty frames a second when only the flames and the cloth move
    if (ready && !dirty && !busy && !measuring && now - last < 31) return
    // the time between two frames drawn one right after the other says how fast the device is
    if (full && (busy || measuring)) {
      const lower = governor.sample(now - last, since)
      if (lower) stepDown(lower)
    }
    full = ready && (busy || measuring)
    last = now
    if (!width || !height) { resize(); if (!width || !height) return }
    if (ready) since += dt
    if (!calm) clock += dt

    if (glide) {
      glide.t += dt
      if (glide.t >= glide.plan.seconds) endGlide()
      else { poseEyes(glide, glide.t / glide.plan.seconds); labelsDirty = true }
    } else {
      if (oweX || oweY) {
        const part = 1 - Math.exp(-oweRate * dt)
        let ax = oweX * part, ay = oweY * part
        oweX -= ax; oweY -= ay
        if (Math.abs(oweX) + Math.abs(oweY) < 0.002) { ax += oweX; ay += oweY; oweX = oweY = 0 }
        look(ax, ay)
      }
      if (!drag && (vx || vy)) {
        look(vx * dt, vy * dt)
        const decay = Math.exp(-FRICTION * dt)
        vx *= decay; vy *= decay
        if (Math.abs(vx) + Math.abs(vy) < 0.03) vx = vy = 0
      }
    }

    if (playing) advanceStep(playing, dt)

    if (!calm) {
      built.animate?.(clock)
      for (let i = 0; i < 4; i++) {
        const k = 0.94 + 0.04 * Math.sin(clock * 4.3 + i * 1.9) + 0.02 * Math.sin(clock * 7.9 + i * 4.1)
        coreMats[i].opacity = k
        haloMats[i].opacity = k * k
        coreMats[i].rotation = 0.04 * Math.sin(clock * 2.3 + i * 2.2)
      }
      for (let i = 0; i < flames.length; i++) {
        const fl = flames[i]
        if (!fl.on) continue
        const k = 1 + 0.05 * Math.sin(clock * 5 + i * 2.7) + 0.03 * Math.sin(clock * 9 + i)
        fl.core.scale.set(fl.f.size * 0.82, fl.f.size * 1.75 * k, 1)
        if (fl.lamp) fl.lamp.intensity = fl.power * (0.96 + 0.04 * k * Math.sin(clock * 3.5 + i))
      }
      for (const p of plumes.values()) if (p.on) placePuffs(p, clock)
      if (haze && (hazeOn || hazeFull > 0)) {
        hazeFull = Math.min(1, Math.max(0, hazeFull + dt / (hazeOn ? HAZE_FILL_SECONDS : -HAZE_CLEAR_SECONDS)))
        placeHaze(clock)
      }
      const pulse = 1 + 0.08 * Math.sin(clock * 2)
      for (const ring of rings.values()) ring.scale.set(pulse, 1, pulse)
      ringMat.opacity = 0.65 + 0.2 * Math.sin(clock * 2)
    }

    camera.position.set(eye[0], eye[1], eye[2])
    camera.rotation.set(pitch, yaw, 0)
    fill?.position.set(Math.sin(yaw + 0.6), 0.55, Math.cos(yaw + 0.6))
    sky?.position.copy(camera.position)
    sun?.position.set(eye[0] - 320, eye[1] + 240, eye[2] + 640)
    if (post) post.render()
    else renderer.render(scene, camera)
    dirty = false
    if (!ready) {
      ready = true
      canvas.dataset.templeReady = '1'
      canvas.dataset.templeStand = stand
    }
    if (labelsDirty) { labelsDirty = false; emitLabels() }
  }

  const tick = (now: number) => {
    raf = 0
    if (disposed) return
    raf = requestAnimationFrame(tick)
    step(now)
  }
  const onVisibility = () => {
    if (document.hidden) {
      if (raf) cancelAnimationFrame(raf)
      raf = 0
    } else if (!raf && !disposed) {
      last = 0
      full = false
      dirty = true
      raf = requestAnimationFrame(tick)
    }
  }

  apply(shown)
  showRings()
  resize()

  // ---------- the hall reflected in its own gold ----------
  let hallEnv: T.WebGLRenderTarget | null = null
  if (data.roof) {
    // the people and the markers move, so they are left out of the picture
    const hide = [...[...figures.values()].map(f => f.root), ...rings.values()].filter(o => o.visible)
    for (const o of hide) o.visible = false
    // a camera's longer exposure: the hall is dim, and what the gold mirrors is taken brighter than it looks
    const lights: T.Light[] = []
    scene.traverse(o => { if ((o as T.Light).isLight) lights.push(o as T.Light) })
    for (const l of lights) l.intensity *= REFLECT_EXPOSURE
    // soft bright windows that exist only in this picture: they give the gold its pale highlights
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(3, 2.85, 2.5), side: THREE.DoubleSide, fog: false })
    const pane = new THREE.PlaneGeometry(4.5, 11)
    const panes = [[-6, 7, 5], [6, 3, -7], [-4, 12, -10], [7, 10, 9]].map(([x, y, z]) => {
      const m = new THREE.Mesh(pane, glow)
      m.position.set(heart[0] + x, heart[1] + y, heart[2] + z)
      m.lookAt(heart[0], heart[1], heart[2])
      scene.add(m)
      return m
    })
    try {
      const pmrem = new THREE.PMREMGenerator(renderer)
      hallEnv = pmrem.fromScene(scene, 0.035, 0.2, 300, { position: new THREE.Vector3(...heart) })
      pmrem.dispose()
      materials.setEnv(hallEnv.texture)
    } catch (error) {
      console.warn('temple: no reflections of the hall', error)
    }
    for (const l of lights) l.intensity /= REFLECT_EXPOSURE
    scene.remove(...panes)
    pane.dispose(); glow.dispose()
    for (const o of hide) o.visible = true
  }

  const observer = new ResizeObserver(() => resize())
  observer.observe(canvas.parentElement ?? canvas)
  document.addEventListener('visibilitychange', onVisibility)
  if (!document.hidden) raf = requestAnimationFrame(tick)

  return {
    dispose() {
      if (disposed) return
      disposed = true
      if (raf) cancelAnimationFrame(raf)
      observer.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('pointercancel', onUp)
      canvas.removeEventListener('keydown', onKey)
      const g = glide
      glide = null
      if (g) release(g.waiting)
      cancelStep()
      post?.dispose()
      post = null
      for (const light of shadowLights) light.dispose()
      kit.dispose()
      materials.dispose()
      for (const o of owned) o.dispose()
      envTarget?.dispose()
      hallEnv?.dispose()
      scene.clear()
      delete canvas.dataset.templeReady
      delete canvas.dataset.templeStand
      delete canvas.dataset.templeQuality
      renderer.dispose()
      // hand the graphics context back once the canvas has left the page (a canvas still there may be used again)
      setTimeout(() => { if (!canvas.isConnected) renderer.forceContextLoss() }, 0)
    },

    goTo(id) {
      const s = stands.get(id)
      if (!s || disposed) return Promise.resolve()
      const same = id === stand && !glide
      return startGlide(eyeOf(s), s.look, !same, id)
    },
    currentStand: () => stand,

    lookAt(p) {
      if (disposed) return Promise.resolve()
      // asked while walking: arrive facing this instead
      if (glide?.arrive) {
        const s = stands.get(glide.arrive)!
        glide.plan.retarget(anglesTo(eyeOf(s), p), glide.t / glide.plan.seconds)
        return glide.done
      }
      return startGlide(eye, p, false, null)
    },

    setServiceState(service: Service | null, index: number) {
      if (disposed) return
      cancelStep()
      serving = !!service
      showRings()
      apply(stateAfter(data, service, index))
    },

    playStep(service, index) {
      if (disposed || !service.steps[index]) return Promise.resolve()
      cancelStep()
      serving = true
      showRings()
      const before = stateAfter(data, service, index - 1)
      const after = stateAfter(data, service, index)
      const { walks, seconds } = stepWalks(data, service, index)
      if (calm) { apply(after); return Promise.resolve() }
      apply(before)
      // while the step plays: whoever appears is seen from the start, and empty hands take up what they will carry
      for (const m of service.steps[index].moves) {
        const a = before.actors[m.actor]
        const figure = figures.get(m.actor)
        if (!a || !figure) continue
        if (m.hidden === false) a.hidden = false
        if (m.carry && a.carry === 'none') a.carry = m.carry
        if (walks.some(w => w.actor === m.actor && !w.after)) a.pose = 'stand'
        figure.root.visible = !a.hidden
        figure.setPose(a.pose, a.carry, false)
      }
      return new Promise<void>(resolve => {
        const walkers = walks.map(w => ({ ...w, at: [...w.path[0]] as Vec3, dir: [0, 0, 0] as Vec3 }))
        playing = { after, walks: walkers, t: 0, seconds, settling: null, resolve }
        // with nobody walking there is only the easing into the step's end
        if (!walks.length) {
          playing.settling = 0
          apply(after, false)
        }
      })
    },

    setCalm(value) {
      calm = value
      if (calm) {
        oweX = oweY = vx = vy = 0
        endGlide()
        endStep()
        // the flames and the markers rest where they are drawn
        for (const m of coreMats) { m.opacity = 1; m.rotation = 0 }
        for (const m of haloMats) m.opacity = 1
        for (const ring of rings.values()) ring.scale.set(1, 1, 1)
        ringMat.opacity = 0.8
        for (const fl of flames) {
          fl.core.scale.set(fl.f.size * 0.82, fl.f.size * 1.75, 1)
          if (fl.lamp) fl.lamp.intensity = fl.on ? fl.power : 0
        }
      }
      dirty = labelsDirty = true
    },
  }
}
