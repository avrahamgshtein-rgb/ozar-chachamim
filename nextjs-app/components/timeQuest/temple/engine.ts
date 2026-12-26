/**
 * The 3D engine of a Temple window: builds a scene's geometry, lights, flames and figures, turns and moves the
 * eyes, plays a service's steps and tells the window where its DOM labels go. three.js is handed in by the
 * caller (loaded dynamically there); the two helpers from its examples are loaded dynamically here.
 *
 * The canvas gets `data-temple-ready="1"` after the first frame and `data-temple-stand` on every arrival.
 */
import type * as T from 'three'
import { anglesTo, clampPitch, ease, floorAt, GLIDE_SECONDS, LOOK_SECONDS, project, turn, verticalFov, type View } from './camera'
import { buildFigure, createFigureKit, type Figure } from './figures3d'
import { buildPrimMeshes, createMaterials, glowTexture, type Merge } from './materials'
import { alongPath, stateAfter, stepWalks, type ActorState, type SceneState, type Walk } from './serviceState'
import type { LabelSpot, Service, Stand, TempleEngine, TempleEngineOptions, Vec3 } from './types'

type Three = typeof import('three')

const SMOKE_PUFFS = 12, SMOKE_HEIGHT = 12, KEY_TURN = 0.12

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
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = data.roof ? 1.15 : 1

  // what the metals reflect; without it they are still lit by the lamps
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

  const materials = createMaterials(THREE, { roof: data.roof, envMap: envTarget?.texture ?? null })
  const built = buildPrimMeshes(THREE, data.prims, materials, merge)
  for (const mesh of built.meshes) { scene.add(mesh); own(mesh.geometry) }

  // ---------- textures of light and shade ----------
  const coreMap = own(glowTexture(THREE, [[0, 'rgba(255,252,225,1)'], [0.35, 'rgba(255,196,80,0.95)'], [1, 'rgba(255,90,0,0)']]))
  const haloMap = own(glowTexture(THREE, [[0, 'rgba(255,170,70,0.55)'], [0.35, 'rgba(255,130,30,0.18)'], [1, 'rgba(255,90,0,0)']]))
  const shadeMap = own(glowTexture(THREE, [[0, 'rgba(255,255,255,0.9)'], [0.6, 'rgba(255,255,255,0.55)'], [1, 'rgba(255,255,255,0)']]))
  const smokeMap = own(glowTexture(THREE, [[0, 'rgba(235,230,222,0.9)'], [0.55, 'rgba(200,195,188,0.45)'], [1, 'rgba(180,175,170,0)']]))

  // ---------- light and air ----------
  let sky: T.Mesh | null = null
  let sun: T.Sprite | null = null
  if (data.roof) {
    scene.background = new THREE.Color(0x0d0904)
    scene.fog = new THREE.Fog(0x140d04, 30, 130)
    scene.add(new THREE.HemisphereLight(0xb08a58, 0x241708, 1.15))
    // the shaft from the door in the east (+z)
    const door = new THREE.DirectionalLight(0xffdca0, 0.9)
    door.position.set(6, 26, 80)
    scene.add(door)
  } else {
    const horizon = 0xf3dfbd
    scene.background = new THREE.Color(horizon)
    scene.fog = new THREE.Fog(horizon, 140, 700)
    scene.add(new THREE.HemisphereLight(0xcfe2ff, 0xb59566, 1.25))
    // the morning sun, east-south-east: +z is east, -x is south
    const morning = new THREE.DirectionalLight(0xffe2b0, 2.3)
    morning.position.set(-45, 55, 100)
    // real shadows in the open courts: the altar, the ramp and the people stand on the ground and not on a picture
    if (renderer.shadowMap) {
      renderer.shadowMap.enabled = true
      renderer.shadowMap.type = THREE.PCFShadowMap
      const cx = (data.size.lo[0] + data.size.hi[0]) / 2, cz = (data.size.lo[2] + data.size.hi[2]) / 2
      const reach = Math.min(110, Math.max(30, Math.hypot(data.size.hi[0] - data.size.lo[0], data.size.hi[2] - data.size.lo[2]) / 2))
      // high enough that the court's own walls do not lay the whole floor in shade
      morning.position.set(cx - 70, 190, cz + 110)
      morning.target.position.set(cx, 0, cz)
      scene.add(morning.target)
      morning.castShadow = true
      morning.shadow.mapSize.set(2048, 2048)
      const cam = morning.shadow.camera
      cam.left = -reach; cam.right = reach; cam.top = reach; cam.bottom = -reach; cam.near = 1; cam.far = 520
      cam.updateProjectionMatrix()
      morning.shadow.bias = -0.0006
      morning.shadow.normalBias = 0.06
      for (const mesh of built.meshes) { mesh.castShadow = true; mesh.receiveShadow = true }
    }
    scene.add(morning)

    const dome = own(new THREE.SphereGeometry(900, 24, 16))
    const pos = dome.getAttribute('position')
    const low = new THREE.Color(horizon), high = new THREE.Color(0x5d92cf), mix = new THREE.Color()
    const colours = new Float32Array(pos.count * 3)
    for (let i = 0; i < pos.count; i++) {
      mix.copy(low).lerp(high, Math.min(1, Math.max(0, pos.getY(i) / 520)))
      colours[i * 3] = mix.r; colours[i * 3 + 1] = mix.g; colours[i * 3 + 2] = mix.b
    }
    dome.setAttribute('color', new THREE.BufferAttribute(colours, 3))
    sky = new THREE.Mesh(dome, own(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false })))
    sky.renderOrder = -2
    scene.add(sky)
    sun = new THREE.Sprite(own(new THREE.SpriteMaterial({ map: haloMap, color: 0xfff0c8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true })))
    sun.scale.set(420, 420, 1)
    sun.renderOrder = -1
    scene.add(sun)
  }

  // ---------- flames ----------
  // four flickering rhythms shared by all the flames
  const sprite = (map: T.Texture | null) => own(new THREE.SpriteMaterial({ map, color: 0xffffff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }))
  const coreMats = [0, 1, 2, 3].map(() => sprite(coreMap))
  const haloMats = [0, 1, 2, 3].map(() => sprite(haloMap))
  let lamps = 0
  const flames = data.flames.map((f, i) => {
    const core = new THREE.Sprite(coreMats[i % 4]), halo = new THREE.Sprite(haloMats[i % 4])
    core.position.set(f.at[0], f.at[1] + f.size * 0.45, f.at[2])
    halo.position.copy(core.position)
    core.scale.set(f.size * 0.75, f.size * 1.2, 1)
    halo.scale.set(f.size * 3.6, f.size * 3.6, 1)
    scene.add(halo, core)
    let lamp: T.PointLight | null = null
    const power = 30 + 40 * Math.min(f.size, 5)
    if (f.light && lamps < 3) {
      lamps++
      lamp = new THREE.PointLight(0xffa040, power, 60, 1.6)
      lamp.position.set(f.at[0], f.at[1] + f.size, f.at[2])
      scene.add(lamp)
    }
    return { f, core, halo, lamp, power, on: !f.off }
  })

  // ---------- smoke ----------
  interface Plume { at: Vec3; on: boolean; puffs: { s: T.Sprite; m: T.SpriteMaterial }[] }
  const plumes = new Map<string, Plume>()
  const placePuffs = (p: Plume, time: number) => {
    for (let i = 0; i < p.puffs.length; i++) {
      const { s, m } = p.puffs[i]
      const t = (time / 7 + i / SMOKE_PUFFS) % 1
      s.position.set(p.at[0] + Math.sin(i * 2.4 + t * 3) * 0.7 * t, p.at[1] + t * SMOKE_HEIGHT, p.at[2] + Math.cos(i * 1.7 + t * 2) * 0.7 * t)
      s.scale.setScalar(0.8 + t * 3)
      m.opacity = 0.55 * Math.min(1, t * 6) * (1 - t)
    }
  }
  const setSmoke = (points: Vec3[]) => {
    for (const p of plumes.values()) p.on = false
    for (const at of points) {
      const key = at.join(',')
      let p = plumes.get(key)
      if (!p) {
        p = { at, on: true, puffs: [] }
        for (let i = 0; i < SMOKE_PUFFS; i++) {
          const m = own(new THREE.SpriteMaterial({ map: smokeMap, color: data.roof ? 0xb7ab9c : 0xd6d2cc, depthWrite: false, transparent: true, opacity: 0 }))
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
    if (!data.roof) {
      figure.root.traverse(o => {
        const mesh = o as T.Mesh
        if (mesh.isMesh && !(mesh.material as T.Material).transparent) mesh.castShadow = true
      })
    }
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
    if (merged) scene.add(new THREE.Mesh(own(merged), own(new THREE.MeshBasicMaterial({ map: shadeMap, color: 0x000000, transparent: true, opacity: shadeMap ? 0.45 : 0.15, depthWrite: false }))))
    for (const d of discs) d.dispose()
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
  let vx = 0, vy = 0 // the head's leftover turn, radians a second
  let width = 0, height = 0

  interface Glide { from: Vec3; to: Vec3; yaw: number; dyaw: number; pitch: number; toPitch: number; t: number; seconds: number; walk: boolean; arrive: string | null; done: Promise<void>; resolve(): void }
  let glide: Glide | null = null

  const showRings = () => {
    const to = stands.get(stand)?.to ?? []
    for (const [id, ring] of rings) ring.visible = to.includes(id)
  }

  const arrived = (id: string) => {
    stand = id
    showRings()
    canvas.dataset.templeStand = id
    opts.onStand(id)
  }

  const poseEyes = (g: Glide, k: number) => {
    const e = ease(k)
    for (let i = 0; i < 3; i++) eye[i] = g.from[i] + (g.to[i] - g.from[i]) * e
    if (g.walk && k < 1) eye[1] += Math.abs(Math.sin(k * Math.PI * 3)) * 0.07
    yaw = g.yaw + g.dyaw * e
    pitch = g.pitch + (g.toPitch - g.pitch) * e
  }

  const endGlide = () => {
    const g = glide
    if (!g) return
    glide = null
    poseEyes(g, 1)
    dirty = labelsDirty = true
    if (g.arrive) arrived(g.arrive)
    g.resolve()
  }

  const startGlide = (to: Vec3, look: Vec3, seconds: number, walk: boolean, arrive: string | null): Promise<void> => {
    // a walk under way is taken to its end first, so no promise is left hanging
    endGlide()
    vx = vy = 0
    const a = anglesTo(to, look)
    let resolve!: () => void
    const done = new Promise<void>(r => { resolve = r })
    glide = { from: [...eye], to: [...to], yaw, dyaw: turn(yaw, a.yaw), pitch, toPitch: a.pitch, t: 0, seconds, walk, arrive, done, resolve }
    dirty = labelsDirty = true
    if (calm) endGlide()
    return done
  }

  // ---------- services ----------
  let shown: SceneState = stateAfter(data, null, -1)
  interface Playing { after: SceneState; walks: (Walk & { at: Vec3; dir: Vec3 })[]; t: number; seconds: number; resolve(): void }
  let playing: Playing | null = null

  const placeFigure = (figure: Figure, a: ActorState) => {
    figure.root.position.set(a.at[0], a.at[1], a.at[2])
    const dx = a.look[0] - a.at[0], dz = a.look[2] - a.at[2]
    if (Math.hypot(dx, dz) > 1e-6) figure.root.rotation.y = Math.atan2(dx, dz)
    figure.root.visible = !a.hidden
    figure.bob(0)
    figure.setPose(a.pose, a.carry)
  }

  const apply = (state: SceneState) => {
    shown = state
    for (const [id, figure] of figures) placeFigure(figure, state.actors[id])
    flames.forEach((fl, i) => {
      fl.on = state.flameOn[i]
      fl.core.visible = fl.halo.visible = fl.on
      if (fl.lamp) fl.lamp.intensity = fl.on ? fl.power : 0
    })
    for (const [g, meshes] of built.groups) for (const mesh of meshes) mesh.visible = state.groups[g]
    setSmoke(state.smoke)
    dirty = true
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
    if (glide && !glide.arrive) { const g = glide; glide = null; g.resolve() }
  }
  const onDown = (e: PointerEvent) => {
    if (e.button !== 0 || drag) return
    takeOver()
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp }
    try { canvas.setPointerCapture(e.pointerId) } catch { /* the pointer is already gone */ }
    canvas.focus?.({ preventScroll: true })
  }
  const onMove = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id || glide) return
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y
    const seconds = Math.max(0.008, (e.timeStamp - drag.at) / 1000)
    drag.x = e.clientX; drag.y = e.clientY; drag.at = e.timeStamp
    const ax = dx * perPixel(), ay = dy * perPixel()
    look(ax, ay)
    if (!calm) { vx = ax / seconds; vy = ay / seconds }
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
    if (!glide) look(k[0], k[1])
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

  // ---------- size ----------
  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight
    if (!(w > 0 && h > 0) || (w === width && h === height)) return
    width = w; height = h
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.fov = verticalFov(w / h)
    camera.updateProjectionMatrix()
    dirty = labelsDirty = true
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
  let raf = 0, last = 0, clock = 0

  const step = (now: number) => {
    const dt = last ? Math.min(0.25, Math.max(0, (now - last) / 1000)) : 0
    const busy = !!(glide || playing || (!drag && (vx || vy)))
    const ambient = !calm && (flames.some(f => f.on) || shown.smoke.length > 0 || (stands.get(stand)?.to.length ?? 0) > 0)
    if (ready && !dirty && !busy && !ambient) { last = now; return }
    // about thirty frames a second when only the flames move
    if (ready && !dirty && !busy && now - last < 31) return
    last = now
    if (!width || !height) { resize(); if (!width || !height) return }
    if (!calm) clock += dt

    if (glide) {
      glide.t += dt
      if (glide.t >= glide.seconds) endGlide()
      else { poseEyes(glide, glide.t / glide.seconds); labelsDirty = true }
    } else if (!drag && (vx || vy)) {
      look(vx * dt, vy * dt)
      const decay = Math.exp(-6 * dt)
      vx *= decay; vy *= decay
      if (Math.abs(vx) + Math.abs(vy) < 0.02) vx = vy = 0
    }

    if (playing) {
      playing.t += dt
      for (const w of playing.walks) {
        const figure = figures.get(w.actor)
        if (!figure) continue
        const k = Math.min(1, playing.t / w.seconds)
        alongPath(w.path, w.length * k, w.at, w.dir)
        figure.root.position.set(w.at[0], w.at[1], w.at[2])
        if (Math.hypot(w.dir[0], w.dir[2]) > 1e-6) figure.root.rotation.y = Math.atan2(w.dir[0], w.dir[2])
        figure.bob(k < 1 ? Math.abs(Math.sin(playing.t * 7.5)) * 0.09 : 0)
      }
      if (playing.t >= playing.seconds) endStep()
    }

    if (!calm) {
      for (let i = 0; i < 4; i++) {
        const k = 0.86 + 0.09 * Math.sin(clock * 11 + i * 1.9) + 0.05 * Math.sin(clock * 23 + i * 4.1)
        coreMats[i].opacity = k
        haloMats[i].opacity = k * k
      }
      for (let i = 0; i < flames.length; i++) {
        const fl = flames[i]
        if (!fl.on) continue
        const k = 1 + 0.08 * Math.sin(clock * 9 + i * 2.7) + 0.05 * Math.sin(clock * 17 + i)
        fl.core.scale.set(fl.f.size * 0.75, fl.f.size * 1.2 * k, 1)
        if (fl.lamp) fl.lamp.intensity = fl.power * (0.9 + 0.1 * k * Math.sin(clock * 7 + i))
      }
      for (const p of plumes.values()) if (p.on) placePuffs(p, clock)
      const pulse = 1 + 0.12 * Math.sin(clock * 3)
      for (const ring of rings.values()) ring.scale.set(pulse, 1, pulse)
      ringMat.opacity = 0.65 + 0.25 * Math.sin(clock * 3)
    }

    camera.position.set(eye[0], eye[1], eye[2])
    camera.rotation.set(pitch, yaw, 0)
    sky?.position.copy(camera.position)
    sun?.position.set(eye[0] - 320, eye[1] + 240, eye[2] + 640)
    renderer.render(scene, camera)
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
      dirty = true
      raf = requestAnimationFrame(tick)
    }
  }

  apply(shown)
  showRings()
  resize()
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
      glide?.resolve(); glide = null
      cancelStep()
      kit.dispose()
      materials.dispose()
      for (const o of owned) o.dispose()
      envTarget?.dispose()
      scene.clear()
      delete canvas.dataset.templeReady
      delete canvas.dataset.templeStand
      renderer.dispose()
      // hand the graphics context back once the canvas has left the page (a canvas still there may be used again)
      setTimeout(() => { if (!canvas.isConnected) renderer.forceContextLoss() }, 0)
    },

    goTo(id) {
      const s = stands.get(id)
      if (!s || disposed) return Promise.resolve()
      const same = id === stand && !glide
      return startGlide(eyeOf(s), s.look, same ? LOOK_SECONDS : GLIDE_SECONDS, !same, id)
    },
    currentStand: () => stand,

    lookAt(p) {
      if (disposed) return Promise.resolve()
      // asked while walking: arrive facing this instead
      if (glide?.arrive) {
        const a = anglesTo(glide.to, p)
        glide.dyaw = turn(glide.yaw, a.yaw)
        glide.toPitch = a.pitch
        return glide.done
      }
      return startGlide(eye, p, LOOK_SECONDS, false, null)
    },

    setServiceState(service: Service | null, index: number) {
      if (disposed) return
      cancelStep()
      apply(stateAfter(data, service, index))
    },

    playStep(service, index) {
      if (disposed || !service.steps[index]) return Promise.resolve()
      cancelStep()
      const before = stateAfter(data, service, index - 1)
      const after = stateAfter(data, service, index)
      const { walks, seconds } = stepWalks(data, service, index)
      if (calm || !walks.length) { apply(after); return Promise.resolve() }
      // while the step plays: whoever appears is seen from the start, and empty hands take up what they will carry
      for (const m of service.steps[index].moves) {
        const a = before.actors[m.actor]
        if (!a) continue
        if (m.hidden === false) a.hidden = false
        if (m.carry && a.carry === 'none') a.carry = m.carry
      }
      for (const w of walks) before.actors[w.actor].pose = 'stand'
      apply(before)
      return new Promise<void>(resolve => {
        playing = { after, walks: walks.map(w => ({ ...w, at: [...w.path[0]], dir: [0, 0, 0] })), t: 0, seconds, resolve }
      })
    },

    setCalm(value) {
      calm = value
      if (calm) {
        vx = vy = 0
        endGlide()
        endStep()
        // the flames and the markers rest where they are drawn
        for (const m of [...coreMats, ...haloMats]) m.opacity = 1
        for (const ring of rings.values()) ring.scale.set(1, 1, 1)
        ringMat.opacity = 0.8
        for (const fl of flames) {
          fl.core.scale.set(fl.f.size * 0.75, fl.f.size * 1.2, 1)
          if (fl.lamp) fl.lamp.intensity = fl.on ? fl.power : 0
        }
      }
      dirty = labelsDirty = true
    },
  }
}
