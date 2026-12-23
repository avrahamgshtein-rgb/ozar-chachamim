// Shared by the game's pixel tests (gate, format): a grid of colours, the cross
// detector, and a stand-in canvas so the street's own figures (figures.ts) can
// be drawn in node and checked pixel by pixel. Not a test file itself.

export type Grid = { w: number; h: number; px: (string | null)[] }
export interface Rectish { x: number; y: number; w: number; h: number; color: string }

export function raster(frame: { rects: Rectish[] }, w: number, h: number): Grid {
  const px: (string | null)[] = new Array(w * h).fill(null)
  paintRects({ w, h, px }, frame.rects)
  return { w, h, px }
}

export function paintRects(g: Grid, rects: Rectish[]) {
  for (const r of rects) {
    for (let y = Math.max(0, r.y); y < Math.min(g.h, r.y + r.h); y++)
      for (let x = Math.max(0, r.x); x < Math.min(g.w, r.x + r.w); x++) g.px[y * g.w + x] = r.color
  }
}

/**
 * A cross is a plus of one colour: a centre block with an arm block on each of
 * its four sides, and none of that colour in the four corner blocks. Blocks are
 * 1 to 3 pixels on each axis, independently, so a 1 px plus sparkle, a 2 px one
 * and a Latin cross of a 2 px post and a 1 px beam are all found (the same
 * geometry the Beit Midrash test forbids, read off pixels instead of rects).
 */
export function findCross(g: Grid): string | null {
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= g.w || y >= g.h) ? null : g.px[y * g.w + x]
  const all = (x0: number, y0: number, bw: number, bh: number, c: string) => {
    for (let y = y0; y < y0 + bh; y++) for (let x = x0; x < x0 + bw; x++) if (at(x, y) !== c) return false
    return true
  }
  const none = (x0: number, y0: number, bw: number, bh: number, c: string) => {
    for (let y = y0; y < y0 + bh; y++) for (let x = x0; x < x0 + bw; x++) if (at(x, y) === c) return false
    return true
  }
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    const c = at(x, y)
    if (!c) continue
    // Necessary for every block size: the four neighbours are c and the pixel
    // up and to the left (inside the first corner block) is not. This rejects
    // the inside of every filled area at once.
    if (at(x - 1, y - 1) === c || at(x - 1, y) !== c || at(x, y - 1) !== c) continue
    for (let bw = 1; bw <= 3; bw++) for (let bh = 1; bh <= 3; bh++) {
      if (!all(x, y, bw, bh, c)) continue
      if (!all(x - bw, y, bw, bh, c) || !all(x + bw, y, bw, bh, c) || !all(x, y - bh, bw, bh, c) || !all(x, y + bh, bw, bh, c)) continue
      if (none(x - bw, y - bh, bw, bh, c) && none(x + bw, y - bh, bw, bh, c) && none(x - bw, y + bh, bw, bh, c) && none(x + bw, y + bh, bw, bh, c)) {
        return `${c} at ${x},${y} (${bw}x${bh})`
      }
    }
  }
  return null
}

// ---------- a stand-in canvas ----------

function rgba(c: string): [number, number, number, number] {
  if (c.startsWith('#')) {
    const v = c.slice(1)
    return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16), 255]
  }
  const m = c.match(/rgba?\(([^)]+)\)/)
  if (!m) return [0, 0, 0, 255]
  const [r, g, b, a = '1'] = m[1].split(',').map(s => s.trim())
  return [Number(r), Number(g), Number(b), Math.round(Number(a) * 255)]
}

/** A canvas that records each pixel's colour string. Enough for figures.ts. */
export class FakeCanvas {
  width = 0
  height = 0
  px: (string | null)[] = []
  private ctx: FakeContext | null = null
  getContext() {
    if (!this.ctx) this.ctx = new FakeContext(this)
    return this.ctx
  }
  ensure() {
    if (this.px.length !== this.width * this.height) this.px = new Array(this.width * this.height).fill(null)
  }
}

class FakeContext {
  fillStyle = '#000000'
  imageSmoothingEnabled = false
  private sx = 1
  private tx = 0
  constructor(private c: FakeCanvas) {}
  translate(x: number) { this.tx += x * this.sx }
  scale(x: number) { this.sx *= x }
  setTransform() { this.sx = 1; this.tx = 0 }
  fillRect(x: number, y: number, w: number, h: number) {
    const c = this.c
    c.ensure()
    const a = this.tx + this.sx * x, b = this.tx + this.sx * (x + w)
    const x0 = Math.round(Math.min(a, b)), x1 = Math.round(Math.max(a, b))
    for (let yy = Math.max(0, y); yy < Math.min(c.height, y + h); yy++)
      for (let xx = Math.max(0, x0); xx < Math.min(c.width, x1); xx++) c.px[yy * c.width + xx] = this.fillStyle
  }
  getImageData(x: number, y: number, w: number, h: number) {
    const c = this.c
    c.ensure()
    const data = new Uint8ClampedArray(w * h * 4)
    for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
      const col = c.px[(y + yy) * c.width + (x + xx)]
      if (!col) continue
      data.set(rgba(col), (yy * w + xx) * 4)
    }
    return { data }
  }
}

/** Put the stand-in in place of `document.createElement('canvas')`. */
export function installFakeCanvas() {
  const g = globalThis as unknown as { document?: { createElement: (tag: string) => FakeCanvas } }
  g.document = { createElement: () => new FakeCanvas() }
}

/**
 * Draw a sprite into the grid, scaled with nearest-neighbour sampling as the
 * browser does with smoothing off: destination pixel i takes source
 * floor((i + .5) / scale).
 */
export function drawSprite(g: Grid, sprite: FakeCanvas, dx: number, dy: number, dw: number, dh: number) {
  for (let j = 0; j < dh; j++) for (let i = 0; i < dw; i++) {
    const sx = Math.floor((i + .5) * sprite.width / dw), sy = Math.floor((j + .5) * sprite.height / dh)
    const col = sprite.px[sy * sprite.width + sx]
    const x = dx + i, y = dy + j
    if (!col || x < 0 || y < 0 || x >= g.w || y >= g.h) continue
    g.px[y * g.w + x] = col
  }
}
