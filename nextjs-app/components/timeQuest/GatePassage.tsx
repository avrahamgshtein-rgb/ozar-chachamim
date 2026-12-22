'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Period } from '@/lib/types'
import styles from './TimeQuest.module.css'
import { GATE, canSkip, gateFrame, gateLength, gatePhase, gateText, gateWalkers, switchTime, type GateText } from './gate'
import { SHEET_H, SHEET_W, buildSheet, frameOf, type FigureStyle } from './figures'
import { buzz, playCue, stopCue } from './sfx'
import { viewSize } from './world'

export interface GateStation { period: Period; era: string; name: string; years: string }

/**
 * The passage through the gate of time, laid over the stage while it runs
 * (gate.ts holds what is drawn and when; this only paints it and keeps time).
 *
 * The overlay is aria-hidden: the status line under it says "the gate opened"
 * as before. It never starts or stops speech, and nothing here is stopped from
 * an effect cleanup but its own animation frame and listeners.
 */
export function GatePassage({ from, to, n, total, calm, hero, mate, onSwitch, onDone }: {
  from: GateStation; to: GateStation; n: number; total: number; calm: boolean
  /** The traveller and his companion, drawn crossing (the street's own figures). */
  hero: FigureStyle; mate: FigureStyle
  /** Put the next station on the stage (called once, under cover). */
  onSwitch: () => void
  /** The passage is over (or was skipped): the overlay goes. */
  onDone: () => void
}) {
  const host = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const start = useRef<number | null>(null)
  const frozen = useRef<number | null>(null)
  const switched = useRef(false)
  const arrived = useRef(false)
  const ended = useRef(false)
  const size = useRef({ w: 240, h: 135 })
  const [text, setText] = useState<GateText>(() => gateText(0, calm, from, to, n, total))
  const textKey = useRef('')
  const props = useRef({ from, to, n, total, calm, onSwitch, onDone })
  props.current = { from, to, n, total, calm, onSwitch, onDone }
  // The same sheets the street draws them from: there is no second traveller.
  const sheets = useMemo(() => typeof document === 'undefined' ? null : { hero: buildSheet(hero), mate: buildSheet(mate) }, [hero, mate])
  const sheetsRef = useRef(sheets)
  sheetsRef.current = sheets

  const elapsed = () => frozen.current ?? (start.current === null ? 0 : performance.now() - start.current)

  const doSwitch = useCallback(() => {
    if (switched.current) return
    switched.current = true
    props.current.onSwitch()
  }, [])

  const finish = useCallback((skipped: boolean) => {
    if (ended.current) return
    ended.current = true
    doSwitch()
    if (skipped) stopCue()
    props.current.onDone()
  }, [doSwitch])

  const paint = useCallback((t: number) => {
    const p = props.current
    const c = canvas.current, ctx = c?.getContext('2d')
    if (c && ctx) {
      const { w, h } = size.current
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h }
      ctx.imageSmoothingEnabled = false
      ctx.clearRect(0, 0, w, h)
      const frame = gateFrame(t, w, h, { from: p.from.period, to: p.to.period }, p.calm)
      if (frame.dim > 0) { ctx.fillStyle = `rgba(4,5,8,${frame.dim})`; ctx.fillRect(0, 0, w, h) }
      for (const r of frame.rects) { ctx.fillStyle = r.color; ctx.fillRect(r.x, r.y, r.w, r.h) }
      const made = sheetsRef.current
      if (made) {
        const walkers = gateWalkers(t, w, h, p.calm).sort((a, b) => a.y - b.y)
        for (const one of walkers) {
          const sprite = frameOf(made[one.who], one.facing, one.frame)
          const dw = Math.round(SHEET_W * one.scale), dh = Math.round(SHEET_H * one.scale)
          ctx.drawImage(sprite, Math.round(one.x - dw / 2), Math.round(one.y - dh + 3 * one.scale), dw, dh)
        }
      }
      if (frame.flash) {
        ctx.globalAlpha = frame.flash.alpha
        ctx.fillStyle = frame.flash.color
        ctx.fillRect(0, 0, w, h)
        ctx.globalAlpha = 1
      }
    }
    const next = gateText(t, p.calm, p.from, p.to, p.n, p.total)
    const key = JSON.stringify(next)
    if (key !== textKey.current) { textKey.current = key; setText(next) }
    const phase = gatePhase(t, p.calm)
    if (host.current && phase !== 'done') host.current.dataset.questGate = phase
  }, [])

  // The buffer is the world's own size for this stage, so a gate pixel is a
  // street pixel.
  useEffect(() => {
    const el = host.current
    if (!el) return
    const measure = () => {
      const box = el.getBoundingClientRect()
      if (box.width > 0) size.current = viewSize(box.width, box.height || box.width * .5625)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // The sound and the first buzz belong to the moment the passage starts, once
  // (React runs an effect twice in development; nothing here is undone).
  const begun = useRef(false)
  useEffect(() => {
    if (begun.current || props.current.calm) return
    begun.current = true
    playCue('gate')
    buzz(20)
  }, [])

  useEffect(() => {
    if (start.current === null) start.current = performance.now()
    let raf = 0
    const tick = () => {
      const t = elapsed()
      const p = props.current
      if (t >= switchTime(p.calm)) doSwitch()
      if (!p.calm && !arrived.current && t >= GATE.through) { arrived.current = true; buzz([30, 40, 30]) }
      if (t >= gateLength(p.calm) && frozen.current === null) { finish(false); return }
      paint(t)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [doSwitch, finish, paint])

  // Skip: any key, click or tap, once the answer's own tap is over.
  useEffect(() => {
    const skip = (event: Event) => {
      if (!canSkip(elapsed(), props.current.calm) && frozen.current === null) {
        // Too early: swallow it, so the tail of the answer click is not a skip.
        if (event.type === 'keydown') event.stopPropagation()
        return
      }
      event.stopPropagation()
      if (event.type === 'keydown') event.preventDefault()
      finish(true)
    }
    const el = host.current
    window.addEventListener('keydown', skip, true)
    el?.addEventListener('pointerdown', skip)
    return () => { window.removeEventListener('keydown', skip, true); el?.removeEventListener('pointerdown', skip) }
  }, [finish])

  // A way for a browser check to photograph one moment. Inert in production.
  useEffect(() => {
    if (process.env.NODE_ENV === 'production') return
    const el = host.current as (HTMLDivElement & { questGateAt?: (ms: number) => void }) | null
    if (!el) return
    el.questGateAt = (ms: number) => {
      frozen.current = Math.max(0, Math.min(ms, gateLength(props.current.calm) - 1))
      if (frozen.current >= switchTime(props.current.calm)) doSwitch()
      paint(frozen.current)
    }
    return () => { delete el.questGateAt }
  }, [doSwitch, paint])

  return <div ref={host} className={styles.gate} aria-hidden="true" data-quest-gate="open">
    <canvas ref={canvas} className={styles.gateCanvas} />
    {text.card && <div className={styles.gateCard}>
      <p className={styles.gateCardTitle}>{text.card.title}</p>
      <p className={styles.gateCardEra}>{text.card.era}</p>
    </div>}
    {(text.era || text.count) && <div className={styles.gateText}>
      {text.era && <p key={text.era} className={styles.gateEra}>{text.era}</p>}
      {text.count && <p className={styles.gateCount}>{text.count}</p>}
    </div>}
    {text.arrive && <div className={styles.gateArrive}>
      <p className={styles.gateName}>{text.arrive.name}</p>
      {text.arrive.years && <p className={styles.gateYears}>{text.arrive.years}</p>}
    </div>}
    {text.hint && <p className={styles.gateHint}>הקישו כדי לדלג</p>}
  </div>
}
