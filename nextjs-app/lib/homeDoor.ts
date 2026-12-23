// The home page's front door (app/[locale]/page.tsx, components/home/): what it shows and when it steps aside
// for the app. Pure: no fs, no fetch, no data import, so the tests run it on the real corpus and the browser
// can bundle the URL rule (components/home/HomeGate.tsx) without a dataset coming along.
import type { Connection, Period, Sage } from './types'
import { ALL_PERIODS } from './types'
import { isPerson } from './person'

/**
 * The gate's own marker: `?app=1` keeps a visitor who entered the app there across a reload. The app's URL
 * writer (lib/urlState.ts::updateURLWithState) drops `tab` for the default graph tab and `sage` when the card
 * closes, so without it a reload of the plain graph would land on the door. The writer keeps every key it does
 * not own, so the marker rides along untouched.
 */
export const APP_MARKER = 'app'

/**
 * The address keys the app reads (lib/urlState.ts: tab, sage, regions, periods; its journey params: journey,
 * year; the lineage tab's Sinai view: view, focus) and the gate's marker. Any one of them means the visitor
 * came for the app, so the door is not shown. Anything else (utm_source=pwa, utm_medium …) is not app state.
 */
export const APP_URL_KEYS = ['tab', 'sage', 'regions', 'periods', 'journey', 'year', 'view', 'focus', APP_MARKER] as const

/** Whether this query string (`location.search`, with or without the "?") asks for the app. */
export function isAppUrl(search: string): boolean {
  const params = new URLSearchParams(search)
  return APP_URL_KEYS.some(k => params.has(k))
}

/** The address that enters the app on a tab from the door. */
export function appEntryHref(locale: string, tab: string): string {
  return `/${locale}?tab=${encodeURIComponent(tab)}&${APP_MARKER}=1`
}

/** The attribute the gate sets on <html>: `app` hides the door and shows the app (components/home/home.module.css). */
export const HOME_ATTR = 'data-home'

/**
 * Run inline before the door is painted (as lib/kidsReading's font script is): a deep link into the app marks
 * <html> so CSS hides the door and shows the app's skeleton at once, with no flash of the door.
 * The same rule as `isAppUrl` (tests/homeDoor.test.ts runs it against it).
 */
export function homeInitScript(): string {
  return (
    `try{var p=new URLSearchParams(location.search),k=${JSON.stringify(APP_URL_KEYS)};` +
    `for(var i=0;i<k.length;i++)if(p.has(k[i])){document.documentElement.setAttribute(${JSON.stringify(HOME_ATTR)},'app');break}}catch(e){}`
  )
}

/** Distinct roster neighbours per sage, over every link (self links and ends off the roster left out). */
export function neighbourCounts(links: ReadonlyArray<Pick<Connection, 'source' | 'target'>>, ids: ReadonlySet<string>): Map<string, number> {
  const seen = new Map<string, Set<string>>()
  const add = (a: string, b: string) => {
    let s = seen.get(a)
    if (!s) seen.set(a, (s = new Set()))
    s.add(b)
  }
  for (const l of links) {
    const a = String(l.source)
    const b = String(l.target)
    if (a === b || !ids.has(a) || !ids.has(b)) continue
    add(a, b)
    add(b, a)
  }
  return new Map([...seen].map(([id, s]) => [id, s.size]))
}

const byId = (a: string, b: string) => {
  const na = Number(a)
  const nb = Number(b)
  return Number.isFinite(na) && Number.isFinite(nb) && na !== nb ? na - nb : a.localeCompare(b)
}

export interface EraFace {
  period: Period
  id: string
}

type FaceSage = Pick<Sage, 'id' | 'period' | 'label' | 'chapter_type'> & { label_he?: string }

/**
 * One face per era, in the order of the generations: of the era's people who have a portrait, the one with the
 * most distinct link neighbours, ties by id order. An era with no such sage is left out.
 */
export function pickEraFaces(
  sages: readonly FaceSage[],
  links: ReadonlyArray<Pick<Connection, 'source' | 'target'>>,
  hasPortrait: (id: string) => boolean,
): EraFace[] {
  const degree = neighbourCounts(links, new Set(sages.map(s => String(s.id))))
  const best = new Map<Period, { id: string; n: number }>()
  for (const s of sages) {
    const id = String(s.id)
    if (!isPerson(s) || !hasPortrait(id)) continue
    const n = degree.get(id) ?? 0
    const cur = best.get(s.period)
    if (!cur || n > cur.n || (n === cur.n && byId(id, cur.id) < 0)) best.set(s.period, { id, n })
  }
  return ALL_PERIODS.filter(p => best.has(p)).map(period => ({ period, id: best.get(period)!.id }))
}

/** One sage in the door's search: id, the label in the page's language, the era's index in ALL_PERIODS, links. */
export type HomeName = [id: string, label: string, period: number, degree: number]

/** Every roster sage once, in id order, as the search box takes them. */
export function homeNames(
  sages: ReadonlyArray<Pick<Sage, 'id' | 'period'>>,
  labelOf: (id: string) => string,
  degree: ReadonlyMap<string, number>,
): HomeName[] {
  return [...sages]
    .sort((a, b) => byId(String(a.id), String(b.id)))
    .map(s => [String(s.id), labelOf(String(s.id)), Math.max(0, ALL_PERIODS.indexOf(s.period)), degree.get(String(s.id)) ?? 0])
}

/** Titles that are no name on their own ("רב (אבא אריכא)" must not become "רב"). */
const BARE_TITLES = new Set(['רב', 'רבי', 'הרב', 'ר׳', "ר'", 'רבן', 'Rav', 'Rabbi', 'Rabban', 'Рав', 'Рабби', 'Раббан'])

/**
 * A name for a tight place (the era faces, 80 px): the site's short name without its bracket or subtitle
 * (`short` is lib/tower.ts::shortName, passed in so this module stays light for the browser), unless that leaves
 * a bare title, when the whole name is kept: never cut inside a bracket.
 */
export function faceName(name: string, short: (n: string) => string): string {
  const s = short(name)
  return BARE_TITLES.has(s.trim()) ? name : s
}
