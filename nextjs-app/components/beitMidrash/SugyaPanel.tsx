'use client'

// One sugya: who speaks, the daf (the text on top, two commentaries under it), the chavruta steps, the
// reader's own note and the print of a source sheet. Every text and every step is in the first render.

import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Run, Sugya, Voice } from '@/lib/beitMidrashTypes'
import { Maze } from './Maze'

const noteKey = (sageId: string, sugyaId: string) => `ozar-bm-note-${sageId}-${sugyaId}`

export function SugyaPanel({ sageId, sugya, voices, hidden }: {
  sageId: string
  sugya: Sugya
  voices: Record<string, Voice>
  hidden: boolean
}) {
  const [lit, setLit] = useState<string[]>([])
  const [step, setStep] = useState(0)
  const [note, setNote] = useState('')
  const steps = useRef<Array<HTMLLIElement | null>>([])
  const nextButton = useRef<HTMLButtonElement>(null)
  const againButton = useRef<HTMLButtonElement>(null)
  const moved = useRef<'next' | 'again' | null>(null)
  const last = sugya.steps.length - 1

  // the note is read after mounting: the server has no storage, and the first render must match its own
  useEffect(() => {
    try {
      setNote(localStorage.getItem(noteKey(sageId, sugya.id)) ?? '')
    } catch { /* storage blocked: the box starts empty */ }
  }, [sageId, sugya.id])

  const write = (text: string) => {
    setNote(text)
    try {
      localStorage.setItem(noteKey(sageId, sugya.id), text)
    } catch { /* storage blocked or full: the note lives until the page closes */ }
  }

  const goTo = (n: number) => {
    setStep(n)
    setLit(sugya.steps[n].voices)
  }

  useEffect(() => {
    if (moved.current === 'next') {
      const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      steps.current[step]?.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' })
      // the button that was pressed is gone at the last step: keep the keyboard's place
      if (step === last) againButton.current?.focus({ preventScroll: true })
    } else if (moved.current === 'again') {
      nextButton.current?.focus()
    }
    moved.current = null
  }, [step, last])

  const speakers = lit.map(k => voices[k]).filter((v): v is Voice => !!v?.sageId)
  const text = (runs: Run[]) => <Runs runs={runs} lit={lit} voices={voices} />

  return (
    <section id={`bm-${sugya.id}`} role="tabpanel" aria-labelledby={`bm-tab-${sugya.id}`} hidden={hidden} className="bm-sugya">
      <h2 className="font-serif text-3xl font-bold text-ink-50 md:text-4xl">{sugya.title}</h2>
      <p className="bm-ref mt-1 text-ink-300">{sugya.ref}</p>

      {sugya.maze && <Maze maze={sugya.maze} />}

      <p className="no-print mt-4 text-ink-300">{sugya.hint}</p>
      <div role="group" aria-label="מי מדבר" className="no-print mb-4 mt-2.5 flex flex-wrap gap-2">
        {sugya.voiceOrder.map(k => (
          <button key={k} type="button" aria-pressed={lit.includes(k)} onClick={() => setLit(lit.length === 1 && lit[0] === k ? [] : [k])}
            className={`bm-voice bm-${voices[k].tone}`}>
            <b className="block font-serif text-lg">{voices[k].name}</b>
            <small>{voices[k].sub}</small>
          </button>
        ))}
      </div>

      <div className={`bm-daf${lit.length ? ' bm-lit' : ''}`}>
        <div className="bm-top">
          <h3>{sugya.top.label}</h3>
          <p>{text(sugya.top.runs)}</p>
        </div>
        {([['side', sugya.side], ['main', sugya.main]] as const).map(([which, column]) => (
          <div key={which} className={`bm-com bm-${which}`}>
            <h3>{column.label}</h3>
            {column.paragraphs.map((p, i) => <p key={i}>{text(p)}</p>)}
          </div>
        ))}
      </div>

      <div aria-live="polite" className="no-print">
        {speakers.length > 0 && (
          <p className="flex flex-wrap items-center gap-x-4 bg-ink-800 px-4">
            {speakers.map(v => (
              <a key={v.sageId} href={`/he/sage/${v.sageId}`} target="_blank" rel="noopener" className="link-gold inline-flex min-h-11 items-center">
                {`לדף של ${v.name} באתר`}
              </a>
            ))}
          </p>
        )}
      </div>

      <div className="mt-8 grid max-w-3xl gap-3.5">
        <h3 className="font-serif text-3xl font-bold text-ink-50">חברותא</h3>
        <ol className="grid list-none gap-4">
          {sugya.steps.map((s, i) => (
            <li key={i} ref={el => { steps.current[i] = el }} hidden={i > step} className="bm-step scroll-mt-20">
              <h4 className="bm-step-title font-serif text-xl font-bold text-gold-300">{s.title}</h4>
              <p className="bm-ex text-ink-100">{s.explain}</p>
              <p className="mt-1 font-semibold text-ink-50">{s.question}</p>
            </li>
          ))}
        </ol>
        <div className="no-print flex flex-wrap items-center gap-3">
          {step < last && (
            <button ref={nextButton} type="button" onClick={() => { moved.current = 'next'; goTo(step + 1) }}
              className="min-h-[46px] rounded-lg bg-gold-500 px-5 py-2 font-semibold text-ink-900">
              לשלב הבא
            </button>
          )}
          {step > 0 && (
            <button ref={againButton} type="button" onClick={() => { moved.current = 'again'; goTo(0) }}
              className="min-h-[46px] rounded-lg border border-ink-500 px-5 py-2 text-ink-100">
              להתחיל מחדש
            </button>
          )}
          <span aria-live="polite" className="text-sm text-ink-300">{`שלב ${step + 1} מתוך ${sugya.steps.length}`}</span>
        </div>

        <label htmlFor={`bm-note-${sugya.id}`} className="bm-note-label mt-2 font-semibold text-ink-50">החידוש שלי</label>
        <textarea id={`bm-note-${sugya.id}`} rows={4} value={note} onChange={e => write(e.target.value)} placeholder="קושיה, תירוץ או סברה"
          className="no-print w-full rounded-lg border border-ink-500 bg-ink-800 p-3 text-ink-100 placeholder:text-ink-400" />
        {/* paper prints a box of its own: a textarea would cut a long note at its visible rows */}
        <div aria-hidden className="bm-note-print">{note}</div>
        <p className="no-print text-sm text-ink-300">נשמר רק בדפדפן הזה.</p>
        <button type="button" onClick={() => window.print()}
          className="no-print min-h-[46px] justify-self-start rounded-lg border border-ink-500 px-5 py-2 text-ink-100">
          הדפסת דף מקורות
        </button>
      </div>
    </section>
  )
}

/** A paragraph: neighbouring segments of one voice share one highlight. */
function Runs({ runs, lit, voices }: { runs: Run[]; lit: string[]; voices: Record<string, Voice> }) {
  const groups: Array<{ voice?: string; runs: Run[] }> = []
  for (const r of runs) {
    const last = groups[groups.length - 1]
    if (last && last.voice === r.voice) last.runs.push(r)
    else groups.push({ voice: r.voice, runs: [r] })
  }
  return (
    <>
      {groups.map((g, i) => {
        const body = g.runs.map((r, j) => <Fragment key={j}>{segment(r)}</Fragment>)
        if (!g.voice) return <Fragment key={i}>{body}</Fragment>
        const on = lit.includes(g.voice) && voices[g.voice]
        return <span key={i} className={on ? `bm-v bm-on bm-${on.tone}` : 'bm-v'}>{body}</span>
      })}
    </>
  )
}

function segment(r: Run): ReactNode {
  let node: ReactNode = r.abbr
    ? <button type="button" className="bm-ab" data-t={r.abbr}>{r.text}</button>
    : r.text
  if (r.mark) node = <mark>{node}</mark>
  if (r.bold) node = <b>{node}</b>
  return node
}
