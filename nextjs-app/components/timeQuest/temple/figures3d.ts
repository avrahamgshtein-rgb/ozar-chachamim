/**
 * The people and the lambs of a Temple window: low, plain figures with no faces. A priest wears white (tunic,
 * cap, a sash with a narrow coloured band) and stands barefoot. Every part is coloured by its vertices, so one
 * material draws them all and a figure costs a handful of draw calls. three.js is handed in.
 *
 * A figure is built facing +z, its feet at y = 0, about 3.6 amot tall.
 */
import type * as T from 'three'
import type { Merge } from './materials'
import type { ActorKind, Carry, Pose } from './types'

type Three = typeof import('three')

const SKIN = 0xc99b72, WHITE = 0xf4f1e8, BLUE = 0x2b3f8c, PURPLE = 0x5f2577, SCARLET = 0x9c2436
const GOLD = 0xe8b23c, SILVER = 0xcfd4dc, WOODEN = 0x7a5434, COAL = 0xff6a14, BREAD = 0xc8893f, CLOTH = 0xe7ddc4, IRON = 0x5a5048

const CLOTHES: Record<Exclude<ActorKind, 'lamb'>, { robe: number; head: number }> = {
  priest: { robe: WHITE, head: WHITE },
  levite: { robe: 0x75849a, head: 0x5c6880 },
  elder: { robe: 0x8a6440, head: 0xcbb894 },
}

/** Heights, in amot. */
const HIP = 1.9, SHOULDER = 2.85, ARM = 1.3, HALF = 0.55

export interface Figure {
  root: T.Group
  kind: ActorKind
  setPose(pose: Pose, carry: Carry): void
  /** A walking bob; 0 stands still. */
  bob(height: number): void
}

/** Geometry and materials shared by all the figures of one window. */
export function createFigureKit(THREE: Three, merge: Merge, textures: { glow: T.Texture | null; shadow: T.Texture | null }) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 })
  // gold and silver in the hands glint without needing the room's reflection
  const shiny = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.45, emissive: 0x1c1206 })
  const flame = new THREE.SpriteMaterial({ map: textures.glow, color: 0xffb050, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })
  const shadow = new THREE.MeshBasicMaterial({ map: textures.shadow, color: 0x000000, transparent: true, opacity: textures.shadow ? 0.55 : 0.25, depthWrite: false })
  const shadowGeo = new THREE.CircleGeometry(1, 20)
  shadowGeo.rotateX(-Math.PI / 2)
  const cache = new Map<string, T.BufferGeometry>()

  const paint = (g: T.BufferGeometry, hex: number) => {
    const c = new THREE.Color(hex)
    const n = g.getAttribute('position').count
    const data = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) { data[i * 3] = c.r; data[i * 3 + 1] = c.g; data[i * 3 + 2] = c.b }
    g.setAttribute('color', new THREE.BufferAttribute(data, 3))
    return g
  }
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, hex: number) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex)
  const tube = (top: number, bottom: number, h: number, x: number, y: number, z: number, hex: number, seg = 10) =>
    paint(new THREE.CylinderGeometry(top, bottom, h, seg).translate(x, y, z), hex)
  const ball = (rx: number, ry: number, rz: number, x: number, y: number, z: number, hex: number) =>
    paint(new THREE.SphereGeometry(1, 10, 8).scale(rx, ry, rz).translate(x, y, z), hex)

  const part = (key: string, make: () => T.BufferGeometry[]) => {
    let g = cache.get(key)
    if (!g) {
      const parts = make()
      const merged = parts.length === 1 ? parts[0] : merge(parts, false)
      if (merged && parts.length > 1) for (const p of parts) p.dispose()
      cache.set(key, (g = merged ?? parts[0]))
    }
    return g
  }

  return {
    THREE, material, shiny, flame, shadow, shadowGeo, part, box, tube, ball,
    dispose() {
      for (const g of cache.values()) g.dispose()
      cache.clear()
      shadowGeo.dispose()
      material.dispose(); shiny.dispose(); flame.dispose(); shadow.dispose()
    },
  }
}
export type FigureKit = ReturnType<typeof createFigureKit>

/** What is held, built around its own middle. */
function carried(kit: FigureKit, carry: Carry): T.Object3D | null {
  const { THREE, box, tube, ball, part } = kit
  const make = (parts: () => T.BufferGeometry[], shine = false) => new THREE.Mesh(part(`carry ${carry}`, parts), shine ? kit.shiny : kit.material)
  switch (carry) {
    case 'none': return null
    case 'kuz': return make(() => [ball(0.17, 0.2, 0.17, 0, 0, 0, GOLD), tube(0.08, 0.06, 0.18, 0, 0.26, 0, GOLD), tube(0.03, 0.05, 0.3, 0.2, 0.06, 0, GOLD, 6)], true)
    case 'teni': return make(() => [tube(0.3, 0.2, 0.26, 0, 0, 0, GOLD), tube(0.32, 0.32, 0.04, 0, 0.14, 0, GOLD)], true)
    case 'pan': return make(() => [tube(0.3, 0.24, 0.14, 0, 0, 0, SILVER), ball(0.22, 0.09, 0.22, 0, 0.09, 0, COAL), box(0.1, 0.06, 0.45, 0, 0, -0.4, SILVER)], true)
    case 'spoon': return make(() => [ball(0.22, 0.09, 0.28, 0, 0, 0, GOLD), ball(0.2, 0.12, 0.25, 0, 0.07, 0, GOLD), box(0.07, 0.05, 0.3, 0, 0, -0.35, GOLD)], true)
    case 'tray': return make(() => [box(1, 0.08, 0.6, 0, 0, 0, GOLD), box(0.9, 0.14, 0.52, 0, 0.11, 0, CLOTH)])
    case 'log': return make(() => [paint(THREE, new THREE.CylinderGeometry(0.19, 0.19, 1.7, 8).rotateX(Math.PI / 2), WOODEN)])
    case 'cup': return make(() => [tube(0.17, 0.09, 0.2, 0, 0.1, 0, GOLD), tube(0.04, 0.04, 0.12, 0, -0.05, 0, GOLD, 6), tube(0.12, 0.13, 0.04, 0, -0.12, 0, GOLD)], true)
    case 'torch': {
      const g = new THREE.Group()
      g.add(make(() => [tube(0.08, 0.05, 1.2, 0, 0.3, 0, WOODEN, 6), tube(0.13, 0.09, 0.18, 0, 0.95, 0, IRON, 8)]))
      const fire = new THREE.Sprite(kit.flame)
      fire.position.set(0, 1.3, 0)
      fire.scale.set(0.7, 1, 1)
      g.add(fire)
      return g
    }
    case 'trumpet': return make(() => [paint(THREE, new THREE.CylinderGeometry(0.2, 0.035, 1, 10).rotateX(Math.PI / 2).translate(0, 0, 0.5), SILVER)], true)
    case 'cymbal': return make(() => [
      paint(THREE, new THREE.CylinderGeometry(0.26, 0.26, 0.04, 14).rotateZ(Math.PI / 2).translate(-0.18, 0, 0), GOLD),
      paint(THREE, new THREE.CylinderGeometry(0.26, 0.26, 0.04, 14).rotateZ(Math.PI / 2).translate(0.18, 0, 0), GOLD),
    ], true)
    case 'harp': return make(() => [
      box(0.09, 0.9, 0.09, -0.32, 0.15, 0, WOODEN), box(0.09, 0.9, 0.09, 0.32, 0.15, 0, WOODEN),
      box(0.74, 0.24, 0.16, 0, -0.33, 0, WOODEN), box(0.74, 0.07, 0.07, 0, 0.62, 0, WOODEN),
      ...[-0.18, -0.06, 0.06, 0.18].map(x => box(0.015, 0.82, 0.015, x, 0.2, 0, GOLD)),
    ])
    case 'keys': return make(() => [
      paint(THREE, new THREE.TorusGeometry(0.14, 0.025, 6, 14), GOLD),
      box(0.05, 0.34, 0.04, -0.07, -0.28, 0, IRON), box(0.05, 0.4, 0.04, 0.07, -0.31, 0, IRON), box(0.14, 0.06, 0.04, 0.1, -0.48, 0, IRON),
    ])
    case 'bread': return make(() => [box(0.8, 0.18, 0.4, 0, 0, 0, BREAD), box(0.12, 0.2, 0.4, -0.45, 0.08, 0, BREAD), box(0.12, 0.2, 0.4, 0.45, 0.08, 0, BREAD)])
    case 'flags': return make(() => [tube(0.035, 0.035, 0.8, 0, 0.3, 0, WOODEN, 6), box(0.04, 0.55, 0.8, 0, 0.45, 0.42, WHITE)])
  }
}

function paint(THREE: Three, g: T.BufferGeometry, hex: number): T.BufferGeometry {
  const c = new THREE.Color(hex)
  const n = g.getAttribute('position').count
  const data = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) { data[i * 3] = c.r; data[i * 3 + 1] = c.g; data[i * 3 + 2] = c.b }
  g.setAttribute('color', new THREE.BufferAttribute(data, 3))
  return g
}

function lamb(kit: FigureKit): Figure {
  const { THREE, box, ball, part } = kit
  const root = new THREE.Group()
  const body = new THREE.Group()
  const wool = 0xece6d8, face = 0xd9cdb8, leg = 0xb7a88f
  body.add(new THREE.Mesh(part('lamb', () => [
    ball(0.42, 0.45, 0.78, 0, 0.92, 0, wool),
    ball(0.23, 0.25, 0.33, 0, 1.38, 0.78, face),
    ball(0.25, 0.2, 0.22, 0, 1.55, 0.68, wool),
    box(0.16, 0.07, 0.11, -0.27, 1.45, 0.68, face), box(0.16, 0.07, 0.11, 0.27, 1.45, 0.68, face),
    ...[[-0.23, -0.45], [0.23, -0.45], [-0.23, 0.45], [0.23, 0.45]].map(([x, z]) => box(0.14, 0.65, 0.14, x, 0.33, z, leg)),
    ball(0.14, 0.14, 0.17, 0, 1.05, -0.8, wool),
  ]), kit.material))
  const shade = new THREE.Mesh(kit.shadowGeo, kit.shadow)
  shade.position.y = 0.04
  shade.scale.set(0.75, 1, 1.15)
  root.add(body, shade)
  return {
    root, kind: 'lamb',
    setPose(pose) {
      const lying = pose === 'sleep'
      body.rotation.z = lying ? Math.PI / 2 : 0
      body.position.set(lying ? 0.9 : 0, lying ? 0.45 : pose === 'sit' || pose === 'kneel' ? -0.45 : 0, 0)
    },
    bob(height) { body.position.y = height },
  }
}

export function buildFigure(THREE: Three, kind: ActorKind, kit: FigureKit): Figure {
  if (kind === 'lamb') return lamb(kit)
  const { robe, head } = CLOTHES[kind]
  const { box, tube, ball, part } = kit

  const root = new THREE.Group()
  const pivot = new THREE.Group() // lies the whole body down
  const body = new THREE.Group() // bobs
  const upper = new THREE.Group() // bends at the hips
  upper.position.y = HIP

  const skirt = new THREE.Mesh(part(`${kind} skirt`, () => [
    tube(0.42, HALF, HIP - 0.14, 0, (HIP + 0.14) / 2, 0, robe, 14),
    box(0.2, 0.14, 0.42, -0.2, 0.07, 0.16, SKIN), box(0.2, 0.14, 0.42, 0.2, 0.07, 0.16, SKIN),
  ]), kit.material)

  const torso = new THREE.Mesh(part(`${kind} torso`, () => {
    // built from the hips up
    const parts = [
      tube(0.46, 0.42, 0.98, 0, 0.49, 0, robe, 12),
      ball(0.54, 0.22, 0.34, 0, 0.95, 0, robe),
      tube(0.13, 0.14, 0.16, 0, 1.13, 0, SKIN, 8),
      ball(0.29, 0.31, 0.29, 0, 1.38, 0, SKIN),
    ]
    if (kind === 'priest') {
      parts.push(
        tube(0.27, 0.32, 0.22, 0, 1.6, 0, head, 12), ball(0.27, 0.17, 0.27, 0, 1.7, 0, head),
        // the sash, embroidered: a linen girdle with a narrow band of three colours, and its end hanging in front
        tube(0.45, 0.445, 0.16, 0, 0.14, 0, WHITE, 14),
        tube(0.462, 0.46, 0.035, 0, 0.19, 0, BLUE, 14), tube(0.462, 0.46, 0.035, 0, 0.145, 0, PURPLE, 14), tube(0.462, 0.46, 0.035, 0, 0.1, 0, SCARLET, 14),
        box(0.13, 0.75, 0.05, 0.12, -0.28, 0.5, WHITE), box(0.03, 0.75, 0.055, 0.12, -0.28, 0.502, PURPLE),
      )
    } else {
      parts.push(
        ball(0.34, 0.24, 0.34, 0, 1.56, -0.03, head),
        box(0.56, 0.66, 0.1, 0, 1.22, -0.28, head),
        tube(0.45, 0.445, 0.12, 0, 0.12, 0, head, 12),
      )
    }
    return parts
  }), kit.material)
  upper.add(torso)

  const armGeo = part(`${kind} arm`, () => [tube(0.15, 0.11, ARM - 0.16, 0, -(ARM - 0.16) / 2, 0, robe, 8), ball(0.11, 0.13, 0.11, 0, -ARM + 0.06, 0, SKIN)])
  const arms = [-1, 1].map(side => {
    const arm = new THREE.Mesh(armGeo, kit.material)
    arm.position.set(side * 0.55, SHOULDER - HIP, 0)
    upper.add(arm)
    return arm
  })
  const [right, left] = arms // built facing +z, his right hand is at -x

  // the lap of one who sits
  const lap = new THREE.Mesh(part(`${kind} lap`, () => [box(0.82, 0.3, 0.95, 0, 0.95, 0.5, robe)]), kit.material)
  lap.visible = false

  body.add(skirt, upper, lap)
  pivot.add(body)
  const shade = new THREE.Mesh(kit.shadowGeo, kit.shadow)
  shade.position.y = 0.04
  shade.scale.set(0.85, 1, 0.85)
  root.add(pivot, shade)

  let held: T.Object3D | null = null
  let holding: Carry = 'none'

  const hold = (carry: Carry, pose: Pose) => {
    if (carry !== holding) {
      if (held) held.removeFromParent()
      held = carried(kit, carry)
      holding = carry
      if (held) upper.add(held)
    }
    if (!held) return
    held.position.set(0, 0.45, 0.82)
    if (carry === 'log') held.position.set(-0.52, 1.22, 0.05)
    else if (carry === 'torch' || carry === 'flags') held.position.set(-0.6, 1.25, 0.75)
    else if (carry === 'trumpet') held.position.set(0, 1.28, 0.3)
    else if (carry === 'keys') held.position.set(-0.55, 0.3, 0.6)
    else if (pose === 'bow') held.position.set(0, 0.2, 0.7)
    else if (pose === 'reach') held.position.set(0.45, 0.4, 0.75)
  }

  return {
    root, kind,
    setPose(pose, carry) {
      pivot.rotation.z = 0
      pivot.position.set(0, 0, 0)
      upper.rotation.x = 0
      let drop = 0, squat = 1
      // [right x, left x, spread]: a negative x swings an arm forwards and up
      let r = 0, l = 0, spread = 0.07

      if (carry !== 'none') {
        r = l = -1.05
        spread = -0.12
        if (carry === 'log') { r = -2.75; l = 0; spread = 0.07 }
        else if (carry === 'torch' || carry === 'flags') { r = -2.2; l = 0; spread = 0.07 }
        else if (carry === 'trumpet') { r = l = -2.05; spread = -0.3 }
        else if (carry === 'keys') { r = -0.8; l = 0; spread = 0.07 }
      }
      if (pose === 'hold' && carry === 'none') { r = l = -1.05; spread = -0.08 }
      else if (pose === 'reach') { if (carry === 'none') { r = -2.4; l = 0 } else l = -2.4 }
      else if (pose === 'bless') { r = l = -2.95; spread = 0.32 }
      else if (pose === 'bow') { squat = 0.3; drop = HIP * 0.7; upper.rotation.x = 1.5; r = l = -3.0; spread = 0.1 }
      else if (pose === 'kneel') { squat = 0.45; drop = HIP * 0.55 }
      else if (pose === 'sit') { squat = 0.5; drop = HIP * 0.48; if (carry === 'none') r = l = -0.55 }
      else if (pose === 'sleep') {
        // on his side, the middle of him over the place he lies
        pivot.rotation.z = Math.PI / 2
        pivot.position.set(1.8, HALF, 0)
      }

      skirt.scale.set(squat < 1 ? 1.15 : 1, squat, squat < 1 ? 1.25 : 1)
      upper.position.y = HIP - drop
      right.rotation.set(r, 0, -spread)
      left.rotation.set(l, 0, spread)
      lap.visible = pose === 'sit'
      hold(carry, pose)
    },
    bob(height) { body.position.y = height },
  }
}
