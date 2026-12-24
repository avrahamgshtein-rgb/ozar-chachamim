// The memory game (round 31): classic pairs, made of the album's own stickers.
// Pure. Nothing is stored and nothing new is said about anyone: a card shows
// the figure the street draws and, once its pair is found, the name the album
// already shows for it.
//
// Only an earned person sticker can be dealt. The deck is built from the
// album's `deriveAlbum` output, and filters again here, so a sticker that is
// not earned (whose name the album keeps out of the page) can never reach a
// card, whatever the caller passes.

import type { FigureStyle } from './figures'
import { hostStyle, localStyle } from './locals'
import { stickerView, type Album, type Sticker } from './album'

/** One card on the board. Two cards of a pair share the sticker. */
export type MemoryCard = { key: string; sticker: Sticker }

/** The board sizes, in pairs, and what the child is offered for each. */
export const MEMORY_SIZES = [
  { pairs: 4, label: 'קל' },
  { pairs: 6, label: 'בינוני' },
  { pairs: 8, label: 'קשה' },
] as const
export type MemoryPairs = typeof MEMORY_SIZES[number]['pairs']

/** The figure a person sticker is drawn with: the album's own call, the street's own look. */
export function stickerStyle(s: Sticker): FigureStyle | null {
  if (s.kind === 'host') return hostStyle(s.period, s.feminine)
  if (s.kind === 'local') return localStyle(s.period, s.local ?? 0, s.feminine)
  return null
}

const dealable = (s: Sticker): boolean => s.earned && s.name !== null && s.kind !== 'find' && stickerStyle(s) !== null

/** Every earned person sticker of the album (hosts and street sages), in album order. */
export function memoryPeople(album: Album): Sticker[] {
  const out: Sticker[] = []
  for (const page of album.pages) for (const s of [page.host, ...page.locals]) if (dealable(s)) out.push(s)
  return out
}

/**
 * The stickers that can be dealt, one for each different figure. A street has
 * four costumes, so its first and fifth sage wear the same robe: two such
 * cards would look like a pair and not be one. The first in album order keeps
 * the look.
 */
export function dealableStickers(earned: Sticker[]): Sticker[] {
  const seen = new Set<string>()
  const out: Sticker[] = []
  const keys = new Set<string>()
  for (const s of earned) {
    if (!dealable(s) || keys.has(s.key)) continue
    const look = JSON.stringify(stickerStyle(s))
    if (seen.has(look)) continue
    seen.add(look)
    keys.add(s.key)
    out.push(s)
  }
  return out
}

/** The sizes the child has earned: a board of n pairs needs n different figures. */
export function memorySizes(earned: Sticker[]): MemoryPairs[] {
  const n = dealableStickers(earned).length
  return MEMORY_SIZES.filter(s => s.pairs <= n).map(s => s.pairs)
}

/** A small seeded generator (mulberry32): the same seed deals the same deck. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function shuffle<T>(list: T[], rand: () => number): T[] {
  const out = list.slice()
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/**
 * A shuffled deck of `pairs` pairs: which stickers is the seed's pick among the
 * dealable ones, each exactly twice. Fewer dealable stickers than pairs: an
 * empty deck (the game offers only the sizes `memorySizes` returns).
 */
export function buildDeck(earned: Sticker[], pairs: number, seed: number): MemoryCard[] {
  const pool = dealableStickers(earned)
  if (pairs < 1 || pool.length < pairs) return []
  const rand = seeded(seed)
  const chosen = shuffle(pool, rand).slice(0, pairs)
  const cards = chosen.flatMap(s => [{ key: `${s.key}#a`, sticker: s }, { key: `${s.key}#b`, sticker: s }])
  return shuffle(cards, rand)
}

export interface MemoryState {
  cards: MemoryCard[]
  /** Cards turned up and not yet matched: at most two. */
  up: number[]
  /** Matched cards, by index. */
  matched: boolean[]
  /** Pairs tried: one for every second card turned. */
  moves: number
  done: boolean
}

export type MemoryAction = { type: 'flip'; index: number } | { type: 'settle' } | { type: 'deal'; cards: MemoryCard[] }

export function memoryStart(cards: MemoryCard[]): MemoryState {
  return { cards, up: [], matched: cards.map(() => false), moves: 0, done: false }
}

/** Two cards are up and are not a pair: they wait for `settle` to turn back. */
export const waiting = (s: MemoryState): boolean => s.up.length === 2

export function memoryStep(state: MemoryState, action: MemoryAction): MemoryState {
  if (action.type === 'deal') return memoryStart(action.cards)
  if (action.type === 'settle') return state.up.length === 2 ? { ...state, up: [] } : state
  const i = action.index
  if (state.done || i < 0 || i >= state.cards.length || !Number.isInteger(i)) return state
  if (state.matched[i] || state.up.includes(i) || state.up.length >= 2) return state
  if (state.up.length === 0) return { ...state, up: [i] }
  const first = state.up[0]
  const moves = state.moves + 1
  if (state.cards[first].sticker.key === state.cards[i].sticker.key) {
    const matched = state.matched.slice()
    matched[first] = true
    matched[i] = true
    return { ...state, up: [], matched, moves, done: matched.every(Boolean) }
  }
  return { ...state, up: [first, i], moves }
}

/** How the moves went, for the game's one event (no name, no id). */
export function movesBucket(moves: number, pairs: number): 'best' | 'good' | 'more' {
  if (moves <= Math.ceil(pairs * 1.5)) return 'best'
  if (moves <= pairs * 2.5) return 'good'
  return 'more'
}

export type CardFace = 'down' | 'up' | 'matched'

export interface CardView {
  face: CardFace
  /** The accessible name: a face-down card is only its number. */
  label: string
  /** The figure to draw; null while the card is face down. */
  sticker: Sticker | null
  /** The name shown under the figure; only once the pair is found. */
  name: string | null
}

/**
 * What a card shows and says, the one place it is decided (the component draws
 * this and nothing else). A face-down card carries its number and nothing of
 * its sticker: not the name, not the key, not the figure.
 */
export function cardView(state: MemoryState, index: number): CardView {
  const n = index + 1
  const card = state.cards[index]
  const face: CardFace = state.matched[index] ? 'matched' : state.up.includes(index) ? 'up' : 'down'
  if (!card || face === 'down' || !card.sticker.name) return { face: 'down', label: `קלף ${n}`, sticker: null, name: null }
  const full = card.sticker.name
  const shown = stickerView(card.sticker, n).text
  return face === 'matched'
    ? { face, label: `קלף ${n}: ${full}, זוג`, sticker: card.sticker, name: shown }
    : { face, label: `קלף ${n}: ${full}`, sticker: card.sticker, name: null }
}

/** The line the status region says after a pair is tried: names only. */
export function pairLine(state: MemoryState, last: number | null): string {
  if (state.done) return `כל הזוגות נמצאו! ${state.moves} ניסיונות.`
  if (last === null) return ''
  if (state.matched[last]) return `זוג! ${state.cards[last].sticker.name}`
  if (state.up.length === 2) return 'לא זוג. הקלפים יתהפכו בחזרה.'
  return ''
}
