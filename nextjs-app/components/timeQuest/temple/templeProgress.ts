// The Temple windows' own memory (which windows were opened, which services were
// watched, the best result of each place's questions), in its own small key,
// read and written in try/catch like the rest of the game (../daily.ts). Below
// it, the window's few pure decisions, kept here so they can be tested without a
// browser. Nothing of the journey's saved progress is read or written.

import type { LabelSpot, TempleCard, TempleScene, TempleSceneId, Vec3 } from './types'

export const TEMPLE_KEY = 'ozar-quest-temple'

export const SCENE_IDS: readonly TempleSceneId[] = ['heichal', 'devir', 'altar', 'wood', 'gazit', 'moked', 'nazir', 'oil', 'chashaim', 'golah']
const isScene = (v: unknown): v is TempleSceneId => typeof v === 'string' && (SCENE_IDS as readonly string[]).includes(v)

export interface TempleProgress {
  seen: TempleSceneId[]
  /** `${scene}:${service}` */
  watched: string[]
  /** The most right answers a place's questions ever got. */
  quiz: Partial<Record<TempleSceneId, number>>
}

export const emptyTempleProgress = (): TempleProgress => ({ seen: [], watched: [], quiz: {} })

const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])

/** Read what the browser holds, keeping what can be kept and dropping the rest. */
export function parseTempleProgress(raw: string | null | undefined): TempleProgress {
  let o: Record<string, unknown>
  try { o = JSON.parse(raw ?? '') } catch { return emptyTempleProgress() }
  if (!o || typeof o !== 'object' || o.v !== 1) return emptyTempleProgress()
  const seen = [...new Set(list(o.seen).filter(isScene))]
  const watched = [...new Set(list(o.watched).filter((w): w is string => {
    if (typeof w !== 'string') return false
    const [scene, service, rest] = w.split(':')
    return isScene(scene) && Boolean(service) && rest === undefined
  }))]
  const quiz: TempleProgress['quiz'] = {}
  if (o.quiz && typeof o.quiz === 'object') {
    for (const [scene, n] of Object.entries(o.quiz as Record<string, unknown>)) {
      if (isScene(scene) && typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 100) quiz[scene] = n
    }
  }
  return { seen, watched, quiz }
}

export function loadTempleProgress(): TempleProgress {
  try { return parseTempleProgress(localStorage.getItem(TEMPLE_KEY)) } catch { return emptyTempleProgress() }
}

export function saveTempleProgress(p: TempleProgress) {
  try { localStorage.setItem(TEMPLE_KEY, JSON.stringify({ v: 1, ...p })) } catch { /* Storage is optional. */ }
}

export const withSeen = (p: TempleProgress, id: TempleSceneId): TempleProgress =>
  p.seen.includes(id) ? p : { ...p, seen: [...p.seen, id] }

export const withWatched = (p: TempleProgress, id: TempleSceneId, service: string): TempleProgress => {
  const key = `${id}:${service}`
  return p.watched.includes(key) ? p : { ...p, watched: [...p.watched, key] }
}

export const withQuiz = (p: TempleProgress, id: TempleSceneId, right: number): TempleProgress =>
  (p.quiz[id] ?? -1) >= right ? p : { ...p, quiz: { ...p.quiz, [id]: right } }

/** A star: every question of the place was once answered right. */
export const starred = (p: TempleProgress, id: TempleSceneId, questions: number): boolean =>
  questions > 0 && (p.quiz[id] ?? 0) >= questions

// ---------- the map ----------

export const MAP_GROUPS: { title: string; ids: TempleSceneId[] }[] = [
  { title: 'ההיכל וקודש הקודשים', ids: ['heichal', 'devir'] },
  { title: 'העזרה', ids: ['altar', 'gazit', 'golah', 'moked'] },
  { title: 'לשכות עזרת הנשים', ids: ['wood', 'nazir', 'oil'] },
  { title: 'עוד במקדש', ids: ['chashaim'] },
]

// ---------- the cards ----------

/** The badge names where the card's words come from. */
export function templeBadge(refs: string[]): string {
  if (refs.length && refs.every(r => r.startsWith('משנה'))) return 'מן המשנה'
  if (refs.length && refs.every(r => r.startsWith('תורה'))) return 'מן התורה'
  return 'מן המקורות'
}

/** The card as shown and read: `{guide}` in the lead becomes the hero's companion. */
export const withGuide = (card: TempleCard, companion: string): TempleCard =>
  card.lead ? { ...card, lead: card.lead.replaceAll('{guide}', companion) } : card

// ---------- the labels over the picture ----------

/** How far a name is still shown from a stand on the floor (amot). */
export const LABEL_REACH = 36

/**
 * A thing's name is left out when the eyes cannot see the thing: from a stand on
 * the floor (not a view from above or through an open wall, which has a `lift`)
 * a name farther than LABEL_REACH, or behind a hanging curtain.
 */
export function labelHidden(scene: TempleScene, standId: string, at: Vec3): boolean {
  const stand = scene.stands.find(s => s.id === standId)
  if (!stand || stand.lift) return false
  const [ex, ez] = stand.at
  if (Math.hypot(at[0] - ex, at[2] - ez) > LABEL_REACH) return true
  const cut = new Set(stand.cut ?? [])
  return scene.prims.some(p => {
    if (p.k !== 'drape' || (p.g && (cut.has(p.g) || p.g.endsWith('?')))) return false
    const z = (p.lo[2] + p.hi[2]) / 2
    if (!((ez - z) * (at[2] - z) < 0)) return false
    const x = ex + (at[0] - ex) * ((z - ez) / (at[2] - ez))
    return x > p.lo[0] && x < p.hi[0]
  })
}

export interface LabelArea {
  width: number
  /** The bottom edge of the top bar, and the top edge of whatever stands at the bottom. */
  top: number
  bottom: number
}

/**
 * Where each label stands, or null for one that is hidden. Stands are placed
 * first (they are the way to walk); a label that would lie on another is moved
 * up or down by its own height, and hidden if there is no room (every thing is
 * also in the "what is here" list). Nothing is drawn under either bar.
 */
export function placeLabels(
  spots: LabelSpot[], sizes: (spot: LabelSpot) => { w: number; h: number }, area: LabelArea,
): Map<string, { x: number; y: number } | null> {
  const out = new Map<string, { x: number; y: number } | null>()
  const taken: { x0: number; y0: number; x1: number; y1: number }[] = []
  const order = [...spots].sort((a, b) => Number(a.kind === 'thing') - Number(b.kind === 'thing'))
  for (const spot of order) {
    const key = `${spot.kind}:${spot.id}`
    out.set(key, null)
    if (!spot.visible) continue
    const { w, h } = sizes(spot)
    const x = Math.max(w / 2 + 4, Math.min(area.width - w / 2 - 4, spot.x))
    for (const dy of [0, -(h + 4), h + 4, -2 * (h + 4)]) {
      const y = spot.y + dy
      const box = { x0: x - w / 2, y0: y - h / 2, x1: x + w / 2, y1: y + h / 2 }
      if (box.y0 < area.top || box.y1 > area.bottom) continue
      if (taken.some(t => box.x0 < t.x1 && t.x0 < box.x1 && box.y0 < t.y1 && t.y0 < box.y1)) continue
      taken.push(box)
      out.set(key, { x: Math.round(x), y: Math.round(y) })
      break
    }
  }
  return out
}
