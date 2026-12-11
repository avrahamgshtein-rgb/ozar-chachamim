import { placeProps } from '../components/timeQuest/props'
import { makeCrowd, stepCrowd } from '../components/timeQuest/crowd'
import { deepEqual, equal, ok } from 'node:assert/strict'
import { test } from 'node:test'
import { getSageById } from '../lib/serverData'
import { buildTimeQuest } from '../lib/timeQuest'
import { ALL_PERIODS } from '../lib/types'
import mapFile from '../public/time-quest/maps.json'
import {
  CELL, POI_KINDS, WORLD_H, WORLD_W, camera, cellOf, centreOf, decodeMap, directionFor,
  facingOf, findPath, moveBy, nearestFloor, standable, viewSize, walkable, type MapFile,
} from '../components/timeQuest/world'
import { CHALLENGE_LABEL, challengeFor, explain, gateKindFor, orderMatches } from '../components/timeQuest/puzzles'
import { FIND_KINDS, countFinds, foundAt, readProgress, withFind } from '../components/timeQuest/progress'
import { OBJECTS } from '../components/timeQuest/fieldNotes'

const FILE = mapFile as unknown as MapFile
const stops = buildTimeQuest(getSageById)
const maps = ALL_PERIODS.map(period => decodeMap(period, FILE.maps[period]))

test('every station has a generated map whose grid matches the artwork', () => {
  equal(FILE.cell, CELL)
  deepEqual(FILE.world, [WORLD_W, WORLD_H])
  deepEqual(Object.keys(FILE.maps), [...ALL_PERIODS])
  for (const map of maps) {
    equal(map.cols * CELL, WORLD_W)
    equal(map.rows * CELL, WORLD_H)
    equal(map.walk.length, map.cols * map.rows)
    const open = map.walk.reduce((total, cell) => total + cell, 0)
    ok(open / map.walk.length > 0.05 && open / map.walk.length < 0.45, `${map.period} walkable share ${open / map.walk.length}`)
  }
})

test('the player can stand on, and walk to, every landmark of every station', () => {
  for (const map of maps) {
    ok(standable(map, map.spawn.x, map.spawn.y), `${map.period} spawn`)
    for (const kind of POI_KINDS) {
      const point = map.poi[kind]
      ok(walkable(map, point), `${map.period} ${kind} walkable`)
      ok(standable(map, point.x, point.y), `${map.period} ${kind} standable`)
      const path = findPath(map, map.spawn, point)
      ok(path.length > 0, `${map.period} ${kind} reachable from spawn`)
      const last = path[path.length - 1]
      ok(Math.hypot(last.x - point.x, last.y - point.y) < CELL, `${map.period} ${kind} path ends on it`)
    }
  }
})

test('the sage of a station stands a real walk away from where the player enters', () => {
  for (const map of maps) {
    const steps = findPath(map, map.spawn, map.poi.guide).length
    ok(steps >= 20, `${map.period} guide is ${steps} steps away`)
  }
})

test('the two side finds are not the same place as anything else', () => {
  for (const map of maps) {
    const seen = new Set(POI_KINDS.map(kind => cellOf(map.poi[kind]).join(',')))
    equal(seen.size, POI_KINDS.length, `${map.period} landmarks overlap`)
  }
})

test('walls stop the walker, and a blocked diagonal slides along the wall', () => {
  const map = maps[0]
  const blocked = { x: 4, y: 4 } // inside the border the generator always blocks
  equal(walkable(map, blocked), false)
  equal(standable(map, blocked.x, blocked.y), false)
  const start = map.spawn
  const far = moveBy(map, start, 0, -400)
  ok(standable(map, far.x, far.y), 'a long push upward never leaves the floor')
  const sideways = moveBy(map, start, -3, -3)
  ok(standable(map, sideways.x, sideways.y))
})

test('an arrow pressed into the kerb of a diagonal street still walks', () => {
  // Every one of these streets runs on the diagonal. Pressing a cardinal key must
  // get the traveller somewhere, or the keyboard is useless on nine of eleven maps.
  let worked = 0
  for (const map of maps) {
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
      const moved = moveBy(map, map.spawn, dx * 3, dy * 3)
      if (moved.x !== map.spawn.x || moved.y !== map.spawn.y) worked++
    }
  }
  ok(worked >= maps.length * 3, `only ${worked} of ${maps.length * 4} presses moved the traveller`)
})

test('a tap on a roof walks to the nearest open ground instead of nowhere', () => {
  for (const map of maps) {
    const roof = { x: 8, y: 8 }
    const landing = nearestFloor(map, roof)
    ok(walkable(map, landing), `${map.period} fallback is walkable`)
  }
})

test('the camera never shows past the edge of the picture', () => {
  const { w, h } = viewSize(960, 540)
  ok(w <= WORLD_W && h <= WORLD_H)
  for (const point of [{ x: 0, y: 0 }, { x: WORLD_W, y: WORLD_H }, { x: 320, y: 180 }]) {
    const view = camera(point, w, h)
    ok(view.x >= 0 && view.y >= 0, 'no blank edge before the picture')
    ok(view.x + w <= WORLD_W && view.y + h <= WORLD_H, 'no blank edge after it')
  }
  ok(viewSize(360, 450).w < viewSize(1200, 675).w, 'a phone sees a narrower slice, so the walker stays large')
})

test('keys and directions agree, in both the arrow and the WASD layout', () => {
  deepEqual(directionFor('ArrowUp'), directionFor('w'))
  deepEqual(directionFor('arrowleft'), directionFor('A'))
  equal(directionFor('q'), undefined)
  equal(facingOf(1, 0, 'north'), 'east')
  equal(facingOf(0, 1, 'north'), 'south')
  equal(facingOf(0, 0, 'west'), 'west')
})

test('grid and world coordinates convert back to each other', () => {
  deepEqual(cellOf(centreOf([7, 3])), [7, 3])
})

test('four of the eleven stations end in a gate, one of each kind to begin with', () => {
  const kinds = stops.map((_, i) => gateKindFor(i)).filter(Boolean)
  equal(kinds.length, 4)
  ok(new Set(kinds).size >= 3, 'the gates are not all the same puzzle')
  for (const kind of kinds) ok(CHALLENGE_LABEL[kind!])
})

test('every gate is solvable, and a wrong answer is told why without a new claim', () => {
  for (let i = 0; i < stops.length; i++) {
    const challenge = challengeFor(stops, i)
    if (challenge.kind === 'order') {
      equal(challenge.options.length, challenge.correct.length)
      ok(orderMatches(challenge.correct, challenge.correct))
      const flipped = [challenge.correct[1], challenge.correct[0], ...challenge.correct.slice(2)]
      equal(orderMatches(flipped, challenge.correct), false)
      ok(explain(stops, challenge, flipped.join(',')).length > 0)
      equal(explain(stops, challenge, challenge.correct.join(',')), '')
      continue
    }
    const ids = challenge.options.map(option => option.id)
    equal(new Set(ids).size, ids.length, `station ${i} repeats an option`)
    ok(ids.includes(challenge.correct as never), `station ${i} has no right answer among its options`)
    equal(explain(stops, challenge, challenge.correct), '')
    for (const id of ids) if (id !== challenge.correct) ok(explain(stops, challenge, id).length > 0, `station ${i} gives no reason for ${id}`)
    if (challenge.kind === 'match') equal(challenge.card, OBJECTS[stops[i].period].title)
    if (challenge.kind === 'who') {
      const target = stops.find(s => s.id === challenge.correct)!
      ok(target, `station ${i} asks about nobody`)
      // Only the real gates (5 and 10) are reached with a journey behind them; the
      // fallback kind for a station with no gate may draw on the whole road.
      if (gateKindFor(i)) ok(stops.indexOf(target) < i, `gate ${i} asks about a sage not yet met`)
      ok(challenge.clues.length >= 3)
      ok(challenge.clues.some(clue => clue.includes(target.era)), 'the clues come from the catalogue entry')
      ok(challenge.clues.some(clue => clue.includes(target.scene)), 'one clue names where he was met')
      if (gateKindFor(i)) for (const option of challenge.options) ok(stops.findIndex(s => s.id === option.id) < i, `gate ${i} offers an unmet sage`)
    }
  }
})

test('the four women of the road are spoken of in the feminine, as the roster marks them', () => {
  const women = stops.filter(stop => stop.feminine).map(stop => stop.name)
  ok(women.length >= 4, `only ${women.length} women found on the road`)
  ok(women.includes('שרה אמנו'))
  for (let i = 0; i < stops.length; i++) {
    const challenge = challengeFor(stops, i)
    if (challenge.kind !== 'who') continue
    const target = stops.find(s => s.id === challenge.correct)!
    const era = challenge.clues[0]
    ok(era.includes(target.feminine ? 'היא משויכת' : 'הוא משויך'), `${target.name}: ${era}`)
    for (const option of challenge.options) {
      if (option.id === challenge.correct) continue
      const other = stops.find(s => s.id === option.id)!
      const said = explain(stops, challenge, option.id)
      if (!said.includes('משויכ')) continue
      ok(said.includes(other.feminine ? 'משויכת' : 'משויך'), `${other.name}: ${said}`)
    }
  }
})

test('a gate is the same for every visitor, every time', () => {
  deepEqual(challengeFor(stops, 2), challengeFor(stops, 2))
  deepEqual(challengeFor(stops, 8), challengeFor(stops, 8))
})

test('a save from the published game is read, and nothing already earned is lost', () => {
  const ids = stops.map(stop => stop.id)
  const v1 = { done: 6, discoveries: [ids[0], ids[3]], objects: [ids[0]], current: 4, finished: false }
  const migrated = readProgress(v1, ids)
  equal(migrated.done, 6)
  equal(migrated.current, 4)
  deepEqual(foundAt(migrated, ids[0]).sort(), ['lore', 'object'])
  deepEqual(foundAt(migrated, ids[3]), ['lore'])
  equal(countFinds(migrated), 3)
})

test('a damaged or forged save cannot unlock the journey', () => {
  const ids = stops.map(stop => stop.id)
  equal(readProgress('nonsense', ids).done, 0)
  equal(readProgress({ done: 99 }, ids).done, 0)
  equal(readProgress({ done: 2, current: 9 }, ids).current, 2)
  deepEqual(readProgress({ found: { 'not-a-sage': ['clue'] } }, ids).found, {})
  deepEqual(readProgress({ found: { [ids[1]]: ['clue', 'hack'] } }, ids).found, { [ids[1]]: ['clue'] })
})

test('a find is recorded once, and the journal counts every kind a station can yield', () => {
  const ids = stops.map(stop => stop.id)
  let progress = readProgress({}, ids)
  for (const kind of FIND_KINDS) progress = withFind(progress, ids[2], kind)
  progress = withFind(progress, ids[2], 'clue')
  equal(countFinds(progress), FIND_KINDS.length)
  equal(withFind(progress, ids[2], 'clue'), progress, 'nothing changes when a find is collected twice')
})

test('props line the kerb and never stand where the player must walk', () => {
  // A prop is scenery. If one could land on a walkable cell it would be an
  // invisible wall, and a landmark behind one would be unreachable.
  for (const map of maps) {
    const props = placeProps(map, map.period, Object.values(map.poi))
    ok(props.length >= 6, `${map.period} has only ${props.length} props`)
    for (const prop of props) {
      ok(!walkable(map, { x: prop.x, y: prop.y }), `${map.period}: a prop stands on the road at ${prop.x},${prop.y}`)
      for (const [kind, at] of Object.entries(map.poi)) {
        const gap = Math.hypot(at.x - prop.x, at.y - prop.y)
        ok(gap >= 26, `${map.period}: a prop hides ${kind} (${gap.toFixed(1)} px away)`)
      }
    }
  }
})

test('the same street is furnished the same way on every visit', () => {
  const map = maps[0]
  const a = placeProps(map, map.period, Object.values(map.poi))
  const b = placeProps(map, map.period, Object.values(map.poi))
  deepEqual(a, b)
})

test('passers-by walk routes that stay on the road, and keep to it as they move', () => {
  for (const map of maps) {
    const crowd = makeCrowd(map, map.period)
    ok(crowd.length >= 1, `${map.period} has nobody walking`)
    for (const person of crowd) {
      for (const step of person.route) {
        ok(walkable(map, step), `${map.period}: a passer-by's route leaves the road`)
      }
      ok(Math.hypot(person.pos.x - map.poi.guide.x, person.pos.y - map.poi.guide.y) >= 40,
        `${map.period}: a passer-by starts on top of the meeting`)
    }
    for (let i = 0; i < 600; i++) stepCrowd(crowd, 1 / 30)
    for (const person of crowd) {
      ok(walkable(map, person.pos), `${map.period}: a passer-by walked off the road`)
    }
  }
})
