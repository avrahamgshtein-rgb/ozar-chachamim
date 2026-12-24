import { deepEqual, equal, notDeepEqual, ok } from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { getAllConnections, getAllSages, getSageById } from '../lib/serverData'
import { buildTimeQuest } from '../lib/timeQuest'
import { deriveAlbum, stickerView, type Sticker } from '../components/timeQuest/album'
import { FIND_KINDS, readProgress, type Progress } from '../components/timeQuest/progress'
import { hostStyle, localStyle } from '../components/timeQuest/locals'
import {
  MEMORY_SIZES, buildDeck, cardView, dealableStickers, memoryPeople, memorySizes, memoryStart, memoryStep,
  movesBucket, pairLine, seeded, stickerStyle, type MemoryState,
} from '../components/timeQuest/memory'

// The page's own call (app/[locale]/time-quest/page.tsx), as the album test builds it.
const degree = new Map<string, number>()
for (const link of getAllConnections()) for (const id of [link.source, link.target]) degree.set(id, (degree.get(id) ?? 0) + 1)
const stops = buildTimeQuest(getSageById, getAllSages, id => degree.get(id) ?? 0)
const ids = stops.map(s => s.id)
const findName = (period: string, kind: string) => `${period}/${kind}`
const allNames = [...new Set(stops.flatMap(s => [s.name, ...s.locals.map(l => l.name)]))]

const finished: Progress = {
  done: stops.length, current: stops.length - 1, finished: true,
  found: Object.fromEntries(stops.map(s => [s.id, [...FIND_KINDS]])),
  met: Object.fromEntries(stops.map(s => [s.id, s.locals.map(l => l.id)])),
}
const everyone = memoryPeople(deriveAlbum(stops, finished, findName))

/** A random save: some stations done, some sages met, some finds. */
function randomProgress(seed: number): Progress {
  const r = seeded(seed)
  const done = Math.floor(r() * (stops.length + 1))
  const met: Record<string, string[]> = {}
  const found: Record<string, string[]> = {}
  for (const s of stops) {
    met[s.id] = s.locals.filter(() => r() < .35).map(l => l.id)
    found[s.id] = FIND_KINDS.filter(() => r() < .4)
  }
  return readProgress({ done, current: Math.min(done, stops.length - 1), met, found }, ids)
}

const play = (s: MemoryState, ...indices: number[]) => indices.reduce((st, index) => memoryStep(st, { type: 'flip', index }), s)
const pairOf = (s: MemoryState, i: number) => s.cards.findIndex((c, j) => j !== i && c.sticker.key === s.cards[i].sticker.key)
const otherThan = (s: MemoryState, i: number) => s.cards.findIndex(c => c.sticker.key !== s.cards[i].sticker.key)

test('the real game holds enough figures for every board', () => {
  ok(everyone.length > 30, `${everyone.length} person stickers`)
  ok(everyone.every(s => s.kind !== 'find' && s.earned && s.name))
  deepEqual(memorySizes(everyone), [4, 6, 8])
  deepEqual(MEMORY_SIZES.map(s => s.label), ['קל', 'בינוני', 'קשה'])
  // The figure is the album's own: the street's costume for that sage.
  for (const s of everyone) {
    const want = s.kind === 'host' ? hostStyle(s.period, s.feminine) : localStyle(s.period, s.local ?? 0, s.feminine)
    deepEqual(stickerStyle(s), want, s.key)
  }
})

test('a deck: each chosen sticker exactly twice, shuffled, the seed decides', () => {
  for (const pairs of [4, 6, 8]) {
    for (let seed = 1; seed <= 40; seed++) {
      const deck = buildDeck(everyone, pairs, seed)
      equal(deck.length, pairs * 2)
      const count = new Map<string, number>()
      for (const c of deck) count.set(c.sticker.key, (count.get(c.sticker.key) ?? 0) + 1)
      equal(count.size, pairs, `${pairs}/${seed}: ${pairs} different stickers`)
      ok([...count.values()].every(n => n === 2), 'each twice')
      equal(new Set(deck.map(c => c.key)).size, deck.length, 'card keys unique')
      // No two different pairs share a figure: a look-alike is no pair.
      const looks = new Set(deck.map(c => JSON.stringify(stickerStyle(c.sticker))))
      equal(looks.size, pairs, 'one figure a pair')
      deepEqual(buildDeck(everyone, pairs, seed), deck, 'same seed, same deck')
    }
    notDeepEqual(buildDeck(everyone, pairs, 1).map(c => c.key), buildDeck(everyone, pairs, 2).map(c => c.key), 'another seed, another deck')
  }
  // The pick of stickers moves with the seed too, not only their order.
  const picks = new Set(Array.from({ length: 20 }, (_, i) => buildDeck(everyone, 4, i + 1).map(c => c.sticker.key).sort().join()))
  ok(picks.size > 10, `${picks.size} different picks of 4`)
  // A pair is not dealt next to itself in order: the deck is a real permutation.
  const unshuffled = buildDeck(everyone, 8, 7).every((c, i, d) => i % 2 === 0 ? d[i + 1]?.sticker.key === c.sticker.key : true)
  ok(!unshuffled)
  equal(buildDeck(everyone.slice(0, 3), 4, 1).length, 0, 'too few stickers: no deck')
})

test('a look-alike counts once: the street\'s first and fifth sage wear the same robe', () => {
  const page = deriveAlbum(stops, finished, findName).pages.find(p => p.locals.length >= 5 && p.locals[0].feminine === p.locals[4].feminine)
  ok(page, 'a station with a fifth sage')
  const pool = dealableStickers([page!.locals[0], page!.locals[4]])
  equal(pool.length, 1)
  equal(pool[0].key, page!.locals[0].key)
})

test('only earned stickers can ever be dealt, over random saves of the real game', () => {
  let checked = 0
  for (let seed = 1; seed <= 150; seed++) {
    const album = deriveAlbum(stops, randomProgress(seed), findName)
    const earnedKeys = new Set(album.pages.flatMap(p => [p.host, ...p.locals]).filter(s => s.earned).map(s => s.key))
    const people = memoryPeople(album)
    ok(people.every(s => earnedKeys.has(s.key)), `${seed}: memoryPeople`)
    // Even handed every sticker of the album, earned or not, the deck keeps to the earned.
    const everything = album.pages.flatMap(p => [p.host, ...p.locals, ...p.finds])
    deepEqual(memorySizes(everything), memorySizes(people), `${seed}: sizes`)
    for (const pairs of memorySizes(everything)) {
      for (const c of buildDeck(everything, pairs, seed)) {
        ok(earnedKeys.has(c.sticker.key), `${seed}: ${c.sticker.key} dealt unearned`)
        ok(c.sticker.kind !== 'find')
        checked++
      }
    }
    if (memorySizes(people).length === 0) equal(buildDeck(everything, 4, seed).length, 0)
  }
  ok(checked > 1000, `${checked} dealt cards checked`)
  // An empty save deals nothing at all.
  const none = deriveAlbum(stops, readProgress({ done: 0 }, ids), findName)
  deepEqual(memorySizes(none.pages.flatMap(p => [p.host, ...p.locals])), [])
})

test('the reducer: flip, match, mismatch and settle, a third flip ignored, moves and done', () => {
  const deck = buildDeck(everyone, 4, 3)
  let s = memoryStart(deck)
  equal(s.moves, 0)
  equal(s.done, false)
  const a = 0, a2 = pairOf(s, 0), b = otherThan(s, 0)
  // One card up.
  s = play(s, a)
  deepEqual(s.up, [a])
  equal(s.moves, 0)
  // The same card again: nothing.
  equal(play(s, a), s)
  // A different one: two up, one move, waiting.
  s = play(s, b)
  deepEqual(s.up, [a, b])
  equal(s.moves, 1)
  // A third while two unmatched are up is ignored.
  const c = s.cards.findIndex((_, i) => i !== a && i !== b)
  equal(play(s, c), s)
  // Settle turns both back.
  s = memoryStep(s, { type: 'settle' })
  deepEqual(s.up, [])
  ok(s.matched.every(m => !m))
  // Settle with nothing to settle: nothing.
  equal(memoryStep(s, { type: 'settle' }), s)
  // A pair: both matched and stay up, moves 2.
  s = play(s, a, a2)
  ok(s.matched[a] && s.matched[a2])
  deepEqual(s.up, [])
  equal(s.moves, 2)
  // A matched card cannot be flipped.
  equal(play(s, a), s)
  // Out of range and junk: nothing.
  equal(play(s, -1), s)
  equal(play(s, 99), s)
  equal(play(s, 1.5), s)
  // Find the rest: done, and moves counts every pair tried.
  const seen = new Set<number>([a, a2])
  for (let i = 0; i < s.cards.length; i++) {
    if (seen.has(i)) continue
    const j = pairOf(s, i)
    seen.add(i); seen.add(j)
    s = play(s, i, j)
  }
  equal(s.done, true)
  equal(s.moves, 5)
  ok(s.matched.every(Boolean))
  // A finished board takes no more flips.
  equal(play(s, 0), s)
  // Dealing again starts over.
  const again = memoryStep(s, { type: 'deal', cards: buildDeck(everyone, 4, 4) })
  equal(again.moves, 0)
  equal(again.done, false)
  ok(again.matched.every(m => !m))
})

test('a face-down card says only its number, and nothing of its sticker', () => {
  // (A roster id alone is a number like the card's own, so the whole key stands for it.)
  const keyBits = (st: Sticker) => [st.key, ...(st.name ? [st.name, stickerView(st, 1).text] : [])]
  for (const pairs of [4, 6, 8]) {
    let s = memoryStart(buildDeck(everyone, pairs, pairs * 11))
    const check = () => s.cards.forEach((card, i) => {
      const view = cardView(s, i)
      const blob = JSON.stringify(view)
      if (view.face === 'down') {
        equal(view.label, `קלף ${i + 1}`)
        equal(view.sticker, null)
        equal(view.name, null)
        for (const bit of keyBits(card.sticker)) ok(!blob.includes(bit), `face-down ${i} carries ${bit}`)
        for (const name of allNames) ok(!view.label.includes(name))
      } else if (view.face === 'up') {
        equal(view.name, null, 'no name under an unmatched card')
        ok(view.label.includes(card.sticker.name!), 'its accessible name is the figure shown')
      } else {
        equal(view.name, stickerView(card.sticker, i + 1).text, 'the album\'s own label')
      }
    })
    check()
    s = play(s, 0); check()
    s = play(s, otherThan(s, 0)); check()
    s = memoryStep(s, { type: 'settle' }); check()
    s = play(s, 0, pairOf(s, 0)); check()
    equal(cardView(s, 0).face, 'matched')
  }
})

test('the status says names only', () => {
  let s = memoryStart(buildDeck(everyone, 4, 9))
  equal(pairLine(s, null), '')
  s = play(s, 0, otherThan(s, 0))
  equal(pairLine(s, otherThan(s, 0)), 'לא זוג. הקלפים יתהפכו בחזרה.')
  s = memoryStep(s, { type: 'settle' })
  s = play(s, 0, pairOf(s, 0))
  equal(pairLine(s, 0), `זוג! ${s.cards[0].sticker.name}`)
})

test('movesBucket: best, good and more', () => {
  equal(movesBucket(4, 4), 'best')
  equal(movesBucket(6, 4), 'best')
  equal(movesBucket(7, 4), 'good')
  equal(movesBucket(10, 4), 'good')
  equal(movesBucket(11, 4), 'more')
  equal(movesBucket(9, 6), 'best')
  equal(movesBucket(15, 6), 'good')
  equal(movesBucket(16, 6), 'more')
  equal(movesBucket(12, 8), 'best')
  equal(movesBucket(13, 8), 'good')
  equal(movesBucket(20, 8), 'good')
  equal(movesBucket(21, 8), 'more')
  equal(movesBucket(0, 8), 'best')
})

test('the component: no event, no storage, no speech, the cues it plays', () => {
  const src = readFileSync(join(__dirname, '../components/timeQuest/MemoryGame.tsx'), 'utf8')
  const pure = readFileSync(join(__dirname, '../components/timeQuest/memory.ts'), 'utf8')
  for (const code of [src, pure]) {
    ok(!/\btrack\(/.test(code), 'never calls track')
    ok(!/localStorage|sessionStorage/.test(code), 'stores nothing')
    ok(!/speakLines|stopSpeaking|speechSynthesis/.test(code), 'starts and stops no speech')
  }
  ok(/playCue\('right'\)/.test(src) && /playCue\('gate'\)/.test(src), 'a match and the finish, the game\'s own cues')
  ok(!/playCue\('(?!right'|gate')/.test(src), 'no other cue')
  // Built on the album's sticker drawing and the parchment Sheet, not a second one.
  ok(/import \{ Sheet \} from '\.\/Panels'/.test(src))
  ok(/import \{ SpriteArt \} from '\.\/CharacterPicture'/.test(src))
  ok(!/getContext\(/.test(src), 'draws nothing of its own')
  // A face-down card renders no figure and keeps its button (focus stays on it).
  ok(/view\.face === 'down' \|\| !style/.test(src))
  ok(!/[^-]disabled=\{/.test(src), 'cards are never disabled (a disabled button drops focus)')
  // Calm and reduced motion stop the flip.
  const css = readFileSync(join(__dirname, '../components/timeQuest/TimeQuest.module.css'), 'utf8')
  const block = css.slice(css.indexOf('round 31: the memory game'))
  ok(/\.memoryBoard\[data-calm\] \.memoryBack/.test(block))
  ok(/prefers-reduced-motion: reduce\) \{ \.memoryBack, \.memoryFace \{ animation: none; \}/.test(block))
  ok(/minmax\(56px, 1fr\)/.test(block), 'cards at least 56 px')
  // The card back is round dots and a diamond: no line, no bar, nothing that can make a plus.
  const back = block.slice(block.indexOf('.memoryBack {'), block.indexOf('}', block.indexOf('.memoryBack {')))
  ok(/radial-gradient\(circle/.test(back) && !/linear-gradient|conic-gradient|repeating/.test(back), 'dots only')
  ok(src.includes('◆') && !/[+✚✛✜✝✞✟†‡⁜✙✠✢✣✤✥✦✧]/.test(src), 'a diamond mark, no plus or star of four arms')
})
