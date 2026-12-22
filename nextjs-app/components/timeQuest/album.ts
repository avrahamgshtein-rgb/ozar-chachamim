// The sticker album (round 29): the journal as a collection a child can hold.
// Pure, and derived from the save exactly as the Beit Midrash is (`done`,
// `found`, `met`): nothing new is stored, and an old save needs no migration.
//
// What it may say about a person is only the name the game already shows on
// that person's card, and only once he has been met. A sticker not yet earned
// carries no name, no years and no place: the album must not spoil who stands
// in a street before the child has walked up to him.

import type { TimeStop } from '@/lib/timeQuest'
import type { Period } from '@/lib/types'
import { FIND_KINDS, type FindKind, type Progress } from './progress'
import { faceName } from '@/lib/homeDoor'

export type StickerKind = 'host' | 'local' | 'find'

export interface Sticker {
  /** Unique in the whole album: `<station id>:host`, `<station id>:local:<id>`, `<station id>:find:<kind>`. */
  key: string
  kind: StickerKind
  station: number
  period: Period
  earned: boolean
  /** The host or the street sage (their roster id); a find's kind for a find. */
  id: string
  /** A street sage's place in the station's list: what dresses him (`localStyle`). */
  local?: number
  feminine: boolean
  /** The name the game shows on the card. null while the sticker is not earned. */
  name: string | null
}

export interface AlbumPage {
  station: number
  id: string
  period: Period
  era: string
  scene: string
  /** The station may be visited (index <= done). */
  reached: boolean
  /** Its gate was opened: the station's stamp. */
  stamped: boolean
  host: Sticker
  locals: Sticker[]
  finds: Sticker[]
}

export interface Album {
  pages: AlbumPage[]
  /** Person stickers (hosts and street sages): earned and in all. */
  earned: number
  total: number
  finds: number
  findsTotal: number
  stations: number
  stationsTotal: number
}

/** What a find is called once found: the same words the find's marker carries. */
export type FindName = (period: Period, kind: FindKind) => string

export function deriveAlbum(stops: TimeStop[], progress: Progress, findName: FindName): Album {
  let earned = 0, total = 0, finds = 0, findsTotal = 0
  const pages = stops.map((stop, station): AlbumPage => {
    const met = new Set(progress.met[stop.id] ?? [])
    const found = progress.found[stop.id] ?? []
    // A host is met through `done`, a street sage through `met` (as deriveHall).
    const hostEarned = station < progress.done
    const host: Sticker = {
      key: `${stop.id}:host`, kind: 'host', station, period: stop.period, earned: hostEarned,
      id: stop.id, feminine: stop.feminine, name: hostEarned ? stop.name : null,
    }
    const locals = stop.locals.map((local, i): Sticker => {
      const got = met.has(local.id)
      return {
        key: `${stop.id}:local:${local.id}`, kind: 'local', station, period: stop.period, earned: got,
        id: local.id, local: i, feminine: local.feminine, name: got ? local.name : null,
      }
    })
    const findStickers = FIND_KINDS.map((kind): Sticker => {
      const got = found.includes(kind)
      return {
        key: `${stop.id}:find:${kind}`, kind: 'find', station, period: stop.period, earned: got,
        id: kind, feminine: false, name: got ? findName(stop.period, kind) : null,
      }
    })
    for (const s of [host, ...locals]) { total++; if (s.earned) earned++ }
    for (const s of findStickers) { findsTotal++; if (s.earned) finds++ }
    return {
      station, id: stop.id, period: stop.period, era: stop.era, scene: stop.scene,
      reached: station <= progress.done, stamped: hostEarned,
      host, locals, finds: findStickers,
    }
  })
  return { pages, earned, total, finds, findsTotal, stations: Math.min(progress.done, stops.length), stationsTotal: stops.length }
}

/** Every earned sticker's key: what "new since this visit began" is measured against. */
export function earnedKeys(album: Album): string[] {
  const out: string[] = []
  for (const page of album.pages) for (const s of [page.host, ...page.locals, ...page.finds]) if (s.earned) out.push(s.key)
  return out
}

/**
 * What a sticker shows and says, the one place it is decided (the album draws
 * this and nothing else). An unearned one is a "?" with no name in its text or
 * its accessible name: only what kind of sticker it is and where it stands.
 */
export function stickerView(s: Sticker, n: number): { text: string; label: string } {
  if (!s.earned || !s.name) {
    const what = s.kind === 'host' ? 'הדמות של התחנה' : s.kind === 'local' ? `חכם ${n} ברחוב` : 'מציאה'
    return { text: '?', label: `${what}: עוד לא נמצא` }
  }
  return { text: stickerName(s.name), label: s.kind === 'find' ? s.name : `${s.name}: לפתוח את הכרטיס` }
}

/**
 * The street's grid, as the album may lay it out. On a phone, four columns of
 * about 75 px of 14 px type (9 characters a line) or three of about 100 px (13);
 * on a wide screen, columns of about 100 px of 16 px type (12 a line).
 */
export const STREET_GRIDS = {
  narrow: [{ cols: 4, cap: 9 }, { cols: 3, cap: 13 }],
  wide: [{ cols: 0, cap: 12 }],
} as const

/**
 * The lines a name breaks into when words are laid greedily into lines of
 * `cap` characters (a maqaf is a place to break too, and stays on its line).
 * A street sticker whose name needs more than two lines takes two places in
 * the grid instead of a smaller type or a word cut in half.
 */
export function nameLines(name: string, cap: number): string[] {
  const words = name.split(/(?<=\u05be)|\s+/).filter(Boolean)
  const lines: string[] = []
  for (const w of words) {
    const last = lines[lines.length - 1]
    const glue = last === undefined ? '' : last.endsWith('\u05be') ? '' : ' '
    if (last !== undefined && (last + glue + w).length <= cap) lines[lines.length - 1] = last + glue + w
    else lines.push(w)
  }
  return lines
}

/**
 * The name on a sticker: the card's own name without its bracketed epithet or
 * a dash's subtitle (the tower's `shortName` rule, lib/tower.ts), kept whole
 * when that would leave a bare title, as the home page's faces do (`faceName`).
 * Only words the card already shows; the accessible name keeps the whole one.
 */
export function stickerName(name: string): string {
  return faceName(name, n => n.replace(/\s*\([^)]*\)\s*/g, ' ').split(/\s+[–—-]\s+/)[0].trim() || n)
}

/** Alternating tilt of an earned sticker: ±3°, none in calm mode. */
export const stickerTilt = (n: number, calm: boolean): number => calm ? 0 : (n % 2 === 0 ? -3 : 3)

/** Rows a dense grid of `cols` columns needs for cells one or two places wide. */
export function denseRows(widths: number[], cols: number): number {
  const taken: boolean[][] = []
  const free = (r: number, c: number) => !(taken[r]?.[c])
  let rows = 0
  for (const w of widths) {
    place: for (let r = 0; ; r++) for (let c = 0; c + w <= cols; c++) {
      if (Array.from({ length: w }, (_, k) => free(r, c + k)).every(Boolean)) {
        taken[r] ??= []
        for (let k = 0; k < w; k++) taken[r][c + k] = true
        rows = Math.max(rows, r + 1)
        break place
      }
    }
  }
  return rows
}

/**
 * How a page's street is laid: which grid, and which stickers take two places
 * because their name would need a third line. The grid with the fewest rows
 * wins, and among equals the one listed last (the wider cells); a name is never
 * set smaller and never cut. `names` holds null for a sticker not yet earned.
 */
export function streetLayout(names: (string | null)[], grids: readonly { cols: number; cap: number }[]): { cols: number; long: boolean[] } {
  let best: { cols: number; long: boolean[]; rows: number } | null = null
  for (const g of grids) {
    const long = names.map(n => n !== null && nameLines(n, g.cap).length > 2)
    const rows = g.cols > 0 ? denseRows(long.map(l => (l ? 2 : 1)), g.cols) : 0
    if (!best || rows <= best.rows) best = { cols: g.cols, long, rows }
  }
  return best ? { cols: best.cols, long: best.long } : { cols: 0, long: names.map(() => false) }
}
