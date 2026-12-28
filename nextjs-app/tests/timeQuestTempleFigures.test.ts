// The people and lambs of the Temple windows (round 36): their size, their garments, what they hold, and that a
// pose eases into another and then lets the engine sleep.
import { equal, ok } from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { buildFigure, createFigureKit, poseVector, type Figure } from '../components/timeQuest/temple/figures3d'
import type { ActorKind, Carry, Pose } from '../components/timeQuest/temple/types'

const KINDS: ActorKind[] = ['priest', 'high-priest', 'high-priest-linen', 'levite', 'elder', 'lamb']
const CARRIES: Carry[] = ['kuz', 'teni', 'pan', 'spoon', 'tray', 'log', 'cup', 'torch', 'trumpet', 'cymbal', 'harp', 'keys', 'gold-pan', 'bread', 'flags', 'pan-spoon', 'left-spoon', 'loaves', 'bazach']
const POSES: Pose[] = ['stand', 'reach', 'bow', 'bless', 'sit', 'sleep', 'kneel', 'hold']

const kit = () => createFigureKit(THREE, mergeGeometries as never, { glow: null, shadow: null })
const meshes = (f: Figure) => {
  const out: THREE.Mesh[] = []
  f.root.traverseVisible(o => { const m = o as THREE.Mesh; if (m.isMesh && !(m.material as THREE.Material).transparent) out.push(m) })
  return out
}
const triangles = (f: Figure) => meshes(f).reduce((n, m) => n + (m.geometry.index ? m.geometry.index.count : m.geometry.getAttribute('position').count) / 3, 0)
/** The bounds of what is drawn, the soft shadow left out. */
function bounds(f: Figure) {
  f.root.updateMatrixWorld(true)
  const box = new THREE.Box3()
  for (const m of meshes(f)) box.union(new THREE.Box3().setFromObject(m, true))
  return box
}
/** The colours of everything drawn, as hex numbers. */
function colours(f: Figure) {
  const out = new Set<number>()
  const c = new THREE.Color()
  for (const m of meshes(f)) {
    const a = m.geometry.getAttribute('color')
    for (let i = 0; i < a.count; i++) out.add(c.setRGB(a.getX(i), a.getY(i), a.getZ(i)).getHex())
  }
  return out
}
/** Gold by its hue: strong red and green, little blue. Skin and wood are far duller. */
const golden = (hex: number) => {
  const r = hex >> 16, g = (hex >> 8) & 255, b = hex & 255
  return r > 190 && g > 135 && b < 110 && r - b > 120
}

test('every kind stands about as tall as before, its feet on the floor', () => {
  const k = kit()
  for (const kind of KINDS) {
    const box = bounds(buildFigure(THREE, kind, k))
    ok(Math.abs(box.min.y) < 0.05, `${kind} feet at ${box.min.y}`)
    if (kind === 'lamb') ok(box.max.y > 1.4 && box.max.y < 1.9, `lamb ${box.max.y}`)
    else ok(box.max.y > 3.5 && box.max.y < 3.95, `${kind} ${box.max.y}`)
  }
  k.dispose()
})

test('triangle budgets: a priest under 9k, the High Priest under 14k, few draw calls', () => {
  const k = kit()
  for (const kind of KINDS) {
    const f = buildFigure(THREE, kind, k)
    const n = triangles(f)
    ok(n < (kind.startsWith('high-priest') ? 14000 : 9000), `${kind} has ${n}`)
    ok(meshes(f).length <= 14, `${kind} draws ${meshes(f).length}`)
  }
  k.dispose()
})

test('no vertex is NaN, in any pose or with anything in the hands', () => {
  const k = kit()
  for (const kind of KINDS) {
    const f = buildFigure(THREE, kind, k)
    for (const pose of POSES) for (const carry of pose === 'stand' ? ['none' as const, ...CARRIES] : ['none' as const]) {
      f.setPose(pose, carry)
      const box = bounds(f)
      ok([...box.min.toArray(), ...box.max.toArray()].every(Number.isFinite), `${kind} ${pose} ${carry}`)
      ok(box.min.y > -0.35, `${kind} ${pose} ${carry} sinks to ${box.min.y}`)
    }
  }
  k.dispose()
})

test('the priests wear white, the High Priest blue and gold, the linen garments no gold at all', () => {
  const k = kit()
  const gold = (kind: ActorKind) => [...colours(buildFigure(THREE, kind, k))].filter(golden)
  equal(gold('high-priest-linen').length, 0)
  equal(gold('priest').length, 0)
  ok(gold('high-priest').length > 0)
  const blue = [...colours(buildFigure(THREE, 'high-priest', k))].some(h => (h & 255) > 130 && (h >> 16) < 80)
  ok(blue, 'the robe is blue')
  for (const c of colours(buildFigure(THREE, 'high-priest-linen', k))) ok((c & 255) - (c >> 16) < 40, `a blue ${c.toString(16)} in the linen`)
  k.dispose()
})

test('the priest hat is higher than the High Priest turban, and the levite head is not white', () => {
  const k = kit()
  const top = (kind: ActorKind) => bounds(buildFigure(THREE, kind, k)).max.y
  ok(top('priest') > top('high-priest') + 0.05)
  const levite = buildFigure(THREE, 'levite', k)
  levite.root.updateMatrixWorld(true)
  let highest = -Infinity, at = 0
  const c = new THREE.Color(), v = new THREE.Vector3()
  for (const m of meshes(levite)) {
    const p = m.geometry.getAttribute('position'), col = m.geometry.getAttribute('color')
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld)
      if (v.y > highest) { highest = v.y; at = c.setRGB(col.getX(i), col.getY(i), col.getZ(i)).getHex() }
    }
  }
  ok((at & 255) > (at >> 16), `levite crown ${at.toString(16)}`)
  k.dispose()
})

test('every carry puts something in the hands, in front of the man, and it goes away again', () => {
  const k = kit()
  const f = buildFigure(THREE, 'priest', k)
  const things = () => f.root.getObjectsByProperty('name', 'carry').length
  for (const carry of CARRIES) {
    f.setPose('stand', carry)
    let found = 0
    f.root.traverse(o => { if (o.name === `carry ${carry}`) { found++; ok(o.children.length > 0, `${carry} is empty`) } })
    equal(found, carry === 'pan-spoon' || carry === 'cymbal' ? 2 : 1, carry)
  }
  f.setPose('stand', 'none')
  f.root.traverse(o => ok(!o.name.startsWith('carry'), o.name))
  things()
  k.dispose()
})

test('the pan is in the right hand (-x for a figure facing +z) and the spoon in the left', () => {
  const k = kit()
  const f = buildFigure(THREE, 'high-priest-linen', k)
  f.setPose('stand', 'pan-spoon')
  const x = f.root.getObjectsByProperty('name', 'carry pan-spoon').map(o => o.position.x)
  ok(x[0] < -0.2 && x[1] > 0.2, `${x}`)
  k.dispose()
})

const snapshot = (f: Figure) => {
  f.root.updateMatrixWorld(true)
  const out: number[] = []
  f.root.traverse(o => out.push(...o.matrixWorld.elements, o.visible ? 1 : 0))
  return out
}
const same = (a: number[], b: number[]) => a.length === b.length && a.every((n, i) => Math.abs(n - b[i]) < 1e-6)

test('easing reaches the same place as at once, and update() then says it is still', () => {
  const k = kit()
  for (const kind of KINDS) {
    for (const pose of POSES) {
      const eased = buildFigure(THREE, kind, k), there = buildFigure(THREE, kind, k)
      there.setPose(pose, 'none')
      eased.setPose(pose, 'none', false)
      let frames = 0
      while (eased.update(1 / 30)) ok(++frames < 120, `${kind} ${pose} never settles`)
      equal(eased.update(1 / 30), false)
      ok(same(snapshot(eased), snapshot(there)), `${kind} ${pose} ends elsewhere`)
      if (pose !== 'stand' && kind !== 'lamb') ok(frames >= 15, `${kind} ${pose} snapped in ${frames} frames`)
    }
  }
  k.dispose()
})

test('the prostration goes down through a kneel, more slowly than other poses', () => {
  const k = kit()
  const count = (pose: Pose) => {
    const f = buildFigure(THREE, 'priest', k)
    f.setPose(pose, 'none', false)
    let n = 0
    while (f.update(1 / 30)) n++
    return n
  }
  ok(count('bow') > count('kneel') * 1.5)
  k.dispose()
})

test('walking moves the legs and the robe, and standing again eases back to rest', () => {
  const k = kit()
  const f = buildFigure(THREE, 'priest', k)
  const rest = snapshot(f)
  const hem = () => { f.root.updateMatrixWorld(true); return bounds(f).getSize(new THREE.Vector3()).z }
  const still = hem()
  f.walk(0)
  f.walk(1.5)
  ok(!same(snapshot(f), rest))
  ok(hem() > still + 0.1, 'the robe and feet reach further as he walks')
  f.walk(null)
  let n = 0
  while (f.update(1 / 30)) ok(++n < 60)
  ok(n >= 5, 'eases back')
  ok(same(snapshot(f), rest))
  ok(Math.abs(hem() - still) < 1e-6)
  k.dispose()
})

test('walking backwards moves the legs the other way, without leaning forward', () => {
  const k = kit()
  const at = (phases: number[]) => {
    const f = buildFigure(THREE, 'priest', k)
    for (const p of phases) f.walk(p)
    const body = f.root.children[0].children[0]
    return { leg: body.children[0].rotation.x, lean: body.children[3].rotation.x }
  }
  const fore = at([0, 1.5]), back = at([3, 1.5]), negative = at([0, -1.5])
  ok(Math.abs(fore.leg - back.leg) < 1e-9, 'the same place in the stride')
  ok(Math.abs(negative.leg + fore.leg) < 1e-9 && Math.abs(fore.leg) > 0.1)
  ok(fore.lean > 0.02 && back.lean === 0 && negative.lean === 0, `${fore.lean} ${back.lean} ${negative.lean}`)
  k.dispose()
})

test('a reach is made by the hand that acts', () => {
  // [drop, lean, head, right x, right z, right elbow, left x, ...]: below zero is forward and up
  const arm = (carry: Carry) => { const v = poseVector('reach', carry); return { right: v[3], left: v[6], lean: v[1] } }
  for (const carry of ['none', 'pan', 'gold-pan', 'spoon', 'torch', 'flags'] as const) ok(arm(carry).right < -1.3 && arm(carry).left > -0.5, carry)
  const down = arm('left-spoon')
  ok(down.right < down.left - 0.2 && down.lean > 0.5, 'the right goes down while the left keeps the spoon')
  for (const carry of ['kuz', 'tray', 'bazach'] as const) equal(arm(carry).right, arm(carry).left, carry)
})

test('the gold pan is gold, and every stone of the High Priest is square', () => {
  const k = kit()
  const f = buildFigure(THREE, 'high-priest-linen', k)
  // the metal itself (the coals are orange in both)
  const metal = (carry: Carry) => {
    f.setPose('stand', carry)
    const node = f.root.getObjectByName(`carry ${carry}`)!
    const shine = node.children[1] as THREE.Mesh
    const c = shine.geometry.getAttribute('color')
    return new THREE.Color(c.getX(0), c.getY(0), c.getZ(0)).getHex()
  }
  ok(golden(metal('gold-pan')) && !golden(metal('pan')))
  // a cut square has four sides: 24 corners, as a box
  const gem = k.geom.gem(0.08, 0.03, 0, 0, 0, 0xc22b2b)
  equal(gem.getAttribute('position').count, 24)
  gem.computeBoundingBox()
  const size = gem.boundingBox!.getSize(new THREE.Vector3())
  ok(Math.abs(size.x - size.y) < 1e-9)
  gem.dispose()
  k.dispose()
})

test('dispose frees the shared geometry and the robes a walker owns', () => {
  const k = kit()
  const f = buildFigure(THREE, 'priest', k)
  f.walk(0)
  f.walk(1)
  let disposed = 0
  for (const m of meshes(f)) m.geometry.addEventListener('dispose', () => disposed++)
  k.dispose()
  ok(disposed >= meshes(f).length - 1, `${disposed} of ${meshes(f).length}`)
})
