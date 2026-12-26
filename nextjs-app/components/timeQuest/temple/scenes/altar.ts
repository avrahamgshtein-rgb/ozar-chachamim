/**
 * The altar court (round 32): the altar, its ramp, the laver, the Ulam's front,
 * the morning daily service and the priests' blessing. Pure data.
 *
 * Layout, from Middot 5:1-5:2 and 3:1-3:7. Axes: +x north, +y up, +z east.
 * East to west, 187 amot: the strip of Israel 11, the strip of the priests 11,
 * the altar 32, between the altar and the Ulam 22, the Heichal 100, behind it
 * 11. Here z = 0 is the Ulam's east face, so: between = z 0..22, altar =
 * z 22..54, priests' strip = z 54..65, Israel = z 65..76 (11 + 11 + 32 + 22 = 76,
 * and 187 - 76 = 111 is the Heichal building and the space behind it).
 * South to north, 135 amot (x -67.5..67.5): 62 are the ramp and the altar
 * (32 + 32, less the 2 amot the ramp rests on the altar's ledges), then 8 to the
 * rings, 24 of rings, 4 to the tables, 4 to the low pillars, 8 to the wall: 110.
 * The other 25 are "between the ramp and the wall, and the pillars' place"
 * (5:2) and the Mishnah does not divide them: 12.5 are given to each
 * (illustration). So the ramp's foot is x = -55 and the altar x = -25..7.
 *
 * Heights: the priests' floor is y = 0 and Israel's is y = -2.5 (2:6). The one
 * eye height is above y = 0, so from the strip of Israel the child sees over the
 * duchan.
 *
 * Illustration (not given by the sources read): the split of the 25 amot; the
 * walls' height and thickness; the width of the twelve steps (32); the size and
 * shape of the laver; the facade's gold band; the inside of the Ulam behind its
 * opening; the logs, ash and embers, and how much the fire grows when the logs
 * are added; where each priest stands and walks, what the priests of the
 * trumpets and the scarves look like; the bazach drawn as a cup.
 */
import type { Actor, Prim, Quote, Service, TempleScene, Vec3 } from '../types'

const q = (text: string, ref: string, src: string): Quote => ({ text, ref, src })
const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, m: Prim['m'], g?: string): Prim =>
  ({ k: 'box', lo: [x0, y0, z0], hi: [x1, y1, z1], m, ...(g ? { g } : {}) })

const middot = (mishnah: string, chapter: string, text: string) =>
  q(text, `משנה, מסכת מידות ${mishnah}`, `Mishnah Middot ${chapter}`)
const tamid = (mishnah: string, chapter: string, text: string) =>
  q(text, `משנה, מסכת תמיד ${mishnah}`, `Mishnah Tamid ${chapter}`)

/** The courtyard floors and walls. */
function court(): Prim[] {
  return [
    // The priests' strip and everything west of the duchan.
    box(-67.5, -0.5, -0.1, 67.5, 0, 62, 'pave'),
    // Israel's strip, 2.5 amot lower (2:6).
    box(-67.5, -3, 65, 67.5, -2.5, 76, 'pave'),
    // The step of an amah and the duchan's three half-amah steps (2:6).
    box(-67.5, -2.5, 64, 67.5, -1.5, 65, 'stone'),
    box(-67.5, -2.5, 63, 67.5, -1, 64, 'stone'),
    box(-67.5, -2.5, 62, 67.5, -0.5, 63, 'stone'),
    // Walls (height is illustration). The east gate is an opening.
    box(-69.5, -3, -5, -67.5, 22, 78, 'stone'),
    box(67.5, -3, -5, 69.5, 22, 78, 'stone'),
    box(-69.5, -3, 76, -6, 20, 78, 'stone'),
    box(6, -3, 76, 69.5, 20, 78, 'stone'),
    box(-6, 16, 76, 6, 20, 78, 'stone'),
  ]
}

/** The altar, tier by tier as Middot 3:1 builds it. Whitewashed (3:4). */
function altar(): Prim[] {
  return [
    // The foundation, up 1 (30x30 inside it), along all of the north and west,
    // and only one amah into the south and the east (3:1).
    box(-24, 0, 23, 6, 1, 53, 'plaster'),
    box(6, 0, 22, 7, 1, 54, 'plaster'),
    box(-25, 0, 22, 6, 1, 23, 'plaster'),
    box(-25, 0, 23, -24, 1, 24, 'plaster'),
    box(5, 0, 53, 6, 1, 54, 'plaster'),
    // Up 5 and in 1: the surround (30x30), then up 3 (28x28).
    box(-24, 1, 23, 6, 6, 53, 'plaster'),
    box(-23, 6, 24, 5, 9, 52, 'plaster'),
    // The four horns, an amah each.
    box(-23, 9, 24, -22, 10, 25, 'plaster'),
    box(4, 9, 24, 5, 10, 25, 'plaster'),
    box(-23, 9, 51, -22, 10, 52, 'plaster'),
    box(4, 9, 51, 5, 10, 52, 'plaster'),
  ]
}

/** The ramp south of the altar, 32 long and 16 wide (3:3), one smooth slope. */
export const RAMP = { foot: -55, top: -23, z0: 30, z1: 46, height: 9 }
export const rampY = (x: number) => (RAMP.height * (x - RAMP.foot)) / (RAMP.top - RAMP.foot)
function ramp(): Prim[] {
  // one smooth slope: the altar is not gone up by steps (Exodus 20:22)
  return [{ k: 'slope', lo: [RAMP.foot, 0, RAMP.z0], hi: [RAMP.top, RAMP.height, RAMP.z1], m: 'plaster', up: 'x+' }]
}

/** Twelve steps of half an amah (3:6): treads 1,1,3 three times and then 1,1,4, after one flat amah by the altar. */
export const STEP_EDGES = [21, 20, 19, 16, 15, 14, 11, 10, 9, 6, 5, 4]
function steps(): Prim[] {
  return STEP_EDGES.map((z, i) => box(-16, i * 0.5, 0, 16, (i + 1) * 0.5, z, 'marble'))
}

/** The Ulam's front: 100 wide and 100 high (4:6-4:7), its opening 20 by 40 (3:7) above the six amot of steps. */
function facade(): Prim[] {
  const out: Prim[] = [
    box(-50, 0, -5, -10, 100, 0, 'marble'),
    box(10, 0, -5, 50, 100, 0, 'marble'),
    box(-10, 46, -5, 10, 100, 0, 'marble'),
    box(-10, 0, -5, 10, 6, 0, 'marble'),
  ]
  // Five beams of wood over the opening, each an amah wider each side, a course of stone between (3:7).
  for (let i = 0; i < 5; i++) out.push(box(-11 - i, 46 + 2 * i, 0, 11 + i, 47 + 2 * i, 0.5, 'cedar'))
  out.push(box(-16, 56, 0, 16, 57, 0.3, 'gold'))
  // Inside the Ulam, dim, and the Heichal's doorway beyond it (10 by 20, Middot 4:1).
  out.push(
    box(-12, 5.5, -16, 12, 6, -5, 'marble'),
    box(-12, 6, -16, -11, 46, -5, 'stone'),
    box(11, 6, -16, 12, 46, -5, 'stone'),
    box(-12, 6, -22, -5, 46, -16, 'gold'),
    box(5, 6, -22, 12, 46, -16, 'gold'),
    box(-5, 26, -22, 5, 46, -16, 'gold'),
    box(-5, 6, -22, 5, 26, -21, 'dark'),
  )
  return out
}

/** The laver, between the Ulam and the altar and towards the south (3:6), with twelve spouts (Rambam). */
export const LAVER: Vec3 = [-24, 0, 14]
function laver(): Prim[] {
  const [x, , z] = LAVER
  const out: Prim[] = [
    { k: 'cyl', at: [x, 0, z], r: 1.2, h: 0.3, m: 'bronze' },
    { k: 'cyl', at: [x, 0.3, z], r: 0.6, h: 1, m: 'bronze' },
    { k: 'cyl', at: [x, 1.3, z], r: 1.4, rTop: 2, h: 1.2, m: 'bronze' },
    { k: 'cyl', at: [x, 2.45, z], r: 1.85, h: 0.1, m: 'water' },
  ]
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6
    const at = (r: number, y: number): Vec3 => [x + r * Math.cos(a), y, z + r * Math.sin(a)]
    out.push({ k: 'rod', a: at(1.55, 1.7), b: at(2.25, 1.55), r: 0.09, m: 'bronze' })
  }
  return out
}

/** North of the altar: marble tables and eight low pillars with cedar tops (3:5). Plain geometry only. */
function north(): Prim[] {
  const out: Prim[] = []
  for (let i = 0; i < 8; i++) {
    const x = i < 4 ? 50 : 56
    const z = 28 + (i % 4) * 7
    out.push({ k: 'cyl', at: [x, 0, z], r: 0.7, h: 2.5, m: 'stone' })
    out.push(box(x - 1, 2.5, z - 1, x + 1, 3, z + 1, 'cedar'))
  }
  for (let i = 0; i < 4; i++) out.push(box(42, 0, 28 + i * 7 - 1.5, 44, 1.5, 28 + i * 7 + 1.5, 'marble'))
  return out
}

/**
 * The pyre: the great arrangement eastward, the small one by the southwest corner,
 * four amot north (2:4-2:5). It burns from the start and never goes out
 * (Leviticus 6:6). Group 'more?' is the logs the service adds on top.
 */
function pyre(): Prim[] {
  const out: Prim[] = []
  const log = (x: number, y: number, z0: number, z1: number) =>
    out.push({ k: 'rod', a: [x, y, z0], b: [x, y, z1], r: 0.45, m: 'log' })
  // All the logs lie east to west, so that nothing crosses.
  ;[7, 5, 3].forEach((count, layer) => {
    for (let i = 0; i < count; i++) log(-9 + (i - (count - 1) / 2) * 1.0, 9.45 + layer * 0.8, 39.5, 47)
  })
  ;[3, 2].forEach((count, layer) => {
    for (let i = 0; i < count; i++) log(-17 + (i - (count - 1) / 2) * 1.0, 9.45 + layer * 0.8, 26.5, 30)
  })
  for (const x of [-9.5, -8.5]) out.push({ k: 'rod', a: [x, 11.85, 39.5], b: [x, 11.85, 47], r: 0.45, m: 'log', g: 'more?' })
  return out
}

/** The ash heap in the middle of the altar and the coals that stay (2:2); always there. */
function ash(): Prim[] {
  const out: Prim[] = [{ k: 'ball', at: [-9, 9, 37], r: [2.5, 1.4, 2], m: 'ash' }]
  for (let i = 0; i < 6; i++) out.push(box(-12 + i * 1.1, 9, 41 + (i % 3) * 1.6, -11.4 + i * 1.1, 9.25, 41.6 + (i % 3) * 1.6, 'ember'))
  return out
}

const PRIEST_IDS = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8', 'p9', 'p10', 'p11'] as const
const priest = (id: (typeof PRIEST_IDS)[number], at: Vec3, rest: Partial<Actor> = {}): Actor =>
  ({ id, kind: 'priest', at, look: [at[0], at[1], at[2] - 10], ...rest })
const levite = (id: string, x: number, carry: Actor['carry']): Actor =>
  ({ id, kind: 'levite', at: [x, -1, 63.5], look: [x, -1, 40], pose: 'stand', carry })

const actors: Actor[] = [
  // p1: the one who won the lifting of the ashes, with the silver pan.
  priest('p1', [-57, 0, 36], { carry: 'pan' }),
  priest('p2', [-60, 0, 36], { carry: 'log', hidden: true }),
  priest('p3', [-60, 0, 40], { carry: 'log', hidden: true }),
  priest('p4', [60, 0, 6], { hidden: true }),
  priest('p5', [12, 0, 24], { hidden: true }),
  priest('p6', [20, 0, 42], { carry: 'cup', hidden: true }),
  priest('p7', [12, 0, 25]),
  priest('p8', [10, 0, 23], { hidden: true }),
  priest('p9', [10, 0, 61.5], { carry: 'trumpet', hidden: true }),
  priest('p10', [26, 0, 61.5], { carry: 'trumpet', hidden: true }),
  // p11: the one who won the taking of the limbs from the ramp up to the altar (a lottery of its own).
  priest('p11', [-57, 0, 38], { hidden: true }),
  levite('l1', 12, 'harp'),
  levite('l2', 18, 'cymbal'),
  levite('l3', 24, 'harp'),
  { id: 'lamb', kind: 'lamb', at: [60, 0, 9], look: [0, 0, 40], hidden: true },
]

/** A place on the Ulam's steps: the third landing (y = 3) faces east. */
const stepSpot = (x: number): Vec3 => [x, 3, 12.5]
const climb = (x: number): Vec3[] => [[12, 0, 21.5], [x, 0, 21.5], [x, 1.5, 19]]
const east = (p: Vec3): Vec3 => [p[0], p[1], 40]
const BLESSERS: Array<[string, number]> = [['p4', -6], ['p5', -3], ['p6', 0], ['p7', 3], ['p8', 6]]
const RAMP_SPOT = (x: number, z: number): Vec3 => [x, rampY(x), z]

const morning: Service = {
  id: 'tamid',
  title: 'תמיד של שחר',
  steps: [
    {
      id: 'ashes', title: 'תרומת הדשן', stand: 'top', look: [-14, 9.5, 40],
      quote: tamid('א, ד', '1:4', 'נטל מחתת הכסף ועלה לראש המזבח, ופנה את הגחלים הילך והילך, חתה מן המאכלות הפנימיות, וירד.'),
      moves: [{ actor: 'p1', via: [[-55, 0, 38], [-23, 9, 38], [-22, 9, 33], [-23, 9, 40], [-55, 0, 40], [-57, 0, 50]], to: [-42, 0, 50], pose: 'hold', carry: 'pan' }],
    },
    {
      id: 'logs', title: 'העצים על המזבח', stand: 'top', look: [-14, 9.5, 40],
      quote: tamid('ב, ג', '2:3', 'החלו מעלין בגזרין, לסדר אש המערכה.'),
      moves: [
        { actor: 'p2', hidden: false, via: [[-55, 0, 35], [-23, 9, 35]], to: [-18, 9, 34], pose: 'hold', carry: 'log', look: [-9, 9, 40] },
        { actor: 'p3', hidden: false, via: [[-55, 0, 41], [-23, 9, 41]], to: [-18, 9, 44], pose: 'hold', carry: 'log', look: [-9, 9, 40] },
      ],
      fx: [{ k: 'group', g: 'more?', on: true }],
    },
    {
      id: 'fire', title: 'מציתים את המערכות', stand: 'top', look: [-14, 9.5, 40],
      quote: tamid('ב, ה', '2:5', 'הציתו שתי המערכות באש, וירדו ובאו להם ללשכת הגזית.'),
      moves: [
        { actor: 'p2', pose: 'reach', carry: 'torch', look: [-9, 9, 42] },
        { actor: 'p3', pose: 'reach', carry: 'torch', look: [-9, 9, 42] },
      ],
      fx: [{ k: 'flames', group: 'more', on: true }],
    },
    {
      id: 'barkai', title: 'ברקאי', stand: 'north', look: [2, 4, 58],
      quote: tamid('ג, ב', '3:2', 'הרואה אומר: ברקאי! מתיא בן שמואל אומר: האיר פני כל המזרח!'),
      moves: [
        { actor: 'p2', via: [[-23, 9, 35], [-55, 0, 35]], to: [-62, 0, 28], pose: 'stand', carry: 'none', hidden: true },
        { actor: 'p3', via: [[-23, 9, 41], [-55, 0, 41]], to: [-62, 0, 26], pose: 'stand', carry: 'none', hidden: true },
        { actor: 'p5', hidden: false, via: [[12, 0, 57]], to: [2, 0, 57], pose: 'reach', look: [2, 20, 90] },
      ],
    },
    {
      id: 'lamb', title: 'משקים את הטלה', stand: 'north', look: [24, 1, 40],
      quote: tamid('ג, ד', '3:4', 'השקו את התמיד בכוס של זהב.'),
      moves: [
        { actor: 'p4', hidden: false, via: [[50, 0, 16]], to: [24, 0, 38], pose: 'stand', look: [24, 0, 41] },
        { actor: 'lamb', hidden: false, via: [[50, 0, 18]], to: [24, 0, 41], look: [20, 0, 42] },
        { actor: 'p6', hidden: false, to: [21.5, 0, 42], pose: 'kneel', carry: 'cup', look: [24, 0, 41] },
        { actor: 'p5', pose: 'stand', to: [18, 0, 54] },
      ],
    },
    {
      id: 'trays', title: 'מניחים על הכבש', stand: 'ramp', look: [-46, 2, 33],
      quote: tamid('ד, ג', '4:3', 'הלכו ונתנום מחצי הכבש ולמטה במערבו, ומלחום.'),
      moves: [
        { actor: 'lamb', hidden: true },
        { actor: 'p4', hidden: true },
        { actor: 'p6', hidden: true, pose: 'stand', carry: 'none' },
        { actor: 'p1', via: [[-57, 0, 50], [-57, 0, 32], [-55, 0, 32]], to: RAMP_SPOT(-50, 32), pose: 'hold', carry: 'none', look: [-30, 4, 32] },
        { actor: 'p2', hidden: false, via: [[-55, 0, 32]], to: RAMP_SPOT(-46, 32), pose: 'hold', carry: 'none', look: [-30, 5, 32] },
        { actor: 'p3', hidden: false, via: [[-55, 0, 32]], to: RAMP_SPOT(-42, 32), pose: 'hold', carry: 'none', look: [-30, 6, 32] },
      ],
    },
    {
      id: 'incense', title: 'שעת הקטורת', stand: 'steps', look: [2, 10, 4],
      quote: tamid('ו, ג', '6:3', 'פרשו העם, והקטיר, והשתחוה, ויצא.'),
      moves: [
        { actor: 'p8', hidden: false, via: [[7.5, 0, 21.5], [4, 0, 21.5], [4, 1.5, 19], [4, 3, 14], [4, 4.5, 9], [4, 6, 3]], to: [2, 6, -9], pose: 'hold', carry: 'spoon' },
        { actor: 'p5', to: [18, 0, 56], pose: 'stand', look: [0, 6, 0] },
        { actor: 'p7', to: [24, 0, 52], pose: 'stand', look: [0, 6, 0] },
      ],
    },
    // The order here is the Rambam's (Temidin 6:5): the limbs go up from the ramp, and after that the priests bless.
    {
      id: 'offering', title: 'מן הכבש אל המזבח', stand: 'top', look: [-14, 9.5, 40],
      quote: q(
        'מעלה זה שזכה באיברים את האיברים מן הכבש למזבח.', 'רמב״ם, הלכות תמידין ומוספין ו, ה',
        'Mishneh Torah, Daily Offerings and Additional Offerings 6:5',
      ),
      moves: [
        // One priest, not one of those who set the limbs on the ramp: the source speaks of him alone.
        { actor: 'p11', hidden: false, via: [[-25, 9, 38]], to: [-19, 9, 39], pose: 'reach', carry: 'none', look: [-9, 10, 40] },
        { actor: 'p1', via: [[-57, 0, 32]], to: [-60, 0, 28], pose: 'stand', carry: 'none', look: [-9, 9, 40] },
        { actor: 'p2', via: [[-57, 0, 32]], to: [-63, 0, 31], pose: 'stand', carry: 'none', look: [-9, 9, 40] },
        { actor: 'p3', via: [[-57, 0, 32]], to: [-60, 0, 34], pose: 'stand', carry: 'none', look: [-9, 9, 40] },
      ],
      fx: [{ k: 'smoke', at: [-9, 12, 42], on: true }],
    },
    {
      id: 'blessing', title: 'ברכת כהנים', stand: 'steps', look: [0, 6, 12],
      quote: tamid('ז, ב', '7:2', 'במדינה הכהנים נושאים את כפיהם, ידיהם כנגד כתפותיהם, ובמקדש על גבי ראשיהן'),
      // p8 comes back out of the Ulam; the others walk along the flat amah by the altar.
      moves: BLESSERS.map(([actor, x]) => ({
        actor, hidden: false, via: actor === 'p8' ? ([[2, 6, -3], [x, 6, 4], [x, 4.5, 9]] as Vec3[]) : climb(x),
        to: stepSpot(x), pose: 'bless' as const, carry: 'none' as const, look: east(stepSpot(x)),
      })),
    },
    {
      id: 'song', title: 'שיר הלוים', stand: 'duchan', look: [18, 0, 63],
      quote: tamid('ז, ג', '7:3', 'והניף הסגן בסודרין, והקיש בן ארזא בצלצל, ודברו הלוים בשיר. הגיעו לפרק, תקעו, והשתחוו העם.'),
      moves: [
        // "הסגן עומד על הקרן, והסודרים בידו": up the ramp and to the south-west horn.
        { actor: 'p7', hidden: false, via: [[3, 1.5, 19], [3, 0, 21.5], [-30, 0, 21.5], [-57, 0, 38], [-25, 9, 38]], to: [-21.5, 9, 27], pose: 'reach', carry: 'flags', look: [18, 0, 63] },
        { actor: 'p9', hidden: false, to: [15, 0, 61.5], pose: 'hold', carry: 'trumpet', look: [15, 0, 40] },
        { actor: 'p10', hidden: false, to: [21, 0, 61.5], pose: 'hold', carry: 'trumpet', look: [21, 0, 40] },
        { actor: 'l1', pose: 'hold', carry: 'harp' },
        { actor: 'l2', pose: 'hold', carry: 'cymbal' },
        { actor: 'l3', pose: 'hold', carry: 'harp' },
        { actor: 'p4', hidden: true, pose: 'stand' },
        { actor: 'p6', hidden: true, pose: 'stand' },
        { actor: 'p8', hidden: true, pose: 'stand' },
        { actor: 'p5', via: [[-3, 1.5, 19], [-3, 0, 21.5], [12, 0, 21.5], [22, 0, 40]], to: [28, 0, 56], pose: 'bow', look: [-9, 9, 40] },
      ],
    },
  ],
}

/** The five vessels of the Mishnah's list (the bazach is drawn as a cup). */
const VESSELS = ['teni', 'kuz', 'pan', 'cup', 'spoon'] as const

const blessing: Service = {
  id: 'birkat-kohanim',
  title: 'ברכת כהנים',
  steps: [
    {
      id: 'stand', title: 'עומדים על המעלות', stand: 'steps', look: [0, 5, 12],
      quote: tamid('ז, ב', '7:2', 'באו ועמדו על מעלות האולם.'),
      moves: BLESSERS.map(([actor, x]) => ({
        actor, hidden: false, via: climb(x), to: stepSpot(x), pose: 'stand' as const, carry: 'none' as const, look: east(stepSpot(x)),
      })),
    },
    {
      id: 'vessels', title: 'חמשה כלים בידם', stand: 'steps', look: [0, 4, 12],
      quote: tamid('ז, ב', '7:2', 'וחמשה כלים בידם: הטני ביד אחד, והכוז ביד אחד, והמחתה ביד אחד, והבזך ביד אחד, וכף וכסויה ביד אחד.'),
      moves: BLESSERS.map(([actor], i) => ({ actor, pose: 'hold' as const, carry: VESSELS[i] })),
    },
    {
      id: 'hands', title: 'נשיאת כפים', stand: 'steps', look: [0, 6, 12],
      quote: tamid('ז, ב', '7:2', 'במדינה הכהנים נושאים את כפיהם, ידיהם כנגד כתפותיהם, ובמקדש על גבי ראשיהן'),
      moves: BLESSERS.map(([actor]) => ({ actor, pose: 'bless' as const, carry: 'none' as const })),
    },
  ],
}

export const ALTAR: TempleScene = {
  id: 'altar',
  title: 'המזבח ועבודת התמיד',
  blurb: 'המזבח הגדול, הכבש, הכיור ופתח האולם, ועבודת הבוקר של הכהנים.',
  access: 'view',
  roof: false,
  size: { lo: [-67.5, -3, -22], hi: [67.5, 100, 76] },
  eye: 3,
  entry: {
    id: 'altarEntry',
    title: 'העזרה והמזבח',
    lead: 'הציור הוא איור לפי המקורות, ולא שחזור מדויק. אנחנו מביטים פנימה עם {guide}, ולא נכנסים.',
    quotes: [
      middot('ה, א', '5:1', 'כל העזרה היתה ארך מאה ושמונים ושבע, על רחב מאה ושלשים וחמש.'),
      q('עזרת הכהנים מקדשת ממנה, שאין ישראל נכנסים לשם אלא בשעת צרכיהם', 'משנה, מסכת כלים א, ח', 'Mishnah Kelim 1:8'),
    ],
  },
  prims: [...court(), ...altar(), ...ramp(), ...steps(), ...facade(), ...laver(), ...north(), ...pyre(), ...ash()],
  flames: [
    // The coals and the fire of the two arrangements never go out; 'more' is the fire of the added logs.
    { at: [-9, 9.4, 37.2], size: 0.8, group: 'coals' },
    { at: [-9, 12, 43], size: 2, light: true, group: 'pyre' },
    { at: [-11, 11.5, 41], size: 1.6, group: 'pyre' },
    { at: [-7, 11.5, 45], size: 1.6, group: 'pyre' },
    { at: [-17, 11, 28], size: 1.6, light: true, group: 'pyre' },
    { at: [-9, 13, 41.5], size: 3.4, group: 'more', off: true },
    { at: [-8, 12.5, 45], size: 2.4, group: 'more', off: true },
    // the second arrangement is kindled too (Tamid 2:5: both)
    { at: [-17, 11.8, 28], size: 2.2, group: 'more', off: true },
  ],
  things: [
    { id: 'altar', label: 'המזבח', at: [-9, 5, 54], card: 'altar', stand: 'israel' },
    { id: 'horns', label: 'היסוד והקרנות', at: [6, 9.5, 52], card: 'horns', stand: 'north' },
    { id: 'stones', label: 'אבני המזבח', at: [2, 2.5, 54], card: 'stones' },
    { id: 'ramp', label: 'הכבש', at: [-42, 5, 46], card: 'ramp', stand: 'ramp' },
    { id: 'pyre', label: 'עצי המערכה', at: [-9, 12, 46], card: 'pyre', stand: 'ramp' },
    { id: 'smoke', label: 'עמוד העשן', at: [-9, 22, 42], card: 'smoke' },
    { id: 'laver', label: 'הכיור', at: [LAVER[0], 3.5, LAVER[2]], card: 'laver', stand: 'laver' },
    { id: 'steps', label: 'שתים עשרה המעלות', at: [10, 4, 12], card: 'steps', stand: 'steps' },
    { id: 'opening', label: 'פתח האולם', at: [0, 30, 0.5], card: 'opening', stand: 'steps' },
    { id: 'duchan', label: 'הדוכן', at: [28, 1, 63.5], card: 'duchan', stand: 'duchan' },
  ],
  stands: [
    // the guide's view from above: the whole court at a glance, before going down to a child's own height
    { id: 'above', at: [-12, 74], look: [-8, 2, 34], label: 'מלמעלה', to: ['israel', 'top'], lift: 24 },
    // close over the altar's top, for the steps of the service that happen up there
    { id: 'top', at: [2, 60], look: [-14, 9.5, 40], label: 'מעל ראש המזבח', to: ['above', 'israel'], lift: 11 },
    { id: 'israel', at: [0, 71], look: [-6, 10, 30], label: 'עזרת ישראל', to: ['above', 'top', 'duchan', 'ramp', 'north'] },
    { id: 'duchan', at: [18, 50], look: [18, 1, 64], label: 'הדוכן', to: ['israel'] },
    { id: 'ramp', at: [-62, 44], look: [-30, 7, 38], label: 'רגל הכבש', to: ['israel', 'laver'] },
    { id: 'laver', at: [-36, 16], look: [-24, 2.5, 14], label: 'הכיור', to: ['ramp', 'steps'] },
    { id: 'steps', at: [18, 23], look: [0, 20, 0], label: 'לפני המעלות', to: ['laver', 'north'] },
    { id: 'north', at: [24, 46], look: [-6, 7, 40], label: 'צפון המזבח', to: ['israel', 'steps'] },
  ],
  start: 'above',
  actors,
  services: [morning, blessing],
  cards: {
    altar: {
      id: 'altar', title: 'המזבח',
      quotes: [
        middot('ג, א', '3:1', 'המזבח היה שלשים ושתים על שלשים ושתים.'),
        middot('ג, א', '3:1', 'עלה אמה וכנס אמה, זה היסוד; נמצא שלשים על שלשים.'),
      ],
    },
    horns: {
      id: 'horns', title: 'היסוד, הסובב והקרנות',
      quotes: [
        middot('ג, א', '3:1', 'עלה אמה וכנס אמה, זה היסוד'),
        middot('ג, א', '3:1', 'עלה חמש וכנס אמה, זה הסובב'),
        middot('ג, א', '3:1', 'מקום הקרנות — אמה מזה, ואמה מזה'),
      ],
    },
    stones: {
      id: 'stones', title: 'אבני המזבח',
      quotes: [
        middot('ג, ד', '3:4', 'מבקעת בית כרם, וחופרין למטה מהבתולה, ומביאים משם אבנים שלמות, שלא הונף עליהן ברזל'),
        middot('ג, ד', '3:4', 'שהברזל נברא לקצר ימיו של אדם, והמזבח נברא להאריך ימיו של אדם'),
      ],
    },
    ramp: {
      id: 'ramp', title: 'הכבש',
      quotes: [middot('ג, ג', '3:3', 'וכבש היה לדרומו של מזבח, שלשים ושתים על רחב שש עשרה')],
    },
    pyre: {
      id: 'pyre', title: 'עצי המערכה',
      quotes: [
        tamid('ב, ג', '2:3', 'כל העצים כשרין למערכה, חוץ משל זית ושל גפן.'),
        tamid('ב, ג', '2:3', 'אבל באלו רגילין: במרביות של תאנה, ושל אגוז, ושל עץ שמן.'),
        q('אש תמיד תוקד על־המזבח לא תכבה', 'תורה, ויקרא ו, ו', 'Leviticus 6:6'),
      ],
    },
    smoke: {
      id: 'smoke', title: 'עמוד העשן',
      quotes: [
        q('עשרה נסים נעשו לאבותינו בבית המקדש.', 'משנה, מסכת אבות ה, ה', 'Pirkei Avot 5:5'),
        q('ולא כבו גשמים אש של עצי המערכה, ולא נצחה הרוח את עמוד העשן', 'משנה, מסכת אבות ה, ה', 'Pirkei Avot 5:5'),
      ],
    },
    laver: {
      id: 'laver', title: 'הכיור',
      quotes: [
        middot('ג, ו', '3:6', 'הכיור היה בין האולם ולמזבח, ומשוך כלפי הדרום.'),
        q('ורחצו אהרן ובניו ממנו את־ידיהם ואת־רגליהם', 'תורה, שמות ל, יט', 'Exodus 30:19'),
        q('הכיור היו לו שנים עשר דד כדי שיהיו כל הכהנים העוסקים בתמיד מקדשים ממנו כאחד.', 'רמב״ם, הלכות בית הבחירה ג, יח', 'Mishneh Torah, The Chosen Temple 3:18'),
      ],
    },
    steps: {
      id: 'steps', title: 'שתים עשרה המעלות',
      quotes: [middot('ג, ו', '3:6', 'ושתים עשרה מעלות היו שם, רום מעלה חצי אמה, ושלחה אמה; אמה, אמה, ורובד שלש, ואמה, אמה, ורובד שלש; והעליונה — אמה, אמה, ורובד ארבע')],
    },
    opening: {
      id: 'opening', title: 'פתח האולם',
      quotes: [
        middot('ג, ז', '3:7', 'פתחו של אולם גבהו ארבעים אמה, ורחבו עשרים אמה.'),
        middot('ג, ז', '3:7', 'וחמש מלתראות של מילת היו על גביו.'),
      ],
    },
    duchan: {
      id: 'duchan', title: 'הדוכן',
      quotes: [middot('ב, ו', '2:6', 'רבי אליעזר בן יעקב אומר: מעלה היתה, וגבוהה אמה, והדוכן נתון עליה, ובה שלש מעלות של חצי חצי אמה')],
    },
  },
  quiz: [
    {
      q: 'מה היו המידות של המזבח?',
      options: ['שלשים ושתים על שלשים ושתים', 'עשר על עשר', 'מאה על מאה'],
      answer: 0,
      quote: middot('ג, א', '3:1', 'המזבח היה שלשים ושתים על שלשים ושתים.'),
    },
    {
      q: 'באיזה צד של המזבח היה הכבש?',
      options: ['בצפון', 'בדרום', 'במזרח'],
      answer: 1,
      quote: middot('ג, ג', '3:3', 'וכבש היה לדרומו של מזבח, שלשים ושתים על רחב שש עשרה'),
    },
    {
      q: 'אילו עצים לא היו כשרים למערכה?',
      options: ['תאנה ואגוז', 'אגוז ועץ שמן', 'זית וגפן'],
      answer: 2,
      quote: tamid('ב, ג', '2:3', 'כל העצים כשרין למערכה, חוץ משל זית ושל גפן.'),
    },
    {
      q: 'איפה היו ידי הכהנים כשברכו במקדש?',
      options: ['מעל ראשיהם', 'כנגד כתפיהם', 'על ברכיהם'],
      answer: 0,
      quote: tamid('ז, ב', '7:2', 'במדינה הכהנים נושאים את כפיהם, ידיהם כנגד כתפותיהם, ובמקדש על גבי ראשיהן'),
    },
  ],
}
