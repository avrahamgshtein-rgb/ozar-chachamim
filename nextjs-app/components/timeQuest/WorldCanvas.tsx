'use client'

import { type RefObject, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import type { Period } from '@/lib/types'
import styles from './TimeQuest.module.css'
import { SCENES, MARKER_COLOUR, type MarkerKind } from './scenes'
import {
  BIRD_LIFT, CRITTER_H, CRITTER_W, type Bird, type Critter,
  critterSprite, makeBirds, placeCritters, stepBirds, stepCritters,
} from './critters'
import { SUN, SUN_ANGLE, lampFor, washSprite } from './light'
import { PROP_H, PROP_W, placeProps, propSprite, type PlacedProp } from './props'
import { makeCrowd, stepCrowd, type Walker } from './crowd'
import { hostStyle, keepClearOf, placeLocals, type Standing } from './locals'
import { FIG_H, PLAYER_STYLE, SHEET_H, SHEET_W, buildSheet, frameOf, type FigureStyle, type Sheet } from './figures'
import { type ChevronDir, SPARKLE_MS, chevronBob, chevronPlace, chevronRects, sparkleRects } from './format'
import { type Box, clearOfHud, guestEdgeRects, guestEdgeSpot, guestPlateHalf, starArm, starRects } from './daily'
import { FOOT_ROW, decodeDepth, figureDepth, hiddenAt, lookTour, nightMix, NIGHT_FADE_MS, occludeSprite, type AnyCourtMap } from './court'
import { altarFireRects, bowlFlameRects, gemRects, smokeRects } from './courtArt'
import {
  TILE_W, WORLD_H, WORLD_W, camera, cellOf, clearLine, directionFor, distance, facingOf, findPath,
  worldH, worldW,
  followStep, headingVector, mateSpot, moveBy, nearestFloor, smoothPath, standable, viewSize,
  type Facing, type Point, type StationMap,
} from './world'

export type Marker = { id: string; kind: MarkerKind; at: Point; label: string; taken: boolean }
export type WorldHandle = {
  walkTo: (target: Point, onArrive?: () => void) => void
  /** Walk up to the n-th street sage and stop beside him (round 33). */
  walkToLocal: (n: number, onArrive?: () => void) => void
  stop: () => void
  focus: () => void
  position: () => Point
  /** The dashboard's d-pad (round 28): hold a direction, and let it go. */
  press: (key: string) => void
  release: (key: string) => void
  /** Which way the guest of the day stands from the traveller, in this station; null when he is not here or is beside him. */
  guestWay: () => ChevronDir | null
}

type Props = {
  handle: RefObject<WorldHandle | null>
  map: StationMap
  nextArt?: string
  /** The game's own reduced-motion switch; undefined follows the system setting. */
  quiet?: boolean
  period: Period
  guideName: string
  guideHint: string
  /** The traveller the visitor chose, and the guide of his book who walks beside him. */
  hero: FigureStyle
  mate: FigureStyle
  markers: Marker[]
  /** The other sages of this century, in the order the station's list holds them. */
  locals: { name: string; feminine: boolean }[]
  /** Which of them the traveller has already spoken to; their sign changes. */
  met: boolean[]
  /** The host of this century is a woman: four of the eleven are. */
  guideFeminine: boolean
  frozen: boolean
  /** The traveller is in the gate's passage, which draws him: the street leaves him out. */
  away?: boolean
  /** Show the gold chevron over the host: the person this station asks you to meet. */
  target: boolean
  /** The guest of the day stands here (round 29): the host, or the n-th street sage. A gold star over the head. */
  guest?: 'host' | number | null
  /** Point the way to the guest from the window's edge when he is off screen (the chip's guide, and the first seconds at his station). */
  guestGuide?: boolean
  onCollect: (id: string) => void
  /** The player reached something worth opening: 'guide', or a marker's id. */
  onInteract: (id: string) => void
  onNearChange: (what: { kind: 'guide' | 'local' | MarkerKind; label: string; id: string } | null) => void
  onStatus: (text: string) => void
  /** Rounds 30-31: set, this canvas shows a rendered scene, the Women's Court or the Court of Israel (and `map` is its `station`). */
  court?: AnyCourtMap | null
  /** Where the traveller and the companion stand when this map opens; absent, the spawn. Given, no glide from the host. */
  start?: { me: Point; mate?: Point } | null
  /** A scene only: its night (the picture turns, the fires burn, the camera rises once). */
  night?: boolean
  /** A scene only (round 31): the camera rises once to `look` and comes back when the map opens, not calm. */
  tourOnOpen?: boolean
}

const SPEED = 46 // world pixels a second
/**
 * How quickly the walk reaches that speed, per second. A figure that goes from
 * standing to full stride between two frames reads as a jump; a fifth of a second
 * of run-up is the difference between a sprite being moved and a person walking.
 * It never falls below GAIT_FLOOR, so the first step of a tap is still a step.
 */
const GAIT_RAMP = 9
/**
 * How many passers-by a street carries. Raised from three on 2026-12-11, at the
 * owner's ask for a fuller world: with the closer camera three people spread over
 * a whole map put nobody on screen at a time.
 */
const CROWD_COUNT = 7
// Three animals in the yard, which the browser check found puts two of them in
// a 244x172 view. Birds are counted rather than guessed: a window that size is
// 18% of the 640x360 world, so four birds put 0.7 of one on screen and were
// never seen; nine put about 1.6 there, which is a bird crossing now and then
// and not a flock. They are three pixels of silhouette, so nine clutter nothing.
const CRITTER_COUNT = 3
const BIRD_COUNT = 9
const GAIT_FLOOR = .45
const TOUCH = 11 // how close counts as reaching something
const TALK = 17

/** A passer-by's walk sheet, built once per costume and shared by every street. */
const WALKERS = new Map<string, Sheet>()
function walkerSheet(style: FigureStyle): Sheet {
  const key = `${style.robe}${style.head}${style.skin}`
  const held = WALKERS.get(key)
  if (held) return held
  const made = buildSheet(style)
  WALKERS.set(key, made)
  return made
}

/** One picture per station, kept for the session: walking back costs no fetch. */
const ART = new Map<string, HTMLImageElement>()
/**
 * Lay the painting out as the town: one copy per tile the map is wide, every
 * other one mirrored so the seam shares a column of pixels and the roads meet
 * as a fork instead of a wall. Only sideways: see TOWN_TILES in world.ts.
 */
function composeTown(image: HTMLImageElement, map: StationMap): HTMLCanvasElement | null {
  const ww = worldW(map), wh = worldH(map)
  const canvas = document.createElement('canvas')
  canvas.width = ww
  canvas.height = wh
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.imageSmoothingEnabled = false
  const span = Math.max(1, Math.round(ww / TILE_W))
  for (let t = 0; t < span; t++) {
    if (t % 2 === 0) { ctx.drawImage(image, t * TILE_W, 0, TILE_W, wh); continue }
    ctx.save()
    ctx.translate((t + 1) * TILE_W, 0)
    ctx.scale(-1, 1)
    ctx.drawImage(image, 0, 0, TILE_W, wh)
    ctx.restore()
  }
  return canvas
}

function artwork(name: string) {
  const held = ART.get(name)
  if (held) return held
  const image = new Image()
  image.decoding = 'async'
  image.src = `/time-quest/retro-v2/${name}.webp`
  ART.set(name, image)
  return image
}

/**
 * The court's pictures (round 30), kept for the session by their address. Not
 * `artwork`: that one is the streets' and knows only their folder, and a court
 * is one picture that `composeTown` must never mirror.
 */
const COURT_ART = new Map<string, HTMLImageElement>()
function courtImage(url: string) {
  const held = COURT_ART.get(url)
  if (held) return held
  const image = new Image()
  image.decoding = 'async'
  image.src = url
  COURT_ART.set(url, image)
  return image
}
/**
 * The court's depth, read once: fetched as bytes and decoded with no colour
 * conversion (the PNG carries no colour chunk, and a converted byte would be a
 * wrong depth), one getImageData, then kept. Never read again per frame.
 */
const COURT_DEPTH = new Map<string, Promise<Uint16Array | null>>()
function courtDepth(url: string): Promise<Uint16Array | null> {
  const held = COURT_DEPTH.get(url)
  if (held) return held
  const made = (async () => {
    try {
      const blob = await (await fetch(url)).blob()
      const bitmap = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
      const canvas = document.createElement('canvas')
      canvas.width = bitmap.width
      canvas.height = bitmap.height
      const g = canvas.getContext('2d', { willReadFrequently: true })
      if (!g) return null
      g.drawImage(bitmap, 0, 0)
      // The size is read before close(): a closed bitmap reports 0 x 0, and a
      // depth decoded at that size is empty, which hid nobody (found in the browser).
      const { width, height } = bitmap
      const data = g.getImageData(0, 0, width, height).data
      bitmap.close()
      const decoded = decodeDepth(data, width, height)
      return decoded.length === width * height && width > 0 ? decoded : null
    } catch {
      return null
    }
  })()
  COURT_DEPTH.set(url, made)
  made.then(d => { if (!d) COURT_DEPTH.delete(url) })
  return made
}
/** A sprite frame's own pixels, read once per frame canvas (the sheets never change). */
const FRAME_PIXELS = new WeakMap<HTMLCanvasElement, Uint8ClampedArray>()
function framePixels(src: HTMLCanvasElement): Uint8ClampedArray | null {
  const held = FRAME_PIXELS.get(src)
  if (held) return held
  const g = src.getContext('2d')
  if (!g) return null
  const data = g.getImageData(0, 0, src.width, src.height).data
  FRAME_PIXELS.set(src, data)
  return data
}

type Mote = { x: number; y: number; vx: number; vy: number; life: number; max: number }

export function WorldCanvas({ handle, map, nextArt, quiet, period, guideName, guideHint, guideFeminine, hero, mate, markers, locals, met, frozen, target, away, guest = null, guestGuide = false, onCollect, onInteract, onNearChange, onStatus, court = null, start = null, night = false, tourOnOpen = false }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const shellRef = useRef<HTMLDivElement>(null)
  /** Where the camera stood for the frame now on the canvas; see questView. */
  const painted = useRef({ x: 0, y: 0 })
  /** The station shrunk to minimap size, made once per station. */
  const mini = useRef<HTMLCanvasElement | null>(null)
  const [view, setView] = useState({ w: 240, h: 135 })
  const [ready, setReady] = useState(false)
  const [calm, setCalm] = useState(false)

  const scene = SCENES[period]
  const art = useRef<HTMLImageElement | null>(null)
  /**
   * The town: the painting laid out as many times as the map is wide, every
   * other copy mirrored, composed once when the art arrives. Composing it here
   * rather than drawing a tile at a time keeps the frame to a single blit, and
   * rather than shipping a wider webp per station it costs nothing on the wire.
   */
  const town = useRef<HTMLCanvasElement | HTMLImageElement | null>(null)
  // Round 30, the Women's Court. All of it is inert in a street.
  const courtRef = useRef(court)
  courtRef.current = court
  const startRef = useRef(start)
  startRef.current = start
  const nightArt = useRef<HTMLImageElement | null>(null)
  const depth = useRef<Uint16Array | null>(null)
  /** When the night last turned (clock seconds), and which way. */
  const nightAt = useRef(-1e9)
  const nightTo = useRef(false)
  const nightSeen = useRef<boolean | null>(null)
  const nightNow = useRef(0)
  /** Seconds into the camera's rise to the Heichal; -1 when it is not rising. */
  const tourT = useRef(-1)
  const tourK = useRef(0)
  /** What the last occlusion of each figure hid and showed (dev hook). */
  const occluded = useRef({ player: { hidden: 0, shown: 0 }, mate: { hidden: 0, shown: 0 } })
  const scratch = useRef<{ canvas: HTMLCanvasElement; g: CanvasRenderingContext2D; data: ImageData } | null>(null)
  const sheets = useRef<{ player: Sheet; guide: Sheet; mate: Sheet } | null>(null)
  const pos = useRef<Point>(map.spawn)
  const face = useRef<Facing>('west')
  const walkPhase = useRef(0)
  // 0 standing, 1 at full stride; see GAIT_RAMP.
  const gait = useRef(0)
  const moving = useRef(false)
  // The companion is a second walker who keeps station a pace behind the traveller.
  const mateAt = useRef<Point>(map.spawn)
  const mateFace = useRef<Facing>('west')
  const matePhase = useRef(0)
  const mateMoving = useRef(false)
  const mateRoute = useRef<Point[]>([])
  const cam = useRef<Point>({ x: 0, y: 0 })
  const held = useRef(new Set<string>())
  const route = useRef<Point[]>([])
  const arrive = useRef<(() => void) | null>(null)
  const motes = useRef<Mote[]>([])
  const dust = useRef<Mote[]>([])
  const markerRef = useRef(markers)
  const frozenRef = useRef(frozen)
  const nearRef = useRef<string | null>(null)
  const calmRef = useRef(false)
  const clock = useRef(0)
  const intro = useRef(0)
  const nudge = useRef({ dx: 0, dy: 0, t: 0 })
  const props = useRef<PlacedProp[]>([])
  const crowd = useRef<Walker[]>([])
  const critters = useRef<Critter[]>([])
  const birds = useRef<Bird[]>([])
  /** Dev only: where the birds were drawn on the buffer in the last painted
   * frame. The browser pane sleeps its frame loop, so a live position does not
   * say where the picture on screen has one. */
  const birdsDrawn = useRef<{ x: number; y: number }[]>([])
  const standing = useRef<Standing[]>([])
  /** Set once walkTo exists, so the dev hook above can reach it. */
  const walkRef = useRef<((target: Point) => void) | null>(null)
  // Read inside the loop, which is built once a station: a name that changed
  // without this would be the previous century's.
  const localsRef = useRef(locals)
  localsRef.current = locals
  const metRef = useRef(met)
  metRef.current = met

  markerRef.current = markers
  frozenRef.current = frozen
  calmRef.current = calm
  const guestDrawn = useRef<{ x: number; y: number } | null>(null)
  const guestRef = useRef(guest)
  guestRef.current = guest
  const guestGuideRef = useRef(guestGuide)
  guestGuideRef.current = guestGuide
  /** The edge marker as drawn in the last frame, and the head star's arm (dev hooks). */
  const guestEdgeDrawn = useRef<{ x: number; y: number; dir: string; half: number } | null>(null)
  /** CSS px a world pixel takes on screen, and the top chips' boxes in world px (read twice a second). */
  const cssPer = useRef(0)
  const hudBoxes = useRef<Box[]>([])
  const hudRead = useRef(0)
  const targetRef = useRef(target)
  // No host in the court (round 30), so nothing there to point at.
  targetRef.current = target && !court
  const awayRef = useRef(away)
  awayRef.current = away
  /** Where the chevron was drawn in the last frame (dev hook). */
  const chevronDrawn = useRef<ReturnType<typeof chevronPlace> | null>(null)
  // A find picked up is a small event: a ring of sparkles where it lay. A
  // marker that turns from waiting to taken while the station is on screen
  // sparkles once; one already taken when the station opened does not.
  const sparkles = useRef<{ x: number; y: number; born: number; colours: [string, string] }[]>([])
  const takenBefore = useRef<Map<string, boolean> | null>(null)
  useEffect(() => {
    const before = takenBefore.current
    const now = new Map(markers.map(m => [m.id, m.taken]))
    takenBefore.current = now
    if (!before) return
    for (const m of markers) {
      if (!m.taken || before.get(m.id) !== false) continue
      const [bright, , spark] = MARKER_COLOUR[m.kind]
      sparkles.current.push({ x: m.at.x, y: m.at.y - 11, born: clock.current, colours: [bright, spark] })
    }
  }, [markers])

  useEffect(() => {
    // The system setting is the default; the game's own switch overrides it, so a
    // visitor can calm the motion without changing anything on their device.
    if (quiet !== undefined) { setCalm(quiet); return }
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => setCalm(query.matches)
    sync()
    query.addEventListener('change', sync)
    return () => query.removeEventListener('change', sync)
  }, [quiet])

  // The stage decides how wide a slice of the world is on screen: a narrow phone
  // sees less of it, so the traveller never shrinks to a speck.
  useEffect(() => {
    const shell = shellRef.current
    if (!shell) return
    const measure = () => {
      const box = shell.getBoundingClientRect()
      if (box.width > 0) setView(viewSize(box.width, box.height || box.width * 0.5625))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(shell)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    // Sarah, Miriam, Deborah and Huldah host four of the eleven stations, and
    // until 2026-12-11 all four were drawn in the century's robe with a beard,
    // because the costume was chosen by century and never by person.
    sheets.current = {
      player: buildSheet(hero),
      guide: buildSheet(hostStyle(period, guideFeminine)),
      mate: buildSheet(mate),
    }
  }, [scene, hero, mate])

  useEffect(() => {
    setReady(false)
    const inCourt = courtRef.current
    const begin = startRef.current
    pos.current = begin?.me ?? map.spawn
    face.current = 'west'
    mateAt.current = begin?.mate ?? mateSpot(map, pos.current)
    mateFace.current = 'west'
    mateRoute.current = []
    route.current = []
    arrive.current = null
    nearRef.current = null
    motes.current = []
    dust.current = []
    // The Court of Israel opens with the camera's rise: the Heichal's top is above the window.
    tourT.current = inCourt && tourOnOpen && !calmRef.current ? 0 : -1
    tourK.current = 0
    // A map opened at a given place (the court's door and back) opens on the
    // traveller: there is no host to glide from, or he was just seen.
    const glide = !inCourt && !begin
    cam.current = camera(glide ? map.poi.guide : pos.current, view.w, view.h, worldW(map), worldH(map))
    intro.current = glide ? 1.5 : 0
    if (inCourt) {
      // The court: one picture, never mirrored, and the night's picture beside it.
      const day = courtImage(inCourt.art.day)
      nightArt.current = courtImage(inCourt.art.night)
      const show = () => {
        art.current = day
        town.current = day
        mini.current = null
        setReady(true)
      }
      if (day.complete && day.naturalWidth) show(); else { day.onload = show; day.onerror = () => setReady(true) }
      depth.current = null
      courtDepth(inCourt.art.depth).then(d => { if (courtRef.current === inCourt) depth.current = d })
      // Nobody else is in the court: no props, passers-by, animals, birds or sages.
      props.current = []
      crowd.current = []
      critters.current = []
      birds.current = []
      standing.current = []
      if (process.env.NODE_ENV !== 'production') {
        const host = shellRef.current as (HTMLDivElement & { questCourt?: unknown; questWalkTo?: unknown }) | null
        if (host) {
          // A browser check walks him in the court as it does in a street (see devWalk).
          host.questWalkTo = devWalk
          host.questCourt = () => ({
            depthReady: depth.current !== null && depth.current.length === worldW(map) * worldH(map),
            night: nightNow.current,
            tour: tourK.current,
            player: { x: pos.current.x, y: pos.current.y, ...occluded.current.player },
            mate: { ...occluded.current.mate },
            paintedCam: { x: painted.current.x, y: painted.current.y },
          })
        }
      }
      return () => { day.onload = null }
    }
    nightArt.current = null
    depth.current = null
    if (process.env.NODE_ENV !== 'production') {
      const host = shellRef.current as (HTMLDivElement & { questCourt?: unknown }) | null
      if (host && host.questCourt) host.questCourt = undefined
    }
    const image = artwork(map.art)
    const show = () => {
      art.current = image
      town.current = composeTown(image, map)
      mini.current = null
      setReady(true)
    }
    if (image.complete) show(); else { image.onload = show; image.onerror = () => setReady(true) }
    // The next station's picture is fetched while this one is being walked, so a
    // gate opens onto a drawn world rather than onto a blank frame.
    if (nextArt) setTimeout(() => artwork(nextArt), 400)
    // The street's furniture and its passers-by, both derived from the same walk
    // mask, so neither can ever stand where the player must go.
    props.current = placeProps(map, period, [map.poi.guide, ...Object.values(map.poi)])
    // A town twice as wide needs twice as much going on in it, or the new
    // streets are empty streets. The counts are per tile, not per station.
    const span = Math.max(1, Math.round(worldW(map) / TILE_W))
    crowd.current = makeCrowd(map, period, CROWD_COUNT * span)
    // Animals keep well clear of the meeting and of every marker: a goat in
    // front of the person you came to see is a worse street than an empty one.
    critters.current = placeCritters(map, period, CRITTER_COUNT * span, Object.values(map.poi))
    birds.current = makeBirds(BIRD_COUNT * span, worldH(map), 77, worldW(map))
    // They keep away from the guide, from every marker and from the spot the
    // traveller starts on, so nobody has to be walked around to begin.
    standing.current = placeLocals(map, period, locals.length,
      keepClearOf(map), 23, 52, locals)
    // The server sent only as many sages as `capacityOf` says this ground holds.
    // If the two ever differ, a counter promises somebody the street lacks.
    if (process.env.NODE_ENV !== 'production' && standing.current.length !== locals.length) {
      console.error(`Time Quest: ${period} promised ${locals.length} sages and placed ${standing.current.length}`)
    }
    // A way to find them from a browser check, as the tower's faces have. It is
    // inert in production: colour matching against a sunlit illustration is not a
    // reliable way to locate a figure, and guessing where one stands is no test.
    if (process.env.NODE_ENV !== 'production') {
      const host = shellRef.current as
        (HTMLDivElement & { questLocals?: unknown; questView?: unknown; questWalkTo?: unknown; questLit?: unknown }) | null
      if (host) {
        host.dataset.questLocals = String(standing.current.length)
        host.questLocals = () => standing.current.map(sage => ({
          index: sage.index, face: sage.face, x: sage.pos.x, y: sage.pos.y,
        }))
        // Where the window sits, so a check can turn a world point into a point
        // on the canvas and press it, instead of guessing at a pixel.
        // `cam` is where the camera is NOW; `painted` is where it was when the
        // frame on the canvas was drawn. A check that reads pixels has to use the
        // second: the camera eases every tick, and a browser that paints twice a
        // second has a frame several pixels behind the state (that is exactly how
        // a sprite check here landed on the wrong figure).
        host.questView = () => ({
          cam: { x: cam.current.x, y: cam.current.y },
          painted: { x: painted.current.x, y: painted.current.y },
          player: { x: pos.current.x, y: pos.current.y, face: face.current },
          near: nearRef.current,
          birds: birds.current.map(b => ({ x: Math.round(b.x), y: Math.round(b.y) })),
          birdsDrawn: birdsDrawn.current,
          beasts: critters.current.map(b => ({ kind: b.kind, x: Math.round(b.pos.x), y: Math.round(b.pos.y) })),
          probe: () => ({
            gaps: standing.current.map(g => +distance(pos.current, g.pos).toFixed(2)),
            toGuide: +distance(pos.current, map.poi.guide).toFixed(2),
            talk: TALK,
          }),
          names: localsRef.current.map(l => l.name),
          frozen: frozenRef.current,
          chevron: chevronDrawn.current,
          sparkles: sparkles.current.map(sp => ({ x: Math.round(sp.x - cam.current.x), y: Math.round(sp.y - cam.current.y) })),
          guide: { x: map.poi.guide.x, y: map.poi.guide.y },
          guest: guestRef.current ?? null,
          guestDrawn: guestDrawn.current,
          guestEdge: guestEdgeDrawn.current,
          guestArm: starArm(cssPer.current),
          cssPerWorld: cssPer.current,
          hud: hudBoxes.current,
        })
        host.questWalkTo = devWalk
        // Dev only: the traveller as he is drawn, beside the same frame with no
        // wash on it, magnified. A browser check of light has to compare the two
        // at a size a person can see; measuring the pixels where he stands reads
        // the painting behind him as well as him.
        host.questLit = (scale = 8, who = 'player') => {
          // 'player', 'guide', 'mate', or 'local:<n>' for one of the century's
          // own sages: a browser check of how somebody is DRAWN needs the sprite
          // at a size a person can see, not a figure nineteen pixels tall in a
          // sunlit field.
          const at = who.startsWith('local:') ? Number(who.slice(6)) : -1
          const made = at >= 0
            ? (standing.current[at] ? walkerSheet(standing.current[at].style) : null)
            : sheets.current?.[who as 'player' | 'guide' | 'mate']
          if (!made) return null
          const raw = frameOf(made, at >= 0 ? 'south' : face.current, 0)
          const show = document.createElement('canvas')
          show.width = SHEET_W * 2 * scale + scale * 2
          show.height = SHEET_H * scale
          const g = show.getContext('2d')
          if (!g) return null
          g.imageSmoothingEnabled = false
          g.fillStyle = '#2a2f36'
          g.fillRect(0, 0, show.width, show.height)
          g.drawImage(raw, 0, 0, SHEET_W * scale, SHEET_H * scale)
          g.drawImage(lit(raw) as CanvasImageSource,
            SHEET_W * scale + scale * 2, 0, SHEET_W * scale, SHEET_H * scale)
          show.style.cssText = 'position:fixed;z-index:99999;left:8px;top:8px;border:2px solid #fff'
          show.setAttribute('data-quest-lit', String(scale))
          document.body.appendChild(show)
          return { lamp, light: map.light, who }
        }
      }
    }
    return () => { image.onload = null }
    // The camera is seeded once per station; a later resize re-clamps it in the loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map])

  // The night of the court: a turn starts the cross-fade from wherever the last
  // one had got to, and the first turn to night (not calm) starts the camera's rise.
  useEffect(() => {
    const was = nightSeen.current
    nightSeen.current = night
    if (was === null) { nightTo.current = night; nightAt.current = -1e9; return }
    if (was === night) return
    const now = clock.current
    const since = (now - nightAt.current) * 1000
    nightTo.current = night
    nightAt.current = since < NIGHT_FADE_MS ? now - (NIGHT_FADE_MS - since) / 1000 : now
    tourT.current = night && !calmRef.current && courtRef.current ? 0 : -1
    tourK.current = 0
  }, [night])

  /**
   * Dev only: send the traveller somewhere from a browser check. Driving him by
   * synthesised clicks meant inverting the screen-to-world mapping by hand, and
   * that inverse was wrong twice in a row, so a check "failed" on a walk that had
   * simply gone to the wrong place. Inert in production.
   */
  const devWalk = useCallback((x: number, y: number) => { walkRef.current?.({ x, y }) }, [])

  const walkTo = useCallback((target: Point, onArrive?: () => void) => {
    const goal = nearestFloor(map, target)
    if (calmRef.current) {
      // He still turns to face where he went. Without this a visitor on reduced
      // motion sees the traveller in profile for the whole game, whichever way he
      // sends him, because nothing else sets the facing (seen in the browser).
      face.current = facingOf(goal.x - pos.current.x, goal.y - pos.current.y, face.current)
      pos.current = goal
      route.current = []
      // The companion arrives with him. Left to walk after a traveller who jumped,
      // he is simply lost: in reduced motion there is no walk for him to finish.
      mateAt.current = mateSpot(map, goal, mateAt.current)
      mateRoute.current = []
      onArrive?.()
      return
    }
    const path = smoothPath(map, pos.current, findPath(map, pos.current, goal))
    if (!path.length) {
      if (clearLine(map, pos.current, goal)) { route.current = [goal]; arrive.current = onArrive ?? null }
      return
    }
    route.current = path
    arrive.current = onArrive ?? null
  }, [map])

  // walkTo exists by here, so the dev hook can reach it (see devWalk).
  walkRef.current = process.env.NODE_ENV === 'production' ? null : walkTo

  useImperativeHandle(handle, () => ({
    walkTo,
    walkToLocal: (n: number, onArrive?: () => void) => {
      const at = standing.current.find(sage => sage.index === n)?.pos
      if (!at) return
      // A step to one side, inside talking range, so the two are both seen.
      const beside = [{ x: at.x + 10, y: at.y }, { x: at.x - 10, y: at.y }, { x: at.x, y: at.y + 10 }]
        .find(p => standable(map, p.x, p.y))
      walkTo(beside ?? at, onArrive)
    },
    stop: () => { route.current = []; arrive.current = null },
    focus: () => canvasRef.current?.focus(),
    position: () => pos.current,
    guestWay: () => {
      if (courtRef.current) return null
      const g = guestRef.current
      const at = g === 'host' ? map.poi.guide : typeof g === 'number' ? standing.current.find(sage => sage.index === g)?.pos : undefined
      if (!at) return null
      const dx = at.x - pos.current.x, dy = at.y - pos.current.y
      if (Math.abs(dx) < 4 && Math.abs(dy) < 4) return null
      return Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up')
    },
    press: (key: string) => {
      if (frozenRef.current) return
      held.current.add(key); route.current = []
      const dir = directionFor(key)
      if (dir) nudge.current = { dx: dir.dx, dy: dir.dy, t: .11 }
    },
    release: (key: string) => { held.current.delete(key) },
  }), [walkTo, map])

  /** One fixed update of the world: input, movement, camera, air. */
  const advance = useCallback((dt: number) => {
    const calmNow = calmRef.current
    let dx = 0, dy = 0
    if (!frozenRef.current) {
      for (const key of held.current) {
        const dir = directionFor(key)
        if (dir) { dx += dir.dx; dy += dir.dy }
      }
      // A short tap on an arrow key can begin and end inside one frame. Every press
      // is given a floor of movement, so tapping a direction takes a real step
      // instead of doing nothing at all.
      if (!dx && !dy && nudge.current.t > 0) {
        nudge.current.t = Math.max(0, nudge.current.t - dt)
        dx = nudge.current.dx
        dy = nudge.current.dy
      }
    }
    if (dx || dy) { route.current = []; arrive.current = null }
    const wantGait = (dx || dy || route.current.length) ? 1 : 0
    gait.current = calmNow ? wantGait
      : gait.current + (wantGait - gait.current) * (1 - Math.exp(-GAIT_RAMP * dt))
    let step = SPEED * dt * (wantGait ? Math.max(GAIT_FLOOR, gait.current) : 1)
    if (dx || dy) {
      const length = Math.hypot(dx, dy) || 1
      const before = pos.current
      pos.current = moveBy(map, pos.current, (dx / length) * step, (dy / length) * step)
      moving.current = distance(before, pos.current) > 0.01
      if (moving.current) face.current = facingOf(dx, dy, face.current)
    } else if (route.current.length) {
      while (step > 0 && route.current.length) {
        const next = route.current[0]
        const gap = distance(pos.current, next)
        if (gap <= step) { pos.current = next; route.current.shift(); step -= gap }
        else {
          const nx = (next.x - pos.current.x) / gap, ny = (next.y - pos.current.y) / gap
          face.current = facingOf(nx, ny, face.current)
          pos.current = { x: pos.current.x + nx * step, y: pos.current.y + ny * step }
          step = 0
        }
      }
      moving.current = true
      if (!route.current.length) { const done = arrive.current; arrive.current = null; done?.() }
    } else moving.current = false

    // The companion keeps a pace behind: he walks a route to the traveller and
    // stands when he is close enough, so the pair reads as two people walking
    // together rather than one sprite dragging another.
    {
      const step = followStep(map, mateAt.current, mateRoute.current, pos.current, dt, SPEED)
      mateAt.current = step.pos
      mateMoving.current = step.moved
      // Walking, he faces the way he goes; standing, he looks where the traveller looks.
      mateFace.current = step.moved ? facingOf(step.dx, step.dy, mateFace.current) : face.current
      matePhase.current = step.moved ? matePhase.current + dt * 7.5 : 0
    }

    // The legs keep pace with the ground: at half speed the stride is half as
    // quick, so the first steps of a walk do not skate.
    walkPhase.current = moving.current ? walkPhase.current + dt * 7.5 * Math.max(GAIT_FLOOR, gait.current) : 0
    if (moving.current && !calmNow && !courtRef.current && Math.random() < dt * 9) {
      dust.current.push({ x: pos.current.x + (Math.random() - .5) * 4, y: pos.current.y, vx: (Math.random() - .5) * 4, vy: -3 - Math.random() * 4, life: 0, max: .45 })
    }

    // Camera. A station opens on the person you came to meet and glides back to
    // the traveller, so the first thing seen is a place and a destination; after
    // that it follows, eased, so a single step does not swim the whole picture.
    // Look ahead: the camera leans the way the traveller faces, so the road in
    // front is on screen instead of the ground already walked.
    // The lean follows the heading itself, so a diagonal leans along the diagonal
    // rather than not at all - with eight headings a comparison against the four
    // cardinals would simply leave the camera flat on every second heading.
    const lead = calmNow ? 0 : view.w * .14
    const look = headingVector(face.current)
    const aim = {
      x: pos.current.x + look.x * lead,
      y: pos.current.y + look.y * lead * .4,
    }
    // A scene's night, or arriving in the Court of Israel: the aim rises to the Heichal and comes back, once.
    // Walking ends it at once; the camera then eases back to him as always.
    const inCourt = courtRef.current
    let touring = false
    if (inCourt && tourT.current >= 0) {
      if (dx || dy || route.current.length || calmNow) tourT.current = -1
      // A rise that has not begun waits while a card covers the stage (the
      // Court of Israel's entry card opens as it arrives): it is there to be seen.
      else if (tourT.current === 0 && frozenRef.current) { /* wait */ }
      else {
        tourT.current += dt
        const tour = lookTour(tourT.current)
        tourK.current = tour.k
        if (tour.done) tourT.current = -1
        else {
          aim.x += (inCourt.look.x - aim.x) * tour.k
          aim.y += (inCourt.look.y - aim.y) * tour.k
          touring = true
        }
      }
      if (tourT.current < 0) tourK.current = 0
    }
    const want = camera(aim, view.w, view.h, worldW(map), worldH(map))
    if (dx || dy || route.current.length) intro.current = 0
    if (calmNow) { cam.current = want; intro.current = 0 }
    else if (touring) cam.current = want
    else if (intro.current > 0) {
      intro.current = Math.max(0, intro.current - dt)
      const t = 1 - intro.current / 1.5
      const ease = t * t * (3 - 2 * t)
      const from = camera(map.poi.guide, view.w, view.h, worldW(map), worldH(map))
      cam.current = { x: from.x + (want.x - from.x) * ease, y: from.y + (want.y - from.y) * ease }
    } else {
      const ease = 1 - Math.pow(0.0016, dt)
      cam.current = { x: cam.current.x + (want.x - cam.current.x) * ease, y: cam.current.y + (want.y - cam.current.y) * ease }
    }

    if (!calmNow) {
      if (!inCourt && motes.current.length < scene.airCount && Math.random() < dt * 22) {
        motes.current.push({
          x: cam.current.x + Math.random() * view.w, y: cam.current.y + Math.random() * view.h,
          vx: scene.air === 'rain' ? -4 : (Math.random() - .3) * 7,
          vy: scene.air === 'ember' ? -6 - Math.random() * 5 : scene.air === 'rain' ? 42 : (Math.random() - .5) * 5,
          life: 0, max: 2 + Math.random() * 2.5,
        })
      }
      for (const m of motes.current) { m.x += m.vx * dt; m.y += m.vy * dt; m.life += dt }
      motes.current = motes.current.filter(m => m.life < m.max)
      for (const d of dust.current) { d.x += d.vx * dt; d.y += d.vy * dt; d.vy += 26 * dt; d.life += dt }
      dust.current = dust.current.filter(d => d.life < d.max)
    }

    // What is within reach, and what that should say on screen.
    let found: { kind: 'guide' | 'local' | MarkerKind; label: string; id: string } | null = null
    if (!inCourt && distance(pos.current, map.poi.guide) <= TALK) found = { kind: 'guide', label: guideName, id: 'guide' }
    if (!found) {
      // The one you walked up to is the NEAREST one, not the first in the list:
      // a cramped street packs sages 22 px apart (round 23), so their talking
      // ranges overlap and the first in the list could be the man behind you.
      let best: Standing | null = null
      let bestAway = Infinity
      for (const sage of standing.current) {
        const away = distance(pos.current, sage.pos)
        if (away > TALK || away >= bestAway) continue
        best = sage
        bestAway = away
      }
      const name = best && localsRef.current[best.index]?.name
      if (best && name) found = { kind: 'local', label: name, id: 'local:' + best.index }
    }
    if (!calmRef.current) {
      stepCrowd(crowd.current, dt)
      stepCritters(critters.current, map, dt, clock.current)
      stepBirds(birds.current, dt, worldW(map))
    }
    for (const marker of markerRef.current) {
      if (marker.taken) continue
      if (distance(pos.current, marker.at) > TOUCH) continue
      if (marker.kind === 'clue' || marker.kind === 'find') { onCollect(marker.id); continue }
      if (!found) found = { kind: marker.kind, label: marker.label, id: marker.id }
    }
    const signature = found ? found.id : null
    if (signature !== nearRef.current) {
      nearRef.current = signature
      onNearChange(found ? { kind: found.kind, label: found.label, id: found.id } : null)
    }
  }, [map, view.w, view.h, scene, guideName, onCollect, onNearChange])

  /**
   * The station's own light, and the sprites already washed in it.
   *
   * The wash is the same for every sprite in a station and never changes while
   * the traveller is there, so each one is washed once and kept: the key is the
   * source canvas itself, and the whole map is dropped when the station changes.
   * Doing it per sprite rather than over the finished frame is deliberate - a
   * gradient over the frame would crown the top of the SCREEN and shade its
   * bottom, where what is wanted is the top and bottom of each figure.
   */
  const lamp = useMemo(() => lampFor(map.light), [map.light])
  const washed = useRef(new Map<CanvasImageSource, HTMLCanvasElement>())
  useEffect(() => { washed.current = new Map() }, [lamp])
  const lit = useCallback((src: HTMLCanvasElement): CanvasImageSource => {
    const had = washed.current.get(src)
    if (had) return had
    const copy = document.createElement('canvas')
    copy.width = src.width
    copy.height = src.height
    const cg = copy.getContext('2d')
    if (!cg) return src
    cg.imageSmoothingEnabled = false
    cg.drawImage(src, 0, 0)
    washSprite(copy, lamp)
    washed.current.set(src, copy)
    return copy
  }, [lamp])

  /** One frame. Everything is drawn in world pixels into a tiny buffer, then the browser blows it up. */
  const draw = useCallback(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const { w, h } = view
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
    ctx.imageSmoothingEnabled = false
    const cx = Math.round(cam.current.x), cy = Math.round(cam.current.y)
    painted.current.x = cx
    painted.current.y = cy
    ctx.clearRect(0, 0, w, h)
    const inCourt = courtRef.current
    if (town.current) ctx.drawImage(town.current, cx, cy, w, h, 0, 0, w, h)
    else { ctx.fillStyle = '#1d2228'; ctx.fillRect(0, 0, w, h) }
    // The court's night, laid over its day: the same geometry, so one depth serves both.
    let mix = 0
    if (inCourt) {
      mix = nightMix((clock.current - nightAt.current) * 1000, nightTo.current, calmRef.current)
      nightNow.current = mix
      const dark = nightArt.current
      if (mix > 0 && dark && dark.complete && dark.naturalWidth) {
        ctx.globalAlpha = mix
        ctx.drawImage(dark, cx, cy, w, h, 0, 0, w, h)
        ctx.globalAlpha = 1
      }
    }

    const sx = (x: number) => Math.round(x - cx)
    const sy = (y: number) => Math.round(y - cy)
    const ww = worldW(map), wh = worldH(map)
    const time = clock.current

    // Not a blob under the feet but a shadow thrown away from the sun, all of
    // them the same way: one shared direction is what glues separate sprites and
    // a painted street into one lit place.
    const shadow = (x: number, y: number, r: number, alpha: number) => {
      const ox = Math.round(SUN.x * r * .62), oy = Math.round(SUN.y * r * .62)
      // A bright hour casts a harder shadow than a dim one; `lamp.shadow` is
      // 1.2 in Jerusalem at noon and 0.73 in the Geonim's lamplit market.
      ctx.fillStyle = `rgba(22,17,28,${Math.min(.6, alpha * lamp.shadow)})`
      ctx.beginPath()
      ctx.ellipse(sx(x) + ox, sy(y) + oy, r * 1.5, Math.max(1, r * .4), SUN_ANGLE, 0, Math.PI * 2)
      ctx.fill()
    }

    type Item = { y: number; paint: () => void }
    const items: Item[] = []

    // The street's own objects, sorted into the same depth list as the people, so
    // the traveller passes behind a jar that stands below him and in front of one
    // that stands above him. This is what the reference art does with its props.
    for (const prop of props.current) {
      if (prop.x < cx - PROP_W || prop.x > cx + w + PROP_W) continue
      if (prop.y < cy - PROP_H || prop.y > cy + h + PROP_H) continue
      items.push({
        y: prop.y, paint: () => {
          shadow(prop.x, prop.y - 1, 5, .3)
          const sprite = lit(propSprite(period, prop.kind))
          const left = sx(prop.x) - PROP_W / 2, top = sy(prop.y) - PROP_H + 2
          if (!prop.flip) { ctx.drawImage(sprite, left, top); return }
          ctx.save(); ctx.translate(left + PROP_W, top); ctx.scale(-1, 1)
          ctx.drawImage(sprite, 0, 0); ctx.restore()
        },
      })
    }

    // The animals of the yard. Their shadow is smaller and lighter than a
    // person's, because they are smaller and closer to the ground, and it falls
    // the same way as everything else's.
    for (const beast of critters.current) {
      if (beast.pos.x < cx - CRITTER_W || beast.pos.x > cx + w + CRITTER_W) continue
      if (beast.pos.y < cy - CRITTER_H || beast.pos.y > cy + h + CRITTER_H) continue
      items.push({
        y: beast.pos.y, paint: () => {
          shadow(beast.pos.x, beast.pos.y, 4, .26)
          const sheet = lit(critterSprite(beast.kind, beast.graze && !beast.aim))
          const frame = beast.aim && !calmRef.current ? Math.floor(beast.phase) % 2 : 0
          const left = sx(beast.pos.x) - CRITTER_W / 2
          const top = sy(beast.pos.y) - CRITTER_H + 1
          // The art is drawn facing right; facing left is the same pixels mirrored,
          // so an animal never has a second sheet and never looks like another one.
          if (!beast.left) {
            ctx.drawImage(sheet, frame * CRITTER_W, 0, CRITTER_W, CRITTER_H,
              left, top, CRITTER_W, CRITTER_H)
          } else {
            ctx.save(); ctx.translate(left + CRITTER_W, top); ctx.scale(-1, 1)
            ctx.drawImage(sheet, frame * CRITTER_W, 0, CRITTER_W, CRITTER_H,
              0, 0, CRITTER_W, CRITTER_H)
            ctx.restore()
          }
        },
      })
    }

    // The century's other sages: still, and marked with a small sign over the
    // head so a child can tell at a glance who can be spoken to and who is only
    // passing by. Their names are never drawn in the world - the prompt at the
    // foot of the stage says who it is, as it does for the guide.
    for (const sage of standing.current) {
      if (sage.pos.x < cx - 24 || sage.pos.x > cx + w + 24) continue
      if (sage.pos.y < cy - 36 || sage.pos.y > cy + h + 36) continue
      const look = walkerSheet(sage.style)
      items.push({
        y: sage.pos.y, paint: () => {
          shadow(sage.pos.x, sage.pos.y, 6, .4)
          ctx.drawImage(lit(frameOf(look, sage.face, 0)),
            sx(sage.pos.x) - SHEET_W / 2, sy(sage.pos.y) - SHEET_H + 3)
          // Spoken to already? The sign stops bobbing and turns from the gold
          // "..." into a green tick, so a child can see from across the street
          // who is still waiting to be asked - which is the whole point of
          // counting the meetings towards finishing the station.
          const done = metRef.current[sage.index] === true
          const lift = done ? 0 : Math.round(Math.sin(time * 2.4 + sage.index) * 1.2)
          const bx = sx(sage.pos.x) - 3, by = sy(sage.pos.y) - SHEET_H - 1 + lift
          ctx.fillStyle = '#20263a'
          ctx.fillRect(bx - 1, by - 1, 9, 6)
          ctx.fillStyle = done ? '#8fd694' : '#ffe27a'
          ctx.fillRect(bx, by, 7, 4)
          ctx.fillStyle = '#20263a'
          if (done) {
            // A tick: three pixels down and three back up, inside a 7x4 sign.
            ctx.fillRect(bx + 1, by + 1, 1, 1)
            ctx.fillRect(bx + 2, by + 2, 1, 1)
            ctx.fillRect(bx + 3, by + 3, 1, 1)
            ctx.fillRect(bx + 4, by + 2, 1, 1)
            ctx.fillRect(bx + 5, by + 1, 1, 1)
          } else {
            ctx.fillRect(bx + 1, by + 2, 1, 1)
            ctx.fillRect(bx + 3, by + 2, 1, 1)
            ctx.fillRect(bx + 5, by + 2, 1, 1)
          }
        },
      })
    }

    for (const person of crowd.current) {
      if (person.pos.x < cx - 24 || person.pos.x > cx + w + 24) continue
      if (person.pos.y < cy - 32 || person.pos.y > cy + h + 32) continue
      const look = walkerSheet(person.style)
      items.push({
        y: person.pos.y, paint: () => {
          shadow(person.pos.x, person.pos.y, 5, .32)
          const frame = person.moving ? Math.floor(person.phase) % 4 : 0
          // Passers-by stand back: they wear the same sheets as the sages, so
          // without this the eye has nothing to tell "someone to talk to" from
          // "someone walking past" but the small bubble over the head.
          ctx.globalAlpha = .74
          ctx.drawImage(lit(frameOf(look, person.face, frame)),
            sx(person.pos.x) - SHEET_W / 2, sy(person.pos.y) - SHEET_H + 3)
          ctx.globalAlpha = 1
        },
      })
    }

    for (const marker of markerRef.current) {
      if (marker.taken) continue
      const [bright, dark, spark] = MARKER_COLOUR[marker.kind]
      const bob = calmRef.current ? 0 : Math.round(Math.sin(time * 2.4 + marker.at.x) * 1.4)
      items.push({
        y: marker.at.y, paint: () => {
          shadow(marker.at.x, marker.at.y, 4, .3)
          const mx = sx(marker.at.x), my = sy(marker.at.y) - 11 + bob
          const halo = ctx.createRadialGradient(mx, my, 1, mx, my, 13)
          halo.addColorStop(0, bright); halo.addColorStop(1, 'rgba(0,0,0,0)')
          ctx.globalCompositeOperation = 'lighter'
          ctx.globalAlpha = calmRef.current ? .3 : .26 + Math.sin(time * 3 + marker.at.x) * .1
          ctx.fillStyle = halo; ctx.fillRect(mx - 13, my - 13, 26, 26)
          ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'
          // A facet cut gem: wide at the shoulders, pointed top and bottom (courtArt.ts).
          for (const r of gemRects(mx, my, [bright, dark, spark])) { ctx.fillStyle = r.color; ctx.fillRect(r.x, r.y, r.w, r.h) }
        },
      })
    }

    const sheet = sheets.current
    const guideFace: Facing = pos.current.x > map.poi.guide.x ? 'east' : 'west'
    // A figure in the court: what stands nearer the camera than his feet hides
    // him, drawn as a dim silhouette. Per sprite only: his frame's own pixels
    // (read once per frame canvas) against the depth under them.
    const depth16 = inCourt ? depth.current : null
    const figure = (src: HTMLCanvasElement, at: Point, r: number, alpha: number, who: 'player' | 'mate') => {
      const left = Math.round(at.x) - SHEET_W / 2, top = Math.round(at.y) - SHEET_H + 3
      if (!inCourt) {
        shadow(at.x, at.y, r, alpha)
        ctx.drawImage(lit(src), sx(at.x) - SHEET_W / 2, sy(at.y) - SHEET_H + 3)
        return
      }
      const pixels = depth16 ? framePixels(src) : null
      if (!depth16 || !pixels) {
        shadow(at.x, at.y, r, alpha)
        ctx.drawImage(src, left - cx, top - cy)
        return
      }
      const F = figureDepth(inCourt.depth, top)
      if (!hiddenAt(depth16, ww, wh, Math.round(at.x), top + FOOT_ROW, F, inCourt.depth.eps)) shadow(at.x, at.y, r, alpha)
      const made = occludeSprite(pixels, SHEET_W, SHEET_H, left, top, depth16, ww, wh, F, inCourt.depth.eps)
      occluded.current[who] = { hidden: made.hidden, shown: made.shown }
      let pad = scratch.current
      if (!pad) {
        const canvas = document.createElement('canvas')
        canvas.width = SHEET_W
        canvas.height = SHEET_H
        const g = canvas.getContext('2d')
        if (!g) return
        pad = { canvas, g, data: g.createImageData(SHEET_W, SHEET_H) }
        scratch.current = pad
      }
      pad.data.data.set(made.rgba)
      pad.g.putImageData(pad.data, 0, 0)
      ctx.drawImage(pad.canvas, left - cx, top - cy)
    }
    if (sheet && !inCourt) {
      items.push({
        y: map.poi.guide.y, paint: () => {
          shadow(map.poi.guide.x, map.poi.guide.y, 6, .4)
          const idle = calmRef.current ? 0 : (Math.floor(time * 1.6) % 2)
          ctx.drawImage(lit(frameOf(sheet.guide, guideFace, idle === 1 ? 1 : 0)),
            sx(map.poi.guide.x) - SHEET_W / 2, sy(map.poi.guide.y) - SHEET_H + 3)
        },
      })
    }
    // The traveller and his companion: not while they are crossing the gate of
    // time, where the passage draws them (one of him on the screen at a time).
    if (sheet && !awayRef.current) {
      items.push({
        y: mateAt.current.y + .4, paint: () => {
          const idle = calmRef.current ? 0 : (Math.floor(time * 1.3) % 2)
          const frame = mateMoving.current ? Math.floor(matePhase.current) % 4 : (idle === 1 ? 1 : 0)
          figure(frameOf(sheet.mate, mateFace.current, frame), mateAt.current, 6, .42, 'mate')
        },
      })
      items.push({
        y: pos.current.y + .5, paint: () => {
          const frame = moving.current ? Math.floor(walkPhase.current) % 4 : 0
          figure(frameOf(sheet.player, face.current, frame), pos.current, 6, .45, 'player')
        },
      })
    }
    items.sort((a, b) => a.y - b.y)
    for (const item of items) item.paint()

    // The court's fires, over the figures: the altar's and its smoke always, the
    // golden lamps' bowls only as the night comes (their light follows it).
    if (inCourt) {
      const calmNow = calmRef.current
      const flat = (rects: { x: number; y: number; w: number; h: number; color: string }[]) => {
        for (const r of rects) { ctx.fillStyle = r.color; ctx.fillRect(r.x - cx, r.y - cy, r.w, r.h) }
      }
      flat(smokeRects(inCourt.smoke.x, inCourt.smoke.y, time, calmNow))
      inCourt.altar.forEach((p, i) => flat(altarFireRects(p.x, p.y, time, calmNow, i + 1)))
      if (mix > 0) {
        ctx.globalAlpha = mix
        inCourt.flames.forEach((p, i) => flat(bowlFlameRects(p.x, p.y, time, calmNow, i + 1)))
        ctx.globalAlpha = 1
      }
    }

    // Birds, over all of it. Two strokes and a gap is a bird at this size, and
    // the gap closing is the wingbeat; anything more careful reads as a smudge.
    // They are drawn after the depth list on purpose: they are in the air, and
    // sorting them by their y would send them behind a wall.
    if (process.env.NODE_ENV !== 'production') birdsDrawn.current = []
    for (const bird of birds.current) {
      const bx = Math.round(sx(bird.x)), by = Math.round(sy(bird.y) - BIRD_LIFT)
      if (bx < -6 || bx > w + 6 || by < -6 || by > h + 6) continue
      if (process.env.NODE_ENV !== 'production') birdsDrawn.current.push({ x: bx, y: by })
      // Its shadow on the ground, under where it really is rather than under
      // where it is drawn. Six pixels of bird in a sunlit field is a mark you
      // can miss; a mark that slides across the grass is a thing passing over.
      shadow(bird.x, bird.y, 2, .16)
      // A V, not a dash. The first try was two one-pixel strokes and a gap, and
      // the browser check found it: both birds were on screen and neither could
      // be seen against a sunlit field. A bird is read by the angle of its
      // wings, so the tips sit a row off the body and the beat moves them.
      const up = calmRef.current ? 1 : (Math.sin(bird.phase) > 0 ? -1 : 1)
      ctx.fillStyle = 'rgba(32,27,38,.82)'
      const t = bird.size + 1
      ctx.fillRect(bx - t - 2, by + up, t, 1)   // far wing tip
      ctx.fillRect(bx - 2, by, 2, 1)            // near wing, flat
      ctx.fillRect(bx, by, 2, 1)                // body
      ctx.fillRect(bx + 2, by + up, t, 1)       // other wing tip
    }

    // The prompt stands in the world, over the thing it belongs to, the way the
    // reference game puts its key cap beside what you can act on. It carries no
    // words: a glyph reads at this size, Hebrew at five pixels tall does not, and
    // the panel beside the map already says what waits there.
    const talking = !inCourt && distance(pos.current, map.poi.guide) <= TALK
    const nearMarker = talking ? null : markerRef.current.find(m => !m.taken && distance(pos.current, m.at) <= TOUCH + 4)
    const at = talking ? map.poi.guide : nearMarker?.at
    if (at) {
      const bob = calmRef.current ? 0 : Math.round(Math.sin(time * 4.5) * 1.2)
      const px0 = sx(at.x), py0 = sy(at.y) - (talking ? FIG_H + 8 : 20) + bob
      ctx.fillStyle = 'rgba(16,13,22,.86)'
      ctx.fillRect(px0 - 9, py0 - 7, 18, 12)
      ctx.fillStyle = '#f0d98d'
      ctx.fillRect(px0 - 9, py0 - 8, 18, 1); ctx.fillRect(px0 - 9, py0 + 5, 18, 1)
      ctx.fillRect(px0 - 10, py0 - 7, 1, 12); ctx.fillRect(px0 + 9, py0 - 7, 1, 12)
      // An enter key: the bar across the top, the shaft down, the arrow head left.
      ctx.fillStyle = '#fff3cd'
      ctx.fillRect(px0 - 1, py0 - 5, 6, 1)
      ctx.fillRect(px0 + 4, py0 - 5, 1, 5)
      ctx.fillRect(px0 - 4, py0 - 1, 9, 1)
      for (let i = 0; i < 3; i++) ctx.fillRect(px0 - 4 + i, py0 - 1 - i, 1, 1 + i * 2)
      ctx.fillStyle = '#f0d98d'
      const tip = py0 + 8 + (calmRef.current ? 0 : Math.round(Math.sin(time * 4.5) * 1.2))
      for (let i = 0; i < 3; i++) ctx.fillRect(px0 - 2 + i, tip + i, 5 - i * 2, 1)
    }

    for (const d of dust.current) {
      ctx.fillStyle = `rgba(247,233,205,${Math.max(0, .5 - d.life)})`
      ctx.fillRect(sx(d.x), sy(d.y), 1, 1)
    }

    // Light: a wash for the century, a pool around the meeting, then the corners.
    // Not in the court: its pictures are already lit, by day and by night.
    if (!inCourt) {
      ctx.globalCompositeOperation = 'soft-light'
      ctx.fillStyle = scene.tint
      ctx.globalAlpha = scene.tintAlpha
      ctx.fillRect(0, 0, w, h)
      ctx.globalAlpha = 1
    }
    ctx.globalCompositeOperation = 'lighter'
    const gx = sx(map.poi.guide.x), gy = sy(map.poi.guide.y) - 10
    if (!inCourt && gx > -60 && gx < w + 60) {
      const pulse = calmRef.current ? 26 : 26 + Math.sin(time * 1.8) * 4
      const pool = ctx.createRadialGradient(gx, gy, 2, gx, gy, pulse)
      pool.addColorStop(0, scene.glow); pool.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.globalAlpha = .34; ctx.fillStyle = pool; ctx.fillRect(gx - pulse, gy - pulse, pulse * 2, pulse * 2)
      ctx.globalAlpha = 1
    }
    ctx.globalCompositeOperation = 'source-over'

    for (const m of motes.current) {
      const fade = Math.min(1, Math.min(m.life, m.max - m.life) * 3)
      ctx.fillStyle = scene.airColour
      ctx.globalAlpha = .55 * fade
      if (scene.air === 'rain') ctx.fillRect(sx(m.x), sy(m.y), 1, 3)
      else ctx.fillRect(sx(m.x), sy(m.y), m.life % .9 < .45 ? 1 : 2, 1)
    }
    ctx.globalAlpha = 1

    const edge = ctx.createRadialGradient(w / 2, h / 2, h * .28, w / 2, h / 2, h * .82)
    edge.addColorStop(0, 'rgba(0,0,0,0)')
    edge.addColorStop(1, `rgba(10,8,16,${inCourt ? Math.min(.2, scene.vignette) : scene.vignette})`)
    ctx.fillStyle = edge
    ctx.fillRect(0, 0, w, h)

    // Over the light and the corners, so they stay the colours they are.
    const flat = (rects: { x: number; y: number; w: number; h: number; color: string }[]) => {
      for (const r of rects) { ctx.fillStyle = r.color; ctx.fillRect(r.x, r.y, r.w, r.h) }
    }
    sparkles.current = sparkles.current.filter(s => (time - s.born) * 1000 < SPARKLE_MS)
    for (const s of sparkles.current) flat(sparkleRects((time - s.born) * 1000, sx(s.x), sy(s.y), s.colours, calmRef.current))
    // Where to go, without reading: the gold chevron over the person this
    // station asks you to meet, or at the edge of the window pointing the way.
    // Not while he is within reach: the key prompt stands there then.
    // The guest of the day: an eight-point star over the head, drawn with the
    // chevron so the light never dims it. Above the sign of a street sage.
    // How big a world pixel is on screen, and where the top chips stand, read
    // twice a second: the star over a head is sized and kept clear by them.
    if (time - hudRead.current > .5 || hudRead.current === 0) {
      hudRead.current = time
      const shell = shellRef.current
      const box = shell?.getBoundingClientRect()
      if (box && box.width > 0) {
        const per = box.width / w
        cssPer.current = per
        // The top row: the chips of the station, the goal and the guest's chip.
        const items = shell?.parentElement?.querySelectorAll('[data-quest-hud] > *, [data-quest-hud-item]')
        hudBoxes.current = items
          ? [...items].map(c => c.getBoundingClientRect()).filter(r => r.width > 0).map(r => ({
              x0: Math.floor((r.left - box.left) / per), y0: Math.floor((r.top - box.top) / per),
              x1: Math.ceil((r.right - box.left) / per), y1: Math.ceil((r.bottom - box.top) / per),
            }))
          : []
      }
    }
    const g = guestRef.current
    const guestAt = inCourt ? undefined
      : g === 'host' ? map.poi.guide : typeof g === 'number' ? standing.current.find(sage => sage.index === g)?.pos : undefined
    const arm = starArm(cssPer.current)
    guestDrawn.current = null
    if (guestAt) {
      // At least STAR_MIN_CSS on screen (its arm grows by whole world pixels),
      // its lowest point just over the head, or over the sign of a street sage.
      const half = arm + 1
      const lift = calmRef.current ? 0 : Math.round(Math.sin(time * 2) * 1.5)
      const head = sy(guestAt.y) - SHEET_H
      const x = sx(guestAt.x)
      const y = clearOfHud(x, head - half - (g === 'host' ? 2 : 4) + lift, half, hudBoxes.current)
      guestDrawn.current = { x, y: head }
      flat(starRects(x, y, time, calmRef.current, arm))
    }
    chevronDrawn.current = null
    // Not while the traveller is in the gate's passage (round 29): it draws him.
    if (targetRef.current && !talking && !awayRef.current) {
      const place = chevronPlace(map.poi.guide, { x: cx, y: cy }, { w, h })
      flat(chevronRects(place, chevronBob(time, calmRef.current)))
      chevronDrawn.current = place
    }
    // The guest off screen: his star on a dark plate at the edge, the way the
    // chevron points to the host, set along the edge clear of the chevron's plate.
    guestEdgeDrawn.current = null
    if (guestAt && guestGuideRef.current && !awayRef.current && !frozenRef.current) {
      const spot = guestEdgeSpot(chevronPlace(guestAt, { x: cx, y: cy }, { w, h }), chevronDrawn.current, { w, h }, arm, hudBoxes.current)
      if (spot) {
        flat(guestEdgeRects(spot.x, spot.y, arm, time, calmRef.current))
        guestEdgeDrawn.current = { ...spot, half: guestPlateHalf(arm) }
      }
    }

    // The whole station in the corner: where you are, where the camera looks and
    // what is still waiting. Drawn here so it stays as crisp as the world.
    // The map in the corner is the whole town, so it grows wider with it.
    const mw = Math.round(40 * ww / wh / (WORLD_W / WORLD_H)), mh = Math.round(mw * wh / ww)
    const mx = w - mw - 4, my = h - mh - 4
    const to = (p: Point) => [mx + Math.round(p.x / ww * mw), my + Math.round(p.y / wh * mh)] as const
    // The station itself, shrunk once and kept: a map that looks like the place
    // promises that the place is real and larger than the window. A flat dark
    // rectangle promised nothing.
    if (town.current && !mini.current) {
      const made = document.createElement('canvas')
      made.width = mw; made.height = mh
      const mg = made.getContext('2d')
      if (mg) {
        mg.imageSmoothingEnabled = false
        mg.drawImage(town.current, 0, 0, ww, wh, 0, 0, mw, mh)
        mini.current = made
      }
    }
    if (mini.current) {
      ctx.drawImage(mini.current, mx, my)
      ctx.fillStyle = 'rgba(10,13,18,.46)'
    } else {
      ctx.fillStyle = 'rgba(12,16,20,.62)'
    }
    ctx.fillRect(mx, my, mw, mh)
    ctx.strokeStyle = 'rgba(236,214,160,.5)'
    ctx.lineWidth = 1
    ctx.strokeRect(mx - .5, my - .5, mw + 1, mh + 1)
    ctx.strokeStyle = 'rgba(255,255,255,.34)'
    ctx.strokeRect(mx + Math.round(cx / ww * mw) + .5, my + Math.round(cy / wh * mh) + .5,
      Math.max(2, Math.round(w / ww * mw)), Math.max(2, Math.round(h / wh * mh)))
    for (const marker of markerRef.current) {
      if (marker.taken) continue
      const [spot] = [to(marker.at)]
      ctx.fillStyle = 'rgba(8,10,14,.85)'
      ctx.fillRect(spot[0] - 1, spot[1] - 1, 4, 4)
      ctx.fillStyle = MARKER_COLOUR[marker.kind][0]
      ctx.fillRect(spot[0], spot[1], 2, 2)
    }
    if (!inCourt) {
      const guideDot = to(map.poi.guide)
      ctx.fillStyle = 'rgba(8,10,14,.85)'
      ctx.fillRect(guideDot[0] - 2, guideDot[1] - 2, 5, 5)
      ctx.fillStyle = '#ffd36b'
      ctx.fillRect(guideDot[0] - 1, guideDot[1] - 1, 3, 3)
    }
    const me = to(pos.current)
    ctx.fillStyle = '#16302d'
    ctx.fillRect(me[0] - 1, me[1] - 1, 4, 4)
    ctx.fillStyle = '#5ef0d2'
    ctx.fillRect(me[0], me[1], 2, 2)
  }, [view, map, scene])

  useEffect(() => {
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(.05, (now - last) / 1000)
      last = now
      clock.current += dt
      advance(dt)
      draw()
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [advance, draw])

  useEffect(() => {
    const release = () => held.current.clear()
    window.addEventListener('blur', release)
    document.addEventListener('visibilitychange', release)
    return () => { window.removeEventListener('blur', release); document.removeEventListener('visibilitychange', release) }
  }, [])

  const tap = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (frozen) return
    const box = event.currentTarget.getBoundingClientRect()
    const wx = cam.current.x + ((event.clientX - box.left) / box.width) * view.w
    const wy = cam.current.y + ((event.clientY - box.top) / box.height) * view.h
    const target = { x: wx, y: wy }
    canvasRef.current?.focus()
    // Tapping a landmark walks there and opens it on arrival, so reaching
    // something is one press and not two.
    if (!courtRef.current && distance(target, map.poi.guide) <= TALK + 6) { walkTo(map.poi.guide, () => onInteract('guide')); onStatus('בדרך אל המפגש…'); return }
    const landmark = markerRef.current.find(m => !m.taken && distance(target, m.at) <= TOUCH + 6)
    if (landmark) {
      walkTo(landmark.at, () => { if (landmark.kind !== 'clue' && landmark.kind !== 'find') onInteract(landmark.id) })
      onStatus(`בדרך אל ${landmark.label}…`)
      return
    }
    walkTo(target)
    onStatus(standable(map, wx, wy) ? 'בדרך…' : 'אין שם מעבר — נלך לנקודה הקרובה ביותר')
  }

  return <div className={styles.stage} ref={shellRef} data-ready={ready || undefined}>
    <canvas
      ref={canvasRef}
      className={styles.canvas}
      tabIndex={0}
      role="application"
      aria-label={`מפת ${guideHint}. חצים או WASD להליכה, אנטר לדבר, Escape לעצור.`}
      aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight W A S D Enter Escape"
      onPointerDown={tap}
      onKeyDown={event => {
        if (event.key === 'Tab') return
        if (directionFor(event.key)) {
          event.preventDefault()
          held.current.add(event.key.toLowerCase())
          const dir = directionFor(event.key)!
          const same = nudge.current.dx === dir.dx && nudge.current.dy === dir.dy
          // Repeated taps add up instead of replacing one another, so a player who
          // prefers tapping covers ground as fast as one who holds the key.
          nudge.current = { dx: dir.dx, dy: dir.dy, t: Math.min(.35, (same ? nudge.current.t : 0) + .11) }
          route.current = []
        } else if (event.key === 'Enter' || event.key === ' ') {
          const here = !courtRef.current && distance(pos.current, map.poi.guide) <= TALK ? 'guide' : nearRef.current
          if (here) { event.preventDefault(); onInteract(here) }
        } else if (event.key === 'Escape') { route.current = []; arrive.current = null; onStatus('עצרנו') }
      }}
      onKeyUp={event => held.current.delete(event.key.toLowerCase())}
      onBlur={() => held.current.clear()}
    />
  </div>
}

/**
 * The thumb controls. Held, not tapped, so a long street costs one press. Since
 * round 28 they sit in the dashboard under the world, not over it: a diamond of
 * round keys on a phone, one row on a wide screen.
 */
export function PressPad({ onPress, onRelease, disabled }: { onPress: (key: string) => void; onRelease: (key: string) => void; disabled: boolean }) {
  const keys: [string, string, string][] = [
    ['arrowup', '▲', 'למעלה'], ['arrowleft', '◀', 'שמאלה'], ['arrowdown', '▼', 'למטה'], ['arrowright', '▶', 'ימינה'],
  ]
  return <div className={styles.pad} dir="ltr" aria-hidden={disabled} role="group" aria-label="הליכה">
    {keys.map(([key, glyph, label]) => <button
      key={key} type="button" className={styles[`pad_${key}`]} aria-label={label} disabled={disabled}
      onPointerDown={event => { event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); onPress(key) }}
      onPointerUp={() => onRelease(key)}
      onPointerCancel={() => onRelease(key)}
      onLostPointerCapture={() => onRelease(key)}
      onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onPress(key) } }}
      onKeyUp={event => { if (event.key === 'Enter' || event.key === ' ') onRelease(key) }}
    >{glyph}</button>)}
  </div>
}

export const worldBounds = { WORLD_W, WORLD_H, cellOf }
