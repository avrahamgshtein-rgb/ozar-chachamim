'use client'

/**
 * One window into one place of the Temple: the 3D picture (engine.ts), the DOM
 * names over it, the cards, the service player and the questions.
 *
 * The labels move every frame of a glide, so they are not React state: each
 * button is rendered once for the scene and placed by writing its style.
 * The voice speaks only from a click and is stopped on the closing paths, never
 * from an effect cleanup (development's double mount would cancel it).
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Sheet } from '../Panels'
import type { CourtCard } from '../courtCards'
import { HEROES, type HeroKey } from '../heroes'
import { questSpeech, type SpeechCard } from '../readAloud'
import { playCue } from '../sfx'
import { speakLines, stopSpeaking, useHebrewVoice, useSpeakingKey } from '../voice'
import { createTempleEngine } from './engine'
import { labelHidden, placeLabels, templeBadge, withGuide } from './templeProgress'
import type { LabelSpot, Service, TempleCard, TempleEngine, TempleScene, TempleSceneId, Thing } from './types'
import gameCss from '../TimeQuest.module.css'
import css from './Temple.module.css'

/** A temple card read by the game's voice as a court card is (the same shape); the id is made unlike any court's. */
function speechOf(id: string, card: Omit<TempleCard, 'id'>): SpeechCard {
  return { kind: 'court', card: { ...card, id: `temple:${id}` } as unknown as CourtCard }
}

/** Say a card from the click that opens it. */
function say(id: string, card: Omit<TempleCard, 'id'>, autoRead: boolean) {
  stopSpeaking()
  if (autoRead) speakLines(`court:temple:${id}`, questSpeech(speechOf(id, card)))
}

export function speakEntry(scene: TempleScene, hero: HeroKey, autoRead: boolean) {
  say(`${scene.id}:${scene.entry.id}`, withGuide(scene.entry, HEROES[hero].companion), autoRead)
}

function Quotes({ quotes }: { quotes: TempleCard['quotes'] }) {
  return <>{quotes.map((q, i) => <figure key={i} className={gameCss.courtQuote}>
    <blockquote className={gameCss.speech}>{q.text}</blockquote>
    <figcaption className={gameCss.courtRef}>{q.ref}</figcaption>
  </figure>)}</>
}

// ---------- the questions ----------

function questionCard(scene: TempleScene, i: number, answered: boolean): Omit<TempleCard, 'id'> {
  const q = scene.quiz[i]
  return {
    title: q.q,
    lead: q.options.map((o, n) => `תשובה ${n + 1}: ${o}.`).join(' '),
    quotes: answered ? [q.quote] : [],
  }
}

function Quiz({ scene, autoRead, calm, onDone, onClose }: {
  scene: TempleScene; autoRead: boolean; calm: boolean
  onDone: (right: number) => void; onClose: () => void
}) {
  const [i, setI] = useState(0)
  const [chosen, setChosen] = useState<number | null>(null)
  const [right, setRight] = useState(0)
  const n = scene.quiz.length
  const q = scene.quiz[i]
  const over = i >= n

  const choose = (option: number) => {
    if (chosen !== null) return
    setChosen(option)
    const ok = option === q.answer
    if (ok) setRight(right + 1)
    playCue(ok ? 'right' : 'wrong')
    say(`${scene.id}:quiz:${i}:answer`, { title: ok ? 'נכון' : 'לא בדיוק', quotes: [q.quote] }, autoRead)
  }
  const next = () => {
    setChosen(null)
    setI(i + 1)
    if (i + 1 < n) say(`${scene.id}:quiz:${i + 1}`, questionCard(scene, i + 1, false), autoRead)
    else { stopSpeaking(); onDone(right) }
  }
  const again = () => {
    setI(0); setRight(0); setChosen(null)
    say(`${scene.id}:quiz:0`, questionCard(scene, 0, false), autoRead)
  }

  return <Sheet title={`שאלות: ${scene.title}`} badge={over ? undefined : `${i + 1} מתוך ${n}`} onClose={onClose} quiet={calm} autoRead={autoRead}
    speech={over ? undefined : speechOf(`${scene.id}:quiz:${i}`, questionCard(scene, i, chosen !== null))}>
    {over ? <>
      <p className={css.result} role="status">ענית נכון על {right} מתוך {n}</p>
      {right === n && <p className={css.star} role="img" aria-label="כוכב">⭐</p>}
      <div className={css.actions}>
        <button type="button" className={gameCss.soft} onClick={again}>עוד פעם</button>
        <button type="button" className={gameCss.primary} onClick={onClose}>חזרה</button>
      </div>
    </> : <>
      <h3 className={css.question}>{q.q}</h3>
      <div className={gameCss.answers}>
        {q.options.map((option, o) => <button key={`${i}:${o}`} type="button" disabled={chosen !== null}
          data-result={chosen === null ? undefined : o === q.answer ? 'correct' : o === chosen ? 'retry' : undefined}
          onClick={() => choose(o)}>{option}</button>)}
      </div>
      {chosen !== null && <>
        <p className={gameCss.feedback} role="status">{chosen === q.answer ? 'נכון!' : 'לא בדיוק. כך כתוב:'}</p>
        <Quotes quotes={[q.quote]} />
        <div className={css.actions}><button type="button" className={gameCss.primary} onClick={next}>הבא</button></div>
      </>}
    </>}
  </Sheet>
}

// ---------- the window ----------

type Open =
  | { k: 'card'; card: TempleCard }
  | { k: 'list' }
  | { k: 'services' }
  | { k: 'quiz' }

interface Play { service: Service; i: number; done: boolean }

const HINT_MS = 6000

export function TempleWindow({ scene, hero, calm, autoRead, first, onMap, onGo, onWatched, onQuizDone, onService, onQuiz }: {
  scene: TempleScene; hero: HeroKey; calm: boolean; autoRead: boolean
  /** The first visit: the entry card is open on arrival. */
  first: boolean
  onMap: () => void
  /** A card's button leads to another window. */
  onGo: (place: TempleSceneId) => void
  onWatched: (service: string) => void
  onQuizDone: (right: number) => void
  onService: () => void
  onQuiz: () => void
}) {
  const companion = HEROES[hero].companion
  const [status, setStatus] = useState<'loading' | 'ready' | 'fail'>('loading')
  const [open, setOpen] = useState<Open | null>(() => first ? { k: 'card', card: scene.entry } : null)
  const [play, setPlay] = useState<Play | null>(null)
  const [hint, setHint] = useState(false)
  const [standId, setStandId] = useState(scene.start)
  const hasVoice = useHebrewVoice()
  const speakingKey = useSpeakingKey()

  const root = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const topBar = useRef<HTMLDivElement>(null)
  const bottom = useRef<HTMLDivElement>(null)
  const engine = useRef<TempleEngine | null>(null)
  const labels = useRef(new Map<string, HTMLButtonElement>())
  const spots = useRef<LabelSpot[]>([])
  const standNow = useRef(scene.start)
  const playingNow = useRef(false)
  const opener = useRef<HTMLElement | null>(null)
  const run = useRef(0)
  const calmNow = useRef(calm)
  calmNow.current = calm

  const place = useCallback(() => {
    const stage = canvas.current
    if (!stage) return
    const box = stage.getBoundingClientRect()
    const sizes = (spot: LabelSpot) => {
      const el = labels.current.get(`${spot.kind}:${spot.id}`)
      return { w: el?.offsetWidth || 56, h: el?.offsetHeight || 56 }
    }
    // A name is left out when its thing cannot be seen, and a view from above or through a wall needs no rings.
    const here = standNow.current
    const viewing = Boolean(scene.stands.find(s => s.id === here)?.lift)
    const shown = spots.current.map(spot => {
      const thing = spot.kind === 'thing' ? scene.things.find(t => t.id === spot.id) : undefined
      return (thing && labelHidden(scene, here, thing.at)) || (spot.kind === 'stand' && (viewing || playingNow.current)) ? { ...spot, visible: false } : spot
    })
    const placed = placeLabels(shown, sizes, {
      width: box.width,
      top: topBar.current ? topBar.current.getBoundingClientRect().bottom - box.top + 4 : 0,
      bottom: bottom.current ? bottom.current.getBoundingClientRect().top - box.top - 4 : box.height,
    })
    for (const [key, el] of labels.current) {
      const at = placed.get(key)
      el.style.visibility = at ? 'visible' : 'hidden'
      if (at) el.style.transform = `translate(${at.x}px, ${at.y}px) translate(-50%, -50%)`
    }
  }, [scene])

  // While a service plays, the rings on the floor are put away so that nothing lies on the work.
  useEffect(() => { playingNow.current = Boolean(play); place() }, [play, place])

  // The engine lives as long as the window (the window is keyed by its scene,
  // so a new place is a new canvas). Torn down before the awaits end, nothing
  // is made; torn down during the last one, what was made is freed.
  useEffect(() => {
    let gone = false
    let made: TempleEngine | null = null
    void (async () => {
      try {
        const THREE = await import('three')
        if (gone || !canvas.current) return
        made = await createTempleEngine(THREE, {
          canvas: canvas.current, scene, calm: calmNow.current,
          onLabels: next => { if (!gone) { spots.current = next; place() } },
          onStand: id => { if (!gone) { standNow.current = id; setStandId(id); place() } },
        })
        if (gone) { made.dispose(); return }
        engine.current = made
        made.setCalm(calmNow.current)
        setStatus('ready')
      } catch (error) {
        if (!(error instanceof Error && error.message === 'no-webgl')) console.warn(error)
        if (!gone) setStatus('fail')
      }
    })()
    return () => {
      gone = true
      run.current++
      if (engine.current === made) engine.current = null
      made?.dispose()
    }
  }, [scene, place])

  useEffect(() => { engine.current?.setCalm(calm) }, [calm])

  // What stands at the bottom changes with the player, and the bars with the screen.
  useEffect(() => {
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [place, play, open, status])

  // The hint shows once the picture is there and nothing covers it.
  const hinted = useRef(false)
  useEffect(() => {
    if (status !== 'ready' || open || play || hinted.current) return
    setHint(true)
    const timer = window.setTimeout(() => { hinted.current = true; setHint(false) }, HINT_MS)
    return () => window.clearTimeout(timer)
  }, [status, open, play])

  // ----- opening and closing -----

  const show = (next: Open) => {
    if (!open) opener.current = document.activeElement as HTMLElement | null
    setOpen(next)
  }
  const shut = () => {
    stopSpeaking()
    setOpen(null)
    const back = opener.current
    window.setTimeout(() => {
      if (back && back.isConnected && back !== document.body) back.focus()
      else root.current?.focus()
    }, 0)
  }
  const showCard = (card: TempleCard) => {
    show({ k: 'card', card })
    say(`${scene.id}:${card.id}`, withGuide(card, companion), autoRead)
  }
  const showThing = (thing: Thing, walk: boolean) => {
    const e = engine.current
    if (e) {
      if (walk && thing.stand && thing.stand !== e.currentStand()) void e.goTo(thing.stand).then(() => e.lookAt(thing.at))
      else void e.lookAt(thing.at)
    }
    const card = scene.cards[thing.card]
    if (card) showCard(card)
  }
  const showQuiz = () => {
    show({ k: 'quiz' })
    onQuiz()
    say(`${scene.id}:quiz:0`, questionCard(scene, 0, false), autoRead)
  }

  // ----- the service -----

  const stepCard = (service: Service, i: number): Omit<TempleCard, 'id'> => ({ title: service.steps[i].title, quotes: [service.steps[i].quote] })
  const stepId = (service: Service, i: number) => `${scene.id}:step:${service.id}:${service.steps[i].id}`

  const finished = (service: Service, i: number) => {
    setPlay({ service, i, done: true })
    if (i === service.steps.length - 1) onWatched(service.id)
  }

  /** Step `i` from the state before it: walk there, turn, play. A newer press drops the older one. */
  const playFrom = async (service: Service, i: number) => {
    const token = ++run.current
    const e = engine.current
    const step = service.steps[i]
    setPlay({ service, i, done: false })
    say(stepId(service, i), stepCard(service, i), autoRead)
    if (!e) return
    e.setServiceState(service, i - 1)
    if (step.stand && step.stand !== e.currentStand()) await e.goTo(step.stand)
    if (token !== run.current) return
    await e.lookAt(step.look)
    if (token !== run.current) return
    await e.playStep(service, i)
    if (token !== run.current) return
    finished(service, i)
  }

  const startService = (service: Service) => {
    setOpen(null)
    onService()
    engine.current?.setServiceState(service, -1)
    void playFrom(service, 0)
  }

  /** Back one step: its end is set at once, nothing is played again. */
  const previous = () => {
    if (!play || play.i === 0) return
    const { service } = play
    const i = play.i - 1
    run.current++
    const e = engine.current
    const step = service.steps[i]
    say(stepId(service, i), stepCard(service, i), autoRead)
    setPlay({ service, i, done: true })
    if (!e) return
    e.setServiceState(service, i)
    void (async () => {
      if (step.stand && step.stand !== e.currentStand()) await e.goTo(step.stand)
      await e.lookAt(step.look)
    })()
  }

  const endService = () => {
    run.current++
    stopSpeaking()
    engine.current?.setServiceState(null, -1)
    setPlay(null)
    window.setTimeout(() => { if (!sheetOpen.current) root.current?.focus() }, 0)
  }

  const leave = () => { run.current++; stopSpeaking(); onMap() }

  // Escape closes the top thing: a sheet closes itself (Sheet listens on the
  // document); otherwise the player, and then the window.
  const escape = useRef(() => {})
  escape.current = () => { if (play) endService(); else leave() }
  const sheetOpen = useRef(false)
  sheetOpen.current = open !== null
  useEffect(() => {
    // A card open on arrival has taken the focus already; leave it there.
    if (!sheetOpen.current) root.current?.focus()
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || sheetOpen.current) return
      event.stopPropagation()
      escape.current()
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [])

  const keep = (key: string) => (el: HTMLButtonElement | null) => {
    if (el) labels.current.set(key, el)
    else labels.current.delete(key)
  }

  const step = play ? play.service.steps[play.i] : null
  const stepKey = play ? `court:temple:${stepId(play.service, play.i)}` : null
  const last = play ? play.i === play.service.steps.length - 1 : false
  const card = open?.k === 'card' ? withGuide(open.card, companion) : null

  return <div className={css.window} ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-label={scene.title}>
    <canvas ref={canvas} className={css.canvas} tabIndex={0} hidden={status === 'fail'}
      aria-label={`תמונה תלת־ממדית (איור): ${scene.title}. גוררים או לוחצים על החיצים כדי להביט סביב.`} />

    {status !== 'fail' && <div className={css.labels}>
      {scene.stands.map(stand => <button key={`stand:${stand.id}`} type="button" ref={keep(`stand:${stand.id}`)} className={css.stand}
        style={{ visibility: 'hidden' }}
        aria-label={scene.access === 'walk' ? `ללכת אל ${stand.label}` : `להביט מ${stand.label}`}
        title={stand.label}
        onClick={() => { void engine.current?.goTo(stand.id) }}><span aria-hidden>👣</span></button>)}
      {/* While a service plays, the names step aside: the eyes follow the priests. */}
      {!play && scene.things.map(thing => <button key={`thing:${thing.id}`} type="button" ref={keep(`thing:${thing.id}`)} className={css.pill}
        style={{ visibility: 'hidden' }} onClick={() => showThing(thing, false)}>{thing.label}</button>)}
    </div>}

    <div className={css.top} ref={topBar}>
      <button type="button" className={css.btn} onClick={leave}>מפה</button>
      <div className={css.heading}>
        <h1>{scene.title}</h1>
        <span className={css.chip}>מבעד לעיניים של {HEROES[hero].name}</span>
      </div>
    </div>

    {status === 'loading' && <p className={css.loading} role="status">פותחים את החלון…</p>}
    {hint && !open && !play && <p className={css.hint} role="status">גוררים כדי להביט סביב · נוגעים בעיגול כדי להתקדם</p>}

    {status === 'fail' && <div className={css.flat}>
      <h2>המכשיר הזה לא מציג תלת־ממד</h2>
      <p>כל מה שיש כאן אפשר לקרוא:</p>
      <div className={css.flatList}>
        <button type="button" className={css.btn} onClick={() => showCard(scene.entry)}>על המקום</button>
        {scene.things.map(thing => <button key={thing.id} type="button" className={css.btn} onClick={() => showThing(thing, false)}>{thing.label}</button>)}
      </div>
      {scene.services.map(service => <details key={service.id} className={css.details} onToggle={e => { if (e.currentTarget.open) onService() }}>
        <summary>{service.title}</summary>
        <ol>{service.steps.map(s => <li key={s.id}>
          <strong>{s.title}</strong>
          <q>{s.quote.text}</q>
          <small>{s.quote.ref}</small>
        </li>)}</ol>
      </details>)}
      {scene.quiz.length > 0 && <button type="button" className={css.btnGold} onClick={showQuiz}>שאלות</button>}
    </div>}

    {status !== 'fail' && !play && <div className={css.bar} ref={bottom}>
      {/* Every place to stand, always in reach: the rings in the picture show only what is in front of the eyes. */}
      {scene.stands.length > 1 && <div className={css.places} role="group" aria-label={scene.access === 'walk' ? 'לאן הולכים' : 'מאיפה מביטים'}>
        <span className={css.placesLabel} aria-hidden>{scene.access === 'walk' ? 'ללכת אל:' : 'להביט מ:'}</span>
        {scene.stands.map(stand => <button key={stand.id} type="button" className={css.place} data-stand={stand.id}
          aria-pressed={stand.id === standId} disabled={status !== 'ready'}
          onClick={() => { void engine.current?.goTo(stand.id) }}>{stand.label}</button>)}
      </div>}
      <div className={css.barRow}>
        <button type="button" className={css.btn} onClick={() => show({ k: 'list' })}>מה יש כאן</button>
        {scene.services.length > 0 && <button type="button" className={css.btnGold} disabled={status !== 'ready'}
          onClick={() => scene.services.length === 1 ? startService(scene.services[0]) : show({ k: 'services' })}>לראות את העבודה</button>}
        {scene.quiz.length > 0 && <button type="button" className={css.btn} onClick={showQuiz}>שאלות</button>}
      </div>
    </div>}

    {status !== 'fail' && play && step && stepKey && <div className={css.player} ref={bottom} role="region" aria-label={play.service.title}>
      <div className={css.playerText}>
        <p className={css.count}>שלב {play.i + 1} מתוך {play.service.steps.length}</p>
        <h2>{step.title}</h2>
        <q>{step.quote.text}</q>
        <p className={css.ref}>{step.quote.ref}</p>
        {last && play.done && <>
          <p className={css.done} role="status">ראיתם את כל הסדר</p>
          {scene.quiz.length > 0 && <button type="button" className={css.btnGold} onClick={() => { endService(); showQuiz() }}>לשאלות</button>}
        </>}
      </div>
      <div className={css.playerButtons}>
        <button type="button" className={css.btn} disabled={play.i === 0} onClick={previous}>הקודם</button>
        <button type="button" className={css.btnGold} disabled={last} onClick={() => { void playFrom(play.service, play.i + 1) }}>הבא</button>
        {hasVoice && <button type="button" className={css.btn} aria-pressed={speakingKey === stepKey}
          aria-label={speakingKey === stepKey ? 'עצירת ההקראה' : 'הקראת השלב בקול'}
          onClick={() => {
            if (speakingKey === stepKey) stopSpeaking(stepKey)
            else speakLines(stepKey, questSpeech(speechOf(stepId(play.service, play.i), stepCard(play.service, play.i))))
          }}><span aria-hidden>{speakingKey === stepKey ? '⏹' : '🔊'}</span></button>}
        <button type="button" className={css.btn} onClick={endService}>סיום</button>
      </div>
    </div>}

    {card && <Sheet key={card.id} title={card.title} badge={templeBadge(card.quotes.map(q => q.ref))} onClose={shut} quiet={calm} autoRead={autoRead}
      speech={speechOf(`${scene.id}:${card.id}`, card)}>
      {card.lead && <p className={gameCss.courtLead}>{card.lead}</p>}
      <Quotes quotes={card.quotes} />
      {card.go && <div className={css.actions}>
        <button type="button" className={gameCss.primary} onClick={() => { run.current++; stopSpeaking(); onGo(card.go!.place) }}>{card.go.label}</button>
      </div>}
    </Sheet>}

    {open?.k === 'list' && <Sheet title="מה יש כאן" onClose={shut} quiet={calm}>
      <div className={css.choices}>
        <button type="button" className={gameCss.soft} onClick={() => showCard(scene.entry)}>על המקום: {scene.entry.title}</button>
        {scene.things.map(thing => <button key={thing.id} type="button" className={gameCss.soft} onClick={() => showThing(thing, true)}>{thing.label}</button>)}
      </div>
    </Sheet>}

    {open?.k === 'services' && <Sheet title="לראות את העבודה" onClose={shut} quiet={calm}>
      <div className={css.choices}>
        {scene.services.map(service => <button key={service.id} type="button" className={gameCss.primary} onClick={() => startService(service)}>{service.title}</button>)}
      </div>
    </Sheet>}

    {open?.k === 'quiz' && <Quiz scene={scene} autoRead={autoRead} calm={calm} onDone={onQuizDone} onClose={shut} />}
  </div>
}
