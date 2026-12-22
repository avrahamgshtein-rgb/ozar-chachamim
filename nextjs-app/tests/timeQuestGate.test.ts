import { deepEqual, equal, ok } from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { getAllSages, getSageById } from '../lib/serverData'
import { buildTimeQuest } from '../lib/timeQuest'
import { ALL_PERIODS, type Period } from '../lib/types'
import {
  CALM_GATE, FLASH, GATE, GOLD, PALETTE_STEPS, blendAt, canSkip, gateFrame, gateLength, gatePalette, gatePhase,
  gateText, paletteOf, switchTime, type GateFrame,
} from '../components/timeQuest/gate'
import {
  ARRIVAL_CHORD, D_DORIAN, GATE_ARPEGGIO, MASTER_GAIN, SCORE, cueLength, freq, soundChosen, type CueName,
} from '../components/timeQuest/sfx'
import { HALL_PARTS, hallRects } from '../components/timeQuest/hallArt'
import { HALL_PART_ORDER, type HallPartId } from '../components/timeQuest/hallTypes'
import { viewSize } from '../components/timeQuest/world'

const STAGES = [viewSize(390, 312), viewSize(820, 461), viewSize(1180, 600)]
const ENDS = { from: 'patriarchs' as Period, to: 'exodus' as Period }
const TIMES = (step: number, len: number = GATE.total) => Array.from({ length: Math.ceil(len / step) }, (_, i) => i * step)

// ---------- a grid, and a cross detector over it ----------

type Grid = { w: number; h: number; px: (string | null)[] }
function raster(frame: Pick<GateFrame, 'rects'>, w: number, h: number): Grid {
  const px: (string | null)[] = new Array(w * h).fill(null)
  for (const r of frame.rects) {
    for (let y = Math.max(0, r.y); y < Math.min(h, r.y + r.h); y++)
      for (let x = Math.max(0, r.x); x < Math.min(w, r.x + r.w); x++) px[y * w + x] = r.color
  }
  return { w, h, px }
}

/**
 * A cross is a plus of one colour: a centre block with an arm block on each of
 * its four sides, and none of that colour in the four corner blocks. Blocks are
 * 1 to 3 pixels on each axis, independently, so a 1 px plus sparkle, a 2 px one
 * and a Latin cross of a 2 px post and a 1 px beam are all found (the same
 * geometry the Beit Midrash test forbids, read off pixels instead of rects).
 */
function findCross(g: Grid): string | null {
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

test('the cross detector catches a planted plus, a 2 px plus and the old Latin cross', () => {
  const plant = (rects: { x: number; y: number; w: number; h: number }[]) =>
    raster({ rects: rects.map(r => ({ ...r, color: '#fff' })) }, 40, 40)
  ok(findCross(plant([{ x: 10, y: 9, w: 1, h: 3 }, { x: 9, y: 10, w: 3, h: 1 }])), 'a 1 px plus')
  ok(findCross(plant([{ x: 10, y: 8, w: 2, h: 6 }, { x: 8, y: 10, w: 6, h: 2 }])), 'a 2 px plus')
  // The Beit Midrash's first cornerstone mark (a 2x5 post, a 6x1 beam), moved into the grid.
  ok(findCross(plant([{ x: 17, y: 20, w: 2, h: 5 }, { x: 15, y: 22, w: 6, h: 1 }])), 'the Latin cross')
  // Not a cross: a diamond, a square, a lone pixel, a bar.
  equal(findCross(plant([{ x: 10, y: 9, w: 1, h: 1 }, { x: 9, y: 10, w: 1, h: 1 }, { x: 11, y: 10, w: 1, h: 1 }, { x: 10, y: 11, w: 1, h: 1 }])), null)
  equal(findCross(plant([{ x: 5, y: 5, w: 4, h: 4 }, { x: 20, y: 20, w: 1, h: 1 }, { x: 30, y: 2, w: 2, h: 20 }])), null)
})

test('the cross detector agrees with the Beit Midrash art (no cross there either)', () => {
  for (const p of HALL_PARTS) {
    const one = { ...Object.fromEntries(HALL_PART_ORDER.map(q => [q, q === p])) } as Record<HallPartId, boolean>
    equal(findCross(raster({ rects: hallRects(one) }, 96, 72)), null, p)
  }
})

test('no frame of the passage draws a cross, for any pair of centuries, on any stage', () => {
  for (const { w, h } of STAGES) {
    for (let i = 0; i < ALL_PERIODS.length - 1; i++) {
      const ends = { from: ALL_PERIODS[i], to: ALL_PERIODS[i + 1] }
      for (const t of TIMES(i === 0 ? 17 : 61)) {
        const where = findCross(raster(gateFrame(t, w, h, ends, false), w, h))
        equal(where, null, `${ends.from} -> ${ends.to}, ${w}x${h}, t=${t}: ${where}`)
      }
    }
  }
})

// ---------- time ----------

test('phases, boundaries and the length', () => {
  equal(gateLength(false), 4200)
  equal(gatePhase(0, false), 'open')
  equal(gatePhase(899, false), 'open')
  equal(gatePhase(900, false), 'through')
  equal(gatePhase(3199, false), 'through')
  equal(gatePhase(3200, false), 'arrive')
  equal(gatePhase(4199, false), 'arrive')
  equal(gatePhase(4200, false), 'done')
  equal(gateLength(true), 900)
  equal(gatePhase(0, true), 'open')
  equal(gatePhase(900, true), 'done')
})

test('the station changes inside "through", under cover', () => {
  const at = switchTime(false)
  equal(gatePhase(at, false), 'through')
  ok(at > GATE.open + 1500, 'late enough to have shown the corridor')
  // At the switch the whole stage is the corridor: nothing of either street shows.
  for (const { w, h } of STAGES) {
    const g = raster(gateFrame(at, w, h, ENDS, false), w, h)
    equal(g.px.filter(p => p === null).length, 0, `${w}x${h}`)
  }
  ok(CALM_GATE.switchAt > 0 && CALM_GATE.switchAt < CALM_GATE.total)
})

test('a tap is ignored before 0.6 s and ends the passage after it', () => {
  for (const calm of [false, true]) {
    equal(canSkip(0, calm), false)
    equal(canSkip(599, calm), false)
    equal(canSkip(600, calm), true)
    equal(canSkip(gateLength(calm) - 1, calm), true)
    equal(canSkip(gateLength(calm), calm), false, 'already over')
  }
  // The component skips by the same rule, switching the station first.
  const src = readFileSync(join(__dirname, '../components/timeQuest/GatePassage.tsx'), 'utf8')
  ok(/canSkip\(elapsed\(\)/.test(src))
  ok(/const finish = useCallback\(\(skipped: boolean\) => \{[\s\S]*?doSwitch\(\)[\s\S]*?onDone\(\)/.test(src))
})

test('calm mode draws no doorway, no stream and no flash', () => {
  for (const { w, h } of STAGES)
    for (const t of TIMES(10, CALM_GATE.total)) {
      const f = gateFrame(t, w, h, ENDS, true)
      equal(f.rects.length, 0)
      equal(f.arches, 0)
      equal(f.flash, null)
      ok(f.dim > 0 && f.dim < 1)
    }
})

test('the motion passage really has a door, a corridor and a stream', () => {
  const { w, h } = STAGES[0]
  ok(gateFrame(600, w, h, ENDS, false).arches === 1)
  ok(gateFrame(2000, w, h, ENDS, false).arches >= 4)
  ok(gateFrame(2000, w, h, ENDS, false).rects.some(r => r.w <= 2 && r.h <= 2), 'flecks')
  ok(gateFrame(3500, w, h, ENDS, false).arches >= 1)
  equal(gateFrame(4150, w, h, ENDS, false).arches, 0, 'the door has thinned to nothing')
  equal(gateFrame(4150, w, h, ENDS, false).rects.length, 0)
})

test('exactly one flash, pale gold, shorter than 150 ms', () => {
  const { w, h } = STAGES[1]
  const lit = TIMES(1).filter(t => gateFrame(t, w, h, ENDS, false).flash !== null)
  ok(lit.length > 0)
  ok(lit.length < 150, `${lit.length} ms`)
  equal(lit.at(-1)! - lit[0] + 1, lit.length, 'one run, not two')
  equal(gatePhase(lit[0], false), 'arrive')
  const f = gateFrame(lit[0], w, h, ENDS, false).flash!
  equal(f.color, FLASH)
  ok(f.color.toLowerCase() !== '#ffffff' && f.alpha < 1, 'not white, not opaque')
})

test('the dimming steps, it never fades smoothly', () => {
  const { w, h } = STAGES[0]
  const levels = new Set(TIMES(1).map(t => gateFrame(t, w, h, ENDS, false).dim))
  ok(levels.size <= 6, `${levels.size} levels`)
})

// ---------- colour ----------

test('the palette is the origin\'s at the start and the destination\'s at the end, in steps', () => {
  for (let i = 0; i < ALL_PERIODS.length - 1; i++) {
    const from = ALL_PERIODS[i], to = ALL_PERIODS[i + 1]
    deepEqual(gatePalette(0, from, to), paletteOf(from))
    deepEqual(gatePalette(GATE.open, from, to), paletteOf(from))
    deepEqual(gatePalette(GATE.switchAt, from, to), paletteOf(to))
    deepEqual(gatePalette(GATE.total - 1, from, to), paletteOf(to))
  }
  equal(new Set(TIMES(1).map(blendAt)).size, PALETTE_STEPS)
  // What is drawn uses those colours (and the gold rim, and the air flecks).
  const { w, h } = STAGES[0]
  const startCols = new Set(gateFrame(500, w, h, ENDS, false).rects.map(r => r.color))
  const a = paletteOf(ENDS.from)
  for (const c of startCols) ok([GOLD, ...a.light].includes(c), c)
  const endCols = new Set(gateFrame(3400, w, h, ENDS, false).rects.map(r => r.color))
  const b = paletteOf(ENDS.to)
  for (const c of endCols) ok([GOLD, b.bg, b.core, ...b.rings, ...b.depth, ...b.shade].includes(c), c)
})

// ---------- text, on the real eleven stations ----------

test('the text over every passage is only era names, "gate n of 11" and the catalogue\'s years', () => {
  const stops = buildTimeQuest(getSageById, getAllSages)
  equal(stops.length, 11)
  for (let i = 0; i < stops.length - 1; i++) {
    const from = stops[i], to = stops[i + 1]
    const seen = new Set<string>()
    for (const calm of [false, true]) for (const t of TIMES(25, gateLength(calm))) {
      const x = gateText(t, calm, from, to, i + 2, stops.length)
      if (x.era) seen.add(x.era)
      if (x.count) seen.add(x.count)
      if (x.arrive) { seen.add(x.arrive.name); seen.add(x.arrive.years) }
      if (x.card) { seen.add(x.card.title); seen.add(x.card.era) }
    }
    const allowed = new Set([from.era, to.era, `שער ${i + 2} מתוך 11`, to.name, to.years, 'השער נפתח'])
    for (const s of seen) ok(allowed.has(s), `${to.name}: "${s}"`)
    ok(seen.has(from.era) && seen.has(to.era) && seen.has(`שער ${i + 2} מתוך 11`) && seen.has(to.name))
    if (to.years) ok(seen.has(to.years))
  }
  // The origin era gives way to the destination's inside "through".
  const [a, b] = stops
  equal(gateText(1000, false, a, b, 2, 11).era, a.era)
  equal(gateText(3000, false, a, b, 2, 11).era, b.era)
  equal(gateText(500, false, a, b, 2, 11).hint, false)
  equal(gateText(1300, false, a, b, 2, 11).hint, true)
})

// ---------- sound ----------

test('the gate is a rising D-dorian arpeggio of eight notes and ends on D-A-D', () => {
  deepEqual([...GATE_ARPEGGIO], ['D4', 'F4', 'A4', 'B4', 'D5', 'E5', 'F5', 'A5'])
  for (const n of GATE_ARPEGGIO) ok((D_DORIAN as readonly string[]).includes(n[0]), n)
  for (let i = 1; i < GATE_ARPEGGIO.length; i++) ok(freq(GATE_ARPEGGIO[i]) > freq(GATE_ARPEGGIO[i - 1]), 'rising')
  deepEqual([...ARRIVAL_CHORD].map(n => n[0]), ['D', 'A', 'D'])
  ok(Math.abs(freq('A4') - 440) < 1e-9)
  ok(Math.abs(freq('D4') - 293.66) < .01)
  const notes = SCORE.gate.filter(n => n.note)
  for (const n of notes) ok((D_DORIAN as readonly string[]).includes(n.note![0]), n.note!)
  ok(SCORE.gate.some(n => n.wave === 'noise' && n.sweep), 'the swell')
  // The chord sounds at arrival.
  ok(SCORE.gate.filter(n => n.at * 1000 === GATE.through).length >= 3)
  ok(cueLength('gate') * 1000 <= GATE.total + 800)
})

test('every cue has an attack and a release, and the master is quiet', () => {
  ok(MASTER_GAIN <= .25)
  for (const cue of Object.keys(SCORE) as CueName[]) {
    ok(SCORE[cue].length > 0, cue)
    for (const n of SCORE[cue]) {
      ok(n.attack > 0 && n.release > 0, `${cue}: ${JSON.stringify(n)}`)
      ok(n.gain > 0 && n.gain <= 1)
      if (n.note) ok((D_DORIAN as readonly string[]).includes(n.note[0]), `${cue}: ${n.note}`)
    }
  }
  equal(SCORE.right.length, 2)
  ok(freq(SCORE.right[1].note!) > freq(SCORE.right[0].note!))
  equal(SCORE.wrong.length, 1)
  equal(SCORE.wrong[0].wave, 'triangle', 'soft, not a buzzer')
  ok(freq(SCORE.wrong[0].note!) < 200, 'low')
  equal(SCORE.find.length, 1)
})

test('nothing is heard unless the visitor chose sound', () => {
  const prefs = (v: string | null) => ({ getItem: (k: string) => k === 'ozar-music' ? v : null })
  equal(soundChosen(prefs('1')), true)
  equal(soundChosen(prefs('0')), false)
  equal(soundChosen(prefs(null)), false)
  equal(soundChosen(null), false)
  equal(soundChosen({ getItem: () => { throw new Error('blocked') } }), false)
  const src = readFileSync(join(__dirname, '../components/timeQuest/sfx.ts'), 'utf8')
  // The choice is read when a cue plays, before any AudioContext exists.
  const play = src.slice(src.indexOf('export function playCue'))
  ok(play.indexOf('soundChosen(') < play.indexOf('context()'))
  // No AudioContext at module load.
  ok(/let ctx: Ctx \| null = null/.test(src))
})

// ---------- the rules of the game's other parts ----------

test('the new files never stop speech, least of all from a cleanup', () => {
  for (const f of ['gate.ts', 'GatePassage.tsx', 'sfx.ts']) {
    const src = readFileSync(join(__dirname, '../components/timeQuest', f), 'utf8')
    ok(!/stopSpeaking|speechSynthesis/.test(src), f)
  }
  const tq = readFileSync(join(__dirname, '../components/timeQuest/TimeQuest.tsx'), 'utf8')
  ok(!/return \(\) => [^\n]*stopSpeaking[^\n]*passage/.test(tq))
  ok(/aria-hidden="true"/.test(readFileSync(join(__dirname, '../components/timeQuest/GatePassage.tsx'), 'utf8')))
})

test('the passage adds no analytics event and its dev hook is inert in production', () => {
  for (const f of ['gate.ts', 'GatePassage.tsx', 'sfx.ts']) {
    const src = readFileSync(join(__dirname, '../components/timeQuest', f), 'utf8')
    ok(!/track\(/.test(src), f)
  }
  const src = readFileSync(join(__dirname, '../components/timeQuest/GatePassage.tsx'), 'utf8')
  ok(/if \(process\.env\.NODE_ENV === 'production'\) return\s+const el = host\.current as \(HTMLDivElement & \{ questGateAt/.test(src))
})
