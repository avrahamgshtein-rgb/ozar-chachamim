'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { keepWords, useWide } from './AlbumSheet'
import styles from './TimeQuest.module.css'
import { Sheet } from './Panels'
import { SpriteArt } from './CharacterPicture'
import type { Sticker } from './album'
import { playCue } from './sfx'
import {
  MEMORY_SIZES, buildDeck, cardView, memorySizes, memoryStart, memoryStep, pairLine, stickerStyle,
  type MemoryAction, type MemoryPairs, type MemoryState,
} from './memory'

/** How long two cards that are not a pair stay up. No clock runs against the child. */
const SETTLE_MS = 1100

const newSeed = () => Math.floor(Math.random() * 2 ** 31)

/**
 * משחק הזיכרון (round 31): pairs of the album's earned stickers. What a card
 * shows is decided in memory.ts (`cardView`); this only draws it. It stores
 * nothing, sends no event (the caller does, in `onFinish`) and starts no speech.
 */
export function MemoryGame({ earned, quiet, calm, onClose, onFinish }: {
  earned: Sticker[]
  quiet?: boolean | null
  calm: boolean
  onClose: () => void
  onFinish?: (r: { pairs: number; moves: number }) => void
}) {
  const sizes = useMemo(() => memorySizes(earned), [earned])
  const [pairs, setPairs] = useState<MemoryPairs | null>(() => sizes.length === 1 ? sizes[0] : null)
  const [state, setState] = useState<MemoryState>(() => memoryStart(sizes.length === 1 ? buildDeck(earned, sizes[0], newSeed()) : []))
  const [last, setLast] = useState<number | null>(null)
  const live = useRef(state)
  live.current = state
  const board = useRef<HTMLDivElement>(null)
  const again = useRef<HTMLButtonElement>(null)
  // Where focus goes after a change that removes the button it was on.
  const [focusTo, setFocusTo] = useState<'board' | 'again' | null>(null)
  const wide = useWide()

  const apply = (action: MemoryAction) => {
    const before = live.current
    const next = memoryStep(before, action)
    if (next === before) return
    live.current = next
    setState(next)
    if (action.type !== 'flip') return
    setLast(action.index)
    const newPair = next.matched.filter(Boolean).length > before.matched.filter(Boolean).length
    if (next.done && !before.done) {
      playCue('gate')
      setFocusTo('again')
      onFinish?.({ pairs: next.cards.length / 2, moves: next.moves })
    } else if (newPair) playCue('right')
  }

  const start = (n: MemoryPairs) => {
    setPairs(n)
    setLast(null)
    apply({ type: 'deal', cards: buildDeck(earned, n, newSeed()) })
    setFocusTo('board')
  }

  // Two cards that are not a pair turn back after a moment. Only the timer is
  // cleaned up here; nothing in this game speaks.
  useEffect(() => {
    if (state.up.length !== 2) return
    const t = window.setTimeout(() => apply({ type: 'settle' }), SETTLE_MS)
    return () => window.clearTimeout(t)
  }, [state])

  useEffect(() => {
    if (focusTo === 'board') board.current?.querySelector<HTMLButtonElement>('button')?.focus()
    if (focusTo === 'again') again.current?.focus()
    if (focusTo) setFocusTo(null)
  }, [focusTo])

  const status = pairLine(state, last)
  const found = state.matched.filter(Boolean).length / 2
  const total = state.cards.length / 2

  return <Sheet title="משחק הזיכרון" onClose={onClose} wide quiet={quiet} className={styles.memorySheet}>
    {sizes.length === 0
      ? <p className={styles.memoryEmpty}>משחק הזיכרון צריך לפחות ארבע מדבקות שונות באלבום. פגשו עוד דמויות ברחובות, ואז חזרו לשחק.</p>
      : <>
        {(pairs === null || state.done) && sizes.length > 1 && <div className={styles.memorySizes} role="group" aria-label="כמה קלפים?">
          <span className={styles.memoryAsk}>כמה קלפים?</span>
          {MEMORY_SIZES.filter(s => sizes.includes(s.pairs)).map(s => <button key={s.pairs} type="button"
            className={pairs === s.pairs ? styles.primary : styles.soft} aria-pressed={pairs === s.pairs}
            onClick={() => start(s.pairs)}>{s.label} <b dir="ltr">{s.pairs * 2}</b></button>)}
        </div>}
        {pairs !== null && state.cards.length > 0 && <>
          <p className={styles.memoryBar}>
            <span>זוגות <b dir="ltr">{found}/{total}</b></span>
            <span>ניסיונות <b dir="ltr">{state.moves}</b></span>
          </p>
          <div ref={board} className={styles.memoryBoard} data-pairs={total} data-calm={calm || undefined} role="group" aria-label="הקלפים">
            {state.cards.map((_, i) => {
              const view = cardView(state, i)
              const style = view.sticker ? stickerStyle(view.sticker) : null
              return <button key={i} type="button" className={styles.memoryCard} data-face={view.face}
                aria-label={view.label} aria-disabled={view.face !== 'down' || state.up.length === 2 || undefined}
                onClick={() => apply({ type: 'flip', index: i })}>
                {view.face === 'down' || !style
                  ? <span className={styles.memoryBack} aria-hidden><span className={styles.memoryBackMark}>◆</span></span>
                  : <span className={styles.memoryFace} aria-hidden>
                    <SpriteArt style={style} scale={wide ? 3 : 2} className={styles.memoryArt} />
                    <span className={styles.memoryName}>{view.name ? keepWords(view.name) : '\u00a0'}</span>
                  </span>}
              </button>
            })}
          </div>
          <p className={styles.memoryStatus} role="status">{status}</p>
          {state.done && <div className={styles.memoryEnd}>
            <button ref={again} type="button" className={styles.primary} onClick={() => start(pairs)}>שוב</button>
            <button type="button" className={styles.soft} onClick={onClose}>סגירה</button>
          </div>}
        </>}
      </>}
  </Sheet>
}
