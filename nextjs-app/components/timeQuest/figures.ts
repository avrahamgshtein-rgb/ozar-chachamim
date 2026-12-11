import { ALL_FACINGS, type Facing } from './world'

/**
 * The people of the game, drawn as pixels rather than imported as assets.
 *
 * Each figure is painted from integer rectangles, then given a one pixel dark
 * outline and a rim light on the sunward side, so it keeps its silhouette over
 * a busy illustration. The box is sized to the artwork: a two storey house in
 * these scenes is about a hundred pixels, which puts a person near twenty-eight.
 * Costume is data, so a century gets its own robe, head covering and prop
 * without a second sprite sheet.
 */
export const FIG_W = 18
export const FIG_H = 28
const PAD = 2
export const SHEET_W = FIG_W + PAD * 2
export const SHEET_H = FIG_H + PAD * 2
const CX = 9
const FOOT = FIG_H - 1

export type Prop = 'none' | 'staff' | 'scroll' | 'lamp' | 'basket' | 'quill'

/**
 * How much of the figure the viewer sees. Eight headings share three bodies:
 * straight on, three quarters, and in profile. The three-quarter body is what
 * makes a diagonal walk read as a turn rather than as a sprite snapping between
 * a front view and a side view every time the path leans.
 */
export type Build = 'front' | 'three' | 'side'
export const buildOf = (facing: Facing): Build =>
  facing === 'south' || facing === 'north' ? 'front'
    : facing === 'west' || facing === 'east' ? 'side' : 'three'
/** Which way a three-quarter or profile figure is turned, before mirroring. */
const leftward = (facing: Facing) => facing === 'west' || facing === 'southwest' || facing === 'northwest'
/** A back view: the face is away from us. */
const away = (facing: Facing) => facing === 'north' || facing === 'northwest' || facing === 'northeast'
const ROBE_HALF: Record<Build, [number, number]> = { front: [4, 7], three: [4, 6], side: [3, 4] }
const SHOULDER_HALF: Record<Build, number> = { front: 4, three: 4, side: 3 }
export type FigureStyle = {
  robe: string
  shade: string
  light: string
  sash: string
  head: string
  headTrim: string
  skin: string
  beard: string
  prop: Prop
  /** Bare hair instead of a cloth head covering: the two children. */
  hair?: string
  /** A small cap over the hair or the hood: a kippah, a fez. */
  cap?: string
  capTrim?: string
  /** A hood framing the face, as the Maggid and the Narrator wear in the books. */
  hood?: string
  hoodTrim?: string
  /** Round spectacles, which are half of what makes the Maggid himself. */
  glasses?: string
  /** A pack on the back or a bag at the hip. */
  pack?: string
  packStrap?: string
  /** A collar at the neck. */
  collar?: string
  /** Trousers or stockings, where they are not the robe's own shade. */
  legs?: string
  /** No beard: a child, or a woman. */
  smooth?: boolean
  /** A beard that falls over the robe, as the books draw the Maggid. */
  longBeard?: boolean
  /** The shaded side of that beard. Without it the beard is a flat plate. */
  beardShade?: string
  /** Hair that falls to the shoulders, as the books draw Shira. Needs `hair`. */
  longHair?: boolean
  /** The embroidery down the front of a robe, as the Narrator's cloak carries. */
  robeTrim?: string
}

const OUTLINE = '#1a1526'
const BOOT = '#3b2f33'
const RIM = 'rgba(255,241,205,.5)'

const px = (ctx: CanvasRenderingContext2D, colour: string, x: number, y: number, w = 1, h = 1) => {
  ctx.fillStyle = colour
  ctx.fillRect(PAD + x, PAD + y, w, h)
}

/** A robe is a trapezoid that widens towards the hem, written row by row. */
function robe(ctx: CanvasRenderingContext2D, s: FigureStyle, top: number, hem: number, build: Build) {
  const [halfTop, halfHem] = ROBE_HALF[build]
  for (let y = top; y <= hem; y++) {
    const t = (y - top) / Math.max(1, hem - top)
    const half = Math.round(halfTop + (halfHem - halfTop) * t)
    px(ctx, s.robe, CX - half, y, half * 2, 1)
    px(ctx, s.shade, CX + half - 2, y, 2, 1)
    if ((y - top) % 4 === 1) px(ctx, s.light, CX - half + 1, y, 1, 1)
  }
}

function legs(ctx: CanvasRenderingContext2D, s: FigureStyle, frame: number, build: Build, hem: number) {
  // Only the shins and boots move; the hem hides the rest, which is what reads
  // at this size and keeps the walk from looking like a scissor.
  const swing = [0, 1, 0, -1][frame % 4]
  const left = build === 'side' ? CX - 2 : build === 'three' ? CX - 3 : CX - 4
  const right = build === 'side' ? CX : build === 'three' ? CX + 1 : CX + 2
  const shin = FOOT - hem + 1
  const cloth = s.legs ?? s.shade
  px(ctx, cloth, left, hem + Math.max(0, swing), 2, Math.max(1, shin - Math.abs(swing)))
  px(ctx, cloth, right, hem + Math.max(0, -swing), 2, Math.max(1, shin - Math.abs(swing)))
  px(ctx, BOOT, left, FOOT - Math.max(0, -swing), 2, 1 + Math.max(0, -swing))
  px(ctx, BOOT, right, FOOT - Math.max(0, swing), 2, 1 + Math.max(0, swing))
}

function head(ctx: CanvasRenderingContext2D, s: FigureStyle, facing: Facing, top: number) {
  const crown = s.hair ?? s.head
  const trim = s.hair ? s.hair : s.headTrim
  const chin = s.smooth ? s.skin : s.beard
  if (away(facing)) {
    const back = buildOf(facing) === 'three'
    px(ctx, crown, CX - 4, top, 8, 7)
    px(ctx, trim, CX - 4, top + 6, 8, 1)
    px(ctx, chin, CX - 3, top + 7, 6, 2)
    if (s.cap) { px(ctx, s.cap, CX - 3, top - 1, 6, 2); if (s.capTrim) px(ctx, s.capTrim, CX - 3, top + 1, 6, 1) }
    if (s.hood) { px(ctx, s.hood, CX - 5, top - 2, 10, 4); if (s.hoodTrim) px(ctx, s.hoodTrim, CX - 5, top + 2, 10, 1) }
    // Turned three quarters away, a sliver of cheek and the nose still show on the
    // leading side; without them the two back diagonals are the back view exactly.
    if (back) {
      px(ctx, s.skin, CX - 5, top + 4, 1, 3)
      px(ctx, s.skin, CX - 6, top + 5, 1, 1)
    }
    return
  }
  const build = buildOf(facing)
  const half = build === 'front' ? 4 : 3
  // Face first, then whatever sits over the brow: three rows of covering leave
  // five rows of face, which is the difference between a person and a block.
  px(ctx, s.skin, CX - half + 1, top + 3, half * 2 - 2, 6)
  px(ctx, chin, CX - half + 1, top + 7, half * 2 - 2, 3)
  px(ctx, crown, CX - half, top, half * 2, 3)
  px(ctx, trim, CX - half, top + 2, half * 2, 1)
  px(ctx, crown, CX + half - 1, top + 2, 1, 4) // the cloth, or a curl, behind the ear
  if (s.hair) {
    // A child's hair is not a smooth cap: two curls break the silhouette.
    px(ctx, s.hair, CX - half - 1, top + 1, 1, 3)
    px(ctx, s.hair, CX + half, top + 1, 1, 3)
  }
  if (s.cap) {
    px(ctx, s.cap, CX - half + 1, top - 1, half * 2 - 2, 2)
    if (s.capTrim) px(ctx, s.capTrim, CX - half + 1, top + 1, half * 2 - 2, 1)
  }
  if (s.hood) {
    // A pointed hood: a peak above the crown and two edges down past the cheeks.
    px(ctx, s.hood, CX - 1, top - 4, 2, 2)
    px(ctx, s.hood, CX - half - 1, top - 2, half * 2 + 2, 3)
    px(ctx, s.hood, CX - half - 1, top + 1, 1, 7)
    px(ctx, s.hood, CX + half, top + 1, 1, 7)
    if (s.hoodTrim) {
      px(ctx, s.hoodTrim, CX - half - 1, top + 1, 1, 1)
      px(ctx, s.hoodTrim, CX + half, top + 1, 1, 1)
      px(ctx, s.hoodTrim, CX - half - 1, top + 7, 1, 1)
      px(ctx, s.hoodTrim, CX + half, top + 7, 1, 1)
    }
  }
  if (build === 'front') {
    px(ctx, OUTLINE, CX - 2, top + 5, 1, 1)
    px(ctx, OUTLINE, CX + 1, top + 5, 1, 1)
    if (s.glasses) {
      px(ctx, s.glasses, CX - 3, top + 4, 3, 1); px(ctx, s.glasses, CX, top + 4, 3, 1)
      px(ctx, s.glasses, CX - 3, top + 6, 3, 1); px(ctx, s.glasses, CX, top + 6, 3, 1)
      px(ctx, s.glasses, CX - 3, top + 5, 1, 1); px(ctx, s.glasses, CX + 2, top + 5, 1, 1)
    }
  } else if (build === 'three') {
    // Both eyes, crowded towards the leading side, and a nose on the edge: that
    // is the whole difference between a three-quarter face and a profile.
    px(ctx, OUTLINE, CX - 2, top + 5, 1, 1)
    px(ctx, OUTLINE, CX, top + 5, 1, 1)
    px(ctx, s.skin, CX - half, top + 5, 1, 2)
    if (s.glasses) {
      px(ctx, s.glasses, CX - 3, top + 4, 2, 1); px(ctx, s.glasses, CX - 1, top + 4, 2, 1)
      px(ctx, s.glasses, CX - 3, top + 6, 2, 1); px(ctx, s.glasses, CX - 1, top + 6, 2, 1)
    }
  } else {
    px(ctx, OUTLINE, CX - 1, top + 5, 1, 1)
    px(ctx, s.skin, CX - half, top + 5, 1, 2) // the nose is what says "in profile"
    if (s.glasses) { px(ctx, s.glasses, CX - 2, top + 4, 3, 1); px(ctx, s.glasses, CX - 2, top + 6, 3, 1) }
  }
}

function arms(ctx: CanvasRenderingContext2D, s: FigureStyle, facing: Facing, frame: number, top: number) {
  const swing = [0, -1, 0, 1][frame % 4]
  const length = 7
  const build = buildOf(facing)
  if (build === 'side') {
    px(ctx, s.shade, CX + 2, top + 2 + swing, 2, length)
    px(ctx, s.skin, CX + 2, top + 2 + length + swing, 2, 2)
    return
  }
  if (build === 'three') {
    // Turned away from us, the far arm is mostly behind the body: one pixel of it
    // shows, which is what keeps the figure from reading as a flat front view.
    px(ctx, s.shade, CX - 5, top + 2 - swing, 2, length)
    px(ctx, s.skin, CX - 5, top + 2 + length - swing, 2, 2)
    px(ctx, s.shade, CX + 4, top + 3 + swing, 1, length - 1)
    px(ctx, s.skin, CX + 4, top + 2 + length + swing, 1, 2)
    return
  }
  px(ctx, s.shade, CX - 6, top + 2 - swing, 2, length)
  px(ctx, s.shade, CX + 4, top + 2 + swing, 2, length)
  px(ctx, s.skin, CX - 6, top + 2 + length - swing, 2, 2)
  px(ctx, s.skin, CX + 4, top + 2 + length + swing, 2, 2)
}

function carry(ctx: CanvasRenderingContext2D, s: FigureStyle, facing: Facing, top: number) {
  if (s.prop === 'none' || away(facing)) return
  const side = leftward(facing) ? CX - 7 : CX + 6
  switch (s.prop) {
    case 'staff':
      px(ctx, '#7a5633', side, top - 3, 1, FOOT - top + 3)
      px(ctx, '#caa15e', side, top - 3, 1, 2)
      break
    case 'scroll':
      px(ctx, '#f3e4bd', side - 1, top + 8, 3, 6)
      px(ctx, '#b8935a', side - 1, top + 8, 3, 1)
      px(ctx, '#b8935a', side - 1, top + 13, 3, 1)
      break
    case 'lamp':
      px(ctx, '#6b5330', side, top + 5, 1, 5)
      px(ctx, '#caa15e', side - 1, top + 10, 3, 3)
      px(ctx, '#ffe6a0', side, top + 11, 1, 1)
      break
    case 'basket':
      px(ctx, '#9a7039', side - 1, top + 9, 4, 5)
      px(ctx, '#c79b56', side - 1, top + 9, 4, 1)
      break
    case 'quill':
      px(ctx, '#f6ecd4', side, top + 4, 1, 6)
      px(ctx, '#cbb68d', side, top + 9, 1, 2)
      break
  }
}

/**
 * A beard that falls past the chin and over the robe. It is drawn after the robe,
 * so it lies on the cloth, and it tapers to a point rather than ending in a block,
 * which at this size is the difference between a beard and a bib. From behind
 * there is none to see.
 */
function beardFall(ctx: CanvasRenderingContext2D, s: FigureStyle, facing: Facing, shoulder: number) {
  if (away(facing)) return
  const rows = 10
  // In profile the face sits to the left, so the beard hangs a pixel that way.
  const centre = buildOf(facing) === 'front' ? CX : CX - 1
  for (let i = 0; i < rows; i++) {
    const t = i / (rows - 1)
    const half = Math.max(1, Math.round(3 - t * 2))
    px(ctx, s.beard, centre - half, shoulder + i, half * 2, 1)
    // A shadow down one side keeps it from reading as a flat white plate. It has
    // to be a tone of the beard: the head trim is the cap's red, and a red line
    // down a white beard is what it looks like (seen in the browser).
    if (half > 1 && s.beardShade) px(ctx, s.beardShade, centre + half - 1, shoulder + i, 1, 1)
  }
}

/**
 * Hair that falls past the shoulders. Drawn after the robe so it lies on the dress,
 * and from behind as one fall down the back rather than two sides, because that is
 * what a back view shows.
 */
function hairFall(ctx: CanvasRenderingContext2D, s: FigureStyle, facing: Facing, shoulder: number) {
  if (!s.hair) return
  const rows = 7
  if (away(facing)) {
    px(ctx, s.hair, CX - 4, shoulder, 8, rows - 2)
    px(ctx, s.hair, CX - 3, shoulder + rows - 2, 6, 2)
    return
  }
  const half = buildOf(facing) === 'front' ? 4 : 3
  for (let i = 0; i < rows; i++) {
    // Two pixels a side: the outermost falls outside the dress and becomes the
    // figure's own outline, so one is invisible and three leave only two pixels of
    // dress showing between the falls (both measured off the canvas). It narrows
    // to a curl at the end instead of stopping square.
    const w = i < rows - 3 ? 2 : 1
    px(ctx, s.hair, CX - half - 1, shoulder + i, w, 1)
    px(ctx, s.hair, CX + half + 1 - w, shoulder + i, w, 1)
  }
}

/**
 * The embroidered opening of a cloak: a band of the lighter cloth down the front,
 * edged in the trim. Nothing from behind, where a cloak has no opening.
 */
function robeBand(ctx: CanvasRenderingContext2D, s: FigureStyle, facing: Facing, shoulder: number) {
  if (!s.robeTrim || away(facing)) return
  if (buildOf(facing) === 'front') {
    if (s.collar) px(ctx, s.collar, CX - 1, shoulder + 1, 2, 5)
    px(ctx, s.robeTrim, CX - 2, shoulder + 1, 1, 5)
    px(ctx, s.robeTrim, CX + 1, shoulder + 1, 1, 5)
  } else px(ctx, s.robeTrim, CX - 2, shoulder + 1, 1, 5)
}

function paint(ctx: CanvasRenderingContext2D, s: FigureStyle, facing: Facing, frame: number) {
  const build = buildOf(facing)
  const bob = frame % 2 === 1 ? -1 : 0
  const headTop = 2 + bob
  const shoulder = headTop + 10
  const hem = FOOT - 4
  legs(ctx, s, frame, build, hem)
  if (s.pack) {
    // Behind the robe, so the strap crosses the chest and the bag sits at the back.
    const side = leftward(facing) ? CX + 3 : CX - 7
    px(ctx, s.pack, side, shoulder + 2, 4, 7)
    if (s.packStrap) px(ctx, s.packStrap, side, shoulder + 4, 4, 1)
  }
  robe(ctx, s, shoulder, hem, build)
  const shoulderHalf = SHOULDER_HALF[build]
  if (s.collar) px(ctx, s.collar, CX - shoulderHalf, shoulder, shoulderHalf * 2, 1)
  px(ctx, s.sash, CX - shoulderHalf - 1, shoulder + 6, shoulderHalf * 2 + 2, 1)
  arms(ctx, s, facing, frame, shoulder)
  if (s.robeTrim) robeBand(ctx, s, facing, shoulder)
  if (s.longHair) hairFall(ctx, s, facing, shoulder)
  if (s.longBeard) beardFall(ctx, s, facing, shoulder)
  head(ctx, s, facing, headTop)
  carry(ctx, s, facing, shoulder)
}

/** Dark edge first, then a light edge where the sun falls, both one pixel wide. */
export function trace(ctx: CanvasRenderingContext2D) {
  const a = ctx.getImageData(0, 0, SHEET_W, SHEET_H).data
  const solid = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < SHEET_W && y < SHEET_H && a[(y * SHEET_W + x) * 4 + 3] > 8
  const edge: number[] = []
  for (let y = 0; y < SHEET_H; y++) for (let x = 0; x < SHEET_W; x++) {
    if (solid(x, y)) continue
    if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) edge.push(y * SHEET_W + x)
  }
  ctx.fillStyle = OUTLINE
  for (const i of edge) ctx.fillRect(i % SHEET_W, Math.floor(i / SHEET_W), 1, 1)
  const after = ctx.getImageData(0, 0, SHEET_W, SHEET_H).data
  const opaque = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < SHEET_W && y < SHEET_H && after[(y * SHEET_W + x) * 4 + 3] > 8
  ctx.fillStyle = RIM
  for (let y = 1; y < SHEET_H; y++) for (let x = 0; x < SHEET_W - 1; x++) {
    const i = (y * SHEET_W + x) * 4
    if (after[i + 3] < 9) continue
    if ((after[i] === 26 && after[i + 1] === 21) || opaque(x + 1, y - 1)) continue
    ctx.fillRect(x, y, 1, 1)
  }
}

export type Sheet = Record<string, HTMLCanvasElement>
const sheetKey = (facing: Facing, frame: number) => `${facing}${frame}`

const MIRROR: Partial<Record<Facing, Facing>> = {
  east: 'west', southeast: 'southwest', northeast: 'northwest',
}
export function buildSheet(style: FigureStyle): Sheet {
  const sheet: Sheet = {}
  // Five headings are painted and three are the mirror of one of them, exactly as
  // east has always been the mirror of west: a figure is symmetrical, so painting
  // the right-hand diagonals a second time could only let them drift apart.
  for (const facing of ALL_FACINGS) {
    for (let frame = 0; frame < 4; frame++) {
      const canvas = document.createElement('canvas')
      canvas.width = SHEET_W
      canvas.height = SHEET_H
      const ctx = canvas.getContext('2d')!
      ctx.imageSmoothingEnabled = false
      const mirrored = MIRROR[facing]
      if (mirrored) {
        ctx.translate(SHEET_W, 0)
        ctx.scale(-1, 1)
        paint(ctx, style, mirrored, frame)
        ctx.setTransform(1, 0, 0, 1, 0, 0)
      } else paint(ctx, style, facing, frame)
      trace(ctx)
      sheet[sheetKey(facing, frame)] = canvas
    }
  }
  return sheet
}
export const frameOf = (sheet: Sheet, facing: Facing, frame: number) => sheet[sheetKey(facing, frame)]

/** The traveller the player steers: one teal cloak across all eleven centuries. */
export const PLAYER_STYLE: FigureStyle = {
  robe: '#2bb0a0', shade: '#17756c', light: '#7df3dd', sash: '#f0c267',
  head: '#f3e2bb', headTrim: '#c79a5c', skin: '#eab07c', beard: '#5a4336', prop: 'none',
}

/**
 * The same person, drawn as a woman.
 *
 * Four of the eleven stations are hosted by a woman - Sarah, Miriam, Deborah
 * and Huldah - and fifteen of the sages standing in the streets are women, and
 * until now every one of them was drawn in the station's own robe **with a
 * beard**, because the costume was chosen by century and never by person.
 *
 * What changes is only what this art already has words for, and it is costume
 * and not a claim about anybody, exactly as the robe has always been:
 *
 * - `smooth`: no beard. Every other figure in the game has one, so its absence
 *   is the strongest single mark at nineteen pixels.
 * - a head covering that falls past the shoulders, drawn by giving `hair` the
 *   cloth's own colour and asking for `longHair`: the fall is then the covering
 *   falling, which is how the books draw the Narrator and how the roster's own
 *   women are shown on the site.
 * - the beard colour follows the skin, so nothing of it can show through.
 *
 * The robe, the sash, the century's palette and the prop are left exactly as
 * they were: a woman of a century wears that century's cloth.
 */
export function asWoman(style: FigureStyle): FigureStyle {
  const cloth = style.hood ?? style.head
  return {
    ...style,
    smooth: true,
    longBeard: false,
    beard: style.skin,
    hair: cloth,
    head: cloth,
    longHair: true,
    // A hood frames the face instead of covering the head; the two together
    // would draw the covering twice, so the fall replaces it.
    hood: undefined,
    hoodTrim: undefined,
  }
}
