import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { validateScene } from '../components/timeQuest/temple/validate'
import { WOOD } from '../components/timeQuest/temple/scenes/wood'
import { NAZIR } from '../components/timeQuest/temple/scenes/nazir'
import { OIL } from '../components/timeQuest/temple/scenes/oil'

const sources = JSON.parse(readFileSync(join(__dirname, '..', '..', 'data', 'time-quest-temple-sources.json'), 'utf8'))
const SCENES = [WOOD, NAZIR, OIL]

test('the three chambers keep the Temple rules', () => {
  for (const scene of SCENES) assert.deepEqual(validateScene(scene, sources.texts), [])
})

test('each is an unroofed walk of forty by forty amot', () => {
  for (const { id, size, roof, access } of SCENES) {
    assert.equal(size.hi[0] - size.lo[0], 40, id)
    assert.equal(size.hi[2] - size.lo[2], 40, id)
    assert.equal(roof, false, id)
    assert.equal(access, 'walk', id)
  }
})

test('things, questions, services and stands', () => {
  assert.deepEqual(SCENES.map(s => s.id), ['wood', 'nazir', 'oil'])
  assert.deepEqual(SCENES.map(s => s.things.length), [5, 4, 5])
  assert.deepEqual(SCENES.map(s => s.quiz.length), [3, 3, 3])
  assert.deepEqual(SCENES.map(s => s.services.map(v => v.steps.length)), [[2], [3], []])
  for (const s of SCENES) {
    assert.ok(s.stands.length >= 3, s.id)
    assert.ok(s.prims.length < 400, `${s.id}: ${s.prims.length} prims`)
    assert.deepEqual(Object.keys(s.cards).sort(), s.things.map(t => t.card).sort(), s.id)
  }
})

test('a start stand just inside a doorway, and no stand on top of a figure', () => {
  for (const s of SCENES) {
    const start = s.stands.find(x => x.id === s.start)!
    assert.equal(Math.max(Math.abs(start.at[0]), Math.abs(start.at[1])), 15, s.id)
    // Figures where they start and after every step, against every stand.
    const places = [...s.actors.map(a => a.at), ...s.services.flatMap(v => v.steps.flatMap(st => st.moves.flatMap(m => (m.to ? [m.to] : []))))]
    for (const stand of s.stands)
      for (const p of places) assert.ok(Math.hypot(stand.at[0] - p[0], stand.at[1] - p[2]) >= 2.5, `${s.id}: ${stand.id}`)
  }
})
