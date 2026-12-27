import { deepEqual, equal, ok, throws } from 'node:assert/strict'
import { test } from 'node:test'
import { getSageById } from '../lib/serverData'
import { buildTimeQuest } from '../lib/timeQuest'
import { ALL_PERIODS } from '../lib/types'
import { readProgress } from '../components/timeQuest/progress'
import { FIELD_NOTES, OBJECTS } from '../components/timeQuest/fieldNotes'

// The owner, 2026-12-27: the Second Temple's host should be someone the Sages agree on,
// not Ben Sira, whose book stayed outside the canon. By label: ids drift, names do not.
test('the Second Temple is hosted by Hillel, and its cards are about him', () => {
  const stop = buildTimeQuest(getSageById).find(s => s.period === 'second-temple')!
  equal(stop.name, 'הלל הזקן')
  ok(stop.portrait)
  equal(stop.choices[stop.correct], 'מה ששנוא עליך, אל תעשה לחברך')
  const note = FIELD_NOTES['second-temple'], object = OBJECTS['second-temple']
  equal(getSageById(note.id)!.label, 'שמאי הזקן')
  const words = [stop.scene, stop.question, stop.note, ...stop.choices, ...Object.values(note), ...Object.values(object)].join(' ')
  ok(!/סירא|פילון/.test(words))
  for (const source of ['שבת ל״א ע״א', 'יומא ל״ה ע״ב', 'שביעית י׳']) ok(words.includes(source), source)
})

test('a save made when Ben Sira was the host keeps what it earned', () => {
  const ids = buildTimeQuest(getSageById).map(s => s.id)
  const old = { v: 3, done: 6, current: 5, found: { '1': ['clue', 'lore'] }, met: { '1': ['2', '504'] } }
  const now = readProgress(old, ids)
  deepEqual(now.found, { '505': ['clue', 'lore'] })
  deepEqual(now.met, { '505': ['2', '504', '1'] })
  deepEqual(readProgress(now, ids), now)
  deepEqual(readProgress({ ...old, done: 4, current: 4 }, ids).met, { '505': ['2', '504'] })
  deepEqual(readProgress({ done: 5, objects: ['1'] }, ids).found, { '505': ['object'] })
})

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
