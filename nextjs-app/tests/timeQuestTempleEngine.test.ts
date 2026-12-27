/**
 * The Temple engine without a graphics card: the camera's arithmetic, what a service leaves behind after each
 * step, the geometry three.js builds from the prims, a whole run of the engine with a stand-in renderer and a
 * hand-turned animation frame, and the rule that nothing here loads three.js at top level.
 */
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { anglesTo, clampPitch, ease, floorAt, PITCH_MAX, PITCH_MIN, project, turn, verticalFov } from '../components/timeQuest/temple/camera'
import { MAX_STEP_SECONDS, stateAfter, stepWalks, WALK_SPEED } from '../components/timeQuest/temple/serviceState'
import { createTempleEngine } from '../components/timeQuest/temple/engine'
import type { Carry, LabelSpot, Mat, Pose, TempleScene, Vec3 } from '../components/timeQuest/temple/types'

const DEG = Math.PI / 180
const near = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`)
const quote = { text: 'מילים לבדיקה', ref: 'משנה, בדיקה', src: 'x' }

const scene: TempleScene = {
  id: 'heichal', title: 'בדיקה', blurb: 'בדיקה', access: 'view', entry: { id: 'entry', title: 'איור', quotes: [quote] },
  roof: true, size: { lo: [-20, 0, -40], hi: [20, 40, 10] }, eye: 2.5,
  prims: [
    { k: 'box', lo: [-10, -1, -40], hi: [10, 0, 6], m: 'pave' },
    { k: 'box', lo: [-11, 0, -40], hi: [-10, 40, 0], m: 'gold' },
    { k: 'box', lo: [2, 0, -30], hi: [3, 1.5, -29], m: 'gold' },
    { k: 'cyl', at: [-7, 0, -30], r: 0.5, h: 3, m: 'gold', rTop: 0.1 },
    { k: 'rod', a: [-7, 1, -30], b: [-6, 3, -30], r: 0.08, m: 'gold' },
    { k: 'ball', at: [-6, 3, -30], r: [0.2, 0.1, 0.2], m: 'gold' },
    { k: 'box', lo: [0, 1.5, -30], hi: [1, 2, -29], m: 'ember', g: 'coals?' },
    { k: 'box', lo: [4, 0, -30], hi: [5, 1, -29], m: 'log', g: 'logs' },
  ],
  flames: [
    { at: [-7, 3, -30], size: 0.4, light: true, group: 'menorah' },
    { at: [-6, 3, -30], size: 0.4, group: 'menorah', off: true },
  ],
  things: [{ id: 'menorah', label: 'מנורה', at: [-7, 3, -30], card: 'entry' }],
  stands: [
    { id: 'door', at: [0, 3], look: [0, 3, -40], label: 'פתח', to: ['mid'] },
    { id: 'mid', at: [0, -14], look: [0, 3, -40], label: 'אמצע', to: ['door'] },
  ],
  start: 'door',
  actors: [
    { id: 'priest', kind: 'priest', at: [0, 0, 5], look: [0, 2, -10], hidden: true },
    { id: 'levite', kind: 'levite', at: [3, 0, -10], look: [0, 2, -10] },
    { id: 'elder', kind: 'elder', at: [5, 0, -10], look: [0, 2, -10], pose: 'sit' },
    { id: 'lamb', kind: 'lamb', at: [-3, 0, -10], look: [0, 2, -10] },
  ],
  services: [{
    id: 's', title: 'סדר',
    steps: [
      { id: 'in', title: 'נכנס', quote, look: [0, 2, -20], moves: [{ actor: 'priest', hidden: false, carry: 'kuz', via: [[0, 0, -3]], to: [-4, 0, -3], pose: 'reach' }], fx: [{ k: 'group', g: 'coals?', on: true }, { k: 'smoke', at: [0, 2, -29], on: true }] },
      { id: 'far', title: 'הולך', quote, look: [0, 2, -20], moves: [{ actor: 'priest', to: [-4, 0, -39] }, { actor: 'lamb', to: [-3, 0, -18] }], fx: [{ k: 'flames', group: 'menorah', on: true }, { k: 'smoke', at: [0, 2, -29], on: false }] },
      { id: 'out', title: 'יוצא', quote, look: [0, 2, -20], moves: [{ actor: 'priest', to: [0, 0, 5], hidden: true, carry: 'none', pose: 'stand' }] },
    ],
  }],
  cards: {}, quiz: [],
}
const service = scene.services[0]

test('field of view: at least 75 degrees across a narrow canvas, capped up and down', () => {
  near(verticalFov(16 / 9), 60)
  const portrait = verticalFov(0.75)
  near(2 * Math.atan(Math.tan(portrait * DEG / 2) * 0.75) / DEG, 75, 1e-4)
  assert.equal(verticalFov(0.4), 95)
  assert.equal(verticalFov(0), 60)
  assert.equal(verticalFov(NaN), 60)
})

test('angles: the eyes face the point they are given, and the pitch is clamped', () => {
  near(anglesTo([0, 2.5, 0], [0, 2.5, -10]).yaw, 0)
  near(anglesTo([0, 2.5, 0], [10, 2.5, 0]).yaw, -Math.PI / 2) // north is on the right of one who looks west
  near(anglesTo([0, 2.5, 0], [-10, 2.5, 0]).yaw, Math.PI / 2)
  near(anglesTo([0, 0, 0], [0, 10, -10]).pitch, 45 * DEG)
  near(anglesTo([0, 0, 0], [0, 100, -1]).pitch, PITCH_MAX)
  near(anglesTo([0, 100, 0], [0, 0, -1]).pitch, PITCH_MIN)
  near(clampPitch(3), 65 * DEG)
  near(clampPitch(-3), -50 * DEG)
  near(turn(170 * DEG, -170 * DEG), 20 * DEG)
})

test('easing ends where it should', () => {
  assert.equal(ease(0), 0)
  assert.equal(ease(1), 1)
  assert.equal(ease(-1), 0)
  assert.equal(ease(2), 1)
  near(ease(0.5), 0.5)
})

test('projection: the point looked at is in the middle; behind is not visible', () => {
  const eye: Vec3 = [1, 2.5, 3], target: Vec3 = [-4, 6, -12]
  const view = { x: eye[0], y: eye[1], z: eye[2], ...anglesTo(eye, target), vfov: 60, w: 800, h: 600 }
  const out = { x: 0, y: 0, visible: false }
  project(view, target, out)
  near(out.x, 400, 1e-4); near(out.y, 300, 1e-4); assert.ok(out.visible)
  assert.equal(project(view, [6, -1, 18], out).visible, false)
  const straight = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, vfov: 60, w: 800, h: 600 }
  assert.ok(project(straight, [1, 0, -10], out).x > 400, 'north is right of centre')
  assert.ok(project(straight, [0, 1, -10], out).y < 300, 'up is above centre')
  assert.equal(project(straight, [100, 0, -10], out).visible, false)
})

test('the floor under a stand: a raised pavement lifts the eyes, a wall or a lintel does not', () => {
  near(floorAt(scene.prims, 0, 3), 0)
  near(floorAt([{ k: 'box', lo: [-5, 0, -5], hi: [5, 2.5, 5], m: 'pave' }], 0, 0), 2.5)
  near(floorAt([{ k: 'box', lo: [-5, 20, -5], hi: [5, 22, 5], m: 'stone' }], 0, 0), 0)
  near(floorAt([{ k: 'box', lo: [-5, 0, -5], hi: [5, 40, 5], m: 'stone' }], 0, 0), 0)
})

test('the state before any step is the scene as written', () => {
  const s = stateAfter(scene, null, -1)
  assert.deepEqual(s.actors.priest, { at: [0, 0, 5], look: [0, 2, -10], pose: 'stand', carry: 'none', hidden: true })
  assert.equal(s.actors.elder.pose, 'sit')
  assert.deepEqual(s.flameOn, [true, false])
  assert.deepEqual(s.groups, { 'coals?': false, logs: true })
  assert.deepEqual(s.smoke, [])
  assert.deepEqual(stateAfter(scene, service, -1), s)
})

test('the state after each step adds up, and the data is not changed', () => {
  const before = JSON.stringify(scene)
  const one = stateAfter(scene, service, 0)
  assert.deepEqual(one.actors.priest.at, [-4, 0, -3])
  assert.equal(one.actors.priest.carry, 'kuz')
  assert.equal(one.actors.priest.pose, 'reach')
  assert.equal(one.actors.priest.hidden, false)
  assert.ok(one.actors.priest.look[0] < -4, 'faces onwards after walking south')
  assert.equal(one.groups['coals?'], true)
  assert.equal(one.smoke.length, 1)
  const two = stateAfter(scene, service, 1)
  assert.equal(two.actors.priest.carry, 'kuz', 'what is held stays in the hands')
  assert.deepEqual(two.flameOn, [true, true])
  assert.equal(two.flameGroups.menorah, true)
  assert.equal(two.smoke.length, 0)
  assert.equal(stateAfter(scene, service, 2).actors.priest.hidden, true)
  assert.deepEqual(stateAfter(scene, service, 99), stateAfter(scene, service, 2))
  assert.equal(JSON.stringify(scene), before)
})

test('walks take four amot a second and a step never more than six seconds', () => {
  const first = stepWalks(scene, service, 0)
  near(first.walks[0].length, 12)
  near(first.seconds, 12 / WALK_SPEED)
  const second = stepWalks(scene, service, 1) // 36 amot would take nine seconds
  near(second.seconds, MAX_STEP_SECONDS)
  near(second.walks.find(w => w.actor === 'lamb')!.seconds, (8 / WALK_SPEED) * (MAX_STEP_SECONDS / 9))
})

// ---------- the engine itself, with a stand-in for the graphics card ----------

async function harness(options: { calm: boolean; scene: TempleScene; webgl?: boolean }) {
  const THREE = await import('three')
  let frames: ((now: number) => void)[] = []
  let now = 0
  const counts = { renders: 0, draws: 0, triangles: 0, disposed: false }
  let last: import('three').Scene | null = null
  class Renderer {
    outputColorSpace = ''
    toneMapping = 0
    toneMappingExposure = 1
    constructor() { if (options.webgl === false) throw new Error('nothing to draw with') }
    setPixelRatio() {}
    setSize() {}
    render(s: import('three').Scene) { counts.renders++; last = s }
    dispose() { counts.disposed = true }
    forceContextLoss() {}
  }
  class Pmrem { fromScene() { return { texture: new THREE.Texture(), dispose() {} } } dispose() {} }
  const ctx = new Proxy({}, { get: (_t, key) => key === 'createRadialGradient' || key === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}, set: () => true })
  const listeners = new Map<string, (e: unknown) => void>()
  const g = globalThis as unknown as Record<string, unknown>
  g.window = { devicePixelRatio: 2 }
  g.document = { hidden: false, createElement: () => ({ width: 0, height: 0, getContext: () => ctx }), addEventListener() {}, removeEventListener() {} }
  g.ResizeObserver = class { observe() {} disconnect() {} }
  g.requestAnimationFrame = (fn: (now: number) => void) => { frames.push(fn); return frames.length }
  g.cancelAnimationFrame = () => { frames = [] }

  const canvas = {
    clientWidth: 390, clientHeight: 700, style: {} as Record<string, string>, dataset: {} as Record<string, string>,
    parentElement: null, isConnected: false, tabIndex: -1,
    hasAttribute: () => false, focus() {}, setPointerCapture() {},
    addEventListener: (type: string, fn: (e: unknown) => void) => listeners.set(type, fn),
    removeEventListener: (type: string) => listeners.delete(type),
  }
  const spots: LabelSpot[][] = []
  const arrivals: string[] = []
  const fake = { ...THREE, WebGLRenderer: Renderer, PMREMGenerator: Pmrem } as unknown as typeof import('three')
  const engine = await createTempleEngine(fake, {
    canvas: canvas as unknown as HTMLCanvasElement, scene: options.scene, calm: options.calm,
    onLabels: s => spots.push(s), onStand: s => arrivals.push(s),
  })
  const run = async (seconds: number) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      now += 1000 / 60
      const due = frames
      frames = []
      for (const fn of due) fn(now)
      await Promise.resolve()
    }
  }
  const measure = () => {
    let draws = 0, triangles = 0
    last!.traverseVisible(o => {
      const m = o as unknown as { isMesh?: boolean; isSprite?: boolean; geometry: import('three').BufferGeometry }
      if (m.isSprite) { draws++; triangles += 2 }
      else if (m.isMesh) { draws++; triangles += (m.geometry.index?.count ?? m.geometry.getAttribute('position').count) / 3 }
    })
    return { draws, triangles }
  }
  return { engine, canvas, spots, arrivals, counts, run, listeners, measure, scene: () => last! }
}

const settled = async (p: Promise<void>) => { let done = false; p.then(() => { done = true }); await Promise.resolve(); await Promise.resolve(); return () => done }

test('the engine: first frame, labels, a walk, a service played and taken back, dispose', async () => {
  const h = await harness({ calm: false, scene })
  await h.run(0.2)
  assert.equal(h.canvas.dataset.templeReady, '1')
  assert.equal(h.canvas.dataset.templeStand, 'door')
  assert.equal(h.canvas.style.touchAction, 'none')
  const first = h.spots.at(-1)!
  assert.deepEqual(first.map(s => `${s.kind}:${s.id}`), ['thing:menorah', 'stand:mid'])
  assert.ok(first.every(s => Number.isFinite(s.x) && Number.isFinite(s.y)))
  assert.ok(first.find(s => s.id === 'mid')!.visible)

  const walked = await settled(h.engine.goTo('mid'))
  await h.run(0.3)
  assert.equal(walked(), false)
  assert.ok(h.spots.at(-1)!.every(s => !s.visible), 'no labels while walking')
  await h.run(1)
  assert.ok(walked())
  assert.equal(h.engine.currentStand(), 'mid')
  assert.equal(h.canvas.dataset.templeStand, 'mid')
  assert.deepEqual(h.arrivals, ['mid'])
  assert.deepEqual(h.spots.at(-1)!.filter(s => s.kind === 'stand').map(s => s.id), ['door'])

  const looked = await settled(h.engine.lookAt([-7, 3, -30]))
  await h.run(1)
  assert.ok(looked())
  const menorah = h.spots.at(-1)!.find(s => s.id === 'menorah')!
  near(menorah.x, 195, 1e-3); near(menorah.y, 350, 1e-3)

  // a drag turns the head; the arrows too
  const drag = (type: string, x: number, at: number) => h.listeners.get(type)!({ type, pointerId: 1, button: 0, clientX: x, clientY: 300, timeStamp: at })
  drag('pointerdown', 100, 0); drag('pointermove', 160, 16); drag('pointerup', 160, 500)
  await h.run(0.1)
  assert.ok(h.spots.at(-1)!.find(s => s.id === 'menorah')!.x > menorah.x + 30, 'the world follows the finger')
  let prevented = false
  h.listeners.get('keydown')!({ key: 'ArrowLeft', preventDefault: () => { prevented = true } })
  assert.ok(prevented)

  const played = await settled(h.engine.playStep(service, 0))
  await h.run(1)
  assert.equal(played(), false)
  await h.run(3)
  assert.ok(played())
  const second = await settled(h.engine.playStep(service, 1))
  await h.run(MAX_STEP_SECONDS + 0.5)
  assert.ok(second())
  h.engine.setServiceState(service, 0)
  // a step cut short by another call still resolves
  const cut = await settled(h.engine.playStep(service, 2))
  h.engine.setServiceState(null, -1)
  await h.run(0.1)
  assert.ok(cut())
  h.engine.setCalm(true)
  await h.run(0.2)
  const still = h.counts.renders
  await h.run(1)
  assert.equal(h.counts.renders, still, 'calm: nothing is drawn while nothing changes')
  h.engine.dispose()
  h.engine.dispose()
  assert.ok(h.counts.disposed)
  assert.equal(h.listeners.size, 0)
  await h.engine.goTo('door')
  await h.engine.playStep(service, 0)
})

test('calm: walking and the steps are immediate', async () => {
  const h = await harness({ calm: true, scene })
  await h.run(0.1)
  await h.engine.goTo('mid')
  assert.equal(h.engine.currentStand(), 'mid')
  await h.engine.lookAt([0, 3, -40])
  await h.engine.playStep(service, 0)
  h.engine.dispose()
})

test('every pose, carry and material builds, merged into few meshes', async () => {
  const mats: Mat[] = ['stone', 'marble', 'pave', 'plaster', 'gold', 'silver', 'bronze', 'wood', 'cedar', 'log', 'linen', 'curtain', 'bread', 'clay', 'oil', 'wine', 'fire', 'ember', 'ash', 'water', 'dark', 'wool', 'rope']
  const poses: Pose[] = ['stand', 'reach', 'bow', 'bless', 'sit', 'sleep', 'kneel', 'hold']
  const carries: Carry[] = ['none', 'kuz', 'teni', 'pan', 'spoon', 'tray', 'log', 'cup', 'torch', 'trumpet', 'cymbal', 'harp', 'keys', 'bread', 'flags']
  const big: TempleScene = {
    ...scene, roof: false,
    prims: mats.flatMap((m, i) => [
      { k: 'box' as const, lo: [i - 12, 0, -20] as Vec3, hi: [i - 11.5, 1, -19] as Vec3, m },
      { k: 'cyl' as const, at: [i - 12, 0, -22] as Vec3, r: 0.3, h: 1, m },
      { k: 'ball' as const, at: [i - 12, 2, -22] as Vec3, r: 0.3, m },
      { k: 'rod' as const, a: [i - 12, 2, -20] as Vec3, b: [i - 11, 3, -21] as Vec3, r: 0.1, m },
    ]),
    actors: (['priest', 'levite', 'elder', 'lamb'] as const).flatMap(kind => poses.map((pose, i) => ({ id: `${kind}-${pose}`, kind, pose, at: [i, 0, -10] as Vec3, look: [i, 2, 0] as Vec3 }))),
    services: [{ id: 'c', title: 'c', steps: carries.map(carry => ({ id: carry, title: carry, quote, look: [0, 2, -10] as Vec3, moves: poses.map(pose => ({ actor: `priest-${pose}`, carry })) })) }],
  }
  const h = await harness({ calm: true, scene: big })
  await h.run(0.1)
  for (let i = 0; i < carries.length; i++) await h.engine.playStep(big.services[0], i)
  await h.run(0.1)
  const meshes = h.scene().children.filter(o => (o as { isMesh?: boolean }).isMesh)
  assert.ok(meshes.length <= mats.length + rings(big) + 3, `the prims are merged per material (${meshes.length} meshes)`)
  h.scene().traverse(o => {
    const p = (o as { geometry?: import('three').BufferGeometry }).geometry?.getAttribute('position')
    if (p) assert.ok(Array.from(p.array).every(Number.isFinite))
  })
  const { triangles } = h.measure()
  assert.ok(triangles < 120_000, `${triangles} triangles`)
  h.engine.dispose()
})
const rings = (s: TempleScene) => s.stands.length

test('a browser with no WebGL is told so', async () => {
  await assert.rejects(harness({ calm: false, scene, webgl: false }), /no-webgl/)
})

test('no temple file loads three.js at top level, and the pure modules do not know it', () => {
  const dir = path.join(__dirname, '../components/timeQuest/temple')
  const files = (readdirSync(dir, { recursive: true }) as string[]).filter(f => /\.tsx?$/.test(f))
  assert.ok(files.length >= 5)
  for (const file of files) {
    const source = readFileSync(path.join(dir, file), 'utf8')
    assert.doesNotMatch(source, /^\s*(import|export)\s+(?!type\b)[^\n]*?from\s+['"]three(\/[^'"]*)?['"]/m, file)
    assert.doesNotMatch(source, /^\s*import\s+['"]three(\/[^'"]*)?['"]/m, file)
    assert.doesNotMatch(source, /^\s*}\s*from\s+['"]three(\/[^'"]*)?['"]/m, file)
  }
  for (const file of ['camera.ts', 'serviceState.ts']) assert.doesNotMatch(readFileSync(path.join(dir, file), 'utf8'), /['"]three(\/|['"])/, file)
})
