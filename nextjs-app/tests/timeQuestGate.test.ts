import { deepEqual, equal, ok } from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { getAllSages, getSageById } from '../lib/serverData'
import { buildTimeQuest } from '../lib/timeQuest'
import { ALL_PERIODS, type Period } from '../lib/types'
import {
  CALM_GATE, FLASH, GATE, GOLD, PALETTE_STEPS, blendAt, canSkip, gateFrame, gateLength, gatePalette, gatePhase,
  BAND_COLOURS, TEXT_BAND, WALKER_MIN_SCALE, gateText, gateWalkers, paletteOf, switchTime,
} from '../components/timeQuest/gate'
import {
  ARRIVAL_CHORD, D_DORIAN, GATE_ARPEGGIO, MASTER_GAIN, SCORE, cueLength, freq, soundChosen, type CueName,
} from '../components/timeQuest/sfx'
import { HALL_PARTS, hallRects } from '../components/timeQuest/hallArt'
import { HALL_PART_ORDER, type HallPartId } from '../components/timeQuest/hallTypes'
import { frameLayout } from '../components/timeQuest/format'
import { SHEET_H, SHEET_W, buildSheet, frameOf } from '../components/timeQuest/figures'
import { HEROES, HERO_KEYS } from '../components/timeQuest/heroes'
import { drawSprite, findCross, installFakeCanvas, raster, type FakeCanvas } from './timeQuestPixels'

// The world's windows in the children's frame (round 28): a phone, a desktop
// and a phone held sideways (format.ts gives the stage, world.ts the window).
const STAGES = [frameLayout(390, 844).view, frameLayout(1440, 900).view, frameLayout(844, 390).view]
const ENDS = { from: 'patriarchs' as Period, to: 'exodus' as Period }
const TIMES = (step: number, len: number = GATE.total) => Array.from({ length: Math.ceil(len / step) }, (_, i) => i * step)

// ---------- the cross detector (tests/timeQuestPixels.ts) ----------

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
  // Only the words' band is left (round 27's review put the words on it, G2).
  ok(gateFrame(4150, w, h, ENDS, false).rects.every(r => (BAND_COLOURS as readonly string[]).includes(r.color)))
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
  for (const c of endCols) ok([GOLD, b.bg, b.core, ...b.rings, ...b.depth, ...b.shade, ...BAND_COLOURS].includes(c), c)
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

// ---------- the pair crossing (round 27's review, G1) ----------

installFakeCanvas()
const SHEETS = Object.fromEntries(HERO_KEYS.map(k => [k, { hero: buildSheet(HEROES[k].figure), mate: buildSheet(HEROES[k].mate) }]))

function frameWithWalkers(t: number, w: number, h: number, ends: typeof ENDS, calm: boolean, key: 'saltiel' | 'shira') {
  const g = raster(gateFrame(t, w, h, ends, calm), w, h)
  for (const one of gateWalkers(t, w, h, calm).sort((a, b) => a.y - b.y)) {
    const sprite = frameOf(SHEETS[key][one.who], one.facing, one.frame) as unknown as FakeCanvas
    const dw = Math.round(SHEET_W * one.scale), dh = Math.round(SHEET_H * one.scale)
    drawSprite(g, sprite, Math.round(one.x - dw / 2), Math.round(one.y - dh + 3 * one.scale), dw, dh)
  }
  return g
}

test('the traveller and his companion are seen in every phase: in, through and out', () => {
  for (const { w, h } of STAGES) {
    for (const t of [100, 500, 850, 1200, 2000, 3100, 3300, 3700]) {
      const pair = gateWalkers(t, w, h, false)
      equal(pair.length, 2, `${w}x${h} t=${t}`)
      ok(pair.some(p => p.who === 'hero') && pair.some(p => p.who === 'mate'))
      for (const one of pair) {
        ok(one.x > 0 && one.x < w && one.y > 0 && one.y <= h, `${w}x${h} t=${t}: on the stage`)
        // Never smaller than about 12 buffer rows (the sprite's 32 rows at half size: 16).
        ok(SHEET_H * one.scale >= 12, `${w}x${h} t=${t}: ${SHEET_H * one.scale} rows`)
      }
    }
    // Into the door, seen from behind; out of it, towards us.
    equal(gateWalkers(400, w, h, false)[0].facing, 'north')
    equal(gateWalkers(2000, w, h, false)[0].facing, 'north')
    equal(gateWalkers(3400, w, h, false)[0].facing, 'south')
    // They walk: the feet move up into the door, and on down out of it.
    ok(gateWalkers(100, w, h, false)[1].y > gateWalkers(850, w, h, false)[1].y, 'walking up to the door')
    ok(gateWalkers(1000, w, h, false)[1].y > gateWalkers(3100, w, h, false)[1].y, 'walking on into the light')
    ok(gateWalkers(3250, w, h, false)[1].y < gateWalkers(3800, w, h, false)[1].y, 'stepping out')
    // Smaller in the corridor, in steps, never under half size.
    const scales = new Set(TIMES(50).filter(t => t >= GATE.open && t < GATE.through).map(t => gateWalkers(t, w, h, false)[0].scale))
    ok(scales.size >= 2 && Math.min(...scales) === WALKER_MIN_SCALE, [...scales].join(','))
    // A two-frame bob in the corridor.
    const frames = new Set(TIMES(30).filter(t => t >= GATE.open && t < GATE.through).map(t => gateWalkers(t, w, h, false)[1].frame))
    deepEqual([...frames].sort(), [0, 1])
    // Out, and still there to the last frame (the street's traveller is hidden
    // for the whole passage, so this pair is the one of him on the screen),
    // then gone with the passage.
    equal(gateWalkers(GATE.total - 1, w, h, false).length, 2)
    deepEqual(gateWalkers(GATE.total, w, h, false), [])
  }
})

test('calm mode: the pair stands still under the card', () => {
  const { w, h } = STAGES[0]
  const first = JSON.stringify(gateWalkers(0, w, h, true))
  for (const t of TIMES(37, 900)) equal(JSON.stringify(gateWalkers(t, w, h, true)), first, `t=${t}`)
  ok(gateWalkers(0, w, h, true).every(p => p.frame === 0 && p.facing === 'south'))
})

test('no frame with the pair in it draws a cross, for either pair, on any stage', () => {
  for (const { w, h } of STAGES) {
    for (const key of HERO_KEYS) {
      for (let i = 0; i < ALL_PERIODS.length - 1; i += 3) {
        const ends = { from: ALL_PERIODS[i], to: ALL_PERIODS[i + 1] }
        for (const t of [...TIMES(83), ...TIMES(150, 900).map(t => -t)]) {
          const calm = t < 0
          const where = findCross(frameWithWalkers(Math.abs(t), w, h, ends, calm, key))
          equal(where, null, `${key} ${ends.from} -> ${ends.to}, ${w}x${h}, t=${t}: ${where}`)
        }
      }
    }
  }
})

// ---------- the words of the passage stand on a dark band (G2) ----------

test('the era and the count stand on a dark band in the upper third, never on the light', () => {
  for (const { w, h } of STAGES) {
    const y0 = Math.round(h * TEXT_BAND.top), y1 = Math.round(h * TEXT_BAND.bottom)
    ok(y1 <= h / 3 + 1, 'the band is in the upper third')
    for (const t of [1000, 2000, 3000, 3500, 4100]) {
      const g = raster(gateFrame(t, w, h, ENDS, false), w, h)
      // Every pixel inside the band (between its edge lines) is the band's own colour.
      const inside = new Set<string | null>()
      for (let y = y0 + 1; y < y1 - 1; y++) for (let x = 0; x < w; x++) inside.add(g.px[y * w + x])
      equal(inside.size, 1, `${w}x${h} t=${t}: the band is one flat colour (${[...inside].join(',')})`)
      // And it is dark: the light's own colours are not there.
      const [c] = [...inside]
      ok(c !== null && parseInt(c.slice(1, 3), 16) < 40, `${w}x${h} t=${t}: dark (${c})`)
    }
    // The light at the end of the corridor is below the band.
    const cy = Math.floor(h * .52)
    ok(cy - Math.round(Math.min(w, h) * .16) * 1.4 >= y1 - 2, `${w}x${h}: the light stands clear of the band`)
  }
  // Before the corridor there are no words, so no band.
  const { w, h } = STAGES[0]
  const early = raster(gateFrame(300, w, h, ENDS, false), w, h)
  equal(early.px[Math.round(h * .15) * w + 2], null)
})

test('one traveller at a time: the street hides its own while the passage is up', () => {
  const quest = readFileSync(join(__dirname, '../components/timeQuest/TimeQuest.tsx'), 'utf8')
  ok(/away=\{passage !== null\}/.test(quest), 'the game tells the street when the traveller is in the passage')
  const world = readFileSync(join(__dirname, '../components/timeQuest/WorldCanvas.tsx'), 'utf8')
  ok(/if \(sheet && !awayRef\.current\)/.test(world), 'the street draws neither him nor the companion while he is away')
  // And the pair is drawn at every moment of the passage, calm or not.
  for (const calm of [false, true]) {
    const { w, h } = STAGES[0]
    for (let t = 0; t < gateLength(calm); t += 20) equal(gateWalkers(t, w, h, calm).filter(p => p.who === 'hero').length, 1, `t=${t} calm=${calm}`)
  }
})
