/**
 * The Temple engine without a graphics card: the camera's arithmetic, what a service leaves behind after each
 * step, the geometry three.js builds from the prims, a whole run of the engine with a stand-in renderer and a
 * hand-turned animation frame, and the rule that nothing here loads three.js at top level.
 */
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { anglesTo, clampPitch, crossing, floorAt, GLIDE_MAX, GLIDE_MIN, glideEase, PITCH_MAX, PITCH_MIN, planGlide, project, RAMP, turn, TURN_MAX, TURN_MIN, turnSeconds, verticalFov, walkSeconds, type Pose6 } from '../components/timeQuest/temple/camera'
import { createGovernor, lowerTier, SAMPLES, startTier, tierSettings } from '../components/timeQuest/temple/quality'
import { BACK_SPEED, MAX_BACK_STEP_SECONDS, MAX_STEP_SECONDS, roundedPath, stateAfter, stepWalks, WALK_RAMP_SECONDS, WALK_SPEED } from '../components/timeQuest/temple/serviceState'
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

const MS = (deg: number) => deg * DEG

test('a calm glide: no speed at either end, a soft middle, a walk by its length and a turn by its angle', () => {
  assert.equal(glideEase(0), 0)
  assert.equal(glideEase(1), 1)
  near(glideEase(0.5), 0.5)
  const speed = (k: number) => (glideEase(k + 1e-5) - glideEase(k - 1e-5)) / 2e-5
  near(speed(1e-4), 0, 1e-3)
  near(speed(1 - 1e-4), 0, 1e-3)
  for (let k = 0.001; k < 1; k += 0.001) {
    assert.ok(glideEase(k + 0.001) >= glideEase(k) - 1e-12, 'never goes back')
    assert.ok(speed(k) <= 1 / (1 - RAMP) + 1e-6, 'the top speed is bounded')
  }
  assert.equal(walkSeconds(1), GLIDE_MIN)
  assert.equal(walkSeconds(100), GLIDE_MAX)
  near(walkSeconds(12), 4)
  assert.equal(turnSeconds(0), TURN_MIN)
  assert.equal(turnSeconds(Math.PI), TURN_MAX)
  near(turnSeconds(MS(70)), 1 / (1 - RAMP))
})

const sample = (plan: ReturnType<typeof planGlide>, k: number): Pose6 => plan.at(k, { eye: [0, 0, 0], yaw: 0, pitch: 0 })

test('a planned walk ends where it should, turns without swinging about, and never faster than the eye can follow', () => {
  const from: Pose6 = { eye: [0, 2.5, 3], yaw: 0, pitch: 0 }
  const plan = planGlide(from, [-4, 2.5, -27], anglesTo([-4, 2.5, -27], [-7.5, 2, -31]), true)
  assert.ok(plan.seconds >= GLIDE_MIN && plan.seconds <= GLIDE_MAX)
  const end = sample(plan, 1)
  near(end.eye[0], -4); near(end.eye[2], -27)
  near(end.yaw, anglesTo([-4, 2.5, -27], [-7.5, 2, -31]).yaw)
  let prev = sample(plan, 0), turned = 0
  for (let i = 1; i <= 300; i++) {
    const now = sample(plan, i / 300)
    const step = Math.abs(now.yaw - prev.yaw)
    assert.ok(step / (plan.seconds / 300) < MS(75), 'no whip of the head')
    turned += step
    prev = now
  }
  assert.ok(turned < Math.abs(turn(0, end.yaw)) + MS(100), 'the eyes do not swim to and fro')
  // walking back the way one looks: straight across, never a swing there and back
  const back = planGlide({ eye: [0, 2.5, -27], yaw: 0, pitch: 0 }, [0, 2.5, 3], anglesTo([0, 2.5, 3], [0, 4, -30]), true)
  for (let i = 0; i <= 50; i++) near(sample(back, i / 50).yaw, 0)
})

test('a walk that interrupts another takes over its speed: nothing jumps', () => {
  const first = planGlide({ eye: [0, 2.5, 3], yaw: 0, pitch: 0 }, [0, 2.5, -30], { yaw: 0, pitch: 0 }, true)
  const k = 0.5, h = 0.001
  const at = sample(first, k)
  const v = { eye: [0, 1, 2].map(i => (sample(first, k + h).eye[i] - at.eye[i]) / (h * first.seconds)) as Vec3, yaw: 0, pitch: 0 }
  const second = planGlide(at, [5, 2.5, -20], { yaw: -1, pitch: 0 }, true, v)
  const start = sample(second, 0)
  start.eye.forEach((n, i) => near(n, at.eye[i]))
  const soon = sample(second, 0.002)
  near((soon.eye[2] - start.eye[2]) / (0.002 * second.seconds), v.eye[2], 0.1)
  const end = sample(second, 1)
  near(end.eye[0], 5); near(end.eye[2], -20); near(end.yaw, -1)
  second.retarget({ yaw: 1, pitch: 0.1 }, 0.4)
  near(sample(second, 0.4).yaw, sample(second, 0.3999).yaw, 0.01)
  near(sample(second, 1).yaw, 1)
})

test('a wall the view leaves open comes down as the eyes reach it', () => {
  const plan = planGlide({ eye: [0, 2.5, -20], yaw: 0, pitch: 0 }, [-20, 2.5, -20], { yaw: 1, pitch: 0 }, true)
  const at = crossing(plan, [{ lo: [-11, 0, -40], hi: [-10, 40, 0] }])!
  assert.ok(at[0] > 0.2 && at[0] < 0.55 && at[1] > at[0])
  assert.equal(crossing(plan, [{ lo: [50, 0, 0], hi: [60, 1, 1] }]), null)
})

test('the tiers: a phone starts in the middle, a slow one steps down twice and never up', () => {
  assert.equal(startTier({ width: 1280, touch: false }), 'high')
  assert.equal(startTier({ width: 390, touch: false }), 'medium')
  assert.equal(startTier({ width: 1280, touch: true }), 'medium')
  assert.equal(lowerTier('high'), 'medium')
  assert.equal(lowerTier('low'), 'low')
  assert.deepEqual([tierSettings('high').post, tierSettings('medium').shadowMap, tierSettings('low').shadowMap, tierSettings('low').textureSize], [true, 1024, 0, 512])
  const g = createGovernor('high')
  assert.equal(g.measuring(0.5), false, 'the first second is not counted')
  assert.equal(g.measuring(1.1), true)
  const feed = (ms: number, seconds: number) => { let out = null; for (let i = 0; i < SAMPLES; i++) out = g.sample(ms, seconds) ?? out; return out }
  assert.equal(feed(40, 1.2), 'medium')
  assert.equal(g.measuring(1.5), false, 'it waits a second after stepping')
  assert.equal(feed(40, 3), 'low')
  assert.equal(feed(100, 6), null)
  assert.equal(feed(8, 9), null)
  assert.equal(g.tier, 'low')
  const fast = createGovernor('medium')
  for (let i = 0; i < SAMPLES; i++) assert.equal(fast.sample(17, 1.5), null)
  assert.equal(fast.measuring(2), false, 'once it is seen to be quick it rests')
  // a single slow frame in a good batch changes nothing
  const one = createGovernor('high')
  for (let i = 0; i < SAMPLES; i++) assert.equal(one.sample(i % 7 === 0 ? 90 : 17, 1.5), null)
})

test('a walker rounds his corners and ends exactly where his path ends', () => {
  const path: Vec3[] = [[0, 0, 0], [0, 0, 6], [6, 0, 6]]
  const at: Vec3 = [0, 0, 0], dir: Vec3 = [0, 0, 1]
  roundedPath(path, 12, 0, at, dir); assert.deepEqual(at, [0, 0, 0])
  roundedPath(path, 12, 12, at, dir); assert.deepEqual(at, [6, 0, 6])
  roundedPath(path, 12, 6, at, dir)
  assert.ok(at[0] > 0.1 && at[2] < 5.9, 'the corner is cut')
  assert.ok(dir[0] > 0 && dir[2] > 0, 'he is half turned at it')
  let heading = Math.atan2(0, 1)
  for (let d = 0; d <= 12; d += 0.05) {
    roundedPath(path, 12, d, at, dir)
    const next = Math.atan2(dir[0], dir[2])
    assert.ok(Math.abs(turn(heading, next)) < 0.15, 'the heading never snaps')
    heading = next
  }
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

test('walks are at a calm pace, getting up to it and coming to rest, and a step never more than the longest', () => {
  const first = stepWalks(scene, service, 0)
  near(first.walks[0].length, 12)
  near(first.seconds, 12 / WALK_SPEED + WALK_RAMP_SECONDS)
  const second = stepWalks(scene, service, 1) // 36 amot would take over sixteen seconds
  near(second.seconds, MAX_STEP_SECONDS)
  const full = 36 / WALK_SPEED + WALK_RAMP_SECONDS
  near(second.walks.find(w => w.actor === 'lamb')!.seconds, (8 / WALK_SPEED + WALK_RAMP_SECONDS) * (MAX_STEP_SECONDS / full))
  assert.equal(WALK_SPEED, 2.2)
  assert.equal(MAX_STEP_SECONDS, 11)
})

test('a walk backwards is slower, may last longer, and leaves him facing where he came from', () => {
  const step = (moves: object[]) => ({ ...service, steps: [{ id: 'b', title: 'ב', quote, moves }] }) as unknown as typeof service
  const from = scene.actors[0]
  const end: Vec3 = [from.at[0], from.at[1], from.at[2] + 7]
  const short = step([{ actor: from.id, to: end, back: true }])
  near(stepWalks(scene, short, 0).seconds, 7 / BACK_SPEED + WALK_RAMP_SECONDS)
  assert.ok(stateAfter(scene, short, 0).actors[from.id].look[2] < end[2], 'his face is to the west')
  const long = step([{ actor: from.id, to: [from.at[0], from.at[1], from.at[2] + 60], back: true }])
  near(stepWalks(scene, long, 0).seconds, MAX_BACK_STEP_SECONDS)
})

test('one who waits sets out late, and the step waits for him', () => {
  const from = scene.actors[0]
  const late = { ...service, steps: [{ id: 'a', title: 'א', quote, look: [0, 2, 0] as Vec3, moves: [{ actor: from.id, to: [from.at[0] + 4.4, from.at[1], from.at[2]] as Vec3, after: 3 }] }] }
  const { walks, seconds } = stepWalks(scene, late, 0)
  near(walks[0].after, 3)
  near(seconds, 3 + 4.4 / WALK_SPEED + WALK_RAMP_SECONDS)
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
  const ctx = new Proxy({}, {
    get: (_t, key) => key === 'createRadialGradient' || key === 'createLinearGradient' ? () => ({ addColorStop() {} })
      : key === 'createImageData' ? (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) })
      : () => {},
    set: () => true,
  })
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
  const run = async (seconds: number, fps = 60) => {
    for (let i = 0; i < Math.round(seconds * fps); i++) {
      now += 1000 / fps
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
  await h.run(1.5)
  assert.equal(walked(), false)
  assert.ok(h.spots.at(-1)!.every(s => !s.visible), 'no labels while walking')
  await h.run(GLIDE_MAX)
  assert.ok(walked())
  assert.equal(h.engine.currentStand(), 'mid')
  assert.equal(h.canvas.dataset.templeStand, 'mid')
  assert.deepEqual(h.arrivals, ['mid'])
  assert.deepEqual(h.spots.at(-1)!.filter(s => s.kind === 'stand').map(s => s.id), ['door'])

  const looked = await settled(h.engine.lookAt([-7, 3, -30]))
  await h.run(TURN_MAX + 0.2)
  assert.ok(looked())
  const menorah = h.spots.at(-1)!.find(s => s.id === 'menorah')!
  near(menorah.x, 195, 1e-3); near(menorah.y, 350, 1e-3)

  // a drag turns the head; the arrows too
  const drag = (type: string, x: number, at: number) => h.listeners.get(type)!({ type, pointerId: 1, button: 0, clientX: x, clientY: 300, timeStamp: at })
  drag('pointerdown', 100, 0); drag('pointermove', 160, 16); drag('pointerup', 160, 500)
  await h.run(0.4)
  assert.ok(h.spots.at(-1)!.find(s => s.id === 'menorah')!.x > menorah.x + 30, 'the world follows the finger')
  let prevented = false
  h.listeners.get('keydown')!({ key: 'ArrowLeft', preventDefault: () => { prevented = true } })
  assert.ok(prevented)

  const played = await settled(h.engine.playStep(service, 0))
  await h.run(3)
  assert.equal(played(), false)
  await h.run(6)
  assert.ok(played())
  const second = await settled(h.engine.playStep(service, 1))
  await h.run(MAX_STEP_SECONDS + 3.5)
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

test('pressing another place while walking goes on from where the eyes are, and every promise resolves', async () => {
  const h = await harness({ calm: false, scene })
  await h.run(0.2)
  const one = await settled(h.engine.goTo('mid'))
  await h.run(1.5)
  const two = await settled(h.engine.goTo('door'))
  await h.run(0.5)
  assert.equal(one(), false, 'the first waits for the new walk, so nobody turns the eyes under it')
  await h.run(GLIDE_MAX)
  assert.ok(one() && two())
  assert.deepEqual(h.arrivals, ['door'])
  assert.equal(h.engine.currentStand(), 'door')
  h.engine.dispose()
})

test('a finger on the screen during a walk leaves no jump behind it', async () => {
  const h = await harness({ calm: false, scene })
  await h.run(0.2)
  const go = await settled(h.engine.goTo('mid'))
  const drag = (type: string, x: number, at: number) => h.listeners.get(type)!({ type, pointerId: 1, button: 0, clientX: x, clientY: 300, timeStamp: at })
  drag('pointerdown', 100, 0)
  drag('pointermove', 300, 16)
  await h.run(GLIDE_MAX)
  assert.ok(go())
  const before = h.spots.at(-1)!.find(s => s.id === 'menorah')!.x
  drag('pointermove', 301, 5000)
  await h.run(0.5)
  assert.ok(Math.abs(h.spots.at(-1)!.find(s => s.id === 'menorah')!.x - before) < 5)
  h.engine.dispose()
})

test('a stand that cuts a group does not draw it, and it returns on leaving', async () => {
  const walled: TempleScene = {
    ...scene,
    prims: [...scene.prims, { k: 'box', lo: [-12, 0, -16], hi: [-11, 10, -12], m: 'stone', g: 'south' }],
    stands: [{ ...scene.stands[0], to: ['side'] }, { id: 'side', at: [-20, -14], look: [0, 3, -14], label: 'צד', to: ['door'], cut: ['south'] }],
    start: 'door',
  }
  const h = await harness({ calm: false, scene: walled })
  const south = () => h.scene().children.filter(o => (o as { isMesh?: boolean }).isMesh).map(o => o as unknown as { visible: boolean; geometry: import('three').BufferGeometry })
    .find(m => { m.geometry.computeBoundingBox(); return Math.abs(m.geometry.boundingBox!.min.x + 12) < 0.01 })!
  await h.run(0.2)
  assert.equal(south().visible, true)
  const go = h.engine.goTo('side')
  await h.run(0.6)
  assert.equal(south().visible, true, 'still standing while the eyes are far from it')
  await h.run(GLIDE_MAX + 1)
  await go
  assert.equal(south().visible, false)
  h.engine.setServiceState(null, -1)
  await h.run(0.1)
  assert.equal(south().visible, false, 'a step does not put it back')
  const back = h.engine.goTo('door')
  await h.run(GLIDE_MAX + 1)
  await back
  assert.equal(south().visible, true)
  h.engine.dispose()
})

test('a phone starts in the middle tier and says so on the canvas', async () => {
  const h = await harness({ calm: false, scene })
  await h.run(0.2)
  assert.equal(h.canvas.dataset.templeQuality, 'medium')
  h.engine.dispose()
  assert.equal(h.canvas.dataset.templeQuality, undefined)
})

test('a device that cannot keep up steps down and stays there', async () => {
  const h = await harness({ calm: false, scene })
  await h.run(8, 20)
  assert.equal(h.canvas.dataset.templeQuality, 'low')
  await h.run(3, 60)
  assert.equal(h.canvas.dataset.templeQuality, 'low')
  h.engine.dispose()
})

test('a figure walks, then eases into the step, and only then is the step over', async () => {
  const h = await harness({ calm: false, scene })
  await h.run(0.2)
  const one = await settled(h.engine.playStep(service, 0))
  await h.run(12 / WALK_SPEED + WALK_RAMP_SECONDS - 0.3)
  assert.equal(one(), false)
  await h.run(4)
  assert.ok(one())
  h.engine.dispose()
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
  // thirty-two figures at once, each within its own budget (under nine thousand triangles), and the prims
  assert.ok(triangles < 32 * 9_000 + 40_000, `${triangles} triangles`)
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
