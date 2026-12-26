/**
 * The chamber of wood, in the north-east corner of the Women's Court (Middot 2:5):
 * priests with a blemish check the logs for worms.
 *
 * The Mishnah gives the size, the open sky, who works there and what makes a log
 * unfit. Everything else is illustration: the stacks and where they stand, the
 * stone seats, how many priests, their dress (the engine's ordinary priest) and
 * where a checked log is put.
 */
import type { Prim, Quote, TempleScene } from '../types'
import { CHAMBER_SIZE, courtChamber } from './courtChamber'

const MIDDOT = { ref: 'משנה, מסכת מידות ב, ה', src: 'Mishnah Middot 2:5' }
const TAMID = { ref: 'משנה, מסכת תמיד ב, ג', src: 'Mishnah Tamid 2:3' }
const LEVITICUS = { ref: 'תורה, ויקרא ו, ה', src: 'Leviticus 6:5' }
const middot = (text: string): Quote => ({ text, ...MIDDOT })

const CHAMBER = middot('מזרחית צפונית — היא היתה לשכת העצים, ששם הכהנים בעלי מומין מתליעין העצים')
const CHECKING = middot('ששם הכהנים בעלי מומין מתליעין העצים')
const UNFIT = middot('וכל עץ שנמצא בו תולעת, פסול מעל גבי המזבח.')
const NO_ROOF = middot('ולא היו מקרות.')
const ALL_WOOD: Quote = { text: 'כל העצים כשרין למערכה, חוץ משל זית ושל גפן.', ...TAMID }
const USUAL: Quote = { text: 'אבל באלו רגילין: במרביות של תאנה, ושל אגוז, ושל עץ שמן.', ...TAMID }
const EVERY_MORNING: Quote = { text: 'והאש על־המזבח תוקד־בו לא תכבה ובער עליה הכהן עצים בבקר בבקר', ...LEVITICUS }

/** One log lying along x or z, with its two pale cut ends. */
function log(axis: 'x' | 'z', x: number, y: number, z: number, len: number, r = 0.45): Prim[] {
  const h = len / 2
  const at = (d: number): [number, number, number] => (axis === 'x' ? [x + d, y, z] : [x, y, z + d])
  return [
    { k: 'rod', a: at(-h), b: at(h), r, m: 'log' },
    { k: 'rod', a: at(-h - 0.06), b: at(-h), r: r * 0.75, m: 'wood' },
    { k: 'rod', a: at(h), b: at(h + 0.06), r: r * 0.75, m: 'wood' },
  ]
}

/** A stack of logs, all lying the same way, four in the bottom row. */
function stack(axis: 'x' | 'z', x: number, z: number, len: number): Prim[] {
  return [4, 3, 2].flatMap((n, layer) =>
    Array.from({ length: n }, (_, i) => {
      const side = (i - (n - 1) / 2) * 0.95
      return axis === 'x'
        ? log('x', x, 0.45 + layer * 0.82, z + side, len)
        : log('z', x + side, 0.45 + layer * 0.82, z, len)
    }).flat(),
  )
}

const seat = (x: number, z: number): Prim => ({ k: 'box', lo: [x - 0.7, 0, z - 0.7], hi: [x + 0.7, 0.8, z + 0.7], m: 'stone' })

const prims: Prim[] = [
  ...courtChamber('south'),
  // Along the west wall, and along the north wall.
  ...stack('x', -7, -17, 7),
  ...stack('x', 5, -17, 7),
  ...stack('z', 17.5, -6, 7),
  ...stack('z', 17.5, 6, 7),
  // The logs set aside: a loose heap in the south-east corner.
  ...log('x', -15, 0.4, 13, 5, 0.4),
  ...log('x', -14.4, 0.4, 14.2, 4.5, 0.4),
  ...log('x', -15.3, 0.4, 15.6, 4, 0.4),
  ...log('x', -14.8, 1.05, 13.7, 4, 0.35),
  // The log that joins the heap in the service.
  { k: 'rod', a: [-16.5, 0.4, 11.6], b: [-12.5, 0.4, 11.6], r: 0.4, m: 'log', g: 'found?' },
  // Seats of the checkers, each with a log waiting beside it.
  seat(2, -6),
  seat(9, 5),
  seat(0, 10),
  ...log('z', 4, 0.4, -6, 3, 0.35),
  ...log('z', 11, 0.4, 5, 3, 0.35),
  ...log('x', 0, 0.4, 12, 3, 0.35),
]

export const WOOD: TempleScene = {
  id: 'wood',
  title: 'לשכת העצים',
  blurb: 'ערמות עצים, וכהנים שבודקים אותם.',
  access: 'walk',
  roof: false,
  size: CHAMBER_SIZE,
  eye: 2.5,
  entry: {
    id: 'entry',
    title: 'לשכת העצים',
    lead: 'הציור הוא איור לפי המקורות, ולא שחזור מדויק.',
    quotes: [middot('עזרת הנשים היתה ארך מאה ושלשים וחמש, על רחב מאה ושלשים וחמש. וארבע לשכות היו בארבע מקצעותיה, של ארבעים ארבעים אמה.'), CHAMBER],
  },
  prims,
  flames: [],
  things: [
    { id: 'stacks', label: 'ערמות העצים', at: [-7, 3.6, -17], card: 'stacks', stand: 'stacks' },
    { id: 'checkers', label: 'הכהנים הבודקים', at: [9, 4.2, 5], card: 'checkers', stand: 'middle' },
    { id: 'aside', label: 'העצים שנפסלו', at: [-15, 2.4, 14], card: 'aside', stand: 'aside' },
    { id: 'kinds', label: 'אילו עצים?', at: [17.5, 3.6, 0], card: 'kinds', stand: 'north' },
    { id: 'sky', label: 'בלי תקרה', at: [0, 11, 0], card: 'sky' },
  ],
  stands: [
    { id: 'door', at: [-15, 0], look: [2, 2.2, -1], label: 'הפתח', to: ['middle', 'aside'] },
    { id: 'middle', at: [-4, 1], look: [9, 2, 3], label: 'אמצע הלשכה', to: ['door', 'stacks', 'north', 'aside'] },
    { id: 'stacks', at: [-1, -10], look: [-3, 1.5, -17], label: 'ערמות העצים', to: ['middle', 'north'] },
    { id: 'north', at: [11, -1], look: [18, 1.8, 0], label: 'הכותל הצפוני', to: ['middle', 'stacks'] },
    { id: 'aside', at: [-9, 8], look: [-14, 0.8, 13], label: 'העצים שנפסלו', to: ['door', 'middle'] },
  ],
  start: 'door',
  actors: [
    // Kind `elder` (plain dress): priests with a blemish are not serving, and no source says what they wore.
    { id: 'checker1', kind: 'elder', at: [2, 0, -6], look: [-6, 2, 0], pose: 'sit', carry: 'log' },
    { id: 'checker2', kind: 'elder', at: [9, 0, 5], look: [0, 2, 0], pose: 'sit', carry: 'log' },
    { id: 'checker3', kind: 'elder', at: [0, 0, 10], look: [-4, 2, 0], pose: 'sit', carry: 'log' },
  ],
  services: [
    {
      id: 'check',
      title: 'בודקים את העצים מתולעת',
      steps: [
        {
          id: 'take',
          title: 'לוקחים עץ מן הערמה ובודקים',
          quote: CHECKING,
          moves: [
            { actor: 'checker1', via: [[-6, 0, -13.5]], to: [2, 0, -6], pose: 'sit', carry: 'log', look: [-6, 2, 0] },
          ],
          look: [-2, 2, -10],
          stand: 'middle',
        },
        {
          id: 'aside',
          title: 'נמצאה תולעת: העץ פסול',
          quote: UNFIT,
          moves: [{ actor: 'checker1', to: [-11.5, 0, 11.6], pose: 'kneel', carry: 'none', look: [-14.5, 0.5, 11.6] }],
          fx: [{ k: 'group', g: 'found?', on: true }],
          look: [-13, 1, 12],
          stand: 'aside',
        },
      ],
    },
  ],
  cards: {
    stacks: { id: 'stacks', title: 'ערמות העצים', lead: 'למה צריך עצים? בשביל האש שעל המזבח:', quotes: [EVERY_MORNING] },
    checkers: { id: 'checkers', title: 'הכהנים הבודקים', quotes: [CHECKING] },
    aside: { id: 'aside', title: 'העצים שנפסלו', quotes: [UNFIT] },
    kinds: { id: 'kinds', title: 'אילו עצים?', quotes: [ALL_WOOD, USUAL] },
    sky: { id: 'sky', title: 'בלי תקרה', quotes: [NO_ROOF] },
  },
  quiz: [
    {
      q: 'מה היו הכהנים בעלי המומין עושים בלשכה הזאת?',
      options: ['אופים בה לחם', 'מתליעין את העצים', 'שומרים בה יין ושמן'],
      answer: 1,
      quote: CHECKING,
    },
    {
      q: 'מה דינו של עץ שנמצאה בו תולעת?',
      options: ['פסול מעל גבי המזבח', 'כשר למזבח'],
      answer: 0,
      quote: UNFIT,
    },
    {
      q: 'אילו עצים לא היו כשרים למערכה?',
      options: ['של תאנה ושל אגוז', 'של זית ושל גפן'],
      answer: 1,
      quote: ALL_WOOD,
    },
  ],
}
