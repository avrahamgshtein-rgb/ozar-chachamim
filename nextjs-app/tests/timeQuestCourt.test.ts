import { equal, ok, deepEqual } from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { inflateSync } from 'node:zlib'
import courtJson from '../public/time-quest/court/court.json'
import azaraJson from '../public/time-quest/azara/azara.json'
import mapFile from '../public/time-quest/maps.json'
import {
  AZARA_SPOT_NAMES, COURT_DOOR, COURT_DOOR_POINT, COURT_SPOT_NAMES, FOOT_ROW, LOOK_TOUR, NIGHT_FADE_MS, SILHOUETTE,
  decodeAzara, decodeCourt, decodeDepth, figureDepth, footDepth, hiddenAt, lookTour, nightMix, occludeSprite, type AzaraFile,
  type AzaraSpotName, type CourtFile, type CourtSpotName,
} from '../components/timeQuest/court'
import {
  AZARA_SPOT_LABEL, COURT_SPOT_LABEL, cardForAzaraSpot, cardForSpot, type AzaraSpotKey, type CourtSpotKey,
} from '../components/timeQuest/courtCards'
import { altarFireRects, bowlFlameRects, gemRects, smokeRects } from '../components/timeQuest/courtArt'
import { MARKER_COLOUR, type MarkerKind } from '../components/timeQuest/scenes'
import { ALL_FACINGS, CELL, centreOf, decodeMap, distance, worldH, worldW, type Cell, type MapFile, type StationMap } from '../components/timeQuest/world'
import { buildSheet, frameOf, PLAYER_STYLE, SHEET_H, SHEET_W } from '../components/timeQuest/figures'
import { keepClearOf, placeLocals } from '../components/timeQuest/locals'
import { placeProps } from '../components/timeQuest/props'
import { buildTimeQuest } from '../lib/timeQuest'
import { getAllSages, getSageById } from '../lib/serverData'
import { ALL_PERIODS } from '../lib/types'
import { findCross, installFakeCanvas, raster, type FakeCanvas } from './timeQuestPixels'

const DIR = join(__dirname, '..', 'public', 'time-quest', 'court')
const RAW = courtJson as unknown as CourtFile
const COURT = decodeCourt(RAW)
const [W, H] = RAW.world

// ---------- the two packages name the same places ----------
// court.ts (where they stand) and courtCards.ts (what they say) each spell the
// union of the court's places; the game joins them by name, so they must be one.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false
const SAME_SPOTS: Same<CourtSpotName, CourtSpotKey> = true
test('court.ts and courtCards.ts name the same eleven places', () => {
  equal(SAME_SPOTS, true)
  deepEqual([...COURT_SPOT_NAMES].sort(), Object.keys(COURT_SPOT_LABEL).sort())
  for (const name of COURT_SPOT_NAMES) equal(cardForSpot(name) === null, name === 'exit', name)
})

// ---------- a PNG reader: 8-bit RGB or RGBA, not interlaced (all depth.png needs) ----------
function readPng(path: string) {
  const b = readFileSync(path)
  equal(b.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'a PNG')
  let o = 8, w = 0, h = 0, bits = 0, type = 0, interlace = 0
  const idat: Buffer[] = [], chunks: string[] = []
  while (o < b.length) {
    const len = b.readUInt32BE(o), kind = b.toString('latin1', o + 4, o + 8), data = b.subarray(o + 8, o + 8 + len)
    chunks.push(kind)
    if (kind === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); bits = data[8]; type = data[9]; interlace = data[12] }
    if (kind === 'IDAT') idat.push(data)
    o += 12 + len
  }
  const ch = type === 2 ? 3 : type === 6 ? 4 : 0
  if (bits !== 8 || !ch || interlace) return { w, h, bits, type, chunks, rgba: null }
  const raw = inflateSync(Buffer.concat(idat)), stride = w * ch
  const rgba = new Uint8Array(w * h * 4), prev = new Uint8Array(stride), cur = new Uint8Array(stride)
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)]
    for (let x = 0; x < stride; x++) {
      const v = raw[y * (stride + 1) + 1 + x], a = x >= ch ? cur[x - ch] : 0, up = prev[x], c = x >= ch ? prev[x - ch] : 0
      let r = v
      if (f === 1) r = v + a
      else if (f === 2) r = v + up
      else if (f === 3) r = v + ((a + up) >> 1)
      else if (f === 4) {
        const p = a + up - c, pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - c)
        r = v + (pa <= pb && pa <= pc ? a : pb <= pc ? up : c)
      }
      cur[x] = r & 255
    }
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      rgba[i] = cur[x * ch]; rgba[i + 1] = cur[x * ch + 1]; rgba[i + 2] = cur[x * ch + 2]; rgba[i + 3] = ch === 4 ? cur[x * ch + 3] : 255
    }
    prev.set(cur)
  }
  return { w, h, bits, type, chunks, rgba }
}
const PNG = readPng(join(DIR, 'depth.png'))
const DEPTH = decodeDepth(PNG.rgba ?? new Uint8Array(W * H * 4), W, H)

// ---------- the real traveller, drawn in node (tests/timeQuestPixels.ts) ----------
installFakeCanvas()
const SHEET = buildSheet(PLAYER_STYLE)
const pixelsOf = (facing: (typeof ALL_FACINGS)[number], frame: number) =>
  (frameOf(SHEET, facing, frame) as unknown as FakeCanvas).getContext().getImageData(0, 0, SHEET_W, SHEET_H).data
const STANDING = pixelsOf('south', 0)
const opaqueCount = (px: ArrayLike<number>) => { let n = 0; for (let i = 3; i < px.length; i += 4) if (px[i]) n++; return n }

/** A figure standing at a world point, as WorldCanvas draws him: which of his pixels are hidden, by row. */
function standAt(p: { x: number; y: number }, src: ArrayLike<number> = STANDING, raw: CourtFile<string> = RAW, depth16: Uint16Array = DEPTH) {
  const left = Math.round(p.x) - SHEET_W / 2, top = Math.round(p.y) - SHEET_H + 3
  const F = figureDepth(raw.depth, top)
  const made = occludeSprite(src, SHEET_W, SHEET_H, left, top, depth16, W, H, F, raw.depth.eps)
  const hiddenRow = (y: number) => {
    let n = 0
    for (let x = 0; x < SHEET_W; x++) if (src[(y * SHEET_W + x) * 4 + 3] && hiddenAt(depth16, W, H, left + x, top + y, F, raw.depth.eps)) n++
    return n
  }
  let head = 0, feet = 0
  for (let y = 0; y < 8; y++) head += hiddenRow(y)
  for (let y = FOOT_ROW; y < SHEET_H; y++) feet += hiddenRow(y)
  return { ...made, head, feet, top, F }
}

function reach(walk: Uint8Array, cols: number, rows: number, from: Cell) {
  const seen = new Uint8Array(cols * rows)
  const start = from[1] * cols + from[0]
  if (!walk[start]) return seen
  const queue = [start]
  seen[start] = 1
  for (let i = 0; i < queue.length; i++) {
    const cy = Math.floor(queue[i] / cols), cx = queue[i] % cols
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue
      const n = ny * cols + nx
      if (seen[n] || !walk[n]) continue
      seen[n] = 1
      queue.push(n)
    }
  }
  return seen
}
const walkCells = (raw: CourtFile<string> = RAW) => {
  const out: Cell[] = []
  for (let cy = 0; cy < raw.rows; cy++) for (let cx = 0; cx < raw.cols; cx++) if (raw.mask[cy * raw.cols + cx] === '1') out.push([cx, cy])
  return out
}

// ---------- the file ----------

test('court.json has the shape and sizes the game reads', () => {
  equal(RAW.version, 1)
  equal(RAW.cell, CELL)
  deepEqual(RAW.world, [640, 560])
  equal(RAW.cols * RAW.cell, 640)
  equal(RAW.rows * RAW.cell, 560)
  equal(RAW.mask.length, 5600)
  ok(/^[01]+$/.test(RAW.mask))
  deepEqual(Object.keys(RAW.spots).sort(), [...COURT_SPOT_NAMES].sort())
  equal(RAW.flames.length, 16)
  ok(RAW.altar.length >= 1)
  for (const p of [RAW.look, RAW.smoke, ...RAW.flames, ...RAW.altar]) ok(p[0] >= 0 && p[0] < W && p[1] >= 0 && p[1] < H, String(p))
})

test('decodeCourt is one picture: never mirrored, the mask as written', () => {
  const s = COURT.station
  equal(s.period, 'second-temple')
  equal(worldW(s), 640)
  equal(worldH(s), 560)
  for (let i = 0; i < s.walk.length; i++) equal(s.walk[i], RAW.mask[i] === '1' ? 1 : 0)
  deepEqual(s.spawn, centreOf(RAW.spawn))
  for (const name of COURT_SPOT_NAMES) deepEqual(COURT.spots[name], centreOf(RAW.spots[name]))
  deepEqual(COURT.art, { day: '/time-quest/court/day.webp', night: '/time-quest/court/night.webp', depth: '/time-quest/court/depth.png' })
  deepEqual(COURT.look, { x: RAW.look[0], y: RAW.look[1] })
})

test('the spawn and every spot are floor, and reachable from the spawn', () => {
  const seen = reach(COURT.station.walk, RAW.cols, RAW.rows, RAW.spawn)
  ok(seen[RAW.spawn[1] * RAW.cols + RAW.spawn[0]], 'spawn walkable')
  for (const name of COURT_SPOT_NAMES) {
    const [cx, cy] = RAW.spots[name]
    ok(seen[cy * RAW.cols + cx], `${name} reachable`)
  }
})

test('depth.png is 640x560, 8-bit RGB, carries no colour chunk, and decodes', () => {
  equal(PNG.w, 640)
  equal(PNG.h, 560)
  equal(PNG.bits, 8)
  equal(PNG.type, 2)
  for (const c of ['gAMA', 'sRGB', 'iCCP', 'cHRM']) ok(!PNG.chunks.includes(c), c)
  ok(PNG.rgba)
  let far = 0, near = 65535
  for (const d of DEPTH) { if (d === 65535) far++; else near = Math.min(near, d) }
  ok(far < DEPTH.length && near < 65535, 'some of the picture has a depth')
})

// ---------- the depth against the figures ----------

test('the traveller\'s feet are on sheet row FOOT_ROW, with only their outline under it', () => {
  for (const facing of ALL_FACINGS) for (let frame = 0; frame < 4; frame++) {
    const px = pixelsOf(facing, frame)
    let lowest = -1
    for (let y = 0; y < SHEET_H; y++) for (let x = 0; x < SHEET_W; x++) if (px[(y * SHEET_W + x) * 4 + 3]) lowest = y
    ok(lowest <= FOOT_ROW + 1, `${facing}${frame}: lowest row ${lowest}`)
  }
})

test('the floor\'s depth is the foot formula at pixel centres, and a figure\'s depth sits between its two lowest rows', () => {
  // Every walkable cell whose foot pixel shows the floor (not a wall in front).
  let worst = 0, floors = 0
  for (const [cx, cy] of walkCells()) {
    const p = centreOf([cx, cy]), row = Math.round(p.y)
    const d = DEPTH[row * W + Math.round(p.x)]
    const err = d - footDepth(RAW.depth, row + .5)
    if (Math.abs(err) >= RAW.depth.eps) continue
    floors++
    worst = Math.max(worst, Math.abs(err))
  }
  ok(floors > 200, `${floors} cells`)
  ok(worst <= 2, `floor error ${worst}`)
  // The figure's depth is half a row from the centres of both the foot row and its outline row: inside eps both ways.
  const half = Math.abs(RAW.depth.foot[1]) / 2
  ok(half < RAW.depth.eps - worst, `${half} + ${worst} < ${RAW.depth.eps}`)
  ok(Math.abs(RAW.depth.foot[1]) > RAW.depth.eps, 'a whole row is more than eps')
  equal(figureDepth(RAW.depth, 100), footDepth(RAW.depth, 100 + FOOT_ROW + 1))
})

test('at the spawn and the way out the traveller is never hidden by the floor he stands on', () => {
  for (const [name, cell] of [['spawn', RAW.spawn], ['exit', RAW.spots.exit]] as const) {
    const s = standAt(centreOf(cell))
    equal(s.feet, 0, `${name}: feet`)
    equal(s.hidden, 0, `${name}: whole figure`)
  }
})

// Every place stands where the whole figure is seen: build_court.py puts each
// spot and the spawn on the nearest walkable cell whose figure box no wall
// covers (fixed in the generator on 2026-12-23, after this test first found
// seven of eleven spots behind a colonnade or a lamp's stand).
test('every spot and the spawn stand where no pixel of the figure is hidden', () => {
  for (const name of COURT_SPOT_NAMES) {
    const s = standAt(COURT.spots[name])
    equal(s.feet, 0, `${name}: feet`)
    equal(s.hidden, 0, `${name}: whole figure`)
  }
  equal(standAt(COURT.station.spawn).hidden, 0, 'spawn')
})

test('measured from the data: some floor hides the head and not the feet, some floor hides nothing', () => {
  const behind: Cell[] = [], open: Cell[] = []
  for (const cell of walkCells()) {
    const s = standAt(centreOf(cell))
    if (s.feet === 0 && s.head > 0) behind.push(cell)
    if (s.hidden === 0) open.push(cell)
  }
  ok(behind.length >= 10, `${behind.length} cells with the head hidden and the feet shown`)
  ok(open.length >= 100, `${open.length} open cells`)
  // Two of them, pinned: under the balcony's edge on the east, and the open court by the first lamp.
  const under = standAt(centreOf([60, 50]))
  equal(under.feet, 0)
  ok(under.head > 0 && under.hidden > 0, JSON.stringify({ head: under.head, hidden: under.hidden }))
  equal(standAt(centreOf([42, 52])).hidden, 0)
})

test('occludeSprite keeps every opaque pixel and never returns an invisible figure', () => {
  const total = opaqueCount(STANDING)
  ok(total > 200)
  ok(SILHOUETTE[3] >= 90 && SILHOUETTE[3] <= 115, 'the silhouette is 35-45% alpha')
  let wholly = 0
  for (const cell of walkCells()) {
    const s = standAt(centreOf(cell))
    equal(s.hidden + s.shown, total)
    equal(opaqueCount(s.rgba), total)
    if (s.shown === 0) wholly++
    for (let i = 3; i < s.rgba.length; i += 4) if (STANDING[i] === 0) equal(s.rgba[i], 0)
  }
  ok(wholly > 0, 'somewhere he is wholly behind a wall, and still drawn')
  // Outside the picture nothing is hidden.
  equal(hiddenAt(DEPTH, W, H, -1, 10, 1e9, 38), false)
  equal(hiddenAt(DEPTH, W, H, 10, H, 1e9, 38), false)
})

// ---------- night and the camera ----------

test('nightMix runs from 0 to 1 in NIGHT_FADE_MS, back again, and is instant when calm', () => {
  equal(nightMix(0, true, false), 0)
  equal(nightMix(NIGHT_FADE_MS, true, false), 1)
  equal(nightMix(NIGHT_FADE_MS * 5, true, false), 1)
  equal(nightMix(0, false, false), 1)
  equal(nightMix(NIGHT_FADE_MS, false, false), 0)
  equal(nightMix(0, true, true), 1)
  equal(nightMix(0, false, true), 0)
  let last = -1
  for (let t = 0; t <= NIGHT_FADE_MS; t += 50) {
    const m = nightMix(t, true, false)
    ok(m >= 0 && m <= 1 && m >= last)
    last = m
    // A turn back half way continues from the same point.
    ok(Math.abs(nightMix(NIGHT_FADE_MS - t, false, false) - m) < 1e-9)
  }
})

test('lookTour rises, holds, comes back and ends', () => {
  const { rise, hold, back } = LOOK_TOUR
  deepEqual(lookTour(0), { k: 0, done: false })
  equal(lookTour(rise).k, 1)
  equal(lookTour(rise + hold / 2).k, 1)
  deepEqual(lookTour(rise + hold + back), { k: 0, done: true })
  deepEqual(lookTour(99), { k: 0, done: true })
  for (let t = 0; t < rise + hold + back; t += .05) {
    const { k, done } = lookTour(t)
    ok(k >= 0 && k <= 1 && !done)
  }
})

// ---------- the streets are as they were ----------

// Recorded before round 30 touched anything (sha256 of each station's decoded
// mask, size, spawn, points of interest, art and light): the mirror logic of
// decodeMap is untouched, and the court never goes through it.
const STREETS: Record<string, string> = {
  patriarchs: 'bf5708dec628b356', exodus: '62286059fde97fec', judges: '41b8407c363deb41', kings: '31755d5d2da3a827',
  'second-temple': '3fd4238b4a999399', tannaim: 'caa52c001870c960', amoraim: '39e2b4dac6d04be5', geonim: '3c9fc53e771edbad',
  rishonim: 'c11c259a5a4d3e71', acharonim: '1e7167c3bd4a3e93', modern: '56916292f1ca889a',
}
const FILE = mapFile as unknown as MapFile
const hashOf = (m: StationMap) => createHash('sha256').update(JSON.stringify({
  cols: m.cols, rows: m.rows, walk: Array.from(m.walk).join(''), spawn: m.spawn, poi: m.poi, art: m.art, light: m.light,
})).digest('hex').slice(0, 16)

test('every street decodes exactly as before round 30', () => {
  for (const period of ALL_PERIODS) equal(hashOf(decodeMap(period, FILE.maps[period])), STREETS[period], period)
})

// ---------- the door in the street ----------

test('the court\'s door is floor in the second-temple street, reachable, and clear of everything there', () => {
  const map = decodeMap('second-temple', FILE.maps['second-temple'])
  const [dx, dy] = COURT_DOOR
  deepEqual(COURT_DOOR_POINT, centreOf(COURT_DOOR))
  const spawnCell: Cell = [Math.floor(map.spawn.x / CELL), Math.floor(map.spawn.y / CELL)]
  const seen = reach(map.walk, map.cols, map.rows, spawnCell)
  ok(seen[dy * map.cols + dx], 'reachable from the spawn')
  const stop = buildTimeQuest(getSageById, getAllSages).find(s => s.period === 'second-temple')!
  const sages = placeLocals(map, 'second-temple', stop.locals.length, keepClearOf(map), 23, 52, stop.locals)
  equal(sages.length, stop.locals.length)
  const props = placeProps(map, 'second-temple', [map.poi.guide, ...Object.values(map.poi)])
  for (const p of Object.values(map.poi)) ok(distance(p, COURT_DOOR_POINT) >= 24, `poi ${JSON.stringify(p)}`)
  for (const p of props) ok(distance(p, COURT_DOOR_POINT) >= 24, `prop ${p.kind}`)
  for (const s of sages) ok(distance(s.pos, COURT_DOOR_POINT) >= 24, `sage ${s.index}`)
  ok(distance(map.spawn, COURT_DOOR_POINT) >= 24, 'spawn')
  // Far enough from the host that their reach never overlaps: TALK 17 + the door's touch 11 (+4 for the key prompt).
  ok(distance(map.poi.guide, COURT_DOOR_POINT) >= 36, `host ${distance(map.poi.guide, COURT_DOOR_POINT)}`)
})

// ---------- no crosses in what this round draws ----------

test('flames, altar fire, smoke and the door and place markers draw no cross', () => {
  const at = (rects: { x: number; y: number; w: number; h: number; color: string }[]) => raster({ rects }, 40, 50)
  for (const calm of [false, true]) {
    for (let t = 0; t < 6; t += .037) {
      for (let seed = 1; seed <= 16; seed++) {
        const a = findCross(at(bowlFlameRects(20, 30, t, calm, seed)))
        equal(a, null, `bowl t=${t} seed=${seed}`)
        const b = findCross(at(altarFireRects(20, 30, t, calm, seed)))
        equal(b, null, `altar t=${t} seed=${seed}`)
      }
      equal(findCross(at(smokeRects(20, 40, t, calm))), null, `smoke t=${t}`)
      // All of them together, as they stand side by side in the court.
      equal(findCross(at([...smokeRects(20, 40, t, calm), ...altarFireRects(18, 42, t, calm, 1), ...altarFireRects(24, 41, t, calm, 2)])), null)
    }
  }
  for (const kind of Object.keys(MARKER_COLOUR) as MarkerKind[]) {
    equal(findCross(at(gemRects(20, 25, MARKER_COLOUR[kind]))), null, kind)
  }
  // The two new kinds are their own colours.
  const colours = (Object.keys(MARKER_COLOUR) as MarkerKind[]).map(k => MARKER_COLOUR[k][0])
  equal(new Set(colours).size, colours.length)
})

test('the flames are 2 to 4 px tall, and still when calm', () => {
  for (let t = 0; t < 3; t += .05) for (let seed = 1; seed <= 16; seed++) {
    const r = bowlFlameRects(10, 10, t, false, seed)
    ok(r.length >= 2 && r.length <= 4)
  }
  deepEqual(bowlFlameRects(10, 10, 0, true, 3), bowlFlameRects(10, 10, 2.7, true, 3))
  deepEqual(altarFireRects(10, 10, 0, true, 3), altarFireRects(10, 10, 2.7, true, 3))
  deepEqual(smokeRects(10, 40, 0, true), smokeRects(10, 40, 2.7, true))
})

// ---------- what the court costs on the wire ----------

test('the court\'s files stay inside their budgets', () => {
  const kb = (f: string) => statSync(join(DIR, f)).size / 1024
  ok(kb('day.webp') <= 160, `day ${kb('day.webp')}`)
  ok(kb('night.webp') <= 160, `night ${kb('night.webp')}`)
  ok(kb('depth.png') <= 100, `depth ${kb('depth.png')}`)
  ok(kb('court.json') <= 12, `court.json ${kb('court.json')}`)
})

test('the depth loader reads the bitmap size before closing it', () => {
  // Found in the browser: bitmap.close() sets width and height to 0, so a size read
  // after it decoded an empty depth and hid nobody, with no error anywhere.
  const src = readFileSync(join(__dirname, '../components/timeQuest/WorldCanvas.tsx'), 'utf8')
  const at = src.indexOf('const { width, height } = bitmap')
  const close = src.indexOf('bitmap.close()')
  ok(at > 0 && close > at, 'width and height are taken before close()')
  ok(!/decodeDepth\(data, bitmap\.width, bitmap\.height\)/.test(src), 'nothing decodes with the closed bitmap\'s size')
})

// ---------- round 31: the Court of Israel (azara), the second scene ----------

const AZ_DIR = join(__dirname, '..', 'public', 'time-quest', 'azara')
const AZ_RAW = azaraJson as unknown as AzaraFile
const AZARA = decodeAzara(AZ_RAW)
const AZ_PNG = readPng(join(AZ_DIR, 'depth.png'))
const AZ_DEPTH = decodeDepth(AZ_PNG.rgba ?? new Uint8Array(W * H * 4), W, H)
const azStand = (p: { x: number; y: number }) => standAt(p, STANDING, AZ_RAW, AZ_DEPTH)

const SAME_AZARA: Same<AzaraSpotName, AzaraSpotKey> = true
test('azara: court.ts and courtCards.ts name the same six places, and every one but the way down opens a card', () => {
  equal(SAME_AZARA, true)
  deepEqual([...AZARA_SPOT_NAMES].sort(), Object.keys(AZARA_SPOT_LABEL).sort())
  deepEqual([...AZARA_SPOT_NAMES].sort(), ['altar', 'duchan', 'exit', 'heichal', 'laver', 'ramp'])
  for (const name of AZARA_SPOT_NAMES) equal(cardForAzaraSpot(name) === null, name === 'exit', name)
})

test('azara.json has the court\'s shape: the same world, no lamps, the altar\'s fires, the camera high on the Heichal', () => {
  equal(AZ_RAW.version, 1)
  equal(AZ_RAW.cell, CELL)
  deepEqual(AZ_RAW.world, [640, 560])
  equal(AZ_RAW.cols * AZ_RAW.cell, 640)
  equal(AZ_RAW.rows * AZ_RAW.cell, 560)
  equal(AZ_RAW.mask.length, 5600)
  ok(/^[01]+$/.test(AZ_RAW.mask))
  deepEqual(Object.keys(AZ_RAW.spots).sort(), [...AZARA_SPOT_NAMES].sort())
  deepEqual(AZ_RAW.flames, [])
  ok(AZ_RAW.altar.length >= 1)
  deepEqual(Object.keys(AZ_RAW).sort(), Object.keys(RAW).sort(), 'the same keys as court.json')
  deepEqual(AZ_RAW.art, { day: 'day.webp', night: 'night.webp' })
  equal(AZ_RAW.depth.file, 'depth.png')
  for (const p of [AZ_RAW.look, AZ_RAW.smoke, ...AZ_RAW.altar]) ok(p[0] >= 0 && p[0] < W && p[1] >= 0 && p[1] < H, String(p))
  // The look is high: above every walkable cell, so the camera has somewhere to rise to.
  const top = Math.min(...walkCells(AZ_RAW).map(([, cy]) => cy * CELL))
  ok(AZ_RAW.look[1] < top - 100, `look ${AZ_RAW.look[1]}, floor from ${top}`)
})

test('decodeAzara: one code path with the court, its own art folder, never mirrored', () => {
  const s = AZARA.station
  equal(AZARA.scene, 'azara')
  equal(COURT.scene, 'court')
  equal(s.period, 'second-temple')
  equal(s.art, 'azara')
  equal(COURT.station.art, 'court')
  equal(worldW(s), 640)
  equal(worldH(s), 560)
  for (let i = 0; i < s.walk.length; i++) equal(s.walk[i], AZ_RAW.mask[i] === '1' ? 1 : 0)
  deepEqual(s.spawn, centreOf(AZ_RAW.spawn))
  for (const name of AZARA_SPOT_NAMES) deepEqual(AZARA.spots[name], centreOf(AZ_RAW.spots[name]))
  deepEqual(AZARA.art, { day: '/time-quest/azara/day.webp', night: '/time-quest/azara/night.webp', depth: '/time-quest/azara/depth.png' })
  deepEqual(AZARA.look, { x: AZ_RAW.look[0], y: AZ_RAW.look[1] })
  deepEqual(AZARA.flames, [])
  equal(AZARA.altar.length, AZ_RAW.altar.length)
  // A file missing a place is refused, not decoded with a hole.
  const spots: Partial<AzaraFile['spots']> = { ...AZ_RAW.spots }
  delete spots.duchan
  let threw = false
  try { decodeAzara({ ...AZ_RAW, spots } as AzaraFile) } catch { threw = true }
  ok(threw, 'a missing spot throws')
})

test('azara: the strip is one band, four-way connected end to end, two cells wide', () => {
  const cells = walkCells(AZ_RAW)
  equal(cells.length, 48, 'the band\'s cells')
  const seen = reach(AZARA.station.walk, AZ_RAW.cols, AZ_RAW.rows, AZ_RAW.spawn)
  for (const [cx, cy] of cells) ok(seen[cy * AZ_RAW.cols + cx], `[${cx},${cy}] reachable`)
  // Its two ends: the cells farthest apart, both reached from the spawn.
  let far = 0, ends: [Cell, Cell] = [cells[0], cells[0]]
  for (const a of cells) for (const b of cells) {
    const d = Math.hypot(a[0] - b[0], a[1] - b[1])
    if (d > far) { far = d; ends = [a, b] }
  }
  ok(far >= 20, `the band runs ${far.toFixed(1)} cells`)
  // Two cells wide: every row of the band holds two to four cells (a diagonal band steps by two).
  const perRow = new Map<number, number>()
  for (const [, cy] of cells) perRow.set(cy, (perRow.get(cy) ?? 0) + 1)
  for (const [cy, n] of perRow) ok(n >= 2 && n <= 4, `row ${cy}: ${n}`)
})

test('azara: the spawn and every spot are floor, reachable, and the traveller is wholly seen there', () => {
  const seen = reach(AZARA.station.walk, AZ_RAW.cols, AZ_RAW.rows, AZ_RAW.spawn)
  ok(AZARA.station.walk[AZ_RAW.spawn[1] * AZ_RAW.cols + AZ_RAW.spawn[0]], 'spawn walkable')
  for (const name of AZARA_SPOT_NAMES) {
    const [cx, cy] = AZ_RAW.spots[name]
    ok(seen[cy * AZ_RAW.cols + cx], `${name} reachable`)
    const s = azStand(AZARA.spots[name])
    equal(s.feet, 0, `${name}: feet`)
    equal(s.hidden, 0, `${name}: whole figure`)
  }
  equal(azStand(AZARA.station.spawn).hidden, 0, 'spawn')
})

test('azara: depth.png is 640x560, 8-bit RGB, no colour chunk, and the floor fits its foot formula', () => {
  equal(AZ_PNG.w, 640)
  equal(AZ_PNG.h, 560)
  equal(AZ_PNG.bits, 8)
  equal(AZ_PNG.type, 2)
  for (const c of ['gAMA', 'sRGB', 'iCCP', 'cHRM']) ok(!AZ_PNG.chunks.includes(c), c)
  ok(AZ_PNG.rgba)
  let worst = 0, floors = 0
  for (const [cx, cy] of walkCells(AZ_RAW)) {
    const p = centreOf([cx, cy]), row = Math.round(p.y)
    const err = AZ_DEPTH[row * W + Math.round(p.x)] - footDepth(AZ_RAW.depth, row + .5)
    if (Math.abs(err) >= AZ_RAW.depth.eps) continue
    floors++
    worst = Math.max(worst, Math.abs(err))
  }
  // Measured: 47 of 48 cells, worst 4.18 (the court's build notes 4.1 at pixel centres).
  ok(floors >= 40, `${floors} of 48 cells show the floor`)
  ok(worst <= 5, `floor error ${worst}`)
  ok(Math.abs(AZ_RAW.depth.foot[1]) / 2 < AZ_RAW.depth.eps - worst)
})

test('azara: every pixel of the traveller is kept on every cell of the strip', () => {
  const total = opaqueCount(STANDING)
  const report: string[] = []
  for (const cell of walkCells(AZ_RAW)) {
    const s = azStand(centreOf(cell))
    equal(s.hidden + s.shown, total)
    equal(opaqueCount(s.rgba), total)
    if (s.hidden) report.push(`[${cell}] ${s.hidden}`)
  }
  // Measured on 2026-12-24: four cells at the two ends of the band, where the
  // frame's foreground covers part of him ([60,48] 25 px; [40,60] 129, [40,61]
  // 153, [39,61] 305 of his pixels); none of them is a place or the spawn.
  ok(report.length <= 4, report.join('; '))
  for (const name of AZARA_SPOT_NAMES) ok(!report.some(r => r.startsWith(`[${AZ_RAW.spots[name]}]`)), name)
})

test('azara\'s files stay inside the court\'s budgets', () => {
  const kb = (f: string) => statSync(join(AZ_DIR, f)).size / 1024
  ok(kb('day.webp') <= 160, `day ${kb('day.webp')}`)
  ok(kb('night.webp') <= 160, `night ${kb('night.webp')}`)
  ok(kb('depth.png') <= 100, `depth ${kb('depth.png')}`)
  ok(kb('azara.json') <= 12, `azara.json ${kb('azara.json')}`)
})

test('in both scenes the places stand apart and the arrival point is clear of every place', () => {
  // Two markers closer than 24 px read as one, and an arrival on a place opens it at once.
  for (const [scene, spots, spawn] of [
    ['court', COURT.spots, COURT.station.spawn],
    ['azara', AZARA.spots, AZARA.station.spawn],
  ] as const) {
    const all = Object.entries(spots) as [string, { x: number; y: number }][]
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const d = distance(all[i][1], all[j][1])
        ok(d >= 24, `${scene}: ${all[i][0]} and ${all[j][0]} are ${d.toFixed(1)} px apart`)
      }
      const d = distance(spawn, all[i][1])
      ok(d >= 12, `${scene}: the arrival is ${d.toFixed(1)} px from ${all[i][0]}`)
    }
  }
})
