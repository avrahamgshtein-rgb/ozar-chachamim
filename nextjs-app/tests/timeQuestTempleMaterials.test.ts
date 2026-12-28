/**
 * The Temple windows' surfaces and shapes: the drawn textures (seamless, no crossing lines of the wrong kind), the
 * hanging cloth and the winged figures, the rounded boxes, the groups, the triangle budgets and what is freed.
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { cherubGeometries, loopOffset, LOOP_OPEN, LOOP_TOP } from '../components/timeQuest/temple/cloth'
import { buildPrimMeshes, createMaterials, matKey, primGeometry, tileOf } from '../components/timeQuest/temple/materials'
import { TEMPLE_SCENES } from '../components/timeQuest/temple/scenes'
import { kaporetPrims } from '../components/timeQuest/temple/scenes/devir'
import * as tex from '../components/timeQuest/temple/textures'
import type { Prim } from '../components/timeQuest/temple/types'

const make = (prims: Prim[]) => {
  const materials = createMaterials(THREE, { roof: true, envMap: null })
  return { materials, ...buildPrimMeshes(THREE, prims, materials, mergeGeometries) }
}

const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.getAttribute('position').count) / 3

function inside(g: THREE.BufferGeometry, lo: number[], hi: number[], slack: number) {
  const pos = g.getAttribute('position')
  for (let i = 0; i < pos.count; i++) {
    const p = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    for (let a = 0; a < 3; a++) {
      assert.ok(Number.isFinite(p[a]), 'NaN')
      assert.ok(p[a] >= lo[a] - slack && p[a] <= hi[a] + slack, `axis ${a}: ${p[a]} outside ${lo[a]}..${hi[a]}`)
    }
  }
}

const DRAPE: Extract<Prim, { k: 'drape' }> = { k: 'drape', lo: [-10, 0, -40], hi: [10, 39, -39.7], m: 'curtain', loop: 'x-' }

test('a drape stays in its box, is pleated, and has no more than 12k vertices', () => {
  const g = primGeometry(THREE, DRAPE)!
  inside(g, DRAPE.lo, DRAPE.hi, 0.1)
  assert.ok(g.getAttribute('position').count < 12000)
  assert.ok(g.getAttribute('color'), 'its folds are shaded')
  const pos = g.getAttribute('position')
  const depths = new Set<number>()
  for (let i = 0; i < pos.count; i++) depths.add(Math.round(pos.getZ(i) * 20))
  assert.ok(depths.size > 4, 'the cloth is not flat')
})

test('a looped drape leaves a real way through at the floor, closed again above', () => {
  for (const loop of ['x-', 'x+'] as const) {
    const g = primGeometry(THREE, { ...DRAPE, loop })!
    const pos = g.getAttribute('position')
    let floor = Infinity, high = Infinity
    for (let i = 0; i < pos.count; i++) {
      const gap = loop === 'x-' ? pos.getX(i) - DRAPE.lo[0] : DRAPE.hi[0] - pos.getX(i)
      if (pos.getY(i) < 0.5) floor = Math.min(floor, gap)
      if (pos.getY(i) > LOOP_TOP + 0.5) high = Math.min(high, gap)
    }
    assert.ok(floor > LOOP_OPEN - 0.4, `${loop}: the floor is open (${floor})`)
    assert.ok(high < 0.01, `${loop}: closed above (${high})`)
  }
  assert.ok(loopOffset(0, 20) > 2.2)
  assert.equal(loopOffset(LOOP_TOP, 20), 0)
  assert.equal(loopOffset(0, 2), loopOffset(0, 2))
})

test('a drape is its own two-sided, shaded mesh, with gold fittings, in its group', () => {
  const made = make([{ ...DRAPE, g: 'second' }, { k: 'box', lo: [0, 0, 0], hi: [1, 1, 1], m: 'gold', g: 'second' }])
  const meshes = made.groups.get('second')!
  const cloth = meshes.find(m => (m.material as THREE.MeshStandardMaterial).vertexColors)!
  assert.equal((cloth.material as THREE.MeshStandardMaterial).side, THREE.DoubleSide)
  assert.ok(meshes.length >= 2, 'the rod, rings and hook are gold meshes of the same group')
  assert.ok(made.groups.get('second')!.every(m => m.visible))
  assert.equal(make([{ ...DRAPE, g: 'first?' }]).groups.get('first?')![0].visible, false)
})

test('animate sways the cloth a little and returns false for a scene without any', () => {
  assert.equal(make([{ k: 'box', lo: [0, 0, 0], hi: [1, 1, 1], m: 'stone' }]).animate(1), false)
  const made = make([DRAPE])
  const cloth = made.meshes.find(m => (m.material as THREE.MeshStandardMaterial).vertexColors)!
  const rest = Float32Array.from(cloth.geometry.getAttribute('position').array)
  assert.equal(made.animate(1.7), true)
  const now = cloth.geometry.getAttribute('position').array
  let most = 0
  for (let i = 0; i < rest.length; i++) most = Math.max(most, Math.abs(now[i] - rest[i]))
  assert.ok(most > 0.005 && most < 0.08, `sway ${most}`)
  made.animate(2.9)
  made.animate(1.7)
  const again = cloth.geometry.getAttribute('position').array
  made.animate(1.7)
  assert.deepEqual(Array.from(again), Array.from(cloth.geometry.getAttribute('position').array))
})

test('a cherub: inside its own measure, turned to its fellow, wings raised, and no face', () => {
  for (const look of ['x+', 'x-'] as const) {
    const h = 1.5, at: [number, number, number] = [2, 1, -5]
    const parts = cherubGeometries(THREE, { k: 'cherub', at, h, look, m: 'gold' })
    const all = mergeGeometries(parts.map(g => g.clone()))!
    const forward = look === 'x+' ? 1 : -1
    const lo = [at[0] - (forward > 0 ? 0.45 : 0.62) * h, at[1] - 0.01, at[2] - 0.46 * h]
    const hi = [at[0] + (forward > 0 ? 0.62 : 0.45) * h, at[1] + 1.05 * h, at[2] + 0.46 * h]
    inside(all, lo, hi, 0.02)
    all.computeBoundingBox()
    const box = all.boundingBox!
    assert.ok(forward > 0 ? box.max.x - at[0] > 0.35 * h : at[0] - box.min.x > 0.35 * h, 'the wings arch forward')
    assert.ok(box.max.y - at[1] > 0.9 * h, 'the wings are raised')
    assert.ok(all.index!.count / 3 < 20000)
  }
  const made = make([{ k: 'cherub', at: [0, 0, 0], h: 1, look: 'x+', m: 'gold' }])
  assert.equal(made.meshes.length, 1)
  assert.ok(made.meshes.every(m => !/face|eye/i.test(m.name)))
})

/** Every edge of a closed skin belongs to exactly two triangles (points at the same place counted as one). */
function open(g: THREE.BufferGeometry): number {
  const pos = g.getAttribute('position'), index = g.index!.array
  const ids = new Map<string, number>()
  const at = (i: number) => {
    const key = [pos.getX(i), pos.getY(i), pos.getZ(i)].map(c => Math.round(c * 1e5)).join()
    if (!ids.has(key)) ids.set(key, ids.size)
    return ids.get(key)!
  }
  const edges = new Map<string, number>()
  for (let t = 0; t < index.length; t += 3) {
    const v = [at(index[t]), at(index[t + 1]), at(index[t + 2])]
    if (v[0] === v[1] || v[1] === v[2] || v[0] === v[2]) continue
    for (let k = 0; k < 3; k++) {
      const key = [v[k], v[(k + 1) % 3]].sort((a, b) => a - b).join()
      edges.set(key, (edges.get(key) ?? 0) + 1)
    }
  }
  return [...edges.values()].filter(n => n !== 2).length
}

/** The volume inside a closed skin: positive when its triangles face outwards. */
function volume(g: THREE.BufferGeometry): number {
  const pos = g.getAttribute('position'), index = g.index!.array
  const v = (i: number) => new THREE.Vector3().fromBufferAttribute(pos, i)
  let six = 0
  for (let t = 0; t < index.length; t += 3) six += v(index[t]).dot(v(index[t + 1]).cross(v(index[t + 2])))
  return six / 6
}

test('the cherubim on the kaporet: closed wings without holes, above the lid, their tips nearly meeting', () => {
  const cherubs = kaporetPrims().filter((p): p is Extract<Prim, { k: 'cherub' }> => p.k === 'cherub')
  assert.equal(cherubs.length, 2)
  const tips: number[] = []
  for (const c of cherubs) {
    // the two wings are the last two parts
    const wings = cherubGeometries(THREE, c).slice(-2)
    for (const g of wings) {
      assert.equal(open(g), 0, 'a hole in a wing')
      assert.ok(volume(g) > 0, 'a wing turned inside out')
      g.computeBoundingBox()
      assert.ok(g.boundingBox!.min.y > c.at[1] + 0.15 * c.h, 'a wing reaches down to the kaporet')
      assert.ok(g.boundingBox!.max.y > c.at[1] + 0.9 * c.h, 'the wings rise above the head')
      tips.push(c.look === 'x+' ? g.boundingBox!.max.x : g.boundingBox!.min.x)
    }
  }
  const middle = (cherubs[0].at[0] + cherubs[1].at[0]) / 2
  for (const x of tips) assert.ok(Math.abs(x - middle) <= 0.15, `tip ${x} is far from the middle`)
  assert.ok(Math.max(...tips) - Math.min(...tips) <= 0.3)
})

test('one block of marble has no joints and its own material; a gold lid is duller than a vessel', () => {
  assert.equal(matKey({ k: 'box', lo: [0, 0, 0], hi: [3.8, 0.125, 2.8], m: 'marble' }), 'marbleWhole')
  assert.equal(matKey({ k: 'box', lo: [0, 0, 0], hi: [20, 1, 9], m: 'marble' }), 'marble')
  assert.equal(tileOf('marbleWhole'), undefined)
  assert.equal(matKey({ k: 'box', lo: [0, 0, 0], hi: [2.5, 0.16, 1.5], m: 'gold' }), 'goldFlat')
  assert.equal(matKey({ k: 'box', lo: [0, 0, 0], hi: [2.5, 1.5, 1.5], m: 'gold' }), 'gold')
})

test('boxes: small ones have rounded edges and never grow; large ones stay plain', () => {
  const small: Prim = { k: 'box', lo: [1, 2, 3], hi: [2, 4, 4], m: 'gold' }
  const big: Prim = { k: 'box', lo: [0, 0, 0], hi: [8, 1, 1], m: 'stone' }
  const g = primGeometry(THREE, small)!
  assert.ok(tris(g) > 12, 'bevelled')
  inside(g, [1, 2, 3], [2, 4, 4], 1e-5)
  g.computeBoundingBox()
  assert.ok(Math.abs(g.boundingBox!.max.x - 2) < 1e-5 && Math.abs(g.boundingBox!.min.y - 2) < 1e-5, 'faces stay on the box')
  assert.equal(tris(primGeometry(THREE, big)!), 12)
  assert.equal(tris(primGeometry(THREE, { k: 'box', lo: [0, 0, 0], hi: [1, 0.1, 1], m: 'gold' })!), 12)
})

test('a material key can be shared between bevelled and plain boxes, vessels and walls', () => {
  const made = make([
    { k: 'box', lo: [0, 0, 0], hi: [1, 1, 1], m: 'gold' },
    { k: 'cyl', at: [0, 1, 0], r: 0.2, h: 1, m: 'gold' },
    { k: 'ball', at: [0, 3, 0], r: 0.3, m: 'gold' },
    { k: 'box', lo: [-20, 0, 0], hi: [-19, 30, 20], m: 'gold' },
  ])
  assert.equal(made.meshes.length, 2, 'vessel gold and wall gold, each one mesh')
  assert.equal(matKey({ k: 'box', lo: [0, 0, 0], hi: [1, 30, 20], m: 'gold' }), 'goldWall')
  assert.equal(tileOf('curtain'), 10)
  assert.equal(tileOf('gold'), undefined)
})

test('setEnv swaps the reflections of materials made before and after, and dispose frees them', () => {
  const room = new THREE.Texture(), hall = new THREE.Texture()
  const materials = createMaterials(THREE, { roof: true, envMap: room, textureSize: 1024 })
  const gold = materials.get('gold'), stone = materials.get('stone')
  assert.equal(gold.envMap, room)
  assert.ok(gold.envMapIntensity < 1, 'the stand-in room is dimmed under a roof')
  materials.setEnv(hall)
  assert.equal(gold.envMap, hall)
  assert.equal(materials.get('silver').envMap, hall)
  assert.equal(stone.envMap, null)
  materials.setEnv(null)
  assert.equal(gold.envMap, null)
  let freed = 0
  gold.addEventListener('dispose', () => freed++)
  materials.dispose()
  assert.equal(freed, 1)
  assert.notEqual(materials.get('gold'), gold)
})

test('every window builds with finite geometry, and the Heichal stays under 160k triangles', () => {
  for (const scene of Object.values(TEMPLE_SCENES)) {
    const made = make(scene.prims)
    let total = 0
    for (const mesh of made.meshes) {
      total += tris(mesh.geometry)
      const pos = mesh.geometry.getAttribute('position').array
      for (let i = 0; i < pos.length; i++) assert.ok(Number.isFinite(pos[i]), `${scene.id}: NaN`)
    }
    if (scene.id === 'heichal' || scene.id === 'devir') assert.ok(total < 160000, `${scene.id}: ${total}`)
  }
})

/** The mean difference between two columns (or rows) of a painting's colours. */
function difference(p: tex.Painting, a: number, b: number, across: boolean): number {
  const n = across ? p.h : p.w
  let sum = 0
  for (let k = 0; k < n; k++) {
    const i = (across ? k * p.w + a : a * p.w + k) * 4, j = (across ? k * p.w + b : b * p.w + k) * 4
    for (let c = 0; c < 3; c++) sum += Math.abs(p.color[i + c] - p.color[j + c])
  }
  return sum / (n * 3)
}

test('the drawn textures repeat without a seam', () => {
  const s = 128
  const list: [string, tex.Painting, boolean][] = [
    ['ashlar', tex.ashlar(s, 0xd6bf94, 3), true],
    ['paving', tex.paving(s, 0xc3a67e, 3), true],
    ['marble', tex.marble(s, 0xf1ebdd, 3), true],
    ['plaster', tex.plaster(s, 0xf1ece0, 3), true],
    ['block', tex.stoneBlock(s, 0xeae2d0, 3), true],
    ['timber', tex.timber(s, 0x8d5d33, 3), true],
    ['gold', tex.goldPanels(s, 3), true],
    ['metal', tex.metal(s, 0xffcd5e, 0.3, null, 3), true],
    ['linen', tex.cloth(s, 0xf4efe1, 40, 3), true],
    ['bread', tex.crust(s, 3), true],
    ['coals', tex.coals(s, 3), true],
    ['grains', tex.grains(s, 0x8d877e, 1, 0.6, 3), true],
    ['rope', tex.twist(s, 0xb59a66, 3), true],
    // the parochet repeats across only
    ['parochet', tex.parochet(s, s * 2, 3), false],
  ]
  for (const [name, p, both] of list) {
    for (const across of both ? [true, false] : [true]) {
      const last = (across ? p.w : p.h) - 1
      let usual = 0
      for (let i = 0; i < last; i++) usual += difference(p, i, i + 1, across)
      usual /= last
      // the seam may cross a joint, but is no worse than the sharpest step inside the picture
      let sharpest = 0
      for (let i = 0; i < last; i++) sharpest = Math.max(sharpest, difference(p, i, i + 1, across))
      const seam = difference(p, last, 0, across)
      assert.ok(seam <= Math.max(usual * 3, sharpest) + 1, `${name} ${across ? 'across' : 'up'}: seam ${seam}, usual ${usual}, sharpest ${sharpest}`)
    }
    assert.ok(p.data.some(v => v > 0))
  }
})

test('the parochet is blue, purple and scarlet, deep and calm', () => {
  const p = tex.parochet(128, 256, 5)
  let blue = 0, red = 0, purple = 0
  for (let i = 0; i < p.color.length; i += 4) {
    const [r, g, b] = [p.color[i], p.color[i + 1], p.color[i + 2]]
    if (b > r * 1.7) blue++
    else if (r > b * 1.7 && g < r * 0.5) red++
    else if (b > g * 1.4 && r > g * 1.4) purple++
  }
  const n = p.color.length / 4
  assert.ok(blue > n * 0.04 && red > n * 0.04 && purple > n * 0.2, `${blue} ${red} ${purple}`)
})
