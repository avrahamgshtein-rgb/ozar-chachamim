'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { HEROES, HERO_KEYS, type HeroKey } from './heroes'
import dynamic from 'next/dynamic'

// Only a child who presses the gate pays for it: nothing of the sums is in the page
// until then, and the game's own bundle is unchanged for everyone else.
const NumberGate = dynamic(() => import('./NumberGate'), { ssr: false })
import type { TimeStop } from '@/lib/timeQuest'
import type { TalkPerson, TalkTopicId } from './talkTypes'
import styles from './TimeQuest.module.css'
import mapFile from '../../public/time-quest/maps.json'
import { PressPad, WorldCanvas, type Marker, type WorldHandle } from './WorldCanvas'
import { Opening } from './Opening'
import { SpriteArt } from './CharacterPicture'
import { hostStyle } from './locals'
import { SCENES } from './scenes'
import { FIND_NAME_MS, chooseSound, frameLayout, openingShown, type FrameLayout, type SoundChoice } from './format'
import { getSoundtrack } from '@/lib/soundtrack'
import { SoundtrackToggle } from '@/components/ui/SoundtrackToggle'
import { decodeMap, type MapFile, type Point, type StationMap } from './world'
import courtFile from '../../public/time-quest/court/court.json'
import azaraFile from '../../public/time-quest/azara/azara.json'
import { AZARA_SPOT_NAMES, COURT_DOOR_POINT, COURT_SPOT_NAMES, decodeAzara, decodeCourt, type AzaraFile, type CourtFile, type SceneId } from './court'
import {
  AZARA_CARDS, AZARA_DOWN_LABEL, AZARA_SPOT_LABEL, AZARA_UP_LABEL, COURT_CARDS, COURT_DAY_ACTION, COURT_DOOR_LABEL, COURT_SPOT_LABEL,
  cardForAzaraSpot, cardForSpot, type AzaraSpotKey, type CourtSpotKey, type SceneCardId,
  TEMPLE_ACTIONS, TEMPLE_MAP_LABEL,
} from './courtCards'
import { MemoryGame } from './MemoryGame'
import { memoryPeople, memorySizes, movesBucket } from './memory'
import { CourtSheet } from './CourtSheet'
import { CourtCover } from './CourtCover'
import { ARCS, arcFor } from './chapters'
import { FIELD_NOTES, OBJECTS } from './fieldNotes'
import { challengeFor, gateKindFor } from './puzzles'
import { track } from '@/lib/analytics'
import type { TempleSceneId } from './temple/types'
import type { TempleStage } from './temple/TempleVisit'
import { cardKey, questSpeech, type SpeechCard } from './readAloud'
import { speakLines, stopSpeaking, useHebrewVoice } from './voice'
import { Encounter, FindCard, Gate, HallSheet, LocalCard, Sheet as PanelSheet } from './Panels'
import { AlbumSheet } from './AlbumSheet'
import { deriveAlbum, earnedKeys, type Sticker } from './album'
import {
  currentDailyStreak, dailyGuest, earnDay, earnedToday, guestPool, loadDaily, saveDaily, streakBucket,
  type DailyState, type Guest,
  DIR_WORD, GUEST_GUIDE_MS, guestChipAction,
} from './daily'
import { dayNumber } from '@/lib/today'
import { clearFromGame, isSagePath, markFromGame } from '@/lib/backToGame'
import { localStyle } from './locals'
import { deriveHall, hallWorld } from './beitMidrash'
import { GatePassage } from './GatePassage'
import { playCue, stopCue } from './sfx'
import { BUNDLE_ORDER, type BundleId, type TeachPair } from './hallTypes'
import {
  FINDS_PER_STATION, FIND_KINDS, countFinds, countMet, foundAt, hasFind, hasMet, load, loadCalm, loadHero, loadVoice, metAt,
  save, saveCalm, saveHero, saveVoice, stationShare, withFind, withMet,
  type FindKind, type Progress,
} from './progress'

const FILE = mapFile as unknown as MapFile
/**
 * The Women's Court (round 30): a scene inside the second-temple station. Its
 * state is this page view's only (no progress field): where the traveller is,
 * and whether it is the night of Simchat Beit HaShoeva.
 */
const COURT = decodeCourt(courtFile as unknown as CourtFile)
/** Round 31: the Court of Israel, up the Women's Court's steps. Same shape, same canvas, its own places. */
const AZARA = decodeAzara(azaraFile as unknown as AzaraFile)
const SCENE_MAP = { court: COURT, azara: AZARA } as const
const COURT_STATION = 'second-temple'
/** The Temple windows (round 32), fetched only when opened: the game's first load does not grow. */
const TempleVisit = dynamic(() => import('./temple/TempleVisit').then(m => m.TempleVisit), { ssr: false })
type Sheet = null | { kind: 'encounter' } | { kind: 'gate' } | { kind: 'find'; find: FindKind }
  | { kind: 'journal' } | { kind: 'local'; index: number } | { kind: 'hall' } | { kind: 'more' } | { kind: 'guest' }
  // A sticker pressed in the album: that person's own card, of any station reached (round 29).
  | { kind: 'sticker'; station: number; local: number | 'host' } | { kind: 'albumFind'; station: number; find: FindKind }
  | { kind: 'court'; card: SceneCardId }
  | { kind: 'memory' }

/**
 * The window's size, read after mount and on every resize: the frame of the
 * children's format follows format.ts::frameLayout exactly (round 28).
 */
function useFrameLayout(): FrameLayout {
  const [layout, setLayout] = useState<FrameLayout>(() => frameLayout(390, 844))
  useEffect(() => {
    const read = () => setLayout(frameLayout(window.innerWidth, window.innerHeight))
    read()
    window.addEventListener('resize', read)
    return () => window.removeEventListener('resize', read)
  }, [])
  return layout
}

/** What a find is called: the marker's label, and the name that stands large when it is picked up. */
function markerLabel(period: TimeStop['period'], kind: FindKind): string {
  return kind === 'clue' ? 'רמז לחידה' : kind === 'lore' ? FIELD_NOTES[period].name
    : kind === 'object' ? OBJECTS[period].title : kind === 'find1' ? 'מציאה בצד הדרך' : 'מציאה נוספת'
}

const EMPTY: Progress = { done: 0, current: 0, finished: false, found: {}, met: {} }
const COLLECT_WORD: Record<FindKind, string> = {
  clue: 'אספתם רמז לחידה', lore: 'נקודת עניין נפתחה', object: 'מצאתם פריט מהתקופה',
  find1: 'מציאה! משהו שהיה בצד הדרך', find2: 'מציאה נוספת בצד הדרך',
}

export function TimeQuest({ stops, pairs = [] }: { stops: TimeStop[]; pairs?: TeachPair[] }) {
  const ids = useMemo(() => stops.map(stop => stop.id), [stops])
  const [quiet, setQuiet] = useState<boolean | null>(null)
  // Who the visitor walks as. null until the browser is read; then either the
  // choice it holds, or none, which puts the two travellers on the screen.
  const [heroKey, setHeroKey] = useState<HeroKey | null>(null)
  const [picking, setPicking] = useState(false)
  const [numbers, setNumbers] = useState(false)
  const [ready, setReady] = useState(false)
  const [progress, setProgress] = useState<Progress>(EMPTY)
  const [index, setIndex] = useState(0)
  const [sheet, setSheet] = useState<Sheet>(null)
  const [near, setNear] = useState<{ kind: string; label: string; id: string } | null>(null)
  const [status, setStatus] = useState('')
  const [solved, setSolved] = useState(false)
  const [voiceOn, setVoiceOn] = useState(false)
  // The passage through the gate of time, while it runs (round 27).
  const [passage, setPassage] = useState<null | { from: number; to: number; calm: boolean }>(null)
  // The rendered scenes (rounds 30-31): null in the street, else which court and
  // whether it is night; the cover while going between them; where the traveller
  // stands when the next map opens (the street's door, or the court's steps).
  const [court, setCourt] = useState<null | { id: SceneId; night: boolean }>(null)
  const [cover, setCover] = useState<null | { to: SceneId | 'street'; calm: boolean }>(null)
  // Where the cover came from decides where the next map opens: from the street
  // the court opens at its spawn; down from the Court of Israel, at the steps.
  // It lives up here with the other hooks: declared below the end screen's early
  // return, it made the finish throw "Rendered fewer hooks" (the owner's phone, 2026-12-24).
  const coverFrom = useRef<SceneId | 'street'>('street')
  const [streetStart, setStreetStart] = useState<{ me: Point } | null>(null)
  const nightSent = useRef(false)
  // The Temple windows over the court (round 32): null when closed. Page view
  // only: nothing of it is in the game's save.
  const [temple, setTemple] = useState<null | { place: TempleSceneId | null }>(null)
  // The name of a find picked up, large on the screen for a moment (round 28).
  const [burst, setBurst] = useState<{ name: string; n: number; daily?: boolean } | null>(null)
  // The guest of the day (round 29): the day is read on the client, once, at
  // mount; the guest is fixed for the page view from the reach the save had then.
  const [day, setDay] = useState<number | null>(null)
  const [daily, setDaily] = useState<DailyState | null>(null)
  const [guest, setGuest] = useState<Guest | null>(null)
  const [toast, setToast] = useState(false)
  // The album's page, and what was earned before this visit (nothing of it is stored).
  const [albumPage, setAlbumPage] = useState(0)
  const baseline = useRef<Set<string> | null>(null)
  const [seen, setSeen] = useState<Set<string>>(() => new Set())
  const layout = useFrameLayout()
  const hasVoice = useHebrewVoice()
  const world = useRef<WorldHandle>(null)
  // What the game's own measurement has already sent in this page view, so a
  // re-render (or React's second run of an effect in development) never counts twice.
  const sent = useRef(new Set<string>())
  const once = useCallback((key: string, send: () => void) => {
    if (sent.current.has(key)) return
    sent.current.add(key)
    send()
  }, [])
  const progressRef = useRef<Progress>(EMPTY)
  const voiceRef = useRef(false)
  voiceRef.current = voiceOn && hasVoice
  const summary = useRef<HTMLHeadingElement>(null)

  const stop = stops[index]
  // Until the browser has been read, and until a choice is made, the first of the
  // two pairs stands in: the world always has a traveller and a companion in it.
  const hero = HEROES[heroKey ?? 'saltiel']
  const tie = stop.book[hero.route]
  // The guest's own street figure: the same functions dress him there and here.
  const guestStyle = (g: Guest) => {
    const at = stops[g.station]
    return g.kind === 'host' ? hostStyle(at.period, at.feminine) : localStyle(at.period, g.local ?? 0, at.locals[g.local ?? 0]?.feminine)
  }
  const map: StationMap = useMemo(() => decodeMap(stop.period, FILE.maps[stop.period]), [stop.period])
  useEffect(() => { setQuiet(loadCalm()); setHeroKey(loadHero()); setVoiceOn(loadVoice()) }, [])
  useEffect(() => () => stopSpeaking(), [])
  // A link out to a sage's page leaves a mark, so that page can offer the way back (lib/backToGame.ts).
  // One listener for every link of the game, the end screen's included.
  useEffect(() => {
    clearFromGame()
    const leaving = (e: MouseEvent) => {
      const link = e.target instanceof Element ? e.target.closest('a') : null
      if (link && link.origin === location.origin && isSagePath(link.pathname)) markFromGame()
    }
    document.addEventListener('click', leaving, true)
    return () => document.removeEventListener('click', leaving, true)
  }, [])
  useEffect(() => { once('open', () => track('quest_open', { locale: 'he' })) }, [once])

  const nextArt = useMemo(() => {
    const next = stops[index + 1]
    return next ? FILE.maps[next.period].art : undefined
  }, [stops, index])
  const arc = arcFor(stop.period)
  const gateKind = gateKindFor(index)
  const challenge = useMemo(() => challengeFor(stops, index), [stops, index])
  const finds = foundAt(progress, stop.id)
  const complete = index < progress.done
  // Who of this century's own sages has been spoken to, and how much of the
  // station that makes. The meeting with the host counts as one of the tasks,
  // so a station is never shown at 0% once its gate is open.
  const metHere = useMemo(
    () => stop.locals.map(local => hasMet(progress, stop.id, local.id)),
    [progress, stop.id, stop.locals])
  const metCount = metHere.filter(Boolean).length
  const share = stationShare(progress, stop.id, stop.locals.map(l => l.id), solved)
  progressRef.current = progress

  // The Beit Midrash is never stored: it is derived from the progress above on
  // every render (a host counts through `done`, a street sage through `met`).
  const hallBase = useMemo(() => hallWorld(stops, pairs), [stops, pairs])
  const hall = useMemo(() => deriveHall(progress, hallBase), [progress, hallBase])
  // Which bundles were done at the last look. null until the saved game has been
  // read: the first paint after a load is never a transition, so a child coming
  // back to a finished house is not told he has just built it.
  const hallSeen = useRef<Set<BundleId> | null>(null)
  useEffect(() => {
    if (!ready) return
    const now = new Set(hall.bundles.filter(b => b.done).map(b => b.id))
    const before = hallSeen.current
    hallSeen.current = now
    if (before === null) return
    const built: string[] = []
    for (const b of hall.bundles) {
      if (!b.done || before.has(b.id)) continue
      const slug: BundleId = b.id
      track('quest_bundle', { bundle: slug })
      built.push(b.title)
    }
    if (built.length) setStatus(hall.whole ? 'בית המדרש שלם!' : `נבנה בבית המדרש: ${built.join(', ')}`)
  }, [ready, hall])
  // The finished journey's screen returns early and has no stage to hold a sheet,
  // so the house opens there in its own fixed layer.
  const [winHall, setWinHall] = useState(false)
  const openHall = () => {
    setSheet({ kind: 'hall' })
    track('quest_hall', { state: 'open' })
    readCard({ kind: 'hall', hall })
  }

  // A station became the current one: counted once per station per page view,
  // after the saved place was read (ready), so the first count is the real one.
  useEffect(() => {
    if (!ready) return
    once(`station:${stop.period}`, () => track('quest_station', { period: stop.period }))
  }, [ready, stop.period, once])

  useEffect(() => {
    setProgress(previous => {
      const stored = load(ids)
      setIndex(stored.current)
      return stored.done || Object.keys(stored.found).length ? stored : previous
    })
    setReady(true)
  }, [ids])

  useEffect(() => { setSolved(index < progress.done); setSheet(null); setNear(null); stopSpeaking() }, [index, progress.done])
  // Any change of station leaves the court: it belongs to one street only.
  useEffect(() => { setCourt(null); setCover(null); setStreetStart(null); setTemple(null) }, [index])

  // The album, derived like the house: the save is the only record.
  const album = useMemo(() => deriveAlbum(stops, progress, markerLabel), [stops, progress])
  const allEarned = useMemo(() => earnedKeys(album), [album])
  // The memory game (round 31) deals only earned people; its button shows once a board can be dealt.
  const memoryEarned = useMemo(() => memoryPeople(album), [album])
  const memoryOpen = useMemo(() => memorySizes(memoryEarned).length > 0, [memoryEarned])
  useEffect(() => { if (ready && baseline.current === null) baseline.current = new Set(allEarned) }, [ready, allEarned])
  const fresh = useMemo(() => new Set(allEarned.filter(k => baseline.current !== null && !baseline.current.has(k) && !seen.has(k))), [allEarned, seen])
  const markSeen = useCallback((keys: string[]) => setSeen(prev => {
    if (keys.every(k => prev.has(k))) return prev
    const next = new Set(prev); for (const k of keys) next.add(k); return next
  }), [])

  // The day and the guest, once the save has been read.
  useEffect(() => {
    if (!ready || day !== null) return
    const today = dayNumber(new Date())
    const stored = loadDaily(today)
    setDay(today); setDaily(stored)
    const g = dailyGuest(today, guestPool(stops, progressRef.current.done))
    setGuest(g)
    if (g && !earnedToday(stored, today)) setToast(true)
  }, [ready, day, stops])
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const openingUp = openingShown(ready, heroKey) || picking
  useEffect(() => {
    if (!toast || openingUp) return
    toastTimer.current = setTimeout(() => setToast(false), 4000)
    return () => { if (toastTimer.current) clearTimeout(toastTimer.current) }
  }, [toast, openingUp])
  const guestEarned = daily !== null && day !== null && earnedToday(daily, day)
  const streak = daily !== null && day !== null ? currentDailyStreak(daily, day) : 0
  const guestSticker = guest && guestEarned
    ? `${stops[guest.station].id}:${guest.kind === 'host' ? 'host' : `local:${guest.id}`}` : null
  const guestHere = guest && guest.station === index && !guestEarned ? (guest.kind === 'host' ? 'host' as const : guest.local ?? null) : null
  // The way to the guest from the window's edge (review of round 29): for a
  // while on arriving at his station, and when his chip is pressed here.
  const [guestGuide, setGuestGuide] = useState(false)
  const guideTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const guideToGuest = useCallback(() => {
    setGuestGuide(true)
    if (guideTimer.current) clearTimeout(guideTimer.current)
    guideTimer.current = setTimeout(() => setGuestGuide(false), GUEST_GUIDE_MS)
  }, [])
  useEffect(() => () => { if (guideTimer.current) clearTimeout(guideTimer.current) }, [])
  const guestHereNow = guestHere !== null
  useEffect(() => {
    if (guestHereNow) guideToGuest()
    else setGuestGuide(false)
  }, [guestHereNow, index, guideToGuest])

  const record = useCallback((next: Progress) => { setProgress(next); save(next) }, [])

  const burstTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const announce = useCallback((name: string, daily = false) => {
    setBurst(b => ({ name, n: (b?.n ?? 0) + 1, daily }))
    if (burstTimer.current) clearTimeout(burstTimer.current)
    burstTimer.current = setTimeout(() => setBurst(null), FIND_NAME_MS)
  }, [])
  useEffect(() => () => { if (burstTimer.current) clearTimeout(burstTimer.current) }, [])

  const collect = useCallback((id: string) => {
    const kind = id as FindKind
    if (!FIND_KINDS.includes(kind)) return
    if (!hasFind(progressRef.current, stop.id, kind)) { playCue('find'); announce(markerLabel(stop.period, kind)) }
    setProgress(current => {
      if (hasFind(current, stop.id, kind)) return current
      const next = withFind(current, stop.id, kind)
      save(next)
      return next
    })
    setStatus(COLLECT_WORD[kind])
  }, [stop.id, stop.period, announce])

  // Read a card aloud when the visitor has asked for that. Always called from
  // the handler that opens the card (a click, a tap on the prompt button, Enter),
  // not from an effect: iOS lets a page speak only inside a user gesture, and an
  // effect runs after the gesture is over.
  const readCard = useCallback((card: SpeechCard) => {
    if (voiceRef.current) speakLines(cardKey(card), questSpeech(card))
  }, [])

  // Talking to the day's guest earns the day: once, read fresh from storage so a
  // reload or a second tab never earns it twice.
  const earnGuest = useCallback(() => {
    const today = day
    if (today === null) return
    const current = loadDaily(today)
    if (earnedToday(current, today)) return
    const next = earnDay(current, today)
    saveDaily(next); setDaily(next); setToast(false)
    track('quest_daily', { streak: streakBucket(next.streak) })
    playCue('find')
    setTimeout(() => playCue('right'), 260)
    announce('⭐ אורח היום!', true)
    setStatus('פגשתם את אורח היום')
  }, [day, announce])
  const isGuest = useCallback((station: number, who: 'host' | number) =>
    guest !== null && guest.station === station && (who === 'host' ? guest.kind === 'host' : guest.kind === 'local' && guest.local === who), [guest])

  const isCalm = () => quiet ?? (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true)
  // One call site for the court's event: stage only, never a name or an id.
  const courtEvent = useCallback((stage: 'enter' | 'night' | 'azara') => { track('quest_court', { stage: stage }) }, [])

  const interact = useCallback((id: string) => {
    if (id === 'court:enter') {
      if (stop.period !== COURT_STATION) return
      setCover({ to: 'court', calm: isCalm() })
      setStatus('עולים אל עזרת הנשים…')
      return
    }
    if (id === 'court:exit') {
      setCover({ to: 'street', calm: isCalm() })
      setStatus('יורדים בחזרה לרחוב…')
      return
    }
    if (id.startsWith('court:')) {
      const card = cardForSpot(id.slice(6) as CourtSpotKey)
      if (!card) return
      setSheet({ kind: 'court', card })
      readCard({ kind: 'court', card: COURT_CARDS[card] })
      return
    }
    // The Court of Israel (round 31): up from the court's steps card, down by its exit.
    if (id === 'azara:up') {
      setSheet(null)
      setCover({ to: 'azara', calm: isCalm() })
      setStatus('עולים אל עזרת ישראל…')
      return
    }
    if (id === 'azara:exit') {
      setCover({ to: 'court', calm: isCalm() })
      setStatus('יורדים אל עזרת הנשים…')
      return
    }
    if (id.startsWith('azara:')) {
      const card = cardForAzaraSpot(id.slice(6) as AzaraSpotKey)
      if (!card) return
      setSheet({ kind: 'court', card })
      readCard({ kind: 'court', card: AZARA_CARDS[card] })
      return
    }
    if (id === 'guide') {
      setSheet({ kind: 'encounter' }); readCard({ kind: 'encounter', stop })
      if (isGuest(index, 'host')) earnGuest()
      return
    }
    if (id.startsWith('local:')) {
      const at = Number(id.slice(6))
      setSheet({ kind: 'local', index: at })
      // Spoken to is spoken to: the card opening is the meeting, because that is
      // where the catalogue's own sentence about the person is read.
      const local = stop.locals[at]
      if (local) readCard({ kind: 'local', local })
      if (local && isGuest(index, at)) earnGuest()
      // The first meeting only: the same moment the progress records it.
      if (local && !hasMet(progressRef.current, stop.id, local.id)) {
        once(`meet:${stop.id}:${local.id}`, () => track('quest_meet', { period: stop.period }))
      }
      if (local) setProgress(current => {
        if (hasMet(current, stop.id, local.id)) return current
        const next = withMet(current, stop.id, local.id)
        save(next)
        return next
      })
      return
    }
    const kind = id as FindKind
    if (kind === 'lore' || kind === 'object') {
      if (!hasFind(progressRef.current, stop.id, kind)) announce(markerLabel(stop.period, kind))
      setProgress(current => { const next = withFind(current, stop.id, kind); save(next); return next })
      setSheet({ kind: 'find', find: kind })
      readCard({ kind: 'find', stop, find: kind })
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stop, readCard, once, announce, index, isGuest, earnGuest, quiet])

  const markers: Marker[] = useMemo(() => ([
    { id: 'clue', kind: 'clue' as const, at: map.poi.clue, label: markerLabel(stop.period, 'clue') },
    { id: 'lore', kind: 'lore' as const, at: map.poi.lore, label: markerLabel(stop.period, 'lore') },
    { id: 'object', kind: 'object' as const, at: map.poi.object, label: markerLabel(stop.period, 'object') },
    { id: 'find1', kind: 'find' as const, at: map.poi.find1, label: markerLabel(stop.period, 'find1') },
    { id: 'find2', kind: 'find' as const, at: map.poi.find2, label: markerLabel(stop.period, 'find2') },
  ] as Omit<Marker, 'taken'>[]).map(marker => ({ ...marker, taken: finds.includes(marker.id as FindKind) }))
    // The way up into the Women's Court, in the second-temple street only (round 30).
    .concat(stop.period === COURT_STATION
      ? [{ id: 'court:enter', kind: 'door' as const, at: COURT_DOOR_POINT, label: COURT_DOOR_LABEL, taken: false }] : []),
  [map, stop.period, finds])
  // Inside the court: its places, and the way back down. Nothing in them is collected or stored.
  const courtMarkers: Marker[] = useMemo(() => COURT_SPOT_NAMES.map(name => ({
    id: `court:${name}`, kind: name === 'exit' ? 'door' as const : 'place' as const,
    at: COURT.spots[name], label: COURT_SPOT_LABEL[name], taken: false,
  })), [])
  const azaraMarkers: Marker[] = useMemo(() => AZARA_SPOT_NAMES.map(name => ({
    id: `azara:${name}`, kind: name === 'exit' ? 'door' as const : 'place' as const,
    at: AZARA.spots[name], label: AZARA_SPOT_LABEL[name], taken: false,
  })), [])

  function finishStation() {
    stopSpeaking()
    const done = Math.max(progress.done, index + 1)
    const last = index === stops.length - 1
    if (last && done === stops.length) {
      // `met` is a band, never the list: how many of the century sages were spoken to.
      const n = countMet(progress)
      once('finish', () => track('quest_finish', { stations: stops.length, met: n <= 20 ? '0-20' : n <= 50 ? '21-50' : n <= 85 ? '51-85' : '86+' }))
    }
    record({ ...progress, done, current: last ? index : index + 1, finished: last && done === stops.length })
    setSheet(null)
    if (last) requestAnimationFrame(() => summary.current?.focus())
    else {
      // The station changes under cover of the passage (GatePassage calls back).
      const calm = quiet ?? (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true)
      setPassage({ from: index, to: index + 1, calm })
      setStatus('השער נפתח. התחנה הבאה.')
    }
  }

  function afterEncounter() {
    setSolved(true)
    if (gateKind && !complete) { setSheet({ kind: 'gate' }); readCard({ kind: 'gate', challenge }); setStatus('השאלה נפתרה — נותר שער הזמן') }
    else finishStation()
  }

  function goTo(next: number) {
    if (passage) { setPassage(null); stopCue() }
    setCourt(null); setCover(null); setStreetStart(null)
    setIndex(next)
    const moved = { ...progress, current: next }
    record(moved)
    requestAnimationFrame(() => world.current?.focus())
  }

  const objective = !ready ? 'טוען את העולם…'
    : solved ? (gateKind && sheet?.kind === 'gate' ? 'פתחו את שער הזמן' : 'השער נפתח — אפשר להמשיך')
      : finds.includes('clue') ? `יש רמז ביד. לכו אל ${stop.name}`
        : `מצאו רמז ולכו אל ${stop.name}`

  if (progress.finished && index === stops.length - 1 && progress.done === stops.length) {
    return <div className={styles.quest} dir="rtl" lang="he"><div className={styles.wrap}>
      <section className={styles.win}>
        <div aria-hidden className={styles.emblem}>◆</div>
        <h2 ref={summary} tabIndex={-1}>כל שערי הזמן נפתחו</h2>
        <p>אחת־עשרה תחנות, {countFinds(progress)} גילויים מתוך {stops.length * FINDS_PER_STATION}. אפשר לחזור לכל תחנה ולחפש את מה שנשאר.</p>
        {/* The point of the journey is the catalogue: every meeting ends as a link
            into it, with what was found at that station beside it. */}
        <ol className={styles.winList}>
          {stops.map((met, i) => <li key={met.id}>
            <a href={`/he/sage/${encodeURIComponent(met.id)}`}>
              <b>{met.name}</b>
              <span>{met.era}{met.years ? ` · ${met.years}` : ''}</span>
            </a>
            <span className={styles.winFinds} aria-label={`${foundAt(progress, met.id).length} מתוך ${FINDS_PER_STATION}`}>
              {FIND_KINDS.map(kind => <i key={kind} data-on={hasFind(progress, met.id, kind) || undefined} />)}
            </span>
            <button type="button" className={styles.soft} onClick={() => goTo(i)}>לבקר שוב</button>
          </li>)}
        </ol>
        <div className={styles.winRow}>
          <button type="button" className={styles.primary} onClick={() => goTo(0)}>לחזור לתחנה הראשונה</button>
          <button type="button" className={styles.soft} onClick={() => { openHall(); setWinHall(true) }}>🕯 בית המדרש <b dir="ltr">{hall.completed}/{BUNDLE_ORDER.length}</b></button>
          <a className={styles.soft} href="/he/sages">כל החכמים במאגר ←</a>
        </div>
        {winHall && <div className={styles.winSheet}><HallSheet hall={hall} onClose={() => { setWinHall(false); setSheet(null) }} quiet={quiet} autoRead={voiceOn && hasVoice} /></div>}
      </section>
    </div></div>
  }

  // The opening is for a first visit; "change traveller" opens its cards alone.
  const opening = openingShown(ready, heroKey) ? 'first' as const : picking ? 'change' as const : null
  const pickHero = (key: HeroKey, sound: SoundChoice | null) => {
    setHeroKey(key); saveHero(key); setPicking(false)
    // Inside the press: iOS lets a page speak, and play music, only in a gesture.
    if (sound) chooseSound(sound, {
      setVoice: on => { setVoiceOn(on); saveVoice(on) },
      musicPlaying: () => getSoundtrack()?.getState().playing === true,
      toggleMusic: () => { void getSoundtrack()?.toggle() },
      speak: () => { speakLines('opening', ['שערי הזמן', objective]) },
    })
    requestAnimationFrame(() => world.current?.focus())
  }
  const toggleVoice = () => {
    const next = !voiceOn
    setVoiceOn(next); saveVoice(next)
    if (!next) stopSpeaking()
    track('quest_voice', { state: next ? 'on' : 'off' })
  }
  const closeSheet = () => { setSheet(null); world.current?.focus() }
  // The conversations (round 33). Events carry the century and fixed words only.
  const asker = { name: hero.name, feminine: hero.key === 'shira' }
  const talked = (period: TimeStop['period'], who: 'host' | 'local') => (topic: TalkTopicId | 'walk') => {
    track('quest_talk', { period: period, topic: topic, who: who })
  }
  const answeredAsk = (period: TimeStop['period']) => (ok: boolean) => {
    playCue(ok ? 'right' : 'wrong')
    track('quest_answer', { period: period, ok: ok ? 'yes' : 'no', kind: 'talk' })
  }
  const waitsAt = (n: number) => ({ line: `מחכה בתחנה ${n + 1}: ${stops[n].scene}` })
  // Someone in this street: close the card, walk to him, and open his on arrival.
  const whereInStreet = (person: TalkPerson) => {
    const at = person.at
    if (!at) return {}
    if (at.station !== index) return waitsAt(at.station)
    return { walk: () => {
      stopSpeaking()
      setSheet(null)
      world.current?.focus()
      const n = at.local
      if (n === 'host') world.current?.walkTo(map.poi.guide, () => interact('guide'))
      else world.current?.walkToLocal(n, () => interact(`local:${n}`))
    } }
  }
  const whereFromAlbum = (person: TalkPerson) => person.at ? waitsAt(person.at.station) : {}
  // The Temple layer: the court underneath stays as it is (place, day or night).
  const openTemple = (place: TempleSceneId | null) => { stopSpeaking(); setSheet(null); setTemple({ place }) }
  const closeTemple = () => { setTemple(null); requestAnimationFrame(() => world.current?.focus()) }
  // One call site for the windows' event: a stage and a place's fixed slug.
  const templeEvent = (stage: TempleStage, at?: TempleSceneId) => track('quest_temple', { stage: stage, place: at ?? 'map' })

  // The one large action button shows what it will do, with a picture: speak
  // to who is near, look at what is near, go on through the open gate, or walk
  // to the meeting.
  const inCourt = court !== null
  const sceneMap = court ? SCENE_MAP[court.id] : null
  const inAzara = court?.id === 'azara'
  const action = near?.kind === 'door'
    ? { pic: '🚪', word: inAzara ? 'לרדת' : inCourt ? 'לרחוב' : 'לעזרה', label: near.label, run: () => interact(near.id) }
    : inCourt && !near
      // In a court the gate of time is never offered: leave first.
      ? (inAzara
        ? { pic: '🚪', word: 'לרדת', label: AZARA_DOWN_LABEL, run: () => world.current?.walkTo(AZARA.spots.exit, () => interact('azara:exit')) }
        : { pic: '🚪', word: 'לרחוב', label: 'חזרה לרחוב', run: () => world.current?.walkTo(COURT.spots.exit, () => interact('court:exit')) })
    : near
    ? (near.kind === 'guide' || near.kind === 'local'
      ? { pic: '💬', word: 'לדבר', label: `לדבר עם ${near.label}`, run: () => interact(near.id) }
      : { pic: '🔍', word: 'לבחון', label: `לבחון: ${near.label}`, run: () => interact(near.id) })
    : solved
      ? { pic: '🚪', word: index === stops.length - 1 ? 'לסיום' : 'הלאה', label: index === stops.length - 1 ? 'לסיום המסע' : 'לתחנה הבאה', run: finishStation }
      : { pic: '👣', word: 'למפגש', label: `ללכת אל ${stop.name}`, run: () => world.current?.walkTo(map.poi.guide, () => interact('guide')) }
  const scene = SCENES[stop.period]
  const frameVars = {
    ['--dash-h' as string]: `${layout.dashH}px`,
    ['--era-glow' as string]: scene.glow,
    ['--era-tint' as string]: scene.tint,
    ['--era-robe' as string]: scene.guide.robe,
    ['--era-shade' as string]: scene.guide.shade,
  }
  const blocked = sheet !== null || passage !== null || opening !== null || cover !== null || temple !== null
  const templeAction = sheet?.kind === 'court' ? TEMPLE_ACTIONS[sheet.card] : undefined
  // The night (round 30): from the lamps' card. Turned on in the click, so the
  // cue and the voice start inside the gesture; the card closes, so the camera's
  // rise is seen; the Sukkah 5:3 line stays on screen while it is night.
  const toNight = () => {
    if (!court) return
    setCourt({ id: court.id, night: true }); setSheet(null)
    playCue('night')
    readCard({ kind: 'court', card: court.id === 'azara' ? AZARA_CARDS.azaraNight : COURT_CARDS.night })
    if (!nightSent.current) { nightSent.current = true; courtEvent('night') }
    requestAnimationFrame(() => world.current?.focus())
  }
  const toDay = () => { if (court) setCourt({ id: court.id, night: false }); setSheet(null); stopSpeaking(); requestAnimationFrame(() => world.current?.focus()) }
  const coverSwitch = () => {
    if (!cover) return
    coverFrom.current = court ? court.id : 'street'
    nightSent.current = false
    // The new map's canvas reports only changes of what is near, so what was near
    // on the old map (the door it was entered by) must not outlive it.
    setNear(null)
    if (cover.to === 'court') {
      const fromAzara = court?.id === 'azara'
      setCourt({ id: 'court', night: false }); setStreetStart(fromAzara ? { me: COURT.spots.steps } : null)
      if (!fromAzara) courtEvent('enter')
    } else if (cover.to === 'azara') {
      setCourt({ id: 'azara', night: false }); setStreetStart(null)
      courtEvent('azara')
    } else {
      setCourt(null); setStreetStart({ me: COURT_DOOR_POINT })
    }
  }
  const coverDone = () => {
    const to = cover?.to
    setCover(null)
    // The entry card opens when the cover has gone, so the voice follows the
    // screen; it is not inside the click (the cover ran between), so desktop
    // browsers speak and iOS may wait for the card's own 🔊.
    if (to === 'court' && coverFrom.current === 'street') {
      setSheet({ kind: 'court', card: 'entry' })
      readCard({ kind: 'court', card: COURT_CARDS.entry })
      setStatus('עזרת הנשים')
    } else if (to === 'azara') {
      setSheet({ kind: 'court', card: 'azara' })
      readCard({ kind: 'court', card: AZARA_CARDS.azara })
      setStatus('עזרת ישראל')
    } else if (to === 'court') {
      setStatus('עזרת הנשים')
      requestAnimationFrame(() => world.current?.focus())
    } else {
      setStatus('חזרנו לרחוב')
      requestAnimationFrame(() => world.current?.focus())
    }
  }
  const nightLine = inAzara ? AZARA_CARDS.azaraNight : COURT_CARDS.night
  // In the court the guest's chip steps aside: nobody of the station stands there.
  const chipAction = inCourt ? null : guestChipAction({
    ready, guestStation: guest ? guest.station : null, earned: guestEarned, index,
    sheetOpen: sheet !== null, passage: passage !== null, opening: opening !== null,
  })

  return <div className={styles.quest} dir="rtl" lang="he" data-calm={quiet === true || undefined} data-quest-play="">
    <div className={styles.frame} data-mode={layout.mode} inert={temple !== null}
      style={temple ? { ...frameVars, visibility: 'hidden' } : frameVars}>
      <div className={styles.stageWrap}>
          <WorldCanvas
            handle={world}
            key={court ? `${stop.period}:${court.id}` : stop.period}
            map={sceneMap ? sceneMap.station : map}
            court={sceneMap}
            start={streetStart}
            night={court?.night === true}
            tourOnOpen={inAzara}
            nextArt={nextArt}
            quiet={quiet ?? undefined}
            period={stop.period}
            guideName={stop.name}
            guideHint={stop.scene}
            hero={hero.figure}
            mate={hero.mate}
            markers={inAzara ? azaraMarkers : inCourt ? courtMarkers : markers}
            frozen={blocked}
            away={passage !== null}
            target={ready && !solved && opening === null}
            guest={inCourt ? null : guestHere}
            guestGuide={guestGuide && !inCourt}
            onCollect={collect}
            locals={stop.locals}
            onInteract={interact}
            met={metHere}
            guideFeminine={stop.feminine}
            onNearChange={setNear}
            onStatus={setStatus}
          />
          <div className={styles.hudTop} hidden={passage !== null} data-quest-hud="">
            <span className={styles.chip}><b dir="ltr">{String(index + 1).padStart(2, '0')}</b> {inAzara ? AZARA_CARDS.azara.title : inCourt ? COURT_CARDS.entry.title : stop.scene}</span>
            <span className={styles.chipSoft}>{stop.era}</span>
            {/* Back one station, in sight: the album's way back was not found. */}
            {index > 0 && court === null && cover === null && passage === null && opening === null &&
              <button type="button" className={styles.backStation} aria-label="חזרה לתחנה הקודמת"
                onClick={() => goTo(index - 1)}>→ לתחנה הקודמת</button>}
            {/* Inside either court: the way to the Temple's windows. */}
            {court !== null && cover === null && passage === null &&
              <button type="button" className={styles.templeDoor} data-quest-hud-item="" disabled={blocked}
                onClick={() => openTemple(null)}>{TEMPLE_MAP_LABEL}</button>}
          </div>
          {/* A face to walk to, not a sentence to read: the person, the gold
              chevron and the name. The sentence stays for a screen reader and
              as the title; pressing it walks there. */}
          <p className={styles.srOnly}>{objective}</p>
          {ready && !solved && opening === null && passage === null && !inCourt && <button type="button" className={styles.goal} data-quest-hud-item="" title={objective} aria-label={objective}
            onClick={() => world.current?.walkTo(map.poi.guide, () => interact('guide'))}>
            <SpriteArt style={hostStyle(stop.period, stop.feminine)} scale={2} className={styles.goalFace} />
            <span className={styles.goalMark} aria-hidden />
            <span className={styles.goalName} aria-hidden>{stop.name}</span>
          </button>}
          {/* The guest of the day, until he is met: in another station a tap
              offers the journey there; in this one it points the way to him
              from the window's edge. No name: the figure says who. */}
          {chipAction !== null && guest &&
            <button type="button" className={styles.guestChip} data-quest-hud-item="" data-action={chipAction} disabled={blocked}
              onClick={() => {
                if (chipAction === 'travel') { setSheet({ kind: 'guest' }); return }
                guideToGuest()
                const way = world.current?.guestWay() ?? null
                setStatus(way ? `אורח היום ${DIR_WORD[way]}` : 'אורח היום מחכה לך')
              }}
              aria-label={chipAction === 'travel' ? `אורח היום מחכה בתחנה ${guest.station + 1}` : 'אורח היום מחכה לך'}
              aria-haspopup={chipAction === 'travel' ? 'dialog' : undefined}>
              <span aria-hidden className={styles.guestStar}>⭐</span>
              <SpriteArt style={guestStyle(guest)} scale={2} className={styles.goalFace} />
              <span aria-hidden className={styles.guestWord}>אורח היום</span>
            </button>}
          {toast && guest && !guestEarned && opening === null && !inCourt && <p className={styles.guestToast} role="status">
            <SpriteArt style={guestStyle(guest)} scale={2} className={styles.goalFace} />
            <span>אורח היום מחכה לך</span>
          </p>}
          <p className={styles.live} role="status" aria-live="polite">{status}</p>
          {court?.night && sheet === null && cover === null && <div className={styles.courtNight}>
            <p className={styles.courtNightLine}><b>{nightLine.title}</b> {nightLine.quotes[0].text}</p>
            <p className={styles.courtNightRef}>{nightLine.quotes[0].ref}</p>
            <button type="button" className={styles.soft} onClick={toDay}>{COURT_DAY_ACTION}</button>
          </div>}
          {burst && <p key={burst.n} className={styles.burst} data-daily={burst.daily || undefined} aria-hidden>{burst.name}</p>}
          {opening && <Opening mode={opening} current={heroKey} onPick={pickHero}
            onStay={() => { setPicking(false); world.current?.focus() }} />}
          {/* Every answer comes back inside the frame the question was asked in. */}
      {sheet?.kind === 'encounter' && <Encounter key={stop.id} stop={stop} hasClue={finds.includes('clue')}
        asker={asker} onTalk={talked(stop.period, 'host')} onAsk={answeredAsk(stop.period)} whereOf={court ? undefined : whereInStreet}
        onSolved={afterEncounter} onClose={closeSheet}
        onAnswer={ok => { playCue(ok ? 'right' : 'wrong'); track('quest_answer', { period: stop.period, ok: ok ? 'yes' : 'no', kind: 'host' }) }}
        autoRead={voiceOn && hasVoice} quiet={quiet} />}
      {sheet?.kind === 'gate' && <Gate challenge={challenge} stops={stops}
        onSolved={finishStation} onClose={closeSheet}
        onAnswer={ok => { playCue(ok ? 'right' : 'wrong'); track('quest_answer', { period: stop.period, ok: ok ? 'yes' : 'no', kind: 'gate' }) }} />}
      {sheet?.kind === 'find' && <FindCard stop={stop} kind={sheet.find} onClose={closeSheet} />}
      {sheet?.kind === 'local' && stop.locals[sheet.index] &&
        <LocalCard key={stop.locals[sheet.index].id} local={stop.locals[sheet.index]} era={stop.era} period={stop.period} index={sheet.index} onClose={closeSheet} quiet={quiet} autoRead={voiceOn && hasVoice}
          asker={asker} onTalk={talked(stop.period, 'local')} onAsk={answeredAsk(stop.period)} whereOf={court ? undefined : whereInStreet} />}
      {sheet?.kind === 'guest' && guest && <PanelSheet title="אורח היום" onClose={closeSheet}>
        <div className={styles.guestCard}>
          <SpriteArt style={guestStyle(guest)} scale={4} whole className={styles.guestCardArt} />
          <p className={styles.guestCardText}>אורח היום מחכה בתחנה <b dir="ltr">{guest.station + 1}</b>: {stops[guest.station].scene}</p>
          <div className={styles.winRow}>
            <button type="button" className={styles.primary} onClick={() => { setSheet(null); goTo(guest.station) }}>לנסוע לשם ←</button>
            <button type="button" className={styles.soft} onClick={closeSheet}>להישאר כאן</button>
          </div>
        </div>
      </PanelSheet>}
      {sheet?.kind === 'sticker' && (() => {
        const at = stops[sheet.station]
        const person = sheet.local === 'host' ? at : at.locals[sheet.local]
        if (!person) return null
        const back = () => { setAlbumPage(sheet.station); setSheet({ kind: 'journal' }) }
        return <LocalCard key={person.id} asker={asker} onTalk={talked(at.period, sheet.local === 'host' ? 'host' : 'local')} onAsk={answeredAsk(at.period)} whereOf={whereFromAlbum}
          local={{ id: person.id, name: person.name, years: person.years, place: person.place, bio: person.bio, feminine: person.feminine, portrait: person.portrait, talk: person.talk }}
          host={sheet.local === 'host'} era={at.era} period={at.period} index={sheet.local === 'host' ? 0 : sheet.local}
          onClose={back} quiet={quiet} autoRead={voiceOn && hasVoice} />
      })()}
      {sheet?.kind === 'albumFind' && <FindCard stop={stops[sheet.station]} kind={sheet.find}
        onClose={() => { setAlbumPage(sheet.station); setSheet({ kind: 'journal' }) }} />}
      {sheet?.kind === 'court' && <CourtSheet card={sheet.card} night={court?.night === true}
        onNight={toNight} onDay={toDay} onClose={closeSheet} quiet={quiet} autoRead={voiceOn && hasVoice}
        extra={sheet.card === 'steps' && court?.id === 'court' ? { label: AZARA_UP_LABEL, onAction: () => interact('azara:up') }
          : templeAction ? { label: templeAction.label, onAction: () => openTemple(templeAction.place) } : undefined} />}
      {sheet?.kind === 'memory' && <MemoryGame earned={memoryEarned} quiet={quiet} calm={isCalm()}
        onClose={() => setSheet({ kind: 'journal' })}
        onFinish={r => track('quest_memory', { pairs: String(r.pairs) as '4' | '6' | '8', moves: movesBucket(r.moves, r.pairs) })} />}
      {cover && <CourtCover key={cover.to} calm={cover.calm} onSwitch={coverSwitch} onDone={coverDone} />}
      {sheet?.kind === 'hall' && <HallSheet hall={hall} onClose={closeSheet} quiet={quiet} autoRead={voiceOn && hasVoice} />}
      {sheet?.kind === 'journal' && <AlbumSheet stops={stops} album={album} page={albumPage} onPage={setAlbumPage} index={index}
        onMemory={memoryOpen ? () => setSheet({ kind: 'memory' }) : undefined}
        fresh={fresh} onSeen={markSeen} guestKey={guestSticker} streak={streak} calm={quiet === true}
        onOpen={(s: Sticker) => {
          const card = { kind: 'sticker' as const, station: s.station, local: s.kind === 'host' ? 'host' as const : s.local ?? 0 }
          setSheet(card)
          const at = stops[s.station]
          const person = card.local === 'host' ? at : at.locals[card.local]
          if (person) readCard({ kind: 'local', local: { id: person.id, name: person.name, years: person.years, place: person.place, bio: person.bio, feminine: person.feminine, portrait: person.portrait, talk: person.talk } })
        }}
        onOpenFind={(station, find) => { setSheet({ kind: 'albumFind', station, find }); readCard({ kind: 'find', stop: stops[station], find }) }}
        onClose={closeSheet} onJump={goTo}>
        <section className={styles.story} aria-label="התחנה הזאת">
          <ol className={styles.pipline} aria-label={`התקדמות: ${progress.done} מתוך ${stops.length}`}>
            {stops.map((s, i) => <li key={s.id} data-on={i < progress.done || undefined} data-here={i === index || undefined} title={s.era} />)}
          </ol>
          <p className={styles.micro}>{arc.title}</p>
          <p className={styles.arcQuestion}>{arc.question}</p>
          <h3 className={styles.sceneName}>{stop.scene}</h3>
          <ul className={styles.tasks}>
            <li data-on={finds.includes('clue') || undefined}><b>◆</b> רמז לחידה</li>
            <li data-on={finds.includes('lore') || undefined}><b>✦</b> {finds.includes('lore') ? FIELD_NOTES[stop.period].name : 'נקודת עניין'}</li>
            <li data-on={finds.includes('object') || undefined}><b>▧</b> {finds.includes('object') ? OBJECTS[stop.period].title : 'פריט מהתקופה'}</li>
            <li data-on={(finds.includes('find1') && finds.includes('find2')) || undefined}>
              <b>✶</b> מציאות בצד הדרך <span dir="ltr">{[finds.includes('find1'), finds.includes('find2')].filter(Boolean).length}/2</span>
            </li>
            <li data-on={solved || undefined}><b>⌘</b> {gateKind ? 'מפגש ושער הזמן' : 'מפגש עם הדמות'}</li>
            {stop.locals.length > 0 && <li data-on={(metCount === stop.locals.length) || undefined}>
              <b>☗</b> לדבר עם חכמי התקופה <span dir="ltr">{metCount}/{stop.locals.length}</span>
            </li>}
          </ul>
          <p className={styles.share} data-full={(share.percent === 100) || undefined}>
            <span className={styles.shareBar}><span style={{ width: `${share.percent}%` }} /></span>
            <span dir="ltr">{share.percent}%</span> מהתחנה
          </p>
          {tie && <a className={styles.tie} href={tie.href}>
            <span className={styles.tieHead}>{tie.exact ? `${hero.name} פגשה אותה בספר` : `באותה תקופה אצל ${hero.name}`}</span>
            <span className={styles.tieName}>{tie.exact ? '' : `${tie.n}. `}{tie.title}</span>
            <span className={styles.tieWhen}>{tie.when}</span>
          </a>}
          <p className={styles.help}>חצים או WASD להליכה · הקשה על המפה הולכת לשם · Enter פותח · Escape עוצר</p>
        </section>
      </AlbumSheet>}
      {sheet?.kind === 'more' && <PanelSheet title="עוד" onClose={closeSheet} className={styles.moreSheet}>
        <div className={styles.moreGrid}>
          <a className={styles.moreItem} href="/he"><span aria-hidden className={styles.morePic}>🏛</span><span>לאתר אוצר חכמים</span></a>
          <SoundtrackToggle locale="he" withLabel className={styles.moreItem} />
          <button type="button" className={styles.moreItem} aria-pressed={quiet === true}
            title="מצב תנועה מופחתת: ההליכה מיידית והמצלמה אינה גולשת"
            onClick={() => { const next = quiet === true ? false : true; setQuiet(next); saveCalm(next) }}>
            <span aria-hidden className={styles.morePic}>{quiet === true ? '🐢' : '🐇'}</span><span>תנועה מופחתת: {quiet === true ? 'פועלת' : 'כבויה'}</span>
          </button>
          <button type="button" className={styles.moreItem} onClick={() => { setSheet(null); setPicking(true) }}
            title="להחליף בין שאלתי והמגיד לשירה והמספרת">
            <span aria-hidden className={styles.morePic}><SpriteArt style={hero.figure} scale={1} /></span><span>להחליף דמות ({hero.name})</span>
          </button>
          <button type="button" className={styles.moreItem} onClick={() => { setSheet(null); setNumbers(true) }}
            aria-label="שער המספרים: תרגילי חיבור וחיסור">
            <span aria-hidden className={styles.morePic} dir="ltr">+ −</span><span>שער המספרים</span>
          </button>
          <a className={styles.moreItem} href="/he/sages"><span aria-hidden className={styles.morePic}>📚</span><span>כל החכמים במאגר</span></a>
          <button type="button" className={styles.moreItem} disabled={!ready || (!progress.done && !countFinds(progress))}
            onClick={() => { if (window.confirm('לאפס את המסע ולהתחיל מהתחנה הראשונה?')) { record(EMPTY); setPassage(null); setCourt(null); setCover(null); setStreetStart(null); setIndex(0); setSheet(null) } }}
            aria-label="איפוס המסע"><span aria-hidden className={styles.morePic}>↺</span><span>איפוס המסע</span></button>
        </div>
        <p className={styles.foot}>
          העולמות מאוירים לשם המחשה ואינם שחזור של מקום היסטורי. שמות הדמויות, השנים והתקופות לקוחים מכרטיסי אוצר חכמים.
          ההתקדמות נשמרת בדפדפן הזה בלבד.
        </p>
      </PanelSheet>}
          {numbers && <NumberGate onClose={() => setNumbers(false)} />}
          {passage && stops[passage.to] && <GatePassage
            key={passage.to}
            from={stops[passage.from]} to={stops[passage.to]}
            n={passage.to + 1} total={stops.length} calm={passage.calm}
            hero={hero.figure} mate={hero.mate}
            onSwitch={() => setIndex(passage.to)}
            onDone={() => { setPassage(null); requestAnimationFrame(() => world.current?.focus()) }} />}
      </div>

      {/* The dashboard: round picture buttons on parchment, in the station's own
          colours. The d-pad sits here, not over the world. */}
      <div className={styles.dash} dir="ltr" aria-label="לוח המשחק" role="toolbar">
        <PressPad onPress={key => world.current?.press(key)} onRelease={key => world.current?.release(key)} disabled={blocked} />
        <div className={styles.dashKeys} dir="rtl">
          <button type="button" className={styles.act} onClick={action.run} disabled={!ready || blocked}
            aria-label={action.label} title={action.label} aria-keyshortcuts={near ? 'Enter' : undefined} data-act={action.word}>
            <span aria-hidden className={styles.keyPic}>{action.pic}</span>
            <span aria-hidden className={styles.keyWord}>{action.word}</span>
          </button>
          <button type="button" className={styles.key} onClick={openHall} disabled={blocked}
            aria-label={`בית המדרש: ${hall.completed} מתוך ${BUNDLE_ORDER.length} חלקים`} title="בית המדרש: חלקים שנבנים ממה שאספתם ומי שפגשתם">
            <span aria-hidden className={styles.keyPic}>🕯<b dir="ltr" className={styles.keyCount}>{hall.completed}/{BUNDLE_ORDER.length}</b></span>
            <span aria-hidden className={styles.keyWord}>בית</span>
          </button>
          <button type="button" className={styles.key} onClick={() => { setAlbumPage(index); setSheet({ kind: 'journal' }) }} disabled={blocked}
            aria-label={`אלבום המסע: ${album.earned} מדבקות מתוך ${album.total}${fresh.size ? ', יש מדבקה חדשה' : ''}`}>
            <span aria-hidden className={styles.keyPic}>📖<b dir="ltr" className={styles.keyCount}>{album.earned}/{album.total}</b>{fresh.size > 0 && <i className={styles.keyDot} />}</span>
            <span aria-hidden className={styles.keyWord}>אלבום</span>
          </button>
          {hasVoice && <button type="button" className={styles.key} aria-pressed={voiceOn} onClick={toggleVoice} disabled={opening !== null}
            title="הקראה: כל כרטיס שנפתח מוקרא בקול של המכשיר"
            aria-label={voiceOn ? 'הקראה: פעילה. לחצו לכיבוי' : 'הקראה: כבויה. לחצו להפעלה'}>
            <span aria-hidden className={styles.keyPic}>{voiceOn ? '🔊' : '🔈'}</span>
            <span aria-hidden className={styles.keyWord}>הקראה</span>
          </button>}
          <button type="button" className={styles.key} onClick={() => setSheet({ kind: 'more' })} disabled={blocked}
            aria-label="עוד: מוזיקה, תנועה, דמות, איפוס ויציאה לאתר" aria-haspopup="dialog">
            <span aria-hidden className={styles.keyPic}>⋯</span>
            <span aria-hidden className={styles.keyWord}>עוד</span>
          </button>
        </div>
      </div>
    </div>
    {temple && <TempleVisit hero={heroKey ?? 'saltiel'} calm={isCalm()} autoRead={voiceOn && hasVoice}
      initial={temple.place} onClose={closeTemple} onEvent={templeEvent} />}
  </div>
}
