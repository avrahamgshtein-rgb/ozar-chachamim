/**
 * The way back from a sage's page to the children's game. The game leaves a mark for this tab when a link of it
 * leads to a sage's page (or to the list of all of them), and those pages show "back to the game" while the mark
 * is there; opening the game takes it away. sessionStorage only, so nothing of it outlives the tab, and a blocked
 * storage means no button and nothing else.
 */
import type { Locale } from './types'

export const GAME_PATH = '/he/time-quest'
export const FROM_GAME_KEY = 'ozar-from-quest'

export const BACK_TO_GAME: Record<Locale, string> = {
  he: 'חזרה למשחק', en: 'Back to the game', ru: 'Вернуться к игре',
}

/** Is this the address of a sage's page, or of the list of the sages? */
export function isSagePath(pathname: string): boolean {
  return /^\/(he|en|ru)\/(sage\/[^/]+|sages)\/?$/.test(pathname)
}

export function markFromGame(): void {
  try { sessionStorage.setItem(FROM_GAME_KEY, '1') } catch { /* no storage: no button */ }
}
export function clearFromGame(): void {
  try { sessionStorage.removeItem(FROM_GAME_KEY) } catch { /* nothing was kept */ }
}
export function cameFromGame(): boolean {
  try { return sessionStorage.getItem(FROM_GAME_KEY) === '1' } catch { return false }
}
