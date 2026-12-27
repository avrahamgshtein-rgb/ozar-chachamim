/**
 * The conversations of the Gates of Time (round 33). Everything is checked
 * against the sources (the roster and the corpus links), recomputed here, and
 * not against the helpers of lib/timeQuestTalk.ts.
 */
import { deepEqual, equal, ok } from 'node:assert/strict'
import { test } from 'node:test'
import { getAllConnections, getAllSages, getSageById } from '../lib/serverData'
import { buildTimeQuest } from '../lib/timeQuest'
import { ALL_PERIODS, ERA_LABELS, type Period } from '../lib/types'
import { labelParts } from '../lib/displayName'
import { isPerson } from '../lib/person'
import { regionsOf } from '../lib/regions'
import { TALK_TOPICS, type CharacterTalk, type TalkTopicId } from '../components/timeQuest/talkTypes'

const links = getAllConnections()
const degree = new Map<string, number>()
for (const link of links) for (const id of [link.source, link.target]) degree.set(id, (degree.get(id) ?? 0) + 1)
const build = () => buildTimeQuest(getSageById, getAllSages, id => degree.get(id) ?? 0, getAllConnections())
const stops = build()

type Character = { id: string; name: string; station: number; local: number | 'host'; period: Period; bio: string; talk: CharacterTalk }
const characters: Character[] = stops.flatMap((stop, station) => [
  { id: stop.id, name: stop.name, station, local: 'host' as const, period: stop.period, bio: stop.bio, talk: stop.talk },
  ...stop.locals.map((l, i) => ({ id: l.id, name: l.name, station, local: i, period: stop.period, bio: l.bio, talk: l.talk })),
])
const standing = new Map(characters.map(c => [c.id, { station: c.station, local: c.local }]))

const clean = (s: string | undefined) => (s ?? '').replace(/\s+/g, ' ').trim()
const nameOf = (id: string) => labelParts(getSageById(id)!.label).name
const worksOf = (id: string) => (getSageById(id)!.works ?? []).map(clean).filter(Boolean)
const plain = (s: string) => s.replace(/[֑-ׇ]/g, '').replace(/[^0-9A-Za-zא-ת]/g, '')
const periodGap = (a: Period, b: Period) => Math.abs(ALL_PERIODS.indexOf(a) - ALL_PERIODS.indexOf(b))
const topicOf = (c: Character, id: TalkTopicId) => c.talk.topics.find(t => t.id === id)

/** Who the corpus says taught `id`, learned from him, or is his family. */
function related(id: string, relation: 'teachers' | 'students' | 'family'): Set<string> {
  const out = new Set<string>()
  for (const l of links) {
    if (relation === 'family') {
      if (l.type !== 'family') continue
      if (l.source === id) out.add(l.target)
      if (l.target === id) out.add(l.source)
    } else if (relation === 'teachers') {
      if (l.type === 'teacher' && l.target === id) out.add(l.source)
      if (l.type === 'student' && l.source === id) out.add(l.target)
    } else {
      if (l.type === 'teacher' && l.source === id) out.add(l.target)
      if (l.type === 'student' && l.target === id) out.add(l.source)
    }
  }
  out.delete(id)
  for (const other of [...out]) {
    const sage = getSageById(other)
    if (!sage || !isPerson(sage)) out.delete(other)
  }
  return out
}

test('every character has a field to tell, most have more than one topic', () => {
  equal(characters.filter(c => c.local === 'host').length, 11)
  const counts = new Map<number, number>()
  for (const c of characters) {
    ok(topicOf(c, 'field'), `field: ${c.name}`)
    const ids = c.talk.topics.map(t => t.id)
    equal(new Set(ids).size, ids.length, c.name)
    deepEqual(ids, TALK_TOPICS.filter(id => ids.includes(id)), c.name)
    for (const t of c.talk.topics) ok(t.answer.length > 0, c.name + ' ' + t.id)
    counts.set(ids.length, (counts.get(ids.length) ?? 0) + 1)
  }
  console.log('characters', characters.length, 'by number of topics', Object.fromEntries([...counts].sort((a, b) => a[0] - b[0])))
  console.log('characters per topic', Object.fromEntries(TALK_TOPICS.map(id => [id, characters.filter(c => topicOf(c, id)).length])))
  ok(characters.filter(c => c.talk.topics.length >= 2).length >= 110)
})

test('the answers are the roster\'s own words', () => {
  for (const c of characters) {
    const sage = getSageById(c.id)!
    const bio = clean(sage.bio)
    const more = topicOf(c, 'more')
    if (more) {
      const text = more.answer.replace(/…$/, '')
      ok(bio.includes(text), `more in bio: ${c.name}`)
      ok(bio.startsWith(c.bio + ' ' + text), `more follows the shown bio: ${c.name}`)
      ok(more.answer.length <= 281, c.name)
    }
    const field = topicOf(c, 'field')
    if (field) equal(field.answer, clean(sage.field))
    const idea = topicOf(c, 'idea')
    if (idea) {
      ok(clean(sage.core_concept).startsWith(idea.answer.replace(/…$/, '')), `idea: ${c.name}`)
      ok(!bio.includes(clean(sage.core_concept)), c.name)
      ok(idea.answer.length <= 241, c.name)
    }
    const works = topicOf(c, 'works')
    if (works) {
      const distinct = [...new Set(worksOf(c.id))]
      equal(works.answer, distinct.slice(0, 5).join(', ') + (distinct.length > 5 ? ' ועוד' : ''), c.name)
    }
    for (const id of ['teachers', 'students', 'family'] as const) {
      const t = topicOf(c, id)
      if (!t) continue
      ok(t.people && t.people.length >= 1 && t.people.length <= 4, c.name)
      const total = related(c.id, id).size
      equal(t.people!.length, Math.min(4, total), c.name)
      equal(t.answer, t.people!.map(p => p.name).join(', ') + (total > 4 ? ' ועוד' : ''), c.name)
    }
  }
})

test('everyone named is linked the right way, is a person, and stands where it says', () => {
  const named = { teachers: 0, students: 0, family: 0, sameStation: 0 }
  for (const c of characters) {
    let near = false
    for (const id of ['teachers', 'students', 'family'] as const) {
      const t = topicOf(c, id)
      const corpus = related(c.id, id)
      equal(!!t, corpus.size > 0, `${c.name} ${id}`)
      if (!t) continue
      named[id]++
      const rank: [number, number, number][] = []
      for (const p of t.people!) {
        ok(corpus.has(p.id), `${c.name}: ${p.name} is not among ${id}`)
        ok(p.id !== c.id)
        equal(p.name, nameOf(p.id))
        equal(p.feminine, (getSageById(p.id)!.tags ?? []).includes('נשים'))
        deepEqual(p.at, standing.get(p.id), `${c.name}: where ${p.name} stands`)
        equal('at' in p, standing.has(p.id))
        if (p.at?.station === c.station) near = true
        rank.push([p.at ? (p.at.station === c.station ? 0 : 1) : 2, -(degree.get(p.id) ?? 0), Number(p.id)])
      }
      const sorted = rank.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2])
      deepEqual(rank, sorted, `${c.name} ${id}: order`)
    }
    if (near) named.sameStation++
  }
  console.log('characters naming a teacher / student / family / someone of their own station', named)
  ok(named.teachers > 0 && named.students > 0 && named.family > 0)
})

test('the questions: three options, the right one the roster\'s fact, the wrong ones really wrong', () => {
  const GENERIC = /^(פירוש|ביאור|חידושי|חידושים|שו"ת|שו״ת|תשובות|דרשות|פיוטים|שירים|שירת|מכתבים|אגרות|פסקי|הגהות|תרגום|ספר ה)/
  const placeOf = (id: string) => clean(getSageById(id)!.location)
  const perKind: Record<string, number> = {}
  const positions = [0, 0, 0]
  for (const c of characters) {
    const sage = getSageById(c.id)!
    equal(c.talk.asks[0]?.kind, 'era', c.name)
    const order = ['era', 'place', 'work', 'teacher', 'student']
    deepEqual(c.talk.asks.map(a => a.kind), order.filter(k => c.talk.asks.some(a => a.kind === k)), c.name)
    for (const ask of c.talk.asks) {
      const label = `${c.name} ${ask.kind}`
      perKind[ask.kind] = (perKind[ask.kind] ?? 0) + 1
      positions[ask.correct]++
      equal(ask.options.length, 3, label)
      equal(new Set(ask.options).size, 3, label)
      ok([0, 1, 2].includes(ask.correct), label)
      ok(ask.note.length > 0, label)
      ok(ask.from === null || topicOf(c, ask.from), label)
      const right = ask.options[ask.correct]
      const wrong = ask.options.filter((_, i) => i !== ask.correct)
      if (ask.kind === 'era') {
        equal(right, ERA_LABELS[c.period].he, label)
        equal(ask.note, right)
        equal(ask.from, null)
        for (const w of wrong) {
          const period = ALL_PERIODS.find(p => ERA_LABELS[p].he === w)!
          ok(periodGap(period, c.period) >= 2, label + ' ' + w)
        }
      } else if (ask.kind === 'place') {
        equal(right, clean(sage.location), label)
        equal(ask.note, right)
        equal(ask.from, null)
        const sets = ask.options.map(o => regionsOf(o))
        for (const o of ask.options) ok(o.length >= 2 && o.length <= 60, label)
        for (const s of sets) ok(s.length > 0, label)
        for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) ok(!sets[i].some(r => sets[j].includes(r)), label + ' regions overlap: ' + ask.options.join(' / '))
        for (const w of wrong) ok(characters.some(o => o.id !== c.id && placeOf(o.id) === w), label)
      } else if (ask.kind === 'work') {
        equal(ask.from, 'works')
        equal(ask.note, topicOf(c, 'works')!.answer)
        equal(right, worksOf(c.id)[0], label)
        const mine = worksOf(c.id).map(plain)
        for (const w of wrong) {
          ok(!mine.includes(plain(w)), label + ' ' + w)
          ok(!GENERIC.test(w.replace(/[֑-ׇ]/g, '')), label + ' generic ' + w)
          ok(characters.some(o => periodGap(o.period, c.period) >= 2 && worksOf(o.id).includes(w)), label + ' ' + w)
        }
      } else {
        const relation = ask.kind === 'teacher' ? 'teachers' : 'students'
        equal(ask.from, relation)
        equal(ask.note, topicOf(c, relation)!.answer)
        const truth = [...related(c.id, relation)].map(nameOf)
        ok(truth.includes(right), label)
        equal(right, topicOf(c, relation)!.people![0].name, label)
        for (const w of wrong) {
          ok(!truth.includes(w) && w !== c.name, label + ' ' + w)
          ok(characters.some(o => o.name === w && o.id !== c.id && periodGap(o.period, c.period) >= 2
            && !links.some(l => (l.source === o.id && l.target === c.id) || (l.source === c.id && l.target === o.id))), label + ' ' + w)
        }
      }
    }
    // Every question that can be asked is asked.
    equal(c.talk.asks.some(a => a.kind === 'work'), !!topicOf(c, 'works'), c.name)
    equal(c.talk.asks.some(a => a.kind === 'teacher'), !!topicOf(c, 'teachers'), c.name)
    equal(c.talk.asks.some(a => a.kind === 'student'), !!topicOf(c, 'students'), c.name)
  }
  console.log('asks per kind', perKind, 'right option position', positions)
})

test('two builds are the same', () => {
  deepEqual(build(), stops)
})

test('without connections nobody is named, and the rest stays', () => {
  const bare = buildTimeQuest(getSageById, getAllSages)
  for (const stop of bare) {
    for (const talk of [stop.talk, ...stop.locals.map(l => l.talk)]) {
      ok(!talk.topics.some(t => ['teachers', 'students', 'family'].includes(t.id)))
      ok(!talk.asks.some(a => a.kind === 'teacher' || a.kind === 'student'))
      ok(talk.topics.some(t => t.id === 'field'))
    }
  }
})

test('the game\'s data stays within its budget', () => {
  const bytes = Buffer.byteLength(JSON.stringify(stops))
  console.log('stops payload bytes', bytes)
  // Measured 187,421 on 2026-12-27 (12,845 -> 33,496 gzipped): the price of a real conversation with 114 characters.
  ok(bytes <= 200_000, String(bytes))
})
