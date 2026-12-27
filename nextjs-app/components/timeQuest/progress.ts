/**
 * What the browser remembers between visits.
 *
 * The key is the one the published game already uses, so a visitor who walked
 * six stations before this version keeps them: a v1 save (flat lists of
 * discoveries and objects) is read and turned into the per-station record v2
 * keeps, and nothing already earned is dropped.
 */
export const STORAGE_KEY = 'ozar-time-quest-v1'

export type FindKind = 'clue' | 'lore' | 'object' | 'find1' | 'find2'
export const FIND_KINDS: FindKind[] = ['clue', 'lore', 'object', 'find1', 'find2']
/** Everything a station can yield that the journal counts. */
export const FINDS_PER_STATION = FIND_KINDS.length

export interface Progress {
  done: number
  current: number
  finished: boolean
  found: Record<string, FindKind[]>
  /**
   * Which of a station's own sages the traveller has actually stopped and
   * spoken to, by roster id (v3, 2026-12-11).
   *
   * Added when the owner asked that the people of a century count towards
   * finishing it: a station used to be done the moment its host was answered,
   * however many of its twelve sages had been walked past. Ids and not
   * positions, so a sage who moves in the street keeps his meeting, and a save
   * from before this version simply has none.
   */
  met: Record<string, string[]>
}

/**
 * A station is remembered by its host's roster id, so a new host needs the old
 * one's id here, or everything collected in that station is dropped as unknown.
 * 2026-12-27: Hillel (505) took the Second Temple from Ben Sira (1).
 */
const FORMER_HOSTS: Record<string, string> = { '1': '505' }

const isKind = (value: unknown): value is FindKind => typeof value === 'string' && (FIND_KINDS as string[]).includes(value)

export function readProgress(raw: unknown, ids: string[]): Progress {
  const value = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const len = ids.length
  const allowed = new Set(ids)
  const done = typeof value.done === 'number' && Number.isInteger(value.done) && value.done >= 0 && value.done <= len ? value.done : 0
  const latest = Math.min(done, Math.max(0, len - 1))
  const current = typeof value.current === 'number' && Number.isInteger(value.current) && value.current >= 0 && value.current <= latest ? value.current : latest
  const finished = len > 0 && done === len && value.finished !== false

  const stationOf = (id: string) => allowed.has(id) ? id : FORMER_HOSTS[id] ?? id

  const found: Record<string, FindKind[]> = {}
  const add = (key: string, kind: FindKind) => {
    const id = stationOf(key)
    if (!allowed.has(id)) return
    const list = found[id] ?? (found[id] = [])
    if (!list.includes(kind)) list.push(kind)
  }
  // v2: a list per station.
  if (value.found && typeof value.found === 'object') {
    for (const [id, kinds] of Object.entries(value.found as Record<string, unknown>)) {
      if (!Array.isArray(kinds)) continue
      for (const kind of kinds) if (isKind(kind)) add(id, kind)
    }
  }
  // v1: two flat lists. The published game recorded a lore note as "discoveries"
  // and a period object as "objects"; both become finds of the same station.
  if (Array.isArray(value.discoveries)) for (const id of value.discoveries) if (typeof id === 'string') add(id, 'lore')
  if (Array.isArray(value.objects)) for (const id of value.objects) if (typeof id === 'string') add(id, 'object')

  const met: Record<string, string[]> = {}
  if (value.met && typeof value.met === 'object') {
    for (const [key, sages] of Object.entries(value.met as Record<string, unknown>)) {
      const id = stationOf(key)
      if (!allowed.has(id) || !Array.isArray(sages)) continue
      // The former host now stands in the street, and whoever finished his station has met him.
      const all = id !== key && done > ids.indexOf(id) ? [...sages, key] : sages
      for (const sage of all) {
        if (typeof sage !== 'string') continue
        const list = met[id] ?? (met[id] = [])
        if (!list.includes(sage)) list.push(sage)
      }
    }
  }

  return { done, current, finished, found, met }
}

export const countFinds = (progress: Progress) => Object.values(progress.found).reduce((total, list) => total + list.length, 0)
export const foundAt = (progress: Progress, id: string): FindKind[] => progress.found[id] ?? []
export const hasFind = (progress: Progress, id: string, kind: FindKind) => foundAt(progress, id).includes(kind)

export function withFind(progress: Progress, id: string, kind: FindKind): Progress {
  if (hasFind(progress, id, kind)) return progress
  return { ...progress, found: { ...progress.found, [id]: [...foundAt(progress, id), kind] } }
}

export const metAt = (progress: Progress, id: string): string[] => progress.met[id] ?? []
export const hasMet = (progress: Progress, id: string, sage: string) => metAt(progress, id).includes(sage)
export const countMet = (progress: Progress) =>
  Object.values(progress.met).reduce((total, list) => total + list.length, 0)

export function withMet(progress: Progress, id: string, sage: string): Progress {
  if (hasMet(progress, id, sage)) return progress
  return { ...progress, met: { ...progress.met, [id]: [...metAt(progress, id), sage] } }
}

/**
 * How much of a station has been done, as a fraction of everything in it.
 *
 * Every task counts once and they all count the same: the five things to find,
 * the meeting with the host, and one for each of the century's own sages. So
 * the Patriarchs, whose roster holds seven others, are thirteen tasks, and the
 * Tannaim, where twelve stand, are eighteen.
 *
 * The station still OPENS on the host alone - answering her is what unlocks the
 * next century, exactly as before - and this is what the traveller did beyond
 * that. A player may leave at 15% and come back for the rest.
 */
export function stationShare(
  progress: Progress, id: string, locals: number | string[], solved: boolean,
): { done: number; total: number; percent: number } {
  // The ids of the sages who stand in the station now, when the caller has them
  // (the game does): a meeting with a sage the station no longer holds stays in
  // the saved file but is not counted towards a total that does not contain him.
  const count = Array.isArray(locals) ? locals.length : Math.max(0, locals)
  const total = FINDS_PER_STATION + 1 + count
  // A meeting whose sage is no longer in the station (the roster grew, the
  // twelve picked for it changed) must not push the count past the total.
  const seen = Array.isArray(locals)
    ? metAt(progress, id).filter(sage => locals.includes(sage)).length
    : Math.min(metAt(progress, id).length, count)
  const done = Math.min(total, foundAt(progress, id).length + seen + (solved ? 1 : 0))
  return { done, total, percent: total > 0 ? Math.round((done / total) * 100) : 0 }
}

export function save(progress: Progress) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ v: 3, ...progress }))
  } catch { /* Storage is optional; the game is still playable without it. */ }
}

export function load(ids: string[]): Progress {
  try {
    return readProgress(JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'), ids)
  } catch {
    return { done: 0, current: 0, finished: false, found: {}, met: {} }
  }
}

/** The reduced-motion switch. null means "follow the device's own setting". */
const CALM_KEY = 'ozar-time-quest-calm'
export function loadCalm(): boolean | null {
  try {
    const raw = localStorage.getItem(CALM_KEY)
    return raw === 'on' ? true : raw === 'off' ? false : null
  } catch { return null }
}
export function saveCalm(value: boolean | null) {
  try {
    if (value === null) localStorage.removeItem(CALM_KEY)
    else localStorage.setItem(CALM_KEY, value ? 'on' : 'off')
  } catch { /* Storage is optional. */ }
}

/** Which of the books' two travellers the visitor is playing. */
const HERO_KEY = 'ozar-time-quest-hero'
export function loadHero(): 'saltiel' | 'shira' | null {
  try {
    const raw = localStorage.getItem(HERO_KEY)
    return raw === 'saltiel' || raw === 'shira' ? raw : null
  } catch { return null }
}
export function saveHero(value: 'saltiel' | 'shira') {
  try { localStorage.setItem(HERO_KEY, value) } catch { /* Storage is optional. */ }
}

/** Whether the game reads each card aloud by itself. Off until a parent turns it on. */
const VOICE_KEY = 'ozar-quest-voice'
export function loadVoice(): boolean {
  try { return localStorage.getItem(VOICE_KEY) === 'on' } catch { return false }
}
export function saveVoice(value: boolean) {
  try { localStorage.setItem(VOICE_KEY, value ? 'on' : 'off') } catch { /* Storage is optional. */ }
}
