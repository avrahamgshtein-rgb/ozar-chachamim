import { deepEqual, equal, ok } from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { getAllConnections, getAllSages, getSageById } from '../lib/serverData'
import { buildTimeQuest } from '../lib/timeQuest'
import { isPerson } from '../lib/person'
import {
  DAILY_KEEP, STAR_GOLD, STAR_INK, currentDailyStreak, dailyGuest, earnDay, earnedToday, emptyDaily, guestKey, guestPool, guestStep,
  parseDaily, starRects, streakBucket,
  STAR_MIN_CSS, starArm, guestChipAction, guestEdgeSpot, guestEdgeRects, guestPlateHalf, boxOf, clearOfHud, GUEST_GUIDE_MS, DIR_WORD,
} from '../components/timeQuest/daily'
import { CHEVRON_PLATE, chevronPlace, chevronRects } from '../components/timeQuest/format'
import { viewSize } from '../components/timeQuest/world'
import { findCross, raster } from './timeQuestPixels'

const degree = new Map<string, number>()
for (const link of getAllConnections()) for (const id of [link.source, link.target]) degree.set(id, (degree.get(id) ?? 0) + 1)
const stops = buildTimeQuest(getSageById, getAllSages, id => degree.get(id) ?? 0)
const TODAY = 20444

test('the guest of the day: same day and reach, same guest; two days running, two people', () => {
  for (let done = 0; done <= stops.length; done++) {
    const pool = guestPool(stops, done)
    const a = dailyGuest(TODAY, pool), b = dailyGuest(TODAY, guestPool(stops, done))
    deepEqual(a, b, `done ${done}`)
    for (let d = TODAY; d < TODAY + 400; d++) {
      const g = dailyGuest(d, pool)!, h = dailyGuest(d + 1, pool)!
      ok(guestKey(g) !== guestKey(h), `done ${done}: days ${d} and ${d + 1}`)
    }
    // Every person once a cycle.
    const seen = new Set(Array.from({ length: pool.length }, (_, i) => guestKey(dailyGuest(TODAY + i, pool)!)))
    equal(seen.size, pool.length, `done ${done}: a full cycle`)
  }
})

test('the guest stands in a station reached, and is always a person on the roster', () => {
  for (let done = 0; done <= stops.length; done++) {
    const pool = guestPool(stops, done)
    for (const g of pool) {
      ok(g.station <= done, `done ${done}: station ${g.station}`)
      const sage = getSageById(g.id)
      ok(sage && isPerson(sage), `${g.id} is a person`)
      if (g.kind === 'local') equal(stops[g.station].locals[g.local!].id, g.id)
      else equal(stops[g.station].id, g.id)
    }
  }
  equal(guestPool(stops, 0).every(g => g.station === 0), true, 'a first visit: the first station only')
  equal(dailyGuest(TODAY, []), null)
  equal(guestStep(1), 0)
  for (let n = 2; n < 200; n++) ok(guestStep(n) > 0 && guestStep(n) < n, `step for ${n}`)
})

test('the stored days: garbage, a future day, a gap, the 60-day cap', () => {
  for (const raw of [null, '', 'nonsense', '[]', '{"days":"x"}', '{"days":[-1,0,1.5,"3"]}', 'null']) deepEqual(parseDaily(raw, TODAY), emptyDaily(), String(raw))
  // A day after today is dropped (a clock turned back), and the streak follows the days.
  const future = parseDaily(JSON.stringify({ days: [TODAY - 1, TODAY + 3], last: TODAY + 3, streak: 9, best: 2 }), TODAY)
  deepEqual(future, { days: [TODAY - 1], last: TODAY - 1, streak: 1, best: 2 })
  // A run of three, a gap, then two: the streak is the last run.
  const gap = parseDaily(JSON.stringify({ days: [10, 11, 12, 20, 21], streak: 5, best: 3 }), 30)
  equal(gap.streak, 2); equal(gap.best, 3); equal(gap.last, 21)
  // The streak lives only from yesterday.
  equal(currentDailyStreak(gap, 21), 2); equal(currentDailyStreak(gap, 22), 2); equal(currentDailyStreak(gap, 23), 0)
  // Sixty kept, the newest.
  const many = Array.from({ length: 90 }, (_, i) => 1000 + i)
  const capped = parseDaily(JSON.stringify({ days: many, streak: 90, best: 90 }), 2000)
  equal(capped.days.length, DAILY_KEEP); equal(capped.days[0], 1030); equal(capped.streak, 90, 'a run longer than the window keeps its count')
  let s = emptyDaily()
  for (let d = 1; d <= 100; d++) s = earnDay(s, d)
  equal(s.days.length, DAILY_KEEP); equal(s.streak, 100); equal(s.best, 100)
})

test('earning: once a day, a streak from yesterday, a new run after a gap', () => {
  let s = earnDay(emptyDaily(), TODAY)
  deepEqual(s, { days: [TODAY], last: TODAY, streak: 1, best: 1 })
  ok(earnedToday(s, TODAY))
  equal(earnDay(s, TODAY), s, 'twice on one day changes nothing')
  s = earnDay(s, TODAY + 1); equal(s.streak, 2)
  s = earnDay(s, TODAY + 3); equal(s.streak, 1); equal(s.best, 2)
  // What the game stores survives the parser unchanged.
  deepEqual(parseDaily(JSON.stringify(s), TODAY + 3), s)
})

test('the event carries a band of the streak, fired once and only on earning', () => {
  deepEqual([1, 2, 3, 4, 7, 8, 30].map(streakBucket), ['1', '2-3', '2-3', '4-7', '4-7', '8+', '8+'])
  const src = readFileSync(join(__dirname, '../components/timeQuest/TimeQuest.tsx'), 'utf8')
  const calls = [...src.matchAll(/track\('quest_daily',\s*\{([^}]*)\}\)/g)]
  equal(calls.length, 1, 'one call site')
  equal(calls[0][1].trim(), 'streak: streakBucket(next.streak)')
  // It sits behind the once-a-day guard: the day already earned returns first.
  const at = src.indexOf("track('quest_daily'")
  const fn = src.slice(src.lastIndexOf('const earnGuest', at), at)
  ok(/if \(earnedToday\(current, today\)\) return/.test(fn), 'a day earned is never earned again')
})

test('the star over the guest is not a cross, in either twinkle, calm or not', () => {
  for (const calm of [false, true]) for (const t of [0, .2, .4, .7]) {
    const g = raster({ rects: starRects(20, 20, t, calm) }, 40, 40)
    equal(findCross(g), null, `t ${t} calm ${calm}`)
    const colours = new Set(g.px.filter(Boolean))
    ok(colours.has(STAR_GOLD) && colours.has(STAR_INK))
  }
  equal(JSON.stringify(starRects(20, 20, 0, true)), JSON.stringify(starRects(20, 20, .4, true)), 'still in calm mode')
  // The detector this file trusts finds a plus planted beside the star.
  const g = raster({ rects: [...starRects(20, 20, 0, false), { x: 34, y: 33, w: 1, h: 3, color: STAR_GOLD }, { x: 33, y: 34, w: 3, h: 1, color: STAR_GOLD }] }, 40, 40)
  ok(findCross(g))
})

// ---------- finding the guest (review of round 29) ----------

const CHIP = { ready: true, earned: false, index: 3, sheetOpen: false, passage: false, opening: false }

test('the guest chip: the trip from another station, the way to him in this one, gone once he is met', () => {
  equal(guestChipAction({ ...CHIP, guestStation: 5 }), 'travel', 'another station: the trip')
  equal(guestChipAction({ ...CHIP, guestStation: 3 }), 'guide', 'this station: the chip stays and points the way')
  equal(guestChipAction({ ...CHIP, guestStation: 3, earned: true }), null, 'met today: no chip')
  equal(guestChipAction({ ...CHIP, guestStation: 5, earned: true }), null)
  for (const block of ['sheetOpen', 'passage', 'opening'] as const) {
    equal(guestChipAction({ ...CHIP, guestStation: 3, [block]: true }), null, `${block}: steps aside`)
    equal(guestChipAction({ ...CHIP, guestStation: 5, [block]: true }), null)
  }
  equal(guestChipAction({ ...CHIP, guestStation: null }), null, 'no guest today')
  equal(guestChipAction({ ...CHIP, guestStation: 3, ready: false }), null)
  equal(GUEST_GUIDE_MS, 8000)
  // What the status line says is only words the game already holds.
  const canvas = readFileSync(join(__dirname, '../components/timeQuest/WorldCanvas.tsx'), 'utf8')
  for (const word of Object.values(DIR_WORD)) ok(canvas.includes(`'${word}'`), word)
  const quest = readFileSync(join(__dirname, '../components/timeQuest/TimeQuest.tsx'), 'utf8')
  ok(quest.includes('`אורח היום ${DIR_WORD[way]}`'))
})

test('the star over the head is at least STAR_MIN_CSS on a phone and on a desktop, and grows no more than it must', () => {
  equal(STAR_MIN_CSS, 24)
  ok(STAR_MIN_CSS >= 20, 'the review asked for 20 at the least')
  const sizes: string[] = []
  for (const [w, h] of [[360, 780], [390, 844], [844, 390], [768, 1024], [1440, 900], [1920, 1080]]) {
    const view = viewSize(w, h)
    const per = w / view.w
    const arm = starArm(per)
    const rects = starRects(50, 50, 0, true, arm)
    const gold = boxOf(rects.filter(r => r.color === STAR_GOLD))
    const css = (gold.x1 - gold.x0 + 1) * per
    equal(gold.x1 - gold.x0 + 1, 2 * arm + 1)
    equal(gold.y1 - gold.y0 + 1, 2 * arm + 1)
    ok(css >= STAR_MIN_CSS, `${w}x${h}: ${css.toFixed(1)} css px`)
    if (arm > 5) ok((2 * arm - 1) * per < STAR_MIN_CSS, `${w}x${h}: grown more than it needs (${css.toFixed(1)})`)
    sizes.push(`${w}:${arm}:${css.toFixed(1)}`)
    for (const calm of [false, true]) for (const t of [0, .4]) {
      const g = raster({ rects: starRects(40, 40, t, calm, arm) }, 80, 80)
      equal(findCross(g), null, `${w}x${h} arm ${arm} t ${t} calm ${calm}`)
    }
  }
  for (const arm of [5, 6, 7, 8]) for (const t of [0, .4]) equal(findCross(raster({ rects: starRects(40, 40, t, false, arm) }, 80, 80)), null, `arm ${arm}`)
  // The phone the review measured on grew; the first drawing (arm 5) is unchanged.
  ok(sizes.some(x => x.startsWith('390:6:')), sizes.join(' '))
  equal(JSON.stringify(starRects(20, 20, 0, true)), JSON.stringify(starRects(20, 20, 0, true, 5)))
})

test('the star stays clear of the top row: under a chip it is drawn below it', () => {
  const hud = [{ x0: 100, y0: 2, x1: 160, y1: 20 }]
  equal(clearOfHud(40, 10, 12, hud), 10, 'not under the row: where it was')
  equal(clearOfHud(120, 10, 12, hud), 33, 'under it: its top one pixel below the row')
  equal(clearOfHud(120, 10, 12, [...hud, { x0: 110, y0: 21, x1: 130, y1: 40 }]), 53, 'and below a second chip under the first')
})

test('the edge marker: inside the window, off the chevron plate, a star and not a cross, still in calm', () => {
  for (const [sw, sh] of [[390, 844], [844, 390], [1440, 900]]) {
    const view = viewSize(sw, sh)
    const arm = starArm(sw / view.w)
    const half = guestPlateHalf(arm)
    const cam = { x: 400, y: 300 }
    const mid = { x: cam.x + view.w / 2, y: cam.y + view.h / 2 }
    let checked = 0, shared = 0
    for (let a = 0; a < 360; a += 7.5) {
      const r = (a * Math.PI) / 180
      const far = (k: number) => ({ x: mid.x + Math.cos(r) * view.w * k, y: mid.y + Math.sin(r) * view.h * k })
      const guest = far(1.3)
      const place = chevronPlace(guest, cam, view)
      equal(place.kind, 'edge')
      // The host in the same direction (the hardest case) and in no direction.
      for (const host of [far(1.1), far(1.6), null]) {
        const chev = host ? chevronPlace(host, cam, view) : null
        const spot = guestEdgeSpot(place, chev, view, arm)
        ok(spot, 'off screen: a marker')
        const rects = guestEdgeRects(spot!.x, spot!.y, arm, 0, false)
        const box = boxOf(rects)
        ok(box.x0 >= 0 && box.y0 >= 0 && box.x1 < view.w && box.y1 < view.h, `${sw}x${sh} ${a}°: inside ${JSON.stringify(box)}`)
        equal(box.x1 - box.x0 + 1, 2 * half + 1)
        if (chev && chev.kind === 'edge') {
          if (chev.dir === place.dir) shared++
          const c = boxOf([...chevronRects(chev, 0), ...chevronRects(chev, 2)])
          const apart = box.x1 < c.x0 || c.x1 < box.x0 || box.y1 < c.y0 || c.y1 < box.y0
          ok(apart, `${sw}x${sh} ${a}°: the marker ${JSON.stringify(box)} touches the chevron ${JSON.stringify(c)}`)
        }
        checked++
      }
      // A star: gold reaching out on the axes and on the diagonals, on a dark plate, no plus.
      const spot = guestEdgeSpot(place, null, view, arm)!
      for (const calm of [false, true]) for (const t of [0, .4]) {
        const rects = guestEdgeRects(spot.x, spot.y, arm, t, calm)
        const g = raster({ rects }, view.w, view.h)
        equal(findCross(g), null, `${sw}x${sh} ${a}° t ${t} calm ${calm}`)
        const at = (x: number, y: number) => g.px[(spot.y + y) * g.w + spot.x + x]
        const k = arm - 2
        for (const [dx, dy] of [[0, -arm], [0, arm], [-arm, 0], [arm, 0], [-k, -k], [k, -k], [-k, k], [k, k]]) equal(at(dx, dy), STAR_GOLD, `ray ${dx},${dy}`)
        equal(at(-half + 1, -half + 1), CHEVRON_PLATE, 'on the dark plate')
      }
      equal(JSON.stringify(guestEdgeRects(spot.x, spot.y, arm, 0, true)), JSON.stringify(guestEdgeRects(spot.x, spot.y, arm, .6, true)), 'still in calm mode')
    }
    ok(checked > 100 && shared > 40, `${sw}x${sh}: ${checked} cases, ${shared} with the chevron on the same edge`)
  }
  // Clear of the top chips: the desktop case the browser check found (a guest
  // up and to the right, his marker under the guest chip).
  {
    const view = { w: 480, h: 272 }
    const hud = [{ x0: 2, y0: 2, x1: 40, y1: 12 }, { x0: 416, y0: 2, x1: 478, y1: 22 }, { x0: 424, y0: 19, x1: 478, y1: 39 }]
    const place = chevronPlace({ x: 297 + 562, y: 88 + 12 }, { x: 297, y: 88 }, view)
    const spot = guestEdgeSpot(place, { kind: 'edge', dir: 'left', x: 8, y: 30 }, view, 5, hud)!
    const box = boxOf(guestEdgeRects(spot.x, spot.y, 5, 0, true))
    for (const b of hud) ok(box.x1 < b.x0 || b.x1 < box.x0 || box.y1 < b.y0 || b.y1 < box.y0, `${JSON.stringify(box)} under ${JSON.stringify(b)}`)
    ok(box.y1 < view.h && box.x1 < view.w)
  }
  // On screen there is no edge marker.
  const view = viewSize(390, 844)
  equal(guestEdgeSpot(chevronPlace({ x: 400 + view.w / 2, y: 300 + view.h / 2 }, { x: 400, y: 300 }, view), null, view, 6), null)
})
