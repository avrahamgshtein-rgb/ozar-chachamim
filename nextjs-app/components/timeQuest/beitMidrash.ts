/**
 * The Beit Midrash (round 25): six bundles, each completing one part of a hall.
 *
 * Pure: no React, no DOM, no storage. Every bundle is a function of the progress
 * that already exists (`done`, `found`, `met`), so an old save shows exactly what
 * it earned and nothing here is ever written back.
 */
import { FIND_KINDS, type Progress } from './progress'
import {
  BUNDLE_ORDER, BUNDLE_PART, type BundleId, type BundleState, type HallState, type HallWorld, type HallPartId, type TeachPair,
} from './hallTypes'
import type { TimeStop } from '../../lib/timeQuest'

export const BUNDLE_RULES: Record<BundleId, { title: string; rule: string; need: number }> = {
  foundation: { title: 'היסוד', rule: 'עוברים שלוש תחנות בדרך.', need: 3 },
  walls: { title: 'הקירות', rule: 'מוצאים פריט מהתקופה בחמש תחנות.', need: 5 },
  shelves: { title: 'ארון הספרים', rule: 'פוגשים ארבעה חכמים: רב ותלמיד שלו, ועוד רב ותלמיד שלו.', need: 2 },
  lamp: { title: 'נר התמיד', rule: 'פוגשים שלוש נשים חכמות.', need: 3 },
  window: { title: 'החלון', rule: 'מוצאים את כל חמש המציאות בתחנה אחת.', need: 1 },
  roof: { title: 'הגג', rule: 'פוגשים חכם ברחוב בכל תקופה ותקופה.', need: 11 },
}

/** The plain value the derivation needs, taken from what the server built. */
export function hallWorld(stops: TimeStop[], pairs: TeachPair[]): HallWorld {
  return {
    stations: stops.map(stop => ({
      id: stop.id, period: stop.period, hostId: stop.id, hostFeminine: stop.feminine,
      locals: stop.locals.map(local => ({ id: local.id, feminine: local.feminine })),
    })),
    pairs: pairs.map(([a, b]) => [a, b] as TeachPair),
  }
}

/**
 * How many pairs, no two sharing a person, `pairs` can give among `known`,
 * COUNTED ONLY UP TO `ceiling`: it stops as soon as it has found that many, so
 * the result is "at least min(true maximum, ceiling)", not the true maximum.
 * Do not reuse it where the real maximum matters.
 */
function disjointPairsUpTo(pairs: TeachPair[], known: Set<string>, ceiling: number): number {
  const live = pairs.filter(([a, b]) => a !== b && known.has(a) && known.has(b))
  let best = 0
  const walk = (from: number, used: Set<string>, count: number) => {
    if (count > best) best = count
    for (let i = from; i < live.length && best < ceiling; i++) {
      const [a, b] = live[i]
      if (used.has(a) || used.has(b)) continue
      used.add(a); used.add(b)
      walk(i + 1, used, count + 1)
      used.delete(a); used.delete(b)
    }
  }
  walk(0, new Set(), 0)
  return Math.min(best, ceiling)
}

export function deriveHall(progress: Progress, world: HallWorld): HallState {
  const women = new Set<string>()
  const known = new Set<string>()
  const periods = new Set<string>()
  let walls = 0
  let windows = 0
  world.stations.forEach((station, index) => {
    // A host is "met" through `progress.done` (his station index is below `done`),
    // not through `met`: `withMet` is called only for street sages.
    if (index < progress.done) {
      known.add(station.hostId)
      if (station.hostFeminine) women.add(station.hostId)
    }
    // `met` may hold sages who no longer stand here: only the current ones count,
    // exactly as `stationShare` does.
    const met = new Set(progress.met[station.id] ?? [])
    for (const local of station.locals) {
      if (!met.has(local.id)) continue
      known.add(local.id)
      periods.add(station.period)
      if (local.feminine) women.add(local.id)
    }
    const kinds = progress.found[station.id] ?? []
    if (kinds.includes('object')) walls++
    if (FIND_KINDS.every(kind => kinds.includes(kind))) windows++
  })
  const periodCount = new Set(world.stations.map(station => station.period)).size
  const have: Record<BundleId, number> = {
    foundation: progress.done,
    walls,
    shelves: disjointPairsUpTo(world.pairs, known, BUNDLE_RULES.shelves.need),
    lamp: women.size,
    window: windows,
    roof: periods.size,
  }
  // The roof asks for every period the world has (eleven in the real one).
  const bundles: BundleState[] = BUNDLE_ORDER.map(id => {
    const rule = BUNDLE_RULES[id]
    const need = id === 'roof' ? Math.max(1, Math.min(rule.need, periodCount)) : rule.need
    const got = Math.min(have[id], need)
    return { id, title: rule.title, rule: rule.rule, have: got, need, done: got >= need, part: BUNDLE_PART[id] }
  })
  const built = {} as Record<HallPartId, boolean>
  for (const bundle of bundles) built[bundle.part] = bundle.done
  const completed = bundles.filter(bundle => bundle.done).length
  return { bundles, built, completed, whole: completed === bundles.length }
}
