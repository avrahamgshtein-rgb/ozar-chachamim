/**
 * The two chambers of the court (round 32): the Chamber of Hewn Stone and the
 * House of the Hearth keep the Temple scenes' rules.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { validateScene, type SourceText } from '../components/timeQuest/temple/validate'
import { GAZIT } from '../components/timeQuest/temple/scenes/gazit'
import { MOKED } from '../components/timeQuest/temple/scenes/moked'

const sources = JSON.parse(readFileSync(join(__dirname, '../../data/time-quest-temple-sources.json'), 'utf8')) as { texts: SourceText[] }

test('both scenes pass the validator', () => {
  assert.deepEqual(validateScene(GAZIT, sources.texts), [])
  assert.deepEqual(validateScene(MOKED, sources.texts), [])
})

test('what each room holds', () => {
  assert.equal(GAZIT.access, 'walk')
  assert.equal(MOKED.access, 'view')
  assert.ok(GAZIT.roof && MOKED.roof)
  assert.deepEqual(GAZIT.things.map(t => t.id), ['circle', 'scribes', 'students', 'purpose', 'lottery', 'doors'])
  assert.deepEqual(MOKED.things.map(t => t.id), ['dome', 'elders', 'young', 'slab', 'gates', 'lambs', 'breadroom', 'stones', 'immersion'])
  assert.deepEqual(GAZIT.services.map(s => [s.id, s.steps.length]), [['lottery', 3], ['shema', 3]])
  assert.deepEqual(MOKED.services.map(s => [s.id, s.steps.length]), [['wake', 4]])
  assert.equal(GAZIT.quiz.length, 3)
  assert.equal(MOKED.quiz.length, 3)
  for (const s of [GAZIT, MOKED]) assert.ok(s.actors.filter(a => !a.hidden).length <= 20, `${s.id}: at most 20 figures at once`)
})

test('nobody sits in the holy half of the Gazit', () => {
  for (const a of GAZIT.actors) if (a.pose === 'sit') assert.ok(a.at[2] < 0, `${a.id} sits in the west`)
})

test('the sleepers of the Moked are not in the holy garments', () => {
  for (const a of MOKED.actors) if (a.pose === 'sleep') assert.equal(a.kind, 'elder', `${a.id} sleeps in his own clothes`)
})
