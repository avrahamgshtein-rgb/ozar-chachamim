/**
 * The House of the Hearth, where the priests slept (round 32).
 *
 * From the sources: a great domed house with stone ledges around it, the elders
 * of the father's house asleep there with the keys of the court, the young
 * priests with their bedding on the floor, not in their holy clothes, which they
 * folded under their heads (Middot 1:8, Tamid 1:1); down the passage, at the
 * house of immersion, a fire (Tamid 1:1: its "there" is that place, not the
 * hall, and the passage is about a priest who had to immerse at night); the
 * slab of marble with its ring and the chain of the keys (Middot 1:9); two
 * gates, one with a small wicket (Middot 1:7); four chambers opening into it
 * (Middot 1:6).
 *
 * Illustration (no source gives it): every measure, the stepped square dome, the
 * fire's place by the way down, what stands inside each chamber, the lamps, the two gates'
 * places (north to the rampart, south to the court, as the house stood north of
 * the court, Middot 1:5), which gate the appointed one knocks on, and the number
 * of priests drawn. Sleepers are drawn in their own plain clothes (not the holy
 * garments), since Tamid 1:1 says so.
 */
import type { Actor, Prim, Quote, TempleScene, Vec3 } from '../types'

const q = (src: string, ref: string, text: string): Quote => ({ src, ref, text })
const M6 = 'משנה, מסכת מידות א, ו'
const M7 = 'משנה, מסכת מידות א, ז'
const M8 = 'משנה, מסכת מידות א, ח'
const M9 = 'משנה, מסכת מידות א, ט'
const T1 = 'משנה, מסכת תמיד א, א'
const T2 = 'משנה, מסכת תמיד א, ב'
const T3 = 'משנה, מסכת תמיד א, ג'

const ELDERS = q('Mishnah Middot 1:8', M8, 'וזקני בית אב ישנים שם, ומפתחות העזרה בידם')
const YOUNG = q('Mishnah Tamid 1:1', T1, 'ופרחי כהנה, איש כסתו בארץ.')
const GATES = q('Mishnah Middot 1:7', M7, 'שנים שערים היו לבית המוקד: אחד פתוח לחיל, ואחד פתוח לעזרה.')

const box = (lo: Vec3, hi: Vec3, m: Prim['m'], g?: string): Prim => ({ k: 'box', lo, hi, m, ...(g ? { g } : {}) })

const WALL = 10
const LEDGE = 1

/** The north (+x) and south walls have three openings each: two chambers and a gate. */
const OPENINGS: [number, number][] = [[-12, -8], [-2, 2], [8, 12]]
const SPANS: [number, number][] = [[-16, -12], [-8, -2], [2, 8], [12, 16]]

const sideWalls: Prim[] = [-1, 1].flatMap(s => {
  const x = (a: number, b: number): [number, number] => (s > 0 ? [a, b] : [-b, -a])
  const [x0, x1] = x(16, 17)
  const [l0, l1] = x(13, 16)
  return [
    ...SPANS.map(([z0, z1]) => box([x0, 0, z0], [x1, WALL, z1], 'stone')),
    ...OPENINGS.map(([z0, z1]) => box([x0, 7, z0], [x1, WALL, z1], 'stone')),
    // The ledges of stone, broken at the openings.
    ...SPANS.map(([z0, z1]) => box([l0, 0, z0], [l1, LEDGE, z1], 'marble')),
  ]
})

/** A stepped square vault closing over the hall. */
const dome: Prim[] = [0, 1, 2, 3].flatMap(i => {
  const h = 16 - 3 * i
  const y0 = WALL + 1.5 * i
  const y1 = y0 + 1.5
  return [
    box([h - 3, y0, -h], [h, y1, h], 'stone'),
    box([-h, y0, -h], [-h + 3, y1, h], 'stone'),
    box([-h + 3, y0, h - 3], [h - 3, y1, h], 'stone'),
    box([-h + 3, y0, -h], [h - 3, y1, -h + 3], 'stone'),
  ]
}).concat(box([-4, 16, -4], [4, 16.6, 4], 'plaster'))

/** The small rooms behind the four doorways: side walls, a back wall and a ceiling. */
const chambers: Prim[] = [-1, 1].flatMap(sx => [-10, 10].flatMap(cz => {
  const x = (a: number, b: number): [number, number] => (sx > 0 ? [a, b] : [-b, -a])
  const [r0, r1] = x(17, 21)
  const [b0, b1] = x(20.5, 21)
  return [
    box([r0, 0, cz - 2.5], [r1, 7, cz - 2], 'stone'),
    box([r0, 0, cz + 2], [r1, 7, cz + 2.5], 'stone'),
    box([b0, 0, cz - 2], [b1, 7, cz + 2], 'stone'),
    box([r0, 7, cz - 2.5], [r1, 7.5, cz + 2.5], 'plaster'),
  ]
}))

/** South-west: the lambs. South-east: the makers of the showbread. North-east: the stones put away. North-west: down to the immersion. */
const contents: Prim[] = [
  // Lambs: a manger.
  box([-20.4, 0, -11.5], [-19.6, 0.8, -8.5], 'wood'),
  // Bread: a table with loaves.
  box([-20.3, 1.4, 8.6], [-18.8, 1.6, 11.4], 'wood'),
  box([-20.2, 0, 8.7], [-19.9, 1.4, 9], 'wood'),
  box([-19.2, 0, 11], [-18.9, 1.4, 11.3], 'wood'),
  { k: 'ball', at: [-19.5, 1.85, 9.3], r: [0.55, 0.25, 0.4], m: 'bread' },
  { k: 'ball', at: [-19.5, 1.85, 10.6], r: [0.55, 0.25, 0.4], m: 'bread' },
  // The stones of the altar, put away.
  box([18.2, 0, 8.6], [20.2, 1, 9.8], 'plaster'),
  box([18.4, 0, 10], [20.2, 1, 11.3], 'plaster'),
  box([18.8, 1, 9], [20, 1.9, 10.6], 'plaster'),
  // Down to the immersion: steps and water.
  box([17, 0, -11.9], [18.2, 0.6, -10], 'stone'),
  box([18.2, 0, -11.9], [19.2, 0.3, -10], 'stone'),
  box([19.2, 0, -11.9], [20.5, 0.12, -10], 'water'),
]

/** Two oil lamps at the way down to the immersion, and the fire beside it. */
const LAMPS: Vec3[] = [[17.6, 4, -11.6], [17.6, 4, -8.4]]
const FIRE: [number, number] = [18.4, -9]
const fire: Prim[] = [
  { k: 'cyl', at: [FIRE[0], 0, FIRE[1]], r: 0.8, h: 0.3, m: 'stone' },
  { k: 'cyl', at: [FIRE[0], 0.3, FIRE[1]], r: 0.65, h: 0.08, m: 'ash' },
  { k: 'rod', a: [FIRE[0] - 0.5, 0.5, FIRE[1] - 0.2], b: [FIRE[0] + 0.5, 0.5, FIRE[1] - 0.2], r: 0.11, m: 'log' },
  { k: 'rod', a: [FIRE[0] - 0.5, 0.5, FIRE[1] + 0.2], b: [FIRE[0] + 0.5, 0.5, FIRE[1] + 0.2], r: 0.11, m: 'log' },
  { k: 'ball', at: [FIRE[0], 0.5, FIRE[1]], r: [0.35, 0.15, 0.3], m: 'ember' },
  ...LAMPS.flatMap(([x, y, z]): Prim[] => [
    box([x - 0.3, y - 0.6, z - 0.2], [x + 0.3, y - 0.4, z + 0.2], 'stone'),
    { k: 'ball', at: [x, y - 0.25, z], r: [0.35, 0.18, 0.28], m: 'clay' },
  ]),
]

/** The slab of marble (an amah by an amah) with its ring; under it the chain with the keys. */
const SLAB: [number, number] = [-5, 1]
const slab: Prim[] = [
  box([SLAB[0] - 0.5, 0, SLAB[1] - 0.5], [SLAB[0] + 0.5, 0.12, SLAB[1] + 0.5], 'marble'),
  ...Array.from({ length: 8 }, (_, i): Prim => {
    const p = (k: number): Vec3 => [
      SLAB[0] + 0.22 * Math.cos((k * Math.PI) / 4), 0.17, SLAB[1] + 0.22 * Math.sin((k * Math.PI) / 4),
    ]
    return { k: 'rod', a: p(i), b: p(i + 1), r: 0.04, m: 'bronze' }
  }),
  // The chain of keys, shown while the key is being taken.
  { k: 'rod', a: [SLAB[0] + 0.8, 0.1, SLAB[1] - 0.5], b: [SLAB[0] + 0.8, 0.1, SLAB[1] + 0.5], r: 0.05, m: 'bronze', g: 'keys?' },
  ...[-0.35, 0, 0.35].map((d): Prim => ({ k: 'ball', at: [SLAB[0] + 0.95, 0.1, SLAB[1] + d], r: [0.18, 0.06, 0.08], m: 'bronze', g: 'keys?' })),
]

/** The gate to the court (south), two leaves with a small wicket in them, and the gate to the north. */
const gates: Prim[] = [
  box([-16.7, 0, -2], [-16.3, 7, -0.9], 'cedar'),
  box([-16.7, 0, 0.9], [-16.3, 7, 2], 'cedar'),
  box([-16.7, 4.2, -0.9], [-16.3, 7, 0.9], 'cedar'),
  box([-16.65, 0, -0.9], [-16.35, 4.2, 0.9], 'wood', 'wicket'),
  // The gate to the rampart (north), closed until they open to the appointed one.
  box([16.3, 0, -2], [16.7, 7, 2], 'cedar', 'northgate'),
]

/**
 * Sleepers on the west ledge (elders) and on the floor (young priests), with their folded holy garments by their heads.
 * The engine lays a sleeper across the way he faces, head towards -x when he faces +z, so all of them face +z.
 */
const elderSpots: [number, number][] = [[-10, -14.4], [-1, -14.4], [8, -14.4]]
const youngSpots: [number, number][] = [[-8, -7], [-9, 6], [10, -6], [9, 7]]
const bedding: Prim[] = [
  box([-16, 0, -16], [16, LEDGE, -13], 'marble'),
  box([-16, 0, 13], [16, LEDGE, 16], 'marble'),
  ...elderSpots.flatMap(([x, z]): Prim[] => [
    box([x - 2, LEDGE, z - 0.9], [x + 2, LEDGE + 0.1, z + 0.9], 'wool'),
    box([x - 2.6, LEDGE, z - 0.5], [x - 2, LEDGE + 0.4, z + 0.5], 'linen'),
  ]),
  ...youngSpots.flatMap(([x, z]): Prim[] => [
    box([x - 2, 0, z - 0.9], [x + 2, 0.12, z + 0.9], 'wool'),
    box([x - 2.6, 0, z - 0.5], [x - 2, 0.4, z + 0.5], 'linen'),
  ]),
]

const room: Prim[] = [
  box([-21, -0.5, -17], [21, 0, 17], 'pave'),
  box([-17, 0, -17], [17, WALL, -16], 'stone'),
  box([-17, 0, 16], [17, WALL, 17], 'stone'),
]

const elders: Actor[] = elderSpots.map(([x, z], i) => ({
  id: `elder${i + 1}`, kind: 'elder', at: [x, LEDGE + 0.1, z], look: [x, LEDGE, z + 5], pose: 'sleep', carry: i === 1 ? 'keys' : 'none',
}))
const young: Actor[] = youngSpots.map(([x, z], i) => ({
  id: `young${i + 1}`, kind: 'elder', at: [x, 0.12, z], look: [x, 0, z + 5], pose: 'sleep',
}))
/** The same young priests, up, immersed and dressed; hidden until he calls. */
const up: Actor[] = youngSpots.map(([x, z], i) => ({
  id: `priest${i + 1}`, kind: 'priest', at: [x, 0, z], look: [6, 2, 2], pose: 'stand', hidden: true,
}))
const appointed: Actor = { id: 'appointed', kind: 'priest', at: [19, 0, 0], look: [0, 2, 0], pose: 'stand', hidden: true }
const lambs: Actor[] = [-10.8, -9.2].map((z, i) => ({
  id: `lamb${i + 1}`, kind: 'lamb', at: [-18.8, 0, z], look: [0, 1, z],
}))

export const MOKED: TempleScene = {
  id: 'moked',
  title: 'בית המוקד',
  blurb: 'כאן ישנו הכהנים, ומכאן יצאו אל העזרה.',
  access: 'view',
  roof: true,
  entry: {
    id: 'entry',
    title: 'בית המוקד',
    lead: 'אנחנו מביטים פנימה עם {guide}, ולא נכנסים. הציור הוא איור לפי המקורות, ולא שחזור מדויק.',
    quotes: [q('Mishnah Middot 1:8', M8, 'בית המוקד — כפה, ובית גדול היה, מקף רובדין של אבן')],
  },
  size: { lo: [-21, 0, -17], hi: [21, 18, 17] },
  eye: 2.5,
  prims: [...room, ...sideWalls, ...dome, ...chambers, ...contents, ...fire, ...slab, ...gates, ...bedding],
  flames: [
    { at: [FIRE[0], 1.1, FIRE[1]], size: 0.9, light: true },
    ...LAMPS.map(at => ({ at, size: 0.45, light: true })),
  ],
  things: [
    { id: 'dome', label: 'הכיפה', at: [0, 11, -13], card: 'house' },
    { id: 'elders', label: 'זקני בית אב', at: [-1, 3, -14.4], card: 'elders', stand: 'ledge' },
    { id: 'young', label: 'פרחי הכהונה', at: [-9, 2, 6], card: 'young', stand: 'young' },
    { id: 'slab', label: 'טבלת השיש והמפתחות', at: [SLAB[0], 1.2, SLAB[1]], card: 'slab', stand: 'slab' },
    { id: 'gates', label: 'שני השערים', at: [-16, 7.6, 0], card: 'gates' },
    { id: 'lambs', label: 'לשכת טלאי הקרבן', at: [-16, 6, -10], card: 'lambs' },
    { id: 'breadroom', label: 'לשכת עושי לחם הפנים', at: [-16, 6, 10], card: 'breadroom' },
    { id: 'stones', label: 'לשכת אבני המזבח', at: [16, 6, 10], card: 'stones' },
    { id: 'immersion', label: 'הירידה לבית הטבילה', at: [16, 6, -10], card: 'immersion', stand: 'chambers' },
  ],
  stands: [
    { id: 'door', at: [0, 10], look: [0, 3, -10], label: 'הכניסה', to: ['hall', 'young', 'slab'] },
    { id: 'hall', at: [1, 2.5], look: [15, 2, -3], label: 'אמצע הבית', to: ['door', 'ledge', 'slab', 'chambers'] },
    { id: 'ledge', at: [-1, -8], look: [0, 2, -14], label: 'הרובדים', to: ['hall', 'chambers'] },
    { id: 'slab', at: [-2, 4.5], look: [-6, 0.5, 0], label: 'טבלת השיש', to: ['door', 'hall', 'young'] },
    { id: 'young', at: [-5, 9], look: [-10, 1, 4], label: 'פרחי הכהונה', to: ['door', 'slab'] },
    { id: 'chambers', at: [8, -10], look: [16, 3, -9], label: 'הלשכות', to: ['hall', 'ledge'] },
  ],
  start: 'door',
  actors: [...elders, ...young, ...up, appointed, ...lambs],
  services: [
    {
      id: 'wake',
      title: 'משכימים לעבודה',
      steps: [
        {
          id: 'early', title: 'משכימים וטובלים', look: [12, 2.5, -9], stand: 'hall',
          quote: q('Mishnah Tamid 1:2', T2, 'מי שהוא רוצה לתרום את המזבח, משכים, וטובל עד שלא יבא הממנה.'),
          moves: [
            { actor: 'young1', hidden: true },
            { actor: 'young2', hidden: true },
            { actor: 'young3', hidden: true },
            { actor: 'young4', hidden: true },
            { actor: 'priest1', hidden: false, to: [13, 0, -10], look: [17, 2, -10] },
            { actor: 'priest2', hidden: false, to: [11, 0, -8], look: [17, 2, -10] },
            { actor: 'priest3', hidden: false, to: [9, 0, -10], look: [17, 2, -10] },
            { actor: 'priest4', hidden: false, to: [11, 0, -12], look: [17, 2, -10] },
          ],
        },
        {
          id: 'knock', title: 'הממונה דופק', look: [15, 3, 0], stand: 'hall',
          quote: q('Mishnah Tamid 1:2', T2, 'הממנה בא ודופק עליהם, והם פתחו לו.'),
          moves: [
            { actor: 'appointed', hidden: false, to: [17.8, 0, 0], look: [0, 2, 0], pose: 'reach' },
            { actor: 'priest1', to: [14.5, 0, 0.8], look: [18, 2, 0] },
          ],
          fx: [{ k: 'group', g: 'northgate', on: false }],
        },
        {
          id: 'lottery', title: 'באים להפיס', look: [2, 2.5, 2], stand: 'door',
          quote: q('Mishnah Tamid 1:2', T2, 'אמר להן: מי שטבל יבא ויפיס. הפיסו, זכה מי שזכה.'),
          moves: [
            { actor: 'appointed', to: [6, 0, 3], look: [0, 2, 3], pose: 'stand' },
            { actor: 'priest1', to: [3, 0, 1], look: [6, 2, 3] },
            { actor: 'priest2', to: [1, 0, 3], look: [6, 2, 3] },
            { actor: 'priest3', to: [3, 0, 5.5], look: [6, 2, 3] },
            { actor: 'priest4', to: [8, 0, 6], look: [6, 2, 3] },
          ],
        },
        {
          id: 'key', title: 'פותחים את הפשפש', look: [-14, 3, 0], stand: 'slab',
          quote: q('Mishnah Tamid 1:3', T3, 'נטל את המפתח ופתח את הפשפש, ונכנס מבית המוקד לעזרה, ונכנסו אחריו, ושתי אבוקות של אור בידם.'),
          moves: [
            // The one who takes the key is the appointed one: the sentence carries on from "אמר להן".
            { actor: 'appointed', via: [[-3.8, 0, 1]], to: [-19, 0, 0], carry: 'keys', hidden: true },
            { actor: 'priest1', via: [[-10, 0, 0]], to: [-19, 0, 0], hidden: true },
            { actor: 'priest2', via: [[-10, 0, 1]], to: [-19, 0, 0.5], carry: 'torch', hidden: true },
            { actor: 'priest3', via: [[-10, 0, 2]], to: [-19, 0, -0.5], carry: 'torch', hidden: true },
            { actor: 'priest4', to: [-9, 0, 1.5], look: [-16, 2, 0] },
          ],
          fx: [{ k: 'group', g: 'keys?', on: true }, { k: 'group', g: 'wicket', on: false }],
        },
      ],
    },
  ],
  cards: {
    house: {
      id: 'house', title: 'בית המוקד',
      quotes: [q('Mishnah Middot 1:8', M8, 'בית המוקד — כפה, ובית גדול היה, מקף רובדין של אבן')],
    },
    elders: { id: 'elders', title: 'זקני בית אב', quotes: [ELDERS] },
    young: {
      id: 'young', title: 'פרחי הכהונה',
      quotes: [
        YOUNG,
        q('Mishnah Tamid 1:1', T1, 'לא היו ישנים בבגדי קדש, אלא פושטין, ומקפלין, ומניחים אותן תחת ראשיהן, ומתכסין בכסות עצמן.'),
      ],
    },
    slab: {
      id: 'slab', title: 'טבלת השיש והמפתחות',
      quotes: [
        q('Mishnah Middot 1:9', M9, 'ומקום היה שם אמה על אמה, וטבלא של שיש וטבעת היתה קבועה בה, ושלשלת שהמפתחות היו תלויות בה.'),
        q('Mishnah Middot 1:9', M9, 'הגיע זמן הנעילה, הגביה את הטבלא בטבעת, ונטל את המפתחות מן השלשלת, ונעל הכהן מבפנים, ובן לוי ישן לו מבחוץ.'),
      ],
    },
    gates: {
      id: 'gates', title: 'שני השערים',
      quotes: [
        GATES,
        q('Mishnah Middot 1:7', M7, 'אמר רבי יהודה: זה שהיה פתוח לעזרה, פשפש קטן היה לו, שבו נכנסין לבלוש את העזרה.'),
      ],
    },
    lambs: {
      id: 'lambs', title: 'לשכת טלאי הקרבן',
      quotes: [q('Mishnah Middot 1:6', M6, 'מערבית דרומית — היא היתה לשכת טלאי קרבן')],
    },
    breadroom: {
      id: 'breadroom', title: 'לשכת עושי לחם הפנים',
      quotes: [q('Mishnah Middot 1:6', M6, 'דרומית מזרחית — היא היתה לשכת עושי לחם הפנים')],
    },
    stones: {
      id: 'stones', title: 'לשכת אבני המזבח',
      quotes: [q('Mishnah Middot 1:6', M6, 'מזרחית צפונית — בה גנזו בני חשמונאי את אבני המזבח, ששקצום מלכי יון')],
    },
    immersion: {
      id: 'immersion', title: 'הירידה לבית הטבילה', lead: 'כהן שהיה צריך לטבול בלילה:',
      quotes: [
        q('Mishnah Tamid 1:1', T1, 'והנרות דולקין מכאן ומכאן, עד שהוא מגיע לבית הטבילה. ומדורה היתה שם'),
        q('Mishnah Tamid 1:1', T1, 'ירד וטבל, עלה ונסתפג, ונתחמם כנגד המדורה.'),
        q('Mishnah Middot 1:6', M6, 'צפונית מערבית — בה יורדים לבית הטבילה.'),
      ],
    },
  },
  quiz: [
    {
      q: 'מה היה בידם של זקני בית אב?',
      options: ['חצוצרות הכסף', 'מפתחות העזרה', 'כדי השמן'],
      answer: 1, quote: ELDERS,
    },
    {
      q: 'היכן ישנו פרחי הכהונה?',
      options: ['על הגג', 'על הארץ', 'בחצר שמחוץ לבית'],
      answer: 1, quote: YOUNG,
    },
    {
      q: 'כמה שערים היו לבית המוקד?',
      options: ['שער אחד', 'שני שערים', 'שבעה שערים'],
      answer: 1, quote: GATES,
    },
  ],
}
