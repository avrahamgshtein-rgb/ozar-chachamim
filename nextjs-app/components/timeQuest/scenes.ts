import type { Period } from '@/lib/types'
import type { FigureStyle } from './figures'

/**
 * What makes one century look unlike another on screen.
 *
 * The illustration already differs per station; this adds the parts a picture
 * cannot carry on its own — the colour of the light, what drifts through the
 * air, and the costume and prop of the person waiting there. All of it is
 * illustrative. Nothing here is offered as a reconstruction of a real place,
 * and no claim about a sage is made by a robe.
 */
export type Air = 'dust' | 'spark' | 'leaf' | 'spray' | 'ember' | 'rain'
export type SceneStyle = {
  /** A wash laid over the picture, so noon in the Galilee is not dusk in Safed. */
  tint: string
  tintAlpha: number
  /** How dark the corners go. */
  vignette: number
  /** A warm pool of light around the person you came to meet. */
  glow: string
  air: Air
  airColour: string
  airCount: number
  guide: FigureStyle
}

const style = (
  robe: string, shade: string, light: string, sash: string, head: string, headTrim: string,
  prop: FigureStyle['prop'], beard = '#4c3a31',
): FigureStyle => ({ robe, shade, light, sash, head, headTrim, skin: '#e6a97a', beard, prop })

export const SCENES: Record<Period, SceneStyle> = {
  patriarchs: {
    tint: '#ffbf63', tintAlpha: .18, vignette: .34, glow: '#ffd98a', air: 'dust', airColour: '#ffeec0', airCount: 26,
    guide: style('#c6763f', '#8e4f2a', '#f0a96a', '#efe0bd', '#e9d6ad', '#b98a52', 'basket'),
  },
  exodus: {
    tint: '#6ad9d2', tintAlpha: .15, vignette: .3, glow: '#bdf6ea', air: 'spray', airColour: '#e8ffff', airCount: 30,
    guide: style('#2f7f92', '#1d5567', '#79cadd', '#f3dd9a', '#dceee6', '#8bb6ad', 'none'),
  },
  judges: {
    tint: '#d9e063', tintAlpha: .14, vignette: .3, glow: '#f4f0a4', air: 'leaf', airColour: '#cfe08a', airCount: 18,
    guide: style('#6f7f3c', '#4a5726', '#a9b96a', '#d8b071', '#e7d7a8', '#9c7a46', 'staff'),
  },
  kings: {
    tint: '#ffa36b', tintAlpha: .2, vignette: .36, glow: '#ffc78e', air: 'dust', airColour: '#ffdcb0', airCount: 22,
    guide: style('#95546b', '#6a3449', '#c98aa0', '#e9c87f', '#e7cfbb', '#a98470', 'scroll'),
  },
  'second-temple': {
    tint: '#ffd27a', tintAlpha: .16, vignette: .32, glow: '#ffe6a8', air: 'dust', airColour: '#f6e7bf', airCount: 22,
    guide: style('#55797f', '#355a60', '#8fb9bd', '#e4c08c', '#eadcc0', '#a8906a', 'quill'),
  },
  tannaim: {
    tint: '#ffcfe9', tintAlpha: .13, vignette: .3, glow: '#ffd9f0', air: 'spark', airColour: '#ffe8f6', airCount: 20,
    guide: style('#8f4f88', '#612f5c', '#c086b8', '#efd49c', '#e8d5bb', '#ad8a68', 'scroll'),
  },
  amoraim: {
    tint: '#ffb968', tintAlpha: .22, vignette: .4, glow: '#ffd08a', air: 'ember', airColour: '#ffc27a', airCount: 24,
    guide: style('#8a5f42', '#5d3c28', '#c08c63', '#e2c48d', '#dccba0', '#9e8356', 'lamp'),
  },
  geonim: {
    tint: '#b79bff', tintAlpha: .16, vignette: .38, glow: '#e4d2ff', air: 'spark', airColour: '#efe2ff', airCount: 22,
    guide: style('#5f5287', '#3e355d', '#8f82bb', '#e8c791', '#dfd3bb', '#9c8a66', 'lamp'),
  },
  rishonim: {
    tint: '#ffc07a', tintAlpha: .17, vignette: .32, glow: '#ffdca2', air: 'dust', airColour: '#ffe1b4', airCount: 24,
    guide: style('#3f6b6d', '#27494b', '#79a6a6', '#dfb98a', '#e7d9c0', '#a28a68', 'quill'),
  },
  acharonim: {
    tint: '#9aa8ff', tintAlpha: .2, vignette: .4, glow: '#cdd6ff', air: 'spark', airColour: '#e6ecff', airCount: 24,
    guide: style('#51639a', '#32406c', '#8697cb', '#e3c187', '#dcd7cf', '#9d9488', 'scroll'),
  },
  modern: {
    tint: '#9fd7ff', tintAlpha: .14, vignette: .34, glow: '#dcefff', air: 'rain', airColour: '#dcefff', airCount: 16,
    guide: style('#4a5262', '#2d333f', '#7d8698', '#d9c08a', '#2f3440', '#5a6070', 'none', '#5c5147'),
  },
}

/** The marker icons, painted as pixels so they sit in the world and not on a label. */
/** 'door' and 'place' are the Women's Court's (round 30): the way in from the street, and a place inside it. */
export type MarkerKind = 'clue' | 'lore' | 'object' | 'find' | 'door' | 'place'
export const MARKER_COLOUR: Record<MarkerKind, [string, string, string]> = {
  clue: ['#ffe27a', '#c9992f', '#fff6cf'],
  lore: ['#7ee0ff', '#2a7fa8', '#d9f6ff'],
  object: ['#ffb37a', '#b4652c', '#ffe0c2'],
  find: ['#c8ff9d', '#4f9a3a', '#eaffdc'],
  door: ['#fff0b8', '#c89a3c', '#ffffff'],
  place: ['#e6d3a8', '#8a7656', '#fbf2dc'],
}
