import { bookTies, type BookTie } from './questBookTie'
import type { RouteKey } from './kidsJourney'
import { ALL_PERIODS, ERA_LABELS, type Connection, type Period, type Sage } from './types'
import type { TeachPair } from '../components/timeQuest/hallTypes'
import { NO_TALK, type CharacterTalk } from '../components/timeQuest/talkTypes'
import { talkFor, type TalkWorld } from './timeQuestTalk'
import { labelParts } from './displayName'
import { portraitAlt, portraitCredit, portraitOf } from './portraits'
import { isPerson } from './person'
import { formatYearRangeFor } from './utils'
import { capacityOf } from '../components/timeQuest/locals'
import { decodeMap, type MapFile } from '../components/timeQuest/world'
import mapFile from '../public/time-quest/maps.json'

const MAPS = mapFile as unknown as MapFile

type Encounter = { id: string; scene: string; question: string; choices: [string, string, string]; correct: 0 | 1 | 2; note: string; art: 'camp' | 'hills' | 'city' | 'river' | 'study' }
export type TimeStop = Encounter & { period: Period; era: string; name: string; years: string; place: string; bio: string; feminine: boolean; book: Partial<Record<RouteKey, BookTie>>; locals: QuestLocal[]; portrait: QuestFace | null
  /** What the traveller can ask the host and what the host asks back (round 33); see lib/timeQuestTalk.ts. */
  talk: CharacterTalk }

/**
 * Another sage of the same century, standing somewhere in the station.
 *
 * A period with one person in it is a portrait; the catalogue holds between
 * three and a hundred and fifty for every one of the eleven, and these are the
 * ones the traveller can walk up to and ask. Everything shown is the roster's
 * own: the name, the years, the place and the opening sentence of the bio. The
 * game adds no fact about them, and the robe they are drawn in is costume, not
 * a claim - the same rule the station's own guide has always followed.
 */
export type QuestLocal = {
  id: string; name: string; years: string; place: string; bio: string; feminine: boolean
  /** His face from his podcast episode, when the site has one; see `portraitFor`. */
  portrait: QuestFace | null
  /** What the traveller can ask and what the sage asks back (round 33); see lib/timeQuestTalk.ts. */
  talk: CharacterTalk
}
/**
 * How many of the century's sages stand in its station.
 *
 * Raised from 4 on 2026-12-11, when a station became a town of two streets and
 * the owner asked for its people to come from the dataset. It is a ceiling, not
 * a quota: the roster holds 151 Rishonim and 3 of the Exodus, so a short
 * century simply shows everyone it has and nobody is invented to fill a street.
 */
export const LOCALS_PER_STATION = 12

/** First sentence, else a cut at a word boundary: the card has room for one. */
function opening(raw: string | undefined, limit: number): string {
  const bio = raw?.replace(/\s+/g, ' ').trim() ?? ''
  // At least forty characters before the full stop: several entries open with a
  // sentence of two words (Rebecca's is one), and "one sentence" has to mean
  // something a card can show, not a fragment.
  const first = bio.match(new RegExp('^.{40,' + limit + '}?[.!?](?=\\s|$)'))?.[0]
  if (first) return first
  return bio.length > limit ? bio.slice(0, limit - 5).replace(/\s+\S*$/, '') + '…' : bio
}

/**
 * Spread, not the top of the list: `want` entries taken at even steps across the
 * whole of it, so the four met in a century that holds a hundred and fifty come
 * from across it instead of being four neighbours in the roster's own order.
 */
function spread<T>(list: T[], want: number): T[] {
  if (list.length <= want || want < 2) return list.slice(0, want)
  const out: T[] = []
  for (let i = 0; i < want; i++) out.push(list[Math.round((i * (list.length - 1)) / (want - 1))])
  return out
}

/**
 * The street can hold only so many (see `capacityOf`), and what a station promises
 * is what it holds. When the twelve are more than the ground takes, who stands is
 * decided here by a rule and not left to the order:
 *   1. a sage with a portrait first: a child meets a face (round 21);
 *   2. then the better connected one (most links on the roster), the one whose
 *      page leads on to the most others;
 *   3. then the lower id, so the choice is the same on every build.
 * The twelve were already spread across the century by `spread`, so the mix of
 * early and late, men and women, is the roster's own; the rule only decides among
 * them and invents nobody. A station that holds all of them keeps the order it
 * had, so what each wears (`localStyle` is keyed by position) does not move there.
 */
export function fitToGround(list: Sage[], room: number, links: (id: string) => number = () => 0): Sage[] {
  if (list.length <= room) return list
  const rank = (sage: Sage) => [portraitOf(sage.id) ? 0 : 1, -links(sage.id), Number(sage.id) || 0]
  return list.slice().sort((a, b) => {
    const x = rank(a), y = rank(b)
    return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]
  }).slice(0, Math.max(0, room))
}

function localsFor(period: Period, exclude: string, all: Sage[], want: number, links: (id: string) => number = () => 0): QuestLocal[] {
  const ready = all.filter(sage =>
    sage.period === period && sage.id !== exclude && !!sage.label
    // A book, a topic, an event or a dynasty is not someone a child walks up to
    // and asks. Two stood in the streets until 2026-12-18 — תרגום השבעים among
    // the people of the Second Temple and שושלת אבוחצירא among the modern ones —
    // each drawn as a bearded man in the century's robe, each with a sign saying
    // "talk to" it and a card offering "his page". The street says what the rest
    // of the site already says: see `isPerson`.
    && isPerson(sage)
    && (sage.bio ?? '').replace(/\s+/g, ' ').trim().length >= 40)
  const byId = (a: Sage, b: Sage) => (Number(a.id) || 0) - (Number(b.id) || 0)
  // The ones the site has researched come first, since their page is worth the
  // walk; the rest only top the list up when a short century has too few.
  const studied = ready.filter(sage => sage.has_research).sort(byId)
  let chosen = spread(studied, want)
  if (chosen.length < want) {
    const have = new Set(chosen.map(sage => sage.id))
    for (const sage of ready.slice().sort(byId)) {
      if (chosen.length >= want) break
      if (!have.has(sage.id)) { chosen.push(sage); have.add(sage.id) }
    }
  }
  const room = capacityOf(decodeMap(period, MAPS.maps[period]), period)
  chosen = fitToGround(chosen, room, links)
  return chosen.map(sage => ({
    id: sage.id,
    name: labelParts(sage.label).name,
    years: formatYearRangeFor('he', sage.birth_year, sage.death_year, sage.date_precision),
    place: sage.location ?? '',
    bio: opening(sage.bio, 190),
    feminine: (sage.tags ?? []).includes('נשים'),
    portrait: portraitFor(sage.id, labelParts(sage.label).name),
    talk: NO_TALK,
  }))
}

const STOPS: Record<Period, Encounter> = {
  patriarchs: {id:'448',scene:'אור באוהל',question:'מי בנה של שרה לפי ספר בראשית?',choices:['יעקב','יצחק','יוסף'],correct:1,note:'שרה ילדה את יצחק. ראו בראשית כ״א.',art:'camp'},
  exodus: {id:'629',scene:'שירה על שפת הים',question:'מה לקחה מרים בידה אחרי קריעת ים סוף?',choices:['תוף','שופר','כינור'],correct:0,note:'מרים לקחה תוף והנשים יצאו אחריה בתופים ובמחולות. ראו שמות ט״ו, כ׳.',art:'river'},
  judges: {id:'389',scene:'מתחת לתומר',question:'תחת איזה עץ ישבה דבורה לשפוט את ישראל?',choices:['אלון','זית','תומר'],correct:2,note:'המקרא מכנה את המקום ״תומר דבורה״. ראו שופטים ד׳, ה׳.',art:'hills'},
  kings: {id:'270',scene:'הספר שנמצא',question:'לאיזו נביאה פנו אנשי המלך יאשיהו בעקבות מציאת ספר התורה?',choices:['חולדה','חנה','מרים'],correct:0,note:'המשלחת פנתה לחולדה הנביאה. ראו מלכים ב׳ כ״ב, י״ד.',art:'city'},
  'second-temple': {id:'505',scene:'הלומד שעל הארובה',question:'אדם אחד ביקש להתגייר וללמוד את כל התורה כולה כשהוא עומד על רגל אחת. מה ענה לו הלל?',choices:['על שלושה דברים העולם עומד','מה ששנוא עליך, אל תעשה לחברך','הוי מקבל את כל האדם בסבר פנים יפות'],correct:1,note:'״דעלך סני לחברך לא תעביד — זו היא כל התורה כולה, ואידך פירושה הוא, זיל גמור״: השאר הוא פירוש, לך ולמד. ראו שבת ל״א ע״א. את שני המשפטים האחרים אמרו שמעון הצדיק ושמאי (אבות א׳).',art:'city'},
  tannaim: {id:'580',scene:'בית המדרש בציפורי',question:'עם עריכתו של איזה חיבור מזוהה רבי יהודה הנשיא?',choices:['השולחן ערוך','התלמוד הבבלי','המשנה'],correct:2,note:'רבי יהודה הנשיא מזוהה עם עריכת המשנה.',art:'study'},
  amoraim: {id:'704',scene:'אור על נהרות בבל',question:'לאיזה חיבור נקשרת פעילותו של רב אשי במתא מחסיא?',choices:['התלמוד הבבלי','משנה תורה','ספר בן סירא'],correct:0,note:'רב אשי נחשב לדמות מרכזית בגיבוש התלמוד הבבלי. אין פירוש הדבר שחיבר אותו לבדו.',art:'river'},
  geonim: {id:'344',scene:'מכתב בין ישיבות',question:'איזה חיבור נמנה עם כתביו של רב סעדיה גאון?',choices:['ספר הכוזרי','אמונות ודעות','מורה הנבוכים'],correct:1,note:'״אמונות ודעות״ הוא חיבורו הפילוסופי של רס״ג.',art:'study'},
  rishonim: {id:'600',scene:'כתבי יד בפוסטאט',question:'מי היה אביו של רבי אברהם בן מימון?',choices:['רבי משה בן מימון','רבנו בחיי בן אשר','רבי יהודה הלוי'],correct:0,note:'רבי אברהם היה בנו של רבי משה בן מימון, הרמב״ם.',art:'city'},
  acharonim: {id:'443',scene:'מדרגות האבן של צפת',question:'איזה ספר הלכה כתב רבי יוסף קארו?',choices:['משנה ברורה','קיצור שולחן ערוך','שולחן ערוך'],correct:2,note:'רבי יוסף קארו חיבר את ״בית יוסף״ ואת ״שולחן ערוך״.',art:'hills'},
  modern: {id:'134',scene:'דרך אל ירושלים',question:'איזה מספרי ההגות הבאים מבוסס על כתבי הרב קוק?',choices:['חובות הלבבות','אורות הקודש','מסילת ישרים'],correct:1,note:'״אורות הקודש״ נערך מכתבי הרב קוק בידי הרב דוד כהן, המכונה הנזיר.',art:'city'},
}

/**
 * A character's picture for a card drawn inside the world: the podcast cover cut
 * to head and shoulders. `src` (128 px) is the small one; `large` (384 px) is the
 * dialogue window's. The caption and the alt are never written by hand here: they
 * come from `portraitCredit` / `portraitAlt` with the portrait itself, so a
 * photograph never carries the illustration wording. `href` is where the credit
 * leads (the episode on the character's own page).
 */
export type QuestFace = { src: string; title: string; large: string; credit: string; alt: string; kind: 'illustration' | 'photo'; href: string }

export function portraitFor(id: string, name: string): QuestFace | null {
  const portrait = portraitOf(id)
  if (!portrait) return null
  const credit = portraitCredit(portrait, 'he')
  return {
    src: portrait.srcSm, title: credit, large: portrait.src, credit, kind: portrait.kind,
    alt: portraitAlt(name, 'he', portrait), href: `/he/sage/${encodeURIComponent(id)}#listen`,
  }
}

export function buildTimeQuest(
  getSage: (id: string) => Sage | null,
  getAll: () => Sage[] = () => [],
  links: (id: string) => number = () => 0,
  /** The merged corpus links: what a character names when asked who taught him. None: nobody is named. */
  connections: Connection[] = [],
): TimeStop[] {
  const all = getAll()
  const stops: TimeStop[] = ALL_PERIODS.map(period => {
    const encounter = STOPS[period]
    const sage = getSage(encounter.id)
    if (!sage || sage.period !== period) throw new Error('Time Quest: invalid catalog reference ' + encounter.id + ' (' + period + ')')
    // A station's host is spoken to, so the same rule holds for the eleven: a
    // book or a topic can never become one of them by a change in the roster.
    if (!isPerson(sage)) throw new Error('Time Quest: ' + encounter.id + ' is not a person (' + (sage.chapter_type ?? '?') + ')')
    // Do not invent dates or identify the scene artwork as a documented place.
    return {
      ...encounter, period, era: ERA_LABELS[period].he, name: labelParts(sage.label).name,
      years: formatYearRangeFor('he', sage.birth_year, sage.death_year, sage.date_precision),
      place: sage.location ?? '',
      // The roster marks a woman with the whole tag נשים, and the game's Hebrew agrees
      // with her, as the rest of the site does.
      feminine: (sage.tags ?? []).includes('נשים'), book: bookTies(encounter.id, period, getSage),
      bio: opening(sage.bio, 255),
      locals: localsFor(period, encounter.id, all, LOCALS_PER_STATION, links),
      portrait: portraitFor(encounter.id, labelParts(sage.label).name),
      talk: NO_TALK,
    }
  })
  // The conversations are built last: an answer that names a teacher says where
  // he stands in the game, and a question's wrong options come from the whole cast.
  const where: TalkWorld['where'] = new Map()
  const cast: TalkWorld['cast'] = []
  stops.forEach((stop, station) => {
    const add = (person: { id: string; name: string; place: string; feminine: boolean }, local: number | 'host') => {
      if (where.has(person.id)) return
      where.set(person.id, { station, local })
      cast.push({ id: person.id, name: person.name, period: stop.period, place: person.place, works: getSage(person.id)?.works ?? [], feminine: person.feminine })
    }
    add(stop, 'host')
    stop.locals.forEach((local, i) => add(local, i))
  })
  const world: TalkWorld = { getSage, connections, where, cast, degree: links }
  for (const stop of stops) {
    const host = getSage(stop.id)
    if (host) stop.talk = talkFor(host, stop.bio, world)
    for (const local of stop.locals) {
      const sage = getSage(local.id)
      if (sage) local.talk = talkFor(sage, local.bio, world)
    }
  }
  return stops
}

/** Everyone the traveller can speak to: each station's host and the sages in its street. */
export function meetableIds(stops: TimeStop[]): string[] {
  const ids = new Set<string>()
  for (const stop of stops) {
    ids.add(stop.id)
    for (const local of stop.locals) ids.add(local.id)
  }
  return [...ids]
}

/**
 * Who taught whom, among `ids`, exactly as the catalogue records it: a `teacher`
 * link reads source-teaches-target, a `student` link the other way round. Nothing
 * is inferred, and a pair with an end outside `ids` is dropped.
 */
export function teachingPairs(connections: Connection[], ids: Iterable<string>): TeachPair[] {
  const known = new Set(ids)
  const seen = new Set<string>()
  const out: TeachPair[] = []
  for (const link of connections) {
    if (link.type !== 'teacher' && link.type !== 'student') continue
    const [teacher, student] = link.type === 'teacher' ? [link.source, link.target] : [link.target, link.source]
    if (teacher === student || !known.has(teacher) || !known.has(student)) continue
    const key = teacher + '>' + student
    if (seen.has(key)) continue
    seen.add(key)
    out.push([teacher, student])
  }
  return out
}
