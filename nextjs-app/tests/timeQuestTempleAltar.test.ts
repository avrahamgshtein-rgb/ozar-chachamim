// The altar court (round 32): the sources' words, the Mishnah's measures, the
// order of the service, and nothing a child should not hear or see.
import { deepEqual, equal, ok } from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ALTAR, RAMP, STEP_EDGES, rampY } from '../components/timeQuest/temple/scenes/altar'
import { validateScene, type SourceText } from '../components/timeQuest/temple/validate'
import type { Prim, Quote, Service, Vec3 } from '../components/timeQuest/temple/types'

const sources = JSON.parse(readFileSync(join(__dirname, '../../data/time-quest-temple-sources.json'), 'utf8')) as { texts: SourceText[] }

const allQuotes = (): Quote[] => [
  ...ALTAR.entry.quotes,
  ...Object.values(ALTAR.cards).flatMap(c => c.quotes),
  ...ALTAR.services.flatMap(s => s.steps.map(st => st.quote)),
  ...ALTAR.quiz.map(q => q.quote),
]
type Box = Extract<Prim, { k: 'box' }>
const boxes = ALTAR.prims.filter((p): p is Box => p.k === 'box')
const hasBox = (lo: Vec3, hi: Vec3) => boxes.some(b => b.lo.join() === lo.join() && b.hi.join() === hi.join())
const service = (id: string): Service => ALTAR.services.find(s => s.id === id)!

test('the scene passes the rules', () => {
  deepEqual(validateScene(ALTAR, sources.texts), [])
  equal(ALTAR.id, 'altar')
  equal(ALTAR.access, 'view')
  equal(ALTAR.roof, false)
})

test('the altar: 32 by 32, up 1, 5 and 3 with horns an amah each', () => {
  // The foundation's outer boxes span 32 by 32.
  const base = boxes.filter(b => b.m === 'plaster' && b.lo[1] === 0 && b.hi[1] === 1)
  equal(Math.max(...base.map(b => b.hi[0])) - Math.min(...base.map(b => b.lo[0])), 32)
  equal(Math.max(...base.map(b => b.hi[2])) - Math.min(...base.map(b => b.lo[2])), 32)
  ok(hasBox([-24, 1, 23], [6, 6, 53]), 'the surround, 30 by 30')
  ok(hasBox([-23, 6, 24], [5, 9, 52]), 'the top, 28 by 28')
  equal(boxes.filter(b => b.lo[1] === 9 && b.hi[1] === 10 && b.m === 'plaster').length, 4)
})

test('the ramp: 32 long, 16 wide, south of the altar, rising to its top', () => {
  equal(RAMP.top - RAMP.foot, 32)
  equal(RAMP.z1 - RAMP.z0, 16)
  equal(rampY(RAMP.foot), 0)
  equal(rampY(RAMP.top), 9)
  // South is -x; the altar's south face at the top is x = -23.
  equal(RAMP.top, -23)
})

test('twelve steps of half an amah, and an opening 20 by 40', () => {
  equal(STEP_EDGES.length, 12)
  const steps = boxes.filter(b => b.m === 'marble' && b.lo[0] === -16 && b.hi[0] === 16)
  equal(steps.length, 12)
  steps.forEach((s, i) => equal(s.hi[1], (i + 1) * 0.5))
  ok(hasBox([-50, 0, -5], [-10, 100, 0]))
  ok(hasBox([10, 0, -5], [50, 100, 0]))
  ok(hasBox([-10, 46, -5], [10, 100, 0]))
  ok(hasBox([-10, 0, -5], [10, 6, 0]))
})

test('the services, in order', () => {
  deepEqual(ALTAR.services.map(s => s.title), ['תמיד של שחר', 'ברכת כהנים'])
  deepEqual(service('tamid').steps.map(s => s.id), ['ashes', 'logs', 'fire', 'barkai', 'lamb', 'trays', 'incense', 'offering', 'blessing', 'song'])
  deepEqual(service('birkat-kohanim').steps.map(s => s.id), ['stand', 'vessels', 'hands'])
  ok(service('birkat-kohanim').steps.every(s => s.quote.src === 'Mishnah Tamid 7:2'))
  // The lamb is not seen once the trays are carried.
  const trays = service('tamid').steps.find(s => s.id === 'trays')!
  ok(trays.moves.some(m => m.actor === 'lamb' && m.hidden === true))
  const after = service('tamid').steps.slice(service('tamid').steps.indexOf(trays) + 1)
  ok(after.every(s => s.moves.every(m => m.actor !== 'lamb')))
})

test('four questions', () => {
  equal(ALTAR.quiz.length, 4)
})

test('no slaughter and no blood in any quote or title', () => {
  const words = /שחט|שוחט|שחיט|נחר|מפשיט|(?<![א-ת])[ובהלמכש]{0,2}(דם|דמים|דמי)(?![א-ת])/
  const texts = [
    ...allQuotes().map(q => q.text),
    ...ALTAR.services.flatMap(s => s.steps.map(st => st.title)),
    ...ALTAR.things.map(t => t.label),
    ...ALTAR.quiz.flatMap(q => [q.q, ...q.options]),
  ]
  for (const t of texts) ok(!words.test(t), t)
})
