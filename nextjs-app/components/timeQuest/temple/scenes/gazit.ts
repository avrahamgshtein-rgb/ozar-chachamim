/**
 * The Chamber of Hewn Stone, where the Great Sanhedrin sat (round 32).
 *
 * From the sources: the chamber is in the south of the court (Middot 5:4), a
 * large basilica with the lottery in its east and an elder sitting in its west,
 * half holy and half not, with a door to each half (Yoma 25a; the Rambam, Beit HaBechirah
 * 5:17); the Sanhedrin sat as half of a round threshing floor, two scribes
 * standing before them and three
 * rows of students (Sanhedrin 4:3-4:4).
 *
 * Illustration (no source gives it): every measure, the two rows of columns, the
 * beams, the benches, the lamps, the scribes' stands and the number of figures
 * drawn. All seated figures are in the western half; the ring of the lottery and
 * the priests stand in the eastern one.
 */
import type { Actor, Prim, Quote, TempleScene, Vec3 } from '../types'

const q = (src: string, ref: string, text: string): Quote => ({ src, ref, text })
const MIDDOT = 'משנה, מסכת מידות ה, ד'
const SAN3 = 'משנה, מסכת סנהדרין ד, ג'
const SAN4 = 'משנה, מסכת סנהדרין ד, ד'
const YOMA = 'תלמוד בבלי, מסכת יומא כה ע״א'

const HALF_CIRCLE = q('Mishnah Sanhedrin 4:3', SAN3, 'סנהדרין היתה כחצי גרן עגלה, כדי שיהו רואין זה את זה.')
const SCRIBES = q('Mishnah Sanhedrin 4:3', SAN3, 'ושני סופרי הדינין עומדין לפניהם, אחד מימין ואחד משמאל, וכותבין דברי המזכין, ודברי המחיבין.')
const ROWS = q('Mishnah Sanhedrin 4:4', SAN4, 'ושלש שורות של תלמידי חכמים יושבין לפניהם, כל אחד ואחד מכיר את מקומו.')
const LOTTERY = q('Yoma 25a:4', YOMA, 'לשכת הגזית כמין בסילקי גדולה היתה, פייס במזרחה, וזקן יושב במערבה.')

/** The half circle of the Sanhedrin: its centre and radius; it opens to the east. */
const CZ = -9
const R = 8
const arc = (deg: number): [number, number] => {
  const t = (deg * Math.PI) / 180
  return [Math.round(R * Math.sin(t) * 100) / 100, Math.round((CZ - R * Math.cos(t)) * 100) / 100]
}
const ELDER_ANGLES = [-90, -67.5, -45, -22.5, 0, 22.5, 45, 67.5, 90]
const BENCH = 0.6

const box = (lo: Vec3, hi: Vec3, m: Prim['m']): Prim => ({ k: 'box', lo, hi, m })

const benches: Prim[] = Array.from({ length: 17 }, (_, i) => {
  const [x, z] = arc(-90 + i * 11.25)
  return box([x - 1, 0, z - 1], [x + 1, BENCH, z + 1], 'marble')
})

const columns: Prim[] = [-14, -7, 0, 7].flatMap(z =>
  [-11.5, 11.5].flatMap((x): Prim[] => [
    { k: 'cyl', at: [x, 0, z], r: 0.8, h: 0.6, m: 'marble' },
    { k: 'cyl', at: [x, 0.6, z], r: 0.55, h: 12.4, m: 'marble' },
    { k: 'cyl', at: [x, 13, z], r: 0.8, h: 0.6, m: 'marble' },
  ]))

const lampAt: [number, number][] = [[-9.5, -16], [9.5, -16], [-9, 6]]
const lamps: Prim[] = lampAt.flatMap(([x, z]): Prim[] => [
  { k: 'cyl', at: [x, 0, z], r: 0.5, h: 0.2, m: 'bronze' },
  { k: 'cyl', at: [x, 0.2, z], r: 0.12, h: 2.8, m: 'bronze' },
  { k: 'ball', at: [x, 3.15, z], r: [0.5, 0.22, 0.35], m: 'clay' },
])

const room: Prim[] = [
  box([-15, -0.5, -21], [15, 0, 15], 'pave'),
  box([-15, 0, -20], [-14, 14, 14], 'stone'),
  box([14, 0, -20], [15, 14, 14], 'stone'),
  // East wall with its door, and west wall with its door.
  box([-15, 0, 14], [-2.5, 14, 15], 'stone'),
  box([2.5, 0, 14], [15, 14, 15], 'stone'),
  box([-2.5, 8, 14], [2.5, 14, 15], 'stone'),
  box([-15, 0, -21], [-2.5, 14, -20], 'stone'),
  box([2.5, 0, -21], [15, 14, -20], 'stone'),
  box([-2.5, 8, -21], [2.5, 14, -20], 'stone'),
  // Door frames.
  box([-3, 0, 13.7], [-2.5, 8.4, 14], 'cedar'),
  box([2.5, 0, 13.7], [3, 8.4, 14], 'cedar'),
  box([-3, 0, -20], [-2.5, 8.4, -19.7], 'cedar'),
  box([2.5, 0, -20], [3, 8.4, -19.7], 'cedar'),
  // The ceiling and its beams, all one way.
  box([-15, 14, -21], [15, 14.6, 15], 'cedar'),
  ...[-16, -10, -4, 2, 8].map(z => box([-14, 13.5, z], [14, 14, z + 0.9], 'wood')),
  // A low line in the floor between the two halves (illustration).
  box([-14, 0, -0.15], [14, 0.05, 0.15], 'marble'),
  // The scribes' writing stands.
  ...[-4.2, 4.2].flatMap((x): Prim[] => [
    box([x - 0.6, 0, CZ - 1.9], [x + 0.6, 1.6, CZ - 1.1], 'wood'),
    box([x - 0.5, 1.6, CZ - 1.85], [x + 0.5, 1.68, CZ - 1.15], 'linen'),
  ]),
]

const elders: Actor[] = ELDER_ANGLES.map((deg, i) => {
  const [x, z] = arc(deg)
  return { id: `elder${i + 1}`, kind: 'elder', at: [x, BENCH, z], look: [0, 2, CZ], pose: 'sit' }
})
const scribes: Actor[] = [-4.2, 4.2].map((x, i) => ({
  id: `scribe${i + 1}`, kind: 'elder', at: [x, 0, CZ], look: [x, 2, CZ - 6], pose: 'stand',
}))
const students: Actor[] = [-6.5, -4.5, -2.5].flatMap((z, row) =>
  [-2.2, 2.2].map((x, i): Actor => ({
    id: `student${row * 2 + i + 1}`, kind: 'elder', at: [x, 0, z], look: [x, 1.5, -17], pose: 'sit',
  })))

const DOOR: Vec3 = [0, 0, 13]
const priests: Actor[] = [1, 2, 3].map(i => ({
  id: `priest${i}`, kind: 'priest', at: DOOR, look: [0, 2, 0], pose: 'stand', hidden: true,
}))
const appointed: Actor = { id: 'appointed', kind: 'priest', at: DOOR, look: [0, 2, 0], pose: 'stand', hidden: true }

const RING: Vec3 = [6.5, 2.5, 6]

export const GAZIT: TempleScene = {
  id: 'gazit',
  title: 'לשכת הגזית',
  blurb: 'כאן ישבה הסנהדרין הגדולה.',
  access: 'walk',
  roof: true,
  entry: {
    id: 'entry',
    title: 'לשכת הגזית',
    lead: 'הציור הוא איור לפי המקורות, ולא שחזור מדויק.',
    quotes: [q('Mishnah Middot 5:4', MIDDOT, 'לשכת הגזית — שם היתה סנהדרי גדולה של ישראל יושבת ודנה את הכהנה.')],
  },
  size: { lo: [-15, 0, -21], hi: [15, 15, 15] },
  eye: 2.5,
  prims: [...room, ...columns, ...benches, ...lamps],
  flames: lampAt.map(([x, z]) => ({ at: [x, 3.6, z] as Vec3, size: 0.6, light: true })),
  things: [
    { id: 'circle', label: 'חצי הגורן', at: [0, 4.2, -17], card: 'circle', stand: 'court' },
    { id: 'scribes', label: 'סופרי הדינין', at: [4.2, 4.2, CZ], card: 'scribes', stand: 'side' },
    { id: 'students', label: 'שורות התלמידים', at: [-2.2, 3, -4.5], card: 'students', stand: 'rows' },
    { id: 'purpose', label: 'מה נדון כאן', at: [-6, 4.5, -16], card: 'purpose' },
    { id: 'lottery', label: 'מקום הפיס', at: [6.5, 4.5, 6], card: 'lottery', stand: 'lottery' },
    { id: 'doors', label: 'שני הפתחים', at: [0, 8.6, 13.8], card: 'doors', stand: 'door' },
  ],
  stands: [
    { id: 'door', at: [0, 10], look: [0, 2.5, -10], label: 'הפתח', to: ['lottery', 'court'] },
    { id: 'lottery', at: [1.5, 2], look: [6.5, 2.5, 7], label: 'מקום הפיס', to: ['door', 'court'] },
    { id: 'court', at: [0, -0.8], look: [0, 2.2, -14], label: 'מרכז הלשכה', to: ['door', 'lottery', 'rows', 'side'] },
    { id: 'rows', at: [-7, -3.5], look: [1, 1.8, -6], label: 'שורות התלמידים', to: ['court'] },
    { id: 'side', at: [8, -4.5], look: [-2, 2.5, -12], label: 'צד הסופרים', to: ['court'] },
  ],
  start: 'door',
  actors: [...elders, ...scribes, ...students, ...priests, appointed],
  services: [
    {
      id: 'lottery',
      title: 'הפיס בלשכת הגזית',
      steps: [
        {
          id: 'come', title: 'מקום הפיס במזרח', quote: LOTTERY, look: RING, stand: 'lottery',
          moves: [
            { actor: 'priest1', hidden: false, to: [4, 0, 7], look: [6.5, 2, 6] },
            { actor: 'priest2', hidden: false, to: [7, 0, 9], look: [6.5, 2, 6] },
            { actor: 'priest3', hidden: false, to: [9, 0, 7], look: [6.5, 2, 6] },
          ],
        },
        {
          id: 'ring', title: 'עומדים מסביב', look: RING, stand: 'lottery',
          quote: q('Yoma 25a:4', YOMA, 'והכהנים מוקפין ועומדין'),
          moves: [
            { actor: 'priest1', to: [6.5, 0, 3.5], look: [6.5, 2, 6] },
            { actor: 'priest2', to: [8.7, 0, 7.2], look: [6.5, 2, 6] },
            { actor: 'priest3', to: [4.3, 0, 7.2], look: [6.5, 2, 6] },
          ],
        },
        {
          id: 'cap', title: 'הממונה מתחיל את הפיס', look: RING, stand: 'lottery',
          quote: q('Yoma 25a:4', YOMA, 'והממונה בא ונוטל מצנפת מראשו של אחד מהן, ויודעין שממנו פייס מתחיל.'),
          moves: [{ actor: 'appointed', hidden: false, to: [5.2, 0, 4.6], look: [6.5, 2, 3.5], pose: 'reach' }],
        },
      ],
    },
    {
      id: 'shema',
      title: 'קוראים את שמע',
      steps: [
        {
          id: 'arrive', title: 'הכהנים באים לקרוא את שמע', look: [6, 2.5, 5], stand: 'lottery',
          quote: q('Mishnah Tamid 4:3', 'משנה, מסכת תמיד ד, ג', 'וירדו ובאו להם ללשכת הגזית, לקרות את שמע.'),
          moves: [
            { actor: 'priest1', hidden: false, to: [4, 0, 5], look: [0, 2, -8] },
            { actor: 'priest2', hidden: false, to: [6.5, 0, 5], look: [0, 2, -8] },
            { actor: 'priest3', hidden: false, to: [9, 0, 5], look: [0, 2, -8] },
          ],
        },
        {
          id: 'read', title: 'קריאת שמע', look: [6, 2.5, 5], stand: 'lottery',
          quote: q('Mishnah Tamid 5:1', 'משנה, מסכת תמיד ה, א', 'אמר להם הממנה: ברכו ברכה אחת! והן ברכו, קראו עשרת הדברים, שמע, והיה אם־שמע, ויאמר.'),
          moves: [{ actor: 'appointed', hidden: false, to: [6.5, 0, 2], look: [6.5, 2, 5] }],
        },
        {
          id: 'bless', title: 'מברכים את העם', look: [6, 2.5, 5], stand: 'lottery',
          quote: q('Mishnah Tamid 5:1', 'משנה, מסכת תמיד ה, א', 'ברכו את העם שלש ברכות: אמת ויציב, ועבודה, וברכת כהנים.'),
          moves: [
            { actor: 'priest1', look: [6.5, 2, 12] },
            { actor: 'priest2', look: [6.5, 2, 12] },
            { actor: 'priest3', look: [6.5, 2, 12] },
          ],
        },
      ],
    },
  ],
  cards: {
    circle: {
      id: 'circle', title: 'חצי הגורן',
      quotes: [HALF_CIRCLE, q('Mishnah Sanhedrin 1:6', 'משנה, מסכת סנהדרין א, ו', 'סנהדרי גדולה היתה של שבעים ואחד')],
    },
    scribes: { id: 'scribes', title: 'סופרי הדינין', quotes: [SCRIBES] },
    students: { id: 'students', title: 'שורות התלמידים', quotes: [ROWS] },
    purpose: {
      id: 'purpose', title: 'מה נדון כאן',
      quotes: [
        q('Mishnah Sanhedrin 11:2', 'משנה, מסכת סנהדרין יא, ב', 'לבית דין הגדול שבלשכת הגזית, שממנו יוצאת תורה לכל ישראל'),
        q('Mishnah Middot 5:4', MIDDOT, 'ודנה את הכהנה. וכהן שנמצא בו פסול — לובש שחורים, ומתעטף שחורים, ויוצא והולך לו; ושלא נמצא בו פסול — לובש לבנים, ומתעטף לבנים, נכנס ומשמש עם אחיו הכהנים.'),
        q('Mishnah Middot 5:4', MIDDOT, 'ויום טוב היו עושים, שלא נמצא פסול בזרעו של אהרן הכהן.'),
      ],
    },
    lottery: { id: 'lottery', title: 'מקום הפיס', quotes: [LOTTERY] },
    doors: {
      id: 'doors', title: 'שני הפתחים',
      quotes: [
        q('Mishneh Torah, The Chosen Temple 5:17', 'רמב״ם, הלכות בית הבחירה ה, יז', 'לשכת הגזית שבה סנהדרי גדולה יושבת. וחציה היה קדש וחציה היה חל. ולה שני פתחים אחד לקדש ואחד לחל'),
      ],
    },
  },
  quiz: [
    {
      q: 'איך ישבה הסנהדרין?',
      options: ['כמו חצי גורן עגולה', 'בשורה ישרה אחת', 'בעיגול שלם וסגור'],
      answer: 0, quote: HALF_CIRCLE,
    },
    {
      q: 'כמה שורות של תלמידי חכמים ישבו לפניהם?',
      options: ['שתי שורות', 'שלוש שורות', 'שבע שורות'],
      answer: 1, quote: ROWS,
    },
    {
      q: 'מה כתבו סופרי הדינין?',
      options: ['את שמות התלמידים', 'את דברי המזכים ואת דברי המחייבים', 'את מספר הקרבנות'],
      answer: 1, quote: SCRIBES,
    },
  ],
}
