'use client'

import { useEffect, useRef, useState } from 'react'
import styles from './TimeQuest.module.css'
import { track } from '@/lib/analytics'
import {
  LEVELS, UP, freshGate, gradeGate, levelAt, loadGate, makeSum, pipsFor, saveGate,
  type GateState, type Sum,
} from '@/lib/numberGate'

/**
 * The number gate. Everything the child reads is a digit or a sign: no word of the
 * question, and no word of the praise either - a tick, a cross and a row of stars
 * say it, because a child in the first grade who is still learning to read should
 * meet only the sum.
 *
 * The counters under each side are the help: a child who cannot yet add four and
 * three can count eleven dots, and for a subtraction the ones taken away are
 * struck through rather than drawn apart, which is the picture of the sum.
 */
export default function NumberGate({ onClose }: { onClose: () => void }) {
  const [gate, setGate] = useState<GateState>(freshGate)
  const [sum, setSum] = useState<Sum | null>(null)
  const [wrong, setWrong] = useState<number[]>([])
  const [right, setRight] = useState<number | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const saved = loadGate()
    setGate(saved)
    setSum(makeSum(levelAt(saved.step), Math.random))
    track('numbers_open', {})
    panel.current?.focus()
    return () => { if (timer.current) clearTimeout(timer.current) }
  }, [])

  // Escape closes it, as it closes every other card of the game (round 29),
  // listening on the document so a stray focus never leaves the child inside.
  const shut = useRef(onClose)
  shut.current = onClose
  useEffect(() => {
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.stopPropagation(); shut.current() } }
    document.addEventListener('keydown', key, true)
    return () => document.removeEventListener('keydown', key, true)
  }, [])

  const press = (choice: number) => {
    if (!sum || right !== null || wrong.includes(choice)) return
    const correct = choice === sum.answer
    const next = gradeGate(gate, correct)
    setGate(next)
    saveGate(next)
    if (!correct) { setWrong(w => [...w, choice]); return }
    setRight(choice)
    track('numbers_solved', { step: String(next.step) })
    timer.current = setTimeout(() => {
      setRight(null)
      setWrong([])
      setSum(makeSum(levelAt(next.step), Math.random))
    }, 850)
  }

  const level = levelAt(gate.step)
  const pips = sum ? pipsFor(sum) : null

  return <div className={styles.numbers} role="dialog" aria-modal="true" aria-label="שער המספרים: תרגילי חיבור וחיסור">
    <div className={styles.numbersPanel} ref={panel} tabIndex={-1}>
      <button className={styles.numbersClose} onClick={onClose} aria-label="סגירה (Escape)">✕</button>

      {/* The rung, as dots: how far up the ladder, without a number to read. */}
      <div className={styles.rungs} aria-label={`שלב ${gate.step} מתוך ${LEVELS.length}`}>
        {LEVELS.map(l => <span key={l.step} className={styles.rung} data-on={l.step <= gate.step || undefined} />)}
      </div>

      {sum && pips && <>
        <div className={styles.sum} aria-label={`${sum.a} ${sum.op === '+' ? 'ועוד' : 'פחות'} ${sum.b} שווה`}>
          <span className={styles.sumNum}>{sum.a}</span>
          <span className={styles.sumOp}>{sum.op}</span>
          <span className={styles.sumNum}>{sum.b}</span>
          <span className={styles.sumOp}>=</span>
          <span className={styles.sumAsk}>{right === null ? '?' : sum.answer}</span>
        </div>

        {/* Counters to count. Nothing here is required to answer. */}
        <div className={styles.counters} aria-hidden="true">
          <span className={styles.countRow}>
            {Array.from({ length: pips.left }, (_, i) =>
              <i key={i} className={styles.countPip} data-gone={pips.struck && i >= pips.left - pips.right || undefined} />)}
          </span>
          {!pips.struck && <>
            <span className={styles.countPlus}>+</span>
            <span className={styles.countRow}>
              {Array.from({ length: pips.right }, (_, i) => <i key={i} className={styles.countPip} data-add="" />)}
            </span>
          </>}
        </div>

        <div className={styles.choices}>
          {sum.choices.map(c => <button
            key={c}
            className={styles.choice}
            data-right={right === c || undefined}
            data-wrong={wrong.includes(c) || undefined}
            disabled={wrong.includes(c) || right !== null}
            onClick={() => press(c)}
            aria-label={String(c)}
          >{c}</button>)}
        </div>
      </>}

      {/* The run of right answers, and how many fill a rung. */}
      <div className={styles.stars} aria-label={`${gate.run} נכונות ברצף`}>
        {Array.from({ length: UP }, (_, i) => <span key={i} className={styles.star} data-on={i < gate.run || undefined}>★</span>)}
      </div>
      <div className={styles.solved} aria-label={`נפתרו ${gate.solved}`}>
        <span className={styles.solvedMark}>✓</span>{gate.solved}
        <span className={styles.cap} aria-hidden="true">0–{level.cap}</span>
      </div>
    </div>
  </div>
}
