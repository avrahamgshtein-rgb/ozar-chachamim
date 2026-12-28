/**
 * The Heichal (round 32): the menorah, the stone before it, the table and the
 * golden altar, the parochet and the doorway, the two services of the morning,
 * the exchange of the showbread, the High Priest's bowing and four questions. Priests only, so the window is a view (`access: 'view'`).
 *
 * Pure data. Every sentence about the place is a source's own words, checked
 * against data/time-quest-temple-sources.json. In the comments, "source" marks
 * a measure or a place a text gives; "illustration" marks our own choice.
 *
 * Amot: +x north, +y up, +z east. The hall runs from the door (z = 0) to the
 * parochet (z = -40), 20 wide (Middot 4:7) and 40 high (Middot 4:6).
 */
import type { Actor, Flame, Prim, Quote, Service, TempleScene, Vec3 } from '../types'

const q = (src: string, ref: string, text: string): Quote => ({ text, ref, src })

const MIDDOT_3_8 = (t: string) => q('Mishnah Middot 3:8', 'משנה, מסכת מידות ג, ח', t)
const MIDDOT_4_1 = (t: string) => q('Mishnah Middot 4:1', 'משנה, מסכת מידות ד, א', t)
const MIDDOT_4_7 = (t: string) => q('Mishnah Middot 4:7', 'משנה, מסכת מידות ד, ז', t)
const TAMID = (mishnah: string, letter: string, t: string) => q(`Mishnah Tamid ${mishnah}`, `משנה, מסכת תמיד ${letter}`, t)
const KELIM_1_9 = (t: string) => q('Mishnah Kelim 1:9', 'משנה, מסכת כלים א, ט', t)
const YOMA_5_1 = (t: string) => q('Mishnah Yoma 5:1', 'משנה, מסכת יומא ה, א', t)
const BAVLI_33B = (t: string) => q('Yoma 33b:1', 'תלמוד בבלי, מסכת יומא לג ע״ב', t)
const EXODUS = (verse: string, letters: string, t: string) => q(`Exodus ${verse}`, `תורה, שמות ${letters}`, t)
const LEVITICUS_24_6 = (t: string) => q('Leviticus 24:6', 'תורה, ויקרא כד, ו', t)
const BEIT = (halacha: string, letters: string, t: string) =>
  q(`Mishneh Torah, The Chosen Temple ${halacha}`, `רמב״ם, הלכות בית הבחירה ${letters}`, t)
const TEMIDIN = (halacha: string, letters: string, t: string) =>
  q(`Mishneh Torah, Daily Offerings and Additional Offerings ${halacha}`, `רמב״ם, הלכות תמידין ומוספין ${letters}`, t)

/** An amah is six tefachim. */
const tef = (n: number) => n / 6

// ---------------------------------------------------------------- the menorah

/** Source (Yoma 33b): in the south, two and a half amot from the wall at x = -10. z is illustration inside the inner third (Rambam 3:17). */
export const MENORAH_AT: Vec3 = [-7.5, 0, -31]
/** Source (Rambam 3:10; Menachot 28b): 18 tefachim. */
export const MENORAH_HEIGHT = tef(18)
/**
 * Source (Rambam 3:10): the three knobs from which the branches leave fill the
 * 9th, 11th and 13th tefach from the floor. `dx` is illustration (tips half an
 * amah apart); the lowest pair reaches farthest.
 */
export const BRANCH_PAIRS = [
  { from: tef(8.5), dx: 1.5 },
  { from: tef(10.5), dx: 1.0 },
  { from: tef(12.5), dx: 0.5 },
]
/** Source (Rambam 3:12): the lamps stand in a row across the house, north to south. */
export const LAMP_X = [-1.5, -1, -0.5, 0, 0.5, 1, 1.5].map(d => MENORAH_AT[0] + d)

/**
 * A goblet. Source (Rambam 3:9): wide at the mouth, narrow at the base.
 * Mouth down, as in the drawing in the Rambam's own hand (the drawing is not in
 * the sources file): illustration on the owner's choice of that drawing.
 */
const goblet = (x: number, y: number, z: number): Prim => ({ k: 'cyl', at: [x, y - 0.045, z], r: 0.085, rTop: 0.035, h: 0.09, m: 'gold' })
/** A knob. Source (Rambam 3:9): a little long, like an egg. */
const knob = (x: number, y: number, z: number): Prim => ({ k: 'ball', at: [x, y, z], r: [0.085, 0.1, 0.085], m: 'gold' })
/** A flower. Source (Rambam 3:9): a kind of bowl with its lip turned out; drawn as a flat disc (approximate). */
const flower = (x: number, y: number, z: number): Prim => ({ k: 'ball', at: [x, y, z], r: [0.13, 0.035, 0.13], m: 'gold' })

/**
 * Source (Rambam 3:1-3:3, 3:10): 22 goblets, 11 knobs, 9 flowers; the stem's
 * tefach table; three legs. The straight diagonal branches follow the Rambam's
 * drawing (the owner's choice). Thicknesses, and where inside its tefach or
 * along its branch each ornament sits, are illustration.
 */
export function menorahPrims(): Prim[] {
  const [x, , z] = MENORAH_AT
  const out: Prim[] = [{ k: 'rod', a: [x, tef(2), z], b: [x, MENORAH_HEIGHT, z], r: 0.065, m: 'gold' }]
  // Three legs, one towards the east and two towards the west.
  for (const [lx, lz] of [[0, 0.5], [-0.43, -0.25], [0.43, -0.25]])
    out.push({ k: 'rod', a: [x, tef(2), z], b: [x + lx, 0.04, z + lz], r: 0.055, m: 'gold' })
  // 0-3 tefachim: the legs and the flower.
  out.push(flower(x, tef(2.6), z))
  // 6th tefach: a goblet, a knob and a flower.
  out.push(goblet(x, tef(5.2), z), knob(x, tef(5.55), z), flower(x, tef(5.9), z))
  // The top three tefachim: three goblets, a knob and a flower.
  out.push(goblet(x, tef(15.35), z), goblet(x, tef(15.9), z), goblet(x, tef(16.45), z), knob(x, tef(17.1), z), flower(x, tef(17.65), z))
  for (const { from, dx } of BRANCH_PAIRS) {
    out.push(knob(x, from, z))
    for (const side of [-1, 1]) {
      const tip: Vec3 = [x + side * dx, MENORAH_HEIGHT, z]
      out.push({ k: 'rod', a: [x, from, z], b: tip, r: 0.042, m: 'gold' })
      // On each branch: three goblets, a knob and a flower, in the upper part.
      const on = (t: number): Vec3 => [x + side * dx * t, from + (MENORAH_HEIGHT - from) * t, z]
      for (const t of [0.42, 0.55, 0.68]) out.push(goblet(...on(t)))
      out.push(knob(...on(0.81)), flower(...on(0.92)))
    }
  }
  // The seven lamps: little bowls on the stem and on the six tips.
  for (const lx of LAMP_X) out.push({ k: 'cyl', at: [lx, MENORAH_HEIGHT, z], r: 0.07, rTop: 0.14, h: 0.11, m: 'gold' })
  return out
}

/**
 * The seven flames. Two groups so a service can put some out: `menorah` stays
 * burning (the middle lamp, which Rambam 3:8 calls the western lamp, and one
 * beside it) and `menorah-out` is the five found out. Which lamp besides the
 * middle one stays is illustration: the Mishnah speaks of "two eastern lamps",
 * and in the Rambam's north-south row no lamp is further east than another.
 */
export function menorahFlames(): Flame[] {
  return LAMP_X.map((x, i): Flame => ({
    at: [x, MENORAH_HEIGHT + 0.24, MENORAH_AT[2]],
    size: 0.22,
    light: i === 1 || i === 3 || i === 5,
    group: i === 3 || i === 4 ? 'menorah' : 'menorah-out',
  }))
}

// ------------------------------------------------- the stone and its 3 steps

/**
 * Source (Tamid 3:9; Rambam 3:11): a stone before the menorah, with three
 * steps. Which side is "before" (here: the east, facing the whole row) and all
 * its measures are illustration.
 */
export function stonePrims(): Prim[] {
  const step = (i: number): Prim => ({ k: 'box', lo: [-8.6, 0, -29.45 - 0.5 * i], hi: [-6.4, 0.25 * (i + 1), -28.95 - 0.5 * i], m: 'stone' })
  return [step(0), step(1), step(2)]
}

/** The kuz left on the second step (Tamid 3:9), hidden until the service puts it there. Its shape is illustration. */
function kuzPrims(): Prim[] {
  const g = 'kuz?'
  return [
    { k: 'cyl', at: [-8.3, 0.5, -29.7], r: 0.15, rTop: 0.19, h: 0.26, m: 'gold', g },
    { k: 'cyl', at: [-8.3, 0.76, -29.7], r: 0.09, rTop: 0.12, h: 0.14, m: 'gold', g },
    { k: 'rod', a: [-8.12, 0.56, -29.7], b: [-8.18, 0.86, -29.7], r: 0.025, m: 'gold', g },
  ]
}

// ------------------------------------------------------------------ the table

/** Source: in the north, two and a half amot from the wall (Yoma 33b). z is illustration inside the inner third. */
export const TABLE = { lo: [7, 0, -32] as Vec3, hi: [8, 1.5, -30] as Vec3 }

/** Source (Exodus 25:23; Rambam 3:12): two amot by one, one and a half high, its length along the house. */
export function tablePrims(): Prim[] {
  const { lo, hi } = TABLE
  const out: Prim[] = [{ k: 'box', lo: [lo[0], hi[1] - 0.14, lo[2]], hi, m: 'gold' }]
  for (const x of [lo[0] + 0.08, hi[0] - 0.08])
    for (const z of [lo[2] + 0.1, hi[2] - 0.1]) out.push({ k: 'rod', a: [x, 0, z], b: [x, hi[1] - 0.14, z], r: 0.07, m: 'gold' })
  return out
}

/**
 * The bread and what holds it. Source (Leviticus 24:6): two stacks of six.
 * Source (Menachot 11:5): a loaf's length lies across the table and its ends
 * are turned up; each loaf is five tefachim wide, with two free tefachim
 * between the stacks. Source (Rambam 3:13-3:15): four supports of gold, two to
 * a stack; fourteen rods of gold to a stack, three between loaves and two under
 * the sixth; two bowls of frankincense beside the stacks. Thicknesses, heights
 * and where on the table the bowls stand are illustration.
 */
/** One stack of six loaves over `z0`, shifted north (+x) by `dx`, its group `g`. */
function loafStack(z0: number, dx: number, g: string): Prim[] {
  const out: Prim[] = []
  const top = TABLE.hi[1]
  const z1 = z0 + tef(5)
  for (let i = 0; i < 6; i++) {
    const y = top + i * 0.17
    out.push({ k: 'box', lo: [7.02 + dx, y, z0], hi: [7.98 + dx, y + 0.1, z1], m: 'bread', g })
    out.push({ k: 'box', lo: [7.02 + dx, y + 0.1, z0], hi: [7.1 + dx, y + 0.16, z1], m: 'bread', g })
    out.push({ k: 'box', lo: [7.9 + dx, y + 0.1, z0], hi: [7.98 + dx, y + 0.16, z1], m: 'bread', g })
  }
  return out
}

/** Where the two stacks stand along the table. */
const STACKS = [TABLE.lo[2], TABLE.hi[2] - tef(5)]

/**
 * The moment of the exchange (Menachot 11:7): these draw out the old bread
 * southwards while those lay the new from the north, a handbreadth overlapping.
 * Each stack is drawn half way; the offsets are illustration.
 */
export function slidingBreadPrims(): Prim[] {
  return STACKS.flatMap(z0 => [...loafStack(z0, -0.55, 'bread-slide?'), ...loafStack(z0 + 0.02, 0.55, 'bread-slide?')])
}

export function breadPrims(): Prim[] {
  const out: Prim[] = []
  const top = TABLE.hi[1]
  for (const z0 of STACKS) {
    const z1 = z0 + tef(5)
    out.push(...loafStack(z0, 0, 'bread'))
    for (let i = 0; i < 6; i++) {
      const y = top + i * 0.17
      // The rods under the next loaf: 3, 3, 3, 3, 2.
      if (i < 5) for (const x of i < 4 ? [7.2, 7.5, 7.8] : [7.3, 7.7])
        out.push({ k: 'rod', a: [x, y + 0.135, z0], b: [x, y + 0.135, z1], r: 0.033, m: 'gold' })
    }
    const zm = (z0 + z1) / 2
    for (const x of [6.95, 8.05]) out.push({ k: 'rod', a: [x, 0, zm], b: [x, top + 1.15, zm], r: 0.045, m: 'gold' })
  }
  for (const x of [7.28, 7.72]) out.push({ k: 'cyl', at: [x, top, -31], r: 0.08, rTop: 0.13, h: 0.11, m: 'gold' })
  return out
}

// ----------------------------------------------------------- the golden altar

/** Source (Yoma 33b; Rambam 3:17): in the middle, drawn a little outwards (east) of the table and the menorah. */
export const ALTAR_AT: Vec3 = [0, 0, -28.5]

/** Source (Exodus 30:2-3): an amah by an amah, two amot high, horns, gold, a crown around it. The horns' and crown's shapes are illustration. */
export function goldAltarPrims(): Prim[] {
  const [x, , z] = ALTAR_AT
  const out: Prim[] = [{ k: 'box', lo: [x - 0.5, 0, z - 0.5], hi: [x + 0.5, 2, z + 0.5], m: 'gold' }]
  for (const dx of [-0.43, 0.43])
    for (const dz of [-0.43, 0.43]) out.push({ k: 'cyl', at: [x + dx, 2, z + dz], r: 0.07, rTop: 0.02, h: 0.24, m: 'gold' })
  out.push(
    { k: 'box', lo: [x - 0.57, 1.82, z - 0.57], hi: [x + 0.57, 1.92, z + 0.57], m: 'gold' },
    // The coals the incense service heaps on top.
    { k: 'box', lo: [x - 0.32, 2, z - 0.32], hi: [x + 0.32, 2.07, z + 0.32], m: 'ember', g: 'coals?' },
  )
  return out
}

// ------------------------------------------- the hall, the parochet, the door

/**
 * Source: 20 wide, 40 long, walls 6 thick at the door (Middot 4:7), 40 high
 * (4:6), the doorway 10 by 20 with two leaves opening into its thickness and
 * two into the house (4:1), all gilded (4:1). The floor, the plinth, the
 * pilasters, the cornice, the beams and the daylight beyond are illustration.
 * Pilasters end at the cornice and the plinth, so no two lines cross.
 */
function hallPrims(): Prim[] {
  const out: Prim[] = [
    { k: 'box', lo: [-10.5, -0.5, -40.5], hi: [10.5, 0, 9], m: 'pave' },
    { k: 'box', lo: [-10.5, 40, -40.5], hi: [10.5, 40.5, 0], m: 'gold' },
  ]
  for (const s of [-1, 1]) {
    const bar = (a: number, b: number, y0: number, y1: number, z0: number, z1: number, m: Prim['m'] = 'gold'): Prim =>
      ({ k: 'box', lo: [Math.min(s * a, s * b), y0, z0], hi: [Math.max(s * a, s * b), y1, z1], m })
    out.push(bar(10, 10.5, 0, 40, -40, 0))
    out.push(bar(9.7, 10, 0, 0.8, -40, 0), bar(9.7, 10, 36, 36.8, -40, 0))
    for (const z of [-36, -24, -18, -12, -6]) out.push(bar(9.75, 10, 0.8, 36, z - 0.6, z + 0.6))
    // The east wall beside the doorway, gilded within.
    out.push(bar(5, 10.5, 0, 40, 0, 6, 'marble'))
    out.push(bar(5, 10, 0, 40, -0.15, 0))
    // An outer leaf folded into the wall's thickness, an inner leaf folded back inside.
    out.push(bar(4.82, 5, 0, 20, 0.2, 5.2))
    out.push(bar(5, 9.6, 0.8, 20, -0.35, -0.15))
  }
  out.push(
    { k: 'box', lo: [-5, 20, 0], hi: [5, 40, 6], m: 'marble' },
    { k: 'box', lo: [-5, 20, -0.15], hi: [5, 40, 0], m: 'gold' },
    { k: 'box', lo: [-7, 0, 9], hi: [7, 22, 9.2], m: 'plaster' },
  )
  for (const z of [-32, -24, -16, -8]) out.push({ k: 'box', lo: [-10, 39, z - 0.4], hi: [10, 40, z + 0.4], m: 'gold' })
  return out
}

/**
 * Source (Exodus 26:33; Yoma 5:1): the parochet between the Holy and the Holy of
 * Holies. The first view in Yoma 5:1 has two curtains an amah apart and Rabbi
 * Yose one; from the hall one sees the outer one, fastened back at the south.
 * Nothing is drawn beyond it (the window `devir` shows what is there) and
 * nothing is pictured on it. Its folds are illustration.
 */
function parochetPrims(): Prim[] {
  return [
    { k: 'drape', lo: [-10, 0, -40], hi: [10, 39, -39.7], m: 'curtain', loop: 'x-' },
    // Where the outer one is drawn back, the inner one is seen, an amah behind (Yoma 5:1).
    { k: 'box', lo: [-10, -0.5, -41.3], hi: [10, 0, -40], m: 'pave' },
    { k: 'drape', lo: [-10, 0, -41.3], hi: [10, 39, -41], m: 'curtain', loop: 'x+' },
  ]
}

/**
 * Source (Middot 3:8): a golden vine over the doorway, trained on poles, where
 * donors hung a leaf, a berry or a cluster. Its shape is illustration; it hangs
 * a little into the opening so that it is seen from inside the hall.
 */
function vinePrims(): Prim[] {
  const out: Prim[] = []
  const stem: Vec3[] = [[-5.2, 19, 6.2], [-3.4, 19.8, 6.3], [-1.7, 19.1, 6.2], [0, 19.9, 6.3], [1.7, 19.1, 6.2], [3.4, 19.8, 6.3], [5.2, 19, 6.2]]
  for (let i = 1; i < stem.length; i++) out.push({ k: 'rod', a: stem[i - 1], b: stem[i], r: 0.14, m: 'gold' })
  for (const [x, y] of [[-4.1, 18.4], [-2.4, 18.2], [-0.7, 18.4], [0.9, 18.2], [2.5, 18.5], [4.1, 18.3]]) {
    out.push({ k: 'rod', a: [x, y + 1.1, 6.2], b: [x, y, 6.2], r: 0.05, m: 'gold' })
    out.push({ k: 'ball', at: [x, y, 6.2], r: [0.26, 0.26, 0.2], m: 'gold' })
    out.push({ k: 'ball', at: [x, y - 0.34, 6.2], r: [0.17, 0.22, 0.15], m: 'gold' })
    out.push({ k: 'ball', at: [x + 0.5, y + 0.5, 6.2], r: [0.45, 0.2, 0.07], m: 'gold' })
  }
  return out
}

// ------------------------------------------------------ actors and services

/**
 * Two priests of the morning service, and eight of the exchange of the bread
 * (Menachot 11:7: four come in and four go before them). All wait behind the
 * middle of the hall, so that a walk fits a calm pace; a High Priest waits there
 * too for his bowing (Tamid 7:1).
 */
const OUT_A: Vec3 = [-2, 0, -9]
const OUT_B: Vec3 = [2, 0, -9]
const waiting = (id: string, x: number, z: number): Actor => ({ id, kind: 'priest', at: [x, 0, z], look: [x, 2, -30], hidden: true })
/** Who takes out the old bread (in the south, facing north), and who brings in the new (in the north, facing south). */
export const TAKING = ['take-1', 'take-2', 'take-3', 'take-4']
export const BRINGING = ['bring-1', 'bring-2', 'bring-3', 'bring-4']
const actors: Actor[] = [
  waiting('priest-a', OUT_A[0], OUT_A[2]),
  waiting('priest-b', OUT_B[0], OUT_B[2]),
  ...TAKING.map((id, i) => waiting(id, -3 + i * 0.5, -8 - i)),
  ...BRINGING.map((id, i) => waiting(id, 1.5 + i * 0.5, -8 - i)),
  { id: 'kohen', kind: 'high-priest', at: [0, 0, -8], look: [0, 2, -30], hidden: true },
]

const lamps: Vec3 = [-7.5, 2.6, -31]
const onStone: Vec3 = [-7.7, 0.75, -30.2]
const stoneFoot: Vec3 = [-7.5, 0, -28.5]

/** Tamid 3:6, 3:9, 6:1; Rambam, Temidin 3:12-13. */
const menorahService: Service = {
  id: 'menorah',
  title: 'הטבת הנרות',
  steps: [
    {
      id: 'enter', title: 'הכלים בידיים', stand: 'mid', look: [-4, 2.5, -20],
      quote: TAMID('3:6', 'ג, ו', 'מי שזכו בדשון מזבח הפנימי והמנורה, היו מקדימין, וארבעה כלים בידם: הטני והכוז, ושני מפתחות.'),
      moves: [
        { actor: 'priest-a', hidden: false, to: [-3.5, 0, -18], carry: 'kuz', pose: 'hold' },
        { actor: 'priest-b', hidden: false, to: [-1, 0, -17], carry: 'teni', pose: 'hold' },
      ],
    },
    {
      id: 'found', title: 'נר שכבה', stand: 'menorah', look: lamps,
      quote: TEMIDIN('3:12', 'ג, יב', 'כל נר שכבה מסיר הפתילה וכל השמן שבנר ומקנחו ונותן בו פתילה אחרת ושמן אחר במדה והוא חצי לוג.'),
      moves: [
        { actor: 'priest-a', via: [[-6.5, 0, -25]], to: stoneFoot, look: lamps, pose: 'hold', carry: 'kuz' },
        // The second priest goes out: this service follows the menorah only.
        { actor: 'priest-b', to: OUT_B, carry: 'none', pose: 'stand', hidden: true },
      ],
      fx: [{ k: 'flames', group: 'menorah-out', on: false }],
    },
    {
      id: 'stone', title: 'עולים על האבן', stand: 'menorah', look: lamps,
      quote: TAMID('3:9', 'ג, ט', 'ואבן היתה לפני המנורה, ובה שלש מעלות, שעליה הכהן עומד ומטיב את הנרות.'),
      moves: [{ actor: 'priest-a', to: onStone, look: lamps, pose: 'reach', carry: 'kuz' }],
    },
    {
      id: 'light', title: 'מנר לנר', stand: 'menorah', look: lamps,
      quote: TEMIDIN('3:13', 'ג, יג', 'אבל שאר הנרות כל נר שכבה מהן מדליקו מנר חברו'),
      moves: [{ actor: 'priest-a', pose: 'reach', look: lamps }],
      fx: [{ k: 'flames', group: 'menorah-out', on: true }],
    },
    {
      id: 'leave', title: 'הכוז נשאר על המעלה', stand: 'menorah', look: [-8.2, 0.8, -29.7],
      quote: TAMID('3:9', 'ג, ט', 'והניח את הכוז על מעלה שניה, ויצא.'),
      // The engine shows a group when the moves end, so he steps down here and
      // the walk out and back in is played by the next step.
      moves: [{ actor: 'priest-a', to: stoneFoot, carry: 'none', pose: 'stand' }],
      fx: [{ k: 'group', g: 'kuz?', on: true }],
    },
    {
      id: 'take', title: 'חוזרים אל הכוז', stand: 'menorah', look: [-7.6, 0, -28.8],
      quote: TAMID('6:1', 'ו, א', 'נטל את הכוז ממעלה שניה, והשתחוה, ויצא.'),
      moves: [{ actor: 'priest-a', via: [[-6.5, 0, -22], [-6.5, 0, -25]], to: stoneFoot, look: lamps, carry: 'kuz', pose: 'bow' }],
      fx: [{ k: 'group', g: 'kuz?', on: false }],
    },
  ],
}

const altarTop: Vec3 = [0, 2.3, -28.5]
const northOfAltar: Vec3 = [1.25, 0, -28.3]
const southOfAltar: Vec3 = [-1.25, 0, -28.3]

/** Tamid 6:2-6:3. */
const incenseService: Service = {
  id: 'incense',
  title: 'הקטרת הקטורת',
  steps: [
    {
      id: 'coals', title: 'הגחלים על המזבח', stand: 'altar', look: altarTop,
      quote: TAMID('6:2', 'ו, ב', 'מי שזכה במחתה, צבר את הגחלים על גבי המזבח, ורדדן בשולי המחתה, והשתחוה, ויצא.'),
      moves: [{ actor: 'priest-b', hidden: false, via: [[2.5, 0, -24]], to: northOfAltar, look: altarTop, carry: 'gold-pan', pose: 'reach' }],
      fx: [{ k: 'group', g: 'coals?', on: true }],
    },
    {
      id: 'careful', title: 'הוי זהיר', stand: 'altar', look: altarTop,
      quote: TAMID('6:3', 'ו, ג', 'ומלמדים אותו: הוי זהיר! שמא תתחיל לפניך, שלא תכוה.'),
      moves: [
        { actor: 'priest-b', via: [[2.5, 0, -24]], to: OUT_B, carry: 'none', pose: 'stand', hidden: true },
        { actor: 'priest-a', hidden: false, via: [[-2.5, 0, -24]], to: southOfAltar, look: altarTop, carry: 'spoon', pose: 'hold' },
      ],
    },
    {
      id: 'wait', title: 'מחכים לממונה', stand: 'altar', look: [-0.6, 2.4, -28.4],
      quote: TAMID('6:3', 'ו, ג', 'לא היה המקטיר מקטיר, עד שהממנה אומר לו: הקטר!'),
      moves: [{ actor: 'priest-a', pose: 'hold', look: altarTop }],
    },
    {
      id: 'offer', title: 'הקטורת עולה', stand: 'altar', look: [0, 3.5, -28.5],
      quote: TAMID('6:3', 'ו, ג', 'פרשו העם, והקטיר, והשתחוה, ויצא.'),
      moves: [{ actor: 'priest-a', pose: 'bow', look: altarTop, carry: 'none' }],
      fx: [{ k: 'smoke', at: [0, 2.15, -28.5], on: true }],
    },
  ],
}

const MENACHOT_11_7 = (t: string) => q('Mishnah Menachot 11:7', 'משנה, מסכת מנחות יא, ז', t)
const TAMID_7_1 = (t: string) => TAMID('7:1', 'ז, א', t)

/** Where the eight stand at the table: the two with the stacks by the stacks, the two with the bowls beyond them. */
const SPOTS_Z = [-31.9, -30.1, -33.5, -28.6]
const SOUTH_X = 5.9, NORTH_X = 9.15
const facing = (x: number, z: number): Vec3 => [x, 2, z]
const takeMoves = (move: (id: string, i: number) => Omit<Service['steps'][number]['moves'][number], 'actor'>) =>
  TAKING.map((actor, i) => ({ actor, ...move(actor, i) }))
const bringMoves = (move: (id: string, i: number) => Omit<Service['steps'][number]['moves'][number], 'actor'>) =>
  BRINGING.map((actor, i) => ({ actor, ...move(actor, i) }))
const tableLook: Vec3 = [7.5, 1.8, -30.8]
const held = (i: number) => i < 2 ? 'loaves' : 'bazach'

/** Menachot 11:7. */
const breadService: Service = {
  id: 'bread',
  title: 'החלפת לחם הפנים',
  steps: [
    {
      id: 'shabbat', title: 'בכל שבת', stand: 'bread-view', look: tableLook,
      quote: q('Leviticus 24:8', 'תורה, ויקרא כד, ח', 'ביום השבת ביום השבת יערכנו'),
      moves: [],
    },
    {
      id: 'enter', title: 'ארבעה נכנסים וארבעה לפניהם', stand: 'bread-view', look: tableLook,
      quote: MENACHOT_11_7('ארבעה כהנים נכנסין, שנים בידם שני סדרים, ושנים בידם שני בזכים. וארבעה מקדימין לפניהם, שנים לטול שני סדרים, ושנים לטול שני בזכים.'),
      moves: [
        ...takeMoves((_, i) => ({ hidden: false, via: [[SOUTH_X - 1.4, 0, -22]], to: [SOUTH_X, 0, SPOTS_Z[i]], look: facing(NORTH_X, SPOTS_Z[i]), carry: 'none', pose: 'stand' })),
        ...bringMoves((_, i) => ({ hidden: false, after: 4, via: [[NORTH_X, 0, -22]], to: [NORTH_X, 0, SPOTS_Z[i]], look: facing(SOUTH_X, SPOTS_Z[i]), carry: held(i), pose: 'hold' })),
      ],
    },
    {
      id: 'places', title: 'בצפון ובדרום', stand: 'bread-view', look: tableLook,
      quote: MENACHOT_11_7('המכניסים — עומדים בצפון, ופניהם לדרום. המוציאין — עומדים בדרום, ופניהם לצפון.'),
      moves: [
        ...takeMoves(() => ({ pose: 'stand' })),
        ...bringMoves(() => ({ pose: 'hold' })),
      ],
    },
    {
      id: 'slide', title: 'אלו מושכין ואלו מניחין', stand: 'bread-view', look: tableLook,
      quote: MENACHOT_11_7('אלו מושכין, ואלו מניחין, וטפחו של זה כנגד טפחו של זה'),
      moves: [
        ...takeMoves(() => ({ pose: 'reach' })),
        ...bringMoves(() => ({ pose: 'reach', carry: 'none' })),
      ],
      fx: [{ k: 'group', g: 'bread', on: false }, { k: 'group', g: 'bread-slide?', on: true }],
    },
    {
      id: 'always', title: 'לפני תמיד', stand: 'bread-view', look: tableLook,
      quote: EXODUS('25:30', 'כה, ל', 'ונתת על־השלחן לחם פנים לפני תמיד'),
      moves: [
        ...takeMoves((_, i) => ({ pose: 'hold', carry: held(i) })),
        ...bringMoves(() => ({ pose: 'stand' })),
      ],
      fx: [{ k: 'group', g: 'bread-slide?', on: false }, { k: 'group', g: 'bread', on: true }],
    },
    {
      id: 'leave', title: 'יוצאים', stand: 'bread-view', look: [1, 0.5, -17],
      quote: MENACHOT_11_7('יצאו ונתנו על השלחן של זהב שהיה באולם, הקטירו הבזכין, והחלות מתחלקות לכהנים.'),
      moves: [
        ...takeMoves((_, i) => ({ via: [[SOUTH_X - 1.4, 0, -22]], to: [-2.4 + i * 0.6, 0, -13 - i * 1.6], pose: 'stand' })),
        ...bringMoves((_, i) => ({ via: [[NORTH_X, 0, -22]], to: [1.6 + i * 0.6, 0, -13 - i * 1.6], pose: 'stand' })),
      ],
    },
  ],
}

/** Tamid 7:1: three hold him. The "parochet" of that Mishnah is the doorway's, so the quotes stop around it. */
const bowService: Service = {
  id: 'bow',
  title: 'כהן גדול נכנס להשתחוות',
  steps: [
    {
      id: 'hold', title: 'כהן גדול נכנס להשתחוות', stand: 'altar', look: [0, 0.4, -14],
      quote: TAMID_7_1('בזמן שכהן גדול נכנס להשתחוות, שלשה אוחזין בו: אחד בימינו, ואחד בשמאלו, ואחד באבנים טובות.'),
      // He faces west, so his right hand is north (+x); the third holds him by the stones, behind.
      moves: [
        { actor: 'kohen', hidden: false, to: [0, 0, -14], look: [0, 2, -30], pose: 'bow' },
        { actor: 'take-1', hidden: false, to: [1.4, 0, -13.8], look: [1.4, 2, -30], carry: 'none', pose: 'hold' },
        { actor: 'take-2', hidden: false, to: [-1.4, 0, -13.8], look: [-1.4, 2, -30], carry: 'none', pose: 'hold' },
        { actor: 'take-3', hidden: false, to: [0, 0, -12.5], look: [0, 2, -30], carry: 'none', pose: 'reach' },
      ],
    },
    {
      id: 'memune', title: 'אחריו נכנס הממונה', stand: 'altar', look: [0, 0.4, -14],
      quote: TAMID_7_1('נכנס, והשתחוה, ויצא'),
      // The High Priest goes out with the three, and then one ordinary priest comes in.
      moves: [
        { actor: 'kohen', to: [0, 0, -6], pose: 'stand', hidden: true },
        { actor: 'take-1', to: [1.4, 0, -6], pose: 'stand', hidden: true },
        { actor: 'take-2', to: [-1.4, 0, -6], pose: 'stand', hidden: true },
        { actor: 'take-3', to: [0, 0, -6], pose: 'stand', hidden: true },
        { actor: 'priest-a', hidden: false, after: 3, to: [0, 0, -14], look: [0, 2, -30], carry: 'none', pose: 'bow' },
      ],
    },
    {
      id: 'brothers', title: 'אחיו הכהנים', stand: 'altar', look: [0, 0.4, -14],
      quote: TAMID_7_1('ונכנסו אחיו הכהנים, והשתחוו, ויצאו.'),
      moves: [
        { actor: 'priest-a', to: [0, 0, -6], pose: 'stand', hidden: true },
        ...BRINGING.map((actor, i) => ({ actor, hidden: false, to: [-3 + i * 2, 0, -14] as Vec3, look: [-3 + i * 2, 1, -30] as Vec3, carry: 'none' as const, pose: 'bow' as const })),
      ],
    },
  ],
}

// ------------------------------------------------------------------ the scene

export const HEICHAL: TempleScene = {
  id: 'heichal',
  title: 'ההיכל',
  blurb: 'המנורה, השלחן ומזבח הזהב.',
  access: 'view',
  roof: true,
  size: { lo: [-10, 0, -40], hi: [10, 40, 6] },
  eye: 2.5,
  entry: {
    id: 'entry', title: 'ההיכל',
    lead: 'הציור הוא איור לפי המקורות, ולא שחזור מדויק. אנחנו מביטים פנימה עם {guide}, ולא נכנסים.',
    quotes: [
      KELIM_1_9('ההיכל מקדש ממנו, שאין נכנס לשם שלא רחוץ ידים ורגלים.'),
      BEIT('1:6', 'א, ו', 'ומזבח לקטרת ומנורה ושלחן ושלשתן בתוך הקדש לפני קדש הקדשים'),
    ],
  },
  prims: [
    ...hallPrims(), ...parochetPrims(), ...vinePrims(),
    ...menorahPrims(), ...stonePrims(), ...kuzPrims(),
    ...tablePrims(), ...breadPrims(), ...slidingBreadPrims(), ...goldAltarPrims(),
  ],
  flames: menorahFlames(),
  stands: [
    { id: 'door', at: [0, 3], look: [0, 4, -30], label: 'הפתח', to: ['mid'] },
    { id: 'mid', at: [0, -14], look: [0, 3, -32], label: 'מבט אל ההיכל', to: ['door', 'altar', 'menorah', 'table', 'bread-view'] },
    { id: 'altar', at: [0, -22], look: [0, 2, -30], label: 'מבט אל מזבח הזהב', to: ['mid', 'menorah', 'table'] },
    { id: 'menorah', at: [-4, -27], look: [-7.5, 2, -31], label: 'מבט אל המנורה', to: ['mid', 'altar', 'table'] },
    { id: 'table', at: [4, -27], look: [7.5, 2, -31], label: 'מבט אל השלחן', to: ['mid', 'altar', 'menorah', 'bread-view'] },
    // A little raised, over the priests, so that both sides of the table are seen.
    { id: 'bread-view', at: [6.5, -22], look: [7.5, 1.8, -31], label: 'מבט אל השלחן, מלמעלה', to: ['mid', 'table'], lift: 3.5 },
  ],
  start: 'door',
  things: [
    { id: 'menorah', label: 'המנורה', at: [-7.5, 3.7, -31], card: 'menorah', stand: 'menorah' },
    { id: 'stone', label: 'האבן ומעלותיה', at: [-7.2, 0.8, -29.2], card: 'stone', stand: 'menorah' },
    { id: 'table', label: 'השלחן ולחם הפנים', at: [7.5, 2.9, -31], card: 'table', stand: 'table' },
    { id: 'altar', label: 'מזבח הזהב', at: [0, 2.5, -28.5], card: 'altar', stand: 'altar' },
    { id: 'parochet', label: 'הפרוכת', at: [0, 9, -39.6], card: 'parochet', stand: 'altar' },
    { id: 'daily', label: 'העבודה בכל יום', at: [3, 5, -24], card: 'daily', stand: 'mid' },
    // Seen from the middle of the hall: from the doorway itself it is too steep overhead.
    { id: 'door', label: 'פתח ההיכל וגפן הזהב', at: [0, 18.4, 5.9], card: 'door', stand: 'mid' },
    { id: 'walls', label: 'קירות הזהב', at: [-9.7, 9, -22], card: 'walls', stand: 'mid' },
  ],
  cards: {
    menorah: {
      id: 'menorah', title: 'המנורה',
      quotes: [
        EXODUS('25:31', 'כה, לא', 'ועשית מנרת זהב טהור מקשה תעשה המנורה'),
        BEIT('3:10', 'ג, י', 'גבה המנורה היה שמונה עשר טפח.'),
        BEIT('3:12', 'ג, יב', 'וכן נרות המנורה כנגד רחב הבית בין הצפון ובין הדרום'),
      ],
    },
    stone: {
      id: 'stone', title: 'האבן שלפני המנורה',
      quotes: [
        TAMID('3:9', 'ג, ט', 'ואבן היתה לפני המנורה, ובה שלש מעלות, שעליה הכהן עומד ומטיב את הנרות.'),
        BEIT('3:11', 'ג, יא', 'ומניח עליה כלי שמנה ומלקחיה ומחתותיה בשעת הטבה'),
      ],
    },
    table: {
      id: 'table', title: 'השלחן ולחם הפנים',
      quotes: [
        EXODUS('25:23', 'כה, כג', 'אמתים ארכו ואמה רחבו ואמה וחצי קמתו'),
        LEVITICUS_24_6('ושמת אותם שתים מערכות שש המערכת'),
        BEIT('3:14', 'ג, יד', 'ושני הבזיכין שמניחין בהן הלבונה על השלחן בצד המערכות'),
      ],
    },
    altar: {
      id: 'altar', title: 'מזבח הזהב',
      quotes: [
        EXODUS('30:2', 'ל, ב', 'אמה ארכו ואמה רחבו רבוע יהיה ואמתים קמתו ממנו קרנתיו'),
        EXODUS('30:3', 'ל, ג', 'וצפית אתו זהב טהור'),
        BEIT('3:17', 'ג, יז', 'והוא נתון בהיכל מכון בין הצפון לדרום משוך בין השלחן והמנורה לחוץ.'),
      ],
    },
    parochet: {
      id: 'parochet', title: 'הפרוכת',
      quotes: [
        EXODUS('26:33', 'כו, לג', 'והבדילה הפרכת לכם בין הקדש ובין קדש הקדשים'),
        YOMA_5_1('שתי הפרכות המבדילות בין הקדש ובין קדש הקדשים, וביניהן אמה.'),
        YOMA_5_1('החיצונה היתה פרופה מן הדרום, והפנימית מן הצפון.'),
        YOMA_5_1('רבי יוסי אומר: לא היתה שם אלא פרכת אחת בלבד'),
      ],
      go: { place: 'devir', label: 'להביט אל קודש הקודשים' },
    },
    daily: {
      id: 'daily', title: 'מה עושים בהיכל בכל יום',
      quotes: [
        TEMIDIN('6:1', 'ו, א', 'ואחר כך נכנסין להיכל שני כהנים. האחד שזכה בדשון המזבח הפנימי והשני שזכה בדשון המנורה'),
        TEMIDIN('3:12', 'ג, יב', 'כל נר שכבה מסיר הפתילה וכל השמן שבנר ומקנחו ונותן בו פתילה אחרת ושמן אחר במדה והוא חצי לוג.'),
        EXODUS('30:7', 'ל, ז', 'והקטיר עליו אהרן קטרת סמים בבקר בבקר בהיטיבו את־הנרת יקטירנה'),
      ],
    },
    door: {
      id: 'door', title: 'פתח ההיכל',
      quotes: [
        MIDDOT_4_1('פתחו של היכל גבהו עשרים אמה, ורחבו עשר אמות.'),
        MIDDOT_4_1('וארבע דלתות היו לו: שתים בפנים, ושתים בחוץ'),
        MIDDOT_3_8('גפן של זהב היתה עומדת על פתחו של היכל, ומדלה על גבי כלונסות.'),
      ],
    },
    walls: {
      id: 'walls', title: 'קירות הזהב',
      quotes: [
        MIDDOT_4_1('שכל הבית טוח בזהב, חוץ מאחר הדלתות.'),
        MIDDOT_4_7('מהמזרח למערב — מאה אמה: כתל האולם חמש, והאולם אחת עשרה, כתל ההיכל שש, ותוכו ארבעים אמה'),
      ],
    },
  },
  actors,
  services: [menorahService, incenseService, breadService, bowService],
  quiz: [
    {
      q: 'באיזה צד של ההיכל עמדה המנורה?',
      options: ['בצפון', 'בדרום', 'באמצע'],
      answer: 1,
      quote: BAVLI_33B('שלחן בצפון משוך מן הכותל שתי אמות ומחצה, ומנורה בדרום משוכה מן הכותל שתי אמות ומחצה.'),
    },
    {
      q: 'כמה מעלות היו באבן שלפני המנורה?',
      options: ['שלש', 'שתים', 'חמש'],
      answer: 0,
      quote: TAMID('3:9', 'ג, ט', 'ואבן היתה לפני המנורה, ובה שלש מעלות'),
    },
    {
      q: 'כמה חלות היו בכל מערכה על השלחן?',
      options: ['שתים', 'שתים עשרה', 'שש'],
      answer: 2,
      quote: LEVITICUS_24_6('ושמת אותם שתים מערכות שש המערכת'),
    },
    {
      q: 'במה היה טוח הבית?',
      options: ['בכסף', 'בנחשת', 'בזהב'],
      answer: 2,
      quote: MIDDOT_4_1('שכל הבית טוח בזהב, חוץ מאחר הדלתות.'),
    },
  ],
}
