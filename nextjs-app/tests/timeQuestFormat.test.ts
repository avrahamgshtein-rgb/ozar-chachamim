import { deepEqual, equal, ok } from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import {
  CHEVRON_BOB, CHEVRON_GOLD, CHEVRON_INK, CHEVRON_LIGHT, CHEVRON_PLATE, CHEVRON_LIFT, DASH, PAD_SIDE, SPARKLE_MS,
  chevronBob, chevronPlace, chevronRects, chooseSound, frameLayout, openingShown, sparkleRects,
  type ChevronPlace, type SoundApi,
} from '../components/timeQuest/format'
import { MIN_VIEW_W, TRAVELLER_PX } from '../components/timeQuest/world'
import { MARKER_COLOUR } from '../components/timeQuest/scenes'
import { saveVoice } from '../components/timeQuest/progress'
import { findCross, paintRects, raster, type Grid } from './timeQuestPixels'

const DIR = join(__dirname, '..', 'components', 'timeQuest')
const read = (f: string) => readFileSync(join(DIR, f), 'utf8')

// ---------- A. the frame ----------

test('the world takes the window: its share, and the traveller no smaller than before', () => {
  const cases: [number, number, number][] = [[390, 844, .75], [360, 640, .74], [844, 390, .75], [1440, 900, .85]]
  for (const [w, h, least] of cases) {
    const f = frameLayout(w, h)
    ok(f.share >= least, `${w}x${h}: the world is ${(f.share * 100).toFixed(1)}% of the height`)
    equal(f.worldH + f.dashH, h, `${w}x${h}: world and dashboard are the whole height, nothing to scroll`)
    equal(f.worldW, w)
    // The owner's size for the traveller (2026-12-11): about 50 px, and today's
    // phone window was 198 world px wide.
    ok(f.travellerPx >= TRAVELLER_PX - 4, `${w}x${h}: the traveller is ${f.travellerPx.toFixed(1)} px`)
    ok(f.view.w >= MIN_VIEW_W, `${w}x${h}: the window is ${f.view.w} world px wide`)
    // The canvas is not stretched: the window has the stage's shape.
    ok(Math.abs((f.worldW / f.view.w) / (f.worldH / f.view.h) - 1) < .02, `${w}x${h}: square pixels`)
  }
  equal(frameLayout(390, 844).mode, 'stack')
  equal(frameLayout(360, 640).mode, 'stack')
  equal(frameLayout(844, 390).mode, 'slim')
  equal(frameLayout(1440, 900).mode, 'slim')
  // On the phone the world is at least three quarters of the screen.
  ok(frameLayout(390, 844).share >= .75)
})

test('the dashboard fits its buttons: 56 px at the least, side by side on a 360 px phone', () => {
  ok(DASH.button >= 56)
  const stack = frameLayout(360, 640)
  // The d-pad's diamond beside three columns of keys, inside the width.
  const width = PAD_SIDE + 6 + 3 * DASH.button + 2 * DASH.gap + 16
  ok(width <= 360, `${width} px`)
  ok(stack.dashH >= PAD_SIDE, 'the diamond fits the band')
  ok(stack.dashH >= 2 * (DASH.button + DASH.word) + DASH.gap, 'two rows of keys fit the band')
  // The diamond's keys do not overlap: neighbours stand further apart than a key is wide.
  ok(Math.hypot(DASH.arm, DASH.arm) > DASH.button)
  // The CSS reads the same measures.
  const css = read('TimeQuest.module.css')
  ok(css.includes(`width: ${PAD_SIDE}px`) && css.includes(`height: ${PAD_SIDE}px`), 'the diamond in the CSS')
  ok(css.includes(`left: ${DASH.arm}px; top: 0;`) && css.includes(`left: ${DASH.arm * 2}px; top: ${DASH.arm}px;`), 'the arms in the CSS')
  ok(/\.keyPic \{[^}]*width: 56px;[^}]*height: 56px;/.test(css), 'a key is 56 px')
})

// ---------- C. the chevron ----------

const VIEW = { w: 206, h: 360 }

test('the chevron hangs over the person on screen, pointing down', () => {
  const p = chevronPlace({ x: 300, y: 200 }, { x: 200, y: 50 }, VIEW)
  deepEqual(p, { kind: 'over', dir: 'down', x: 100, y: 150 - CHEVRON_LIFT })
})

test('off screen, it waits at the edge on the side he is, pointing the way', () => {
  const cam = { x: 400, y: 100 }
  const mid = { x: cam.x + VIEW.w / 2, y: cam.y + VIEW.h / 2 }
  const cases: [string, { x: number; y: number }, ChevronPlace['dir']][] = [
    ['right', { x: mid.x + 400, y: mid.y }, 'right'],
    ['left', { x: mid.x - 400, y: mid.y }, 'left'],
    ['below', { x: mid.x, y: mid.y + 600 }, 'down'],
    ['above', { x: mid.x, y: mid.y - 600 }, 'up'],
  ]
  for (const [name, at, dir] of cases) {
    const p = chevronPlace(at, cam, VIEW)
    equal(p.kind, 'edge', name)
    equal(p.dir, dir, name)
    ok(p.x >= 0 && p.x <= VIEW.w && p.y >= 0 && p.y <= VIEW.h, `${name}: on the screen (${p.x},${p.y})`)
    // At the edge it points to.
    if (dir === 'right') ok(p.x >= VIEW.w - 12)
    if (dir === 'left') ok(p.x <= 12)
    if (dir === 'down') ok(p.y >= VIEW.h - 12)
    if (dir === 'up') ok(p.y <= 12)
    // Set in from the edge: at the bob's extreme a ground pixel or more is left.
    const rects = chevronRects(p, CHEVRON_BOB)
    const reach = dir === 'right' ? Math.max(...rects.map(r => r.x)) : dir === 'left' ? Math.min(...rects.map(r => r.x))
      : dir === 'down' ? Math.max(...rects.map(r => r.y)) : Math.min(...rects.map(r => r.y))
    const gap = dir === 'right' ? VIEW.w - 1 - reach : dir === 'down' ? VIEW.h - 1 - reach : reach
    ok(gap >= 2, `${name}: ${gap} px from the edge`)
    // Every pixel of it is inside the window too.
    for (const r of chevronRects(p, 2)) ok(r.x >= 0 && r.x < VIEW.w && r.y >= 0 && r.y < VIEW.h, `${name}: ${r.x},${r.y}`)
  }
  // A person just off the left edge, high up: the edge is still the left one,
  // at his height (clamped inside the window).
  const p = chevronPlace({ x: cam.x - 30, y: cam.y + 40 }, cam, VIEW)
  equal(p.dir, 'left')
})

test('the chevron bobs 2 px about 1.5 times a second, and stands still in calm mode', () => {
  const bobs = Array.from({ length: 200 }, (_, i) => chevronBob(i / 100, false))
  equal(Math.min(...bobs), 0)
  equal(Math.max(...bobs), CHEVRON_BOB)
  // One cycle is 1/1.5 s: the bob comes back to the same value.
  equal(chevronBob(.1, false), chevronBob(.1 + 1 / 1.5, false))
  for (let i = 0; i < 300; i++) equal(chevronBob(i / 37, true), 0, `calm at ${i / 37}`)
  // Calm: the drawn chevron is the same rectangles at every moment.
  const place = chevronPlace({ x: 300, y: 200 }, { x: 200, y: 50 }, VIEW)
  const first = JSON.stringify(chevronRects(place, chevronBob(0, true)))
  for (let i = 0; i < 50; i++) equal(JSON.stringify(chevronRects(place, chevronBob(i * .13, true))), first)
})

test('the chevron is gold with a dark outline, and it is not a cross whichever way it points', () => {
  for (const dir of ['down', 'up', 'left', 'right'] as const) {
    const g = raster({ rects: chevronRects({ kind: 'edge', dir, x: 20, y: 20 }, 0) }, 40, 40)
    equal(findCross(g), null, dir)
    const colours = new Set(g.px.filter(Boolean))
    ok(colours.has(CHEVRON_GOLD) && colours.has(CHEVRON_INK), dir)
    // The dark outline closes it: no gold pixel touches an empty one.
    for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) {
      const c = g.px[y * 40 + x]
      if (c !== CHEVRON_GOLD && c !== CHEVRON_LIGHT) continue
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) ok(g.px[(y + dy) * 40 + x + dx] !== null, `${dir}: ${x},${y} open to the ground`)
    }
  }
  // It points: the down chevron's lowest row is one pixel of gold (its tip) at the anchor.
  const g = raster({ rects: chevronRects({ kind: 'over', dir: 'down', x: 20, y: 20 }, 0) }, 40, 40)
  ok(g.px[20 * 40 + 20] !== null && g.px[20 * 40 + 20] !== CHEVRON_INK, 'the tip is at the anchor')
})

test('the drawing is told where the chevron goes and when it is gone', () => {
  const src = read('WorldCanvas.tsx')
  ok(src.includes('chevronPlace(map.poi.guide'), 'the chevron is over the host')
  ok(/if \(targetRef\.current && !talking && !awayRef\.current\)/.test(src), 'only while there is a target, and not over the key prompt')
  const quest = read('TimeQuest.tsx')
  // Gone once the question is answered (solved), and under the opening.
  ok(/target=\{ready && !solved && opening === null\}/.test(quest))
})

// ---------- E. sparkles ----------

test('a find sparkles: a ring of single pixels and hollow diamonds, never a cross, then nothing', () => {
  const colours = [MARKER_COLOUR.clue[0], MARKER_COLOUR.clue[2]] as [string, string]
  for (const calm of [false, true]) {
    for (let age = 0; age < SPARKLE_MS; age += 25) {
      const g = raster({ rects: sparkleRects(age, 40, 40, colours, calm) }, 80, 80)
      equal(findCross(g), null, `age ${age} calm ${calm}`)
      ok(g.px.some(Boolean), `age ${age}: something sparkles`)
    }
    deepEqual(sparkleRects(SPARKLE_MS, 40, 40, colours, calm), [])
  }
  // The ring grows in motion and stands still in calm mode.
  const radius = (age: number, calm: boolean) => Math.max(...sparkleRects(age, 40, 40, colours, calm).map(r => Math.abs(r.x - 40)))
  ok(radius(600, false) > radius(50, false) + 6)
  const still = JSON.stringify(sparkleRects(0, 40, 40, colours, true))
  for (let age = 0; age < SPARKLE_MS; age += 50) equal(JSON.stringify(sparkleRects(age, 40, 40, colours, true)), still)
})

test('the detector this file trusts finds a planted plus (and a sparkle beside it does not hide it)', () => {
  const g: Grid = raster({ rects: sparkleRects(300, 40, 40, ['#fff', '#eee'], false) }, 80, 80)
  equal(findCross(g), null)
  paintRects(g, [{ x: 10, y: 9, w: 1, h: 3, color: '#fff' }, { x: 9, y: 10, w: 3, h: 1, color: '#fff' }])
  ok(findCross(g), 'a planted 1 px plus')
  const h = raster({ rects: [{ x: 20, y: 18, w: 2, h: 6, color: CHEVRON_GOLD }, { x: 18, y: 20, w: 6, h: 2, color: CHEVRON_GOLD }] }, 40, 40)
  ok(findCross(h), 'a planted 2 px plus in the chevron gold')
})

// ---------- D. the opening and the sound choice ----------

test('the opening shows only on a first visit: the saved game read and no traveller in it', () => {
  equal(openingShown(true, null), true)
  equal(openingShown(true, 'saltiel'), false)
  equal(openingShown(true, 'shira'), false)
  equal(openingShown(false, null), false, 'not before the browser was read')
})

function spyStorage() {
  const writes: string[] = []
  const store = new Map<string, string>()
  const ls = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { writes.push(`${k}=${v}`); store.set(k, v) },
    removeItem: (k: string) => { writes.push(`-${k}`); store.delete(k) },
  }
  ;(globalThis as unknown as { localStorage: typeof ls }).localStorage = ls
  return writes
}

function api(calls: string[], playing = false): SoundApi {
  return {
    // The game's real writer, so a write would be seen in storage.
    setVoice: on => { calls.push(`voice:${on}`); saveVoice(on) },
    musicPlaying: () => playing,
    toggleMusic: () => { calls.push('music') },
    speak: () => { calls.push('speak') },
  }
}

test('"quietly" writes nothing and starts nothing', () => {
  const writes = spyStorage()
  const calls: string[] = []
  chooseSound('quiet', api(calls))
  deepEqual(calls, [])
  deepEqual(writes, [])
})

test('"with sound" turns the voice and the music on, and speaks inside the press', () => {
  const writes = spyStorage()
  const calls: string[] = []
  chooseSound('sound', api(calls))
  // Music first, then speech: speech holds the music while it talks.
  deepEqual(calls, ['music', 'voice:true', 'speak'])
  deepEqual(writes, ['ozar-quest-voice=on'])
  // Music already playing: it is not toggled off.
  const again: string[] = []
  chooseSound('sound', api(again, true))
  deepEqual(again, ['voice:true', 'speak'])
})

test('the opening reaches the music only through the soundtrack, and speech never from a cleanup', () => {
  const quest = read('TimeQuest.tsx')
  ok(quest.includes('getSoundtrack()?.toggle()'), 'the soundtrack\'s own toggle')
  ok(!/localStorage\.setItem\(['"]ozar-music/.test(quest + read('Opening.tsx') + read('format.ts')), 'never behind the controller')
  ok(!/MUSIC_PREF_KEY/.test(quest + read('Opening.tsx')), 'never the music key itself')
  for (const f of ['Opening.tsx', 'format.ts']) {
    const src = read(f)
    ok(!/stopSpeaking/.test(src), `${f} never stops speech`)
    ok(!/track\(/.test(src), `${f} adds no analytics event`)
  }
})

test('nothing on the play screen is a button of words alone', () => {
  const quest = read('TimeQuest.tsx')
  // Each dashboard key holds a picture.
  const dash = quest.slice(quest.indexOf('className={styles.dash}'), quest.indexOf('</div>\n    </div>\n  </div>'))
  const keys = dash.split('<button').slice(1)
  ok(keys.length >= 5, `${keys.length} keys`)
  for (const k of keys) ok(k.includes('styles.keyPic'), 'a picture in every key')
  // The site's top bar is gone from the game's page.
  ok(!readFileSync(join(__dirname, '..', 'app', '[locale]', 'time-quest', 'page.tsx'), 'utf8').includes('SiteTopBar'))
})

test('in a short window the chevron stays over a person in sight, as high as it can', () => {
  const short = { w: 372, h: 136 }
  // His feet 30 px into the window: the room for the chevron above him is missing.
  const p = chevronPlace({ x: 200, y: 130 }, { x: 100, y: 100 }, short)
  equal(p.kind, 'over')
  equal(p.dir, 'down')
  ok(p.y >= 0, `${p.y}`)
  for (const r of chevronRects(p, CHEVRON_BOB)) ok(r.y >= 0, 'every pixel inside the window')
})

// WCAG relative luminance and contrast, the measure used below for the cues.
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4)
  return .2126 * r + .7152 * g + .0722 * b
}
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05) }

test('off screen the chevron is larger, saturated gold on a dark plate, and moves the way it points', () => {
  const size = (rects: { x: number; y: number; color: string }[], colour: string) => {
    const g = rects.filter(r => r.color === colour)
    return [Math.max(...g.map(r => r.x)) - Math.min(...g.map(r => r.x)) + 1, Math.max(...g.map(r => r.y)) - Math.min(...g.map(r => r.y)) + 1]
  }
  const over = chevronRects({ kind: 'over', dir: 'down', x: 30, y: 30 }, 0)
  const edge = chevronRects({ kind: 'edge', dir: 'down', x: 30, y: 30 }, 0)
  const [ow, oh] = size(over, CHEVRON_GOLD).map((v, i) => i === 0 ? v : v + 1)
  const [ew, eh] = size(edge, CHEVRON_GOLD)
  ok(ew / ow >= 1.4 && eh / oh >= 1.4, `${ew}x${eh} against ${ow}x${oh}`)
  ok(!edge.some(r => r.color === CHEVRON_LIGHT), 'one saturated gold, as in the pill')
  ok(edge.some(r => r.color === CHEVRON_PLATE), 'on a plate')
  ok(!over.some(r => r.color === CHEVRON_PLATE), 'the one over a head has none')
  // The gold against its plate and outline.
  ok(contrast(CHEVRON_GOLD, CHEVRON_PLATE) >= 10, `${contrast(CHEVRON_GOLD, CHEVRON_PLATE).toFixed(1)}:1`)
  // Moves 2 px along the way it points, and only that way.
  for (const dir of ['down', 'up', 'left', 'right'] as const) {
    const a = chevronRects({ kind: 'edge', dir, x: 30, y: 30 }, 0)
    const b = chevronRects({ kind: 'edge', dir, x: 30, y: 30 }, CHEVRON_BOB)
    const d = [b[0].x - a[0].x, b[0].y - a[0].y]
    deepEqual(d, { down: [0, 2], up: [0, -2], left: [-2, 0], right: [2, 0] }[dir], dir)
    equal(findCross(raster({ rects: b }, 60, 60)), null, `${dir}: no cross with its plate`)
  }
})
