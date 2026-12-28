/**
 * What a service leaves behind after each of its steps, and how long its walks take. Pure: the engine draws
 * whatever this says, so "הקודם" and a replay can never drift from the data.
 */
import type { Actor, Carry, Move, Pose, Service, TempleScene, Vec3 } from './types'

/**
 * A calm walk in amot a second, the seconds spent getting up to it and coming to rest, and the longest a step may
 * take (the walkers speed up to fit).
 */
export const WALK_SPEED = 2.2
/** Backwards, his face to where he came from, a man goes slower, and the step may last longer for it. */
export const BACK_SPEED = 1.4
export const MAX_BACK_STEP_SECONDS = 16
export const WALK_RAMP_SECONDS = 0.7
export const MAX_STEP_SECONDS = 11
/** How far to either side of him a walker's path is averaged, so that a corner is taken as a curve. */
export const CORNER = 0.45

export interface ActorState { at: Vec3; look: Vec3; pose: Pose; carry: Carry; hidden: boolean }
export interface SceneState {
  actors: Record<string, ActorState>
  /** Per flame, in the order of `scene.flames`. */
  flameOn: boolean[]
  /** A flame group is on when any of its flames is. */
  flameGroups: Record<string, boolean>
  /** Visibility of every prim group. */
  groups: Record<string, boolean>
  /** Where smoke rises. */
  smoke: Vec3[]
}

const start = (a: Actor): ActorState => ({
  at: [...a.at], look: [...a.look], pose: a.pose ?? 'stand', carry: a.carry ?? 'none', hidden: a.hidden ?? false,
})

/** The points a move walks, from where the actor is. One point means he stays. */
export function movePath(from: Vec3, m: Move): Vec3[] {
  return [from, ...(m.via ?? []), ...(m.to ? [m.to] : [])]
}

export function pathLength(path: Vec3[]): number {
  let n = 0
  for (let i = 1; i < path.length; i++) n += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1], path[i][2] - path[i - 1][2])
  return n
}

/** The point `distance` along a path, into `at`; `dir` gets the direction of that leg (unchanged when standing). */
export function alongPath(path: Vec3[], distance: number, at: Vec3, dir: Vec3): void {
  let left = Math.max(0, distance)
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i]
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    if (len < 1e-6) continue
    dir[0] = b[0] - a[0]; dir[1] = b[1] - a[1]; dir[2] = b[2] - a[2]
    if (left <= len) {
      for (let k = 0; k < 3; k++) at[k] = a[k] + (b[k] - a[k]) * (left / len)
      return
    }
    left -= len
  }
  const end = path[path.length - 1]
  at[0] = end[0]; at[1] = end[1]; at[2] = end[2]
}

/**
 * The point `distance` along a path with its corners rounded (the middle of three points close together), and the
 * way he is heading there. The two ends are exactly the path's.
 */
export function roundedPath(path: Vec3[], length: number, distance: number, at: Vec3, dir: Vec3): void {
  const d = Math.min(length, Math.max(0, distance))
  const w = Math.min(CORNER, d, length - d)
  const before: Vec3 = [0, 0, 0], after: Vec3 = [0, 0, 0], here: Vec3 = [0, 0, 0], unused: Vec3 = [0, 0, 0]
  alongPath(path, d, here, unused)
  alongPath(path, d - w, before, unused)
  alongPath(path, d + w, after, unused)
  for (let k = 0; k < 3; k++) at[k] = (before[k] + here[k] + after[k]) / 3
  // the heading is taken over a fixed reach, also at the ends, so he turns into a new leg gradually
  alongPath(path, Math.max(0, d - CORNER), before, unused)
  alongPath(path, Math.min(length, d + CORNER), after, unused)
  if (Math.hypot(after[0] - before[0], after[2] - before[2]) > 1e-6) for (let k = 0; k < 3; k++) dir[k] = after[k] - before[k]
}

/** Where a walk leaves him facing: onwards, the way his last leg went, or (walking backwards) west, to the Holy of Holies. */
function facingAfter(path: Vec3[], back = false): Vec3 | null {
  const end = path[path.length - 1]
  if (back) return [end[0], end[1] + 2.5, end[2] - 3]
  for (let i = path.length - 2; i >= 0; i--) {
    const dx = end[0] - path[i][0], dz = end[2] - path[i][2]
    const len = Math.hypot(dx, dz)
    if (len > 1e-6) return [end[0] + (dx / len) * 3, end[1] + 2.5, end[2] + (dz / len) * 3]
  }
  return null
}

/** The state before the first step (index -1, or no service), or after steps 0..index. */
export function stateAfter(scene: TempleScene, service: Service | null, index: number): SceneState {
  const actors: Record<string, ActorState> = {}
  for (const a of scene.actors) actors[a.id] = start(a)
  const flameOn = scene.flames.map(f => !f.off)
  const groups: Record<string, boolean> = {}
  for (const p of scene.prims) if (p.g) groups[p.g] = !p.g.endsWith('?')
  let smoke: Vec3[] = []

  const last = service ? Math.min(index, service.steps.length - 1) : -1
  for (let i = 0; i <= last; i++) {
    const step = service!.steps[i]
    for (const m of step.moves) {
      const a = actors[m.actor]
      if (!a) continue
      const path = movePath(a.at, m)
      if (path.length > 1) {
        const facing = facingAfter(path, m.back)
        a.at = [...path[path.length - 1]]
        if (facing) a.look = facing
      }
      if (m.look) a.look = [...m.look]
      if (m.pose) a.pose = m.pose
      if (m.carry) a.carry = m.carry
      if (m.hidden !== undefined) a.hidden = m.hidden
    }
    for (const f of step.fx ?? []) {
      if (f.k === 'flames') scene.flames.forEach((flame, n) => { if (flame.group === f.group) flameOn[n] = f.on })
      else if (f.k === 'group') groups[f.g] = f.on
      else {
        // "off" puts out whatever rises within two amot of the point
        smoke = smoke.filter(s => Math.hypot(s[0] - f.at[0], s[1] - f.at[1], s[2] - f.at[2]) > (f.on ? 0.01 : 2))
        if (f.on) smoke.push([...f.at])
      }
    }
  }

  const flameGroups: Record<string, boolean> = {}
  scene.flames.forEach((f, n) => { if (f.group) flameGroups[f.group] = flameGroups[f.group] || flameOn[n] })
  return { actors, flameOn, flameGroups, groups, smoke }
}

/** `after`: seconds he waits before setting out; `seconds`: how long the walk itself takes. */
export interface Walk { actor: string; path: Vec3[]; length: number; seconds: number; after: number; back: boolean }

/** The walks of step `index` and how long the step lasts: a calm pace, all of them scaled to end within the longest step. */
export function stepWalks(scene: TempleScene, service: Service, index: number): { walks: Walk[]; seconds: number } {
  const before = stateAfter(scene, service, index - 1)
  const walks: Walk[] = []
  for (const m of service.steps[index]?.moves ?? []) {
    const a = before.actors[m.actor]
    if (!a) continue
    const path = movePath(a.at, m)
    const length = pathLength(path)
    const back = !!m.back
    if (length > 1e-6) walks.push({ actor: m.actor, path, length, back, after: m.after ?? 0, seconds: length / (back ? BACK_SPEED : WALK_SPEED) + WALK_RAMP_SECONDS })
  }
  // a wait is kept as written; only the walking is hurried to fit
  const limit = walks.some(w => w.back) ? MAX_BACK_STEP_SECONDS : MAX_STEP_SECONDS
  const scale = walks.reduce((n, w) => Math.min(n, Math.max(1, limit - w.after) / w.seconds), 1)
  for (const w of walks) w.seconds *= scale
  return { walks, seconds: walks.reduce((n, w) => Math.max(n, w.after + w.seconds), 0) }
}
