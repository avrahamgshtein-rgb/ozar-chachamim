'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { HEROES, HERO_KEYS, type HeroKey } from './heroes'
import dynamic from 'next/dynamic'

// Only a child who presses the gate pays for it: nothing of the sums is in the page
// until then, and the game's own bundle is unchanged for everyone else.
const NumberGate = dynamic(() => import('./NumberGate'), { ssr: false })
import type { TimeStop } from '@/lib/timeQuest'
import styles from './TimeQuest.module.css'
import mapFile from '../../public/time-quest/maps.json'
import { WorldCanvas, type Marker, type WorldHandle } from './WorldCanvas'
import { decodeMap, type MapFile, type StationMap } from './world'
import { ARCS, arcFor } from './chapters'
import { FIELD_NOTES, OBJECTS } from './fieldNotes'
import { challengeFor, gateKindFor } from './puzzles'
import { track } from '@/lib/analytics'
import { cardKey, questSpeech, type SpeechCard } from './readAloud'
import { speakLines, stopSpeaking, useHebrewVoice } from './voice'
import { Encounter, FindCard, Gate, HallSheet, Journal, LocalCard } from './Panels'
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
type Sheet = null | { kind: 'encounter' } | { kind: 'gate' } | { kind: 'find'; find: FindKind }
  | { kind: 'journal' } | { kind: 'local'; index: number } | { kind: 'hall' }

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
  const map: StationMap = useMemo(() => decodeMap(stop.period, FILE.maps[stop.period]), [stop.period])
  useEffect(() => { setQuiet(loadCalm()); setHeroKey(loadHero()); setVoiceOn(loadVoice()) }, [])
  useEffect(() => () => stopSpeaking(), [])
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

  const record = useCallback((next: Progress) => { setProgress(next); save(next) }, [])

  const collect = useCallback((id: string) => {
    const kind = id as FindKind
    if (!FIND_KINDS.includes(kind)) return
    if (!hasFind(progressRef.current, stop.id, kind)) playCue('find')
    setProgress(current => {
      if (hasFind(current, stop.id, kind)) return current
      const next = withFind(current, stop.id, kind)
      save(next)
      return next
    })
    setStatus(COLLECT_WORD[kind])
  }, [stop.id])

  // Read a card aloud when the visitor has asked for that. Always called from
  // the handler that opens the card (a click, a tap on the prompt button, Enter),
  // not from an effect: iOS lets a page speak only inside a user gesture, and an
  // effect runs after the gesture is over.
  const readCard = useCallback((card: SpeechCard) => {
    if (voiceRef.current) speakLines(cardKey(card), questSpeech(card))
  }, [])

  const interact = useCallback((id: string) => {
    if (id === 'guide') { setSheet({ kind: 'encounter' }); readCard({ kind: 'encounter', stop }); return }
    if (id.startsWith('local:')) {
      const at = Number(id.slice(6))
      setSheet({ kind: 'local', index: at })
      // Spoken to is spoken to: the card opening is the meeting, because that is
      // where the catalogue's own sentence about the person is read.
      const local = stop.locals[at]
      if (local) readCard({ kind: 'local', local })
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
      setProgress(current => { const next = withFind(current, stop.id, kind); save(next); return next })
      setSheet({ kind: 'find', find: kind })
      readCard({ kind: 'find', stop, find: kind })
    }
  }, [stop, readCard, once])

  const markers: Marker[] = useMemo(() => ([
    { id: 'clue', kind: 'clue' as const, at: map.poi.clue, label: 'רמז לחידה' },
    { id: 'lore', kind: 'lore' as const, at: map.poi.lore, label: FIELD_NOTES[stop.period].name },
    { id: 'object', kind: 'object' as const, at: map.poi.object, label: OBJECTS[stop.period].title },
    { id: 'find1', kind: 'find' as const, at: map.poi.find1, label: 'מציאה בצד הדרך' },
    { id: 'find2', kind: 'find' as const, at: map.poi.find2, label: 'מציאה נוספת' },
  ]).map(marker => ({ ...marker, taken: finds.includes(marker.id as FindKind) })), [map, stop.period, finds])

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

  return <div className={styles.quest} dir="rtl" lang="he" data-calm={quiet === true || undefined}>
    <div className={styles.wrap}>
      <div className={styles.bar}>
        <span className={styles.brand}>שערי <em>הזמן</em></span>
        <ol className={styles.pipline} aria-label={`התקדמות: ${progress.done} מתוך ${stops.length}`}>
          {stops.map((s, i) => <li key={s.id} data-on={i < progress.done || undefined} data-here={i === index || undefined} title={s.era} />)}
        </ol>
        <button type="button" className={styles.soft} onClick={openHall} aria-label={`בית המדרש: ${hall.completed} מתוך ${BUNDLE_ORDER.length} חלקים`}
          title="בית המדרש: חלקים שנבנים ממה שאספתם ומי שפגשתם"><span aria-hidden>🕯</span><span className={styles.wide}> בית המדרש</span> <b dir="ltr">{hall.completed}/{BUNDLE_ORDER.length}</b></button>
        <button type="button" className={styles.soft} onClick={() => setSheet({ kind: 'journal' })}>יומן <b dir="ltr">{countFinds(progress)}</b></button>
        <button type="button" className={styles.soft} aria-pressed={quiet === true}
          title="מצב תנועה מופחתת: ההליכה מיידית והמצלמה אינה גולשת"
          onClick={() => { const next = quiet === true ? false : true; setQuiet(next); saveCalm(next) }}>
          {quiet === true ? '●' : '○'}<span className={styles.narrow}> תנועה</span><span className={styles.wide}> מופחתת</span>
        </button>
        {hasVoice && <button type="button" className={styles.soft} aria-pressed={voiceOn}
          title="הקראה: כל כרטיס שנפתח מוקרא בקול של המכשיר"
          aria-label={voiceOn ? 'הקראה: פעילה. לחצו לכיבוי' : 'הקראה: כבויה. לחצו להפעלה'}
          onClick={() => {
            const next = !voiceOn
            setVoiceOn(next); saveVoice(next)
            if (!next) stopSpeaking()
            track('quest_voice', { state: next ? 'on' : 'off' })
          }}>
          {voiceOn ? '●' : '○'}<span> הקראה</span>
        </button>}
        <button type="button" className={styles.soft} onClick={() => setPicking(true)}
          title="להחליף בין שאלתי והמגיד לשירה והמספרת">{hero.name}<span className={styles.wide}> ו{hero.companion}</span></button>
        <button type="button" className={styles.soft} onClick={() => setNumbers(true)}
          title="שער המספרים: תרגילי חיבור וחיסור בלי מילים"
          aria-label="שער המספרים: תרגילי חיבור וחיסור"><b dir="ltr">+ −</b></button>
        <button type="button" className={styles.soft} disabled={!ready || (!progress.done && !countFinds(progress))}
          onClick={() => { if (window.confirm('לאפס את המסע ולהתחיל מהתחנה הראשונה?')) { record(EMPTY); setPassage(null); setIndex(0) } }} aria-label="איפוס המסע"><span className={styles.narrow}>איפוס</span><span className={styles.sign} aria-hidden="true">↺</span></button>
      </div>

      <div className={styles.console}>
        <div className={styles.stageWrap}>
          <WorldCanvas
            handle={world}
            key={stop.period}
            map={map}
            nextArt={nextArt}
            quiet={quiet ?? undefined}
            period={stop.period}
            guideName={stop.name}
            guideHint={stop.scene}
            hero={hero.figure}
            mate={hero.mate}
            markers={markers}
            frozen={sheet !== null || passage !== null}
            onCollect={collect}
            locals={stop.locals}
            onInteract={interact}
            met={metHere}
            guideFeminine={stop.feminine}
            onNearChange={setNear}
            onStatus={setStatus}
          />
          <div className={styles.hudTop}>
            <span className={styles.chip}><b dir="ltr">{String(index + 1).padStart(2, '0')}</b> {stop.scene}</span>
            <span className={styles.chipSoft}>{stop.era}</span>
          </div>
          <p className={styles.objective}><span aria-hidden>❯</span> {objective}</p>
          {near && <div className={styles.prompt}>
            <button type="button" className={styles.primary} onClick={() => interact(near.id)}>
              {near.kind === 'guide' || near.kind === 'local' ? `לדבר עם ${near.label}` : `לבחון: ${near.label}`}
            </button>
            <span className={styles.promptKey} aria-hidden>Enter</span>
          </div>}
          <p className={styles.live} role="status" aria-live="polite">{status}</p>
          {(heroKey === null && ready) || picking ? <div className={styles.choose} role="dialog" aria-modal="false" aria-label="בחירת דמות">
            <p className={styles.chooseTitle}>במי לצאת לדרך?</p>
            <div className={styles.chooseRow}>
              {HERO_KEYS.map(key => {
                const h = HEROES[key]
                return <button type="button" key={key} className={styles.chooseCard} data-on={key === heroKey || undefined}
                  onClick={() => { setHeroKey(key); saveHero(key); setPicking(false) }}>
                  <span className={styles.chooseName}>{h.name} <em>ו{h.companion}</em></span>
                  <span className={styles.chooseText}>{h.blurb}</span>
                  <span className={styles.chooseBook}>מתוך «{h.book}»</span>
                </button>
              })}
            </div>
            {picking && <button type="button" className={styles.soft} onClick={() => setPicking(false)}>להישאר עם {hero.name}</button>}
          </div> : null}
          {/* Every answer comes back inside the frame the question was asked in.
              These used to open over the whole page, which is what made the game
              read as a web page with a canvas in it rather than as a place. */}
      {sheet?.kind === 'encounter' && <Encounter stop={stop} hasClue={finds.includes('clue')}
        onSolved={afterEncounter} onClose={() => { setSheet(null); world.current?.focus() }}
        onAnswer={ok => { playCue(ok ? 'right' : 'wrong'); track('quest_answer', { period: stop.period, ok: ok ? 'yes' : 'no', kind: 'host' }) }}
        autoRead={voiceOn && hasVoice} quiet={quiet} />}
      {sheet?.kind === 'gate' && <Gate challenge={challenge} stops={stops}
        onSolved={finishStation} onClose={() => { setSheet(null); world.current?.focus() }}
        onAnswer={ok => { playCue(ok ? 'right' : 'wrong'); track('quest_answer', { period: stop.period, ok: ok ? 'yes' : 'no', kind: 'gate' }) }} />}
      {sheet?.kind === 'find' && <FindCard stop={stop} kind={sheet.find}
        onClose={() => { setSheet(null); world.current?.focus() }} />}
      {sheet?.kind === 'local' && stop.locals[sheet.index] &&
        <LocalCard local={stop.locals[sheet.index]} era={stop.era} period={stop.period} index={sheet.index} onClose={() => setSheet(null)} quiet={quiet} autoRead={voiceOn && hasVoice} />}
      {sheet?.kind === 'hall' && <HallSheet hall={hall} onClose={() => { setSheet(null); world.current?.focus() }} quiet={quiet} autoRead={voiceOn && hasVoice} />}
      {sheet?.kind === 'journal' && <Journal stops={stops} progress={progress} index={index}
        onClose={() => setSheet(null)} onJump={goTo} />}
          {numbers && <NumberGate onClose={() => setNumbers(false)} />}
          {passage && stops[passage.to] && <GatePassage
            key={passage.to}
            from={stops[passage.from]} to={stops[passage.to]}
            n={passage.to + 1} total={stops.length} calm={passage.calm}
            onSwitch={() => setIndex(passage.to)}
            onDone={() => { setPassage(null); requestAnimationFrame(() => world.current?.focus()) }} />}
        </div>

        <aside className={styles.side}>
          <p className={styles.micro}>{arc.title}</p>
          <p className={styles.arcQuestion}>{arc.question}</p>
          <h2 className={styles.sceneName}>{stop.scene}</h2>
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
          <div className={styles.sideActions}>
            <button type="button" className={styles.primary} onClick={() => world.current?.walkTo(map.poi.guide, () => interact('guide'))}>
              אל המפגש ←
            </button>
            {solved && <button type="button" className={styles.primary} onClick={finishStation}>
              {index === stops.length - 1 ? 'לסיום המסע' : 'לתחנה הבאה ←'}
            </button>}
          </div>
          {tie && <a className={styles.tie} href={tie.href}>
            <span className={styles.tieHead}>{tie.exact ? `${hero.name} פגשה אותה בספר` : `באותה תקופה אצל ${hero.name}`}</span>
            <span className={styles.tieName}>{tie.exact ? '' : `${tie.n}. `}{tie.title}</span>
            <span className={styles.tieWhen}>{tie.when}</span>
          </a>}
          <p className={styles.help}>חצים או WASD להליכה · הקשה על המפה הולכת לשם · Enter פותח · Escape עוצר</p>
        </aside>
      </div>

      <nav className={styles.timeline} aria-label="תחנות המסע">
        {ARCS.map(group => <section key={group.key} data-active={arc.key === group.key || undefined}>
          <h3>{group.title}</h3>
          <ol>{stops.map((s, i) => group.periods.includes(s.period) && <li key={s.id}>
            <button type="button" aria-current={i === index ? 'step' : undefined} disabled={!ready || i > progress.done} onClick={() => goTo(i)}>
              <b dir="ltr">{String(i + 1).padStart(2, '0')}</b> {s.era}
              {i < progress.done && (() => {
                // A station that is only open shows a tick; one whose century
                // was walked through shows how much of it was really done, so
                // the timeline says where there is still somebody to talk to.
                const was = stationShare(progress, s.id, s.locals.map(l => l.id), true)
                return was.percent === 100
                  ? <span aria-label="הושלם במלואה"> ✓</span>
                  : <span aria-label={`${was.percent} אחוז מהתחנה`} dir="ltr"> {was.percent}%</span>
              })()}
            </button>
          </li>)}</ol>
        </section>)}
      </nav>

      <footer className={styles.foot}>
        העולמות מאוירים לשם המחשה ואינם שחזור של מקום היסטורי. שמות הדמויות, השנים והתקופות לקוחים מכרטיסי אוצר חכמים.
        ההתקדמות נשמרת בדפדפן הזה בלבד. <a className={styles.source} href="/he/sages">לכל כרטיסי החכמים ←</a>
      </footer>
    </div>

  </div>
}
