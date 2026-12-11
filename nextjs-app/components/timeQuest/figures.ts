import type { Facing } from './world'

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
}

const OUTLINE = '#1a1526'
const BOOT = '#3b2f33'
const RIM = 'rgba(255,241,205,.5)'

const px = (ctx: CanvasRenderingContext2D, colour: string, x: number, y: number, w = 1, h = 1) => {
  ctx.fillStyle = colour
  ctx.fillRect(PAD + x, PAD + y, w, h)
}

/** A robe is a trapezoid that widens towards the hem, written row by row. */
function robe(ctx: CanvasRenderingContext2D, s: FigureStyle, top: number, hem: number, narrow: boolean) {
  const halfTop = narrow ? 3 : 4
  const halfHem = narrow ? 4 : 7
  for (let y = top; y <= hem; y++) {
    const t = (y - top) / Math.max(1, hem - top)
    const half = Math.round(halfTop + (halfHem - halfTop) * t)
    px(ctx, s.robe, CX - half, y, half * 2, 1)
    px(ctx, s.shade, CX + half - 2, y, 2, 1)
    if ((y - top) % 4 === 1) px(ctx, s.light, CX - half + 1, y, 1, 1)
  }
}

function legs(ctx: CanvasRenderingContext2D, s: FigureStyle, frame: number, narrow: boolean, hem: number) {
  // Only the shins and boots move; the hem hides the rest, which is what reads
  // at this size and keeps the walk from looking like a scissor.
  const swing = [0, 1, 0, -1][frame % 4]
  const left = narrow ? CX - 2 : CX - 4
  const right = narrow ? CX : CX + 2
  const shin = FOOT - hem + 1
  px(ctx, s.shade, left, hem + Math.max(0, swing), 2, Math.max(1, shin - Math.abs(swing)))
  px(ctx, s.shade, right, hem + Math.max(0, -swing), 2, Math.max(1, shin - Math.abs(swing)))
  px(ctx, BOOT, left, FOOT - Math.max(0, -swing), 2, 1 + Math.max(0, -swing))
  px(ctx, BOOT, right, FOOT - Math.max(0, swing), 2, 1 + Math.max(0, swing))
}

function head(ctx: CanvasRenderingContext2D, s: FigureStyle, facing: Facing, top: number) {
  if (facing === 'north') {
    px(ctx, s.head, CX - 4, top, 8, 7)
    px(ctx, s.headTrim, CX - 4, top + 6, 8, 1)
    px(ctx, s.beard, CX - 3, top + 7, 6, 2)
    return
  }
  const narrow = facing !== 'south'
  const half = narrow ? 3 : 4
  // Face first, then the covering over the brow: three rows of cloth leave five
  // rows of face, which is the difference between a person and a cream block.
  px(ctx, s.skin, CX - half + 1, top + 3, half * 2 - 2, 6)
  px(ctx, s.beard, CX - half + 1, top + 7, half * 2 - 2, 3)
  px(ctx, s.head, CX - half, top, half * 2, 3)
  px(ctx, s.headTrim, CX - half, top + 2, half * 2, 1)
  px(ctx, s.head, CX + half - 1, top + 2, 1, 4) // the cloth falling behind the ear
  if (facing === 'south') {
    px(ctx, OUTLINE, CX - 2, top + 5, 1, 1)
    px(ctx, OUTLINE, CX + 1, top + 5, 1, 1)
  } else {
    px(ctx, OUTLINE, CX - 1, top + 5, 1, 1)
    px(ctx, s.skin, CX - half, top + 5, 1, 2) // the nose is what says "in profile"
  }
}

function arms(ctx: CanvasRenderingContext2D, s: FigureStyle, facing: Facing, frame: number, top: number) {
  const swing = [0, -1, 0, 1][frame % 4]
  const length = 7
  if (facing === 'west' || facing === 'east') {
    px(ctx, s.shade, CX + 2, top + 2 + swing, 2, length)
    px(ctx, s.skin, CX + 2, top + 2 + length + swing, 2, 2)
    return
  }
  px(ctx, s.shade, CX - 6, top + 2 - swing, 2, length)
  px(ctx, s.shade, CX + 4, top + 2 + swing, 2, length)
  px(ctx, s.skin, CX - 6, top + 2 + length - swing, 2, 2)
  px(ctx, s.skin, CX + 4, top + 2 + length + swing, 2, 2)
}

function carry(ctx: CanvasRenderingContext2D, s: FigureStyle, facing: Facing, top: number) {
  if (s.prop === 'none' || facing === 'north') return
  const side = facing === 'west' ? CX - 7 : CX + 6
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

function paint(ctx: CanvasRenderingContext2D, s: FigureStyle, facing: Facing, frame: number) {
  const narrow = facing === 'west' || facing === 'east'
  const bob = frame % 2 === 1 ? -1 : 0
  const headTop = 2 + bob
  const shoulder = headTop + 10
  const hem = FOOT - 4
  legs(ctx, s, frame, narrow, hem)
  robe(ctx, s, shoulder, hem, narrow)
  px(ctx, s.sash, CX - (narrow ? 4 : 5), shoulder + 6, narrow ? 8 : 10, 1)
  arms(ctx, s, facing, frame, shoulder)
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

export function buildSheet(style: FigureStyle): Sheet {
  const sheet: Sheet = {}
  for (const facing of ['south', 'north', 'west', 'east'] as Facing[]) {
    for (let frame = 0; frame < 4; frame++) {
      const canvas = document.createElement('canvas')
      canvas.width = SHEET_W
      canvas.height = SHEET_H
      const ctx = canvas.getContext('2d')!
      ctx.imageSmoothingEnabled = false
      if (facing === 'east') {
        ctx.translate(SHEET_W, 0)
        ctx.scale(-1, 1)
        paint(ctx, style, 'west', frame)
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
