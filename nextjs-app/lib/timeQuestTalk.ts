/**
 * What a character of the Gates of Time can be asked, and what he asks back,
 * built from the roster alone (round 33). Pure: no DOM, no fetch.
 *
 * Nothing here writes a sentence about anyone: every answer, note and right
 * option is the roster's own text (the bio, the core idea, the field, the works,
 * the era label, the name of a person the corpus links), and a wrong option is
 * another character's. The only words of ours are the separator ", " and the
 * suffix " ועוד" when a list was cut. Every pick is deterministic (a hash of the
 * sage's id), so two builds are the same game.
 */
import { ALL_PERIODS, ERA_LABELS, type Connection, type ConnectionType, type Period, type Sage } from './types'
import { labelParts } from './displayName'
import { isPerson } from './person'
import { regionsOf } from './regions'
import type { CharacterTalk, TalkAsk, TalkPerson, TalkTopic } from '../components/timeQuest/talkTypes'

/** One character of the game, as the builder of the questions needs him (for the wrong options). */
export type CastMember = { id: string; name: string; period: Period; place: string; works: string[]; feminine: boolean }

export type TalkWorld = {
  getSage: (id: string) => Sage | null
  /** The merged corpus links, as the pages use them (lib/serverData.ts::getAllConnections). */
  connections: Connection[]
  /** Where each character of the game stands: the station's index, and the host or the n-th street sage. */
  where: Map<string, { station: number; local: number | 'host' }>
  /** Every character of the game. */
  cast: CastMember[]
  /** How many links a sage has on the roster (orders the people an answer names). */
  degree: (id: string) => number
}

const PEOPLE_MAX = 4
const WORKS_MAX = 5
const CUT_MARK = ' ועוד'

const clean = (s: string | undefined) => (s ?? '').replace(/\s+/g, ' ').trim()

/** FNV-1a: decides every pick and the place of the right option. */
function hash(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  return h >>> 0
}

/** Numeric ids first in order; anything else after them, by text. */
const byId = (a: { id: string }, b: { id: string }) =>
  (Number(a.id) || 0) - (Number(b.id) || 0) || a.id.localeCompare(b.id)

/** `list` sorted by id and turned to start at the place the hash says. */
function rotated<T extends { id: string }>(list: T[], seed: string): T[] {
  const sorted = list.slice().sort(byId)
  if (!sorted.length) return sorted
  const start = hash(seed) % sorted.length
  return [...sorted.slice(start), ...sorted.slice(0, start)]
}

/** Whole sentences while they fit in `limit`; a first sentence that does not is cut at a word. */
function sentences(text: string, limit: number): string {
  let out = ''
  for (const sentence of text.split(/(?<=[.!?])\s+/)) {
    const next = out ? out + ' ' + sentence : sentence
    if (next.length > limit) break
    out = next
  }
  if (out) return out
  return text.slice(0, limit - 4).replace(/\s+\S*$/, '') + '…'
}

const worksOf = (works: string[] | undefined) => [...new Set((works ?? []).map(clean).filter(Boolean))]

// A title compared without nikud, quotation marks, punctuation or spaces.
const plain = (title: string) => title.replace(/[֑-ׇ]/g, '').replace(/[^0-9A-Za-zא-ת]/g, '')

// Titles many authors share: as a wrong option one of these could well be his too.
const GENERIC = ['פירוש', 'ביאור', 'חידושי', 'חידושים', 'שו"ת', 'שו״ת', 'תשובות', 'דרשות', 'פיוטים', 'שירים', 'שירת', 'מכתבים', 'אגרות', 'פסקי', 'הגהות', 'תרגום', 'ספר ה']
const isGeneric = (title: string) => {
  const bare = title.replace(/[֑-ׇ]/g, '')
  return GENERIC.some(prefix => bare.startsWith(prefix))
}

type Relation = 'teachers' | 'students' | 'family'

function relatives(sage: Sage, relation: Relation, world: TalkWorld): TalkPerson[] {
  const ids = new Set<string>()
  for (const link of world.connections) {
    let other: string | null = null
    if (relation === 'family') {
      if (link.type === 'family') other = link.source === sage.id ? link.target : link.target === sage.id ? link.source : null
    } else if (link.type === 'teacher' || link.type === 'student') {
      // `teacher`: the source taught the target. `student`: the source learned from the target.
      const [teacher, student] = link.type === 'teacher' ? [link.source, link.target] : [link.target, link.source]
      if (relation === 'teachers' && student === sage.id) other = teacher
      if (relation === 'students' && teacher === sage.id) other = student
    }
    if (other !== null && other !== sage.id) ids.add(other)
  }
  const station = world.where.get(sage.id)?.station
  const rank = (id: string) => {
    const at = world.where.get(id)
    return at === undefined ? 2 : at.station === station ? 0 : 1
  }
  return [...ids]
    .map(id => ({ id, other: world.getSage(id) }))
    .filter((p): p is { id: string; other: Sage } => !!p.other && isPerson(p.other))
    .sort((a, b) => rank(a.id) - rank(b.id) || world.degree(b.id) - world.degree(a.id) || byId(a, b))
    .map(({ id, other }) => {
      const at = world.where.get(id)
      return { id, name: labelParts(other.label).name, feminine: (other.tags ?? []).includes('נשים'), ...(at ? { at } : {}) }
    })
}

function topicsOf(sage: Sage, shownBio: string, world: TalkWorld) {
  const topics: TalkTopic[] = []
  /** Every relative, before the cut to four: none of them may be a wrong option. */
  const all: Record<Relation, TalkPerson[]> = { teachers: [], students: [], family: [] }

  const bio = clean(sage.bio)
  if (!shownBio.endsWith('…') && bio.startsWith(shownBio)) {
    const rest = bio.slice(shownBio.length).trim()
    if (rest.length >= 20) topics.push({ id: 'more', answer: sentences(rest, 280) })
  }
  const field = clean(sage.field)
  if (field) topics.push({ id: 'field', answer: field })
  const idea = clean(sage.core_concept)
  if (idea.length >= 12 && !bio.includes(idea)) topics.push({ id: 'idea', answer: idea.length <= 240 ? idea : sentences(idea, 240) })
  const works = worksOf(sage.works)
  if (works.length) topics.push({ id: 'works', answer: works.slice(0, WORKS_MAX).join(', ') + (works.length > WORKS_MAX ? CUT_MARK : '') })
  for (const relation of ['teachers', 'students', 'family'] as const) {
    all[relation] = relatives(sage, relation, world)
    const people = all[relation].slice(0, PEOPLE_MAX)
    if (!people.length) continue
    const answer = people.map(p => p.name).join(', ') + (all[relation].length > PEOPLE_MAX ? CUT_MARK : '')
    topics.push({ id: relation, answer, people })
  }
  return { topics, all, works }
}

/** The right option among two wrong ones, its place decided by the hash. */
function ask(sage: Sage, kind: TalkAsk['kind'], right: string, wrong: [string, string], note: string, from: TalkAsk['from']): TalkAsk {
  const correct = (hash(sage.id + ':' + kind + ':at') % 3) as 0 | 1 | 2
  const options: string[] = [...wrong]
  options.splice(correct, 0, right)
  return { kind, options: options as [string, string, string], correct, note, from }
}

/** The index distance between two centuries of the game. */
const apart = (a: Period, b: Period) => Math.abs(ALL_PERIODS.indexOf(a) - ALL_PERIODS.indexOf(b))

function asksOf(sage: Sage, built: ReturnType<typeof topicsOf>, world: TalkWorld): TalkAsk[] {
  const asks: TalkAsk[] = []
  const topic = (id: TalkTopic['id']) => built.topics.find(t => t.id === id)

  // era: two centuries that are neither his nor next to it.
  const others = ALL_PERIODS.filter(p => apart(p, sage.period) >= 2)
  const first = hash(sage.id + ':era:1') % others.length
  const second = (first + 1 + (hash(sage.id + ':era:2') % (others.length - 1))) % others.length
  const era = ERA_LABELS[sage.period].he
  asks.push(ask(sage, 'era', era, [ERA_LABELS[others[first]].he, ERA_LABELS[others[second]].he], era, null))

  // place: two other characters' places, in regions that are not his nor each other's.
  const fits = (place: string) => place.length >= 2 && place.length <= 60
  const place = clean(sage.location)
  const regions = regionsOf(place)
  if (fits(place) && regions.length) {
    const taken = new Set<string>(regions)
    const wrong: string[] = []
    for (const member of rotated(world.cast, sage.id + ':place')) {
      const theirs = clean(member.place)
      const where = regionsOf(theirs)
      if (member.id === sage.id || !fits(theirs) || !where.length) continue
      if (theirs === place || wrong.includes(theirs) || where.some(r => taken.has(r))) continue
      where.forEach(r => taken.add(r))
      wrong.push(theirs)
      if (wrong.length === 2) break
    }
    if (wrong.length === 2) asks.push(ask(sage, 'place', place, [wrong[0], wrong[1]], place, null))
  }

  // What his own story says: a wrong option it names could be true after all.
  const told = plain(clean(sage.bio) + ' ' + clean(sage.core_concept))

  // work: a title of his among one each of two characters from far-off centuries.
  const works = topic('works')
  if (works) {
    const mine = new Set(built.works.map(plain))
    const wrong: string[] = []
    for (const member of rotated(world.cast, sage.id + ':work')) {
      if (member.id === sage.id || apart(member.period, sage.period) < 2) continue
      // Not generic, not his, not named in his own story, and not the other wrong title.
      const theirs = worksOf(member.works).filter(title => {
        const key = plain(title)
        return !!key && !isGeneric(title) && !mine.has(key) && !told.includes(key) && !wrong.some(w => plain(w) === key)
      })
      if (!theirs.length) continue
      wrong.push(theirs[hash(sage.id + ':work:' + member.id) % theirs.length])
      if (wrong.length === 2) break
    }
    if (wrong.length === 2) asks.push(ask(sage, 'work', built.works[0], [wrong[0], wrong[1]], works.answer, 'works'))
  }

  // teacher, student: a name the corpus links, among two it does not link to him at all.
  const linked = new Set<string>()
  for (const link of world.connections as { source: string; target: string; type: ConnectionType }[]) {
    if (link.source === sage.id) linked.add(link.target)
    if (link.target === sage.id) linked.add(link.source)
  }
  for (const [kind, relation] of [['teacher', 'teachers'], ['student', 'students']] as const) {
    const answered = topic(relation)
    if (!answered) continue
    const named = new Set([...built.all[relation].map(p => p.name), labelParts(sage.label).name])
    const wrong: string[] = []
    for (const member of rotated(world.cast, sage.id + ':' + kind)) {
      if (member.id === sage.id || linked.has(member.id) || apart(member.period, sage.period) < 2) continue
      if (named.has(member.name) || told.includes(plain(member.name))) continue
      named.add(member.name)
      wrong.push(member.name)
      if (wrong.length === 2) break
    }
    if (wrong.length === 2) asks.push(ask(sage, kind, built.all[relation][0].name, [wrong[0], wrong[1]], answered.answer, relation))
  }
  return asks
}

/**
 * The conversation of one character.
 * `shownBio` is the opening sentence his card already shows (TimeStop.bio / QuestLocal.bio),
 * so "tell me more" never repeats it.
 */
export function talkFor(sage: Sage, shownBio: string, world: TalkWorld): CharacterTalk {
  const built = topicsOf(sage, shownBio, world)
  return { topics: built.topics, asks: asksOf(sage, built, world) }
}
