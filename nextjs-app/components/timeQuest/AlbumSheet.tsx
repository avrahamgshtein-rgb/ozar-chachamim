'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { TimeStop } from '@/lib/timeQuest'
import styles from './TimeQuest.module.css'
import { Sheet } from './Panels'
import { SpriteArt } from './CharacterPicture'
import { hostStyle, localStyle } from './locals'
import { STREET_GRIDS, stickerName, streetLayout, stickerTilt, stickerView, type Album as AlbumData, type Sticker } from './album'
import type { FindKind } from './progress'
import { SCENES } from './scenes'

/** A hyphenated word (בא-גד) is one word: it is kept on one line. */
export const keepWords = (text: string) => text.split(/(\S*-\S*)/).map((part, i) => part.includes('-') ? <span key={i} className={styles.keepWord}>{part}</span> : part)

/** A wide screen gets the album as a spread: bigger figures, bigger names. */
const WIDE_QUERY = '(min-width: 900px) and (min-height: 600px)'
export function useWide(): boolean {
  const [wide, setWide] = useState(false)
  useEffect(() => {
    const q = window.matchMedia(WIDE_QUERY)
    const sync = () => setWide(q.matches)
    sync()
    q.addEventListener('change', sync)
    return () => q.removeEventListener('change', sync)
  }, [])
  return wide
}

/** The finds' own marks, as the station's checklist draws them. */
const FIND_MARK: Record<FindKind, string> = { clue: '◆', lore: '✦', object: '▧', find1: '✶', find2: '✶' }

/**
 * אלבום המסע (round 29): the journal as a sticker album, one page a station.
 * What a sticker says is decided in album.ts (`stickerView`); this only draws
 * it. An earned person opens that person's own card (the same card the street
 * opens); nothing new is written about anyone.
 */
export function AlbumSheet({ stops, album, page, onPage, index, fresh, onSeen, guestKey, streak, calm, onOpen, onOpenFind, onJump, onClose, onMemory, children }: {
  stops: TimeStop[]
  album: AlbumData
  page: number
  onPage: (n: number) => void
  /** The station the traveller stands in. */
  index: number
  /** Stickers earned during this visit and not yet seen in the album. */
  fresh: Set<string>
  onSeen: (keys: string[]) => void
  /** The day's guest's sticker key, when met today: it gets the golden frame. */
  guestKey: string | null
  streak: number
  calm: boolean
  onOpen: (s: Sticker) => void
  onOpenFind: (station: number, kind: FindKind) => void
  onJump: (station: number) => void
  onClose: () => void
  /** Round 31: the memory game, offered once a board can be dealt from the earned stickers. */
  onMemory?: () => void
  /** This station's story and checklist (round 28 moved them into the journal). */
  children?: React.ReactNode
}) {
  // What was new when the album opened stays marked while it is open: the dot
  // on the dashboard clears as a page is seen, the "חדש!" tab does not blink out.
  const [shownFresh] = useState(() => new Set(fresh))
  const p = album.pages[page]
  const last = album.pages.length - 1
  useEffect(() => {
    onSeen([p.host, ...p.locals, ...p.finds].filter(s => s.earned).map(s => s.key))
  }, [p, onSeen])
  const turn = (by: number) => onPage(Math.max(0, Math.min(last, page + by)))
  // A swipe: the finger moving right turns to the next page, as a Hebrew book turns.
  const swipe = useRef<number | null>(null)
  const stop = stops[page]
  const wide = useWide()
  // A find with no card of its own says its name for a moment when tapped.
  const [said, setSaid] = useState<string | null>(null)
  useEffect(() => {
    if (!said) return
    const t = window.setTimeout(() => setSaid(null), 2500)
    return () => window.clearTimeout(t)
  }, [said])
  useEffect(() => setSaid(null), [page])
  const scene = SCENES[stop.period]
  const street = useMemo(() => streetLayout(p.locals.map(s => s.earned && s.name ? stickerName(s.name) : null), wide ? STREET_GRIDS.wide : STREET_GRIDS.narrow), [p, wide])
  const sticker = (s: Sticker, n: number, big = false) => {
    const view = stickerView(s, n)
    const isNew = s.earned && shownFresh.has(s.key)
    const golden = s.earned && guestKey === s.key
    const style = s.kind === 'host' ? hostStyle(stop.period, stop.feminine)
      : s.kind === 'local' ? localStyle(stop.period, s.local ?? 0, s.feminine) : null
    const art = style
      ? <SpriteArt style={style} scale={big ? (wide ? 5 : 3) : (wide ? 3 : 2)} silhouette={!s.earned} className={styles.stickerArt} />
      : <span className={styles.stickerMark} aria-hidden>{s.earned ? FIND_MARK[s.id as FindKind] : '?'}</span>
    // A find carries no caption (a word that small is no word to a first-grader):
    // its name is in its accessible name and shows when it is tapped.
    const inner = <>
      {art}
      {style && !s.earned && <span className={styles.stickerAsk} aria-hidden>?</span>}
      {style && <span className={styles.stickerName} aria-hidden>{s.earned ? keepWords(view.text) : '\u00a0'}</span>}
      {isNew && <span className={styles.stickerNew} aria-hidden>חדש!</span>}
    </>
    const common = {
      className: styles.sticker,
      'data-kind': s.kind,
      'data-find': s.kind === 'find' ? s.id : undefined,
      'data-earned': s.earned ? '' : undefined,
      'data-big': big ? '' : undefined,
      // A long name takes two places in the street, so it stays two lines at full size.
      'data-long': s.kind === 'local' && street.long[n - 1] ? '' : undefined,
      'data-new': isNew ? '' : undefined,
      'data-guest': golden ? '' : undefined,
      style: { ['--tilt' as string]: `${s.earned ? stickerTilt(n, calm) : 0}deg` },
    }
    const card = s.kind !== 'find' || s.id === 'lore' || s.id === 'object'
    if (s.earned) return <button key={s.key} type="button" {...common} aria-label={view.label + (isNew ? ' (חדש)' : '') + (golden ? ' (אורח היום)' : '')}
      onClick={() => !card ? setSaid(view.label) : s.kind === 'find' ? onOpenFind(s.station, s.id as FindKind) : onOpen(s)}>{inner}</button>
    return <span key={s.key} {...common} role="img" aria-label={view.label}>{inner}</span>
  }
  const number = useMemo(() => String(page + 1).padStart(2, '0'), [page])
  return <Sheet title="אלבום המסע" onClose={onClose} wide className={styles.albumSheet}>
    <p className={styles.albumCover}>
      <span>מדבקות <b dir="ltr">{album.earned}/{album.total}</b></span>
      <span>מציאות <b dir="ltr">{album.finds}/{album.findsTotal}</b></span>
      <span>תחנות <b dir="ltr">{album.stations}/{album.stationsTotal}</b></span>
      {streak > 0 && <span className={styles.albumStreak}>🔥 <b dir="ltr">{streak}</b> {streak === 1 ? 'יום' : 'ימים ברצף'}</span>}
      {onMemory && <button type="button" className={`${styles.primary} ${styles.albumMemory}`} onClick={onMemory}>🃏 משחק הזיכרון</button>}
    </p>
    {/* Each page is its station's: the band in that century's colours, its number large. */}
    <div className={styles.albumPage} data-reached={p.reached ? '' : undefined}
      style={{ ['--era-glow' as string]: scene.glow, ['--era-tint' as string]: scene.tint, ['--era-robe' as string]: scene.guide.robe, ['--era-shade' as string]: scene.guide.shade }}
      onKeyDown={e => { if (e.key === 'ArrowLeft') { e.preventDefault(); turn(1) } if (e.key === 'ArrowRight') { e.preventDefault(); turn(-1) } }}
      onPointerDown={e => { swipe.current = e.clientX }}
      onPointerUp={e => { const from = swipe.current; swipe.current = null; if (from === null) return; const dx = e.clientX - from; if (Math.abs(dx) > 50) turn(dx > 0 ? 1 : -1) }}>
      <div className={styles.albumNav}>
        <button type="button" className={styles.albumTurn} onClick={() => turn(-1)} disabled={page === 0} aria-label="לעמוד הקודם" aria-keyshortcuts="ArrowRight">
          <span aria-hidden>→</span>
        </button>
        <b dir="ltr" className={styles.albumNum}>{number}</b>
        <h3 className={styles.albumTitle}>
          {p.era}{p.reached && <span className={styles.albumScene}>{p.scene}</span>}
        </h3>
        {p.stamped && <span className={styles.albumStamp} role="img" aria-label="השער נפתח"
          style={{ ['--stamp' as string]: `${calm ? 0 : -12}deg` }}><span aria-hidden>✓</span></span>}
        <button type="button" className={styles.albumTurn} onClick={() => turn(1)} disabled={page === last} aria-label="לעמוד הבא" aria-keyshortcuts="ArrowLeft">
          <span aria-hidden>←</span>
        </button>
      </div>
      {/* One slim row: this station's story and tasks, or the way to travel to the page's station. */}
      {page === index && children ? <details className={styles.albumStory}>
        <summary>הסיפור והמשימות של התחנה</summary>
        {children}
      </details> : p.reached && page !== index
        ? <button type="button" className={`${styles.primary} ${styles.albumGo}`} onClick={() => { onJump(page); onClose() }}>לנסוע לתחנה ←</button>
        : null}
      <div className={styles.albumSpread}>
      <div className={styles.albumTop}>
        {sticker(p.host, 0, true)}
        <div className={styles.albumFinds} aria-label="מציאות">
          {p.finds.map((s, i) => sticker(s, i + 1))}
          {said && <span className={styles.albumSaid} role="status">{said}</span>}
        </div>
      </div>
      {p.locals.length > 0 && <div className={styles.albumGrid} aria-label="חכמי הרחוב"
        style={street.cols ? { gridTemplateColumns: `repeat(${street.cols}, minmax(0, 1fr))` } : undefined}>
        {p.locals.map((s, i) => sticker(s, i + 1))}
      </div>}
      </div>
    </div>
  </Sheet>
}
