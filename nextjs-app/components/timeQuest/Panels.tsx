'use client'

import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { Period } from '@/lib/types'
import type { QuestLocal, TimeStop } from '@/lib/timeQuest'
import { ERA_COLORS } from '@/lib/types'
import { CharacterPicture } from './CharacterPicture'
import { pictureFor, type Picture } from './dialogue'
import { hostStyle, localStyle } from './locals'
import styles from './TimeQuest.module.css'
import { FIELD_NOTES, OBJECTS } from './fieldNotes'
import { CHALLENGE_LABEL, explain, orderMatches, sourceOf, type Challenge } from './puzzles'
import { type FindKind } from './progress'
import { cardKey, questSpeech, type SpeechCard } from './readAloud'
import { HallCanvas } from './HallCanvas'
import { BUNDLE_ORDER, type HallState } from './hallTypes'
import { speakLines, stopSpeaking, useHebrewVoice, useSpeakingKey } from './voice'
import { celebrateDelay, tapWhileTyping, typingAllowed, typingPlan, writtenPart } from './typewriter'
import { askFeedback, askMeLabel, askQuestion, askerLine, hostWarmups, openAsks, topicQuestion } from './talk'
import type { CharacterTalk, TalkAsk, TalkAskKind, TalkPerson, TalkTopicId } from './talkTypes'

/** What the window tells the lines written inside it: whether to type, and who finishes them. */
const TypingContext = createContext<{ enabled: boolean; active: { current: (() => void) | null } }>({ enabled: false, active: { current: null } })

/** The device's own reduced-motion setting, read when the window opens and followed after. */
function useSystemReduced(): boolean {
  const [reduced, setReduced] = useState(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => setReduced(query.matches)
    query.addEventListener('change', sync)
    return () => query.removeEventListener('change', sync)
  }, [])
  return reduced
}

/**
 * What a character says, written letter by letter (typewriter.ts has the pace).
 * The whole text is in the DOM from the first moment: a visually hidden copy is
 * what a screen reader reads, and the letters that show are aria-hidden, so
 * nothing is announced letter by letter (it is not a live region either). Once
 * finished it is plain text. One timer, cleared on finish, skip and close.
 */
function Typed({ text }: { text: string }) {
  const { enabled, active } = useContext(TypingContext)
  const plan = useMemo(() => typingPlan(text), [text])
  const total = plan.length
  const [count, setCount] = useState(() => enabled ? 0 : total)
  const typing = enabled && count < total
  useEffect(() => {
    // Voice or calm took over (or never off): the whole line, at once.
    if (!enabled) { setCount(total); return }
    if (count >= total) return
    const id = setTimeout(() => setCount(c => c + 1), plan[count])
    return () => clearTimeout(id)
  }, [enabled, count, total, plan])
  useEffect(() => {
    if (!typing) return
    const skip = () => setCount(total)
    active.current = skip
    return () => { if (active.current === skip) active.current = null }
  }, [typing, total, active])
  if (!typing) return <span data-typed="done">{text}</span>
  const { written, rest } = writtenPart(text, count)
  return <span data-typed="typing">
    <span className={styles.srOnly}>{text}</span>
    <span aria-hidden>{written}</span><span aria-hidden className={styles.untyped}>{rest}</span>
  </span>
}

const FIND_TITLE: Record<FindKind, string> = {
  clue: 'רמז לחידה', lore: 'נקודת עניין', object: 'פריט מהתקופה', find1: 'מציאה בצד הדרך', find2: 'מציאה נוספת',
}

/**
 * A window inside the world: closed with Escape, and focus comes back where it
 * was. It is drawn inside the stage, not over the page, so that an answer comes
 * back in the same frame the question was asked in — see the note on the round
 * in TIME_QUEST_ITERATIONS.md. The page itself is never dimmed and never
 * locked, which is why there is no scroll lock here.
 */
export function Sheet({ title, badge, onClose, children, wide, dialogue, speech, quiet, autoRead, className }: { title: string; badge?: string; onClose: () => void; children: React.ReactNode; wide?: boolean; className?: string; dialogue?: { picture: Picture; accent: string; meta: React.ReactNode; foot?: React.ReactNode; react?: { ok: boolean; n: number } | null }; speech?: SpeechCard; quiet?: boolean | null; autoRead?: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  const key = speech ? cardKey(speech) : null
  const hasVoice = useHebrewVoice()
  const speaking = useSpeakingKey() === key && key !== null
  const systemReduced = useSystemReduced()
  // Lines are written only when nothing says otherwise: not under either
  // reduced-motion switch, and not while the voice leads (the read-aloud toggle
  // or this card's own 🔊): a child following the voice must not chase letters.
  const active = useRef<(() => void) | null>(null)
  const typing = useMemo(() => ({ enabled: Boolean(dialogue) && typingAllowed({ systemReduced, quiet, voice: Boolean(autoRead) || speaking }), active }), [Boolean(dialogue), systemReduced, quiet, autoRead, speaking])
  // One tap anywhere in the card finishes the line being written, and is not
  // also a press of whatever it landed on (an answer, "continue").
  const tap = (event: React.MouseEvent) => {
    const target = event.target as HTMLElement
    const r = tapWhileTyping(active.current !== null, {
      isControl: Boolean(target.closest('button')), isLink: Boolean(target.closest('a')), keeps: Boolean(target.closest('[data-keeps-typing]')),
    })
    if (r.skip) active.current?.()
    if (r.swallow) { event.stopPropagation(); event.preventDefault() }
  }
  // Closing is where the voice stops (the ✕ and Escape both come through here),
  // not an effect cleanup: development's double mount would run that cleanup and
  // cancel speech the opening click had just started.
  const close = () => { stopSpeaking(); onClose() }
  const shut = useRef(onClose)
  shut.current = close
  useEffect(() => {
    box.current?.focus()
    // Escape listens on the document, not on the box: a stray focus must never
    // leave a visitor stuck inside a window they cannot close.
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.stopPropagation(); shut.current() }
      if (event.key !== 'Tab' || !box.current) return
      const stops = box.current.querySelectorAll<HTMLElement>('button, a[href], [tabindex]:not([tabindex="-1"])')
      if (!stops.length) return
      const first = stops[0], last = stops[stops.length - 1]
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
      if (event.shiftKey && (document.activeElement === first || document.activeElement === box.current)) { event.preventDefault(); last.focus() }
    }
    document.addEventListener('keydown', key, true)
    return () => document.removeEventListener('keydown', key, true)
  }, [])
  return <div className={styles.sheetWrap} role="dialog" aria-modal="true" aria-label={title}>
    <div className={`${styles.sheet}${wide ? ` ${styles.sheetWide}` : ''}${dialogue ? ` ${styles.dialogue}` : ''}${className ? ` ${className}` : ''}`} ref={box} tabIndex={-1} onClickCapture={tap}>
      <div className={styles.sheetHead}>
        {badge && <span className={styles.badge}>{badge}</span>}
        <h2>{title}</h2>
        {speech && key && hasVoice && <button type="button" data-keeps-typing className={styles.listen} aria-pressed={speaking}
          aria-label={speaking ? 'עצירת ההקראה' : 'הקראת הכרטיס בקול'}
          title={speaking ? 'עצירת ההקראה' : 'הקראת הכרטיס בקול'}
          // Pressed by a person, so the first word is spoken inside the click.
          onClick={() => { if (speaking) stopSpeaking(key); else speakLines(key, questSpeech(speech)) }}>
          <span aria-hidden>{speaking ? '⏹' : '🔊'}</span>
        </button>}
        <button type="button" data-keeps-typing className={styles.close} onClick={close} aria-label="סגירה (Escape)">✕</button>
      </div>
      {dialogue
        ? <TypingContext.Provider value={typing}>
          <div className={styles.dlg} data-dlg>
            <CharacterPicture picture={dialogue.picture} accent={dialogue.accent} react={dialogue.react} />
            <div className={styles.dlgMeta}>{dialogue.meta}</div>
            <div className={styles.dlgTalk}>{children}</div>
          </div>
          {dialogue.foot && <div className={styles.dlgFoot}>{dialogue.foot}</div>}
        </TypingContext.Provider>
        : <div className={styles.sheetBody}>{children}</div>}
    </div>
  </div>
}

/** Where a person named in an answer can be found: a walk to him, or a line saying where he waits. */
export type WhereOf = (person: TalkPerson) => { walk?: () => void; line?: string }
type TalkProps = {
  asker: { name: string; feminine: boolean }
  onTalk?: (topic: TalkTopicId | 'walk') => void
  /** A question the character asked back was answered. */
  onAsk?: (ok: boolean) => void
  whereOf?: WhereOf
}

const say = (card: SpeechCard) => speakLines(cardKey(card), questSpeech(card))

/** The child's side of a conversation: which topic is open, and which were asked. */
function useTopics(id: string, talk: CharacterTalk, feminine: boolean, asker: TalkProps['asker'], autoRead: boolean | undefined, onTalk: TalkProps['onTalk']) {
  const [topic, setTopic] = useState<TalkTopicId | null>(null)
  const [seen, setSeen] = useState<ReadonlySet<TalkTopicId>>(() => new Set())
  const current = talk.topics.find(t => t.id === topic) ?? null
  const cardFor = (t: CharacterTalk['topics'][number]): SpeechCard =>
    ({ kind: 'talk', id, topic: t.id, asker: askerLine(asker), question: topicQuestion(t.id, feminine), answer: t.answer })
  const press = (t: CharacterTalk['topics'][number]) => {
    setTopic(t.id)
    setSeen(s => new Set(s).add(t.id))
    // Spoken from this press, so iOS keeps the gesture.
    if (autoRead) say(cardFor(t))
    onTalk?.(t.id)
  }
  return { current, seen, press, speech: current ? cardFor(current) : null }
}

function TopicChips({ talk, feminine, topics }: { talk: CharacterTalk; feminine: boolean; topics: ReturnType<typeof useTopics> }) {
  if (!talk.topics.length) return null
  return <div className={styles.topics} role="group" aria-label="מה לשאול">
    {talk.topics.map(t => <button key={t.id} type="button" data-keeps-typing className={styles.topic}
      aria-pressed={topics.current?.id === t.id} onClick={() => topics.press(t)}>
      {topics.seen.has(t.id) && <span aria-hidden>✓ </span>}{topicQuestion(t.id, feminine)}
    </button>)}
  </div>
}

/** What is said: the card's opening until something is asked, then the question and the answer. */
function Exchange({ opening, feminine, asker, topics, onTalk, whereOf, asking = false }: {
  opening: string; feminine: boolean; topics: ReturnType<typeof useTopics>
  /** The character is asking now: the ways out to other people wait until the questions end. */
  asking?: boolean } & Pick<TalkProps, 'asker' | 'onTalk' | 'whereOf'>) {
  const box = useRef<HTMLDivElement>(null)
  const { current } = topics
  // The new exchange starts at the top of whichever part of the card scrolls.
  useEffect(() => {
    const el = box.current
    if (!el || !current) return
    for (const scroller of [el.closest<HTMLElement>('[data-dlg]'), el.parentElement]) {
      if (scroller) scroller.scrollTop += el.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 8
    }
  }, [current?.id])
  return <div ref={box} className={styles.exchange} data-topic={current?.id} aria-live="polite">
    {current ? <>
      <p className={styles.askerLine}>{askerLine(asker)}: {topicQuestion(current.id, feminine)}</p>
      <p className={styles.speech}><Typed key={current.id} text={current.answer} /></p>
      {!asking && current.people?.map(person => {
        const where = whereOf?.(person)
        const walk = where?.walk
        if (walk) return <button key={person.id} type="button" data-keeps-typing className={styles.soft}
          onClick={() => { onTalk?.('walk'); walk() }}>ללכת אל {person.name} ←</button>
        return where?.line ? <p key={person.id} className={styles.whereLine}><bdi>{person.name}</bdi> — {where.line}</p> : null
      })}
    </> : <p className={styles.speech}><Typed key="opening" text={opening} /></p>}
  </div>
}

/** The questions a character asks back: one at a time, with the same retry pattern as the host's. */
function useAsking(id: string, autoRead: boolean | undefined, onAsk: TalkProps['onAsk'], answerBack: (ok: boolean) => void) {
  const [run, setRun] = useState<{ list: TalkAsk[]; i: number } | null>(null)
  const [choice, setChoice] = useState<number | null>(null)
  const [missed, setMissed] = useState(0)
  const [answered, setAnswered] = useState<ReadonlySet<TalkAskKind>>(() => new Set())
  const ask = run ? run.list[run.i] : null
  const solved = ask !== null && choice === ask.correct
  const cardFor = (a: TalkAsk): SpeechCard => ({ kind: 'ask', id, ask: a.kind, question: askQuestion(a.kind), options: a.options })
  const show = (list: TalkAsk[], i: number) => {
    setRun({ list, i }); setChoice(null); setMissed(0)
    if (autoRead) say(cardFor(list[i]))
  }
  return {
    run, ask, solved, choice, missed, answered,
    speech: ask ? cardFor(ask) : null,
    start: (list: TalkAsk[]) => show(list, 0),
    /** The next question; false when this was the last one. */
    next: () => {
      if (!run || run.i + 1 >= run.list.length) { setRun(null); return false }
      show(run.list, run.i + 1)
      return true
    },
    pick: (n: number) => {
      if (!ask) return
      const ok = n === ask.correct
      setChoice(n)
      if (ok) setAnswered(s => new Set(s).add(ask.kind))
      else setMissed(m => m + 1)
      answerBack(ok)
      onAsk?.(ok)
    },
  }
}

const counter = (i: number, n: number) => <p className={styles.askCount}>שאלה {i} מתוך {n}</p>

function AskHeading({ ask }: { ask: TalkAsk }) {
  const heading = useRef<HTMLHeadingElement>(null)
  // The button that led here is gone, so focus moves to the question.
  useEffect(() => { heading.current?.focus({ preventScroll: true }) }, [ask.kind])
  return <h3 className={styles.ask} ref={heading} tabIndex={-1}><Typed key={ask.kind} text={askQuestion(ask.kind)} /></h3>
}

/**
 * The question sits in the foot with its answers, not in the scrolling part
 * above: on a phone the picture and three answers leave that part one line
 * high, and the question was pushed out of sight the moment it was answered.
 */
function AskFoot({ asking, feminine, nextLabel, onNext, count }: {
  asking: ReturnType<typeof useAsking>; feminine: boolean; nextLabel: string; onNext: () => void
  /** "Question i of n", when there is more than one. */
  count?: [number, number]
}) {
  const { ask, solved, choice, missed } = asking
  const next = useRef<HTMLButtonElement>(null)
  useEffect(() => { if (solved) next.current?.focus() }, [solved])
  if (!ask) return null
  return <>
    {count && counter(count[0], count[1])}
    <AskHeading ask={ask} />
    <div className={styles.answers}>
      {ask.options.map((answer, i) => <button
        key={`${ask.kind}:${i}`} type="button" disabled={solved}
        data-result={choice === i ? (solved ? 'correct' : 'retry') : undefined}
        onClick={() => asking.pick(i)}
      >{answer}</button>)}
    </div>
    <p role="status" className={styles.feedback}>{askFeedback(ask, { solved, missed, choice }, feminine)}</p>
    {solved && <button ref={next} type="button" data-keeps-typing className={styles.primary} onClick={onNext}>{nextLabel}</button>}
  </>
}

export function Encounter({ stop, hasClue, onSolved, onClose, onAnswer, autoRead, quiet, asker, onTalk, onAsk, whereOf }: {
  stop: TimeStop; hasClue: boolean; autoRead?: boolean; quiet?: boolean | null; onSolved: () => void; onClose: () => void
  /** Each answer given to the host's question, right or wrong (for the game's own measurement). */
  onAnswer?: (ok: boolean) => void
} & TalkProps) {
  const [line, setLine] = useState(0)
  const [choice, setChoice] = useState<number | null>(null)
  const [missed, setMissed] = useState(0)
  // How the character answers back: n counts every answer so a second one replays it.
  const [react, setReact] = useState<{ ok: boolean; n: number } | null>(null)
  const solved = choice === stop.correct
  const asked = useRef<HTMLHeadingElement>(null)
  const topics = useTopics(stop.id, stop.talk, stop.feminine, asker, autoRead, onTalk)
  const asking = useAsking(stop.id, autoRead, onAsk, ok => setReact(r => ({ ok, n: (r?.n ?? 0) + 1 })))
  // The warm-ups, fixed when the player pressed on; the host's own question follows them.
  const [warmups, setWarmups] = useState(0)
  const warming = asking.ask !== null
  const total = warmups + 1
  const question = () => {
    // The question is spoken from this click, so iOS keeps the gesture; the
    // intro's key differs, so its card cleanup never stops this one.
    if (autoRead) say({ kind: 'encounter', stop, step: 'question' })
  }
  const goOn = () => {
    setLine(1)
    const list = hostWarmups(stop.talk, topics.seen)
    setWarmups(list.length)
    if (list.length) asking.start(list)
    else question()
  }
  const nextWarmup = () => { if (!asking.next()) question() }
  // On a short stage the picture and the speech fill the window and the question
  // would sit below the fold, with its answers pinned at the foot and unread.
  // Bring the question to the top of the scrolling part when it appears.
  useEffect(() => {
    const el = asked.current
    const box = el?.closest<HTMLElement>('[data-dlg]')
    if (el && box) box.scrollTop += el.getBoundingClientRect().top - box.getBoundingClientRect().top - 8
    // After the warm-ups their button is gone, so focus moves to the host's question.
    if (el && !warming && warmups > 0) el.focus({ preventScroll: true })
  }, [line, warming])
  const lines = [stop.bio, stop.question].filter(Boolean)
  const systemReduced = useSystemReduced()
  // The right answer is left on screen for the glow and the hop before the game
  // moves on. The timer is deliberately not cleared when the card closes: a
  // player who presses Escape in that moment has still solved the question.
  useEffect(() => {
    if (!solved) return
    const wait = celebrateDelay(quiet, systemReduced)
    if (wait === 0) { onSolved(); return }
    setTimeout(onSolved, wait)
  }, [solved])
  const style = useMemo(() => hostStyle(stop.period, stop.feminine), [stop.period, stop.feminine])
  const foot = line === 0
    ? <>
      <TopicChips talk={stop.talk} feminine={stop.feminine} topics={topics} />
      <button type="button" className={styles.primary} onClick={goOn}>להמשיך בשיחה ←</button>
    </>
    : warming
    ? <AskFoot asking={asking} feminine={stop.feminine} nextLabel="לשאלה הבאה ←" onNext={nextWarmup}
      count={asking.run && total > 1 ? [asking.run.i + 1, total] : undefined} />
    : <>
      <div className={styles.answers}>
        {stop.choices.map((answer, i) => <button
          key={answer} type="button" disabled={solved}
          data-result={choice === i ? (solved ? 'correct' : 'retry') : undefined}
          onClick={() => { setChoice(i); setReact(r => ({ ok: i === stop.correct, n: (r?.n ?? 0) + 1 })); if (i !== stop.correct) setMissed(n => n + 1); onAnswer?.(i === stop.correct) }}
        >{answer}</button>)}
      </div>
      <p role="status" className={styles.feedback}>
        {solved ? `✓ ${stop.note}`
          : choice === null ? ''
          // A first miss sends the player back to the source; a second one tells
          // them what it says, so a wrong answer never ends the journey.
          : missed > 1 ? `עוד לא. ${stop.note}`
          : `עוד לא — בחרו שוב. ${sourceOf(stop.note) || 'קראו שוב את דברי הדמות.'}`}
      </p>
    </>
  const dialogue = {
    picture: useMemo(() => pictureFor(stop.portrait, style), [stop.portrait, style]),
    accent: ERA_COLORS[stop.period],
    meta: <>
      {Boolean(stop.years || stop.place) && <p className={styles.detail}>{[stop.years, stop.place].filter(Boolean).join(' · ')}</p>}
      <p className={styles.quoteFrom}>מתוך כרטיס המאגר</p>
    </>,
    // What the player can do, as a list at the foot of the window.
    foot,
    react,
  }
  const speech: SpeechCard = line === 0
    ? topics.speech ?? { kind: 'encounter', stop, step: 'intro' }
    : asking.speech ?? { kind: 'encounter', stop, step: 'question' }
  return <Sheet title={stop.name} badge={stop.era} onClose={onClose} dialogue={dialogue} quiet={quiet} autoRead={autoRead} speech={speech}>
    {line === 0 || warming
      ? <Exchange opening={lines[0]} feminine={stop.feminine} asker={asker} topics={topics} onTalk={onTalk} whereOf={whereOf} asking={warming} />
      : <>
        <p className={styles.speech}><Typed text={lines[0]} /></p>
        {total > 1 && counter(total, total)}
        <h3 className={styles.ask} ref={asked} tabIndex={-1}><Typed text={stop.question} /></h3>
        {hasClue && !solved && <p className={styles.clueLine}>◆ הרמז שאספתם: {stop.note}</p>}
      </>}
    <a className={styles.source} href={`/he/sage/${encodeURIComponent(stop.id)}`}>כרטיס הדמות במאגר ←</a>
  </Sheet>
}

export function Gate({ challenge, stops, onSolved, onClose, onAnswer }: {
  challenge: Challenge; stops: TimeStop[]; onSolved: () => void; onClose: () => void
  /** Each answer given at the time gate, right or wrong. */
  onAnswer?: (ok: boolean) => void
}) {
  const [picked, setPicked] = useState<string[]>([])
  const [checked, setChecked] = useState(false)
  const solved = checked && (challenge.kind === 'order'
    ? orderMatches(picked as Period[], challenge.correct)
    : picked[0] === challenge.correct)
  const [clues, setClues] = useState(1)
  useEffect(() => { if (solved) onSolved() }, [solved, onSolved])

  const pick = (id: string) => {
    if (solved) return
    if (challenge.kind === 'order') { setChecked(false); setPicked(list => list.includes(id) ? list : [...list, id]) }
    else { setPicked([id]); setChecked(true); onAnswer?.(id === challenge.correct) }
  }
  const wrong = checked && !solved
  const reason = wrong ? explain(stops, challenge, challenge.kind === 'order' ? picked.join(',') : picked[0]) : ''

  return <Sheet title="שער הזמן" badge={CHALLENGE_LABEL[challenge.kind]} onClose={onClose} wide
    speech={{ kind: 'gate', challenge, cluesShown: clues }}>
    <p className={styles.speech}>{challenge.prompt}</p>
    {challenge.kind === 'match' && <p className={styles.cardItem}>▧ {challenge.card}</p>}
    {challenge.kind === 'who' && <ul className={styles.clues}>
      {challenge.clues.slice(0, clues).map(clue => <li key={clue}>◆ {clue}</li>)}
      {clues < challenge.clues.length && <li>
        <button type="button" className={styles.soft} onClick={() => setClues(n => n + 1)}>רמז נוסף</button>
      </li>}
    </ul>}
    {challenge.kind === 'order' && <div className={styles.slots} aria-label="הסדר שבחרתם">
      {challenge.correct.map((_, i) => <span key={i}><b>{i + 1}</b> {picked[i] ? challenge.options.find(o => o.id === picked[i])?.label : '—'}</span>)}
    </div>}
    <div className={styles.answers}>
      {challenge.options.map(option => <button
        key={option.id} type="button"
        disabled={solved || (challenge.kind === 'order' && picked.includes(option.id))}
        data-result={challenge.kind !== 'order' && picked[0] === option.id ? (solved ? 'correct' : 'retry') : undefined}
        onClick={() => pick(option.id)}
      >{option.label}</button>)}
    </div>
    {challenge.kind === 'order' && !solved && <div className={styles.answers}>
      <button type="button" className={styles.primary} disabled={picked.length !== challenge.correct.length} onClick={() => { setChecked(true); onAnswer?.(orderMatches(picked as Period[], challenge.correct)) }}>לבדוק את הסדר</button>
      <button type="button" className={styles.soft} disabled={!picked.length} onClick={() => { setChecked(false); setPicked(list => list.slice(0, -1)) }}>לבטל צעד</button>
    </div>}
    <p role="status" className={styles.feedback}>{solved ? '✓ השער נפתח.' : reason}</p>
  </Sheet>
}

export function FindCard({ stop, kind, onClose }: { stop: TimeStop; kind: FindKind; onClose: () => void }) {
  const note = FIELD_NOTES[stop.period]
  const object = OBJECTS[stop.period]
  const lore = kind === 'lore'
  return <Sheet title={lore ? note.name : object.title} badge={FIND_TITLE[kind]} onClose={onClose} speech={{ kind: 'find', stop, find: kind }}>
    <p className={styles.speech}>{lore ? note.lens : object.detail}</p>
    {lore && <>
      <p className={styles.compare}>{note.compare}</p>
      <a className={styles.source} href={`/he/sage/${note.id}`}>להמשך החקירה: {note.label} ←</a>
    </>}
  </Sheet>
}

/**
 * What another sage of the century says when the traveller walks up to them.
 *
 * Every word of it is the roster's: the name, the years, the place and the
 * opening sentence of the entry. The game puts nothing in their mouth, so what
 * is shown here is the same text their page carries, and the link goes there.
 *
 * Since round 33 the card is a conversation: the child picks what to ask, and
 * each answer is again the roster's own text (lib/timeQuestTalk.ts). The game's
 * words are the questions only, the child's and the ones the sage asks back.
 */
export function LocalCard({ local, era, period, index, onClose, quiet, autoRead, host = false, asker, onTalk, onAsk, whereOf }: {
  local: QuestLocal; era: string; period: Period; index: number; onClose: () => void; quiet?: boolean | null; autoRead?: boolean
  /** The station's host, opened from the album: the same card, in the host's own figure. */
  host?: boolean
} & TalkProps) {
  const [react, setReact] = useState<{ ok: boolean; n: number } | null>(null)
  const topics = useTopics(local.id, local.talk, local.feminine, asker, autoRead, onTalk)
  const asking = useAsking(local.id, autoRead, onAsk, ok => setReact(r => ({ ok, n: (r?.n ?? 0) + 1 })))
  const open = openAsks(local.talk, topics.seen, asking.answered)
  // Back from the questions: focus goes to the first thing that can be said.
  const chips = useRef<HTMLDivElement>(null)
  const wasAsking = useRef(false)
  useEffect(() => {
    if (wasAsking.current && !asking.ask) chips.current?.querySelector('button')?.focus()
    wasAsking.current = asking.ask !== null
  }, [asking.ask])
  const facts = [local.years, local.place].filter(Boolean).join(' · ')
  // The figure is the one standing in the street: the same function dresses both.
  const style = useMemo(() => host ? hostStyle(period, local.feminine) : localStyle(period, index, local.feminine), [host, period, index, local.feminine])
  const dialogue = {
    picture: useMemo(() => pictureFor(local.portrait, style), [local.portrait, style]),
    accent: ERA_COLORS[period],
    meta: facts ? <p className={styles.compare}>{facts}</p> : null,
    foot: asking.ask && asking.run
      ? <AskFoot asking={asking} feminine={local.feminine} onNext={() => { asking.next() }}
        count={asking.run.list.length > 1 ? [asking.run.i + 1, asking.run.list.length] : undefined}
        nextLabel={asking.run.i + 1 < asking.run.list.length ? 'לשאלה הבאה ←' : 'חזרה לשיחה ←'} />
      : local.talk.topics.length || local.talk.asks.length ? <div ref={chips} className={styles.talkFoot}>
        <TopicChips talk={local.talk} feminine={local.feminine} topics={topics} />
        {!open.length && asking.answered.size > 0 && <p role="status" className={styles.feedback}>✓ עניתם על כל השאלות</p>}
        {open.length > 0 && <button type="button" data-keeps-typing className={styles.primary} onClick={() => asking.start(open)}>{askMeLabel(local.feminine)}</button>}
      </div> : undefined,
    react,
  }
  return <Sheet title={local.name} badge={era} onClose={onClose} dialogue={dialogue} quiet={quiet} autoRead={autoRead} speech={asking.speech ?? topics.speech ?? { kind: 'local', local }}>
    <Exchange opening={local.bio} feminine={local.feminine} asker={asker} topics={topics} onTalk={onTalk} whereOf={whereOf} asking={asking.ask !== null} />
    <a className={styles.source} href={`/he/sage/${local.id}`}>
      {local.feminine ? 'לדף שלה באוצר חכמים' : 'לדף שלו באוצר חכמים'} ←
    </a>
  </Sheet>
}

/**
 * The Beit Midrash: the house the collection builds, and the six bundles that
 * build it. For a first-grader: one short idea a line, the numbers in an LTR
 * span so Hebrew around them cannot reorder the digits.
 */
export function HallSheet({ hall, onClose, quiet, autoRead }: { hall: HallState; onClose: () => void; quiet?: boolean | null; autoRead?: boolean }) {
  const reduced = useSystemReduced()
  const byId = useMemo(() => new Map(hall.bundles.map(b => [b.id, b])), [hall.bundles])
  const label = hall.whole ? 'בית המדרש שלם' : `בית המדרש: ${hall.completed} מתוך ${BUNDLE_ORDER.length} חלקים בנויים`
  return <Sheet title="בית המדרש" badge={hall.whole ? '🏠 שלם' : undefined} onClose={onClose} quiet={quiet} autoRead={autoRead} speech={{ kind: 'hall', hall }}>
    {/* The picture and the total share one row (a column beside the list on a wide card), so the six lines, the content, start above the fold. */}
    <div className={styles.hallLayout}>
    <div className={styles.hallTop}>
      <div className={styles.hallArt}><HallCanvas built={hall.built} calm={Boolean(quiet) || reduced} label={label} /></div>
      <p className={styles.hallTotal} data-whole={hall.whole ? '' : undefined}>
        {hall.whole ? 'בית המדרש שלם! כל הכבוד!' : <>בנינו <bdi dir="ltr" className={styles.hallNum}>{hall.completed}/{BUNDLE_ORDER.length}</bdi> חלקים</>}
      </p>
    </div>
    <ul className={styles.hallList} aria-label="שישה חלקים של בית המדרש">
      {BUNDLE_ORDER.map(id => {
        const b = byId.get(id)
        if (!b) return null
        return <li key={id} className={styles.hallItem} data-done={b.done ? '' : undefined}>
          <span className={styles.hallMark} aria-hidden>{b.done ? '✓' : '○'}</span>
          <span className={styles.hallBody}>
            <b className={styles.hallName}>{b.title}</b>
            <span className={styles.hallRule}>{b.rule}</span>
          </span>
          <span className={styles.hallCount}>
            <span dir="ltr">{b.have}/{b.need}</span>
            {b.done && <span className={styles.srOnly}> הושלם</span>}
          </span>
        </li>
      })}
    </ul>
    </div>
  </Sheet>
}
