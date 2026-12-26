/**
 * The chamber of the nazirites, in the south-east corner of the Women's Court
 * (Middot 2:5): there they cook their peace-offerings, shave their hair and put
 * it under the cauldron.
 *
 * Those three things and the cauldron are the Mishnah's. The cauldron's shape
 * and place, its stones and logs, the bench and basin, the people and their
 * dress are illustration. No food is drawn in the cauldron and no razor.
 */
import type { Prim, Quote, TempleScene } from '../types'
import { CHAMBER_SIZE, courtChamber } from './courtChamber'

const middot = (text: string): Quote => ({ text, ref: 'משנה, מסכת מידות ב, ה', src: 'Mishnah Middot 2:5' })

const CHAMBER = middot('דרומית מזרחית — היא היתה לשכת הנזירים')
const COOK = middot('ששם הנזירין מבשלין את שלמיהן')
const COOK_UNDER = middot('ששם הנזירין מבשלין את שלמיהן, ומגלחין את שערן, ומשלחים תחת הדוד.')
const SHAVE = middot('ומגלחין את שערן')
const SHAVE_UNDER = middot('ומגלחין את שערן, ומשלחים תחת הדוד.')
const NO_ROOF = middot('ולא היו מקרות.')

/** The cauldron's middle. */
const X = -6
const Z = -3

const block = (x: number, z: number, w: number, h: number, m: 'stone' | 'marble'): Prim =>
  ({ k: 'box', lo: [x - w, 0, z - w], hi: [x + w, h, z + w], m })

const prims: Prim[] = [
  ...courtChamber('north'),
  { k: 'cyl', at: [X, 0, Z], r: 3.6, h: 0.1, m: 'ash' },
  // Three stones hold the cauldron; the east side is open to the fire.
  block(X - 2.6, Z, 0.6, 1.5, 'stone'),
  block(X + 2.6, Z, 0.6, 1.5, 'stone'),
  block(X, Z - 2.6, 0.6, 1.5, 'stone'),
  // The cauldron.
  { k: 'ball', at: [X, 2, Z], r: [2.4, 0.8, 2.4], m: 'bronze' },
  { k: 'cyl', at: [X, 1.8, Z], r: 2.4, rTop: 2.9, h: 2.4, m: 'bronze' },
  { k: 'cyl', at: [X, 4.2, Z], r: 3.1, h: 0.3, m: 'bronze' },
  { k: 'cyl', at: [X, 4.5, Z], r: 2.7, h: 0.03, m: 'dark' },
  // Logs of the fire.
  { k: 'rod', a: [X - 1, 0.3, Z - 1.6], b: [X - 1, 0.3, Z + 2], r: 0.25, m: 'log' },
  { k: 'rod', a: [X, 0.3, Z - 1.6], b: [X, 0.3, Z + 2], r: 0.25, m: 'log' },
  { k: 'rod', a: [X + 1, 0.3, Z - 1.6], b: [X + 1, 0.3, Z + 2], r: 0.25, m: 'log' },
  // The hair put under the cauldron in the service.
  { k: 'ball', at: [X - 0.4, 0.7, Z + 1.6], r: [0.45, 0.2, 0.35], m: 'rope', g: 'hair?' },
  { k: 'ball', at: [X + 0.2, 0.68, Z + 1.8], r: [0.35, 0.18, 0.3], m: 'rope', g: 'hair?' },
  // The place of shaving: a stone bench and a basin.
  { k: 'box', lo: [-1, 0, 11], hi: [5, 0.8, 12.6], m: 'stone' },
  { k: 'cyl', at: [-2.6, 0, 11.8], r: 0.4, h: 1.2, m: 'stone' },
  { k: 'cyl', at: [-2.6, 1.2, 11.8], r: 0.6, rTop: 0.9, h: 0.45, m: 'clay' },
  { k: 'cyl', at: [-2.6, 1.65, 11.8], r: 0.75, h: 0.03, m: 'water' },
  // Spare wood by the west wall.
  ...[0, 1, 2, 3].map((i): Prim => ({ k: 'rod', a: [-14, 0.4, -18.6 + i * 0.85], b: [-7, 0.4, -18.6 + i * 0.85], r: 0.4, m: 'log' })),
  ...[0, 1, 2].map((i): Prim => ({ k: 'rod', a: [-14, 1.15, -18.2 + i * 0.85], b: [-7, 1.15, -18.2 + i * 0.85], r: 0.4, m: 'log' })),
  // Jars of water.
  ...[0, 1, 2].flatMap((i): Prim[] => [
    { k: 'ball', at: [-18, 1.1, 3 + i * 2.2], r: [0.8, 1.1, 0.8], m: 'clay' },
    { k: 'cyl', at: [-18, 2, 3 + i * 2.2], r: 0.35, h: 0.5, m: 'clay' },
  ]),
]

export const NAZIR: TempleScene = {
  id: 'nazir',
  title: 'לשכת הנזירים',
  blurb: 'דוד גדול על האש, ובו מבשלים הנזירים.',
  access: 'walk',
  roof: false,
  size: CHAMBER_SIZE,
  eye: 2.5,
  entry: {
    id: 'entry',
    title: 'לשכת הנזירים',
    lead: 'הציור הוא איור לפי המקורות, ולא שחזור מדויק.',
    quotes: [middot('עזרת הנשים היתה ארך מאה ושלשים וחמש, על רחב מאה ושלשים וחמש. וארבע לשכות היו בארבע מקצעותיה, של ארבעים ארבעים אמה.'), CHAMBER],
  },
  prims,
  flames: [
    { at: [X, 0.8, Z + 0.4], size: 1.2, light: true },
    { at: [X - 1.2, 0.7, Z + 1], size: 0.9 },
    { at: [X + 1.2, 0.7, Z + 1], size: 0.9 },
    { at: [X, 0.7, Z - 1], size: 0.8 },
  ],
  things: [
    { id: 'cauldron', label: 'הדוד', at: [X, 5.4, Z], card: 'cauldron', stand: 'cauldron' },
    { id: 'fire', label: 'תחת הדוד', at: [X, 0.9, Z + 3], card: 'fire', stand: 'cauldron' },
    { id: 'shaving', label: 'מקום הגילוח', at: [1, 2.6, 12], card: 'shaving', stand: 'shaving' },
    { id: 'sky', label: 'בלי תקרה', at: [0, 11, 0], card: 'sky' },
  ],
  stands: [
    { id: 'door', at: [15, 0], look: [-6, 2.2, -2], label: 'הפתח', to: ['cauldron', 'shaving'] },
    { id: 'cauldron', at: [-2, 6], look: [X, 2.4, Z], label: 'ליד הדוד', to: ['door', 'shaving', 'west'] },
    { id: 'shaving', at: [8, 9], look: [0, 1.4, 12], label: 'מקום הגילוח', to: ['door', 'cauldron', 'west'] },
    { id: 'west', at: [-13, 8], look: [X, 2.4, Z], label: 'מעבר לדוד', to: ['cauldron', 'shaving'] },
  ],
  start: 'door',
  actors: [
    { id: 'nazir1', kind: 'elder', at: [7, 0, -6], look: [X, 2, Z], pose: 'stand' },
    { id: 'nazir2', kind: 'elder', at: [3.5, 0, 11.8], look: [3.5, 2, 0], pose: 'sit' },
    { id: 'nazir3', kind: 'elder', at: [-12, 0, -4], look: [X, 2, Z], pose: 'stand' },
  ],
  services: [
    {
      id: 'hair',
      title: 'מה עושים הנזירים',
      steps: [
        {
          id: 'cook',
          title: 'מבשלים',
          quote: COOK,
          moves: [{ actor: 'nazir1', to: [-2, 0, Z], pose: 'reach', look: [X, 3, Z] }],
          fx: [{ k: 'smoke', at: [X, 4.8, Z], on: true }],
          look: [X, 3, Z],
          stand: 'cauldron',
        },
        {
          id: 'shave',
          title: 'מגלחים את השער',
          quote: SHAVE,
          moves: [{ actor: 'nazir1', to: [0.5, 0, 11.8], pose: 'sit', look: [0.5, 2, 0] }],
          look: [0.5, 2, 11.8],
          stand: 'shaving',
        },
        {
          id: 'under',
          title: 'אל תחת הדוד',
          quote: SHAVE_UNDER,
          moves: [{ actor: 'nazir1', to: [X, 0, Z + 4.4], pose: 'kneel', look: [X, 0.5, Z] }],
          fx: [{ k: 'group', g: 'hair?', on: true }],
          look: [X, 1, Z + 1.6],
          stand: 'cauldron',
        },
      ],
    },
  ],
  cards: {
    cauldron: { id: 'cauldron', title: 'הדוד', quotes: [COOK_UNDER] },
    fire: { id: 'fire', title: 'תחת הדוד', quotes: [SHAVE_UNDER] },
    shaving: { id: 'shaving', title: 'מקום הגילוח', quotes: [SHAVE_UNDER] },
    sky: { id: 'sky', title: 'בלי תקרה', quotes: [NO_ROOF] },
  },
  quiz: [
    {
      q: 'מה היו הנזירים מבשלים בלשכה הזאת?',
      options: ['את לחם הפנים', 'את שלמיהן', 'את הקטורת'],
      answer: 1,
      quote: COOK,
    },
    {
      q: 'להיכן היו משלחים את השער שגילחו?',
      options: ['תחת הדוד', 'על גבי המזבח'],
      answer: 0,
      quote: SHAVE_UNDER,
    },
    {
      q: 'באיזו פינה של עזרת הנשים היתה לשכת הנזירים?',
      options: ['בצפונית מערבית', 'במזרחית צפונית', 'בדרומית מזרחית'],
      answer: 2,
      quote: CHAMBER,
    },
  ],
}
