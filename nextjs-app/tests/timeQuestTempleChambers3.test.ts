import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { CHASHAIM } from '../components/timeQuest/temple/scenes/chashaim'
import { GOLAH } from '../components/timeQuest/temple/scenes/golah'
import { validateScene } from '../components/timeQuest/temple/validate'

const { texts } = JSON.parse(readFileSync(new URL('../../data/time-quest-temple-sources.json', import.meta.url), 'utf8'))

test('both rooms keep the rules of a Temple scene', () => {
  assert.deepEqual(validateScene(CHASHAIM, texts), [])
  assert.deepEqual(validateScene(GOLAH, texts), [])
})

test('the Chamber of Secret Gifts: a walk, two things, two steps, three questions', () => {
  assert.equal(CHASHAIM.access, 'walk')
  assert.deepEqual(CHASHAIM.things.map(t => t.id), ['secret', 'vessels'])
  assert.deepEqual(CHASHAIM.services.map(s => s.steps.length), [2])
  assert.equal(CHASHAIM.quiz.length, 3)
  // The mishnah gives no place: the entry only says the picture is an illustration.
  assert.equal(CHASHAIM.entry.lead, 'הציור הוא איור לפי המקורות, ולא שחזור מדויק.')
  // The giver is gone before the one in need comes: the two never meet.
  const [give, take] = CHASHAIM.services[0].steps
  assert.deepEqual(give.moves.map(m => [m.actor, m.hidden]), [['giver', true]])
  assert.deepEqual(take.moves.map(m => m.actor), ['needy'])
})

test('the Chamber of the Golah: a view, the well and the wheel, two steps, two questions', () => {
  assert.equal(GOLAH.access, 'view')
  assert.deepEqual(GOLAH.things.map(t => t.id), ['well', 'wheel'])
  assert.deepEqual(GOLAH.services.map(s => s.steps.length), [2])
  assert.equal(GOLAH.quiz.length, 2)
  assert.ok(GOLAH.entry.lead?.includes('{guide}'))
})

test('each roofed room has a lamp that lights it', () => {
  for (const s of [CHASHAIM, GOLAH]) {
    assert.ok(s.roof)
    assert.ok(s.flames.some(f => f.light), s.id)
  }
})
