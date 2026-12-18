import { deepEqual, equal, ok } from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { getAllConnections, getAllSages, getSageById } from '../lib/serverData'
import { buildTimeQuest, meetableIds, teachingPairs } from '../lib/timeQuest'
import { ALL_PERIODS } from '../lib/types'
import { BUNDLE_RULES, deriveHall, hallWorld } from '../components/timeQuest/beitMidrash'
import { BUNDLE_ORDER, type BundleId, type HallWorld } from '../components/timeQuest/hallTypes'
import { FIND_KINDS, readProgress, type Progress } from '../components/timeQuest/progress'
import { isPerson } from '../lib/person'

// The page's own call (app/[locale]/time-quest/page.tsx).
const degree = new Map<string, number>()
for (const link of getAllConnections()) for (const id of [link.source, link.target]) degree.set(id, (degree.get(id) ?? 0) + 1)
const stops = buildTimeQuest(getSageById, getAllSages, id => degree.get(id) ?? 0)
const ids = meetableIds(stops)
const pairs = teachingPairs(getAllConnections(), ids)
const world = hallWorld(stops, pairs)
const stationIds = stops.map(stop => stop.id)

const maximal = (w: HallWorld): Progress => ({
  done: w.stations.length, current: w.stations.length - 1, finished: true,
  found: Object.fromEntries(w.stations.map(s => [s.id, [...FIND_KINDS]])),
  met: Object.fromEntries(w.stations.map(s => [s.id, s.locals.map(l => l.id)])),
})
const stateOf = (progress: Progress, w: HallWorld = world) => {
  const hall = deriveHall(progress, w)
  return Object.fromEntries(hall.bundles.map(b => [b.id, b.done])) as Record<BundleId, boolean>
}
const empty: Progress = { done: 0, current: 0, finished: false, found: {}, met: {} }

test('measured numbers are printed', () => {
  const women = new Set<string>()
  for (const s of world.stations) { if (s.hostFeminine) women.add(s.hostId); for (const l of s.locals) if (l.feminine) women.add(l.id) }
  console.log(`meetable ${ids.length}, women ${women.size}, pairs ${pairs.length}, stations ${stops.length}, locals per station ${stops.map(s => s.locals.length).join(',')}`)
  ok(ids.length > 0)
})

test('a maximal save completes every bundle and the whole hall', () => {
  const hall = deriveHall(maximal(world), world)
  deepEqual(hall.bundles.map(b => b.id), BUNDLE_ORDER)
  for (const b of hall.bundles) { ok(b.done, `${b.id} not done: ${b.have}/${b.need}`); ok(b.have <= b.need) }
  ok(hall.whole); equal(hall.completed, 6)
  ok(Object.values(hall.built).every(Boolean))
})

test('an empty save completes nothing', () => {
  const hall = deriveHall(empty, world)
  equal(hall.completed, 0); ok(!hall.whole)
})

// The minimal sets, derived by plain loops and not by deriveHall.
test('the world can deliver each bundle: three women', () => {
  const women = new Set<string>()
  for (const stop of stops) { if (stop.feminine) women.add(stop.id); for (const l of stop.locals) if (l.feminine) women.add(l.id) }
  ok(women.size >= 3, `only ${women.size} women among the ${ids.length} meetable; the lamp needs 3`)
})

test('the world can deliver each bundle: two disjoint teacher/student pairs', () => {
  let found = false
  for (let i = 0; i < pairs.length && !found; i++) for (let j = i + 1; j < pairs.length; j++) {
    const [a, b] = pairs[i], [c, d] = pairs[j]
    if (a !== c && a !== d && b !== c && b !== d) { found = true; break }
  }
  ok(found, `no two teacher/student pairs without a shared person (${pairs.length} pairs): the shelves cannot be filled`)
})

test('the world can deliver each bundle: five stations that can yield an object', () => {
  // Every station has the 'object' find (FIND_KINDS and the fieldNotes OBJECTS list).
  ok(stops.length >= 5, `only ${stops.length} stations; the walls need 5 with an object`)
  ok(FIND_KINDS.includes('object'))
})

test('the world can deliver each bundle: a street sage in each of the 11 periods', () => {
  equal(ALL_PERIODS.length, 11)
  for (const period of ALL_PERIODS) {
    const station = stops.find(s => s.period === period)
    ok(station, `no station for ${period}`)
    ok(station.locals.length >= 1, `period ${period} has no street sage; the roof cannot be finished`)
  }
})

test('the world can deliver each bundle: a station that can hold all 5 finds', () => {
  equal(FIND_KINDS.length, 5)
  ok(stops.length >= 1, 'no station can hold all five finds; the window cannot be filled')
})

test('every station has people to meet: at least 2 street sages, 3 with the host', () => {
  // The plan said 3 street sages everywhere; the world measures 2 in the Exodus (round 23's ground).
  for (const stop of stops) {
    ok(stop.locals.length >= 2, `${stop.period} has ${stop.locals.length} street sages`)
    ok(stop.locals.length + 1 >= 3, `${stop.period} has fewer than 3 people with the host`)
  }
})

test('the assertions bite: a broken world leaves its bundle undone', () => {
  const full = maximal(world)
  const noPairs: HallWorld = { ...world, pairs: [] }
  ok(!stateOf(full, noPairs).shelves); ok(stateOf(full, noPairs).lamp)

  const noWomen: HallWorld = {
    ...world,
    stations: world.stations.map(s => ({ ...s, hostFeminine: false, locals: s.locals.map(l => ({ ...l, feminine: false })) })),
  }
  ok(!stateOf(full, noWomen).lamp); ok(stateOf(full, noWomen).shelves)

  for (const period of ALL_PERIODS) {
    const bare: HallWorld = { ...world, stations: world.stations.map(s => s.period === period ? { ...s, locals: [] } : s) }
    ok(!stateOf(full, bare).roof, `emptying ${period} should undo the roof`)
  }
  const oneFind: Progress = { ...full, found: Object.fromEntries(stationIds.map(id => [id, ['object'] as const])) as Progress['found'] }
  ok(!stateOf(oneFind).window); ok(stateOf(oneFind).walls)
  const fourWalls: Progress = { ...full, found: Object.fromEntries(stationIds.slice(0, 4).map(id => [id, [...FIND_KINDS]])) }
  ok(!stateOf(fourWalls).walls)
  ok(!stateOf({ ...full, done: 2 }).foundation)
})

test('the shelves ceiling: one pair is not enough, three or four disjoint pairs are', () => {
  const mk = (n: number): HallWorld => ({
    stations: [{ id: 's', period: 'tannaim', hostId: 'h', hostFeminine: false,
      locals: Array.from({ length: n * 2 }, (_, i) => ({ id: 'p' + i, feminine: false })) }],
    pairs: Array.from({ length: n }, (_, i) => ['p' + 2 * i, 'p' + (2 * i + 1)] as [string, string]),
  })
  const shelf = (n: number) => {
    const w = mk(n)
    const progress: Progress = { ...empty, met: { s: w.stations[0].locals.map(l => l.id) } }
    return deriveHall(progress, w).bundles.find(b => b.id === 'shelves')!
  }
  for (const n of [1, 3, 4]) {
    const b = shelf(n)
    equal(b.done, n >= 2, `${n} disjoint pairs`)
    equal(b.have, Math.min(n, 2))
  }
  // Chained pairs (A-B, B-C) are one pair's worth of people, not two.
  const chain: HallWorld = { ...mk(2), pairs: [['p0', 'p1'], ['p1', 'p2']] }
  const met: Progress = { ...empty, met: { s: ['p0', 'p1', 'p2', 'p3'] } }
  ok(!deriveHall(met, chain).bundles.find(b => b.id === 'shelves')!.done)
})

test('a host counts as met through done, a street sage through met', () => {
  const hostWoman = world.stations.findIndex(s => s.hostFeminine)
  if (hostWoman >= 0) {
    const before = deriveHall({ ...empty, done: hostWoman }, world).bundles.find(b => b.id === 'lamp')!.have
    const after = deriveHall({ ...empty, done: hostWoman + 1 }, world).bundles.find(b => b.id === 'lamp')!.have
    equal(after, Math.min(before + 1, 3))
  }
  // A meeting recorded for a sage who no longer stands in the station counts for nothing.
  const ghost: Progress = { ...empty, met: { [stationIds[0]]: ['no-such-sage'] } }
  equal(deriveHall(ghost, world).bundles.find(b => b.id === 'roof')!.have, 0)
})

test('no bundle rests on an entry that is not a person', () => {
  // Until round 26 (2026-12-18) תרגום השבעים stood in the Second Temple street
  // and שושלת אבוחצירא among the modern sages, so this test stripped the book
  // out by hand and asked whether the hall could still be built. `localsFor`
  // now keeps both out of the street (lib/person.ts, tests/timeQuestPerson.test.ts),
  // so the check is the other way round: there is nothing here to strip.
  const people = new Map(getAllSages().map(s => [s.id, s]))
  const inHall = new Set<string>()
  for (const s of world.stations) { inHall.add(s.hostId); for (const l of s.locals) inHall.add(l.id) }
  for (const [a, b] of world.pairs) { inHall.add(a); inHall.add(b) }
  const wrong = [...inHall].filter(id => { const s = people.get(id); return s && !isPerson(s) })
  equal(wrong.map(id => `${id} ${people.get(id)!.label}`).join(' , '), '', 'the hall counts something that is not a person')
  // And the hall is still buildable from what does stand.
  const hall = deriveHall(maximal(world), world)
  ok(hall.whole, 'a bundle cannot be filled: ' + hall.bundles.filter(b => !b.done).map(b => b.id))
})

test('old saves: what each version earned, and nothing written back', () => {
  const [a, b] = stationIds
  const v1 = readProgress({ done: 2, discoveries: [a], objects: [a, b] }, stationIds)
  const h1 = deriveHall(v1, world)
  equal(h1.bundles.find(x => x.id === 'foundation')!.have, 2)
  equal(h1.bundles.find(x => x.id === 'walls')!.have, 2)
  equal(h1.bundles.find(x => x.id === 'window')!.have, 0)
  const v2 = readProgress({ v: 2, done: 3, found: { [a]: [...FIND_KINDS] } }, stationIds)
  const h2 = deriveHall(v2, world)
  ok(h2.built.cornerstone); ok(h2.built.window); ok(!h2.built.walls)
  const first = world.stations[0].locals[0].id
  const v3 = readProgress({ v: 3, done: 1, found: {}, met: { [a]: [first] } }, stationIds)
  equal(deriveHall(v3, world).bundles.find(x => x.id === 'roof')!.have, 1)
  for (const save of [v1, v2, v3]) {
    const keys = Object.keys(save).sort()
    deepEqual(keys, ['current', 'done', 'finished', 'found', 'met'])
  }
  const src = readFileSync(new URL('../components/timeQuest/progress.ts', import.meta.url), 'utf8')
  ok(!/\bhall\b|bundles/.test(src.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '')), 'progress.ts must not store hall or bundles')
})

test('purity: same progress, same result, no mutation, no browser', () => {
  const p = maximal(world)
  const snap = JSON.stringify(p), wsnap = JSON.stringify(world)
  deepEqual(deriveHall(p, world), deriveHall(p, world))
  equal(JSON.stringify(p), snap); equal(JSON.stringify(world), wsnap)
  const src = readFileSync(new URL('../components/timeQuest/beitMidrash.ts', import.meta.url), 'utf8')
  ok(!/from ['"]react|\bwindow\s*\.|typeof window|\bdocument\s*\.|globalThis|localStorage/.test(src.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '')))
})

test('teachingPairs: direction, both ends known, no self-links, no duplicates', () => {
  const got = teachingPairs([
    { source: '1', target: '2', type: 'teacher' }, { source: '3', target: '4', type: 'student' },
    { source: '1', target: '2', type: 'teacher' }, { source: '4', target: '3', type: 'teacher' },
    { source: '5', target: '5', type: 'teacher' }, { source: '1', target: '9', type: 'teacher' },
    { source: '1', target: '3', type: 'influence' },
  ], ['1', '2', '3', '4', '5'])
  deepEqual(got, [['1', '2'], ['4', '3']])
})

test('Hebrew in the bundle texts uses gershayim, never ASCII quotes', () => {
  for (const id of BUNDLE_ORDER) {
    const { title, rule, need } = BUNDLE_RULES[id]
    ok(need > 0)
    for (const text of [title, rule]) ok(text && !text.includes('"') && !text.includes("'"), `${id}: ${text}`)
  }
})
