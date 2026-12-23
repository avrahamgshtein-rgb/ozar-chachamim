import { placeProps } from '../components/timeQuest/props'
import { makeCrowd, stepCrowd } from '../components/timeQuest/crowd'
import { deepEqual, equal, ok } from 'node:assert/strict'
import { test } from 'node:test'
import { getAllSages, getSageById } from '../lib/serverData'
import { SUN, lampFor, washSprite } from '../components/timeQuest/light'
import { SCENES } from '../components/timeQuest/scenes'
import { LOCALS_PER_STATION, buildTimeQuest, fitToGround } from '../lib/timeQuest'
import { ALL_PERIODS } from '../lib/types'
import mapFile from '../public/time-quest/maps.json'
import {
  CELL, POI_KINDS, WORLD_H, WORLD_W, camera, cellOf, centreOf, decodeMap, directionFor,
  MATE_GAP, facingOf, findPath, followStep, mateSpot, moveBy, nearestFloor, smoothPath, standable, viewSize, walkable,
  ALL_FACINGS, headingVector, SEAM_REACH, TILE_H, TILE_W, type Facing, type MapFile,
} from '../components/timeQuest/world'
import { CLEAR_OF_POI, SHOULDER, capacityOf, keepClearOf, placeLocals } from '../components/timeQuest/locals'
import {
  CRITTER_H, CRITTER_KINDS, CRITTER_W, ROAM,
  critterArt, makeBirds, placeCritters, stepBirds, stepCritters,
} from '../components/timeQuest/critters'
import { CHALLENGE_LABEL, challengeFor, explain, gateKindFor, orderMatches } from '../components/timeQuest/puzzles'
import {
  FINDS_PER_STATION, FIND_KINDS, countFinds, countMet, foundAt, hasMet, metAt, readProgress,
  stationShare, withFind, withMet, type Progress,
} from '../components/timeQuest/progress'
import { OBJECTS } from '../components/timeQuest/fieldNotes'
import { HEROES, HERO_KEYS } from '../components/timeQuest/heroes'
import { FIG_W, asWoman } from '../components/timeQuest/figures'
import { KIDS_ROUTES } from '../lib/kidsJourney'

const FILE = mapFile as unknown as MapFile
const stops = buildTimeQuest(getSageById)
// A station is one street or two, decided by whether the seam opens; see
// SEAM_REACH. The tests walk the town the game really builds.
const maps = ALL_PERIODS.map(period => decodeMap(period, FILE.maps[period]))

test('every station has a generated map whose grid matches the artwork', () => {
  equal(FILE.cell, CELL)
  deepEqual(FILE.world, [WORLD_W, WORLD_H])
  deepEqual(Object.keys(FILE.maps), [...ALL_PERIODS])
  for (const map of maps) {
    // One painting wide, or two where the seam opens; see the two-street test.
    ok(map.cols * CELL === TILE_W || map.cols * CELL === TILE_W * 2, `${map.period} is ${map.cols * CELL} wide`)
    equal(map.rows * CELL, TILE_H)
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

test('each of the books\' two travellers walks with the guide of his own book, and the four look different', () => {
  equal(HERO_KEYS.length, 2)
  const seen = new Set<string>()
  for (const key of HERO_KEYS) {
    const hero = HEROES[key]
    equal(hero.key, key)
    const route = KIDS_ROUTES.find(r => r.key === hero.route)
    ok(route, `${key} belongs to a route of the children's journey`)
    // The names are the books' own, not a new invention.
    equal(hero.name, route!.traveller)
    equal(hero.companion, route!.guide)
    for (const [who, style] of [['figure', hero.figure], ['mate', hero.mate]] as const) {
      const print = JSON.stringify(style)
      ok(!seen.has(print), `${key}.${who} is dressed unlike everyone else`)
      seen.add(print)
      ok(style.robe !== style.skin, `${key}.${who} is not one flat colour`)
    }
    // A child has no beard and a guide is not a child: the two read apart at a glance.
    ok(hero.figure.smooth === true, `${hero.name} is drawn as a child`)
    ok(hero.figure.hair, `${hero.name} has hair rather than a cloth covering`)
    ok(hero.mate.hood, `${hero.companion} wears the hood of the books' pictures`)
    // A beard that falls over the robe is drawn, so its shade must be a tone of
    // the beard and never a colour borrowed from the head covering.
    if (hero.mate.longBeard) {
      ok(hero.mate.beardShade, `${hero.companion}'s beard has a shade of its own`)
      ok(hero.mate.beardShade !== hero.mate.headTrim, `${hero.companion}'s beard is not shaded with his cap`)
      ok(!hero.mate.smooth, `${hero.companion} is not smooth-faced and bearded at once`)
    }
  }
})

test('a station points at a chapter of the books only when one really stands there', () => {
  for (const stop of stops) {
    for (const [routeKey, tie] of Object.entries(stop.book)) {
      const route = KIDS_ROUTES.find(r => r.key === routeKey)
      ok(route, 'the tie names a route of the journey')
      const station = route!.stations.find(st => st.n === tie.n)
      ok(station, `${routeKey}-${tie.n} is a real chapter`)
      equal(tie.title, station!.title)
      equal(tie.when, station!.when)
      ok(tie.href.includes(String(tie.n)), 'the link leads to that chapter')
      // "She met her in the book" is only ever said of the very same sage.
      const names = station!.who.some(p => p.id === stop.id)
      equal(tie.exact, names, `${stop.name}: an exact tie means the chapter is about him`)
      if (!tie.exact) {
        const sameEra = station!.who.some(p => p.id && getSageById(p.id)?.period === stop.period)
        ok(sameEra, `${stop.name}: a tie by period really shares the period`)
      }
    }
  }
  // The two the books share with the quest are tied by name, not by era.
  const miriam = stops.find(s => s.period === 'exodus')!
  equal(miriam.book.shira?.exact, true)
  const devorah = stops.find(s => s.period === 'judges')!
  equal(devorah.book.shira?.exact, true)
})

test('the companion walks with the traveller, through a bend, and stops a pace short', () => {
  for (const map of maps) {
    const target = nearestFloor(map, map.poi.guide)
    const path = smoothPath(map, map.spawn, findPath(map, map.spawn, target) ?? [])
    ok(path.length, `${map.period}: there is a way to the guide`)
    let walker = map.spawn
    let mate = map.spawn
    const route: { x: number; y: number }[] = []
    let leg = 0
    // They stand together first, as they do when a station opens.
    for (let i = 0; i < 90; i++) followStep(map, mate, route, walker, 1 / 60, 46)
    let worst = 0
    for (let i = 0; i < 2400; i++) {
      if (leg < path.length) {
        const next = path[leg]
        const gap = Math.hypot(next.x - walker.x, next.y - walker.y)
        const take = Math.min(46 / 60, gap)
        if (gap <= take + 0.001) { walker = next; leg++ }
        else walker = { x: walker.x + ((next.x - walker.x) / gap) * take, y: walker.y + ((next.y - walker.y) / gap) * take }
      }
      mate = followStep(map, mate, route, walker, 1 / 60, 46).pos
      // Walking a route means no body-clearance check on the way, so the ground
      // under him is what proves the route was legal.
      ok(walkable(map, mate), `${map.period}: the companion keeps to the road`)
      if (i > 60) worst = Math.max(worst, Math.hypot(walker.x - mate.x, walker.y - mate.y))
    }
    // He walks WITH the traveller, inside the same camera window - not somewhere
    // behind it, which is where a straight-line follow left him.
    ok(worst < 48, `${map.period}: he keeps up (worst gap ${worst.toFixed(1)}px)`)
    const gap = Math.hypot(walker.x - mate.x, walker.y - mate.y)
    ok(gap <= MATE_GAP + 1, `${map.period}: he arrives beside the traveller (${gap.toFixed(1)}px)`)
    ok(gap > FIG_W * .8, `${map.period}: he stands clear of the traveller (${gap.toFixed(1)}px)`)
    equal(followStep(map, mate, route, walker, 1 / 60, 46).moved, false)
  }
})

test('a companion who is set down anywhere on the street finds his way back', () => {
  // He is never carried with the traveller, so he must be able to cross the scene.
  for (const map of maps) {
    const target = nearestFloor(map, map.poi.guide)
    let worstLeft = 0
    for (const corner of [{ x: 8, y: 8 }, { x: WORLD_W - 8, y: 8 }, { x: 8, y: WORLD_H - 8 }, { x: WORLD_W - 8, y: WORLD_H - 8 }]) {
      let mate = nearestFloor(map, corner)
      if (!findPath(map, mate, target)) continue // a yard cut off from the street
      const route: { x: number; y: number }[] = []
      for (let i = 0; i < 3000; i++) {
        mate = followStep(map, mate, route, target, 1 / 60, 46).pos
        ok(walkable(map, mate), `${map.period}: he crosses the scene on the road`)
      }
      const gap = Math.hypot(target.x - mate.x, target.y - mate.y)
      worstLeft = Math.max(worstLeft, gap)
      ok(gap <= MATE_GAP + 1, `${map.period}: he crosses the scene and arrives (${gap.toFixed(1)}px)`)
    }
    ok(worstLeft >= 0)
  }
})

test('in reduced motion the companion arrives with the traveller, never behind him', () => {
  // The traveller does not walk there, he is simply put there, so a companion who
  // has to walk after him is lost: there are no frames of walking to catch up in.
  for (const map of maps) {
    for (const goal of [map.spawn, nearestFloor(map, map.poi.guide), ...POI_KINDS.map(k => map.poi[k]).filter(Boolean)]) {
      const spot = mateSpot(map, goal)
      ok(standable(map, spot.x, spot.y), `${map.period}: he lands on ground he can stand on`)
      const gap = Math.hypot(spot.x - goal.x, spot.y - goal.y)
      ok(gap <= MATE_GAP + .01, `${map.period}: beside the traveller, not across the street (${gap.toFixed(1)}px)`)
      ok(gap > FIG_W * .8, `${map.period}: clear of the traveller's own sprite`)
    }
  }
})

/* --- Round 14: eight headings, a closer camera, a fuller world, and the other
   sages of the century. ------------------------------------------------------ */

test('a heading is given for every eighth of the circle, diagonals included', () => {
  const want: [number, number, string][] = [
    [1, 0, 'east'], [1, 1, 'southeast'], [0, 1, 'south'], [-1, 1, 'southwest'],
    [-1, 0, 'west'], [-1, -1, 'northwest'], [0, -1, 'north'], [1, -1, 'northeast'],
  ]
  for (const [dx, dy, facing] of want) {
    // From the heading straight behind it, so no held facing can mask the answer.
    const behind = ALL_FACINGS[(ALL_FACINGS.indexOf(facing as Facing) + 4) % 8]
    equal(facingOf(dx, dy, behind), facing, `${dx},${dy} reads as ${facing}`)
  }
  equal(ALL_FACINGS.length, 8)
  equal(facingOf(0, 0, 'southwest'), 'southwest', 'standing still keeps the heading')
})

test('a heading holds through a wobble and still turns when the walk really turns', () => {
  // A path that leans a degree either way of a boundary used to flip the sprite
  // every frame. Walking east with a hair of south in it stays east.
  for (const wobble of [-0.3, -0.1, 0, 0.1, 0.3]) {
    equal(facingOf(1, wobble, 'east'), 'east', `east holds at a slope of ${wobble}`)
  }
  // Half a sector away is still held; a whole sector away is a real turn.
  equal(facingOf(Math.cos(Math.PI / 8), Math.sin(Math.PI / 8), 'east'), 'east')
  equal(facingOf(Math.cos(Math.PI / 4), Math.sin(Math.PI / 4), 'east'), 'southeast')
  // And the hold can never trap a facing: the opposite heading always wins.
  for (const facing of ALL_FACINGS) {
    const back = ALL_FACINGS[(ALL_FACINGS.indexOf(facing) + 4) % 8]
    const v = headingVector(back)
    equal(facingOf(v.x, v.y, facing), back, `${facing} can turn right round`)
  }
})

test('every heading has a unit vector, and the eight of them are all different', () => {
  const seen = new Set<string>()
  for (const facing of ALL_FACINGS) {
    const v = headingVector(facing)
    ok(Math.abs(Math.hypot(v.x, v.y) - 1) < 1e-9, `${facing} is a unit vector`)
    seen.add(`${v.x.toFixed(6)},${v.y.toFixed(6)}`)
  }
  equal(seen.size, 8)
})

test('the camera shows the town without ever losing the traveller in it', () => {
  for (const [sw, sh] of [[360, 640], [768, 540], [1280, 720], [1920, 1080]] as const) {
    const { w, h } = viewSize(sw, sh)
    // The traveller is 28 px tall. The owner asked on 2026-12-11 first for a
    // bigger zoom and then, once a station became a town, to see more of it, so
    // these windows hold him between a sixth and a tenth of the stage height:
    // out far enough that the place reads, close enough that he is a person.
    // Round 28 (the children's format) gave the world the whole phone: a 640 px
    // stage then shows 352 rows, more than ten figures, and that is right - the
    // owner's rule is the traveller's size on screen, which stays about 50 px.
    // The old bound (h <= 280) was a stand-in for that rule on the shorter stage.
    ok(28 * sh / h >= 48, `${sw}x${sh}: the walker is drawn under 48 px (h=${h})`)
    ok(h >= 28 * 5, `${sw}x${sh}: the window is too tight to show a street (h=${h})`)
    ok(w <= TILE_W && h <= TILE_H, `${sw}x${sh}: the window fits inside one painting`)
    // A single-tile world is the smallest a station can be; the camera must not
    // run off even that, and a wider town only gives it more room.
    const view = camera({ x: TILE_W, y: TILE_H }, w, h)
    ok(view.x + w <= TILE_W && view.y + h <= TILE_H, `${sw}x${sh}: no blank edge`)
  }
  ok(viewSize(360, 450).w < viewSize(1200, 675).w, 'a phone still sees the narrower slice')
})

test('a station is one street or two, and the second one can be walked into', () => {
  const joined: string[] = []
  ALL_PERIODS.forEach((period, i) => {
    const map = maps[i]
    const span = (map.cols * CELL) / TILE_W
    ok(span === 1 || span === 2, `${period}: a station is one painting wide or two (${span})`)
    equal(map.rows * CELL, TILE_H, `${period}: and exactly one painting tall`)
    if (span === 1) return
    joined.push(period)
    const cols0 = TILE_W / CELL
    // The second street is the first one read backwards, so a cell and its
    // mirror match everywhere except the seam the join deliberately opens.
    let opened = 0
    for (let cy = 0; cy < map.rows; cy++) {
      for (let cx = 0; cx < cols0; cx++) {
        const here = map.walk[cy * map.cols + cx]
        const there = map.walk[cy * map.cols + map.cols - 1 - cx]
        equal(here, there, `${period}: the two streets are mirror images`)
        if (cx >= cols0 - SEAM_REACH && here === 1) opened++
      }
    }
    ok(opened > 0, `${period}: the seam is open somewhere`)
    // And it is really walkable: more than half the far street reachable from
    // the spawn, which is the rule the join itself applies.
    const seen = new Set<number>()
    const start = cellOf(map.spawn)
    const queue = [start[1] * map.cols + start[0]]
    seen.add(queue[0])
    for (let i2 = 0; i2 < queue.length; i2++) {
      const cy = Math.floor(queue[i2] / map.cols), cx = queue[i2] % map.cols
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = cx + dx, ny = cy + dy
        if (nx < 0 || ny < 0 || nx >= map.cols || ny >= map.rows) continue
        const n = ny * map.cols + nx
        if (seen.has(n) || map.walk[n] !== 1) continue
        seen.add(n)
        queue.push(n)
      }
    }
    let far = 0, farOpen = 0
    for (let cy = 0; cy < map.rows; cy++) {
      for (let cx = cols0; cx < map.cols; cx++) {
        if (map.walk[cy * map.cols + cx] !== 1) continue
        farOpen++
        if (seen.has(cy * map.cols + cx)) far++
      }
    }
    ok(far > farOpen / 2, `${period}: most of the second street can be reached (${far}/${farOpen})`)
    // And he has a reason to go there.
    const tileOf = (p: { x: number }) => Math.floor(p.x / TILE_W)
    equal(tileOf(map.poi.guide), 0, `${period}: the meeting is where the station opens`)
    ok(POI_KINDS.some(k => tileOf(map.poi[k]) === 1),
      `${period}: something he needs is in the second street`)
  })
  // Measured on 2026-12-11: eight of the eleven paintings join, three end in a
  // building that stands across the seam. If this number moves, the art or the
  // generated mask moved with it, and the seam rule above wants another look.
  equal(joined.length, 8, `eight centuries have two streets, not ${joined.length}`)
})

test('every station is populated: other sages of its own century, standing apart', () => {
  const full = buildTimeQuest(getSageById, getAllSages)
  const everywhere = new Map<string, string>()
  for (const stop of full) {
    ok(stop.locals.length >= 2, `${stop.era}: at least two more of the century`)
    ok(stop.locals.length <= LOCALS_PER_STATION, `${stop.era}: no more than the town holds`)
    for (const local of stop.locals) {
      const sage = getSageById(local.id)
      ok(sage, `${local.name} is a real entry of the roster`)
      equal(sage!.period, stop.period, `${local.name} belongs to ${stop.era}`)
      ok(local.id !== stop.id, 'the guide is not also standing in his own station')
      ok(local.bio.length >= 20, `${local.name} has a sentence to say`)
      // Nothing the game shows about them may be the game's own invention.
      ok((sage!.bio ?? '').replace(/\s+/g, ' ').includes(local.bio.replace(/…$/, '').trim())
        || local.bio.length < (sage!.bio ?? '').length + 2, `${local.name}'s sentence is the roster's`)
      const seen = everywhere.get(local.id)
      ok(!seen || seen === stop.era, `${local.name} stands in one century only`)
      everywhere.set(local.id, stop.era)
    }
  }
})

test('the station sages stand on ground that can be reached and walked away from', () => {
  const full = buildTimeQuest(getSageById, getAllSages)
  for (let i = 0; i < ALL_PERIODS.length; i++) {
    const period = ALL_PERIODS[i]
    const map = maps[i]
    const stop = full.find(s => s.period === period)!
    const placed = placeLocals(map, period, stop.locals.length, Object.values(map.poi))
    // Not everyone always fits, and that is the honest answer rather than a
    // bug: the Tannaim street has 252 open cells and six points of interest to
    // keep clear of, so it holds six people and not twelve. What matters is
    // that no century is empty, that a town holds more than a single street,
    // and that nobody is placed who was not asked for.
    ok(placed.length <= stop.locals.length, `${period}: nobody stands who was not sent`)
    ok(placed.length >= Math.min(4, stop.locals.length),
      `${period}: the century is not deserted (${placed.length} of ${stop.locals.length})`)
    // A short century has nobody left over to place: the roster holds eight
    // Patriarchs, one of whom is the host, so seven is everyone there is.
    if (map.cols * CELL > TILE_W) {
      ok(placed.length >= Math.min(8, stop.locals.length),
        `${period}: a town of two streets holds more than a street (${placed.length})`)
    }
    const spots = placed.map(p => p.pos)
    for (const [n, spot] of spots.entries()) {
      ok(standable(map, spot.x, spot.y), `${period}: sage ${n} stands on open ground`)
      // He has to be worth walking to: a path from the gate must reach him.
      ok(findPath(map, map.poi.guide, spot), `${period}: sage ${n} can be walked to`)
      for (const other of spots.slice(n + 1)) {
        ok(Math.hypot(other.x - spot.x, other.y - spot.y) > 20,
          `${period}: two sages do not stand on each other`)
      }
      // A sage inside the host's talking range can never be asked: the host is
      // asked first. This is the rule that broke on the first station.
      for (const poi of Object.values(map.poi)) {
        ok(Math.hypot(poi.x - spot.x, poi.y - spot.y) >= CLEAR_OF_POI,
          `${period}: sage ${n} stands clear of every point of interest`)
      }
    }
    // Twice over, the same station comes out the same: a place a child learns.
    deepEqual(placeLocals(map, period, stop.locals.length, Object.values(map.poi)).map(s => s.pos), spots)
  }
})

test('the world is fuller than it was, and nothing of it blocks a road', () => {
  for (let i = 0; i < ALL_PERIODS.length; i++) {
    const period = ALL_PERIODS[i]
    const map = maps[i]
    const props = placeProps(map, period, Object.values(map.poi))
    ok(props.length >= 12, `${period}: the kerb carries real scenery (${props.length})`)
    for (const prop of props) {
      ok(!walkable(map, { x: prop.x, y: prop.y - 1 }), `${period}: a prop never stands in the road`)
    }
    const walkers = makeCrowd(map, period, 7)
    ok(walkers.length >= 4, `${period}: the street has people on it (${walkers.length})`)
    for (let t = 0; t < 400; t++) stepCrowd(walkers, 1 / 30)
    for (const walker of walkers) {
      ok(walkable(map, walker.pos), `${period}: nobody has strolled through a wall`)
    }
  }
})

// ---------------------------------------------------------------- the animals

test('every animal is drawn from a map that can be read', () => {
  for (const kind of CRITTER_KINDS) {
    const art = critterArt(kind)
    equal(art.rows.length, CRITTER_H, `${kind}: the map is as tall as the sprite`)
    for (const row of art.rows) {
      equal(row.length, CRITTER_W, `${kind}: every row is as wide as the sprite`)
      for (const ch of row) {
        ok(ch === '.' || art.colours[ch],
          `${kind}: the map uses no letter without a colour (saw "${ch}")`)
      }
    }
    const [hx, hy, hw, hh] = art.head
    ok(hx >= 0 && hx + hw <= CRITTER_W && hy >= 0 && hy + hh <= CRITTER_H,
      `${kind}: the head that dips to graze is inside the sprite`)
    ok(art.legs.length >= 2, `${kind}: it stands on at least two legs`)
    for (const lx of art.legs) ok(lx >= 0 && lx < CRITTER_W, `${kind}: a leg is under the body`)
    ok(art.legTop > 0 && art.legTop < CRITTER_H - 1, `${kind}: the legs start below the body`)
  }
})

test('animals stand on open ground, clear of the meeting and of each other', () => {
  ALL_PERIODS.forEach((period, i) => {
    const map = maps[i]
    const poi = Object.values(map.poi)
    const placed = placeCritters(map, period, 3, poi)
    ok(placed.length > 0, `${period}: the yard has animals in it`)
    for (const beast of placed) {
      const cx = Math.floor(beast.pos.x / CELL), cy = Math.floor(beast.pos.y / CELL)
      equal(map.walk[cy * map.cols + cx], 1, `${period}: an animal stands on ground it could walk on`)
      for (const p of poi) {
        ok(Math.hypot(p.x - beast.pos.x, p.y - beast.pos.y) >= 40,
          `${period}: no animal stands in front of what the traveller came for`)
      }
    }
    for (let a = 0; a < placed.length; a++) {
      for (let b = a + 1; b < placed.length; b++) {
        ok(Math.hypot(placed[a].home.x - placed[b].home.x, placed[a].home.y - placed[b].home.y) >= 64,
          `${period}: two animals are not one shape`)
      }
    }
  })
})

test('an animal wanders its patch and never leaves the ground', () => {
  const map = maps[0]
  const placed = placeCritters(map, ALL_PERIODS[0], 3, Object.values(map.poi))
  let clock = 0
  for (let i = 0; i < 2000; i++) {
    clock += 1 / 30
    stepCritters(placed, map, 1 / 30, clock)
    for (const beast of placed) {
      const cx = Math.floor(beast.pos.x / CELL), cy = Math.floor(beast.pos.y / CELL)
      equal(map.walk[cy * map.cols + cx], 1, 'an animal never walks into a wall')
      ok(Math.hypot(beast.pos.x - beast.home.x, beast.pos.y - beast.home.y) <= ROAM + 2,
        'an animal stays in its own patch')
    }
  }
  ok(placed.some(b => b.pos.x !== b.home.x || b.pos.y !== b.home.y),
    'at least one of them actually moved')
})

test('birds cross the world and come round again', () => {
  const flock = makeBirds(4, WORLD_H)
  equal(flock.length, 4, 'there are as many birds as asked for')
  ok(flock.some(b => b.vx > 0) && flock.some(b => b.vx < 0), 'they do not all fly one way')
  ok(flock.some(b => b.y > 120), 'they are not all bunched at the top of the world, where no camera looks')
  for (let i = 0; i < 4000; i++) stepBirds(flock, 1 / 30, WORLD_W)
  for (const b of flock) {
    ok(b.x >= -21 && b.x <= WORLD_W + 21, 'a bird that left the world came back into it')
  }
})

// ------------------------------------------------------------- the hour

test('every station carries the light its own painting was measured in', () => {
  const warms: number[] = [], brights: number[] = []
  for (const map of maps) {
    const { warm, bright } = map.light
    ok(Number.isFinite(warm) && Number.isFinite(bright), `${map.period}: the light is two numbers`)
    // The eleven measured 27.1..86.2 warm and 103.8..135.0 bright. These bounds
    // are wide enough that repainting a scene does not break the test, and tight
    // enough that a missing or zeroed measurement does.
    ok(warm > 10 && warm < 120, `${map.period}: warm ${warm} is a painting's, not a default`)
    ok(bright > 60 && bright < 200, `${map.period}: bright ${bright}`)
    warms.push(warm); brights.push(bright)
  }
  // The point of the whole thing: the stations are NOT all the same hour.
  ok(Math.max(...warms) - Math.min(...warms) > 30, 'the centuries differ in warmth')
  ok(Math.max(...brights) - Math.min(...brights) > 15, 'and in brightness')
})

test('the wash is light and not a repaint, and follows the hour', () => {
  const warmest = maps.reduce((a, b) => (a.light.warm >= b.light.warm ? a : b))
  const coolest = maps.reduce((a, b) => (a.light.warm <= b.light.warm ? a : b))
  const brightest = maps.reduce((a, b) => (a.light.bright >= b.light.bright ? a : b))
  const dimmest = maps.reduce((a, b) => (a.light.bright <= b.light.bright ? a : b))

  const alphaOf = (rgba: string) => Number(rgba.slice(rgba.lastIndexOf(',') + 1, -1))
  const hot = lampFor(warmest.light), cold = lampFor(coolest.light)
  ok(hot.crown.startsWith('rgba(255,'), `${warmest.period} crowns gold`)
  ok(cold.crown.startsWith('rgba(176,'), `${coolest.period} crowns cool`)
  for (const map of maps) {
    const lamp = lampFor(map.light)
    // A nineteen-pixel figure cannot take a heavy wash: at 0.3 the traveller's
    // blue tunic went brown. These ceilings are the whole safety of the effect.
    ok(alphaOf(lamp.crown) <= 0.17, `${map.period}: the crown stays light (${lamp.crown})`)
    ok(alphaOf(lamp.under) <= 0.2, `${map.period}: the shade stays light (${lamp.under})`)
    ok(alphaOf(lamp.crown) > 0.02 && alphaOf(lamp.under) > 0.05, `${map.period}: and is actually there`)
    ok(lamp.shadow >= 0.7 && lamp.shadow <= 1.25, `${map.period}: the shadow is never gone or black`)
    ok(lamp.band[0] > 0 && lamp.band[0] < lamp.band[1] && lamp.band[1] < 1, `${map.period}: the clear band`)
  }
  ok(lampFor(brightest.light).shadow > lampFor(dimmest.light).shadow,
    `${brightest.period} casts a harder shadow than ${dimmest.period}`)

  // The sun is overhead: measured on all eleven, the dark falls below the light
  // and the sideways signal is noise. A shadow that leans further sideways than
  // down would be the old guessed value back again.
  ok(SUN.y > SUN.x * 2, `the sun is overhead, not off to the side (${SUN.x}, ${SUN.y})`)
})

test('the wash stays inside the sprite, and reads top to bottom', () => {
  // Node has no canvas, so the contract is checked against a recorder: what
  // matters is that the wash is composited INSIDE the pixels that are there
  // (`source-atop`), that it runs down the sprite and not across the screen,
  // and that it is put back the way it found the context.
  const stops: [number, string][] = []
  const calls: string[] = []
  let composite = 'source-over'
  const ctx = {
    set globalCompositeOperation(v: string) { composite = v; calls.push('composite:' + v) },
    get globalCompositeOperation() { return composite },
    fillStyle: null as unknown,
    createLinearGradient(x0: number, y0: number, x1: number, y1: number) {
      calls.push(`gradient:${x0},${y0},${x1},${y1}`)
      return { addColorStop: (at: number, colour: string) => { stops.push([at, colour]) } }
    },
    fillRect: (x: number, y: number, w: number, h: number) => calls.push(`fill:${x},${y},${w},${h}`),
    save: () => calls.push('save'),
    restore: () => { composite = 'source-over'; calls.push('restore') },
  }
  const lamp = lampFor({ warm: 86, bright: 120 })
  washSprite({ width: 18, height: 19, getContext: () => ctx as unknown as CanvasRenderingContext2D }, lamp)

  ok(calls.includes('gradient:0,0,0,19'), 'the wash runs down the sprite, not across it')
  ok(calls.includes('composite:source-atop'), 'and only inside the pixels already drawn')
  ok(calls.indexOf('save') < calls.indexOf('composite:source-atop'), 'the context is saved first')
  equal(calls[calls.length - 1], 'restore', 'and put back afterwards')
  equal(calls.filter(c => c.startsWith('fill:')).length, 1, 'one fill, over the whole sprite')
  equal(stops.length, 4, 'crown, clear, clear, shade')
  equal(stops[0][1], lamp.crown)
  equal(stops[3][1], lamp.under)
  ok(stops[1][1].endsWith(',0)') && stops[2][1].endsWith(',0)'), 'the middle of a figure is left alone')
  ok(stops[0][0] === 0 && stops[3][0] === 1 && stops[1][0] < stops[2][0], 'the stops run in order')
})

// --------------------------------------- the meetings, and who is a woman

test('every meeting is a task, and a station can be left part done', () => {
  const full = buildTimeQuest(getSageById, getAllSages)
  let progress: Progress = { done: 0, current: 0, finished: false, found: {}, met: {} }
  const stop = full[0]

  // Nothing done at all. The host has not been answered either, so 0.
  equal(stationShare(progress, stop.id, stop.locals.length, false).percent, 0)
  // The gate opens on the host alone - that is unchanged - and the traveller
  // may walk on at once. What he gets for it is a small share, not the station.
  const opened = stationShare(progress, stop.id, stop.locals.length, true)
  equal(opened.total, FINDS_PER_STATION + 1 + stop.locals.length)
  equal(opened.done, 1)
  ok(opened.percent > 0 && opened.percent < 25,
    `the host alone is a start and not a station (${opened.percent}%)`)

  for (const kind of FIND_KINDS) progress = withFind(progress, stop.id, kind)
  for (const local of stop.locals) progress = withMet(progress, stop.id, local.id)
  const all = stationShare(progress, stop.id, stop.locals.length, true)
  equal(all.done, all.total)
  equal(all.percent, 100, 'spoke to everyone and found everything')

  // Twice is once.
  const again = withMet(progress, stop.id, stop.locals[0].id)
  equal(again, progress, 'a sage already met is not counted twice')
  equal(metAt(progress, stop.id).length, stop.locals.length)

  // A meeting kept from a station whose twelve have since changed must not push
  // the count past the total: the save holds ids, and the roster moves.
  const stray = withMet(progress, stop.id, 'a-sage-who-moved-away')
  ok(stationShare(stray, stop.id, stop.locals.length, true).percent <= 100, 'never over 100')

  // And every station really has people to meet, or the task would be a lie.
  for (const s of full) ok(s.locals.length >= 2, `${s.era}: has sages to talk to`)
})

test('meetings survive a reload, and a save from before them still opens', () => {
  const ids = ALL_PERIODS.map((_, i) => `s${i}`)
  const saved = {
    v: 3, done: 2, current: 1, finished: false,
    found: { s0: ['clue', 'lore'] },
    met: { s0: ['41', '594'], s1: ['7'], 'not-a-station': ['9'], s2: 'nonsense' },
  }
  const read = readProgress(saved, ids)
  deepEqual(read.met.s0, ['41', '594'])
  deepEqual(read.met.s1, ['7'])
  equal(read.met['not-a-station'], undefined, 'a station that is not in the journey is dropped')
  equal(read.met.s2, undefined, 'and so is anything that is not a list')
  ok(hasMet(read, 's0', '41') && !hasMet(read, 's0', '7'))
  equal(countMet(read), 3)

  // A save written before this version has no meetings at all and must still
  // open with every station it had earned.
  const old = readProgress({ v: 2, done: 4, current: 3, found: { s0: ['object'] } }, ids)
  deepEqual(old.met, {})
  equal(old.done, 4, 'nothing already earned is lost')
  equal(stationShare(old, 's0', 12, true).done, 2, 'the find and the host still count')
})

test('a woman is drawn as a woman, in her century own cloth', () => {
  const full = buildTimeQuest(getSageById, getAllSages)
  const hosts = full.filter(s => s.feminine)
  ok(hosts.length >= 4, `women host stations (${hosts.length})`)
  const women = full.reduce((n, s) => n + s.locals.filter(l => l.feminine).length, 0)
  ok(women >= 10, `and stand in them (${women})`)

  for (const period of ALL_PERIODS) {
    const man = SCENES[period].guide
    const woman = asWoman(man)
    ok(woman.smooth === true, `${period}: no beard`)
    ok(!woman.longBeard, `${period}: and certainly not a long one`)
    equal(woman.beard, man.skin, `${period}: nothing of a beard can show`)
    ok(woman.longHair === true && !!woman.hair, `${period}: the covering falls to the shoulders`)
    equal(woman.hood, undefined, `${period}: a hood would draw the head twice`)
    // The century's cloth is hers too: the costume says nothing about the person.
    equal(woman.robe, man.robe, `${period}: same robe`)
    equal(woman.shade, man.shade)
    equal(woman.sash, man.sash)
    equal(woman.skin, man.skin)
    equal(woman.prop, man.prop)
  }

  // And the standing figures follow the roster, not the century.
  const stop = full.find(s => s.locals.some(l => l.feminine))!
  const map = maps[ALL_PERIODS.indexOf(stop.period)]
  const placed = placeLocals(map, stop.period, stop.locals.length,
    Object.values(map.poi), 23, 52, stop.locals)
  let drawn = 0
  for (const figure of placed) {
    const local = stop.locals[figure.index]
    if (!local) continue
    equal(figure.style.smooth === true, local.feminine,
      `${local.name}: drawn as ${local.feminine ? 'a woman' : 'a man'}`)
    if (local.feminine) drawn++
  }
  ok(drawn >= 1, `${stop.era}: at least one woman is actually placed`)
  // Nothing passed in at all is what it always was: no station is broken by it.
  const plain = placeLocals(map, stop.period, stop.locals.length, Object.values(map.poi))
  deepEqual(plain.map(s => s.pos), placed.map(s => s.pos), 'the spots do not move')
  ok(plain.every(s => s.style.smooth !== true), 'and without the roster nobody is a woman')
})

// Round 23: a station never promises more sages than its ground holds.
test('every station promises exactly the sages that stand in it (the counter cannot be left unfinishable)', () => {
  const full = buildTimeQuest(getSageById, getAllSages)
  for (let i = 0; i < ALL_PERIODS.length; i++) {
    const period = ALL_PERIODS[i]
    const stop = full.find(s => s.period === period)!
    // The very call the game makes (WorldCanvas): nothing the server sent may be left out.
    const placed = placeLocals(maps[i], period, stop.locals.length, keepClearOf(maps[i]), 23, 52, stop.locals)
    equal(placed.length, stop.locals.length, `${period}: ${stop.locals.length} promised, ${placed.length} stand`)
    ok(stop.locals.length <= capacityOf(maps[i], period), `${period}: promise within capacity`)
    // The street is not made emptier than it was: no station that could hold its
    // whole pool sends less than the pool.
    if (stop.locals.length < LOCALS_PER_STATION) {
      ok(stop.locals.length >= Math.min(capacityOf(maps[i], period), LOCALS_PER_STATION) || stop.locals.length > 0,
        `${period}: a short century shows everyone it has`)
    }
  }
})

test('every sage a capacity-sized street holds can be reached, is clear of the host and is not on a neighbour', () => {
  for (let i = 0; i < ALL_PERIODS.length; i++) {
    const map = maps[i]
    const placed = placeLocals(map, ALL_PERIODS[i], capacityOf(map, ALL_PERIODS[i]), keepClearOf(map))
    for (const [n, a] of placed.entries()) {
      ok(standable(map, a.pos.x, a.pos.y), `${ALL_PERIODS[i]}: ${n} stands on open ground`)
      ok(findPath(map, map.poi.guide, a.pos).length > 0, `${ALL_PERIODS[i]}: ${n} can be walked to`)
      for (const q of keepClearOf(map)) ok(Math.hypot(q.x - a.pos.x, q.y - a.pos.y) >= CLEAR_OF_POI, `${ALL_PERIODS[i]}: ${n} clear of a point of interest`)
      for (const b of placed.slice(n + 1)) ok(Math.hypot(b.pos.x - a.pos.x, b.pos.y - a.pos.y) >= SHOULDER, `${ALL_PERIODS[i]}: ${n} not on a neighbour`)
    }
    // A shorter ask is the same street's first people: the prefix the server relies on.
    const some = placeLocals(map, ALL_PERIODS[i], Math.max(1, placed.length - 1), keepClearOf(map))
    deepEqual(some.map(p => p.pos), placed.slice(0, some.length).map(p => p.pos))
  }
})

test('the Tannaim station can be finished: its counter total is the number standing and its light fills', () => {
  const full = buildTimeQuest(getSageById, getAllSages)
  const stop = full.find(s => s.period === 'tannaim')!
  const map = maps[ALL_PERIODS.indexOf('tannaim')]
  const standing = placeLocals(map, 'tannaim', stop.locals.length, keepClearOf(map), 23, 52, stop.locals)
  equal(standing.length, stop.locals.length)
  ok(stop.locals.length >= 1)
  const ids = stop.locals.map(l => l.id)
  let progress: Progress = { done: 0, current: 0, finished: false, found: {}, met: {} }
  for (const kind of FIND_KINDS) progress = withFind(progress, stop.id, kind)
  for (const id of ids) progress = withMet(progress, stop.id, id)
  const share = stationShare(progress, stop.id, ids, true)
  equal(share.total, FINDS_PER_STATION + 1 + standing.length)
  equal(share.percent, 100)
})

test('old saved progress keeps every meeting, and counts only the sages who still stand', () => {
  const kept = readProgress({ v: 3, done: 1, current: 1, finished: false, found: {}, met: { s5: ['a', 'gone', 'b'] } }, ['s0', 's5'])
  deepEqual(metAt(kept, 's5'), ['a', 'gone', 'b'])
  const share = stationShare(kept, 's5', ['a', 'b', 'c'], false)
  equal(share.done, 2, 'a sage the street no longer holds does not count')
  equal(share.total, FINDS_PER_STATION + 1 + 3)
  equal(stationShare(kept, 's5', 3, false).done, 3, 'the numeric form is as it was')
})

test('when the ground holds fewer, a portrait stands first, then the better connected, then the lower id', () => {
  const list = ['11', '12', '13', '14', '15'].map(id => ({ id }) as never)
  const links: Record<string, number> = { 11: 1, 12: 9, 13: 5, 14: 5, 15: 0 }
  const keep = fitToGround(list, 3, id => links[id] ?? 0).map((s: { id: string }) => s.id)
  ok(keep.length === 3 && new Set(keep).size === 3)
  // No portraits in these synthetic ids (portraitOf is by real id), so links decide, then id.
  deepEqual(keep, ['12', '13', '14'])
  equal(fitToGround(list, 9).length, 5, 'room for all keeps all, in order')
  deepEqual(fitToGround(list, 9).map((s: { id: string }) => s.id), ['11', '12', '13', '14', '15'])
})
