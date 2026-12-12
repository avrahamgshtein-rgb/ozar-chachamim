import { deepEqual, equal, notEqual, ok } from 'node:assert/strict'
import { test } from 'node:test'
import { getAllSages, getSageById } from '../lib/serverData'
import { buildTimeQuest, portraitFor } from '../lib/timeQuest'
import { ALL_PERIODS } from '../lib/types'
import { PORTRAIT_CREDIT, portraitAlt, portraitEntries, portraitOf } from '../lib/portraits'
import { FIGURE_CROP, MIN_FIGURE_SCALE, PICTURE_PX, figureScale, pictureFor } from '../components/timeQuest/dialogue'
import { hostStyle, localStyle, placeLocals } from '../components/timeQuest/locals'
import { SCENES } from '../components/timeQuest/scenes'
import { asWoman } from '../components/timeQuest/figures'
import { decodeMap } from '../components/timeQuest/world'
import mapFile from '../public/time-quest/maps.json'

const stops = buildTimeQuest(getSageById, getAllSages)
const FILE = mapFile as unknown as { maps: Record<string, Parameters<typeof decodeMap>[1]> }
const maps = ALL_PERIODS.map(period => decodeMap(period, FILE.maps[period]))

const characters = stops.flatMap(stop => [
  { id: stop.id, name: stop.name, face: stop.portrait, host: true },
  ...stop.locals.map(local => ({ id: local.id, name: local.name, face: local.portrait, host: false })),
])

test('every character of the eleven stations gets a picture, a portrait or his own figure', () => {
  equal(stops.length, 11)
  equal(characters.filter(c => c.host).length, 11)
  let portraits = 0, figures = 0
  for (const stop of stops) {
    const all = [{ face: stop.portrait, style: hostStyle(stop.period, stop.feminine) },
      ...stop.locals.map((l, i) => ({ face: l.portrait, style: localStyle(stop.period, i, l.feminine) }))]
    for (const { face, style } of all) {
      const picture = pictureFor(face, style)
      if (picture.kind === 'portrait') portraits++
      else { figures++; equal(picture.style, style) }
    }
  }
  equal(portraits + figures, characters.length)
  ok(portraits > 0 && figures > 0, `both kinds occur (${portraits} portraits, ${figures} figures of ${characters.length})`)
  // A character has a portrait exactly when the site has one for his id.
  for (const c of characters) equal(c.face !== null, portraitOf(c.id) !== null, c.name)
})

test('a portrait is the 384 px file, with its credit and alt from the portrait itself', () => {
  for (const c of characters.filter(c => c.face)) {
    const portrait = portraitOf(c.id)!
    const picture = pictureFor(c.face, hostStyle('judges', false))
    equal(picture.kind, 'portrait')
    if (picture.kind !== 'portrait') continue
    equal(picture.src, portrait.src)
    ok(picture.src.endsWith(`/${c.id}.webp`) && !picture.src.includes('.sm.'), 'not the 128 px file')
    equal(picture.credit, PORTRAIT_CREDIT[portrait.kind].he)
    equal(picture.alt, portraitAlt(c.name, 'he', portrait))
    equal(picture.photo, portrait.kind === 'photo')
    equal(picture.href, `/he/sage/${encodeURIComponent(c.id)}#listen`)
  }
})

test('a photograph never carries the illustration caption', () => {
  const photos = portraitEntries().filter(([, e]) => e.kind === 'photo').map(([id]) => id)
  ok(photos.length > 0)
  for (const id of photos) {
    const face = portraitFor(id, 'שם')!
    equal(face.credit, PORTRAIT_CREDIT.photo.he)
    notEqual(face.credit, PORTRAIT_CREDIT.illustration.he)
    ok(face.alt.startsWith('תמונה'), face.alt)
    equal(face.kind, 'photo')
  }
  const illustration = portraitEntries().find(([, e]) => e.kind === 'illustration')![0]
  equal(portraitFor(illustration, 'שם')!.credit, PORTRAIT_CREDIT.illustration.he)
})

test('the street and the card dress a sage with the one function', () => {
  for (const stop of stops) {
    const map = maps[ALL_PERIODS.indexOf(stop.period)]
    const placed = placeLocals(map, stop.period, stop.locals.length, Object.values(map.poi), 23, 52, stop.locals)
    ok(placed.length > 0)
    for (const figure of placed) {
      const local = stop.locals[figure.index]
      deepEqual(figure.style, localStyle(stop.period, figure.index, local.feminine), `${stop.period} #${figure.index}`)
    }
  }
})

test('the host is the station guide, a woman when the roster says so', () => {
  for (const stop of stops) {
    const guide = SCENES[stop.period].guide
    deepEqual(hostStyle(stop.period, false), guide)
    deepEqual(hostStyle(stop.period, true), asWoman(guide))
    deepEqual(hostStyle(stop.period, stop.feminine), stop.feminine ? asWoman(guide) : guide)
  }
})

test('a pixel figure is drawn at a whole-number scale of at least six', () => {
  for (const box of [PICTURE_PX.narrow, PICTURE_PX.medium, PICTURE_PX.large, 96, 100, 250, 400]) {
    const scale = figureScale(box)
    ok(Number.isInteger(scale) && scale >= MIN_FIGURE_SCALE, `${box}px -> ${scale}`)
  }
  equal(FIGURE_CROP.size * figureScale(PICTURE_PX.narrow), PICTURE_PX.narrow)
  for (const px of [PICTURE_PX.medium, PICTURE_PX.large]) equal(FIGURE_CROP.size * figureScale(px), px)
})
