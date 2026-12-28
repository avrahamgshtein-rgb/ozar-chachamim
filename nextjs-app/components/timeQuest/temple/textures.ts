/**
 * The drawn surfaces of a Temple window, painted pixel by pixel in code. Pure: no DOM and no three.js, so a test can
 * look at the pixels. Every surface repeats without a seam (the curtain repeats across, not up).
 *
 * A painting is two pictures: `color` (sRGB) and `data`, whose red is the height for the bump, green the roughness
 * and blue the brightness of the single threads (read by the cloth only).
 */
export type Rgb = [number, number, number]
export interface Painting { w: number; h: number; color: Uint8ClampedArray; data: Uint8ClampedArray }
export interface Px { r: number; g: number; b: number; bump: number; rough: number; thread: number }

export function seeded(seed: number): () => number {
  let s = seed % 2147483647 || 1
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646 }
}

/** Value noise on an `fx` by `fy` lattice over the unit square, which wraps: 0..1. */
export function noise(seed: number, fx: number, fy: number): (u: number, v: number) => number {
  const rnd = seeded(seed)
  const grid = new Float32Array(fx * fy)
  for (let i = 0; i < grid.length; i++) grid[i] = rnd()
  return (u, v) => {
    let x = (u - Math.floor(u)) * fx, y = (v - Math.floor(v)) * fy
    const ix = x | 0, iy = y | 0
    x -= ix; y -= iy
    x = x * x * (3 - 2 * x); y = y * y * (3 - 2 * y)
    const x1 = (ix + 1) % fx, y1 = (iy + 1) % fy, x0 = ix % fx, y0 = iy % fy
    const a = grid[y0 * fx + x0], b = grid[y0 * fx + x1], c = grid[y1 * fx + x0], d = grid[y1 * fx + x1]
    return a + (b - a) * x + (c - a) * y + (a - b - c + d) * x * y
  }
}

const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t)
const step = (a: number, b: number, t: number) => { const x = clamp01((t - a) / (b - a)); return x * x * (3 - 2 * x) }
const rgb = (hex: number): Rgb => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255]
const mix = (p: Px, c: Rgb, t: number) => { p.r += (c[0] - p.r) * t; p.g += (c[1] - p.g) * t; p.b += (c[2] - p.b) * t }
const set = (p: Px, c: Rgb, k = 1) => { p.r = c[0] * k; p.g = c[1] * k; p.b = c[2] * k }

/** Runs `at` over every pixel; u goes right and v goes up, both 0..1. */
export function paint(w: number, h: number, at: (u: number, v: number, p: Px) => void): Painting {
  const color = new Uint8ClampedArray(w * h * 4), data = new Uint8ClampedArray(w * h * 4)
  const p: Px = { r: 0, g: 0, b: 0, bump: 0.5, rough: 1, thread: 0.5 }
  for (let y = 0; y < h; y++) {
    const v = 1 - (y + 0.5) / h
    for (let x = 0; x < w; x++) {
      p.bump = 0.5; p.rough = 1; p.thread = 0.5
      at((x + 0.5) / w, v, p)
      const i = (y * w + x) * 4
      color[i] = p.r; color[i + 1] = p.g; color[i + 2] = p.b; color[i + 3] = 255
      data[i] = p.bump * 255; data[i + 1] = p.rough * 255; data[i + 2] = p.thread * 255; data[i + 3] = 255
    }
  }
  return { w, h, color, data }
}

/** Where a point falls among pieces laid in `rows` courses; `widths` are the lengths in one course, adding up to 1. */
function courses(u: number, v: number, rows: number, widths: number[], shift: number) {
  const row = Math.min(rows - 1, Math.floor(v * rows))
  let x = u + row * shift
  x -= Math.floor(x)
  let i = 0, from = 0
  while (i < widths.length - 1 && x >= from + widths[i]) from += widths[i++]
  return { row, i, x: x - from, w: widths[i], y: v * rows - row, id: row * 17 + i }
}

/** Dressed stone: courses with a drafted margin round a slightly raised face, soft wear and pitting. */
export function ashlar(size: number, base: number, seed: number): Painting {
  const tone = rgb(base), big = noise(seed, 5, 5), fine = noise(seed + 1, 64, 64), pit = noise(seed + 2, 128, 128), shade = seeded(seed + 3)
  const ids = Array.from({ length: 90 }, () => shade())
  return paint(size, size, (u, v, p) => {
    const c = courses(u, v, 4, [0.5, 0.5], 0.25)
    // distances to the joints in parts of the whole tile
    const dx = Math.min(c.x, c.w - c.x), dy = Math.min(c.y, 1 - c.y) / 4
    const d = Math.min(dx, dy)
    const joint = 1 - step(0.002, 0.006, d), margin = 1 - step(0.022, 0.03, d)
    const n = big(u, v), f = fine(u, v), q = pit(u, v)
    set(p, tone, 0.9 + ids[c.id % 90] * 0.14 + (n - 0.5) * 0.16 + (f - 0.5) * 0.1 - (q > 0.8 ? 0.07 : 0))
    mix(p, [p.r * 1.04, p.g * 1.02, p.b], margin * 0.6)
    mix(p, [tone[0] * 0.56, tone[1] * 0.52, tone[2] * 0.46], joint)
    p.bump = 0.62 - margin * 0.14 - joint * 0.42 + (f - 0.5) * 0.22 + (n - 0.5) * 0.12 * (1 - margin) - (q > 0.8 ? 0.06 : 0)
    p.rough = 0.88 + (f - 0.5) * 0.14
  })
}

/** Paving of warm marble-stone: large slabs of unequal length, thin joints, faint veins and a slight sheen. */
export function paving(size: number, base: number, seed: number): Painting {
  const tone = rgb(base), big = noise(seed, 4, 4), fine = noise(seed + 1, 48, 48), warp = noise(seed + 2, 7, 7), vein = noise(seed + 3, 6, 6), rnd = seeded(seed + 4)
  const ids = Array.from({ length: 90 }, () => [rnd(), rnd()])
  return paint(size, size, (u, v, p) => {
    const c = courses(u, v, 4, [0.3, 0.42, 0.28], 0.37)
    const d = Math.min(c.x, c.w - c.x, Math.min(c.y, 1 - c.y) / 4)
    const joint = 1 - step(0.0015, 0.0042, d)
    const [a, b] = ids[c.id % 90]
    const n = big(u + a, v + b), f = fine(u, v), w = warp(u, v)
    set(p, tone, 0.86 + a * 0.22 + (n - 0.5) * 0.24 + (f - 0.5) * 0.07)
    // some slabs are pinker, some greyer
    mix(p, b > 0.5 ? [205, 160, 128] : [180, 176, 164], Math.abs(b - 0.5) * 0.36)
    const line = 1 - step(0, 0.05, Math.abs(vein(u + w * 0.35 + a, v + w * 0.2) - 0.5))
    mix(p, [238, 225, 200], line * 0.13)
    mix(p, [tone[0] * 0.45, tone[1] * 0.4, tone[2] * 0.34], joint)
    p.bump = 0.6 - joint * 0.3 - (1 - step(0.004, 0.02, d)) * 0.07 + (f - 0.5) * 0.05 + (n - 0.5) * 0.06
    p.rough = joint > 0.5 ? 0.95 : 0.34 + n * 0.22 + (f - 0.5) * 0.1
  })
}

/** White marble in courses with grey-blue veins. */
export function marble(size: number, base: number, seed: number): Painting {
  const tone = rgb(base), big = noise(seed, 3, 3), warp = noise(seed + 1, 9, 9), fine = noise(seed + 2, 40, 40), vein = noise(seed + 3, 5, 5)
  return paint(size, size, (u, v, p) => {
    const c = courses(u, v, 3, [0.5, 0.5], 0.25)
    const d = Math.min(c.x, c.w - c.x, Math.min(c.y, 1 - c.y) / 3)
    const joint = 1 - step(0.0015, 0.004, d)
    const n = big(u, v), w = warp(u, v)
    set(p, tone, 0.95 + (n - 0.5) * 0.12 + (fine(u, v) - 0.5) * 0.05)
    const q = vein(u + w * 0.3 + c.id * 0.13, v + w * 0.22)
    mix(p, [128, 140, 160], (1 - step(0, 0.035, Math.abs(q - 0.5))) * 0.22 + (1 - step(0, 0.2, Math.abs(q - 0.5))) * 0.1)
    mix(p, [150, 140, 122], joint)
    p.bump = 0.6 - joint * 0.3
    p.rough = 0.32 + n * 0.16 + joint * 0.5
  })
}

/** One block of pale stone: no joints, broken natural veins and a mottled face. */
export function stoneBlock(size: number, base: number, seed: number): Painting {
  const tone = rgb(base), big = noise(seed, 3, 3), mid = noise(seed + 1, 11, 11), fine = noise(seed + 2, 56, 56)
  const warpU = noise(seed + 3, 7, 7), warpV = noise(seed + 4, 9, 9), vein = noise(seed + 5, 3, 4)
  return paint(size, size, (u, v, p) => {
    const a = big(u, v), b = mid(u, v), c = fine(u, v)
    set(p, tone, 0.92 + (a - 0.5) * 0.22 + (b - 0.5) * 0.12 + (c - 0.5) * 0.1)
    const q = vein(u + (warpU(u, v) - 0.5) * 0.35 + (c - 0.5) * 0.03, v + (warpV(u, v) - 0.5) * 0.35)
    // veins fade in and out along their length
    mix(p, [122, 112, 100], (1 - step(0, 0.022, Math.abs(q - 0.5))) * step(0.35, 0.65, b) * 0.55)
    p.bump = 0.5 + (b - 0.5) * 0.4 + (c - 0.5) * 0.25
    p.rough = 0.42 + (b - 0.5) * 0.2
  })
}

export function plaster(size: number, base: number, seed: number): Painting {
  const tone = rgb(base), big = noise(seed, 6, 6), mid = noise(seed + 1, 24, 24), fine = noise(seed + 2, 128, 128)
  return paint(size, size, (u, v, p) => {
    const a = big(u, v), b = mid(u, v), c = fine(u, v)
    set(p, tone, 0.95 + (a - 0.5) * 0.1 + (b - 0.5) * 0.05 + (c - 0.5) * 0.05)
    p.bump = 0.5 + (b - 0.5) * 0.3 + (c - 0.5) * 0.2
    p.rough = 0.92 + (c - 0.5) * 0.1
  })
}

/** Timber with long grain running across the picture, and a few knots. */
export function timber(size: number, base: number, seed: number): Painting {
  const tone = rgb(base), warp = noise(seed, 4, 6), lines = noise(seed + 1, 3, 56), fine = noise(seed + 2, 12, 220), tonal = noise(seed + 3, 2, 8), rnd = seeded(seed + 4)
  const knots = Array.from({ length: 4 }, () => [rnd(), rnd()])
  return paint(size, size, (u, v, p) => {
    let y = v + (warp(u, v) - 0.5) * 0.09
    let knot = 0
    for (const [kx, ky] of knots) {
      let dx = Math.abs(u - kx), dy = y - ky
      dx = Math.min(dx, 1 - dx) * 0.35; dy -= Math.round(dy)
      const d = Math.hypot(dx, dy)
      y += dy * Math.max(0, 1 - d * 14) * 0.6
      knot = Math.max(knot, 1 - step(0.008, 0.022, d))
    }
    const a = lines(u, y), b = fine(u, y)
    set(p, tone, 0.78 + a * 0.36 + (b - 0.5) * 0.22 + (tonal(u, v) - 0.5) * 0.22)
    mix(p, [tone[0] * 0.45, tone[1] * 0.38, tone[2] * 0.3], step(0.62, 0.9, a) * 0.45 + knot * 0.8)
    p.bump = 0.5 + (b - 0.5) * 0.35 + (a - 0.5) * 0.2
    p.rough = 0.58 + b * 0.22
  })
}

/**
 * Plates of gold laid over a wall: two tall panels to the tile, each a shallow moulded frame round a field beaten
 * gently by hand. The seams are thin and line up in a grid, so it never reads as brickwork.
 */
export function goldPanels(size: number, seed: number): Painting {
  const tone = rgb(0xcab47c), big = noise(seed, 3, 3), sheet = noise(seed + 1, 7, 9), grain = noise(seed + 2, 160, 160), rnd = seeded(seed + 3)
  const cells = 22
  const marks = Array.from({ length: cells * cells }, () => [rnd() * 0.7 + 0.15, rnd() * 0.7 + 0.15, rnd()])
  return paint(size, size, (u, v, p) => {
    const x = (u * 2) % 1
    // distances to the panel's edge, in amot: a panel is 5 wide and 10 high
    const d = Math.min(Math.min(x, 1 - x) * 5, Math.min(v, 1 - v) * 10)
    const seam = 1 - step(0.01, 0.09, d)
    const frame = 1 - step(0.42, 0.5, d)
    const bead = Math.max(0, 1 - Math.abs(d - 0.56) / 0.07)
    // the hammer's shallow marks
    const gx = u * cells, gy = v * cells, ix = Math.floor(gx), iy = Math.floor(gy)
    let dent = 0
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cx = ix + i, cy = iy + j
      const m = marks[((cy + cells) % cells) * cells + ((cx + cells) % cells)]
      const dist = Math.hypot(gx - cx - m[0], gy - cy - m[1])
      dent = Math.max(dent, 1 - dist / 0.95)
    }
    dent = dent * dent * (1 - frame)
    const n = big(u, v), s = sheet(u, v), g = grain(u, v)
    set(p, tone, 0.93 + (n - 0.5) * 0.2 + (s - 0.5) * 0.12 + (g - 0.5) * 0.04 + bead * 0.12 + frame * 0.05)
    mix(p, [116, 90, 46], seam * 0.85 + Math.max(0, 1 - Math.abs(d - 0.47) / 0.05) * 0.35)
    p.bump = 0.45 + frame * 0.08 + bead * 0.09 - (1 - step(0.02, 0.2, d)) * 0.08 - dent * 0.075 + (s - 0.5) * 0.1
    // the mouldings and seams are matt: a sharp gloss on a thin line sparkles white from afar
    p.rough = Math.max(0.44 + (s - 0.5) * 0.2 + (n - 0.5) * 0.14 + (g - 0.5) * 0.08 + dent * 0.04, d < 0.65 ? 0.62 : 0)
  })
}

/** Polished or aged metal: a quiet variation of tone and of gloss, with no edge to it. */
export function metal(size: number, base: number, rough: number, patina: Rgb | null, seed: number): Painting {
  const tone = rgb(base), big = noise(seed, 4, 4), mid = noise(seed + 1, 14, 14), fine = noise(seed + 2, 96, 96)
  return paint(size, size, (u, v, p) => {
    const a = big(u, v), b = mid(u, v), c = fine(u, v)
    set(p, tone, 0.96 + (a - 0.5) * 0.1 + (b - 0.5) * 0.08)
    const age = patina ? step(0.48, 0.8, b * 0.6 + a * 0.4) : 0
    if (patina) mix(p, patina, age * 0.55)
    p.bump = 0.5 + (b - 0.5) * 0.08 + (c - 0.5) * 0.04
    p.rough = rough + (a - 0.5) * 0.16 + (c - 0.5) * 0.08 + age * 0.22
  })
}

/** The height and brightness of a plain weave of twisted threads: `n` threads each way over the tile. */
export function threads(size: number, n: number, seed: number): (u: number, v: number) => [number, number] {
  const rnd = seeded(seed)
  const tone = Array.from({ length: n * 2 }, () => rnd())
  return (u, v) => {
    const x = u * n, y = v * n, i = ((Math.floor(x) % n) + n) % n, j = ((Math.floor(y) % n) + n) % n
    const fx = x - Math.floor(x), fy = y - Math.floor(y)
    const upright = (i + j) % 2 === 0
    const across = upright ? fx : fy, along = upright ? fy : fx
    const round = Math.sin(Math.PI * across), dip = 0.65 + 0.35 * Math.sin(Math.PI * along)
    // the twist of the thread: slanting strands along it
    const twist = 0.5 + 0.5 * Math.sin((along * 3 + across * 2) * Math.PI * 2)
    const h = round * dip * (0.85 + 0.15 * twist)
    return [h, 0.25 + h * 0.6 + (tone[upright ? i : n + j] - 0.5) * 0.3]
  }
}

/** A tile of woven cloth: linen, wool and the fine grain of the parochet. */
export function cloth(size: number, base: number, n: number, seed: number): Painting {
  const tone = rgb(base), weave = threads(size, n, seed), big = noise(seed + 1, 5, 5), slub = noise(seed + 2, 4, n)
  return paint(size, size, (u, v, p) => {
    const [h, t] = weave(u, v)
    set(p, tone, 0.9 + (big(u, v) - 0.5) * 0.12 + (slub(u, v) - 0.5) * 0.1)
    p.bump = h
    p.thread = t
    p.rough = 0.9 - h * 0.08
  })
}

/** The colours of the parochet's four threads (Exodus 26:31): blue, purple, scarlet and linen. */
export const THREADS = { blue: 0x243678, purple: 0x532263, scarlet: 0x881d34, linen: 0xd6c9ac, gold: 0xbd9a50 }

/** Where the two woven borders lie, as parts of the cloth's height. */
const BORDERS: [number, number][] = [[0.045, 0.11], [0.89, 0.945]]

/** The border's vine, in amot: `x` along the cloth (repeating every ten), `y` from the middle of the band. */
function vine(p: Px, x: number, y: number) {
  const gold = rgb(THREADS.gold), linen = rgb(THREADS.linen), leaf: Rgb = [128, 116, 128]
  const wave = 10 / 4, amp = 0.3
  const stem = amp * Math.sin((x / wave) * Math.PI * 2)
  if (Math.abs(y - stem) < 0.055) mix(p, gold, 0.8)
  const half = wave / 2
  const k = Math.floor(x / half), up = k % 2 === 0 ? 1 : -1
  // a pomegranate in each hollow of the stem, with its little crown
  const fx = x - (k + 0.5) * half, fy = y + up * 0.22
  if (Math.hypot(fx, fy) < 0.23) mix(p, gold, 0.75)
  else if (fy * -up > 0.18 && fy * -up < 0.36 && Math.abs(fx) < 0.13 && !(Math.abs(fx) < 0.035 && fy * -up > 0.28)) mix(p, gold, 0.75)
  // two slim leaves springing where the stem crosses the middle
  const cx = x - Math.round(x / half) * half, rise = Math.round(x / half) % 2 === 0 ? 1 : -1
  for (const side of [-1, 1]) {
    const lx = cx - side * 0.26, ly = y - side * rise * 0.02 - side * 0.27
    const a = lx * 0.82 + ly * 0.57, b = -lx * 0.57 + ly * 0.82
    if ((a * a) / 0.09 + (b * b) / 0.008 < 1) mix(p, side > 0 ? linen : leaf, 0.6)
  }
}

/**
 * The parochet seen whole: broad soft bands of blue, purple and scarlet with fine threads of linen, two woven
 * borders (a running wave between rows of small pomegranates) near the foot and the head, and a fringe of colour at
 * the hem. `u` repeats across (ten amot), `v` is the whole height of the cloth. No crossing lines and no figures.
 */
export function parochet(w: number, h: number, seed: number): Painting {
  const blue = rgb(THREADS.blue), purple = rgb(THREADS.purple), scarlet = rgb(THREADS.scarlet), linen = rgb(THREADS.linen), gold = rgb(THREADS.gold)
  const streak = noise(seed, 90, 6), soft = noise(seed + 1, 5, 14), weft = noise(seed + 2, 6, 240), warp = noise(seed + 3, 160, 10)
  // one repeat: purple, blue, purple, scarlet, each melting into the next
  const stops: [number, Rgb][] = [[0, purple], [0.25, blue], [0.5, purple], [0.75, scarlet], [1, purple]]
  const band = (p: Px, u: number) => {
    const x = (u * 2) % 1
    let i = 0
    while (x > stops[i + 1][0]) i++
    const t = step(0.05, 0.95, (x - stops[i][0]) / (stops[i + 1][0] - stops[i][0]))
    set(p, stops[i][1]); mix(p, stops[i + 1][1], t)
  }
  return paint(w, h, (u, v, p) => {
    band(p, u + (soft(u, v) - 0.5) * 0.015)
    // a narrow pinstripe of linen and gold where the colours meet
    const x = (u * 8) % 1
    if (Math.abs(x - 0.5) < 0.012) mix(p, linen, 0.45)
    else if (Math.abs(x - 0.5) < 0.03) mix(p, gold, 0.25)
    // tone on tone: rows of pomegranates in the field, half a step apart
    const row = Math.floor(v * 18), px = (u * 6 + (row % 2) * 0.5) % 1, py = (v * 18) % 1
    const dx = (px - 0.5) * (10 / 6), dy = (py - 0.5) * (40 / 18)
    if (v > 0.135 && v < 0.87) {
      const fruit = 1 - step(0.26, 0.32, Math.hypot(dx, dy + 0.06))
      const crown = dy > 0.22 && dy < 0.46 && Math.abs(dx) < (dy - 0.16) * 0.6 && !(dy > 0.36 && Math.abs(dx) < 0.05) ? 1 : 0
      mix(p, gold, Math.max(fruit, crown) * 0.2)
    }
    // the two woven borders: a vine with leaves and pomegranates between quiet edging bands
    for (const [from, to] of BORDERS) {
      if (v < from || v > to) continue
      const t = (v - from) / (to - from)
      set(p, [44, 24, 78])
      if (t < 0.05 || t > 0.95) mix(p, linen, 0.6)
      else if (t < 0.11 || t > 0.89) set(p, scarlet, 0.85)
      else if (t < 0.14 || t > 0.86) mix(p, gold, 0.65)
      else vine(p, u * 10, (t - 0.5) * (to - from) * 40)
    }
    // the hem
    if (v < 0.02) { set(p, gold, 0.9 + 0.2 * (((u * 160) | 0) % 2)) }
    const k = 0.82 + streak(u, v) * 0.22 + (warp(u, v) - 0.5) * 0.16 + (weft(u, v) - 0.5) * 0.14
    p.r *= k; p.g *= k; p.b *= k
  })
}

/** A crust: golden brown, unevenly baked, with a floury bloom here and there. */
export function crust(size: number, seed: number): Painting {
  const big = noise(seed, 5, 5), mid = noise(seed + 1, 17, 17), fine = noise(seed + 2, 72, 72)
  return paint(size, size, (u, v, p) => {
    const a = big(u, v), b = mid(u, v), c = fine(u, v)
    set(p, [208, 150, 76])
    mix(p, [126, 70, 28], step(0.42, 0.78, a * 0.6 + b * 0.4))
    mix(p, [236, 200, 136], step(0.55, 0.8, 1 - a * 0.5 - b * 0.5) * 0.8)
    if (c > 0.76) mix(p, [244, 222, 176], (c - 0.76) * 2.4)
    p.bump = 0.3 + b * 0.45 + (c - 0.5) * 0.3
    p.rough = 0.7 + (c - 0.5) * 0.25
  })
}

/** Coals: dark lumps with fire in the cracks and, on some, in the heart. The colour picture is the glow. */
export function coals(size: number, seed: number): Painting {
  const lump = noise(seed, 7, 7), mid = noise(seed + 1, 19, 19), fine = noise(seed + 2, 64, 64), heat = noise(seed + 3, 3, 3)
  return paint(size, size, (u, v, p) => {
    const a = lump(u, v) * 0.65 + mid(u, v) * 0.35, c = fine(u, v)
    const glow = clamp01(step(0.12, 0.0, Math.abs(a - 0.5)) * 0.8 + step(0.55, 0.85, heat(u, v)) * 0.7 + (c - 0.5) * 0.3)
    set(p, [38, 16, 10])
    mix(p, [190, 58, 8], step(0.05, 0.55, glow))
    mix(p, [255, 196, 88], step(0.6, 1, glow))
    p.bump = a
    p.rough = 0.95
  })
}

/** Grains for ash, clay and water: colour speckle and a bumpy face. */
export function grains(size: number, base: number, rough: number, spread: number, seed: number): Painting {
  const tone = rgb(base), big = noise(seed, 6, 6), mid = noise(seed + 1, 28, 28), fine = noise(seed + 2, 110, 110)
  return paint(size, size, (u, v, p) => {
    const a = big(u, v), b = mid(u, v), c = fine(u, v)
    set(p, tone, 1 + ((a - 0.5) * 0.5 + (b - 0.5) * 0.4 + (c - 0.5) * 0.4) * spread)
    p.bump = 0.5 + (b - 0.5) * 0.5 + (c - 0.5) * 0.4
    p.rough = rough
  })
}

/** Twisted rope: slanting strands. */
export function twist(size: number, base: number, seed: number): Painting {
  const tone = rgb(base), fine = noise(seed, 64, 64)
  return paint(size, size, (u, v, p) => {
    const s = Math.abs(Math.sin((u * 8 + v * 8) * Math.PI))
    set(p, tone, 0.7 + s * 0.4 + (fine(u, v) - 0.5) * 0.2)
    p.bump = s
    p.rough = 0.95
  })
}
