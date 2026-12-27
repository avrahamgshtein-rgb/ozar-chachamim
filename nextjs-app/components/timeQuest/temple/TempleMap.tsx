'use client'

import { useEffect, useRef } from 'react'
import { MAP_GROUPS, starred, type TempleProgress } from './templeProgress'
import type { TempleScene, TempleSceneId } from './types'
import css from './Temple.module.css'

/**
 * The map of the windows: one big tile a place, under the part of the Temple it
 * belongs to. A scene that is not there has no tile.
 */
export function TempleMap({ scenes, progress, focusId, onOpen, onClose }: {
  scenes: TempleScene[]; progress: TempleProgress; focusId: TempleSceneId | null
  onOpen: (id: TempleSceneId) => void; onClose: () => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const shut = useRef(onClose)
  shut.current = onClose

  useEffect(() => {
    const tile = focusId ? box.current?.querySelector<HTMLElement>(`[data-place="${focusId}"]`) : null
    ;(tile ?? box.current)?.focus()
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      shut.current()
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [focusId])

  // A scene no group names still gets its tile, under the last heading.
  const grouped = new Set(MAP_GROUPS.flatMap(g => g.ids))
  const groups = MAP_GROUPS.map((group, i) => ({
    title: group.title,
    scenes: [
      ...group.ids.flatMap(id => scenes.filter(s => s.id === id)),
      ...(i === MAP_GROUPS.length - 1 ? scenes.filter(s => !grouped.has(s.id)) : []),
    ],
  })).filter(group => group.scenes.length)

  return <div className={css.map} ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label="מפת בית המקדש">
    <div className={css.mapInner}>
      <button type="button" className={css.back} onClick={onClose}>→ חזרה למשחק</button>
      <h1 className={css.mapTitle}>מפת בית המקדש</h1>
      <p className={css.mapLine}>בוחרים מקום, ונפתח חלון אל תוכו.</p>
      {groups.map(group => <section key={group.title}>
        <h2 className={css.group}>{group.title}</h2>
        <div className={css.tiles}>
          {group.scenes.map(scene => <button key={scene.id} type="button" data-place={scene.id} className={css.tile} onClick={() => onOpen(scene.id)}>
            <span className={css.tileTop}>
              <span className={css.access} data-access={scene.access}>{scene.access === 'walk' ? 'נכנסים' : 'מביטים'}</span>
              <span className={css.marks}>
                {progress.seen.includes(scene.id) && <span role="img" aria-label="ביקרתם כאן">✓</span>}
                {starred(progress, scene.id, scene.quiz.length) && <span role="img" aria-label="כל התשובות נכונות">⭐</span>}
              </span>
            </span>
            <strong>{scene.title}</strong>
            <span className={css.blurb}>{scene.blurb}</span>
          </button>)}
        </div>
      </section>)}
    </div>
  </div>
}
