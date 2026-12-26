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
export const GLIDE_SECONDS = 0.9
export const LOOK_SECONDS = 0.6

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

/** Ease in and out, clamped: 0 stays 0, 1 stays 1. */
export function ease(t: number): number {
  const k = t <= 0 ? 0 : t >= 1 ? 1 : t
  return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2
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
