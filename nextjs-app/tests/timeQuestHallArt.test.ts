import { deepEqual, equal, notDeepEqual, ok } from 'node:assert/strict'
import { test } from 'node:test'
import { HALL_H, HALL_PALETTE, HALL_PARTS, HALL_W, hallRects } from '../components/timeQuest/hallArt'
import { HALL_PART_ORDER, type HallPartId } from '../components/timeQuest/hallTypes'

const mk = (on: (p: HallPartId) => boolean) =>
  Object.fromEntries(HALL_PART_ORDER.map(p => [p, on(p)])) as Record<HallPartId, boolean>
const ALL = mk(() => true)
const NONE = mk(() => false)

test('every rect lies inside the picture', () => {
  for (const r of hallRects(ALL)) {
    ok(r.w > 0 && r.h > 0 && r.x >= 0 && r.y >= 0 && r.x + r.w <= HALL_W && r.y + r.h <= HALL_H, JSON.stringify(r))
  }
})

test('a part draws something when built and nothing when not', () => {
  deepEqual(HALL_PARTS, HALL_PART_ORDER)
  for (const p of HALL_PARTS) {
    ok(hallRects(mk(q => q === p)).filter(r => r.part === p).length > 0, p)
    equal(hallRects(mk(q => q !== p)).filter(r => r.part === p).length, 0, p)
  }
})

test('toggling one part leaves every other part\'s pixels alone', () => {
  const by = (list: ReturnType<typeof hallRects>, part: HallPartId) => list.filter(r => r.part === part)
  for (const p of HALL_PARTS) {
    const without = hallRects(mk(q => q !== p))
    for (const q of HALL_PARTS) if (q !== p) deepEqual(by(without, q), by(hallRects(ALL), q), `${p} vs ${q}`)
  }
})

test('the order is deterministic and the roof is above the walls', () => {
  deepEqual(hallRects(ALL), hallRects({ ...ALL }))
  const parts = hallRects(ALL).map(r => r.part)
  ok(parts.lastIndexOf('walls') < parts.indexOf('roof'))
  equal(parts[parts.length - 1], 'roof')
})

test('the whole differs from every picture missing one part', () => {
  const whole = JSON.stringify(hallRects(ALL))
  for (const p of HALL_PARTS) notDeepEqual(JSON.stringify(hallRects(mk(q => q !== p))), whole, p)
})

test('every colour is from the palette', () => {
  const palette = new Set<string>(Object.values(HALL_PALETTE))
  for (const r of hallRects(ALL)) ok(palette.has(r.color), r.color)
})

test('the empty world draws nothing', () => {
  deepEqual(hallRects(NONE), [])
})

test('the cornerstone is a footing inside the wall line', () => {
  const stone = hallRects(mk(q => q === 'cornerstone'))
  ok(stone.length > 0)
  const walls = hallRects(mk(q => q === 'walls'))
  const left = Math.min(...walls.map(r => r.x)), right = Math.max(...walls.map(r => r.x + r.w))
  for (const r of stone) ok(r.x >= left && r.x + r.w <= right, JSON.stringify(r))
  // it sits under the walls, which overlap its top
  const wallBottom = Math.max(...walls.map(r => r.y + r.h))
  ok(Math.max(...stone.map(r => r.y + r.h)) > wallBottom)
})

test('no part draws a cross', () => {
  // A thin vertical bar with a thin horizontal bar through its interior, the
  // horizontal reaching both sides of it, is a cross (the first cornerstone's
  // mark and the first window's frame were).
  for (const p of HALL_PARTS) {
    const rs = hallRects(mk(q => q === p))
    for (const v of rs.filter(r => r.h >= 2 * r.w))
      for (const h of rs.filter(r => r.w >= 2 * r.h)) {
        const through = h.x < v.x && h.x + h.w > v.x + v.w && h.y > v.y && h.y + h.h < v.y + v.h
        ok(!through, `${p}: a cross at ${JSON.stringify(v)} / ${JSON.stringify(h)}`)
      }
  }
})

test('the cross check would have caught the old marks', () => {
  const cross = (v: { x: number; y: number; w: number; h: number }, h: typeof v) =>
    h.x < v.x && h.x + h.w > v.x + v.w && h.y > v.y && h.y + h.h < v.y + v.h
  ok(cross({ x: 47, y: 60, w: 2, h: 5 }, { x: 45, y: 62, w: 6, h: 1 }))
  ok(cross({ x: 66, y: 37, w: 2, h: 16 }, { x: 62, y: 44, w: 10, h: 2 }))
})
