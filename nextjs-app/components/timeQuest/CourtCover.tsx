'use client'

import { useEffect, useRef } from 'react'
import styles from './TimeQuest.module.css'

/** The dark fade in, before the scene changes under it. */
export const COVER_IN_MS = 300
/** And out again, over the new scene. */
export const COVER_OUT_MS = 400

/**
 * The short cover for going up into the Women's Court and back down (round 30):
 * a dark fade over the stage, `onSwitch` once it is dark (the integrator moves
 * the traveller there), then the fade out and `onDone`. Calm: both within one
 * frame, no animation. No sound and no speech.
 *
 * Only its own timers and frame are cleared on unmount. Under StrictMode's
 * double mount the first set is cleared before it fires and the second runs;
 * a ref keeps `onSwitch` and `onDone` to one call each per cover regardless.
 */
export function CourtCover({ calm, onSwitch, onDone }: { calm: boolean; onSwitch: () => void; onDone: () => void }) {
  const switched = useRef(false)
  const done = useRef(false)
  const cb = useRef({ onSwitch, onDone })
  cb.current = { onSwitch, onDone }
  useEffect(() => {
    const fireSwitch = () => { if (!switched.current) { switched.current = true; cb.current.onSwitch() } }
    const fireDone = () => { if (!done.current) { done.current = true; cb.current.onDone() } }
    if (calm) {
      const raf = requestAnimationFrame(() => { fireSwitch(); fireDone() })
      return () => cancelAnimationFrame(raf)
    }
    const a = setTimeout(fireSwitch, COVER_IN_MS)
    const b = setTimeout(() => { fireSwitch(); fireDone() }, COVER_IN_MS + COVER_OUT_MS)
    return () => { clearTimeout(a); clearTimeout(b) }
    // One cover per mount: a change of `calm` mid-cover does not restart it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return <div aria-hidden className={styles.courtCover} data-calm={calm ? '' : undefined}
    style={{ ['--cover-in' as string]: `${COVER_IN_MS}ms`, ['--cover-out' as string]: `${COVER_OUT_MS}ms` } as React.CSSProperties} />
}
