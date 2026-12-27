/**
 * לשכת חשאים (משנה, שקלים ה, ו), with the chamber of vessels of the same mishnah.
 *
 * Source: the two chambers, who gives and who is supplied, and the treasurers'
 * thirty days are the Mishnah's own words (in the cards). Illustration, all of
 * it: the Mishnah gives no place in the Temple and no measurement, so the room
 * (12 by 10 amot, 8 high), the partition between the two parts, the door, the
 * chest, the table, the vessels, the lamps, the bundle and the two figures are
 * ours. The Mishnah names two chambers; drawing them as two halves of one room
 * is ours too.
 */
import type { Flame, Prim, Quote, TempleScene, Vec3 } from '../types'

const REF = 'משנה, מסכת שקלים ה, ו'
const q = (text: string): Quote => ({ text, ref: REF, src: 'Mishnah Shekalim 5:6' })

/** A plain stone room, x -6..6, z -5..5, 8 high, with the doorway in the east wall (+z). The small chambers share it. */
export function smallRoom(): Prim[] {
  return [
    { k: 'box', lo: [-6, -0.4, -5], hi: [6, 0, 7], m: 'pave' },
    { k: 'box', lo: [-6.5, 0, -5.5], hi: [6.5, 8, -5], m: 'stone' },
    { k: 'box', lo: [-6.5, 0, -5], hi: [-6, 8, 5], m: 'stone' },
    { k: 'box', lo: [6, 0, -5], hi: [6.5, 8, 5], m: 'stone' },
    { k: 'box', lo: [-6.5, 0, 5], hi: [-1.5, 8, 5.5], m: 'stone' },
    { k: 'box', lo: [1.5, 0, 5], hi: [6.5, 8, 5.5], m: 'stone' },
    { k: 'box', lo: [-1.5, 5.5, 5], hi: [1.5, 8, 5.5], m: 'stone' },
    { k: 'box', lo: [-6.5, 8, -5.5], hi: [6.5, 8.4, 5.5], m: 'stone' },
    // Ceiling beams, all running one way.
    ...[-3, 0, 3].map((z): Prim => ({ k: 'box', lo: [-6, 7.6, z - 0.2], hi: [6, 8, z + 0.2], m: 'cedar' })),
  ]
}

/** A standing oil lamp: its prims and its flame. */
export function oilLamp(x: number, z: number): { prims: Prim[]; flame: Flame } {
  return {
    prims: [
      { k: 'cyl', at: [x, 0, z], r: 0.35, h: 0.12, m: 'bronze' },
      { k: 'cyl', at: [x, 0.12, z], r: 0.08, h: 2.9, m: 'bronze' },
      { k: 'cyl', at: [x, 3.02, z], r: 0.16, rTop: 0.32, h: 0.22, m: 'clay' },
    ],
    flame: { at: [x, 3.45, z], size: 0.45, light: true },
  }
}

/** A low open box (no lid), of thin boards. */
function chest(x: number, z: number): Prim[] {
  return [
    { k: 'box', lo: [x - 1, 0, z - 0.7], hi: [x + 1, 0.15, z + 0.7], m: 'wood' },
    { k: 'box', lo: [x - 1, 0.15, z - 0.7], hi: [x + 1, 1.1, z - 0.55], m: 'wood' },
    { k: 'box', lo: [x - 1, 0.15, z + 0.55], hi: [x + 1, 1.1, z + 0.7], m: 'wood' },
    { k: 'box', lo: [x - 1, 0.15, z - 0.55], hi: [x - 0.85, 1.1, z + 0.55], m: 'wood' },
    { k: 'box', lo: [x + 0.85, 0.15, z - 0.55], hi: [x + 1, 1.1, z + 0.55], m: 'wood' },
    // A bed of cloth near the top, so what is put in can be seen.
    { k: 'box', lo: [x - 0.85, 0.75, z - 0.55], hi: [x + 0.85, 0.85, z + 0.55], m: 'wool' },
    // The lid, leaning open against the back.
    { k: 'box', lo: [x - 1, 0.9, z - 0.95], hi: [x + 1, 2.1, z - 0.82], m: 'cedar' },
  ]
}

const CHEST: Vec3 = [-3.5, 0, -3]
const bundle: Prim[] = [
  { k: 'ball', at: [CHEST[0], 1.1, CHEST[2]], r: [0.35, 0.27, 0.35], m: 'linen', g: 'gift?' },
  { k: 'ball', at: [CHEST[0], 1.4, CHEST[2]], r: 0.1, m: 'rope', g: 'gift?' },
]

/** A table with a few vessels on it. */
function vesselTable(x: number, z: number): Prim[] {
  const legs: Prim[] = [-1, 1].flatMap(dx => [-1, 1].map((dz): Prim => ({ k: 'cyl', at: [x + dx * 1.15, 0, z + dz * 0.55], r: 0.1, h: 1.2, m: 'wood' })))
  return [
    ...legs,
    { k: 'box', lo: [x - 1.4, 1.2, z - 0.75], hi: [x + 1.4, 1.35, z + 0.75], m: 'wood' },
    // Gold: a cup on a foot.
    { k: 'cyl', at: [x - 0.9, 1.35, z], r: 0.14, h: 0.06, m: 'gold' },
    { k: 'cyl', at: [x - 0.9, 1.41, z], r: 0.05, h: 0.2, m: 'gold' },
    { k: 'cyl', at: [x - 0.9, 1.61, z], r: 0.14, rTop: 0.26, h: 0.3, m: 'gold' },
    // Silver: a jug.
    { k: 'ball', at: [x, 1.65, z - 0.15], r: [0.3, 0.32, 0.3], m: 'silver' },
    { k: 'cyl', at: [x, 1.9, z - 0.15], r: 0.1, rTop: 0.16, h: 0.28, m: 'silver' },
    // Bronze: a wide bowl.
    { k: 'cyl', at: [x + 0.9, 1.35, z + 0.1], r: 0.22, rTop: 0.45, h: 0.28, m: 'bronze' },
  ]
}

// By the back wall, out of the figures' way.
const lampSouth = oilLamp(-0.9, -4.4)
const lampNorth = oilLamp(0.9, -4.4)

export const CHASHAIM: TempleScene = {
  id: 'chashaim',
  title: 'לשכת חשאים',
  blurb: 'מתנה בסתר, ולשכת הכלים',
  access: 'walk',
  roof: true,
  size: { lo: [-6, 0, -5], hi: [6, 8, 5] },
  eye: 2.5,
  entry: {
    id: 'entry',
    title: 'לשכת חשאים ולשכת הכלים',
    lead: 'הציור הוא איור לפי המקורות, ולא שחזור מדויק.',
    quotes: [q('שתי לשכות היו במקדש: אחת — לשכת חשאים, ואחת — לשכת הכלים.')],
  },
  prims: [
    ...smallRoom(),
    // A partition between the two parts.
    { k: 'box', lo: [-0.2, 0, -5], hi: [0.2, 4.5, -1], m: 'stone' },
    ...chest(CHEST[0], CHEST[2]),
    ...bundle,
    ...vesselTable(3.3, -3.2),
    ...lampSouth.prims,
    ...lampNorth.prims,
  ],
  flames: [lampSouth.flame, lampNorth.flame],
  things: [
    { id: 'secret', label: 'לשכת חשאים', at: [CHEST[0], 2.4, CHEST[2]], card: 'secret', stand: 'south' },
    { id: 'vessels', label: 'לשכת הכלים', at: [3.3, 2.6, -3.2], card: 'vessels', stand: 'north' },
  ],
  stands: [
    { id: 'door', at: [0, 3.5], look: [0, 1.8, -3], label: 'הפתח', to: ['south', 'north'] },
    { id: 'south', at: [-2.6, 0.4], look: [CHEST[0], 1.2, CHEST[2]], label: 'צד לשכת חשאים', to: ['door', 'north'] },
    { id: 'north', at: [2.8, 0.2], look: [3.3, 1.5, -3.2], label: 'שולחן הכלים', to: ['door', 'south'] },
  ],
  start: 'door',
  actors: [
    { id: 'giver', kind: 'elder', at: [-1, 0, 4.6], look: [CHEST[0], 1, CHEST[2]] },
    { id: 'needy', kind: 'elder', at: [-1, 0, 4.6], look: [CHEST[0], 1, CHEST[2]], hidden: true },
  ],
  services: [
    {
      id: 'secret',
      title: 'נתינה בחשאי',
      steps: [
        {
          id: 'give', title: 'אחד נותן והולך', quote: q('יראי חטא נותנים לתוכה בחשאי'),
          moves: [{ actor: 'giver', via: [[-4, 0, 1.6], [-5.1, 0, -3]], to: [-1, 0, 4.6], hidden: true }],
          fx: [{ k: 'group', g: 'gift?', on: true }],
          look: [CHEST[0], 1.2, CHEST[2]], stand: 'door',
        },
        {
          id: 'take', title: 'אחר בא לבדו ולוקח', quote: q('ועניים בני טובים מתפרנסים מתוכה בחשאי.'),
          moves: [{ actor: 'needy', via: [[-4, 0, 1.6]], to: [-5.1, 0, -3], pose: 'reach', look: [CHEST[0], 1, CHEST[2]], hidden: false }],
          fx: [{ k: 'group', g: 'gift?', on: false }],
          look: [CHEST[0], 1.2, CHEST[2]], stand: 'door',
        },
      ],
    },
  ],
  cards: {
    secret: {
      id: 'secret', title: 'לשכת חשאים',
      quotes: [q('לשכת חשאים — יראי חטא נותנים לתוכה בחשאי, ועניים בני טובים מתפרנסים מתוכה בחשאי.')],
    },
    vessels: {
      id: 'vessels', title: 'לשכת הכלים',
      quotes: [
        q('לשכת הכלים — כל מי שהוא מתנדב כלי, זורקו לתוכה'),
        q('ואחת לשלשים יום גזברין פותחין אותה, וכל כלי שמצאו בו צרך לבדק הבית מניחין אותו, והשאר נמכרין בדמיהן ונופלין ללשכת בדק הבית.'),
      ],
    },
  },
  quiz: [
    {
      q: 'איך נתנו יראי חטא לתוך לשכת חשאים?', options: ['בקול רם', 'בחשאי', 'לפני כל העם'], answer: 1,
      quote: q('יראי חטא נותנים לתוכה בחשאי'),
    },
    {
      q: 'מי התפרנס מלשכת חשאים?', options: ['עניים בני טובים', 'הגזברים', 'מלכים'], answer: 0,
      quote: q('ועניים בני טובים מתפרנסים מתוכה בחשאי.'),
    },
    {
      q: 'כל כמה זמן פתחו הגזברים את לשכת הכלים?', options: ['כל יום', 'פעם בשנה', 'אחת לשלשים יום'], answer: 2,
      quote: q('ואחת לשלשים יום גזברין פותחין אותה'),
    },
  ],
}
