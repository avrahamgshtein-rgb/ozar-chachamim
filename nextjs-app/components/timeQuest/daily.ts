// The guest of the day (round 29): one character a day, the same for every
// visit of that day and that reach, a reason to come back tomorrow. Pure; the
// storage is its own small key, read and written in try/catch like the rest of
// the game, and the journey's reset does not touch it.
//
// The guest is one of the people the game already shows (a station's host or a
// sage in its street); nothing is said about him that his card does not say.

import type { TimeStop } from '@/lib/timeQuest'
import { CHEVRON_PLATE, chevronRects, type ChevronDir, type ChevronPlace } from './format'

export interface Guest {
  station: number
  kind: 'host' | 'local'
  /** Roster id of the person. */
  id: string
  /** The street sage's place in his station's list (what dresses him). */
  local?: number
}

/** Everyone the guest may be: the hosts and street sages of the stations reached (index <= done). */
export function guestPool(stops: TimeStop[], done: number): Guest[] {
  const out: Guest[] = []
  const last = Math.min(done, stops.length - 1)
  for (let station = 0; station <= last; station++) {
    const stop = stops[station]
    out.push({ station, kind: 'host', id: stop.id })
    stop.locals.forEach((local, i) => out.push({ station, kind: 'local', id: local.id, local: i }))
  }
  return out
}

/** The step of the daily walk: near n times the golden ratio's conjugate, and coprime to n. */
export function guestStep(n: number): number {
  if (n <= 1) return 0
  const gcd = (a: number, b: number): number => b ? gcd(b, a % b) : a
  let k = Math.max(1, Math.round(n * .618))
  while (gcd(k, n) !== 1) k++
  return k % n
}

/**
 * The day's guest: a walk through the pool by a step coprime to its size, so
 * that two days running are never the same person (with two or more), and
 * every person comes once a cycle. Same day and same reach, same guest.
 */
export function dailyGuest(day: number, pool: Guest[]): Guest | null {
  const n = pool.length
  if (!n) return null
  const at = ((day * guestStep(n)) % n + n) % n
  return pool[at]
}

export const guestKey = (g: Guest): string => `${g.station}:${g.kind}:${g.id}`

// ---------- storage ----------

export const DAILY_KEY = 'ozar-quest-daily'
/** The days kept: the last 60 earned. */
export const DAILY_KEEP = 60

export interface DailyState {
  /** Days the guest was met, ascending, at most the last 60. */
  days: number[]
  /** The last day earned, or 0 for none. */
  last: number
  /** The run of days in a row up to `last`. */
  streak: number
  best: number
}

export const emptyDaily = (): DailyState => ({ days: [], last: 0, streak: 0, best: 0 })

const whole = (v: unknown): number => (typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : 0)

/**
 * Read what the browser holds, repairing what can be repaired and dropping what
 * cannot (as lib/riddle.ts::parseState): days from a later day than today (a
 * clock turned back, a copied save) are dropped, the streak is recomputed from
 * the days themselves when it does not fit them.
 */
export function parseDaily(raw: string | null | undefined, today: number): DailyState {
  let o: Record<string, unknown>
  try { o = JSON.parse(raw ?? '') } catch { return emptyDaily() }
  if (!o || typeof o !== 'object') return emptyDaily()
  const days = [...new Set((Array.isArray(o.days) ? o.days : []).map(whole).filter(d => d > 0 && d <= today))]
    .sort((a, b) => a - b).slice(-DAILY_KEEP)
  if (!days.length) return emptyDaily()
  const last = days[days.length - 1]
  // The run that ends at `last`, counted from the days: the stored streak may
  // be longer only where the 60-day window cut its start off.
  let run = 1
  for (let i = days.length - 1; i > 0 && days[i] - days[i - 1] === 1; i--) run++
  const stored = whole(o.streak)
  const streak = run === days.length && days.length === DAILY_KEEP ? Math.max(run, stored) : run
  return { days, last, streak, best: Math.max(whole(o.best), streak) }
}

/** The streak as it stands today: it lives only if the last earned day is today or yesterday. */
export const currentDailyStreak = (s: DailyState, today: number): number =>
  s.last > 0 && s.last >= today - 1 ? s.streak : 0

export const earnedToday = (s: DailyState, today: number): boolean => s.last === today

/** The guest met today. Earning twice on one day changes nothing (returns the same object). */
export function earnDay(s: DailyState, today: number): DailyState {
  if (s.last === today) return s
  const streak = s.last === today - 1 ? s.streak + 1 : 1
  const days = [...s.days.filter(d => d < today), today].slice(-DAILY_KEEP)
  return { days, last: today, streak, best: Math.max(s.best, streak) }
}

/** The streak as the event carries it: a band, never a number that could single anyone out. */
export function streakBucket(streak: number): '1' | '2-3' | '4-7' | '8+' {
  return streak <= 1 ? '1' : streak <= 3 ? '2-3' : streak <= 7 ? '4-7' : '8+'
}

export function loadDaily(today: number): DailyState {
  try { return parseDaily(localStorage.getItem(DAILY_KEY), today) } catch { return emptyDaily() }
}

export function saveDaily(s: DailyState) {
  try { localStorage.setItem(DAILY_KEY, JSON.stringify(s)) } catch { /* optional, as the rest of the game's storage */ }
}

// ---------- the star over the guest's head ----------

export const STAR_GOLD = '#ffd36b'
export const STAR_LIGHT = '#fff3c4'
export const STAR_INK = '#241a07'

/**
 * The smallest the star over the guest's head may be on screen: its gold, edge
 * to edge, in CSS px (review of round 29: at five pixels an arm it was about
 * 21 px on a 390 px phone and under 20 on a narrower one, too small to find).
 */
export const STAR_MIN_CSS = 24
/** The arm, in world px, the star needs on a canvas drawn at `cssPerWorld` CSS px a world pixel (5 to 8). */
export function starArm(cssPerWorld: number): number {
  if (!(cssPerWorld > 0)) return 6
  for (let arm = 5; arm < 8; arm++) if ((2 * arm + 1) * cssPerWorld >= STAR_MIN_CSS) return arm
  return 8
}

/**
 * An eight-point diamond burst, its middle at (x, y), its arm `arm` pixels
 * (five, as it was drawn first, unless the screen needs it larger): a filled
 * diamond of radius arm - 2, four rays on the axes out to the arm and points on
 * the diagonals, the lot ringed in ink. A filled middle and diagonal points
 * never leave the four empty corners a plus needs (the detector checks it). Two
 * frames of twinkle (the light pixels move), none in calm mode.
 */
export function starRects(x: number, y: number, t: number, calm: boolean, arm = 5): { x: number; y: number; w: number; h: number; color: string }[] {
  const body = new Map<string, string>()
  const put = (dx: number, dy: number, c: string) => body.set(`${dx},${dy}`, c)
  const core = arm - 2
  for (let dy = -core; dy <= core; dy++) for (let dx = -core; dx <= core; dx++) if (Math.abs(dx) + Math.abs(dy) <= core) put(dx, dy, STAR_GOLD)
  for (let k = core + 1; k <= arm; k++) for (const [dx, dy] of [[0, -k], [0, k], [-k, 0], [k, 0]]) put(dx, dy, STAR_GOLD)
  for (let k = Math.ceil(core / 2) + 1; k <= core; k++) for (const [dx, dy] of [[-k, -k], [k, -k], [-k, k], [k, k]]) put(dx, dy, STAR_GOLD)
  const twinkle = calm ? 0 : Math.floor(t * 3) % 2
  for (const [dx, dy] of twinkle ? [[-1, -1], [0, -2]] : [[0, -1], [-1, 0]]) put(dx, dy, STAR_LIGHT)
  const out: { x: number; y: number; w: number; h: number; color: string }[] = []
  const ring = new Set<string>()
  for (const k of body.keys()) {
    const [bx, by] = k.split(',').map(Number)
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const n = `${bx + ox},${by + oy}`
      if (!body.has(n)) ring.add(n)
    }
  }
  for (const k of ring) { const [bx, by] = k.split(',').map(Number); out.push({ x: x + bx, y: y + by, w: 1, h: 1, color: STAR_INK }) }
  for (const [k, c] of body) { const [bx, by] = k.split(',').map(Number); out.push({ x: x + bx, y: y + by, w: 1, h: 1, color: c }) }
  return out
}

// ---------- finding the guest (review of round 29) ----------

/**
 * What the "אורח היום" chip does, or null when it is not shown. It is shown
 * while today's guest is not yet met, outside sheets, the opening and the
 * passage, whichever station he stands in: in another station it offers the
 * trip there; in this one it lights the way to him.
 */
export function guestChipAction(s: { ready: boolean; guestStation: number | null; earned: boolean; index: number; sheetOpen: boolean; passage: boolean; opening: boolean }): 'travel' | 'guide' | null {
  if (!s.ready || s.guestStation === null || s.earned || s.sheetOpen || s.passage || s.opening) return null
  return s.guestStation === s.index ? 'guide' : 'travel'
}

/** How long the guide to the guest stays on: after the chip is pressed, and on arriving at his station. */
export const GUEST_GUIDE_MS = 8000

/** The direction words the game's own d-pad already says (WorldCanvas). */
export const DIR_WORD: Record<ChevronDir, string> = { left: 'שמאלה', right: 'ימינה', up: 'למעלה', down: 'למטה' }

export interface Box { x0: number; y0: number; x1: number; y1: number }
const overlaps = (a: Box, b: Box, gap = 0) => a.x0 - gap <= b.x1 && b.x0 - gap <= a.x1 && a.y0 - gap <= b.y1 && b.y0 - gap <= a.y1
/** The box a list of pixel rects covers. */
export function boxOf(rects: { x: number; y: number; w: number; h: number }[]): Box {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const r of rects) { x0 = Math.min(x0, r.x); y0 = Math.min(y0, r.y); x1 = Math.max(x1, r.x + r.w - 1); y1 = Math.max(y1, r.y + r.h - 1) }
  return { x0, y0, x1, y1 }
}

/** Half the side of the edge marker's plate, for a star of arm `arm`: the arm, its ink and two px of plate. */
export const guestPlateHalf = (arm: number) => arm + 3

/**
 * Where the guest's edge marker stands: at the window's edge in his direction
 * (the edge the chevron logic picks for him), its plate wholly inside the
 * window, and moved along that edge when the goal chevron's plate or one of the
 * window's top chips (`hud`, world px) is there, so it is never hidden or
 * touching. null when he is on screen.
 */
export function guestEdgeSpot(place: ChevronPlace, chevron: ChevronPlace | null, view: { w: number; h: number }, arm: number, hud: Box[] = []): { x: number; y: number; dir: ChevronDir } | null {
  if (place.kind !== 'edge') return null
  const half = guestPlateHalf(arm)
  const clampX = (v: number) => Math.max(half, Math.min(view.w - 1 - half, Math.round(v)))
  const clampY = (v: number) => Math.max(half, Math.min(view.h - 1 - half, Math.round(v)))
  const along = place.dir === 'left' || place.dir === 'right' ? 'y' : 'x'
  let x = place.dir === 'left' ? half + 1 : place.dir === 'right' ? view.w - 2 - half : clampX(place.x)
  let y = place.dir === 'up' ? half + 1 : place.dir === 'down' ? view.h - 2 - half : clampY(place.y)
  // Not under the window's top chips, where it could not be seen.
  const me = (): Box => ({ x0: x - half, y0: y - half, x1: x + half, y1: y + half })
  const offHud = () => {
    for (let round = 0; round <= hud.length; round++) {
      const hit = hud.find(b => overlaps(me(), b, 1))
      if (!hit) return
      if (along === 'y') y = hit.y1 + 2 + half
      else x = hit.x0 - 2 - half >= half ? hit.x0 - 2 - half : hit.x1 + 2 + half
    }
  }
  offHud()
  if (chevron && chevron.kind === 'edge') {
    // The chevron's plate, and the two px it bobs towards the edge.
    const c = boxOf(chevronRects(chevron, 0))
    const cb: Box = { x0: c.x0 - 2, y0: c.y0 - 2, x1: c.x1 + 2, y1: c.y1 + 2 }
    const GAP = 3
    if (overlaps(me(), cb, GAP)) {
      if (along === 'y') {
        const below = cb.y1 + GAP + 1 + half, above = cb.y0 - GAP - 1 - half
        y = below <= view.h - 1 - half && (y >= (cb.y0 + cb.y1) / 2 || above < half) ? below : above
      } else {
        const after = cb.x1 + GAP + 1 + half, before = cb.x0 - GAP - 1 - half
        x = after <= view.w - 1 - half && (x >= (cb.x0 + cb.x1) / 2 || before < half) ? after : before
      }
      offHud()
    }
  }
  return { x, y, dir: place.dir }
}

/**
 * The edge marker: the guest's star on a dark plate with its corners cut (a
 * filled block holds no plus), so it reads on sand, grass or water alike, and is
 * plainly a star and not the chevron. It does not move: the same in calm mode.
 */
export function guestEdgeRects(x: number, y: number, arm: number, t: number, calm: boolean) {
  const half = guestPlateHalf(arm)
  const out: { x: number; y: number; w: number; h: number; color: string }[] = []
  for (let dy = -half; dy <= half; dy++) {
    const cut = dy === -half || dy === half ? 1 : 0
    out.push({ x: x - half + cut, y: y + dy, w: 2 * half + 1 - 2 * cut, h: 1, color: CHEVRON_PLATE })
  }
  return out.concat(starRects(x, y, t, calm, arm))
}

/**
 * The star over a head, kept clear of the window's top chips: a star whose box
 * would fall under one of them is drawn just below it instead (boxes in world px).
 */
export function clearOfHud(x: number, y: number, half: number, hud: Box[]): number {
  let cy = y
  for (let round = 0; round < hud.length + 1; round++) {
    const hit = hud.find(b => overlaps({ x0: x - half, y0: cy - half, x1: x + half, y1: cy + half }, b))
    if (!hit) break
    cy = hit.y1 + 1 + half
  }
  return cy
}
