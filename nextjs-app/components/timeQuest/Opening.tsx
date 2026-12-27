'use client'

import { useEffect, useRef, useState } from 'react'
import styles from './TimeQuest.module.css'
import { HEROES, HERO_KEYS, type HeroKey } from './heroes'
import { SpriteArt } from './CharacterPicture'
import type { SoundChoice } from './format'

/**
 * The game opens as a game (round 28): its name large, the two travellers of
 * the books as two picture cards side by side, and one choice about sound, made by the
 * child or the parent. Shown on a first visit only (format.ts::openingShown);
 * "change traveller" in the "more" panel opens the cards alone.
 *
 * Every word here is the game's own or the books' names (heroes.ts); nothing
 * is said about a sage.
 */
export function Opening({ mode, current, onPick, onStay }: {
  mode: 'first' | 'change'
  current: HeroKey | null
  /** The traveller chosen, and on a first visit the sound choice (made by its own press). */
  onPick: (key: HeroKey, sound: SoundChoice | null) => void
  onStay?: () => void
}) {
  const [chosen, setChosen] = useState<HeroKey | null>(null)
  const first = useRef<HTMLButtonElement>(null)
  const sound = useRef<HTMLButtonElement>(null)
  useEffect(() => { first.current?.focus() }, [])
  useEffect(() => { if (chosen) sound.current?.focus() }, [chosen])

  const pick = (key: HeroKey) => {
    if (mode === 'change') { onPick(key, null); return }
    setChosen(key)
  }

  return <div className={styles.opening} role="dialog" aria-modal="true" aria-label={mode === 'first' ? 'שערי הזמן: פתיחה' : 'בחירת דמות'}>
    {mode === 'first' && <h1 className={styles.openingTitle}>שערי <em>הזמן</em></h1>}
    <p className={styles.openingAsk}>במי לצאת לדרך?</p>
    <div className={styles.openingCards}>
      {HERO_KEYS.map((key, i) => {
        const h = HEROES[key]
        return <button type="button" key={key} ref={i === 0 ? first : undefined} className={styles.openingCard}
          data-on={(chosen ?? current) === key || undefined} aria-pressed={mode === 'first' ? chosen === key : current === key}
          aria-label={`${h.name} ו${h.companion}`}
          onClick={() => pick(key)}>
          <span className={styles.openingFigures} aria-hidden>
            <SpriteArt style={h.figure} scale={3} whole />
            <SpriteArt style={h.mate} scale={2} whole />
          </span>
          <span className={styles.openingName}>{h.name}</span>
          <span className={styles.openingLine}>ו{h.companion}</span>
        </button>
      })}
    </div>
    {mode === 'first' && chosen && <div className={styles.openingSound} role="group" aria-label="עם קול או בשקט">
      <button type="button" ref={sound} className={styles.openingGo} onClick={() => onPick(chosen, 'sound')}
        aria-label="עם קול: הקראה ומוזיקה">
        <span aria-hidden className={styles.openingGoPic}>🔊</span><span>עם קול</span>
      </button>
      <button type="button" className={styles.openingGo} data-quiet onClick={() => onPick(chosen, 'quiet')}
        aria-label="בשקט">
        <span aria-hidden className={styles.openingGoPic}>🔇</span><span>בשקט</span>
      </button>
    </div>}
    {mode === 'change' && onStay && current && <button type="button" className={styles.openingStay} onClick={onStay}>
      להישאר עם {HEROES[current].name}
    </button>}
  </div>
}
