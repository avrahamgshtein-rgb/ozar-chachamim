/**
 * לשכת הגולה (משנה, מידות ה, ד): a fixed well with a wheel over it.
 *
 * Source: the well, the wheel on it and the water supplied to the whole court
 * are the Mishnah's words (the Rambam repeats them). Illustration, all of it:
 * the Mishnah gives no measurement, so the room (12 by 10 amot, 8 high), the
 * stone ring of the well, the wooden frame, the wheel, the rope, the bucket, the
 * lamps and the one priest drawing water are ours. The wheel has six spokes so
 * that no cross is drawn.
 */
import type { Prim, Quote, TempleScene, Vec3 } from '../types'
import { oilLamp, smallRoom } from './chashaim'

const q = (text: string): Quote => ({ text, ref: 'משנה, מסכת מידות ה, ד', src: 'Mishnah Middot 5:4' })
const rambam = (text: string): Quote => ({ text, ref: 'רמב״ם, הלכות בית הבחירה ה, יז', src: 'Mishneh Torah, The Chosen Temple 5:17' })

/** The middle of the well. */
const X = 0, Z = -1
const AXLE_Y = 4.2, WHEEL_R = 0.9

const ring: Prim[] = Array.from({ length: 20 }, (_, i): Prim => {
  const a = (i / 20) * Math.PI * 2
  return { k: 'cyl', at: [X + Math.cos(a) * 1.4, 0, Z + Math.sin(a) * 1.4], r: 0.28, h: 1.2, m: 'stone' }
})

const rim = (a: number): Vec3 => [X + Math.cos(a) * WHEEL_R, AXLE_Y + Math.sin(a) * WHEEL_R, Z]
const wheel: Prim[] = [
  ...Array.from({ length: 18 }, (_, i): Prim => ({ k: 'rod', a: rim((i / 18) * Math.PI * 2), b: rim(((i + 1) / 18) * Math.PI * 2), r: 0.09, m: 'wood' })),
  ...[30, 90, 150].map((d): Prim => ({ k: 'rod', a: rim((d * Math.PI) / 180), b: rim(((d + 180) * Math.PI) / 180), r: 0.05, m: 'wood' })),
]

/** Two posts and a beam on them; the axle hangs from the beam. */
const frame: Prim[] = [
  ...[-2.1, 2.1].map((x): Prim => ({ k: 'rod', a: [X + x, 0, Z], b: [X + x, 5.8, Z], r: 0.18, m: 'cedar' })),
  { k: 'rod', a: [X - 2.1, 5.8, Z], b: [X + 2.1, 5.8, Z], r: 0.18, m: 'cedar' },
  ...[-0.3, 0.3].map((z): Prim => ({ k: 'rod', a: [X, 5.8, Z + z], b: [X, AXLE_Y, Z + z], r: 0.07, m: 'cedar' })),
  { k: 'rod', a: [X, AXLE_Y, Z - 0.3], b: [X, AXLE_Y, Z + 0.3], r: 0.1, m: 'bronze' },
]

const bucket = (y: number, g: string): Prim[] => [
  { k: 'rod', a: [X + WHEEL_R, AXLE_Y, Z], b: [X + WHEEL_R, y + 0.75, Z], r: 0.04, m: 'rope', g },
  { k: 'cyl', at: [X + WHEEL_R, y, Z], r: 0.25, rTop: 0.34, h: 0.5, m: 'bronze', g },
  { k: 'cyl', at: [X + WHEEL_R, y + 0.5, Z], r: 0.28, h: 0.02, m: 'water', g },
  { k: 'rod', a: [X + WHEEL_R - 0.3, y + 0.5, Z], b: [X + WHEEL_R, y + 0.75, Z], r: 0.03, m: 'bronze', g },
  { k: 'rod', a: [X + WHEEL_R + 0.3, y + 0.5, Z], b: [X + WHEEL_R, y + 0.75, Z], r: 0.03, m: 'bronze', g },
]

/** Where the priest stands to pull the free end of the rope. */
const HANDS: Vec3 = [X - 2.5, 2.3, Z - 0.4]
const PRIEST: Vec3 = [X - 3, 0, Z - 0.6]

const lampSouth = oilLamp(-5.2, -4)
const lampNorth = oilLamp(5.2, -4)

export const GOLAH: TempleScene = {
  id: 'golah',
  title: 'לשכת הגולה',
  blurb: 'הבור והגלגל',
  access: 'view',
  roof: true,
  size: { lo: [-6, 0, -5], hi: [6, 8, 5] },
  eye: 2.5,
  entry: {
    id: 'entry',
    title: 'לשכת הגולה',
    lead: 'הציור הוא איור לפי המקורות, ולא שחזור מדויק. אנחנו מביטים פנימה עם {guide}, ולא נכנסים.',
    quotes: [q('לשכת הגולה — שם היה בור קבוע, והגלגל נתון עליו, ומשם מספיקים מים לכל העזרה.')],
  },
  prims: [
    ...smallRoom(),
    ...ring,
    { k: 'cyl', at: [X, 0, Z], r: 1.3, h: 0.06, m: 'dark' },
    { k: 'cyl', at: [X, 0.06, Z], r: 1.15, h: 0.04, m: 'water' },
    ...frame,
    ...wheel,
    // The free end of the rope.
    { k: 'rod', a: [X - WHEEL_R, AXLE_Y, Z], b: HANDS, r: 0.04, m: 'rope' },
    // The bucket, down in the well or drawn up.
    ...bucket(0.2, 'down'),
    ...bucket(2, 'up?'),
    ...lampSouth.prims,
    ...lampNorth.prims,
  ],
  flames: [lampSouth.flame, lampNorth.flame],
  things: [
    { id: 'well', label: 'הבור', at: [X, 1.5, Z + 1.4], card: 'well' },
    { id: 'wheel', label: 'הגלגל', at: [X, AXLE_Y + 0.6, Z], card: 'wheel' },
  ],
  stands: [
    { id: 'door', at: [0, 3.8], look: [X, 2.6, Z], label: 'הפתח', to: ['south', 'north'] },
    { id: 'south', at: [-3.8, 2.4], look: [X, 2.4, Z], label: 'הצד הדרומי', to: ['door', 'north'] },
    { id: 'north', at: [3.8, 2.4], look: [X, 2.4, Z], label: 'הצד הצפוני', to: ['door', 'south'] },
  ],
  start: 'door',
  actors: [{ id: 'drawer', kind: 'priest', at: [0, 0, 4.6], look: [X, 2, Z], hidden: true }],
  services: [
    {
      id: 'water',
      title: 'שאיבת המים',
      steps: [
        {
          id: 'draw', title: 'ממלאים מים', quote: rambam('לשכת הגולה שם היתה בור שממלאין ממנו בגולה'),
          moves: [{ actor: 'drawer', via: [[-2.4, 0, 2.2]], to: PRIEST, pose: 'reach', look: [X, 2.3, Z], hidden: false }],
          fx: [{ k: 'group', g: 'down', on: false }, { k: 'group', g: 'up?', on: true }],
          look: [X, 2.6, Z], stand: 'north',
        },
        {
          id: 'carry', title: 'המים יוצאים אל העזרה', quote: q('ומשם מספיקים מים לכל העזרה.'),
          moves: [{ actor: 'drawer', via: [[-2.4, 0, 2.2]], to: [0, 0, 4.4], pose: 'hold', carry: 'cup', look: [0, 2, 5] }],
          look: [-1, 2.4, 2.6], stand: 'north',
        },
      ],
    },
  ],
  cards: {
    well: {
      id: 'well', title: 'הבור',
      quotes: [
        q('לשכת הגולה — שם היה בור קבוע'),
        rambam('לשכת הגולה שם היתה בור שממלאין ממנו בגולה ומשם מספקין מים לכל העזרה.'),
      ],
    },
    wheel: {
      id: 'wheel', title: 'הגלגל',
      quotes: [q('שם היה בור קבוע, והגלגל נתון עליו, ומשם מספיקים מים לכל העזרה.')],
    },
  },
  quiz: [
    {
      q: 'מה היה בלשכת הגולה?', options: ['מנורה', 'בור קבוע', 'שולחן לחם'], answer: 1,
      quote: q('לשכת הגולה — שם היה בור קבוע'),
    },
    {
      q: 'לאן הגיעו המים מן הבור?', options: ['לכל העזרה', 'רק לכיור', 'רק ללשכה עצמה'], answer: 0,
      quote: q('ומשם מספיקים מים לכל העזרה.'),
    },
  ],
}
