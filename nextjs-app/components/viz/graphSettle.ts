/**
 * The one driver that steps the network graph's force simulation.
 *
 * d3-force's own timer runs one tick per animation frame and the graph used to
 * redraw ~545 circles and ~830 curves on every one of them: on a throttled
 * phone the visitor watched the layout crawl into place at 2-3 frames a second
 * for a minute. Here d3's timer is never left running (the caller stops it
 * right after `forceSimulation()`), and this module calls `sim.tick()` itself:
 *
 * - **Silent settle** (the first build), in two parts:
 *   - `settling`: ticks in slices of about `sliceMs` (at least one tick a
 *     slice), yielding through a macrotask between slices so input and paint go
 *     on, drawing nothing, until alpha first drops under `revealAlpha` (0.01:
 *     tick 200 of d3's 300). Then it draws once and calls `onSettled` (the
 *     caller fits and fades the scene in). The last 100 ticks move almost every
 *     node by less than a screen pixel, so the visitor need not wait for them.
 *   - `finishing`: the same silent slices go on until alpha < alphaMin, then
 *     one more draw and `onFinished`. The ticks are exactly the ones d3's timer
 *     would have run (tick, then stop once alpha < alphaMin), so the final
 *     layout is d3's to the last digit.
 * - **Visible re-layout** (`kick()`: a filter, a drag), phase `running`: on
 *   each animation frame it runs the ticks real time owes at d3's pace of 60 a
 *   second (at least one), then draws once. The ticking budget of a frame
 *   follows what a frame really costs: `frameBudgetMs` on a fast screen (one
 *   tick, one draw a frame, as d3 did), up to half the last frame-to-frame
 *   interval (capped by `frameBudgetCapMs`) where drawing is slow, so a slow
 *   phone spends about as long ticking as drawing and finishes in seconds.
 *   A kick in the `finishing` part that heats the simulation turns it into
 *   such a re-layout from there; one that does not lets it finish.
 * - **Hidden** (another tab in front): ticks, no draw; `show()` draws once.
 *
 * Pure: no DOM and no d3 import. The simulation, the clock and the scheduler
 * come in as arguments, so the tests drive it with the real d3-force and a
 * fake clock.
 */

/** The part of a d3 `Simulation` the driver uses. */
export interface SimLike {
  tick(iterations?: number): unknown
  alpha(): number
  alphaMin(): number
  alphaDecay(): number
  alphaTarget(): number
}

export interface SettleScheduler {
  /** Milliseconds, monotonic. */
  now(): number
  /** Run `cb` in a later macrotask (not an animation frame); returns a cancel. */
  macrotask(cb: () => void): () => void
  /** Run `cb` on the next animation frame; returns a cancel. */
  frame(cb: () => void): () => void
}

export interface SettleHooks {
  /** Write the simulation's positions into the scene (once per frame at most). */
  draw(): void
  /** True while the graph cannot be seen (its tab is not in front). */
  isHidden(): boolean
  /** Silent settle only: the share of the work before the reveal, 0..1, never going back. */
  onProgress?(p: number): void
  /** The reveal: the layout is close enough to rest and has been drawn (unless hidden). */
  onSettled(): void
  /** The silent settle's last ticks are done and drawn (no fit, no fade). */
  onFinished?(): void
  /** A visible re-layout came to rest (what d3's 'end' event was). */
  onEnd?(): void
}

export interface SettleOptions {
  /** Work per silent slice, ms. */
  sliceMs?: number
  /** Ticking per visible frame on a fast screen, ms (the least budget). */
  frameBudgetMs?: number
  /** The most ticking a visible frame may do, however slow the frames, ms. */
  frameBudgetCapMs?: number
  /** d3's own pace: one tick a frame at 60 frames a second. */
  tickMs?: number
  /** The silent settle shows the network once alpha drops under this. */
  revealAlpha?: number
}

export const REVEAL_ALPHA = 0.01

/**
 * `settling`: silent, before the reveal; `finishing`: shown, the last ticks
 * still run silently; `running`: a visible re-layout; `idle`: at rest.
 */
export type SettlePhase = 'settling' | 'finishing' | 'running' | 'idle' | 'cancelled'

export interface SettleDriver {
  /** Begin the silent settle. */
  start(): void
  /** What `.restart()` was: run (visible) until alpha < alphaMin. */
  kick(): void
  /** The graph came into view: draw once if a draw was skipped while hidden. */
  show(): void
  /** Stop for good: no tick, no draw, no callback afterwards. */
  cancel(): void
  phase(): SettlePhase
  progress(): number
  /** Ticks run so far (all phases). */
  ticks(): number
  /** The ticking budget the last visible frame had, ms. */
  lastBudget(): number
}

/**
 * Ticks still needed from the current alpha until it drops under `floor`, as
 * d3 counts them (it ticks, then checks). Infinity when the target keeps alpha up.
 */
export function ticksRemaining(alpha: number, floor: number, alphaDecay: number, alphaTarget = 0): number {
  if (alpha < floor) return 0
  if (alphaTarget >= floor || alphaDecay <= 0) return Infinity
  const n = Math.ceil(Math.log((floor - alphaTarget) / (alpha - alphaTarget)) / Math.log(1 - alphaDecay))
  return Math.max(1, n)
}

export function createSettleDriver(sim: SimLike, sched: SettleScheduler, hooks: SettleHooks, opts: SettleOptions = {}): SettleDriver {
  const sliceMs = opts.sliceMs ?? 8
  const frameBudgetMs = opts.frameBudgetMs ?? 10
  const frameBudgetCapMs = Math.max(frameBudgetMs, opts.frameBudgetCapMs ?? 400)
  const tickMs = opts.tickMs ?? 1000 / 60
  const revealAlpha = opts.revealAlpha ?? REVEAL_ALPHA

  let phase: SettlePhase = 'idle'
  let cancelPending: (() => void) | null = null
  let ticks = 0
  let settleTicks = 0
  let progress = 0
  /** A draw was skipped because the graph was hidden. */
  let owed = false
  /** Visible mode: the time of the last frame (null right after a kick), the ticks owed but not run. */
  let lastFrame: number | null = null
  let carry = 0
  let budget = frameBudgetMs

  const below = (floor: number) => sim.alpha() < floor
  const settled = () => below(sim.alphaMin())
  const hot = () => sim.alpha() >= revealAlpha || sim.alphaTarget() >= revealAlpha
  const tickOnce = () => { sim.tick(); ticks++ }

  const draw = () => {
    if (hooks.isHidden()) { owed = true; return }
    owed = false
    hooks.draw()
  }

  const reportProgress = () => {
    const rest = ticksRemaining(sim.alpha(), revealAlpha, sim.alphaDecay(), sim.alphaTarget())
    const p = Number.isFinite(rest) ? settleTicks / (settleTicks + rest) : progress
    // never backwards (alpha raised mid-way), never 1 before the reveal
    progress = Math.min(Math.max(progress, p), 0.999)
    hooks.onProgress?.(progress)
  }

  const finish = () => {
    phase = 'idle'
    draw()
    hooks.onFinished?.()
  }

  const slice = () => {
    cancelPending = null
    if (phase !== 'settling' && phase !== 'finishing') return
    const floor = phase === 'settling' ? revealAlpha : sim.alphaMin()
    const t0 = sched.now()
    do { tickOnce(); if (phase === 'settling') settleTicks++ } while (!below(floor) && sched.now() - t0 < sliceMs)
    if (phase === 'settling') {
      if (!below(revealAlpha)) {
        reportProgress()
        cancelPending = sched.macrotask(slice)
        return
      }
      progress = 1
      hooks.onProgress?.(1)
      draw()
      phase = 'finishing'
      hooks.onSettled()
      if (phase !== 'finishing') return // cancelled, or kicked into a visible re-layout, by onSettled
      if (settled()) { phase = 'idle'; hooks.onFinished?.(); return }
    } else if (settled()) {
      finish()
      return
    }
    cancelPending = sched.macrotask(slice)
  }

  const frame = () => {
    cancelPending = null
    if (phase !== 'running') return
    const t0 = sched.now()
    if (lastFrame === null) {
      // the first frame after a kick: no interval to go by yet
      budget = frameBudgetMs
      carry += 1
    } else {
      const interval = Math.max(0, t0 - lastFrame)
      budget = Math.min(frameBudgetCapMs, Math.max(frameBudgetMs, interval / 2))
      carry += interval / tickMs
    }
    lastFrame = t0
    const owedTicks = Math.max(1, Math.floor(carry))
    let k = 0
    do { tickOnce(); k++ } while (k < owedTicks && !settled() && sched.now() - t0 < budget)
    // what the budget cut is dropped, not carried: a device that cannot keep
    // up runs slower rather than falling ever further behind
    carry = k < owedTicks ? 0 : Math.max(0, carry - k)
    draw()
    if (settled()) {
      phase = 'idle'
      hooks.onEnd?.()
      return
    }
    cancelPending = sched.frame(frame)
  }

  const run = () => {
    phase = 'running'
    lastFrame = null
    carry = 0
    cancelPending = sched.frame(frame)
  }

  return {
    start() {
      if (phase === 'cancelled' || phase === 'settling') return
      cancelPending?.()
      phase = 'settling'
      settleTicks = 0
      progress = 0
      hooks.onProgress?.(0)
      cancelPending = sched.macrotask(slice)
    },
    kick() {
      if (phase === 'idle') { run(); return }
      // after the reveal: a kick that heats the simulation is a visible
      // re-layout from here on (the same ticks, now drawn every frame); one
      // that does not lets the silent finish run on
      if (phase === 'finishing' && hot()) {
        cancelPending?.()
        cancelPending = null
        run()
      }
      // before the reveal, or while running: the loop that runs carries it
    },
    show() {
      if (phase === 'cancelled' || !owed) return
      draw()
    },
    cancel() {
      phase = 'cancelled'
      cancelPending?.()
      cancelPending = null
    },
    phase: () => phase,
    progress: () => progress,
    ticks: () => ticks,
    lastBudget: () => budget,
  }
}
