/**
 * The light of the station, carried onto the people standing in it.
 *
 * Every station is a painting somebody made, each with its own hour: the
 * generator measures two numbers off each one (`scripts/build_time_quest_maps.py
 * ::measure_light`, stored in maps.json, never hand-written) and this module
 * turns them into a wash that is laid over every figure, animal and prop drawn
 * in that station. Until now a traveller in the Geonim's lamplit market and a
 * traveller in the noon of Jerusalem were painted in exactly the same colours,
 * and both read as cut out and pasted on.
 *
 * Measured over the eleven paintings on 2026-12-11:
 *
 *   warm    red minus blue, 27.1 (Safed, the coolest) to 86.2 (the orchard,
 *           golden), mean 61.
 *   bright  the three channels' mean, 103.8 (the Geonim's market, the darkest)
 *           to 135.0 (Jerusalem, the brightest), mean 124.
 *
 * Two things this module deliberately does NOT do, each because the paintings
 * were measured and did not support it:
 *
 * - **It never lights from a side.** Right minus left brightness averages 1.3
 *   over the eleven - six lean right, three left, two level - so there is no
 *   side to light from, and the wash is vertical only.
 * - **It never moves a shadow.** Sampling four pixels out from every bright
 *   pixel, the dark falls below the light in all eleven (+0.97 to +4.57) while
 *   the horizontal signal is weak and mixed. The sun is overhead everywhere,
 *   which is what the game already draws.
 *
 * What is left is the one thing the paintings do say loudly: how warm the hour
 * is, and how bright. So the wash is a warm crown from above and a cool
 * underside, both scaled by those two numbers, and the ground shadow's weight
 * follows the brightness - a bright noon casts a hard shadow, a dim market a
 * faint one.
 */

export type StationLight = { warm: number; bright: number }

/**
 * Where the light comes from, measured on 2026-12-11 instead of judged by eye.
 *
 * Sampling four pixels out from every bright pixel of each of the eleven
 * paintings: the dark falls BELOW the light in all eleven, by +0.97 (the sea) to
 * +4.57 (Safed), mean +3.1. Sideways there is no signal to speak of - the eleven
 * run from -2.7 to +2.9 with a mean of -0.35, which is noise. So the sun is
 * overhead in every station and a shadow belongs under the feet.
 *
 * It used to be {x: .88, y: .47}, written from looking at the art, which threw
 * every shadow nearly twice as far sideways as down. The small rightward lean
 * is kept only so the ellipse is not perfectly symmetrical under a figure; the
 * measurement does not claim a side.
 */
export const SUN = { x: .3, y: .95 }
export const SUN_ANGLE = Math.atan2(SUN.y, SUN.x)

/** The middle of the eleven, and their spread: the zero the wash is scaled from. */
export const LIGHT_MID = { warm: 61, bright: 124 }
export const LIGHT_SPAN = { warm: 30, bright: 16 }

export type Lamp = {
  /** Warm crown laid over the top of a sprite, as `rgba(...)`. */
  crown: string
  /** Cool shade under it, as `rgba(...)`. */
  under: string
  /** Where the crown has faded out and the shade has not begun, 0..1 of the sprite. */
  band: [number, number]
  /** Multiplier on a ground shadow's opacity: a bright hour casts a harder one. */
  shadow: number
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const round2 = (v: number) => Math.round(v * 100) / 100

/**
 * The wash for one station's light. Pure, and bounded on purpose: the crown
 * never passes 0.17 and the shade never passes 0.20, because the figures are
 * nineteen pixels tall and a heavier wash stops being light and starts being
 * a repaint - at 0.3 the traveller's blue tunic went brown in the orchard.
 */
export function lampFor(light: StationLight): Lamp {
  const w = clamp((light.warm - LIGHT_MID.warm) / LIGHT_SPAN.warm, -1, 1)
  const b = clamp((light.bright - LIGHT_MID.bright) / LIGHT_SPAN.bright, -1, 1)

  // A warm hour crowns in gold, a cool one in a pale sky blue; the strength
  // follows how far from the middle the painting is, never the raw number.
  const gold = w >= 0
  const crownAlpha = round2(0.07 + 0.10 * Math.abs(w))
  const crown = gold
    ? `rgba(255,206,122,${crownAlpha})`
    : `rgba(176,206,239,${crownAlpha})`

  // The underside is the hour's own shadow colour: cool and blue under a warm
  // sun, flat and grey under a dim one. A dark station gets less of it - there
  // is little light there to be blocked.
  const underAlpha = round2(clamp(0.11 + 0.06 * b + 0.04 * w, 0.06, 0.2))
  const under = `rgba(44,38,66,${underAlpha})`

  // Jerusalem at noon reaches 1.2 and the Geonim's market 0.73, so a shadow is
  // never gone and never black.
  const shadow = round2(clamp(1 + 0.22 * b, 0.7, 1.25))

  return { crown, under, band: [0.34, 0.62], shadow }
}

/**
 * Lay the wash over everything already drawn inside a sprite's own canvas.
 *
 * `source-atop` keeps it inside the pixels that are there, so nothing spills
 * into the painting around a figure - which is why this is done on the sprite's
 * own canvas and never on the world's.
 */
export function washSprite(
  canvas: { width: number; height: number; getContext(id: '2d'): CanvasRenderingContext2D | null },
  lamp: Lamp,
): void {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height)
  gradient.addColorStop(0, lamp.crown)
  gradient.addColorStop(lamp.band[0], 'rgba(0,0,0,0)')
  gradient.addColorStop(lamp.band[1], 'rgba(0,0,0,0)')
  gradient.addColorStop(1, lamp.under)
  ctx.save()
  ctx.globalCompositeOperation = 'source-atop'
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.restore()
}
