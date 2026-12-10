import { deepEqual, equal, ok, throws } from 'node:assert/strict'
import { test } from 'node:test'
import { getSageById } from '../lib/serverData'
import { buildTimeQuest } from '../lib/timeQuest'
import { ALL_PERIODS } from '../lib/types'
import { FIELD_NOTES } from '../components/timeQuest/fieldNotes'

test('journey uses the canonical eleven eras and real, distinct sage cards', () => {
  const stops = buildTimeQuest(getSageById)
  deepEqual(stops.map(s => s.period), ALL_PERIODS)
  equal(new Set(stops.map(s => s.id)).size, stops.length)
  for (const stop of stops) {
    equal(getSageById(stop.id)?.period, stop.period)
    ok(stop.name && stop.era && stop.bio)
    equal(new Set(stop.choices).size, 3)
    ok(stop.choices[stop.correct])
  }
  equal(stops[0].name, 'שרה אמנו')
  ok(stops.at(-1)?.name.includes('קוק'))
})

test('a stale or misclassified catalog id is never silently used', () => {
  throws(() => buildTimeQuest(() => null), /invalid catalog reference/)
  throws(() => buildTimeQuest(id => {
    const sage = getSageById(id)
    return sage ? {...sage, period:'amoraim'} : null
  }), /invalid catalog reference/)
})


test('every illustrated landmark links to another real catalog entry', () => {
  for (const stop of buildTimeQuest(getSageById)) {
    const note = FIELD_NOTES[stop.period]
    ok(note.name && note.lens && note.compare)
    ok(getSageById(note.id))
    ok(note.id !== stop.id)
  }
})
