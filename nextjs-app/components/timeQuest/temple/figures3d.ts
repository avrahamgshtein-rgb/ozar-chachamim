/**
 * The people and the lambs of a Temple window. Natural proportions, long robes with folds, no eyes and no mouth;
 * the priests stand barefoot and nothing else is bare but face, hands and feet. Every part is coloured by its
 * vertices, so two materials (cloth, and what shines) draw them all and a figure costs a handful of draw calls.
 * A pose is a list of numbers, so one pose eases into another. three.js is handed in.
 *
 * A figure is built facing +z, its feet at y = 0: about 3.5 amot to the top of the head, 3.8 with a priest's hat.
 */
import type * as T from 'three'
import type { Merge } from './materials'
import type { ActorKind, Carry, Pose } from './types'
import { geomKit, smooth } from './figureGeom'
import { carried, type Hand } from './figureCarry'
import { dress, leg, HIP, NECK, SHOULDER, SHOULDER_X, UPPER_ARM, FOREARM, HAIR, OLD_HAIR, SKINS, WHITE, type Human, type Look, type Parts } from './figureDress'

type Three = typeof import('three')

export interface Figure {
  root: T.Group
  kind: ActorKind
  /** `instant` (the default): there at once. False: `update` eases into it. */
  setPose(pose: Pose, carry: Carry, instant?: boolean): void
  /** Advance the easing; true while still moving. */
  update(dt: number): boolean
  /** Amot walked so far on this step's path; null: stand still (legs, arms and robe ease back). */
  walk(phase: number | null): void
}

/** Seconds a pose takes to change; the prostration goes down through a kneel and takes longer. */
const POSE_SECONDS = 0.7, BOW_SECONDS = 1.5
/** Amot covered by one full step of both legs, and how far a leg swings. The two agree, so the feet hardly slide. */
const CYCLE = 2, SWING = 0.27

/** Side of one square of the checked tunic (כתנת תשבץ), in amot, and how much darker every other one is. */
const WEAVE_CELL = 0.035, WEAVE_DEPTH = 0.07

/**
 * The check is drawn by the shader, far finer than the geometry could carry it, and only where the `weave`
 * attribute says so. It fades out as the squares near the size of a pixel, so from afar the linen is plain.
 */
function weave(material: T.MeshStandardMaterial) {
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float weave;\nvarying float vWeave;\nvarying vec3 vCloth;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWeave = weave;\nvCloth = position;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vWeave;\nvarying vec3 vCloth;')
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  float across = atan(vCloth.x, vCloth.z) * length(vCloth.xz);
  float odd = mod(floor(across / ${WEAVE_CELL}) + floor(vCloth.y / ${WEAVE_CELL}), 2.0);
  float near = 1.0 - smoothstep(0.35, 0.9, length(fwidth(vCloth)) / ${WEAVE_CELL});
  diffuseColor.rgb *= 1.0 - ${WEAVE_DEPTH} * odd * near * step(0.5, vWeave);
}`)
  }
}

/** Geometry and materials shared by all the figures of one window. */
export function createFigureKit(THREE: Three, merge: Merge, textures: { glow: T.Texture | null; shadow: T.Texture | null }) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, emissive: 0x1a140e, side: THREE.DoubleSide })
  // (the cloth's faint warmth of its own keeps faces and hands from going black in a dim room)
  // gold, silver and stones glint; the room's reflection does the rest, and a faint warmth keeps them from going black
  const shiny = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.6, emissive: 0x1c1206, side: THREE.DoubleSide })
  weave(material)
  const flame = new THREE.SpriteMaterial({ map: textures.glow, color: 0xffb050, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })
  const shadow = new THREE.MeshBasicMaterial({ map: textures.shadow, color: 0x000000, transparent: true, opacity: textures.shadow ? 0.55 : 0.25, depthWrite: false })
  const shadowGeo = new THREE.CircleGeometry(1, 24)
  shadowGeo.rotateX(-Math.PI / 2)
  const cache = new Map<string, T.BufferGeometry | null>()
  /** Copies one figure owns (the robe that moves as he walks). */
  const own = new Set<T.BufferGeometry>()
  const geom = geomKit(THREE)

  const part = (key: string, make: () => T.BufferGeometry[]): T.BufferGeometry | null => {
    let g = cache.get(key)
    if (g === undefined) {
      const parts = make()
      // every piece says whether it is woven, so that they all merge
      for (const p of parts) p.setAttribute('weave', new THREE.BufferAttribute(new Float32Array(p.getAttribute('position').count).fill(p.userData.weave ? 1 : 0), 1))
      const merged = parts.length > 1 ? merge(parts, false) : parts[0] ?? null
      if (parts.length > 1) for (const p of parts) p.dispose()
      cache.set(key, (g = merged))
    }
    return g
  }

  return {
    THREE, material, shiny, flame, shadow, shadowGeo, part, geom, own,
    /** The next figure's skin and hair, so that two neighbours are not twins. */
    made: 0,
    dispose() {
      for (const g of cache.values()) g?.dispose()
      for (const g of own) g.dispose()
      cache.clear(); own.clear()
      shadowGeo.dispose()
      material.dispose(); shiny.dispose(); flame.dispose(); shadow.dispose()
    },
  }
}
export type FigureKit = ReturnType<typeof createFigureKit>

// ---------- poses as numbers ----------

/** [drop, lean, head pitch, right x, right z, right elbow, left x, left z, left elbow, asleep, sitting, on the knees] */
type Vec = number[]
const DROP = 0, LEAN = 1, HEAD = 2, RX = 3, LX = 6, SLEEP = 9, SIT = 10, KNEEL = 11

/** An arm: shoulder turn forwards (negative) and out, and the bend of the elbow (negative: the hand comes up and forwards). */
type Arm = [number, number, number]
/** The right arm's `out` is mirrored: [x, out, elbow] for each side, `out` positive meaning away from the body. */
const HANG: Arm = [0.02, 0.07, -0.12]
const BOTH: Arm = [-0.28, -0.05, -1.3]

/** Things held by both hands at once. */
const BOTH_HANDS = new Set<Carry>(['kuz', 'teni', 'tray', 'cup', 'trumpet', 'cymbal', 'harp', 'bread', 'loaves', 'bazach'])

function arms(carry: Carry): [Arm, Arm] {
  const same = (a: Arm): [Arm, Arm] => [a, a]
  switch (carry) {
    case 'none': return same(HANG)
    case 'log': return [[-0.5, 0.1, -2.55], HANG]
    case 'torch': case 'flags': return [[-0.85, 0.12, -1.2], HANG]
    case 'trumpet': return same([-0.95, -0.2, -1.8])
    case 'keys': return [[-0.15, 0.08, -0.9], HANG]
    case 'pan': case 'gold-pan': case 'spoon': return [[-0.45, 0.02, -1.15], HANG]
    case 'left-spoon': return [HANG, [-0.45, 0.02, -1.15]]
    case 'pan-spoon': return same([-0.4, 0.03, -1.15])
    case 'cymbal': return same([-0.5, -0.06, -1.3])
    case 'loaves': case 'tray': return same([-0.25, 0.02, -1.38])
    case 'harp': return same([-0.2, -0.02, -1.45])
    default: return same(BOTH)
  }
}

export function poseVector(pose: Pose, carry: Carry): Vec {
  let [r, l] = arms(carry)
  let drop = 0, lean = 0, head = 0, sleep = 0, sit = 0, kneel = 0
  if (pose === 'hold' && carry === 'none') { r = BOTH; l = BOTH }
  else if (pose === 'reach') {
    const out: Arm = [-1.45, 0.06, -0.2]
    // the hand that acts reaches: the right, unless the right alone cannot (both hold one thing)
    // setting the pan down: the right goes down to the floor, the spoon stays at his chest
    if (carry === 'left-spoon') { r = [-1.3, 0.04, -0.1]; l = [-0.9, -0.05, -1.8]; lean = 1.0; drop = 0.24; head = 0.1 }
    else if (BOTH_HANDS.has(carry)) r = l = [-1.2, -0.05, -0.35]
    else if (carry !== 'log') r = out
  } else if (pose === 'bless') {
    // hands raised above the head (the priests in the Temple, Tamid 7:2)
    r = l = [-2.35, 0.26, -0.45]
    head = 0.08
  } else if (pose === 'bow') {
    drop = 1.42; lean = 1.45; head = 0.15; kneel = 1
    r = l = [-2.85, 0.14, -0.15]
  } else if (pose === 'kneel') {
    drop = 0.95; kneel = 1
    if (carry === 'none') r = l = [-0.3, 0.05, -0.75]
  } else if (pose === 'sit') {
    drop = 0.9; sit = 1
    if (carry === 'none') r = l = [-0.3, 0.04, -0.95]
  } else if (pose === 'sleep') {
    sleep = 1
    r = [-0.5, 0.02, -0.9]
    l = [-0.2, 0.05, -0.4]
  }
  return [drop, lean, head, r[0], -r[1], r[2], l[0], l[1], l[2], sleep, sit, kneel]
}

const ease = (k: number) => k * k * (3 - 2 * k)
const mix = (a: Vec, b: Vec, k: number) => a.map((x, i) => x + (b[i] - x) * k)

/** Eases a list of numbers from where it is to a target, through a middle one if given. */
function tween(start: Vec) {
  let from = start, to = start, now = start, via: Vec | null = null, t = 0, seconds = 0
  return {
    get now() { return now },
    get moving() { return t < seconds },
    set(target: Vec, instant: boolean, mid: Vec | null = null, time = POSE_SECONDS) {
      if (instant) { from = to = now = target; t = seconds = 0; return }
      if (target.every((x, i) => x === to[i])) return
      from = now; to = target; via = mid; t = 0; seconds = time
    },
    step(dt: number) {
      if (t >= seconds) return
      t = Math.min(seconds, t + dt)
      const k = t / seconds
      now = k >= 1 ? to : via ? (k < 0.45 ? mix(from, via, ease(k / 0.45)) : mix(via, to, ease((k - 0.45) / 0.55))) : mix(from, to, ease(k))
    },
  }
}

// ---------- the lamb ----------

function lamb(kit: FigureKit): Figure {
  const { THREE, part, geom: g } = kit
  const root = new THREE.Group()
  const body = new THREE.Group()
  const wool = 0xede6d6, face = 0xd8c3a5, dark = 0x8d7760
  const curls = (t: number, y: number) => 1 + 0.085 * Math.abs(Math.sin(t * 9 + y * 23) * Math.sin(y * 31 - t * 4)) - 0.035
  // the trunk is built standing, then laid along z
  const trunk = () => g.lathe(smooth([
    { y: -0.76, rx: 0.04, rz: 0.04 }, { y: -0.66, rx: 0.3, rz: 0.3 }, { y: -0.35, rx: 0.41, rz: 0.43 }, { y: 0.1, rx: 0.4, rz: 0.41 }, { y: 0.45, rx: 0.38, rz: 0.41 }, { y: 0.66, rx: 0.24, rz: 0.27 }, { y: 0.75, rx: 0.04, rz: 0.05 },
  ], 4), { seg: 40, colour: wool, fold: curls, shade: (t, y) => 0.93 + (curls(t, y) - 1) * 1.8 + 0.06 * Math.cos(t), capTop: true, capBottom: true })
    .rotateX(Math.PI / 2).translate(0, 0.9, 0)
  const add = (geo: T.BufferGeometry | null, to: T.Object3D) => { if (geo) to.add(new THREE.Mesh(geo, kit.material)) }
  add(part('lamb body', () => [
    trunk(),
    // neck and head
    g.ball(0.2, 0.28, 0.23, 0, 1.17, 0.6, wool, 14, 10),
    g.ball(0.17, 0.19, 0.21, 0, 1.42, 0.78, face, 16, 12),
    g.ball(0.11, 0.11, 0.17, 0, 1.35, 0.94, face, 14, 10),
    g.ball(0.05, 0.03, 0.02, 0, 1.37, 1.095, dark, 8, 6),
    g.ball(0.13, 0.07, 0.12, 0, 1.6, 0.73, wool, 14, 8),
    ...[-1, 1].flatMap(s => [g.ball(0.16, 0.055, 0.08, s * 0.24, 1.45, 0.73, face, 10, 6), g.ball(0.018, 0.022, 0.015, s * 0.105, 1.45, 0.955, dark, 8, 6)]),
    g.ball(0.11, 0.17, 0.11, 0, 0.93, -0.76, wool, 10, 8),
  ]), body)
  const legs = [[-0.2, -0.45], [0.2, -0.45], [-0.2, 0.45], [0.2, 0.45]].map(([x, z]) => {
    const limb = new THREE.Group()
    limb.position.set(x, 0.68, z)
    add(part('lamb leg', () => [g.tube(0.105, 0.06, 0.4, 0, -0.14, 0, wool, 10), g.tube(0.055, 0.05, 0.32, 0, -0.45, 0, face, 8), g.tube(0.065, 0.075, 0.1, 0, -0.63, 0, dark, 10)]), limb)
    body.add(limb)
    return limb
  })
  const shade = new THREE.Mesh(kit.shadowGeo, kit.shadow)
  shade.position.y = 0.04
  shade.scale.set(0.7, 1, 1.1)
  root.add(body, shade)

  /** [roll, x, y, the legs' length] */
  const lie = (pose: Pose): Vec => pose === 'sleep' ? [Math.PI / 2, 0.9, 0.45, 1] : pose === 'sit' || pose === 'kneel' || pose === 'bow' ? [0, 0, -0.42, 0.38] : [0, 0, 0, 1]
  const t = tween(lie('stand'))
  let phase = 0, weight = 0, walking = false
  const draw = () => {
    const [roll, x, y, tall] = t.now
    body.rotation.z = roll
    body.position.set(x, y, 0)
    const w = phase / 1.2 * Math.PI * 2
    legs.forEach((limb, i) => {
      limb.rotation.x = weight * 0.34 * Math.sin(w + (i === 0 || i === 3 ? 0 : Math.PI))
      limb.scale.y = tall // folded under it when it lies down
    })
  }
  draw()
  return {
    root, kind: 'lamb',
    setPose(pose, _carry, instant = true) {
      if (instant) { weight = 0; walking = false }
      t.set(lie(pose), instant)
      draw()
    },
    update(dt) {
      t.step(dt)
      if (!walking) weight = Math.max(0, weight - dt * 3)
      draw()
      return t.moving || (!walking && weight > 0)
    },
    walk(p) {
      walking = p !== null
      if (p !== null) { phase = p; weight = Math.max(weight, Math.min(1, p / 0.4)) }
      draw()
    },
  }
}

// ---------- the people ----------

export function buildFigure(THREE: Three, kind: ActorKind, kit: FigureKit): Figure {
  if (kind === 'lamb') return lamb(kit)
  const human: Human = kind
  const { part, geom: g } = kit

  const nth = kit.made++
  const high = human === 'high-priest' || human === 'high-priest-linen'
  // the High Priest is one man in both sets of garments
  const look: Look = high ? { skin: SKINS[0], hair: HAIR[2] }
    : human === 'elder' ? { skin: SKINS[nth % 3], hair: OLD_HAIR[nth % 3] }
    : { skin: SKINS[(nth + 1) % 3], hair: HAIR[nth % 3] }
  const variant = `${human} ${look.skin} ${look.hair}`
  let made: ReturnType<typeof dress> | null = null
  const clothes = () => (made ??= dress(g, human, look))

  const mesh = (geo: T.BufferGeometry | null, shine: boolean, to: T.Object3D): T.Mesh | null => {
    if (!geo) return null
    const m = new THREE.Mesh(geo, shine ? kit.shiny : kit.material)
    to.add(m)
    return m
  }
  // a part with nothing of one sort is remembered as empty, so the clothes are cut only once
  const group = (key: string, pick: () => Parts, to: T.Object3D) =>
    (['cloth', 'shine'] as const).map(k => mesh(part(`${variant} ${key} ${k}`, () => pick()[k]), k === 'shine', to)).filter((m): m is T.Mesh => !!m)

  const root = new THREE.Group()
  const pivot = new THREE.Group() // lies the whole body down
  const body = new THREE.Group() // sways as he walks
  const lower = new THREE.Group() // the skirts
  const upper = new THREE.Group() // bends at the hips
  const neck = new THREE.Group()
  neck.position.y = NECK
  upper.add(neck)

  const skirts = group('lower', () => clothes().lower, lower)
  group('upper', () => clothes().upper, upper)
  group('head', () => clothes().head, neck)

  /** The left hand is the right one in a mirror, its faces turned back outwards. */
  const mirrored = (geo: T.BufferGeometry, sx: number): T.BufferGeometry => {
    if (sx > 0) return geo
    geo.scale(-1, 1, 1)
    const index = geo.getIndex()
    if (index) for (let i = 0; i < index.count; i += 3) {
      const b = index.getX(i + 1)
      index.setX(i + 1, index.getX(i + 2))
      index.setX(i + 2, b)
    }
    return geo
  }

  const armed = [-1, 1].map(side => { // built facing +z, his right hand is at -x
    const shoulder = new THREE.Group()
    shoulder.position.set(side * SHOULDER_X, SHOULDER, 0)
    const elbow = new THREE.Group()
    elbow.position.y = -UPPER_ARM
    mesh(part(`${variant} arm`, () => clothes().sleeve.upper.map(a => a.clone())), false, shoulder)
    mesh(part(`${variant} forearm ${side}`, () => clothes().sleeve.fore.map(a => mirrored(a.clone(), -side))), false, elbow)
    shoulder.add(elbow)
    upper.add(shoulder)
    return { shoulder, elbow }
  })

  const legs = [-1, 1].map(side => {
    const hip = new THREE.Group()
    hip.position.set(side * 0.17, HIP, 0)
    mesh(part(`leg ${look.skin}`, () => leg(g, look.skin, WHITE)), false, hip)
    body.add(hip)
    return hip
  })

  // the lap of one who sits, and the folds that spread on the floor about one who kneels
  const robe = human === 'elder' ? 0xcdbd9c : human === 'levite' ? 0x8093ad : human === 'high-priest' ? 0x2a3f96 : 0xf3efe4
  const lap = new THREE.Group()
  mesh(part(`lap ${robe} ${look.skin}`, () => [
    // the thighs under the cloth, built standing and laid forwards
    g.lathe(smooth([{ y: 0, rx: 0.37, rz: 0.24 }, { y: 0.45, rx: 0.36, rz: 0.19 }, { y: 0.82, rx: 0.34, rz: 0.19 }, { y: 0.98, rx: 0.22, rz: 0.12 }], 3), { seg: 28, colour: robe, capTop: true, capBottom: true, fold: (t, y) => 1 + 0.06 * Math.max(0, Math.sin(t * 2)) * Math.sin(y * 11) })
      .rotateX(Math.PI / 2).translate(0, 0.98, -0.05),
    // and the cloth falling from the knees to the feet
    g.lathe(smooth([{ y: 0.12, rx: 0.42, rz: 0.19, cz: 0.82 }, { y: 0.55, rx: 0.37, rz: 0.17, cz: 0.78 }, { y: 0.98, rx: 0.33, rz: 0.2, cz: 0.72 }, { y: 1.14, rx: 0.2, rz: 0.1, cz: 0.7 }], 3), { seg: 36, colour: robe, capTop: true, fold: (t, y) => 1 + 0.09 * Math.sin(t * 9 + y) * (1.1 - y), shade: (t, y) => 1 + Math.min(0, Math.sin(t * 9 + y)) * 0.12 }),
    g.ball(0.085, 0.065, 0.19, -0.17, 0.065, 0.96, look.skin), g.ball(0.085, 0.065, 0.19, 0.17, 0.065, 0.96, look.skin),
  ]), false, lap)
  const spread = new THREE.Group()
  const pooled = (t: number, y: number) => 1 + 0.1 * Math.sin(t * 9) * (1 - y * 2) + 0.05 * Math.sin(t * 15 + 1)
  mesh(part(`pool ${robe} ${look.skin}`, () => [
    g.lathe(smooth([{ y: 0.02, rx: 0.62, rz: 0.82, cz: -0.12 }, { y: 0.14, rx: 0.54, rz: 0.7, cz: -0.1 }, { y: 0.42, rx: 0.4, rz: 0.44, cz: 0.02 }, { y: 0.62, rx: 0.33, rz: 0.28 }], 3), { seg: 44, colour: robe, fold: pooled, shade: (t, y) => 1 + Math.min(0, pooled(t, y) - 1) * 1.6, capTop: true }),
    g.ball(0.085, 0.06, 0.18, -0.17, 0.09, -0.86, look.skin), g.ball(0.085, 0.06, 0.18, 0.17, 0.09, -0.86, look.skin),
  ]), false, spread)

  body.add(lower, upper, lap, spread)
  pivot.add(body)
  const shade = new THREE.Mesh(kit.shadowGeo, kit.shadow)
  shade.position.y = 0.04
  shade.scale.set(0.8, 1, 0.8)
  root.add(pivot, shade)

  // ----- what is held -----
  let holding: Carry = 'none'
  let held: { hand: Hand; node: T.Group }[] = []
  const take = (carry: Carry) => {
    if (carry === holding) return
    for (const h of held) h.node.removeFromParent()
    holding = carry
    const things = carried(g, carry)
    held = things.map((thing, i) => {
      const node = new THREE.Group()
      node.name = `carry ${carry}`
      // the fresh geometry goes into the kit's cache the first time, and is thrown away after that
      let used = false
      const cached = (k: 'cloth' | 'shine') => part(`carry ${carry} ${i} ${k}`, () => { used = true; return thing[k] })
      mesh(cached('cloth'), false, node)
      mesh(cached('shine'), true, node)
      if (!used) for (const geo of [...thing.cloth, ...thing.shine]) geo.dispose()
      if (thing.fire) {
        const fire = new THREE.Sprite(kit.flame)
        fire.position.set(...thing.fire)
        fire.scale.set(0.6, 0.95, 1)
        node.add(fire)
      }
      upper.add(node)
      return { hand: thing.hand, node }
    })
  }

  // ----- walking: the robe goes with the legs -----
  let robes: { geo: T.BufferGeometry; rest: Float32Array }[] | null = null
  let moved = false
  const sway = (right: number, left: number) => {
    const still = !right && !left
    if (still && !moved) return
    robes ??= skirts.map(m => {
      const geo = m.geometry.clone()
      m.geometry = geo
      kit.own.add(geo)
      return { geo, rest: Float32Array.from(geo.getAttribute('position').array as Float32Array) }
    })
    for (const { geo, rest } of robes) {
      const at = geo.getAttribute('position') as T.BufferAttribute
      const a = at.array as Float32Array
      for (let i = 0; i < a.length; i += 3) {
        const x = rest[i], y = rest[i + 1], z = rest[i + 2]
        const low = Math.pow(Math.max(0, (HIP - y) / HIP), 1.5)
        const r = Math.max(0, Math.min(1, 0.5 - x / 0.4))
        let push = low * (r * right + (1 - r) * left)
        if (push * z < 0) push *= 0.3 // cloth is pushed out by a knee, hardly drawn in
        a[i + 2] = z + push
      }
      at.needsUpdate = true
    }
    moved = !still
  }

  // ----- the pose -----
  let posed: Pose = 'stand'
  const t = tween(poseVector('stand', 'none'))
  let phase = 0, weight = 0, walking = false
  // the way walked so far, and whether backwards (the phase running down)
  let last: number | null = null, gone = 0, dir = 1

  /** Where a hand is, in the frame of the upper body. */
  const hand = (i: number) => {
    const a = armed[i]
    const p = new THREE.Vector3(0, -FOREARM - 0.1, 0.02).applyEuler(a.elbow.rotation)
    p.y -= UPPER_ARM
    return p.applyEuler(a.shoulder.rotation).add(a.shoulder.position)
  }

  const draw = () => {
    const v = t.now
    const w = phase / CYCLE * Math.PI * 2
    const step = weight * Math.sin(w)
    const drop = v[DROP]
    const sleep = v[SLEEP]
    pivot.rotation.z = sleep * Math.PI / 2
    pivot.position.set(1.8 * sleep, 0.5 * sleep, 0)
    body.position.y = weight * 0.035 * Math.abs(Math.cos(w))
    body.rotation.z = weight * 0.022 * Math.sin(w)
    upper.position.y = HIP - drop
    upper.rotation.set(v[LEAN] + (dir > 0 ? weight * 0.03 : 0), -step * 0.06, 0)
    neck.rotation.x = v[HEAD]

    // the skirts grow short and wide as the body sinks
    const sink = Math.min(1, drop / 0.95)
    lower.scale.set(1 + 0.18 * sink, Math.max(0.2, (HIP - drop + 0.02) / HIP), 1 + 0.25 * sink)
    lap.visible = v[SIT] > 0.5
    spread.visible = v[KNEEL] > 0.4
    spread.scale.set(1, Math.min(1, v[KNEEL]), 1)

    const free = holding === 'none' && posed === 'stand'
    armed.forEach((a, i) => {
      const k = i ? LX : RX
      const swing = free ? (i ? 1 : -1) * step * 0.28 : 0
      a.shoulder.rotation.set(v[k] + swing, 0, v[k + 1])
      a.elbow.rotation.set(v[k + 2] - (free ? Math.max(0, -swing) * 0.6 : 0), 0, 0)
    })
    legs.forEach((limb, i) => {
      const side = i ? -1 : 1
      limb.rotation.x = -SWING * side * step
      // the foot that comes forward is lifted a little
      limb.position.y = HIP + weight * 0.09 * Math.max(0, side * Math.cos(w) * dir)
      limb.visible = drop < 0.25
    })
    sway(SWING * step * HIP * 0.8, -SWING * step * HIP * 0.8)

    for (const h of held) {
      const node = h.node
      if (h.hand === 'both') {
        node.position.copy(hand(0).add(hand(1)).multiplyScalar(0.5))
        node.position.z += holding === 'harp' ? 0.12 : holding === 'trumpet' ? 0.02 : 0.06
        node.position.y += holding === 'loaves' || holding === 'tray' ? 0.08 : holding === 'trumpet' ? 0.04 : 0
      } else if (holding === 'log') node.position.set(-0.5, SHOULDER + 0.28, 0.02)
      else node.position.copy(hand(h.hand === 'right' ? 0 : 1))
      // a thing held stays level while the body leans
      node.rotation.set(-v[LEAN] * 0.8, 0, 0)
    }
  }
  draw()

  return {
    root, kind,
    setPose(pose, carry, instant = true) {
      const before = posed
      posed = pose
      take(carry)
      if (instant) { weight = 0; walking = false; last = null; dir = 1 }
      const down = (pose === 'bow') !== (before === 'bow') && before !== 'sleep' && pose !== 'sleep'
      t.set(poseVector(pose, carry), instant, down ? poseVector('kneel', carry) : null, down ? BOW_SECONDS : POSE_SECONDS)
      draw()
    },
    update(dt) {
      t.step(dt)
      if (!walking) weight = Math.max(0, weight - dt * 3)
      draw()
      return t.moving || (!walking && weight > 0)
    },
    walk(p) {
      walking = p !== null
      if (p === null) last = null
      else {
        if (last === null) gone = 0
        else if (p !== last) { gone += Math.abs(p - last); dir = Math.sign(p - last) }
        phase = last = p
        weight = Math.max(weight, Math.min(1, gone / 0.5))
      }
      draw()
    },
  }
}
