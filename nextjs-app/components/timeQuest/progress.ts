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
}

const isKind = (value: unknown): value is FindKind => typeof value === 'string' && (FIND_KINDS as string[]).includes(value)

export function readProgress(raw: unknown, ids: string[]): Progress {
  const value = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const len = ids.length
  const allowed = new Set(ids)
  const done = typeof value.done === 'number' && Number.isInteger(value.done) && value.done >= 0 && value.done <= len ? value.done : 0
  const latest = Math.min(done, Math.max(0, len - 1))
  const current = typeof value.current === 'number' && Number.isInteger(value.current) && value.current >= 0 && value.current <= latest ? value.current : latest
  const finished = len > 0 && done === len && value.finished !== false

  const found: Record<string, FindKind[]> = {}
  const add = (id: string, kind: FindKind) => {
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

  return { done, current, finished, found }
}

export const countFinds = (progress: Progress) => Object.values(progress.found).reduce((total, list) => total + list.length, 0)
export const foundAt = (progress: Progress, id: string): FindKind[] => progress.found[id] ?? []
export const hasFind = (progress: Progress, id: string, kind: FindKind) => foundAt(progress, id).includes(kind)

export function withFind(progress: Progress, id: string, kind: FindKind): Progress {
  if (hasFind(progress, id, kind)) return progress
  return { ...progress, found: { ...progress.found, [id]: [...foundAt(progress, id), kind] } }
}

export function save(progress: Progress) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ v: 2, ...progress }))
  } catch { /* Storage is optional; the game is still playable without it. */ }
}

export function load(ids: string[]): Progress {
  try {
    return readProgress(JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'), ids)
  } catch {
    return { done: 0, current: 0, finished: false, found: {} }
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
