'use client'

import { useEffect, useRef, useState } from 'react'
import type { Period } from '@/lib/types'
import type { QuestFace, QuestLocal, TimeStop } from '@/lib/timeQuest'
import styles from './TimeQuest.module.css'
import { FIELD_NOTES, OBJECTS } from './fieldNotes'
import { CHALLENGE_LABEL, explain, orderMatches, sourceOf, type Challenge } from './puzzles'
import { FIND_KINDS, type FindKind, type Progress, foundAt } from './progress'
import { cardKey, questSpeech, type SpeechCard } from './readAloud'
import { speakLines, stopSpeaking, useHebrewVoice, useSpeakingKey } from './voice'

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
function Sheet({ title, badge, onClose, children, wide, face, speech }: { title: string; badge?: string; onClose: () => void; children: React.ReactNode; wide?: boolean; face?: QuestFace | null; speech?: SpeechCard }) {
  const box = useRef<HTMLDivElement>(null)
  const key = speech ? cardKey(speech) : null
  const hasVoice = useHebrewVoice()
  const speaking = useSpeakingKey() === key && key !== null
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
    <div className={wide ? `${styles.sheet} ${styles.sheetWide}` : styles.sheet} ref={box} tabIndex={-1}>
      <div className={styles.sheetHead}>
        {/* Decorative at this size: the name is read right beside it, so the alt
            is empty and the episode credit rides on the title. */}
        {face && <img className={styles.face} src={face.src} alt="" title={face.title}
          width={48} height={48} loading="lazy" decoding="async" />}
        {badge && <span className={styles.badge}>{badge}</span>}
        <h2>{title}</h2>
        {speech && key && hasVoice && <button type="button" className={styles.listen} aria-pressed={speaking}
          aria-label={speaking ? 'עצירת ההקראה' : 'הקראת הכרטיס בקול'}
          title={speaking ? 'עצירת ההקראה' : 'הקראת הכרטיס בקול'}
          // Pressed by a person, so the first word is spoken inside the click.
          onClick={() => { if (speaking) stopSpeaking(key); else speakLines(key, questSpeech(speech)) }}>
          <span aria-hidden>{speaking ? '⏹' : '🔊'}</span>
        </button>}
        <button type="button" className={styles.close} onClick={close} aria-label="סגירה (Escape)">✕</button>
      </div>
      <div className={styles.sheetBody}>{children}</div>
    </div>
  </div>
}

export function Encounter({ stop, hasClue, onSolved, onClose, onAnswer, autoRead }: {
  stop: TimeStop; hasClue: boolean; autoRead?: boolean; onSolved: () => void; onClose: () => void
  /** Each answer given to the host's question, right or wrong (for the game's own measurement). */
  onAnswer?: (ok: boolean) => void
}) {
  const [line, setLine] = useState(0)
  const [choice, setChoice] = useState<number | null>(null)
  const [missed, setMissed] = useState(0)
  const solved = choice === stop.correct
  const lines = [stop.bio, stop.question].filter(Boolean)
  useEffect(() => { if (solved) onSolved() }, [solved, onSolved])
  return <Sheet title={stop.name} badge={stop.era} onClose={onClose} face={stop.portrait} speech={{ kind: 'encounter', stop, step: line === 0 ? 'intro' : 'question' }}>
    {Boolean(stop.years || stop.place) && <p className={styles.detail}>{[stop.years, stop.place].filter(Boolean).join(' · ')}</p>}
    <p className={styles.quoteFrom}>מתוך כרטיס המאגר</p>
    <p className={styles.speech}>{lines[0]}</p>
    {line === 0
      ? <button type="button" className={styles.primary} onClick={() => {
        setLine(1)
        // The question is spoken from this click, so iOS keeps the gesture; the
        // intro's key differs, so its card cleanup never stops this one.
        if (autoRead) { const q: SpeechCard = { kind: 'encounter', stop, step: 'question' }; speakLines(cardKey(q), questSpeech(q)) }
      }}>להמשיך בשיחה ←</button>
      : <>
        <h3 className={styles.ask}>{stop.question}</h3>
        {hasClue && !solved && <p className={styles.clueLine}>◆ הרמז שאספתם: {stop.note}</p>}
        <div className={styles.answers}>
          {stop.choices.map((answer, i) => <button
            key={answer} type="button" disabled={solved}
            data-result={choice === i ? (solved ? 'correct' : 'retry') : undefined}
            onClick={() => { setChoice(i); if (i !== stop.correct) setMissed(n => n + 1); onAnswer?.(i === stop.correct) }}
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
 */
export function LocalCard({ local, era, onClose }: {
  local: QuestLocal; era: string; onClose: () => void
}) {
  const facts = [local.years, local.place].filter(Boolean).join(' · ')
  return <Sheet title={local.name} badge={era} onClose={onClose} face={local.portrait} speech={{ kind: 'local', local }}>
    {facts && <p className={styles.compare}>{facts}</p>}
    <p className={styles.speech}>{local.bio}</p>
    <a className={styles.source} href={`/he/sage/${local.id}`}>
      {local.feminine ? 'לדף שלה באוצר חכמים' : 'לדף שלו באוצר חכמים'} ←
    </a>
  </Sheet>
}

export function Journal({ stops, progress, index, onClose, onJump }: {
  stops: TimeStop[]; progress: Progress; index: number; onClose: () => void; onJump: (i: number) => void
}) {
  return <Sheet title="יומן המסע" onClose={onClose} wide>
    <ol className={styles.journal}>
      {stops.map((stop, i) => {
        const finds = foundAt(progress, stop.id)
        return <li key={stop.id} data-current={i === index || undefined}>
          <button type="button" disabled={i > progress.done} onClick={() => { onJump(i); onClose() }}>
            <b dir="ltr">{String(i + 1).padStart(2, '0')}</b>
            <span>{stop.era} · {stop.name}</span>
          </button>
          <span className={styles.pips} aria-label={`${finds.length} מתוך ${FIND_KINDS.length} גילויים`}>
            {FIND_KINDS.map(kind => <i key={kind} data-on={finds.includes(kind) || undefined} title={FIND_TITLE[kind]} />)}
          </span>
        </li>
      })}
    </ol>
  </Sheet>
}
