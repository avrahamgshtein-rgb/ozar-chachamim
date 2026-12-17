'use client'

import { useEffect, useMemo, useRef } from 'react'
import { HALL_H, HALL_LAMP, HALL_PALETTE, HALL_W, hallRects, type HallRect } from './hallArt'
import { HALL_PART_ORDER, type HallPartId } from './hallTypes'

const GLOW_MS = 900
const LAMP_RINGS = [{ r: 14, a: .08 }, { r: 10, a: .12 }, { r: 6, a: .18 }]

/**
 * The Beit Midrash as a plain canvas, scaled up with `image-rendering: pixelated`.
 * The part just built glows for under a second and the lamp alone flickers;
 * both are off when `calm` or the visitor prefers reduced motion. Nothing is
 * allocated in the frame loop: the rectangles are made once per `built`.
 */
export function HallCanvas({ built, calm, label }: { built: Record<HallPartId, boolean>; calm: boolean; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const rects = useMemo<HallRect[]>(() => hallRects(built), [built])
  const lampOn = built.lamp
  const before = useRef<Record<HallPartId, boolean> | null>(null)
  const glow = useRef<{ part: HallPartId | null; since: number }>({ part: null, since: 0 })

  useEffect(() => {
    const prev = before.current
    before.current = { ...built }
    if (prev) for (const part of HALL_PART_ORDER) if (built[part] && !prev[part]) glow.current = { part, since: performance.now() }
  }, [built])

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    ctx.imageSmoothingEnabled = false
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const still = calm || reduced
    let raf = 0
    const draw = (now: number) => {
      ctx.clearRect(0, 0, HALL_W, HALL_H)
      for (let i = 0; i < rects.length; i++) {
        const r = rects[i]
        ctx.fillStyle = r.color
        ctx.fillRect(r.x, r.y, r.w, r.h)
      }
      const { x, y, w, h } = HALL_LAMP
      if (lampOn) {
        const flick = still ? 1 : 0.75 + 0.25 * Math.sin(now / 130) * Math.sin(now / 47 + 1)
        ctx.fillStyle = HALL_PALETTE.lampLight
        for (let i = 0; i < LAMP_RINGS.length; i++) {
          const ring = LAMP_RINGS[i]
          ctx.globalAlpha = ring.a * flick
          const s = ring.r
          ctx.fillRect(x + w / 2 - s, y + h / 2 - s, 2 * s, 2 * s)
        }
        ctx.globalAlpha = 1
      }
      const g = glow.current
      const age = now - g.since
      let active = false
      if (!still && g.part && age < GLOW_MS) {
        active = true
        ctx.fillStyle = HALL_PALETTE.lampLight
        ctx.globalAlpha = .6 * (1 - age / GLOW_MS)
        for (let i = 0; i < rects.length; i++) {
          const r = rects[i]
          if (r.part === g.part) ctx.fillRect(r.x, r.y, r.w, r.h)
        }
        ctx.globalAlpha = 1
      }
      return active
    }
    const tick = (now: number) => {
      const active = draw(now)
      raf = !still && (lampOn || active) ? requestAnimationFrame(tick) : 0
    }
    tick(performance.now())
    return () => { if (raf) cancelAnimationFrame(raf) }
  }, [rects, calm, lampOn])

  return (
    <canvas
      ref={ref}
      width={HALL_W}
      height={HALL_H}
      role="img"
      aria-label={label}
      style={{ width: '100%', maxWidth: HALL_W * 4, aspectRatio: `${HALL_W} / ${HALL_H}`, imageRendering: 'pixelated', display: 'block' }}
    />
  )
}
