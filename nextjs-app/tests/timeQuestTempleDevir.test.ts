/** The Holy of Holies window: the contract's rules, and everything about the picture that can be measured. */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  ARK, CUT_HEIGHT, DEVIR, HOH_END, HOH_START, HOLY_END, OPENING_X, SHETIYA,
  arkPrims, curtainPrims, firstWallPrims, kaporetPrims, panPrims,
} from '../components/timeQuest/temple/scenes/devir'
import { validateScene } from '../components/timeQuest/temple/validate'
import { MAX_BACK_STEP_SECONDS, movePath, stateAfter, stepWalks } from '../components/timeQuest/temple/serviceState'
import { labelHidden } from '../components/timeQuest/temple/templeProgress'
import type { Prim, Vec3 } from '../components/timeQuest/temple/types'

const sources = JSON.parse(readFileSync('../data/time-quest-temple-sources.json', 'utf8'))
type Drape = Extract<Prim, { k: 'drape' }>
type Box = Extract<Prim, { k: 'box' }>
const drapes = (g: string) => DEVIR.prims.filter((p): p is Drape => p.k === 'drape' && p.g === g)

test('keeps every rule of a Temple scene, and the Holy of Holies is only looked into', () => {
  assert.deepEqual(validateScene(DEVIR, sources.texts), [])
  assert.equal(DEVIR.access, 'view')
  assert.ok(DEVIR.entry.lead?.includes('{guide}'))
})

test('the rooms: the Holy ends at -40, an amah, and twenty by twenty (Middot 4:7)', () => {
  assert.equal(HOLY_END - HOH_START, 1)
  assert.equal(HOH_START - HOH_END, 20)
  assert.equal(DEVIR.size.lo[2], HOH_END)
  const west = DEVIR.prims.find(p => p.k === 'box' && p.hi[2] === HOH_END) as Box
  assert.ok(west)
})

test('two curtains an amah apart, the outer open at the south and the inner at the north (Yoma 5:1)', () => {
  const whole = drapes('second')
  assert.equal(whole.length, 2)
  const [outer, inner] = [...whole].sort((a, b) => b.lo[2] - a.lo[2])
  assert.equal(Math.round((outer.lo[2] - inner.hi[2]) * 1000) / 1000, 1)
  assert.equal(outer.loop, 'x-')
  assert.equal(inner.loop, 'x+')
  // the whole width of the house
  for (const d of whole) assert.deepEqual([d.lo[0], d.hi[0]], [-10, 10])
  assert.ok(OPENING_X < 10 && OPENING_X > 5)
  // the low copy for the view from above stands where the whole one does
  assert.deepEqual(drapes('short').map(d => [d.lo, d.hi[2], d.loop]), whole.map(d => [d.lo, d.hi[2], d.loop]))
  for (const d of drapes('short')) assert.equal(d.hi[1], CUT_HEIGHT)
  assert.equal(curtainPrims().length, 4)
})

test('every stand draws exactly one copy of the curtains, and a stand beyond the wall cuts it', () => {
  for (const stand of DEVIR.stands) {
    const cut = new Set(stand.cut ?? [])
    assert.equal(Number(cut.has('second')) + Number(cut.has('short')), 1, stand.id)
    if (stand.at[0] < -10) assert.ok(cut.has('south') && stand.lift, stand.id)
  }
  assert.ok(DEVIR.stands.find(s => s.id === 'above')!.cut!.includes('top'))
})

test('the stone is three fingers high, in the west of the room (Yoma 5:2; Rambam 4:1)', () => {
  assert.equal(SHETIYA.hi[1], 3 / 24)
  assert.ok((SHETIYA.lo[2] + SHETIYA.hi[2]) / 2 < (HOH_START + HOH_END) / 2)
})

test('the Ark and the kaporet keep their measures (Exodus 25)', () => {
  const body = arkPrims()[0] as Box
  assert.deepEqual([body.hi[0] - body.lo[0], body.hi[1] - body.lo[1], body.hi[2] - body.lo[2]], [ARK.length, ARK.height, ARK.width])
  assert.deepEqual([ARK.length, ARK.height, ARK.width], [2.5, 1.5, 1.5])
  assert.equal(body.lo[1], SHETIYA.hi[1])
  const lid = kaporetPrims()[0] as Box
  assert.deepEqual([lid.hi[0] - lid.lo[0], lid.hi[2] - lid.lo[2]], [2.5, 1.5])
  assert.equal(lid.lo[1], body.hi[1])
  const cherubs = kaporetPrims().filter(p => p.k === 'cherub')
  assert.equal(cherubs.length, 2)
  // facing one another
  for (const c of cherubs) if (c.k === 'cherub') assert.equal(c.look, c.at[0] < 0 ? 'x+' : 'x-')
  // two poles, running east to west, that stay inside the inner room: no swelling in the cloth
  const poles = arkPrims().filter(p => p.k === 'rod' && p.a[2] !== p.b[2] && p.r === 0.09)
  assert.equal(poles.length, 2)
  for (const p of poles) if (p.k === 'rod') assert.ok(p.a[2] > HOH_END && p.b[2] < HOH_START)
  assert.ok(arkPrims().every(p => !('m' in p) || p.m !== 'curtain'))
  // Solomon's inner room was twenty high (I Kings 6:20)
  assert.ok(firstWallPrims().some(p => p.k === 'box' && p.lo[1] === 20 && p.lo[2] === HOH_END && p.hi[2] === HOH_START))
})

test('the First Temple is hidden until it is shown, and shown all at once', () => {
  const first = [...firstWallPrims(), ...arkPrims(), ...kaporetPrims()]
  assert.ok(first.every(p => p.g === 'first?'))
  assert.equal(firstWallPrims().filter(p => p.k === 'drape').length, 1)
  const wall = firstWallPrims().filter((p): p is Box => p.k === 'box' && p.lo[1] !== 20 || (p.k === 'box' && p.hi[1] === 40))
  for (const w of wall) assert.equal(w.hi[2] - w.lo[2], 1)
  const before = stateAfter(DEVIR, null, -1).groups
  assert.equal(before['first?'], false)
  assert.equal(before.second, true)
  assert.equal(before['pan?'], false)
  assert.equal(before['incense?'], false)
  assert.ok(panPrims().every(p => p.g === 'pan?' || p.g === 'incense?'))
})

test('a step that shows the First Temple says so in its title, and the service ends in the Second', () => {
  let shown = 0
  for (const service of DEVIR.services) {
    service.steps.forEach((step, i) => {
      const { groups } = stateAfter(DEVIR, service, i)
      if (groups['first?']) { shown++; assert.ok(step.title.includes('בית ראשון'), step.id); assert.equal(groups.second, false); assert.equal(groups.short, false) }
    })
    const end = stateAfter(DEVIR, service, service.steps.length - 1).groups
    assert.equal(end['first?'], false, service.id)
  }
  assert.ok(shown >= 5)
})

test('the High Priest passes the curtains only through their openings, and stops at the stone', () => {
  const kippur = DEVIR.services.find(s => s.id === 'kippur')!
  const openings = new Map(drapes('second').map(d => [(d.lo[2] + d.hi[2]) / 2, d.loop!]))
  kippur.steps.forEach((step, i) => {
    const at = stateAfter(DEVIR, kippur, i - 1).actors
    for (const move of step.moves) {
      const path = movePath(at[move.actor].at, move)
      for (let n = 1; n < path.length; n++) {
        const [a, b] = [path[n - 1], path[n]]
        for (const [z, loop] of openings) {
          if (!((a[2] - z) * (b[2] - z) < 0)) continue
          const x = a[0] + (b[0] - a[0]) * ((z - a[2]) / (b[2] - a[2]))
          assert.ok(loop === 'x-' ? x < -7.5 : x > 7.5, `${step.id}: through the cloth at x ${x}`)
        }
      }
    }
  })
  const atStone = stateAfter(DEVIR, kippur, kippur.steps.findIndex(s => s.id === 'ark')).actors.linen.at
  assert.ok(atStone[2] < HOH_START && atStone[2] > (SHETIYA.hi[2]))
  const carry = (id: string) => stateAfter(DEVIR, kippur, kippur.steps.findIndex(s => s.id === id)).actors.linen.carry
  assert.deepEqual([carry('take'), carry('ark'), carry('pan'), carry('smoke')], ['pan-spoon', 'pan-spoon', 'left-spoon', 'none'])
  assert.ok(stateAfter(DEVIR, kippur, kippur.steps.findIndex(s => s.id === 'smoke')).smoke.length >= 4)
  assert.ok(stateAfter(DEVIR, kippur, kippur.steps.length - 1).smoke.every(s => s[2] < HOH_START), 'smoke only in the inner room')
})

test('his walks take a calm while, never longer than a step may', () => {
  for (const service of DEVIR.services) service.steps.forEach((_, i) => assert.ok(stepWalks(DEVIR, service, i).seconds <= MAX_BACK_STEP_SECONDS + 0.01))
})

test('he walks out backwards, facing the Holy of Holies, and the day ends with a calm view', () => {
  const kippur = DEVIR.services.find(s => s.id === 'kippur')!
  const index = (id: string) => kippur.steps.findIndex(s => s.id === id)
  for (const id of ['out', 'way', 'prayer']) assert.ok(kippur.steps[index(id)].moves.every(m => m.back), id)
  const after = stateAfter(DEVIR, kippur, index('out')).actors.linen
  assert.ok(after.look[2] < after.at[2], 'facing west')
  assert.ok(after.at[2] < HOLY_END && after.at[2] > HOH_START - 0.01, 'past the inner curtain')
  const end = stateAfter(DEVIR, kippur, kippur.steps.length - 1)
  assert.equal(end.actors.linen.hidden, true)
  assert.equal(end.smoke.length, 0)
  assert.equal(end.groups['pan?'], false)
})

test('the quotes a child should not hear are gone', () => {
  const all = JSON.stringify(DEVIR).replace(/[\u0591-\u05C7]/g, '')
  for (const gone of ['דוחקין ובולטין', 'אלו חמשה דברים', 'ארון הברית', 'curtain-near', 'בכמה בגדי זהב']) assert.ok(!all.includes(gone), gone)
})

test('the garments: gold, then white, never both', () => {
  const garments = DEVIR.services.find(s => s.id === 'garments')!
  garments.steps.forEach((step, i) => {
    const { actors } = stateAfter(DEVIR, garments, i)
    assert.notEqual(actors.hp.hidden, actors.linen.hidden, step.id)
  })
  assert.equal(stateAfter(DEVIR, garments, garments.steps.length - 1).actors.linen.hidden, false)
  assert.ok(DEVIR.actors.every(a => a.kind === 'high-priest' || a.kind === 'high-priest-linen'))
})

test('no blood and no slaughter, and five questions answered by their sources', () => {
  assert.ok(!/שחט|שחיט|זבח(?!\s)|(^|[\s\"־])(ו?ה?דם|דמים)[\s,.\"]/.test(JSON.stringify(DEVIR).replace(/[\u0591-\u05C7]/g, '')))
  assert.equal(DEVIR.quiz.length, 5)
  assert.deepEqual(DEVIR.services.map(s => s.id), ['rooms', 'garments', 'kippur'])
})

test('names of things: not through a curtain or from far, and all of them from above', () => {
  const at = (id: string): Vec3 => DEVIR.things.find(t => t.id === id)!.at
  assert.equal(labelHidden(DEVIR, 'kodesh', at('stone')), true)
  assert.equal(labelHidden(DEVIR, 'kodesh', at('kohen')), false)
  assert.equal(labelHidden(DEVIR, 'above', at('stone')), false)
})
