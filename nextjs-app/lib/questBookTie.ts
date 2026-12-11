// Where a station of the Gates of Time meets the owner's children's books.
// Both are laid out by the generations, so a station and a chapter can be tied
// together honestly: first when the book's chapter is about this very sage, and
// otherwise when its sage belongs to the same period of the roster. Nothing here
// invents a connection - a route with no chapter in that period simply gets none.
import { KIDS_ROUTES, KIDS_PATH, stationAnchor, type RouteKey } from './kidsJourney'
import { KIDS_BOOKS_AVAILABLE, readStationHref } from './kidsBookLinks'
import type { Period, Sage } from './types'

export type BookTie = {
  route: RouteKey
  n: number
  title: string
  /** The book's own words for when the chapter happens. */
  when: string
  href: string
  /** True when the chapter is about this very sage, not merely his period. */
  exact: boolean
}

export function bookTies(sageId: string, period: Period, getSage: (id: string) => Sage | null): Partial<Record<RouteKey, BookTie>> {
  const out: Partial<Record<RouteKey, BookTie>> = {}
  for (const route of KIDS_ROUTES) {
    const tie = (station: typeof route.stations[number], exact: boolean): BookTie => ({
      route: route.key, n: station.n, title: station.title, when: station.when, exact,
      href: KIDS_BOOKS_AVAILABLE[route.key]
        ? readStationHref(route.key, station.n)
        : `${KIDS_PATH}#${stationAnchor(route.key, station.n)}`,
    })
    const same = route.stations.find(st => st.who.some(p => p.id === sageId))
    if (same) { out[route.key] = tie(same, true); continue }
    const era = route.stations.find(st => st.who.some(p => p.id && getSage(p.id)?.period === period))
    if (era) out[route.key] = tie(era, false)
  }
  return out
}
