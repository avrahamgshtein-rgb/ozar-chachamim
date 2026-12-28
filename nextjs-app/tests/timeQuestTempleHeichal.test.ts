/** The Heichal's window: the contract's rules, and the facts the picture has to keep. */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  ALTAR_AT, HEICHAL, LAMP_X, MENORAH_AT, MENORAH_HEIGHT, TABLE,
  breadPrims, menorahPrims, slidingBreadPrims, stonePrims, tablePrims, goldAltarPrims,
} from '../components/timeQuest/temple/scenes/heichal'
import { validateScene } from '../components/timeQuest/temple/validate'
import { stateAfter, stepWalks } from '../components/timeQuest/temple/serviceState'
import type { Prim } from '../components/timeQuest/temple/types'

const sources = JSON.parse(readFileSync('../data/time-quest-temple-sources.json', 'utf8'))

test('keeps every rule of a Temple scene', () => {
  assert.deepEqual(validateScene(HEICHAL, sources.texts), [])
})

test('the drawn prims are the ones measured here', () => {
  const drawn = new Set(HEICHAL.prims.map(p => JSON.stringify(p)))
  for (const p of [...menorahPrims(), ...stonePrims(), ...tablePrims(), ...breadPrims(), ...goldAltarPrims()])
    assert.ok(drawn.has(JSON.stringify(p)))
  assert.ok(HEICHAL.prims.length < 300)
})

test('the menorah: in the south, seven flames across the width, 3 amot high', () => {
  assert.ok(MENORAH_AT[0] < 0 && TABLE.lo[0] > 0)
  assert.equal(MENORAH_AT[0], -7.5)
  assert.equal(MENORAH_HEIGHT, 3)
  const flames = HEICHAL.flames.filter(f => f.group?.startsWith('menorah'))
  assert.equal(flames.length, 7)
  assert.equal(HEICHAL.flames.length, 7)
  assert.deepEqual(flames.map(f => f.at[0]), LAMP_X)
  assert.equal(new Set(flames.map(f => f.at[2])).size, 1)
  assert.equal(new Set(flames.map(f => f.at[1])).size, 1)
  assert.equal(flames.filter(f => f.group === 'menorah').length, 2)
})

test('the menorah: 22 goblets, 11 knobs, 9 flowers (Rambam 3:3)', () => {
  const prims = menorahPrims()
  const goblets = prims.filter(p => p.k === 'cyl' && (p.rTop ?? p.r) < p.r)
  const balls = prims.filter((p): p is Extract<Prim, { k: 'ball' }> => p.k === 'ball')
  assert.equal(goblets.length, 22)
  assert.equal(balls.filter(p => Array.isArray(p.r) && p.r[1] > p.r[0]).length, 11)
  assert.equal(balls.filter(p => Array.isArray(p.r) && p.r[1] < p.r[0]).length, 9)
})

test('the stone has three steps before the menorah', () => {
  const steps = stonePrims()
  assert.equal(steps.length, 3)
  const tops = steps.map(p => (p.k === 'box' ? p.hi[1] : 0))
  assert.deepEqual(tops, [...tops].sort((a, b) => a - b))
  assert.equal(new Set(tops).size, 3)
  for (const p of steps) assert.ok(p.k === 'box' && p.lo[2] > MENORAH_AT[2])
})

test('the table is 2 by 1 by 1.5, along the house, with two stacks of six', () => {
  assert.deepEqual([TABLE.hi[0] - TABLE.lo[0], TABLE.hi[1] - TABLE.lo[1], TABLE.hi[2] - TABLE.lo[2]], [1, 1.5, 2])
  const loaves = breadPrims().filter(p => p.k === 'box' && p.m === 'bread' && p.hi[0] - p.lo[0] > 0.5)
  assert.equal(loaves.length, 12)
  assert.equal(breadPrims().filter(p => p.k === 'rod' && p.a[2] !== p.b[2]).length, 28)
})

test('the golden altar is 1 by 1 by 2, between the two and nearer the door', () => {
  const body = goldAltarPrims()[0]
  assert.ok(body.k === 'box')
  if (body.k === 'box') assert.deepEqual([body.hi[0] - body.lo[0], body.hi[1] - body.lo[1], body.hi[2] - body.lo[2]], [1, 2, 1])
  assert.equal(ALTAR_AT[0], 0)
  assert.ok(ALTAR_AT[2] > MENORAH_AT[2] && ALTAR_AT[2] > (TABLE.lo[2] + TABLE.hi[2]) / 2)
})

test('the three vessels and the stone stand in the inner third', () => {
  const inner = -40 + 40 / 3
  for (const p of [...menorahPrims(), ...stonePrims(), ...tablePrims(), ...goldAltarPrims()]) {
    const zs = p.k === 'box' || p.k === 'slope' || p.k === 'drape' ? [p.lo[2], p.hi[2]] : p.k === 'rod' ? [p.a[2], p.b[2]] : [p.at[2]]
    for (const z of zs) assert.ok(z > -40 && z <= inner, `z ${z}`)
  }
})

test('beyond the parochet there is only the inner curtain, an amah behind it, and its floor', () => {
  const beyond = HEICHAL.prims.filter(p => (p.k === 'box' || p.k === 'slope' || p.k === 'drape' ? p.lo[2] : p.k === 'rod' ? Math.min(p.a[2], p.b[2]) : p.at[2]) < -40.5)
  const curtains = HEICHAL.prims.filter((p): p is Extract<Prim, { k: 'drape' }> => p.k === 'drape')
  assert.equal(curtains.length, 2)
  assert.equal(Math.round((curtains[0].lo[2] - curtains[1].hi[2]) * 1000) / 1000, 1)
  assert.deepEqual(curtains.map(c => c.loop), ['x-', 'x+'])
  assert.ok(beyond.every(p => p.k === 'drape' || (p.k === 'box' && p.m === 'pave')))
  assert.ok(Math.min(...HEICHAL.prims.map(p => (p.k === 'box' || p.k === 'drape' ? p.lo[2] : 0))) >= -41.3)
})

test('four services, eight things, six stands, four questions', () => {
  assert.deepEqual(HEICHAL.services.map(s => [s.id, s.steps.length]), [['menorah', 6], ['incense', 4], ['bread', 6], ['bow', 3]])
  assert.equal(HEICHAL.things.length, 8)
  assert.equal(HEICHAL.stands.length, 6)
  assert.equal(HEICHAL.quiz.length, 4)
  assert.equal(HEICHAL.access, 'view')
  assert.ok(HEICHAL.entry.lead?.includes('{guide}'))
  assert.ok(HEICHAL.actors.every(a => (a.kind === 'priest' || a.kind === 'high-priest') && a.hidden))
})

test('the parochet is a curtain fastened back at the south, and its card leads into the Holy of Holies', () => {
  const curtain = HEICHAL.prims.find(p => p.k === 'drape')
  assert.ok(curtain && curtain.k === 'drape' && curtain.loop === 'x-' && curtain.lo[2] === -40)
  assert.equal(HEICHAL.cards.parochet.go?.place, 'devir')
})

test('the exchange of the bread: four in and four before them, and the bread is never off the table', () => {
  const bread = HEICHAL.services.find(s => s.id === 'bread')!
  const after = (i: number) => stateAfter(HEICHAL, bread, i)
  assert.ok(bread.steps[0].quote.text.includes('ביום השבת'))
  const shown = after(1).actors
  const moving = Object.entries(shown).filter(([, a]) => !a.hidden).map(([id]) => id)
  assert.equal(moving.length, 8)
  for (const id of moving.filter(i => i.startsWith('take'))) assert.ok(shown[id].at[0] < TABLE.lo[0])
  for (const id of moving.filter(i => i.startsWith('bring'))) assert.ok(shown[id].at[0] > TABLE.hi[0])
  bread.steps.forEach((step, i) => {
    const g = after(i).groups
    assert.notEqual(g.bread, g['bread-slide?'], step.id)
  })
  assert.equal(after(bread.steps.length - 1).groups.bread, true)
  // the bringers set out after those who take, and all eight are seen walking out
  for (const m of bread.steps[1].moves) assert.equal((m.after ?? 0) > 0, m.actor.startsWith('bring'), m.actor)
  const left = Object.entries(after(bread.steps.length - 1).actors).filter(([, a]) => !a.hidden).map(([id]) => id)
  assert.equal(left.length, 8)
  assert.equal(slidingBreadPrims().length, 2 * 2 * 18)
})

test('the High Priest, held by three, bows; he leaves and the appointed one enters; then the brothers', () => {
  const bow = HEICHAL.services.find(s => s.id === 'bow')!
  const actors = stateAfter(HEICHAL, bow, 0).actors
  assert.equal(Object.values(actors).filter(a => !a.hidden).length, 4)
  assert.ok(actors['take-1'].at[0] > actors.kohen.at[0] && actors['take-2'].at[0] < actors.kohen.at[0])
  assert.equal(actors.kohen.pose, 'bow')
  const next = stateAfter(HEICHAL, bow, 1).actors
  assert.equal(next.kohen.hidden, true)
  assert.deepEqual(Object.entries(next).filter(([, a]) => !a.hidden).map(([id]) => id), ['priest-a'])
  assert.equal(next['priest-a'].pose, 'bow')
  // the curtain he lifts is the doorway's, not the one drawn here, so its word stays out
  assert.equal(bow.steps[1].quote.text, 'נכנס, והשתחוה, ויצא')
})

test('no walk in the hall takes longer than a step may', () => {
  for (const service of HEICHAL.services) service.steps.forEach((_, i) => assert.ok(stepWalks(HEICHAL, service, i).seconds <= 11.01, `${service.id} ${i}`))
})
