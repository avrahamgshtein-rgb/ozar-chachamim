import type { QuestFace } from '@/lib/timeQuest'
import { SHEET_H, SHEET_W, type FigureStyle } from './figures'

/**
 * The picture in a character's dialogue window, decided without a DOM.
 *
 * Seventy-seven of the 114 characters have a podcast portrait (the 384 px file,
 * with its episode credit). The other thirty-seven are shown as the pixel figure
 * that stands in the street, so a child sees the person they just walked up to:
 * that figure is not a portrait, carries no credit and is decorative.
 */
export type Picture =
  | { kind: 'portrait'; src: string; alt: string; credit: string; href: string; photo: boolean }
  | { kind: 'figure'; style: FigureStyle }

export function pictureFor(face: QuestFace | null, style: FigureStyle): Picture {
  return face
    ? { kind: 'portrait', src: face.large, alt: face.alt, credit: face.credit, href: face.href, photo: face.kind === 'photo' }
    : { kind: 'figure', style }
}

/**
 * The window of the figure's sprite that is drawn, in sprite pixels: head and
 * shoulders, the way a portrait is cropped. Square, so the figure's frame and a
 * portrait's frame are the same box.
 */
export const FIGURE_CROP = { size: 24, x: -1, y: 0 } as const

/** A figure is never drawn smaller than this many screen pixels to a sprite pixel. */
export const MIN_FIGURE_SCALE = 6

/** The whole-number scale that fills `box` px without overflowing it (never under the minimum). */
export function figureScale(box: number): number {
  return Math.max(MIN_FIGURE_SCALE, Math.floor(box / FIGURE_CROP.size))
}

/** The picture's side in CSS px: large where the screen has the room, smaller on a phone. */
export const PICTURE_PX = { large: 288, medium: 192, narrow: 144 } as const
/**
 * Which size the screen has room for. The card never grows past 82% of the stage,
 * and with the player's choices at the foot a picture taller than the room left
 * would push the speech out of the window.
 */
export const LARGE_QUERY = '(min-width: 700px) and (min-height: 700px)'
export const MEDIUM_QUERY = '(min-width: 700px) and (min-height: 560px)'

export const FIGURE_SPRITE = { w: SHEET_W, h: SHEET_H }
