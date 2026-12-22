'use client'

import { useEffect, useRef, useState } from 'react'
import styles from './TimeQuest.module.css'
import { FIGURE_CROP, LARGE_QUERY, MEDIUM_QUERY, PICTURE_PX, figureScale, type Picture } from './dialogue'
import { SHEET_H, SHEET_W, buildSheet, frameOf, type FigureStyle } from './figures'

/** The largest picture the screen has room for; a phone gets the smallest. */
function usePictureSize(): number {
  const [size, setSize] = useState<number>(PICTURE_PX.narrow)
  useEffect(() => {
    const large = window.matchMedia(LARGE_QUERY)
    const medium = window.matchMedia(MEDIUM_QUERY)
    const sync = () => setSize(large.matches ? PICTURE_PX.large : medium.matches ? PICTURE_PX.medium : PICTURE_PX.narrow)
    sync()
    large.addEventListener('change', sync)
    medium.addEventListener('change', sync)
    return () => { large.removeEventListener('change', sync); medium.removeEventListener('change', sync) }
  }, [])
  return size
}

/** The character's own pixel figure, facing the player, at a whole-number scale. */
function Figure({ picture, box }: { picture: Extract<Picture, { kind: 'figure' }>; box: number }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const scale = figureScale(box)
  const side = FIGURE_CROP.size * scale
  useEffect(() => {
    const el = canvas.current
    const ctx = el?.getContext('2d')
    if (!el || !ctx) return
    ctx.imageSmoothingEnabled = false
    ctx.clearRect(0, 0, side, side)
    const sprite = frameOf(buildSheet(picture.style), 'south', 0)
    ctx.drawImage(sprite, -FIGURE_CROP.x * scale, -FIGURE_CROP.y * scale, sprite.width * scale, sprite.height * scale)
  }, [picture.style, scale, side])
  // Decorative: the name is read beside it, and a pixel figure is not a portrait.
  return <canvas ref={canvas} className={styles.figureArt} width={side} height={side} aria-hidden
    style={{ width: side, height: side, ['--px' as string]: `${scale}px` }} data-figure-scale={scale} />
}

/**
 * The picture at the head of a dialogue window. A portrait is the 384 px file
 * with its episode credit under it (never a literal string: see lib/portraits.ts);
 * a character with none is shown as the figure that stands in the street.
 */
export function CharacterPicture({ picture, accent, react }: { picture: Picture; accent: string; react?: { ok: boolean; n: number } | null }) {
  const box = usePictureSize()
  return <figure className={styles.dlgPic} style={{ ['--accent' as string]: accent }}
    data-picture={picture.kind}>
    {/* The outer box answers back (a hop and a glow, or a small shake) and holds the
        ring that lights as the window opens; two alternating animation names let
        the same answer replay without remounting the picture. */}
    <div className={styles.dlgReact} data-react={react ? `${react.ok ? 'yes' : 'no'}${react.n % 2 ? 'A' : 'B'}` : undefined}>
    <div className={styles.dlgFrame} style={{ width: box, height: box, minHeight: box, flex: "none" }}>
      {picture.kind === 'portrait'
        ? <img src={picture.src} alt={picture.alt} width={box} height={box} decoding="async"
          data-portrait-kind={picture.photo ? 'photo' : 'illustration'} />
        : <Figure picture={picture} box={box} />}
    </div>
    </div>
    {picture.kind === 'portrait' && <figcaption>
      <a href={picture.href} data-portrait-credit>{picture.credit}</a>
    </figcaption>}
  </figure>
}

/**
 * A character's street figure at a whole-number scale, outside a dialogue
 * window (round 28): the target in the objective pill (head and shoulders) and
 * the two travellers on the opening (whole). Decorative: the name stands beside it.
 */
export const SILHOUETTE = '#3a2f1e'

export function SpriteArt({ style, scale, whole = false, className, silhouette = false }: { style: FigureStyle; scale: number; whole?: boolean; className?: string
  /** A flat dark shape of the same figure: a sticker not earned yet (round 29). */
  silhouette?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const w = (whole ? SHEET_W : FIGURE_CROP.size) * scale
  const h = (whole ? SHEET_H : FIGURE_CROP.size) * scale
  useEffect(() => {
    const el = canvas.current
    const ctx = el?.getContext('2d')
    if (!el || !ctx) return
    ctx.imageSmoothingEnabled = false
    ctx.clearRect(0, 0, w, h)
    const sprite = frameOf(buildSheet(style), 'south', 0)
    const ox = whole ? 0 : -FIGURE_CROP.x * scale, oy = whole ? 0 : -FIGURE_CROP.y * scale
    ctx.drawImage(sprite, ox, oy, sprite.width * scale, sprite.height * scale)
    if (silhouette) {
      ctx.globalCompositeOperation = 'source-in'
      ctx.fillStyle = SILHOUETTE
      ctx.fillRect(0, 0, w, h)
      ctx.globalCompositeOperation = 'source-over'
    }
  }, [style, scale, whole, w, h, silhouette])
  return <canvas ref={canvas} className={className} width={w} height={h} aria-hidden
    style={{ width: w, height: h, imageRendering: 'pixelated' }} />
}
