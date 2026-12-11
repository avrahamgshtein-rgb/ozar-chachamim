// The two travellers of the owner's children's books walk the Gates of Time, each
// beside the guide who walks with them in his book: שאלתי with המגיד, שירה with
// המספרת. The colours below are read off the books' own pictures - the illustrated
// meeting of book one, and the drawn series "קולה של החכמה" for the second pair -
// so that a child who knows the books recognises who he is playing.
import type { FigureStyle } from './figures'

export type HeroKey = 'saltiel' | 'shira'

export type Hero = {
  key: HeroKey
  /** The traveller, and the guide who never leaves his side. */
  name: string
  companion: string
  /** How the books introduce the pair, in one line. */
  blurb: string
  /** The route of the children's journey this pair belongs to. */
  route: 'saltiel' | 'shira'
  book: string
  figure: FigureStyle
  mate: FigureStyle
}

/** שאלתי: a schoolboy - light blue shirt, blue trousers, red satchel, purple kippah. */
const SALTIEL: FigureStyle = {
  robe: '#4aa6dd', shade: '#2d7cab', light: '#a8dcf4', sash: '#24316d',
  head: '#3a2a22', headTrim: '#2a1d17', skin: '#eeb98f', beard: '#eeb98f',
  hair: '#3a2a22', cap: '#7d4cc2', capTrim: '#5b3496',
  pack: '#b5343a', packStrap: '#872328', legs: '#2b3e8f',
  collar: '#f2f6fb', smooth: true, prop: 'none',
}

/** המגיד: the purple hood with its gold edge, the red cap, the round spectacles. */
const MAGGID: FigureStyle = {
  robe: '#5c5664', shade: '#3e3946', light: '#857f90', sash: '#2e2a37',
  head: '#b5343a', headTrim: '#8c2328', skin: '#e3ab80', beard: '#ddd6cc',
  cap: '#b5343a', capTrim: '#8c2328', hood: '#7d4cc2', hoodTrim: '#d8a63c',
  glasses: '#241f2e', legs: '#464150', longBeard: true, beardShade: '#aba396', prop: 'staff',
}

/** שירה: the red curls and the deep red dress with its white collar. */
const SHIRA: FigureStyle = {
  robe: '#9e2b35', shade: '#6d1b23', light: '#c8525c', sash: '#7a1f27',
  head: '#c05a26', headTrim: '#96421a', skin: '#f2c096', beard: '#f2c096',
  hair: '#c9612a', legs: '#d9b08c',
  pack: '#5e3a86', packStrap: '#422660',
  collar: '#f7f3ea', smooth: true, longHair: true, prop: 'none',
}

/** המספרת: the teal head covering and the teal cloak with its gold embroidery. */
const NARRATOR: FigureStyle = {
  robe: '#2f7f82', shade: '#1d5c60', light: '#5bb0b2', sash: '#d8a63c',
  head: '#2f7f82', headTrim: '#d8a63c', skin: '#e8b48c', beard: '#e8b48c',
  hood: '#2f7f82', hoodTrim: '#d8a63c',
  legs: '#3d3a36', collar: '#f0e6d2', robeTrim: '#d8a63c', smooth: true, prop: 'scroll',
}

export const HEROES: Record<HeroKey, Hero> = {
  saltiel: {
    key: 'saltiel', name: 'שאלתי', companion: 'המגיד', route: 'saltiel',
    book: 'היכן החכמה מתגוררת: מסע בעקבות החכמים',
    blurb: 'הנער ששואל, והמגיד בגלימה הסגולה שפותח לו את השערים.',
    figure: SALTIEL, mate: MAGGID,
  },
  shira: {
    key: 'shira', name: 'שירה', companion: 'המספרת', route: 'shira',
    book: 'קולה של החכמה: שמונה תחנות בשער החכמות',
    blurb: 'בת דודתו של שאלתי, והמספרת שמוליכה אותה בשער החכמות.',
    figure: SHIRA, mate: NARRATOR,
  },
}

export const HERO_KEYS: HeroKey[] = ['saltiel', 'shira']
export const isHeroKey = (v: unknown): v is HeroKey => v === 'saltiel' || v === 'shira'
