/**
 * The Holy of Holies (round 36): the inner end of the Holy, the curtains, the
 * Holy of Holies and the High Priest. Priests only, and into the inner room only
 * the High Priest once a year, so the window is a view (`access: 'view'`).
 *
 * Pure data. Every sentence about the place is a source's own words, checked
 * against data/time-quest-temple-sources.json. In the comments, "source" marks
 * a measure or a place a text gives; "illustration" marks our own choice.
 *
 * Amot: +x north, +y up, +z east, the same frame as the Heichal (heichal.ts),
 * whose menorah, stone, table and golden altar are drawn here too. The Holy ends
 * at z = -40, an amah of "traksin" follows, and the Holy of Holies runs from
 * z = -41 to -61, twenty by twenty (Middot 4:7).
 *
 * Two states, by prim groups. The Second Temple (default): two curtains an amah
 * apart and the bare stone. The First Temple (groups ending '?'): an amah-thick
 * wall with one curtain, the Ark with its poles, the kaporet and the two
 * cherubim (Rambam, Beit HaBechira 4:1-2).
 */
import type { Actor, Flame, Prim, Quote, Service, TempleCard, TempleScene, Vec3 } from '../types'
import { breadPrims, goldAltarPrims, menorahFlames, menorahPrims, stonePrims, tablePrims } from './heichal'

const q = (src: string, ref: string, text: string): Quote => ({ text, ref, src })

const YOMA_5_1 = (t: string) => q('Mishnah Yoma 5:1', 'משנה, מסכת יומא ה, א', t)
const YOMA_5_2 = (t: string) => q('Mishnah Yoma 5:2', 'משנה, מסכת יומא ה, ב', t)
const YOMA_7_4 = (t: string) => q('Mishnah Yoma 7:4', 'משנה, מסכת יומא ז, ד', t)
const YOMA_7_5 = (t: string) => q('Mishnah Yoma 7:5', 'משנה, מסכת יומא ז, ה', t)
const KELIM_1_9 = (t: string) => q('Mishnah Kelim 1:9', 'משנה, מסכת כלים א, ט', t)
const MIDDOT_4_7 = (t: string) => q('Mishnah Middot 4:7', 'משנה, מסכת מידות ד, ז', t)
const SHEKALIM_8_5 = (t: string) => q('Mishnah Shekalim 8:5', 'משנה, מסכת שקלים ח, ה', t)
const BAVLI = (src: string, ref: string, t: string) => q(src, `תלמוד בבלי, מסכת ${ref}`, t)
const EXODUS = (verse: string, letters: string, t: string) => q(`Exodus ${verse}`, `תורה, שמות ${letters}`, t)
const KIPPUR = (t: string) =>
  q('Mishneh Torah, Service on the Day of Atonement 4:1', 'רמב״ם, הלכות עבודת יום הכיפורים ד, א', t)
const LEVITICUS_16_4 = (t: string) => q('Leviticus 16:4', 'תורה, ויקרא טז, ד', t)
const BEIT = (halacha: string, letters: string, t: string) =>
  q(`Mishneh Torah, The Chosen Temple ${halacha}`, `רמב״ם, הלכות בית הבחירה ${letters}`, t)
const KELEI = (halacha: string, letters: string, t: string) =>
  q(`Mishneh Torah, Vessels of the Sanctuary and Those Who Serve Therein ${halacha}`, `רמב״ם, הלכות כלי המקדש ${letters}`, t)

// ------------------------------------------------------------------- measures

/** An etzba is a twenty-fourth of an amah; a tefach a sixth. */
const ETZBA = 1 / 24, TEFACH = 1 / 6

/** Source (Middot 4:7): the Holy ends, an amah of traksin, twenty amot of the Holy of Holies. */
export const HOLY_END = -40
export const HOH_START = -41
export const HOH_END = -61

/** Source (Shekalim 8:5): a tefach thick. Here thicker so that the folds can be seen (illustration). */
const CLOTH = 0.3
/** Source (Yoma 5:1): the two curtains are an amah apart. */
export const OUTER_Z: [number, number] = [HOLY_END, HOLY_END + CLOTH]
export const INNER_Z: [number, number] = [HOH_START - CLOTH, HOH_START]

/** Source (Shekalim 8:5): forty by twenty. Drawn to 39 so the rod shows under the ceiling (illustration). */
const CURTAIN_TOP = 39
/** How high the curtains are drawn in the view from above, so that the floor between them is seen (a drawing's device). */
export const CUT_HEIGHT = 9

/** Source (Yoma 5:2): the stone rose three fingers. Its width and length are illustration. */
export const STONE_Z = -56
export const SHETIYA: Extract<Prim, { k: 'box' }> = {
  k: 'box', lo: [-1.9, 0, STONE_Z - 1.4], hi: [1.9, 3 * ETZBA, STONE_Z + 1.4], m: 'marble',
}
const STONE_TOP = 3 * ETZBA

/** Source (Exodus 25:10): two and a half amot long, one and a half wide, one and a half high. */
export const ARK = { length: 2.5, width: 1.5, height: 1.5 }
/** Source (Exodus 25:17): the kaporet, two and a half by one and a half. Its thickness is illustration. */
export const KAPORET_THICK = TEFACH

// ------------------------------------------------------------------- the hall

function hallPrims(): Prim[] {
  const out: Prim[] = [
    { k: 'box', lo: [-10.5, -0.5, HOH_END - 0.5], hi: [10.5, 0, -9.5], m: 'pave' },
    // Under the floor, courses of stone and a quiet ground: where the walls are cut the picture reads as a sectioned model (illustration).
    ...[0, 1, 2].map((i): Prim => ({ k: 'box', lo: [-10.7 - i * 0.25, -1.7 - i * 1.2, HOH_END - 0.7 - i * 0.25], hi: [10.7 + i * 0.25, -0.5 - i * 1.2, -9.3 + i * 0.25], m: 'stone' })),
    { k: 'box', lo: [-50, -4.6, HOH_END - 30], hi: [30, -4.1, 20], m: 'log' },
    // The ceiling and its beams: a view from above opens them.
    { k: 'box', lo: [-10.5, 40, HOH_END - 0.5], hi: [10.5, 40.5, -10], m: 'gold', g: 'top' },
    ...[-56, -48, -34, -26, -18].map((z): Prim => ({ k: 'box', lo: [-10, 39, z - 0.4], hi: [10, 40, z + 0.4], m: 'gold', g: 'top' })),
    // The west wall of the Holy of Holies.
    { k: 'box', lo: [-10.5, 0, HOH_END - 0.5], hi: [10.5, 40, HOH_END], m: 'gold' },
    // The end of the hall drawn here (illustration): the Heichal goes on to the doorway.
    { k: 'box', lo: [-10.5, 0, -10], hi: [10.5, 40, -9.5], m: 'gold' },
  ]
  for (const s of [-1, 1]) {
    const g = s < 0 ? 'south' : undefined
    const bar = (a: number, b: number, y0: number, y1: number, z0: number, z1: number): Prim =>
      ({ k: 'box', lo: [Math.min(s * a, s * b), y0, z0], hi: [Math.max(s * a, s * b), y1, z1], m: 'gold', ...(g ? { g } : {}) })
    out.push(bar(10, 10.5, 0, 40, HOH_END, -10))
    out.push(bar(9.7, 10, 0, 0.8, HOH_END, -10), bar(9.7, 10, 36, 36.8, HOH_END, -10))
    for (const z of [-58, -50, -36, -24, -18]) out.push(bar(9.75, 10, 0.8, 36, z - 0.6, z + 0.6))
  }
  return out
}

// ------------------------------------------------------------- the two states

/**
 * One curtain of the Second Temple, drawn twice in the same place: whole (group
 * `second`), and cut low (group `short`) for the view from above. Every stand
 * cuts one of the two, so that only one is ever drawn.
 */
function curtain([z0, z1]: [number, number], loop: 'x-' | 'x+'): Prim[] {
  return [
    { k: 'drape', lo: [-10, 0, z0], hi: [10, CURTAIN_TOP, z1], m: 'curtain', loop, g: 'second' },
    { k: 'drape', lo: [-10, 0, z0], hi: [10, CUT_HEIGHT, z1], m: 'curtain', loop, g: 'short' },
  ]
}

/** Source (Yoma 5:1): the outer one is fastened back at the south, the inner at the north. */
export function curtainPrims(): Prim[] {
  return [...curtain(OUTER_Z, 'x-'), ...curtain(INNER_Z, 'x+')]
}

/** The stone, its west part of the room (Rambam 4:1: "במערבו"). */
export function stoneOfFoundation(): Prim[] {
  return [SHETIYA]
}

/**
 * The First Temple. Source (Rambam 4:2): a wall an amah thick and one curtain.
 * The doorway in it (ten by twenty, as the Heichal's door), and the curtain
 * hanging in it, are illustration.
 */
export function firstWallPrims(): Prim[] {
  const g = 'first?'
  const box = (x0: number, x1: number, y0: number, y1: number): Prim =>
    ({ k: 'box', lo: [x0, y0, HOH_START], hi: [x1, y1, HOLY_END], m: 'gold', g })
  return [
    box(-10, -5, 0, 40), box(5, 10, 0, 40), box(-5, 5, 20, 40),
    { k: 'drape', lo: [-5, 0, HOH_START + 0.35], hi: [5, 20, HOH_START + 0.65], m: 'curtain', g },
    // Source (I Kings 6:20): the inner room of Solomon was twenty amot high.
    { k: 'box', lo: [-10, 20, HOH_END], hi: [10, 20.5, HOH_START], m: 'gold', g },
  ]
}

/** Where a pole of the Ark stands: one at each short end of the Ark. */
export const POLE_X = [-ARK.length / 2 - 0.12, ARK.length / 2 + 0.12]
/** The poles reach this far east and west of the Ark's middle: a plain length that fits the room (illustration). */
export const POLE_HALF = 2

/**
 * The Ark. Source (Exodus 25:10-15): the measures, gold, a crown around, rings
 * and two poles that are not taken out. Source (Menachot 98b): the poles are on
 * the narrow ends; the Ark lies north to south and the poles run east to west.
 * The height of the poles,
 * their length and the rings' shape are illustration.
 */
export function arkPrims(): Prim[] {
  const g = 'first?'
  const half = ARK.length / 2, wide = ARK.width / 2
  const lo = STONE_TOP, hi = STONE_TOP + ARK.height
  const out: Prim[] = [{ k: 'box', lo: [-half, lo, STONE_Z - wide], hi: [half, hi, STONE_Z + wide], m: 'gold', g }]
  // The crown around the top.
  const rim = hi - 0.02
  for (const z of [STONE_Z - wide, STONE_Z + wide]) out.push({ k: 'rod', a: [-half, rim, z], b: [half, rim, z], r: 0.07, m: 'gold', g })
  for (const x of [-half, half]) out.push({ k: 'rod', a: [x, rim, STONE_Z - wide], b: [x, rim, STONE_Z + wide], r: 0.07, m: 'gold', g })
  const poleY = lo + 1.0
  for (const x of POLE_X) {
    for (const z of [STONE_Z - wide + 0.12, STONE_Z + wide - 0.12]) out.push({ k: 'ball', at: [x, poleY, z], r: 0.14, m: 'gold', g })
    out.push({ k: 'rod', a: [x, poleY, STONE_Z - POLE_HALF], b: [x, poleY, STONE_Z + POLE_HALF], r: 0.09, m: 'gold', g })
  }
  return out
}

/**
 * The kaporet and the two cherubim on its two ends, facing one another, their
 * wings spread upwards over it (Exodus 25:17-21). Their height (ten tefachim)
 * is illustration.
 */
export const CHERUB_HEIGHT = 10 * TEFACH
export function kaporetPrims(): Prim[] {
  const g = 'first?'
  const half = ARK.length / 2, wide = ARK.width / 2
  const y = STONE_TOP + ARK.height
  return [
    { k: 'box', lo: [-half, y, STONE_Z - wide], hi: [half, y + KAPORET_THICK, STONE_Z + wide], m: 'gold', g },
    { k: 'cherub', at: [-0.9, y + KAPORET_THICK, STONE_Z], h: CHERUB_HEIGHT, look: 'x+', m: 'gold', g },
    { k: 'cherub', at: [0.9, y + KAPORET_THICK, STONE_Z], h: CHERUB_HEIGHT, look: 'x-', m: 'gold', g },
  ]
}

/** The Second Temple's censer on the stone (Yoma 5:1) and the incense on it; hidden until the service brings them. Shapes are illustration. */
export const PAN_AT: Vec3 = [0, STONE_TOP, -55.2]
export function panPrims(): Prim[] {
  const [x, y, z] = PAN_AT
  return [
    { k: 'cyl', at: [x, y, z], r: 0.24, rTop: 0.34, h: 0.16, m: 'gold', g: 'pan?' },
    { k: 'cyl', at: [x, y + 0.16, z], r: 0.28, rTop: 0.24, h: 0.05, m: 'ember', g: 'pan?' },
    { k: 'rod', a: [x + 0.28, y + 0.1, z], b: [x + 1.0, y + 0.1, z], r: 0.035, m: 'gold', g: 'pan?' },
    { k: 'cyl', at: [x, y + 0.21, z], r: 0.2, rTop: 0.04, h: 0.14, m: 'ash', g: 'incense?' },
  ]
}

// ------------------------------------------------------------ lights of the room

/**
 * The menorah's seven flames (one of them lights), and two soft lights of
 * illustration, too small to be drawn, so that the child can see the Holy and the
 * Holy of Holies. There was no lamp in the inner room.
 */
function flames(): Flame[] {
  return [
    ...menorahFlames().map((f, i): Flame => ({ ...f, light: i === 3 })),
    { at: [0, 9, -52], size: 0.01, light: true },
    { at: [0, 14, -22], size: 0.01, light: true },
  ]
}

// ------------------------------------------------------------ the High Priest

const HP_AT: Vec3 = [0, 0, -24]
const HP_LOOK: Vec3 = [0, 2.5, -18]
const actors: Actor[] = [
  { id: 'hp', kind: 'high-priest', at: HP_AT, look: HP_LOOK },
  { id: 'linen', kind: 'high-priest-linen', at: HP_AT, look: HP_LOOK, hidden: true },
]

// ------------------------------------------------------------------- services

const toStone: Vec3 = [0, 0, -54]
const SMOKE_AT: Vec3[] = [[0, 0.5, -55.2], [-3.5, 1, -51], [3.5, 1, -51], [-3.5, 1, -58], [3.5, 1, -58]]
/** The outer opening is at the south end, the inner one at the north end. */
export const OPENING_X = 8.75
const BETWEEN = -40.5
const INSIDE = -42.3

const rooms: Service = {
  id: 'rooms',
  title: 'מה בין הקודש לקודש הקודשים',
  steps: [
    {
      id: 'holy', title: 'הקודש', stand: 'kodesh', look: [0, 4, -34], moves: [{ actor: 'hp', hidden: true }],
      quote: KELIM_1_9('ההיכל מקדש ממנו, שאין נכנס לשם שלא רחוץ ידים ורגלים.'),
    },
    {
      id: 'parochet', title: 'הפרוכת מבדילה', stand: 'kodesh', look: [0, 10, -40], moves: [],
      quote: EXODUS('26:33', 'כו, לג', 'והבדילה הפרכת לכם בין הקדש ובין קדש הקדשים'),
    },
    {
      id: 'two', title: 'בבית שני: שתי פרוכות', stand: 'between', look: [0, 0, -40.5], moves: [],
      quote: BEIT('4:2', 'ד, ב', 'עשו שתי פרוכות אחת מצד קדש הקדשים ואחת מצד הקדש וביניהן אמה כנגד עבי הכתל שהיה בראשון.'),
    },
    {
      id: 'who', title: 'קודש הקודשים: מי נכנס', stand: 'above', look: [0, 0, -46], moves: [],
      quote: KELIM_1_9('קדש הקדשים מקדש מהם, שאין נכנס לשם אלא כהן גדול ביום הכפורים בשעת העבודה.'),
    },
    {
      id: 'stone', title: 'בבית שני: אבן השתייה', stand: 'devir-view', look: [0, 1, STONE_Z], moves: [],
      quote: YOMA_5_2('משנטל הארון, אבן היתה שם מימות נביאים ראשונים, ושתיה היתה נקראת, גבוהה מן הארץ שלש אצבעות, ועליה היה נותן.'),
    },
    {
      id: 'first-wall', title: 'כך היה בבית ראשון: כותל', stand: 'side', look: [0, 8, -40.5], moves: [],
      quote: BEIT('4:2', 'ד, ב', 'בבית ראשון היה כתל מבדיל בין הקדש ובין קדש הקדשים עביו אמה.'),
      fx: [{ k: 'group', g: 'second', on: false }, { k: 'group', g: 'short', on: false }, { k: 'group', g: 'first?', on: true }],
    },
    {
      id: 'first-curtain', title: 'בבית ראשון: פרוכת אחת', stand: 'kodesh', look: [0, 9, -40], moves: [],
      quote: BEIT('4:2', 'ד, ב', 'אבל במקדש ראשון לא היתה שם אלא פרכת אחת בלבד'),
    },
    {
      id: 'first-ark', title: 'בבית ראשון: הארון על האבן', stand: 'devir-view', look: [0, 0.6, STONE_Z], moves: [],
      quote: BEIT('4:1', 'ד, א', 'אבן היתה בקדש הקדשים במערבו שעליה היה הארון מנח.'),
    },
    {
      id: 'first-size', title: 'בבית ראשון: מידות הארון', stand: 'devir-view', look: [0, 0.6, STONE_Z], moves: [],
      quote: EXODUS('25:10', 'כה, י', 'אמתים וחצי ארכו ואמה וחצי רחבו ואמה וחצי קמתו'),
    },
    {
      id: 'first-kaporet', title: 'בבית ראשון: הכפורת והכרובים', stand: 'devir-view', look: [0, 0.6, STONE_Z], moves: [],
      quote: EXODUS('25:20', 'כה, כ', 'והיו הכרבים פרשי כנפים למעלה סככים בכנפיהם על־הכפרת ופניהם איש אל־אחיו אל־הכפרת יהיו פני הכרבים'),
    },
    {
      id: 'first-poles', title: 'בבית ראשון: הבדים לא יסורו', stand: 'devir-view', look: [0, 0.6, STONE_Z], moves: [],
      quote: EXODUS('25:15', 'כה, טו', 'בטבעת הארן יהיו הבדים לא יסרו ממנו'),
    },
    {
      id: 'missing', title: 'בבית שני: הארון לא חזר', stand: 'devir-view', look: [0, 1.5, STONE_Z], moves: [],
      quote: BEIT('4:1', 'ד, א', 'ונגנז עמו מטה אהרן והצנצנת ושמן המשחה וכל אלו לא חזרו בבית שני'),
      fx: [{ k: 'group', g: 'first?', on: false }, { k: 'group', g: 'second', on: true }, { k: 'group', g: 'short', on: true }],
    },
  ],
}

const face: Vec3 = [0, 2.6, -18]
/** Turned away from the child, towards the west: the ephod hangs at his back. */
const back: Vec3 = [0, 2.6, -30]
const garmentStep = (id: string, title: string, look: Vec3, quote: Quote, moves: Service['steps'][number]['moves'] = []) =>
  ({ id, title, stand: 'priest-near', look, quote, moves })

/** Source (Yoma 7:5; Rambam, Klei HaMikdash 8-9; Exodus 28). The gold first, then the white of Yom Kippur. */
const garments: Service = {
  id: 'garments',
  title: 'בגדי כהן גדול',
  steps: [
    garmentStep('eight', 'שמונה בגדים', [0, 1.4, -24], YOMA_7_5('כהן גדול משמש בשמונה כלים, וההדיוט בארבעה: בכתנת ומכנסים ומצנפת ואבנט. מוסיף עליו כהן גדול: חשן ואפוד ומעיל וציץ.'), [{ actor: 'hp', hidden: false, look: face }, { actor: 'linen', hidden: true }]),
    garmentStep('choshen', 'החושן', [0, 2, -24], EXODUS('28:17', 'כח, יז', 'ומלאת בו מלאת אבן ארבעה טורים אבן')),
    garmentStep('ephod', 'האפוד, מאחוריו', [0, 1.4, -24], KELEI('9:9', 'ט, ט', 'האפוד רחבו כרחב גבו של אדם מכתף לכתף. וארכו מכנגד אצילי הידים מאחוריו עד הרגלים.'), [{ actor: 'hp', look: back }]),
    garmentStep('robe', 'המעיל: פעמונים ורמונים', [0, 1.4, -24], EXODUS('28:34', 'כח, לד', 'פעמן זהב ורמון פעמן זהב ורמון על־שולי המעיל סביב'), [{ actor: 'hp', look: face }]),
    garmentStep('tzitz', 'הציץ', [0, 2.7, -24], KELEI('9:1', 'ט, א', 'עושה טס של זהב רחב שתי אצבעות ומקיף מאזן לאזן')),
    garmentStep('white', 'בגדי לבן', [0, 1.4, -24], KELEI('8:3', 'ח, ג', 'בגדי לבן הם ארבעה כלים שמשמש בהן כהן גדול ביום הכפורים. כתנת. ומכנסים. ואבנט. ומצנפת.'), [{ actor: 'hp', hidden: true }, { actor: 'linen', hidden: false, look: face }]),
    garmentStep('linen', 'פשתן בלבד', [0, 1.4, -24], LEVITICUS_16_4('כתנת־בד קדש ילבש ומכנסי־בד יהיו על־בשרו ובאבנט בד יחגר ובמצנפת בד יצנף')),
  ],
}

/**
 * Source (Yoma 5:1, 7:4). Watched from the side, so that both rooms and the two curtains are in the picture; from above
 * while he is between the curtains, and from within the cut wall while he is in the inner room, so that he is never hidden.
 */
const kippur: Service = {
  id: 'kippur',
  title: 'כהן גדול ביום הכיפורים: הקטורת',
  steps: [
    {
      id: 'take', title: 'המחתה והכף', stand: 'priest-near', look: [0, 1.1, -24],
      quote: YOMA_5_1('נטל את המחתה בימינו ואת הכף בשמאלו.'),
      moves: [
        { actor: 'hp', hidden: true },
        { actor: 'linen', hidden: false, look: face, pose: 'hold', carry: 'pan-spoon' },
      ],
    },
    {
      id: 'walk', title: 'מהלך בהיכל', stand: 'side', look: [-5, 3, -38],
      quote: YOMA_5_1('היה מהלך בהיכל, עד שמגיע לבין שתי הפרכות המבדילות בין הקדש ובין קדש הקדשים, וביניהן אמה.'),
      moves: [{ actor: 'linen', via: [[-3, 0, -28], [-OPENING_X, 0, -35]], to: [-OPENING_X, 0, -38.6] }],
    },
    {
      id: 'opening', title: 'דרך הפתח שבדרום', stand: 'between', look: [-4, 0, -40.5],
      quote: YOMA_5_1('החיצונה היתה פרופה מן הדרום, והפנימית מן הצפון.'),
      moves: [{ actor: 'linen', to: [-OPENING_X, 0, BETWEEN] }],
    },
    {
      id: 'north', title: 'בין שתי הפרוכות', stand: 'between', look: [0, 0, -40.5],
      quote: YOMA_5_1('מהלך ביניהן, עד שמגיע לצפון.'),
      moves: [{ actor: 'linen', to: [OPENING_X, 0, BETWEEN] }],
    },
    {
      id: 'south', title: 'פונה לדרום', stand: 'devir-view', look: [4, 2, -44],
      quote: YOMA_5_1('הגיע לצפון, הופך פניו לדרום, מהלך לשמאלו עם הפרכת, עד שהוא מגיע לארון.'),
      moves: [{ actor: 'linen', after: 3.5, via: [[OPENING_X, 0, INSIDE], [0, 0, INSIDE]], to: [0, 0, -46.5] }],
    },
    {
      id: 'ark', title: 'מקום הארון', stand: 'devir-view', look: [0, 1.5, STONE_Z],
      quote: BAVLI('Yoma 52b:16', 'יומא נב ע״ב', 'לעולם במקדש שני, ומאי ״הגיע לארון״ — מקום ארון.'),
      moves: [{ actor: 'linen', after: 1, to: toStone, look: [0, 1, -60], pose: 'hold' }],
    },
    {
      id: 'pan', title: 'המחתה על האבן', stand: 'devir-view', look: [0, 1.5, STONE_Z],
      quote: KIPPUR('הגיע לארון נותן המחתה בין שני הבדים ובבית שני שלא היה ארון היה מניחה על אבן השתיה.'),
      moves: [{ actor: 'linen', pose: 'reach', carry: 'left-spoon', look: [0, 1, -60] }],
      fx: [{ k: 'group', g: 'pan?', on: true }],
    },
    {
      id: 'smoke', title: 'הבית מתמלא עשן', stand: 'devir-view', look: [0, 2, STONE_Z],
      quote: YOMA_5_1('צבר את הקטרת על גבי גחלים, ונתמלא כל הבית כלו עשן.'),
      moves: [{ actor: 'linen', pose: 'reach', carry: 'none', look: [0, 1, -60] }],
      fx: [
        { k: 'group', g: 'incense?', on: true },
        ...SMOKE_AT.map(at => ({ k: 'smoke' as const, at, on: true })),
      ],
    },
    {
      id: 'out', title: 'יוצא כשפניו לקודש', stand: 'devir-view', look: [3, 2, -49],
      quote: KIPPUR('והוא מהלך אחורנית מעט מעט פניו לקדש ואחוריו להיכל עד שיצא מן הפרכת.'),
      moves: [{ actor: 'linen', pose: 'stand', back: true, via: [toStone, [0, 0, INSIDE], [OPENING_X, 0, INSIDE]], to: [OPENING_X, 0, BETWEEN] }],
    },
    {
      id: 'way', title: 'בדרך שנכנס בה', stand: 'between', look: [0, 0, -40.5],
      quote: YOMA_5_1('יצא ובא לו בדרך בית כניסתו'),
      moves: [{ actor: 'linen', after: 2.5, back: true, to: [-OPENING_X, 0, BETWEEN] }],
    },
    {
      id: 'prayer', title: 'תפלה קצרה', stand: 'side', look: [-5, 3, -36],
      quote: YOMA_5_1('ומתפלל תפלה קצרה בבית החיצון, ולא היה מאריך בתפלתו, שלא להבעית את ישראל.'),
      moves: [{ actor: 'linen', after: 2, back: true, via: [[-OPENING_X, 0, -38]], to: [-3, 0, -33], look: [-3, 2, -41], pose: 'hold' }],
    },
    {
      id: 'peace', title: 'בסוף היום', stand: 'kodesh', look: [0, 9, -40],
      quote: YOMA_7_4('ומלוין אותו עד ביתו. ויום טוב היה עושה לאוהביו בשעה שיצא בשלום מן הקדש.'),
      moves: [{ actor: 'linen', hidden: true }],
      fx: [
        { k: 'group', g: 'pan?', on: false }, { k: 'group', g: 'incense?', on: false },
        ...SMOKE_AT.map(at => ({ k: 'smoke' as const, at, on: false })),
      ],
    },
  ],
}

// ------------------------------------------------------------------- the cards

const cards: Record<string, TempleCard> = {
  holy: {
    id: 'holy', title: 'הקודש',
    quotes: [
      KELIM_1_9('ההיכל מקדש ממנו, שאין נכנס לשם שלא רחוץ ידים ורגלים.'),
      BEIT('1:6', 'א, ו', 'ומזבח לקטרת ומנורה ושלחן ושלשתן בתוך הקדש לפני קדש הקדשים'),
    ],
  },
  hoh: {
    id: 'hoh', title: 'קודש הקודשים',
    quotes: [
      KELIM_1_9('קדש הקדשים מקדש מהם, שאין נכנס לשם אלא כהן גדול ביום הכפורים בשעת העבודה.'),
      MIDDOT_4_7('אמה טרקסין, ועשרים אמה בית קדש הקדשים'),
    ],
  },
  parochet: {
    id: 'parochet', title: 'הפרוכות',
    quotes: [
      EXODUS('26:31', 'כו, לא', 'ועשית פרכת תכלת וארגמן ותולעת שני ושש משזר מעשה חשב יעשה אתה כרבים'),
      YOMA_5_1('שתי הפרכות המבדילות בין הקדש ובין קדש הקדשים, וביניהן אמה.'),
      YOMA_5_1('החיצונה היתה פרופה מן הדרום, והפנימית מן הצפון.'),
      SHEKALIM_8_5('רבן שמעון בן גמליאל אומר משום רבי שמעון בן הסגן: פרכת עביה טפח, ועל שבעים ושתים נימין נארגת, ועל כל נימא ונימא עשרים וארבעה חוטין; ארכה ארבעים אמה ורחבה עשרים אמה'),
      YOMA_5_1('רבי יוסי אומר: לא היתה שם אלא פרכת אחת בלבד'),
    ],
  },
  stone: {
    id: 'stone', title: 'אבן השתייה: מקום הארון',
    quotes: [
      YOMA_5_2('משנטל הארון, אבן היתה שם מימות נביאים ראשונים, ושתיה היתה נקראת, גבוהה מן הארץ שלש אצבעות, ועליה היה נותן.'),
      BAVLI('Yoma 52b:16', 'יומא נב ע״ב', 'לעולם במקדש שני, ומאי ״הגיע לארון״ — מקום ארון.'),
    ],
  },
  ark: {
    id: 'ark', title: 'הארון והכפורת בבית ראשון',
    lead: 'הכרובים הגדולים שעשה שלמה אינם מצוירים כאן.',
    quotes: [
      EXODUS('25:10', 'כה, י', 'אמתים וחצי ארכו ואמה וחצי רחבו ואמה וחצי קמתו'),
      EXODUS('25:13', 'כה, יג', 'ועשית בדי עצי שטים וצפית אתם זהב'),
      EXODUS('25:17', 'כה, יז', 'ועשית כפרת זהב טהור אמתים וחצי ארכה ואמה וחצי רחבה'),
      EXODUS('26:34', 'כו, לד', 'ונתת את־הכפרת על ארון העדת בקדש הקדשים'),
      q('I Kings 8:7', 'נביאים, מלכים א ח, ז', 'כי הכרובים פרשים כנפים אל־מקום הארון ויסכו הכרבים על־הארון ועל־בדיו מלמעלה'),
    ],
  },
  altar: {
    id: 'altar', title: 'מזבח הזהב',
    quotes: [
      EXODUS('30:6', 'ל, ו', 'ונתתה אתו לפני הפרכת'),
      BEIT('1:7', 'א, ז', 'המנורה בדרום משמאל הנכנס ושלחן מימין שעליו לחם הפנים. ושניהם בצד קדש הקדשים מבחוץ ומזבח הקטרת משוך מבין שניהם לחוץ.'),
    ],
  },
  kohen: {
    id: 'kohen', title: 'כהן גדול',
    quotes: [
      YOMA_7_5('כהן גדול משמש בשמונה כלים'),
      KELEI('8:2', 'ח, ב', 'בגדי זהב הן בגדי כהן גדול והם שמנה כלים.'),
      KELEI('8:3', 'ח, ג', 'בגדי לבן הם ארבעה כלים שמשמש בהן כהן גדול ביום הכפורים.'),
    ],
  },
}

// ------------------------------------------------------------------- the scene

export const DEVIR: TempleScene = {
  id: 'devir',
  title: 'קודש הקודשים',
  blurb: 'הפרוכת, מקום הארון והכפורת, ועבודת כהן גדול.',
  access: 'view',
  roof: true,
  size: { lo: [-34, 0, HOH_END], hi: [10, 40, -10] },
  eye: 2.5,
  entry: {
    id: 'entry', title: 'קודש הקודשים',
    lead: 'הציור הוא איור לפי המקורות, ולא שחזור מדויק. אנחנו מביטים פנימה עם {guide}, ולא נכנסים.',
    quotes: [KELIM_1_9('קדש הקדשים מקדש מהם, שאין נכנס לשם אלא כהן גדול ביום הכפורים בשעת העבודה.')],
  },
  prims: [
    ...hallPrims(), ...curtainPrims(),
    ...menorahPrims(), ...stonePrims(), ...tablePrims(), ...breadPrims(), ...goldAltarPrims(),
    ...stoneOfFoundation(), ...firstWallPrims(), ...arkPrims(), ...kaporetPrims(), ...panPrims(),
  ],
  flames: flames(),
  stands: [
    // Every stand but `above` cuts the low copy of the curtains; `above` cuts the whole one.
    { id: 'kodesh', at: [0, -13], look: [0, 9, -40], label: 'מבט אל הפרוכת', to: ['between', 'priest', 'priest-near', 'side', 'above', 'devir-view'], cut: ['short'] },
    { id: 'priest', at: [3.2, -17.5], look: [0, 1.2, -24], label: 'מבט אל כהן גדול', to: ['priest-near', 'kodesh', 'side', 'above', 'devir-view'], cut: ['short'] },
    // Close to the High Priest: the breastplate and the plate on his forehead are seen.
    { id: 'priest-near', at: [0.4, -18.8], look: [0, 1.4, -24], label: 'מקרוב אל הבגדים', to: ['priest', 'kodesh'], cut: ['short'] },
    { id: 'side', at: [-18, -36], look: [0, 2, -43], label: 'מבט מן הצד', to: ['between', 'kodesh', 'priest', 'above', 'devir-view'], lift: 6, cut: ['south', 'short'] },
    { id: 'above', at: [0, -15.5], look: [0, 0, -45], label: 'מבט מלמעלה', to: ['between', 'kodesh', 'priest', 'side', 'devir-view'], lift: 25, cut: ['top', 'second'] },
    // Along the gap from the south, high up: the High Priest is seen as he walks between the curtains.
    { id: 'between', at: [-19, -40.5], look: [0, 0, -40.5], label: 'מבט אל בין הפרוכות', to: ['kodesh', 'side', 'above'], lift: 17, cut: ['top', 'south', 'second'] },
    { id: 'devir-view', at: [-4.9, -51.7], look: [0, 0.6, STONE_Z], label: 'מקום הארון, מן הצד', to: ['kodesh', 'priest', 'side', 'above'], lift: 2, cut: ['south', 'short'] },
  ],
  start: 'kodesh',
  things: [
    { id: 'holy', label: 'הקודש', at: [-5.5, 6.5, -33], card: 'holy', stand: 'kodesh' },
    { id: 'parochet', label: 'הפרוכת', at: [3.5, 12, -39.6], card: 'parochet', stand: 'kodesh' },
    { id: 'altar', label: 'מזבח הזהב', at: [-2.4, 1.6, -28.5], card: 'altar', stand: 'priest' },
    { id: 'kohen', label: 'כהן גדול', at: [0, 4.7, -24], card: 'kohen', stand: 'priest' },
    { id: 'hoh', label: 'קודש הקודשים', at: [0, 8, -51], card: 'hoh', stand: 'side' },
    { id: 'stone', label: 'אבן השתייה', at: [1.4, 0.6, STONE_Z], card: 'stone', stand: 'devir-view' },
    { id: 'ark', label: 'כאן עמד הארון בבית ראשון', at: [-1.2, 3, STONE_Z], card: 'ark', stand: 'devir-view' },
  ],
  cards,
  actors,
  services: [rooms, garments, kippur],
  quiz: [
    {
      q: 'מה מבדיל בין הקודש ובין קודש הקודשים?',
      options: ['המנורה', 'הפרוכת', 'השלחן'],
      answer: 1,
      quote: EXODUS('26:33', 'כו, לג', 'והבדילה הפרכת לכם בין הקדש ובין קדש הקדשים'),
    },
    {
      q: 'מי נכנס לקודש הקודשים ומתי?',
      options: ['כל הכהנים בכל יום', 'הלויים בשבת', 'כהן גדול ביום הכיפורים'],
      answer: 2,
      quote: KELIM_1_9('קדש הקדשים מקדש מהם, שאין נכנס לשם אלא כהן גדול ביום הכפורים בשעת העבודה.'),
    },
    {
      q: 'כמה בגדים יש בבגדי הזהב של כהן גדול?',
      options: ['שמונה', 'ארבעה', 'שבעה'],
      answer: 0,
      quote: KELEI('8:2', 'ח, ב', 'בגדי זהב הן בגדי כהן גדול והם שמנה כלים.'),
    },
    {
      q: 'מה היה בקודש הקודשים בבית שני?',
      options: ['השלחן', 'אבן שנקראת שתיה', 'מנורה'],
      answer: 1,
      quote: YOMA_5_2('משנטל הארון, אבן היתה שם מימות נביאים ראשונים, ושתיה היתה נקראת'),
    },
    {
      q: 'מה היה מונח על הארון?',
      options: ['המנורה', 'הפרוכת', 'הכפורת'],
      answer: 2,
      quote: EXODUS('25:21', 'כה, כא', 'ונתת את־הכפרת על־הארן מלמעלה'),
    },
  ],
}

