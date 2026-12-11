import { ALL_PERIODS, type Period } from '@/lib/types'
import type { TimeStop } from '@/lib/timeQuest'
import { OBJECTS } from './fieldNotes'

/**
 * The gate challenge that ends a station.
 *
 * Three kinds, so the journey is not eleven rounds of the same multiple choice:
 * fit an object to its century, name a figure from what the catalogue records
 * about him, or put three centuries in order. Every question and every
 * explanation is built from the catalogue entries and from the game's own
 * object table — nothing here states a fact that is not already on the site.
 */
export type Challenge =
  | { kind: 'match'; prompt: string; card: string; options: { id: Period; label: string }[]; correct: Period }
  | { kind: 'who'; prompt: string; clues: string[]; options: { id: string; label: string }[]; correct: string }
  | { kind: 'order'; prompt: string; options: { id: Period; label: string }[]; correct: Period[] }

export const CHALLENGE_LABEL: Record<Challenge['kind'], string> = {
  match: 'התאמת חפץ לתקופה',
  who: 'זיהוי מתוך רמז',
  order: 'סידור לפי הזמן',
}

/** A fixed shuffle, so every visitor meets the same gate and the tests can pin it. */
function shuffle<T>(items: T[], seed: number): T[] {
  const out = items.slice()
  let state = (seed * 1103515245 + 12345) >>> 0
  for (let i = out.length - 1; i > 0; i--) {
    state = (state * 1103515245 + 12345) >>> 0
    const j = state % (i + 1)
      ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

const eraOf = (stops: TimeStop[], period: Period) => stops.find(s => s.period === period)?.era ?? period
const orderOf = (period: Period) => ALL_PERIODS.indexOf(period)

/** Three periods around this one, so the choice is between neighbours and not between extremes. */
function neighbours(period: Period, count: number): Period[] {
  const here = orderOf(period)
  const picked: Period[] = [period]
  for (let span = 1; picked.length < count && span < ALL_PERIODS.length; span++) {
    for (const side of [here - span, here + span]) {
      if (picked.length >= count) break
      const candidate = ALL_PERIODS[side]
      if (candidate && !picked.includes(candidate)) picked.push(candidate)
    }
  }
  return picked
}

/**
 * Not every station ends in a second puzzle: four of the eleven do, one of each
 * kind to begin with, so the journey varies without turning into a quiz.
 */
const GATES: Record<number, Challenge['kind']> = { 2: 'match', 5: 'who', 8: 'order', 10: 'who' }
export const gateKindFor = (index: number): Challenge['kind'] | null => GATES[index] ?? null

export function challengeFor(stops: TimeStop[], index: number): Challenge {
  const stop = stops[index]
  const kind: Challenge['kind'] = gateKindFor(index) ?? (['match', 'who', 'order'] as const)[index % 3]
  if (kind === 'match') {
    const choices = neighbours(stop.period, 3)
    return {
      kind: 'match',
      prompt: 'לאיזו תחנה שייך החפץ הזה?',
      card: OBJECTS[stop.period].title,
      options: shuffle(choices, index + 7).map(p => ({ id: p, label: eraOf(stops, p) })),
      correct: stop.period,
    }
  }
  if (kind === 'who') {
    // The person asked about is one met EARLIER on the road, not the one standing
    // here: asking about the sage of this very station is recall of one screen ago,
    // not a puzzle. The clues are the catalogue's own era, years and place.
    const met = stops.slice(0, index)
    const pool = met.length >= 3 ? met : stops.filter(s => s.id !== stop.id)
    const order = shuffle(pool.map(s => s.id), index + 101)
    const target = pool.find(s => s.id === order[0]) ?? stop
    const others = order.slice(1, 3).map(id => pool.find(s => s.id === id)!).filter(Boolean)
    const clues = [
      target.feminine ? `במאגר היא משויכת ל${target.era}.` : `במאגר הוא משויך ל${target.era}.`,
      target.years ? `השנים הרשומות בכרטיס: ${target.years}.` : 'בכרטיס לא רשומות שנים.',
      target.place ? `המקום הרשום בכרטיס: ${target.place}.` : 'בכרטיס לא רשום מקום.',
      `התחנה שבה נפגשתם: ${target.scene}.`,
    ]
    return {
      kind: 'who',
      prompt: 'במי מדובר? אחת מהדמויות שכבר פגשתם בדרך.',
      clues,
      options: shuffle([target, ...others].slice(0, 3), index + 13).map(s => ({ id: s.id, label: s.name })),
      correct: target.id,
    }
  }
  const trio = neighbours(stop.period, 3).sort((a, b) => orderOf(a) - orderOf(b))
  return {
    kind: 'order',
    prompt: 'סדרו את שלוש התקופות מן המוקדמת אל המאוחרת, לפי חלוקת המאגר.',
    options: shuffle(trio, index + 29).map(p => ({ id: p, label: eraOf(stops, p) })),
    correct: trio,
  }
}

/** What the sage's own note cites, used to point a wrong answer back at the source. */
export function sourceOf(note: string): string {
  const cited = note.match(/ראו[^.]*\./)
  return cited ? cited[0] : ''
}

/** A short, factual reason the chosen answer is not the one — never a new claim. */
export function explain(stops: TimeStop[], challenge: Challenge, picked: string): string {
  if (challenge.kind === 'match') {
    if (picked === challenge.correct) return ''
    const owner = (Object.keys(OBJECTS) as Period[]).find(p => OBJECTS[p].title === challenge.card)
    return owner
      ? `${challenge.card} הוא החפץ של תחנת ${eraOf(stops, owner)}, לא של ${eraOf(stops, picked as Period)}.`
      : 'זו לא התחנה של החפץ הזה.'
  }
  if (challenge.kind === 'who') {
    if (picked === challenge.correct) return ''
    const other = stops.find(s => s.id === picked)
    const target = stops.find(s => s.id === challenge.correct)
    if (!other || !target) return 'זו לא הדמות שהרמזים מצביעים עליה.'
    const tied = other.feminine ? 'משויכת' : 'משויך'
    return other.era !== target.era
      ? `${other.name} ${tied} במאגר ל${other.era}, והרמז מצביע על ${target.era}.`
      : `${other.name} אכן מ${other.era}, אבל השנים והמקום בכרטיס אינם מתאימים לרמזים.`
  }
  const wrong = challenge.correct.findIndex((p, i) => p !== (picked.split(',')[i] as Period))
  if (wrong < 0) return ''
  const before = challenge.correct[wrong]
  const after = challenge.correct[wrong + 1]
  return after
    ? `בחלוקת המאגר ${eraOf(stops, before)} קודמת ל${eraOf(stops, after)}.`
    : `${eraOf(stops, before)} היא האחרונה מבין השלוש בחלוקת המאגר.`
}

export const orderMatches = (picked: Period[], correct: Period[]) =>
  picked.length === correct.length && picked.every((p, i) => p === correct[i])
