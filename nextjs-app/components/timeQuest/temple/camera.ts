/**
 * The camera of a Temple window as plain numbers: where the eyes are, where they face, where a point of the
 * scene lands on the screen. Pure (no DOM, no three.js), so it is tested without a graphics card.
 *
 * The angles are those of a three.js camera with rotation order 'YXZ': yaw 0 looks towards -z (west, into
 * the Heichal), a positive yaw turns the head left, a positive pitch raises the eyes.
 */
import type { Prim, Vec3 } from './types'

const DEG = Math.PI / 180

export const PITCH_MIN = -50 * DEG
export const PITCH_MAX = 65 * DEG
export const BASE_VFOV = 60
export const MIN_HFOV = 75
export const MAX_VFOV = 95
/** Walking the eyes: about three amot a second, never a hurried or a dragging walk. */
export const GLIDE_SPEED = 3
export const GLIDE_MIN = 1.8
export const GLIDE_MAX = 5
/** Turning them: at most this fast at the peak, in not less than and not more than these seconds. */
export const TURN_RATE = 70 * DEG
export const TURN_MIN = 0.9
export const TURN_MAX = 2.4
/** The share of a move spent speeding up (and again slowing down). */
export const RAMP = 0.3

export interface Angles { yaw: number; pitch: number }
/** A camera as the projection needs it. `vfov` is in degrees, as three.js takes it. */
export interface View { x: number; y: number; z: number; yaw: number; pitch: number; vfov: number; w: number; h: number }

/** The vertical field of view for a canvas of this shape: at least 75° across a narrow one, never past 95° up and down. */
export function verticalFov(aspect: number): number {
  if (!(aspect > 0) || !Number.isFinite(aspect)) return BASE_VFOV
  const needed = 2 * Math.atan(Math.tan((MIN_HFOV * DEG) / 2) / aspect) / DEG
  return Math.min(MAX_VFOV, Math.max(BASE_VFOV, needed))
}

export const clampPitch = (p: number): number => Math.min(PITCH_MAX, Math.max(PITCH_MIN, p))

/** The angles that face `to` from `eye` (the pitch already clamped). */
export function anglesTo(eye: Vec3, to: Vec3): Angles {
  const dx = to[0] - eye[0], dy = to[1] - eye[1], dz = to[2] - eye[2]
  const flat = Math.hypot(dx, dz)
  if (flat < 1e-9 && Math.abs(dy) < 1e-9) return { yaw: 0, pitch: 0 }
  return { yaw: flat < 1e-9 ? 0 : Math.atan2(-dx, -dz), pitch: clampPitch(Math.atan2(dy, flat)) }
}

/** The short way round from one yaw to another, in (-π, π]. */
export function turn(from: number, to: number): number {
  let d = (to - from) % (2 * Math.PI)
  if (d > Math.PI) d -= 2 * Math.PI
  if (d <= -Math.PI) d += 2 * Math.PI
  return d
}

/**
 * Projects a point of the scene to canvas pixels, into `out` (reused by the loop, so nothing is allocated).
 * `visible` is false behind the camera and outside the canvas.
 */
export function project(v: View, p: Vec3, out: { x: number; y: number; visible: boolean }): { x: number; y: number; visible: boolean } {
  const dx = p[0] - v.x, dy = p[1] - v.y, dz = p[2] - v.z
  const cy = Math.cos(v.yaw), sy = Math.sin(v.yaw), cp = Math.cos(v.pitch), sp = Math.sin(v.pitch)
  const x = dx * cy - dz * sy
  const z1 = dx * sy + dz * cy
  const y = dy * cp + z1 * sp
  const depth = dy * sp - z1 * cp
  if (!(depth > 0.1) || !(v.w > 0) || !(v.h > 0)) { out.x = 0; out.y = 0; out.visible = false; return out }
  const t = Math.tan((v.vfov * DEG) / 2)
  out.x = (x / (depth * t * (v.w / v.h)) + 1) * v.w / 2
  out.y = (1 - y / (depth * t)) * v.h / 2
  out.visible = out.x >= 0 && out.x <= v.w && out.y >= 0 && out.y <= v.h
  return out
}

/**
 * The height of the floor under (x, z): the top of the highest broad, low, grounded box that covers it (a pavement,
 * a step, a raised strip of the court). The eyes stand `scene.eye` above it; on a floor at 0 that is `y = eye`.
 */
export function floorAt(prims: Prim[], x: number, z: number): number {
  let top = 0
  for (const p of prims) {
    if (p.k !== 'box' || p.g) continue
    const { lo, hi } = p
    if (x < lo[0] || x > hi[0] || z < lo[2] || z > hi[2]) continue
    if (hi[0] - lo[0] < 2 || hi[2] - lo[2] < 2) continue
    if (lo[1] <= 3 && hi[1] <= 4 && hi[1] > top) top = hi[1]
  }
  return top
}

// ---------- calm movement ----------

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/**
 * Where a move is (0..1) at time `k` (0..1): it speeds up softly over `ramp` of the time, goes at one speed, and
 * slows down softly. Speed and its change are both nothing at the two ends; the top speed is 1 / (1 - ramp) of the average.
 */
export function glideEase(k: number, ramp = RAMP): number {
  if (k <= 0) return 0
  if (k >= 1) return 1
  const r = clamp(ramp, 1e-3, 0.5)
  if (k > 1 - r) return 1 - glideEase(1 - k, r)
  if (k >= r) return (k - r / 2) / (1 - r)
  const u = k / r
  return (r * (u * u * u - (u * u * u * u) / 2)) / (1 - r)
}

const PEAK = 1 / (1 - RAMP)

export const walkSeconds = (distance: number): number => clamp(distance / GLIDE_SPEED, GLIDE_MIN, GLIDE_MAX)
export const turnSeconds = (angle: number): number => clamp((Math.abs(angle) * PEAK) / TURN_RATE, TURN_MIN, TURN_MAX)

export interface Pose6 { eye: Vec3; yaw: number; pitch: number }
export interface Velocity { eye: Vec3; yaw: number; pitch: number }
export interface GlidePlan {
  seconds: number
  /** The eyes at time `k` (0..1) into `out`. */
  at(k: number, out: Pose6): Pose6
  /** Turn to other angles from time `k` on, without a jump. */
  retarget(angles: Angles, k: number): void
}

const WALK_TURN_OUT = 0.45, WALK_TURN_IN = 0.3, MAX_LEAN = 60 * DEG, DETOUR = 100 * DEG

/**
 * A move of the eyes from `from` to the point `to`, ending on `angles`. When walking, the eyes first lean towards the way
 * and then settle on what is there to see; when that would swing them about, they turn straight across. `carried` is
 * the speed the eyes had when this move interrupts another: it dies away, so nothing jumps.
 */
export function planGlide(from: Pose6, to: Vec3, angles: Angles, walk: boolean, carried?: Velocity | null): GlidePlan {
  const start: Pose6 = { eye: [...from.eye], yaw: from.yaw, pitch: from.pitch }
  const distance = Math.hypot(to[0] - start.eye[0], to[1] - start.eye[1], to[2] - start.eye[2])
  let lean = 0, rest = turn(start.yaw, angles.yaw)
  if (walk && Math.hypot(to[0] - start.eye[0], to[2] - start.eye[2]) > 3) {
    const way = anglesTo(start.eye, [to[0], start.eye[1], to[2]]).yaw
    const mid = angles.yaw + clamp(turn(angles.yaw, way), -MAX_LEAN, MAX_LEAN)
    const out = turn(start.yaw, mid), back = turn(mid, angles.yaw)
    if (Math.abs(out) + Math.abs(back) <= Math.abs(rest) + DETOUR) { lean = out; rest = back }
  }
  let endPitch = angles.pitch
  const fix = { yaw: 0, pitch: 0, from: 1 }
  const seconds = !walk ? turnSeconds(Math.hypot(rest, endPitch - start.pitch)) : clamp(Math.max(
    walkSeconds(distance),
    (Math.abs(lean) * PEAK) / (TURN_RATE * WALK_TURN_OUT),
    (Math.abs(rest) * PEAK) / (TURN_RATE * (lean ? 1 - WALK_TURN_IN : 1)),
  ), GLIDE_MIN, GLIDE_MAX)
  const at = (k: number, out: Pose6): Pose6 => {
    const e = glideEase(k)
    // what is left of the speed it came with: it starts at that speed and is gone by the end
    const c = carried && k > 0 && k < 1 ? k * Math.pow(1 - k, 3) * seconds : 0
    for (let i = 0; i < 3; i++) out.eye[i] = start.eye[i] + (to[i] - start.eye[i]) * e + (c ? carried!.eye[i] * c : 0)
    out.yaw = start.yaw + (lean
      ? lean * glideEase(k / WALK_TURN_OUT) + rest * glideEase((k - WALK_TURN_IN) / (1 - WALK_TURN_IN))
      : rest * e) + (c ? carried!.yaw * c : 0)
    out.pitch = start.pitch + (endPitch - start.pitch) * e + (c ? carried!.pitch * c : 0)
    if (fix.yaw || fix.pitch) {
      const left = 1 - glideEase((k - fix.from) / Math.max(1e-3, 1 - fix.from))
      out.yaw += fix.yaw * left
      out.pitch += fix.pitch * left
    }
    return out
  }
  const probe: Pose6 = { eye: [0, 0, 0], yaw: 0, pitch: 0 }
  return {
    seconds,
    at,
    retarget(next, k) {
      const before = at(k, probe)
      const yaw = before.yaw, pitch = before.pitch
      fix.yaw = fix.pitch = 0
      rest += turn(start.yaw + lean + rest, next.yaw)
      endPitch = next.pitch
      const after = at(k, probe)
      fix.yaw = turn(after.yaw, yaw)
      fix.pitch = pitch - after.pitch
      fix.from = k
    },
  }
}

// ---------- cut walls ----------

/** The box a prim fills. */
export function primBounds(p: Prim): { lo: Vec3; hi: Vec3 } {
  if (p.k === 'box' || p.k === 'slope' || p.k === 'drape') return { lo: p.lo, hi: p.hi }
  if (p.k === 'cyl') {
    const r = Math.max(p.r, p.rTop ?? p.r)
    return { lo: [p.at[0] - r, p.at[1], p.at[2] - r], hi: [p.at[0] + r, p.at[1] + p.h, p.at[2] + r] }
  }
  if (p.k === 'rod') return { lo: [0, 1, 2].map(i => Math.min(p.a[i], p.b[i]) - p.r) as Vec3, hi: [0, 1, 2].map(i => Math.max(p.a[i], p.b[i]) + p.r) as Vec3 }
  if (p.k === 'cherub') return { lo: [p.at[0] - p.h / 2, p.at[1], p.at[2] - p.h / 2], hi: [p.at[0] + p.h / 2, p.at[1] + p.h, p.at[2] + p.h / 2] }
  const r = typeof p.r === 'number' ? [p.r, p.r, p.r] : p.r
  return { lo: [p.at[0] - r[0], p.at[1] - r[1], p.at[2] - r[2]], hi: [p.at[0] + r[0], p.at[1] + r[1], p.at[2] + r[2]] }
}

/**
 * The part of a move (times 0..1) during which the eyes are in or within `near` of any of the boxes, or null when the
 * way never comes there. A wall is taken down as the eyes reach it and put back once they are clear of it.
 */
export function crossing(plan: GlidePlan, boxes: { lo: Vec3; hi: Vec3 }[], near = 1.2): [number, number] | null {
  const p: Pose6 = { eye: [0, 0, 0], yaw: 0, pitch: 0 }
  let first = -1, last = -1
  for (let n = 0; n <= 100; n++) {
    plan.at(n / 100, p)
    const inside = boxes.some(b => [0, 1, 2].every(i => p.eye[i] > b.lo[i] - near && p.eye[i] < b.hi[i] + near))
    if (!inside) continue
    if (first < 0) first = n / 100
    last = n / 100
  }
  return first < 0 ? null : [first, last]
}
