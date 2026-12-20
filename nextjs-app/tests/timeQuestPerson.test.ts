/**
 * Round 26: a book is not a person.
 *
 * The roster holds twelve entries that are not people — a book, a topic, an
 * event, a family — and until 2026-12-18 two of them stood in the game's
 * streets: תרגום השבעים among the people of the Second Temple and שושלת
 * אבוחצירא among the modern ones. Neither has a portrait, so each was drawn as
 * a bearded figure in the century's robe, with a sign reading "talk to" it and
 * a card offering "his page in Ozar Chachamim".
 *
 * What is checked here is the roster itself, not the game's own opinion of it:
 * the raw nodes of public/data.json are read directly, so the test still fails
 * if `chapter_type` is dropped on the way to `Sage` again — which is exactly how
 * this went unnoticed (lib/serverData.ts and lib/appShellDataLoader.ts copy by
 * an explicit field list, and neither list named it).
 */
import { equal, ok, throws } from 'node:assert/strict'
import { test } from 'node:test'
import fs from 'node:fs'
import path from 'node:path'
import { getAllConnections, getAllSages, getSageById } from '../lib/serverData'
import { buildTimeQuest, meetableIds } from '../lib/timeQuest'
import { BOOK_LABELS, NOT_A_PERSON_TYPES, isPerson } from '../lib/person'
import type { Sage } from '../lib/types'

const REPO = path.join(process.cwd(), '..')
const graph = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'public', 'data.json'), 'utf8')) as {
  nodes: Array<{ id: string; label: string; chapter_type?: string }>
}
const raw = new Map(graph.nodes.map(n => [n.id, n]))

/** The roster's own answer, read from the dataset and not from the served `Sage`. */
const rawIsPerson = (id: string): boolean => {
  const node = raw.get(id)
  if (!node) return true
  return !NOT_A_PERSON_TYPES.has(node.chapter_type ?? '') && !BOOK_LABELS.has(node.label)
}

const degree = new Map<string, number>()
for (const link of getAllConnections()) {
  for (const id of [link.source, link.target]) degree.set(id, (degree.get(id) ?? 0) + 1)
}
// The page's exact call (app/[locale]/time-quest/page.tsx).
const stops = buildTimeQuest(getSageById, getAllSages, id => degree.get(id) ?? 0)

test('the roster really does hold entries that are not people', () => {
  const notPeople = graph.nodes.filter(n => !rawIsPerson(n.id))
  ok(notPeople.length > 0, 'nothing in the roster is marked a book or a topic; this whole guard can go')
  // The two that stood in the streets, by name: ids drift, names do not.
  for (const label of ['תרגום השבעים', 'שושלת אבוחצירא']) {
    ok(notPeople.some(n => n.label === label), `${label} is no longer marked a non-person in the roster`)
  }
})

test('chapter_type survives the pipeline: both copy lists name it', () => {
  let checked = 0
  for (const node of graph.nodes) {
    if (!node.chapter_type) continue
    const sage = getSageById(node.id)
    if (!sage) continue
    equal(sage.chapter_type, node.chapter_type, `${node.id} ${node.label}: chapter_type dropped on the way to Sage`)
    checked++
  }
  ok(checked > 100, `only ${checked} entries carried a chapter_type through`)
  // The field is what the rule reads, so the served sage and the raw node must agree on the verdict too.
  for (const node of graph.nodes) {
    const sage = getSageById(node.id)
    if (sage) equal(isPerson(sage), rawIsPerson(node.id), `${node.id} ${node.label}: the served sage disagrees with the roster`)
  }
})

test('both copy lists name the field, not just the server one', () => {
  // CLAUDE.md: the two lists copy `SageRecord` into `Sage` by an explicit field
  // name each, and a field missing from one of them is dropped silently on that
  // side. The server list is proved by the test above, which reads real sages;
  // the browser's list has no server to read it from, so it is read as source.
  for (const file of ['lib/serverData.ts', 'lib/appShellDataLoader.ts']) {
    const src = fs.readFileSync(path.join(process.cwd(), file), 'utf8')
    ok(/chapter_type:\s*record\.chapter_type/.test(src), file + ' no longer copies chapter_type')
  }
})

test('nobody in any of the eleven streets is a book, a topic or a dynasty', () => {
  const ids = meetableIds(stops)
  const wrong = ids.filter(id => !rawIsPerson(id)).map(id => `${id} ${raw.get(id)?.label}`)
  equal(wrong.join(' , '), '', 'not a person, yet standing in a street')
  ok(ids.length > 100, `only ${ids.length} characters in the game`)
  // And the host of each station, named separately: a host is spoken to as well.
  for (const stop of stops) ok(rawIsPerson(stop.id), `${stop.period}: the host ${stop.name} is not a person`)
})

test('the station still offers as many as it did, with a person in the slot', () => {
  // Removing a non-person must not leave a gap: the century's next sage takes
  // the place. second-temple is the tight one (13 cells of ground, 12 offered).
  const byPeriod = new Map(stops.map(s => [s.period, s]))
  equal(byPeriod.get('second-temple')!.locals.length, 12)
  equal(byPeriod.get('modern')!.locals.length, 12)
  for (const stop of stops) equal(new Set(stop.locals.map(l => l.id)).size, stop.locals.length, stop.period + ': a sage twice')
})

test('the rule fires: a book offered to a street does not stand, and a book as host throws', () => {
  const host = getSageById(stops[0].id)!
  const mk = (over: Partial<Sage>): Sage => ({ ...host, ...over })
  const bio = 'שורה שהיא ארוכה די הצורך כדי לעבור את סף ארבעים התווים של הכרטיס, וכך היא נספרת.'
  const book = mk({ id: '900001', label: 'ספר כלשהו', chapter_type: 'ספר', bio, has_research: true })
  const named = mk({ id: '900002', label: 'מחזור ויטרי', chapter_type: 'טקסט יסוד', bio, has_research: true })
  const person = mk({ id: '900003', label: 'חכם כלשהו', chapter_type: 'אישיות', bio, has_research: true })

  const built = buildTimeQuest(getSageById, () => [host, book, named, person])
  const street = built[0].locals.map(l => l.id)
  ok(street.includes('900003'), 'the person was left out of the street')
  ok(!street.includes('900001'), 'a book typed ספר stood in the street')
  ok(!street.includes('900002'), 'מחזור ויטרי, typed טקסט יסוד like a person, stood in the street')

  // A host that is not a person stops the build rather than greeting a child.
  throws(() => buildTimeQuest(id => {
    const sage = getSageById(id)
    return sage && sage.id === stops[0].id ? { ...sage, chapter_type: 'ספר' } : sage
  }), /is not a person/)
})

test('one list, not four: lib/person.ts says what the build scripts say', () => {
  const read = (file: string) => fs.readFileSync(path.join(REPO, file), 'utf8')
  const setOf = (src: string, name: string): string[] => {
    const line = new RegExp(name + "\\s*=\\s*\\{([^}]*)\\}").exec(src)
    ok(line, name + ' is no longer a set literal; check the script')
    return [...line![1].matchAll(/'([^']+)'/g)].map(m => m[1]).sort()
  }
  const types = [...NOT_A_PERSON_TYPES].sort()
  for (const file of ['rebuild_data_from_csv.py', 'scripts/build_description_links.py']) {
    equal(setOf(read(file), 'NOT_A_PERSON').join('|'), types.join('|'), file + ': the list has drifted from lib/person.ts')
  }
  equal(setOf(read('scripts/build_description_links.py'), 'TEXTS').join('|'), [...BOOK_LABELS].sort().join('|'),
    'the two named books have drifted from lib/person.ts')
})
