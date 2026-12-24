'use client'

import { Sheet } from './Panels'
import { AZARA_NIGHT_ACTION, COURT_DAY_ACTION, COURT_NIGHT_ACTION, SCENE_CARDS, type SceneCardId } from './courtCards'
import styles from './TimeQuest.module.css'

/** The cards that turn the scene to night and back, and what their button says while it is day. */
const NIGHT_ACTION: Partial<Record<SceneCardId, string>> = {
  lamps: COURT_NIGHT_ACTION, night: COURT_NIGHT_ACTION,
  altar: AZARA_NIGHT_ACTION, azaraNight: AZARA_NIGHT_ACTION,
}

/** The badge names where the card's words come from: the Mishnah, the Torah, or both. */
function badgeOf(refs: string[]): string {
  if (refs.every(r => r.startsWith('משנה'))) return 'מן המשנה'
  if (refs.every(r => r.startsWith('תורה'))) return 'מן התורה'
  return 'מן המקורות'
}

/**
 * A place of the Women's Court (round 30) or of the Court of Israel (round 31):
 * its title, at most one framing line of ours, then the source's words, each
 * quote with its reference under it. `extra` is one more action (the way up
 * from the court's steps card).
 *
 * It never speaks on its own (the caller reads the card from the click that
 * opened it, as every card of the game), never stops speech from an effect
 * (Sheet's close does that), and sends no event: the integrator does.
 */
export function CourtSheet({ card, night, onNight, onDay, onClose, quiet, autoRead, extra }: {
  card: SceneCardId; night: boolean; onNight: () => void; onDay: () => void
  onClose: () => void; quiet?: boolean | null; autoRead?: boolean
  extra?: { label: string; onAction: () => void }
}) {
  const c = SCENE_CARDS[card]
  const nightAction = NIGHT_ACTION[card]
  return <Sheet title={c.title} badge={badgeOf(c.quotes.map(q => q.ref))} onClose={onClose} quiet={quiet} autoRead={autoRead} speech={{ kind: 'court', card: c }}>
    {c.lead && <p className={styles.courtLead}>{c.lead}</p>}
    {c.quotes.map((q, i) => <figure key={i} className={styles.courtQuote}>
      <blockquote className={styles.speech}>{q.text}</blockquote>
      <figcaption className={styles.courtRef}>{q.ref}</figcaption>
    </figure>)}
    {(nightAction || extra) && <div className={styles.courtActions}>
      {nightAction && (night
        ? <button type="button" className={styles.soft} onClick={onDay}>{COURT_DAY_ACTION}</button>
        : <button type="button" className={styles.primary} onClick={onNight}>{nightAction}</button>)}
      {extra && <button type="button" className={styles.primary} onClick={extra.onAction}>{extra.label}</button>}
    </div>}
  </Sheet>
}
