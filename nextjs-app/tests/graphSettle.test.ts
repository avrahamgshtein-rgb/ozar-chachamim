/**
 * The network graph's settle driver (components/viz/graphSettle.ts), run with the REAL
 * d3-force on a synthetic graph (200 nodes, 300 links, the graph's five forces) and a
 * fake clock and scheduler. It checks that the silent settle ends exactly where d3's
 * own timer would have, to the last digit; that slices keep to their budget; cancel;
 * progress; the visible re-layout's pace; the hidden tab; and, in NetworkGraph.tsx's
 * source, that nothing still restarts d3's timer or draws from a 'tick' event.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY } from 'd3'
import type { Simulation } from 'd3'
import { createSettleDriver, REVEAL_ALPHA, ticksRemaining } from '../components/viz/graphSettle'
import type { SettleHooks, SettleScheduler } from '../components/viz/graphSettle'

let passed = 0
let failed = 0
function test(name: string, fn: () => void) {
  try {
    fn()
    console.log(`  ok  ${name}`)
    passed++
  } catch (e) {
    console.log(`  FAIL ${name}`)
    console.log(`       ${(e as Error).message}`)
    failed++
  }
}

// ── A synthetic graph, built the same way every time ────────────────────────
interface N { id: string; period: number; r: number; x?: number; y?: number; fx?: number | null; fy?: number | null }
function makeGraph() {
  let seed = 42
  const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296
  const nodes: N[] = Array.from({ length: 200 }, (_, i) => ({ id: `n${i}`, period: i % 11, r: 5 + (i % 7) }))
  const links: Array<{ source: string; target: string }> = []
  const seen = new Set<string>()
  while (links.length < 300) {
    const a = Math.floor(rnd() * 200), b = Math.floor(rnd() * 200)
    if (a === b || seen.has(`${a}|${b}`)) continue
    seen.add(`${a}|${b}`)
    links.push({ source: `n${a}`, target: `n${b}` })
  }
  return { nodes, links }
}
const W = 1200, H = 800
function makeSim(): { sim: Simulation<N, undefined>; nodes: N[] } {
  const { nodes, links } = makeGraph()
  const sim = forceSimulation(nodes)
    .force('link', forceLink<N, any>(links).id(d => d.id).distance(75).strength(0.35))
    .force('charge', forceManyBody().strength(-120).distanceMax(320))
    .force('x', forceX<N>(d => W * 0.05 + d.period * (W * 0.9 / 10)).strength(0.14))
    .force('y', forceY(H / 2).strength(0.05))
    .force('collide', forceCollide<N>(d => d.r + 5).strength(0.9))
    .stop()
  return { sim, nodes }
}

/** What d3's own timer does: tick, then stop once alpha < alphaMin. */
/** Ticks until alpha first drops under `floor` (the reveal for 0.01). */
function ticksUntil(sim: Simulation<N, undefined>, floor: number): number {
  let n = 0
  do { sim.tick(); n++ } while (sim.alpha() >= floor)
  return n
}
function d3TimerTicks(sim: Simulation<N, undefined>): number {
  let n = 0
  do { sim.tick(); n++ } while (sim.alpha() >= sim.alphaMin())
  return n
}

// ── A fake clock: each tick costs `tickCost` ms; queues run by hand ─────────
function fakeWorld(sim: Simulation<N, undefined>, tickCost: number) {
  let t = 0
  const realTick = sim.tick.bind(sim)
  ;(sim as any).tick = (k?: number) => { t += tickCost; return realTick(k) }
  const macros: Array<{ cb: () => void; live: boolean }> = []
  const frames: Array<{ cb: () => void; live: boolean }> = []
  const sched: SettleScheduler = {
    now: () => t,
    macrotask: cb => { const e = { cb, live: true }; macros.push(e); return () => { e.live = false } },
    frame: cb => { const e = { cb, live: true }; frames.push(e); return () => { e.live = false } },
  }
  const runMacro = () => { const e = macros.shift(); if (e?.live) e.cb(); return !!e }
  /** Advance the clock to the next frame boundary (`gap` ms after the last), then run the frame. */
  const runFrame = (gap = 16.7) => { const e = frames.shift(); if (!e) return false; t += gap; if (e.live) e.cb(); return true }
  const pendingFrames = () => frames.filter(e => e.live).length
  const pendingMacros = () => macros.filter(e => e.live).length
  return { sched, runMacro, runFrame, pendingFrames, pendingMacros, advance: (ms: number) => { t += ms }, now: () => t }
}

function counters(hidden = () => false) {
  const c = { draws: 0, settled: 0, finished: 0, ends: 0, progress: [] as number[], drawTicks: [] as number[], settledAt: -1, progressAtReveal: -1 }
  let ticksOf = () => -1
  const hooks: SettleHooks = {
    draw: () => { c.draws++; c.drawTicks.push(ticksOf()) },
    isHidden: hidden,
    onProgress: p => { c.progress.push(p) },
    onSettled: () => { c.settled++; c.settledAt = ticksOf(); c.progressAtReveal = c.progress[c.progress.length - 1] },
    onFinished: () => { c.finished++ },
    onEnd: () => { c.ends++ },
  }
  return { c, hooks, track: (d: { ticks(): number }) => { ticksOf = () => d.ticks() } }
}

console.log('\ncomponents/viz/graphSettle.ts')

// (a)
test('(a) the silent settle runs exactly d3\'s ticks and ends on d3\'s layout, to the last digit', () => {
  const ref = makeSim()
  const expected = d3TimerTicks(ref.sim)
  const formula = Math.ceil(Math.log(ref.sim.alphaMin()) / Math.log(1 - ref.sim.alphaDecay()))
  assert.equal(expected, 300, 'd3\'s defaults run 300 ticks')
  assert.equal(formula, expected, 'ceil(log(alphaMin) / log(1 - alphaDecay))')
  assert.equal(ticksRemaining(1, ref.sim.alphaMin(), ref.sim.alphaDecay()), expected)

  const { sim, nodes } = makeSim()
  const w = fakeWorld(sim, 0.7)
  const { c, hooks } = counters()
  const drv = createSettleDriver(sim, w.sched, hooks)
  drv.start()
  let guard = 0
  while (w.runMacro() && guard++ < 10000) { /* slices */ }
  assert.equal(drv.phase(), 'idle')
  assert.ok(sim.alpha() < sim.alphaMin())
  assert.equal(drv.ticks(), expected)
  assert.equal(c.settled, 1)
  assert.equal(c.finished, 1)
  assert.equal(c.draws, 2, 'one draw at the reveal, one at the end')
  for (let i = 0; i < nodes.length; i++) {
    assert.equal(nodes[i].x, ref.nodes[i].x, `x of ${nodes[i].id}`)
    assert.equal(nodes[i].y, ref.nodes[i].y, `y of ${nodes[i].id}`)
  }
})

// (b)
test('(b) no slice does more work than its budget plus one tick, and each slice ticks at least once', () => {
  for (const cost of [0.3, 3, 7.9, 20]) {
    const { sim } = makeSim()
    const w = fakeWorld(sim, cost)
    const { hooks } = counters()
    const drv = createSettleDriver(sim, w.sched, hooks, { sliceMs: 8 })
    drv.start()
    let slices = 0
    for (;;) {
      const t0 = w.now(), k0 = drv.ticks()
      if (!w.runMacro()) break
      const spent = w.now() - t0, k = drv.ticks() - k0
      assert.ok(k >= 1, `a slice ran ${k} ticks`)
      assert.ok(spent <= 8 + cost + 1e-9, `slice of ${spent} ms at ${cost} ms a tick`)
      slices++
    }
    assert.equal(drv.ticks(), 300)
    assert.ok(slices >= Math.ceil(300 / (Math.floor(8 / cost) + 1)), `${slices} slices at ${cost} ms`)
  }
})

// (c)
test('(c) cancel: no tick, no draw and no callback afterwards, and a new build starts clean', () => {
  const { sim } = makeSim()
  const w = fakeWorld(sim, 1)
  const { c, hooks } = counters()
  const drv = createSettleDriver(sim, w.sched, hooks)
  drv.start()
  w.runMacro(); w.runMacro()
  const ticks = drv.ticks()
  drv.cancel()
  drv.kick(); drv.show(); drv.start()
  while (w.runMacro()) { /* drain */ }
  while (w.runFrame()) { /* drain */ }
  assert.equal(drv.ticks(), ticks)
  assert.equal(c.draws, 0)
  assert.equal(c.settled, 0)
  assert.equal(c.ends, 0)
  assert.equal(drv.phase(), 'cancelled')

  // cancel in the middle of a visible re-layout too
  const s2 = makeSim(); const w2 = fakeWorld(s2.sim, 1); const k2 = counters()
  const d2 = createSettleDriver(s2.sim, w2.sched, k2.hooks)
  d2.start(); while (w2.runMacro()) { /* settle */ }
  s2.sim.alpha(0.45); d2.kick(); w2.runFrame(); w2.runFrame()
  const draws = k2.c.draws, t2 = d2.ticks()
  d2.cancel()
  while (w2.runFrame()) { /* drain */ }
  assert.equal(k2.c.draws, draws); assert.equal(d2.ticks(), t2); assert.equal(k2.c.ends, 0)

  // a second build (a fresh simulation and driver) is d3's layout again
  const ref = makeSim(); d3TimerTicks(ref.sim)
  const s3 = makeSim(); const w3 = fakeWorld(s3.sim, 1); const k3 = counters()
  const d3 = createSettleDriver(s3.sim, w3.sched, k3.hooks)
  d3.start(); while (w3.runMacro()) { /* settle */ }
  assert.equal(d3.ticks(), 300)
  assert.deepEqual(s3.nodes.map(n => [n.x, n.y]), ref.nodes.map(n => [n.x, n.y]))
})

// (d)
test('(d) progress is monotonic, ends at exactly 1, and survives alpha being raised mid-way', () => {
  const { sim } = makeSim()
  const w = fakeWorld(sim, 1)
  const { c, hooks } = counters()
  const drv = createSettleDriver(sim, w.sched, hooks)
  drv.start()
  let slices = 0, raised = false
  while (w.runMacro()) {
    slices++
    if (slices === 10 && !raised) {
      // what the filter effect does: never cool a settling simulation, but heat it
      sim.alpha(Math.max(sim.alpha(), 0.45)); raised = true
      drv.kick()
    }
  }
  assert.ok(raised)
  assert.ok(drv.ticks() > 300, `alpha raised: more ticks (${drv.ticks()})`)
  for (let i = 1; i < c.progress.length; i++) assert.ok(c.progress[i] >= c.progress[i - 1], `progress went back at ${i}`)
  assert.ok(c.progress.every(p => p >= 0 && p <= 1))
  assert.ok(c.progress.slice(0, -1).every(p => p < 1), 'not 1 before the reveal')
  assert.equal(c.progress[c.progress.length - 1], 1)
  assert.equal(drv.progress(), 1)
  assert.equal(c.draws, 2, 'the kick before the reveal drew nothing: the reveal and the end only')
  assert.equal(w.pendingFrames(), 0, 'and started no frame loop')
})

// (e)
test('(e) visible mode: ticks follow the clock, at least one a frame, capped by the budget, one draw a frame, one end', () => {
  const { sim } = makeSim()
  const w = fakeWorld(sim, 0.5)
  const { c, hooks } = counters()
  const drv = createSettleDriver(sim, w.sched, hooks, { frameBudgetMs: 10 })
  drv.start(); while (w.runMacro()) { /* settle */ }
  const draws0 = c.draws

  // a fast screen: a frame every 16.7 ms, one tick and one draw each
  sim.alpha(0.3); drv.kick(); drv.kick()
  assert.equal(w.pendingFrames(), 1, 'a second kick starts no second loop')
  for (let i = 0; i < 20; i++) {
    const k0 = drv.ticks(), d0 = c.draws
    w.runFrame(16.7)
    assert.equal(drv.ticks() - k0, 1, `frame ${i}`)
    assert.equal(c.draws - d0, 1)
    assert.ok(w.pendingFrames() <= 1)
  }

  // a slow phone: a frame every 100 ms owes 6 ticks
  {
    const k0 = drv.ticks(), d0 = c.draws
    w.runFrame(100)
    assert.equal(drv.ticks() - k0, 6, '100 ms owes 6 ticks')
    assert.equal(c.draws - d0, 1)
  }
  // a very slow frame: 1 s owes 60 ticks, and half the interval (capped at 400 ms) fits them all
  {
    const k0 = drv.ticks()
    w.runFrame(1000)
    assert.equal(drv.ticks() - k0, 60)
    assert.equal(drv.lastBudget(), 400)
  }
  // a tick slower than the whole budget still runs once a frame
  {
    const s2 = makeSim(); const w2 = fakeWorld(s2.sim, 25); const k2 = counters()
    const d2 = createSettleDriver(s2.sim, w2.sched, k2.hooks)
    s2.sim.alpha(0.2); d2.kick()
    const k0 = d2.ticks(); w2.runFrame(200)
    assert.equal(d2.ticks() - k0, 1)
    assert.equal(k2.c.draws, 1)
    d2.cancel()
  }

  // runs to rest: one end callback, then idle with no frame pending
  let guard = 0
  while (w.runFrame(16.7) && guard++ < 5000) { /* run */ }
  assert.equal(c.ends, 1)
  assert.equal(drv.phase(), 'idle')
  assert.ok(sim.alpha() < sim.alphaMin())
  assert.equal(w.pendingFrames(), 0)
  assert.ok(c.draws > draws0)

  // a drag holds alphaTarget at 0.3: the loop keeps going until it is released
  sim.alphaTarget(0.3); drv.kick()
  for (let i = 0; i < 400; i++) w.runFrame(16.7)
  assert.equal(drv.phase(), 'running')
  sim.alphaTarget(0)
  guard = 0
  while (w.runFrame(16.7) && guard++ < 5000) { /* cool */ }
  assert.equal(c.ends, 2)
  assert.equal(drv.phase(), 'idle')
})

// (f)
test('(f) hidden: ticks without draws, then one draw when shown', () => {
  let hidden = true
  const { sim } = makeSim()
  const w = fakeWorld(sim, 1)
  const { c, hooks } = counters(() => hidden)
  const drv = createSettleDriver(sim, w.sched, hooks)
  drv.start(); while (w.runMacro()) { /* settle */ }
  assert.equal(drv.ticks(), 300)
  assert.equal(c.draws, 0)
  assert.equal(c.settled, 1)
  assert.equal(c.finished, 1)
  sim.alpha(0.3); drv.kick()
  let guard = 0
  while (w.runFrame() && guard++ < 5000) { /* run hidden */ }
  assert.ok(drv.ticks() > 300)
  assert.equal(c.draws, 0)
  assert.equal(c.ends, 1)
  hidden = false
  drv.show(); drv.show()
  assert.equal(c.draws, 1, 'one draw on show, not two')
})

// ── Round 2: the reveal at alpha < 0.01, and the frame budget that follows the frames ──

/** Run the settle slice by slice until the reveal; returns the world, the counters, the driver. */
function toReveal(tickCost = 1, hidden = () => false) {
  const m = makeSim()
  const w = fakeWorld(m.sim, tickCost)
  const k = counters(hidden)
  const drv = createSettleDriver(m.sim, w.sched, k.hooks)
  k.track(drv)
  drv.start()
  while (k.c.settled === 0 && w.runMacro()) { /* slices */ }
  return { ...m, w, ...k, drv }
}

test('(h) the reveal is at the exact tick where alpha first drops under 0.01; one draw there, none until the end, one at the end', () => {
  const ref = makeSim()
  const reveal = ticksUntil(ref.sim, REVEAL_ALPHA)
  const total = reveal + ticksUntil(ref.sim, ref.sim.alphaMin())
  assert.equal(total, 300)
  assert.equal(reveal, ticksRemaining(1, REVEAL_ALPHA, ref.sim.alphaDecay()))
  console.log(`       (the reveal is tick ${reveal} of ${total})`)
  const r = toReveal(0.7)
  assert.equal(r.drv.ticks(), reveal, 'no tick past the reveal in the reveal\'s slice')
  assert.equal(r.c.settledAt, reveal)
  assert.deepEqual(r.c.drawTicks, [reveal], 'one draw, at the reveal')
  assert.equal(r.c.settled, 1)
  assert.equal(r.drv.phase(), 'finishing')
  assert.equal(r.c.progressAtReveal, 1, 'the bar is full at the reveal')
  const progressLen = r.c.progress.length
  while (r.w.runMacro()) assert.equal(r.c.draws, r.drv.phase() === 'idle' ? 2 : 1, 'no draw between the reveal and the end')
  assert.deepEqual(r.c.drawTicks, [reveal, total])
  assert.equal(r.c.settled, 1)
  assert.equal(r.c.finished, 1)
  assert.equal(r.c.ends, 0, 'the finish is not a re-layout: no onEnd (no fit animation)')
  assert.equal(r.c.progress.length, progressLen, 'no progress reported after the reveal')
  assert.equal(r.drv.phase(), 'idle')
  assert.equal(r.w.pendingFrames(), 0)
  assert.deepEqual(r.nodes.map(n => [n.x, n.y]), ref.nodes.map(n => [n.x, n.y]), 'the final layout is d3\'s')
})

test('(i) a kick after the reveal that heats the simulation becomes the visible re-layout: no second loop, nothing lost', () => {
  const ref = makeSim()
  const r = toReveal(1)
  // one finishing slice, then the filter effect's kick
  r.w.runMacro()
  const at = r.drv.ticks()
  r.sim.alpha(Math.max(r.sim.alpha(), 0.45)); r.drv.kick(); r.drv.kick()
  assert.equal(r.drv.phase(), 'running')
  assert.equal(r.w.pendingMacros(), 0, 'the silent finish stopped')
  assert.equal(r.w.pendingFrames(), 1, 'one loop')
  let guard = 0
  while (r.w.runFrame(16.7) && guard++ < 5000) assert.ok(r.w.pendingFrames() <= 1)
  assert.equal(r.c.ends, 1)
  assert.equal(r.c.finished, 0)
  assert.equal(r.drv.phase(), 'idle')
  assert.ok(r.sim.alpha() < r.sim.alphaMin())
  assert.ok(r.c.draws > 2, 'drawn every frame')
  // the same ticks as d3 with the same heat at the same tick
  for (let i = 0; i < at; i++) ref.sim.tick()
  ref.sim.alpha(Math.max(ref.sim.alpha(), 0.45))
  d3TimerTicks(ref.sim)
  assert.equal(r.drv.ticks(), at + ticksRemaining(0.45, ref.sim.alphaMin(), ref.sim.alphaDecay()))
  assert.deepEqual(r.nodes.map(n => [n.x, n.y]), ref.nodes.map(n => [n.x, n.y]))
})

test('(i2) a kick after the reveal that does not heat the simulation lets the silent finish run on', () => {
  const ref = makeSim(); d3TimerTicks(ref.sim)
  const r = toReveal(1)
  r.drv.kick()
  assert.equal(r.drv.phase(), 'finishing')
  assert.equal(r.w.pendingFrames(), 0)
  while (r.w.runMacro()) { /* finish */ }
  assert.equal(r.c.draws, 2); assert.equal(r.c.finished, 1); assert.equal(r.c.ends, 0)
  assert.deepEqual(r.nodes.map(n => [n.x, n.y]), ref.nodes.map(n => [n.x, n.y]))
  // a drag's alphaTarget(0.3) does heat it
  const r2 = toReveal(1)
  r2.sim.alphaTarget(0.3); r2.drv.kick()
  assert.equal(r2.drv.phase(), 'running')
  r2.drv.cancel()
})

test('(j) cancel after the reveal: no tick, no draw, no callback', () => {
  const r = toReveal(1)
  r.w.runMacro()
  const t = r.drv.ticks(), d = r.c.draws
  r.drv.cancel(); r.drv.kick(); r.drv.show()
  while (r.w.runMacro()) { /* drain */ }
  while (r.w.runFrame()) { /* drain */ }
  assert.equal(r.drv.ticks(), t); assert.equal(r.c.draws, d)
  assert.equal(r.c.finished, 0); assert.equal(r.c.ends, 0)
  assert.equal(r.drv.phase(), 'cancelled')
})

test('(k) hidden after the reveal: the finish ticks without drawing, and showing draws once', () => {
  let hidden = false
  const ref = makeSim(); d3TimerTicks(ref.sim)
  const r = toReveal(1, () => hidden)
  assert.equal(r.c.draws, 1)
  hidden = true
  while (r.w.runMacro()) { /* finish while hidden */ }
  assert.equal(r.drv.ticks(), 300)
  assert.equal(r.c.draws, 1, 'no draw while hidden')
  assert.equal(r.c.finished, 1)
  r.drv.show()
  assert.equal(r.c.draws, 1, 'still hidden: nothing')
  hidden = false
  r.drv.show(); r.drv.show()
  assert.equal(r.c.draws, 2, 'one draw on show')
  assert.deepEqual(r.nodes.map(n => [n.x, n.y]), ref.nodes.map(n => [n.x, n.y]))
})

/** A visible re-layout from alpha 0.45; each frame's draw costs `gap` ms after the ticking. */
function relayout(tickCost: number, gap: number, opts = {}) {
  const { sim } = makeSim()
  const w = fakeWorld(sim, tickCost)
  const k = counters()
  const drv = createSettleDriver(sim, w.sched, k.hooks, opts)
  sim.alpha(0.45)
  const t0 = w.now()
  drv.kick()
  const budgets: number[] = [], perFrame: number[] = []
  let guard = 0
  while (drv.phase() === 'running' && guard++ < 100000) {
    const k0 = drv.ticks()
    w.runFrame(gap)
    budgets.push(drv.lastBudget()); perFrame.push(drv.ticks() - k0)
  }
  return { ms: w.now() - t0, draws: k.c.draws, ticks: drv.ticks(), ends: k.c.ends, budgets, perFrame }
}

test('(l) slow device (15 ms a tick, 340 ms of drawing a frame): a ~265-tick re-layout in under 12 s and under 25 draws', () => {
  const slow = relayout(15, 340)
  assert.equal(slow.ticks, ticksRemaining(0.45, 0.001, 1 - Math.pow(0.001, 1 / 300)))
  assert.ok(slow.ticks >= 260 && slow.ticks <= 270, `${slow.ticks} ticks from alpha 0.45`)
  assert.equal(slow.ends, 1)
  assert.ok(slow.ms < 12000, `${Math.round(slow.ms)} ms`)
  assert.ok(slow.draws < 25, `${slow.draws} draws`)
  assert.ok(slow.perFrame.every(k => k >= 1))
  console.log(`       (adaptive: ${(slow.ms / 1000).toFixed(1)} s, ${slow.draws} draws, ${Math.max(...slow.perFrame)} ticks in the fullest frame)`)
  const fixed = relayout(15, 340, { frameBudgetCapMs: 10 })
  assert.ok(fixed.ms > 80000, `the fixed 10 ms budget: ${Math.round(fixed.ms)} ms`)
  console.log(`       (a fixed 10 ms budget: ${(fixed.ms / 1000).toFixed(1)} s, ${fixed.draws} draws)`)
})

test('(m) fast device (0.5 ms a tick, 16.7 ms frames): exactly one tick and one draw a frame, budget 10 ms', () => {
  // the fake clock adds the gap after the ticking: 0.5 + 16.2 = a 16.7 ms frame interval
  const fast = relayout(0.5, 16.2)
  assert.ok(fast.perFrame.length > 100)
  // d3's own pace: one tick a frame (the carry of 16.7 vs 16.67 ms adds one tick after ~500 frames)
  assert.ok(fast.perFrame.every(k => k === 1), `ticks a frame: ${[...new Set(fast.perFrame)]}`)
  assert.equal(fast.draws, fast.perFrame.length)
  assert.ok(fast.budgets.every(b => b === 10), `budgets: ${[...new Set(fast.budgets)]}`)
})

test('(n) the budget never exceeds its cap, and a frame always ticks at least once', () => {
  for (const [cost, gap] of [[15, 5000], [400, 3000], [30, 900], [2, 2000]] as const) {
    const r = relayout(cost, gap)
    assert.ok(r.budgets.every(b => b <= 400), `cap at ${cost}/${gap}: ${Math.max(...r.budgets)}`)
    assert.ok(r.perFrame.every(k => k >= 1))
    assert.equal(r.ends, 1)
  }
  const capped = relayout(15, 340, { frameBudgetCapMs: 100 })
  assert.ok(capped.budgets.every(b => b <= 100))
})

// (g)
test('(g) NetworkGraph.tsx: no .restart( and no tick handler; d3\'s timer is stopped at creation', () => {
  const src = readFileSync(new URL('../components/viz/NetworkGraph.tsx', import.meta.url), 'utf8')
  assert.ok(!src.includes('.restart('), 'no .restart( left')
  assert.ok(!/\.on\(\s*['"]tick/.test(src), 'no sim.on(\'tick\')')
  assert.ok(!/sim\.on\(\s*['"]end/.test(src), 'no sim.on(\'end\'): the driver\'s onEnd replaces it')
  assert.ok(/forceSimulation\(nodes\)[\s\S]{0,700}?\.stop\(\)/.test(src), 'the simulation is stopped where it is created')
  assert.ok(/createSettleDriver\(sim,/.test(src))
  assert.ok((src.match(/driverRef\.current\?\.kick\(\)/g) ?? []).length >= 2, 'drag and filter kick the driver')
  assert.ok(src.includes("'ng-scene'") && /\.style\('opacity', 0\)/.test(src), 'the scene is hidden until settled')
  assert.ok(!/setTimeout\([^)]*fitCurrent\(800\)/.test(src) && !src.includes('fitTimer'), 'the 2 s fit timer is gone: one fit, at settling')
  for (const s of ['מסדר את רשת הקשרים…', 'Arranging the network…', 'Выстраиваем сеть связей…']) assert.ok(src.includes(s), s)
})

test('(o) an arrival that opens zoomed in (a deep-linked sage, a filter) waits for the full settle; only the whole network is revealed early', () => {
  const src = readFileSync(new URL('../components/viz/NetworkGraph.tsx', import.meta.url), 'utf8')
  assert.match(src, /revealAlpha: selectedSageId \|\| filteredSages\.length !== sages\.length \? sim\.alphaMin\(\) : REVEAL_ALPHA/)
  // with revealAlpha = alphaMin the reveal is the last tick: nothing moves after it, and the layout is d3's
  const ref = makeSim(); const expected = d3TimerTicks(ref.sim)
  const { sim, nodes } = makeSim(); const w = fakeWorld(sim, 0.7); const { c, hooks, track } = counters()
  const drv = createSettleDriver(sim, w.sched, hooks, { revealAlpha: sim.alphaMin() }); track(drv)
  drv.start(); let guard = 0
  while (w.runMacro() && guard++ < 10000) { /* slices */ }
  assert.equal(drv.phase(), 'idle')
  assert.equal(drv.ticks(), expected)
  assert.equal(c.settled, 1); assert.equal(c.settledAt, expected, 'revealed at the last tick')
  assert.ok(c.drawTicks.every(t => t === expected), 'no draw before the last tick')
  for (let i = 0; i < nodes.length; i++) { assert.equal(nodes[i].x, ref.nodes[i].x); assert.equal(nodes[i].y, ref.nodes[i].y) }
})

console.log(`\n${passed} passed, ${failed} failed`)
if (failed) process.exit(1)
