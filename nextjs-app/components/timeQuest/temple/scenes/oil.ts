/**
 * The chamber in the south-west corner of the Women's Court (Middot 2:5): Rabbi
 * Eliezer ben Yaakov forgot what it was for; Abba Shaul says wine and oil were
 * put there and it was called the chamber of the house of oils.
 *
 * The jars, their number, shape and places, which side holds wine and which oil,
 * the ledges and the stone table are illustration. No people are drawn: the
 * Mishnah names none here.
 */
import type { Prim, Quote, TempleScene } from '../types'
import { CHAMBER_SIZE, courtChamber } from './courtChamber'

const middot = (text: string): Quote => ({ text, ref: 'משנה, מסכת מידות ב, ה', src: 'Mishnah Middot 2:5' })

const FORGOT = middot('אמר רבי אליעזר בן יעקב: שכחתי מה היתה משמשת.')
const PUT = middot('אבא שאול אומר: שם היו נותנין יין ושמן')
const NAMED = middot('אבא שאול אומר: שם היו נותנין יין ושמן, היא היתה נקראת לשכת בית שמניה.')
const NO_ROOF = middot('ולא היו מקרות.')

/** A clay jar; the little disc in its mouth tells wine from oil. */
function jar(x: number, y: number, z: number, m: 'wine' | 'oil'): Prim[] {
  return [
    { k: 'cyl', at: [x, y, z], r: 0.45, rTop: 0.7, h: 0.5, m: 'clay' },
    { k: 'ball', at: [x, y + 1.3, z], r: [0.85, 1.1, 0.85], m: 'clay' },
    { k: 'cyl', at: [x, y + 2.2, z], r: 0.35, rTop: 0.48, h: 0.55, m: 'clay' },
    { k: 'cyl', at: [x, y + 2.75, z], r: 0.36, h: 0.04, m },
  ]
}

/** Jars in two rows along a side wall: one on the floor, one on a ledge behind. */
function rows(side: -1 | 1, m: 'wine' | 'oil'): Prim[] {
  const [a, b] = [side * 17.6, side * 20]
  return [
    { k: 'box', lo: [Math.min(a, b), 0, -15], hi: [Math.max(a, b), 2, 11], m: 'stone' },
    ...Array.from({ length: 7 }, (_, i) => jar(side * 15.5, 0, -13 + i * 3.6, m)).flat(),
    ...Array.from({ length: 6 }, (_, i) => jar(side * 18.6, 2, -11.2 + i * 3.6, m)).flat(),
  ]
}

const prims: Prim[] = [
  ...courtChamber('east'),
  // Oil on the south side, wine on the north side.
  ...rows(-1, 'oil'),
  ...rows(1, 'wine'),
  // A stone table by the west wall, with two open vats beside it.
  { k: 'box', lo: [-3, 0, -18], hi: [3, 1.4, -16], m: 'marble' },
  { k: 'cyl', at: [-8, 0, -17], r: 1.4, rTop: 1.8, h: 2.2, m: 'clay' },
  { k: 'cyl', at: [-8, 2.2, -17], r: 1.6, h: 0.04, m: 'oil' },
  { k: 'cyl', at: [8, 0, -17], r: 1.4, rTop: 1.8, h: 2.2, m: 'clay' },
  { k: 'cyl', at: [8, 2.2, -17], r: 1.6, h: 0.04, m: 'wine' },
]

export const OIL: TempleScene = {
  id: 'oil',
  title: 'לשכת בית שמניה',
  blurb: 'לפי אבא שאול: יין ושמן.',
  access: 'walk',
  roof: false,
  size: CHAMBER_SIZE,
  eye: 2.5,
  entry: {
    id: 'entry',
    title: 'לשכת בית שמניה',
    lead: 'הציור הוא איור לפי המקורות, ולא שחזור מדויק.',
    quotes: [middot('עזרת הנשים היתה ארך מאה ושלשים וחמש, על רחב מאה ושלשים וחמש. וארבע לשכות היו בארבע מקצעותיה, של ארבעים ארבעים אמה.'), NAMED],
  },
  prims,
  flames: [],
  things: [
    { id: 'oil', label: 'כדי השמן', at: [-16.5, 5.4, -2], card: 'oil', stand: 'south' },
    { id: 'wine', label: 'כדי היין', at: [16.5, 5.4, -2], card: 'wine', stand: 'north' },
    { id: 'forgot', label: 'מה היתה משמשת?', at: [0, 3, -17], card: 'forgot', stand: 'west' },
    { id: 'name', label: 'שמה של הלשכה', at: [0, 8, -19.5], card: 'name' },
    { id: 'sky', label: 'בלי תקרה', at: [0, 11, 0], card: 'sky' },
  ],
  stands: [
    { id: 'door', at: [0, 15], look: [0, 2.2, -12], label: 'הפתח', to: ['middle'] },
    { id: 'middle', at: [0, 2], look: [0, 2.2, -16], label: 'אמצע הלשכה', to: ['door', 'south', 'north', 'west'] },
    { id: 'south', at: [-9, -2], look: [-17, 2.6, -2], label: 'כדי השמן', to: ['middle', 'west'] },
    { id: 'north', at: [9, -2], look: [17, 2.6, -2], label: 'כדי היין', to: ['middle', 'west'] },
    { id: 'west', at: [0, -10], look: [0, 1.8, -17], label: 'הקיר שבמערב', to: ['middle', 'south', 'north'] },
  ],
  start: 'door',
  actors: [],
  services: [],
  cards: {
    oil: { id: 'oil', title: 'כדי השמן', quotes: [PUT] },
    wine: { id: 'wine', title: 'כדי היין', quotes: [PUT] },
    forgot: { id: 'forgot', title: 'מה היתה משמשת?', quotes: [FORGOT, PUT] },
    name: { id: 'name', title: 'שמה של הלשכה', quotes: [NAMED] },
    sky: { id: 'sky', title: 'בלי תקרה', quotes: [NO_ROOF] },
  },
  quiz: [
    {
      q: 'מי אמר ששכח מה היתה הלשכה הזאת משמשת?',
      options: ['אבא שאול', 'רבי אליעזר בן יעקב'],
      answer: 1,
      quote: FORGOT,
    },
    {
      q: 'לפי אבא שאול, מה היו נותנין בלשכה?',
      options: ['יין ושמן', 'עצים', 'כלי נגינה'],
      answer: 0,
      quote: PUT,
    },
    {
      q: 'לפי אבא שאול, איך היתה הלשכה נקראת?',
      options: ['לשכת העצים', 'לשכת הנזירים', 'לשכת בית שמניה'],
      answer: 2,
      quote: NAMED,
    },
  ],
}
