/**
 * The small moving things of the Women's Court (round 30), as rectangles in
 * world pixels: the flames on the golden lamps' bowls, the fire on the altar
 * and its smoke. Pure, so tests/timeQuestCourt.test.ts can raster them.
 *
 * No plus shapes, by construction rather than by luck: every rectangle's colour
 * depends on its row above the base and on nothing else, so two pixels one above
 * the other are never the same colour, and a cross (which needs a colour above
 * and below its centre) cannot form.
 */
export interface ArtRect { x: number; y: number; w: number; h: number; color: string }

/** A cheap, deterministic wobble in [0, 1). */
const wobble = (t: number, seed: number) => {
  const v = Math.sin(t * 12.9898 + seed * 78.233) * 43758.5453
  return v - Math.floor(v)
}

const BOWL = ['#d9631c', '#ff9f2e', '#ffd86a', '#fff4c8']
/** A flame 2 to 4 px tall standing on (x, y), the top of a bowl; it flickers unless calm. */
export function bowlFlameRects(x: number, y: number, t: number, calm: boolean, seed: number): ArtRect[] {
  const step = Math.floor(t * 9)
  const tall = calm ? 3 : 2 + Math.floor(wobble(step, seed) * 3)
  const sway = calm ? 0 : Math.floor(wobble(step + 31, seed) * 3) - 1
  const out: ArtRect[] = [{ x: x - 1, y: y - 1, w: 2, h: 1, color: BOWL[0] }]
  for (let i = 1; i < tall; i++) {
    const lean = i >= 2 ? sway : 0
    out.push({ x: x - (i === 1 ? 1 : 0) + lean, y: y - 1 - i, w: i === 1 ? 2 : 1, h: 1, color: BOWL[i] })
  }
  return out
}

const ALTAR = ['#b8401a', '#e2641e', '#ff9a2c', '#ffc64e', '#ffe58e', '#fff6d6']
/** The fire on the altar at (x, y): a bed and a few tongues, taller than a lamp's. */
export function altarFireRects(x: number, y: number, t: number, calm: boolean, seed: number): ArtRect[] {
  const step = Math.floor(t * 8)
  const out: ArtRect[] = [{ x: x - 3, y: y - 1, w: 6, h: 1, color: ALTAR[0] }]
  for (let k = 0; k < 3; k++) {
    const tall = calm ? 3 + (k === 1 ? 2 : 0) : 2 + Math.floor(wobble(step + k * 7, seed) * 4)
    const at = x - 2 + k * 2
    for (let i = 1; i <= Math.min(tall, ALTAR.length - 1); i++) {
      out.push({ x: at, y: y - 1 - i, w: i < 2 ? 2 : 1, h: 1, color: ALTAR[i] })
    }
  }
  return out
}

const SMOKE_ROWS = 26
/** Thin, faint smoke rising from (x, y): two wisps that drift as they climb; still when calm. */
export function smokeRects(x: number, y: number, t: number, calm: boolean): ArtRect[] {
  const time = calm ? 0 : t
  const out: ArtRect[] = []
  for (let i = 1; i <= SMOKE_ROWS; i++) {
    // Fainter as it climbs, and a different alpha on every row (see the header).
    const color = `rgba(226,220,208,${(0.34 - i * 0.011).toFixed(3)})`
    for (let w = 0; w < 2; w++) {
      const drift = Math.sin(i * 0.33 - time * 1.4 + w * 2.1) * (1 + i * 0.07) + i * 0.16 + w * 3 - 1
      if ((i + w + Math.floor(time * 6)) % 5 === 0) continue // a gap now and then, so it reads as rising
      out.push({ x: Math.round(x + drift), y: y - i, w: 1, h: 1, color })
    }
  }
  return out
}

/**
 * The marker gem every marker kind is drawn as (WorldCanvas), here so that the
 * two kinds this round adds ('door', 'place') can be checked for crosses like
 * the rest of the round's art. The same rectangles, in the same order, as the
 * gem drawn in the street before round 30.
 */
export function gemRects(mx: number, my: number, [bright, dark, spark]: [string, string, string]): ArtRect[] {
  const out: ArtRect[] = []
  for (let i = 0; i < 5; i++) out.push({ x: mx - 1 - i, y: my - 4 + i, w: 3 + i * 2, h: 1, color: dark })
  for (let i = 0; i < 4; i++) out.push({ x: mx - 4 + i, y: my + 1 + i, w: 9 - i * 2, h: 1, color: dark })
  for (let i = 0; i < 4; i++) out.push({ x: mx - 1 - i, y: my - 3 + i, w: 2 + i * 2, h: 1, color: bright })
  for (let i = 0; i < 3; i++) out.push({ x: mx - 3 + i, y: my + 1 + i, w: 7 - i * 2, h: 1, color: bright })
  out.push({ x: mx - 1, y: my - 2, w: 2, h: 3, color: spark })
  out.push({ x: mx - 2, y: my - 1, w: 1, h: 1, color: spark })
  return out
}
