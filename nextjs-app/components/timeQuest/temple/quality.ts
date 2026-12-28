/**
 * How much a Temple window draws, by the device it is on: three tiers, a first guess from the screen and the finger,
 * and a watch on the real frame times that only ever steps down. Pure (no DOM, no three.js).
 */
export type Tier = 'high' | 'medium' | 'low'

export interface TierSettings {
  /** The most pixels drawn for one pixel of the page. */
  pixelRatio: number
  /** The side of the shadow map; 0 draws no shadows. */
  shadowMap: number
  /** Soft contact shade, glow around the flames and smoothed edges. */
  post: boolean
  /** The side of the drawn surfaces. */
  textureSize: 512 | 1024
}

const SETTINGS: Record<Tier, TierSettings> = {
  high: { pixelRatio: 2, shadowMap: 2048, post: true, textureSize: 1024 },
  medium: { pixelRatio: 1.5, shadowMap: 1024, post: false, textureSize: 512 },
  low: { pixelRatio: 1, shadowMap: 0, post: false, textureSize: 512 },
}

export const tierSettings = (tier: Tier): TierSettings => SETTINGS[tier]
export const lowerTier = (tier: Tier): Tier => (tier === 'high' ? 'medium' : 'low')

/** A phone or a tablet starts in the middle; a wide screen with a mouse starts high. */
export function startTier(device: { width: number; touch: boolean; memory?: number }): Tier {
  return device.touch || device.width < 700 || (device.memory !== undefined && device.memory <= 4) ? 'medium' : 'high'
}

export const SLOW_MS = 28
export const SAMPLES = 60
export const WARMUP_SECONDS = 1
export const MAX_STEPS = 2

export interface Governor {
  readonly tier: Tier
  /** While true the window is being measured, so the loop draws every frame instead of resting between them. */
  measuring(seconds: number): boolean
  /**
   * The time between two frames drawn one after the other, `seconds` after the first picture. Returns the new tier
   * when the median of a batch of them is too slow, else null. It never goes up again.
   */
  sample(ms: number, seconds: number): Tier | null
}

export function createGovernor(start: Tier): Governor {
  let tier = start, steps = 0, since = 0, settled = false
  let times: number[] = []
  const open = (seconds: number) => steps < MAX_STEPS && tier !== 'low' && seconds - since >= WARMUP_SECONDS
  return {
    get tier() { return tier },
    measuring: seconds => !settled && open(seconds),
    sample(ms, seconds) {
      if (!open(seconds) || !(ms > 0) || ms > 250) return null
      times.push(ms)
      if (times.length < SAMPLES) return null
      const median = [...times].sort((a, b) => a - b)[SAMPLES >> 1]
      times = []
      if (median <= SLOW_MS) { settled = true; return null }
      tier = lowerTier(tier)
      steps++
      since = seconds
      settled = false
      return tier
    },
  }
}
