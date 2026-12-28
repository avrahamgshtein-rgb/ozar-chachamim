'use client'

/**
 * The whole visit: a full-screen layer above the game showing the map, or one
 * window. It keeps its own small record (templeProgress) and sends nothing:
 * `onEvent` tells the caller what happened, by stage and place only.
 */
import { useEffect, useRef, useState } from 'react'
import { stopSpeaking } from '../voice'
import type { HeroKey } from '../heroes'
import { TEMPLE_SCENES, templeScene } from './scenes'
import { TempleMap } from './TempleMap'
import { TempleWindow, speakEntry } from './TempleWindow'
import { loadTempleProgress, saveTempleProgress, withQuiz, withSeen, withWatched, type TempleProgress } from './templeProgress'
import type { TempleSceneId } from './types'
import css from './Temple.module.css'

export type TempleStage = 'map' | 'open' | 'service' | 'quiz'

export function TempleVisit({ hero, calm, autoRead, initial, onClose, onEvent }: {
  hero: HeroKey; calm: boolean; autoRead: boolean; initial?: TempleSceneId | null
  onClose: () => void; onEvent?: (stage: TempleStage, place?: TempleSceneId) => void
}) {
  const [progress, setProgress] = useState<TempleProgress>(loadTempleProgress)
  const [here, setHere] = useState<{ id: TempleSceneId; first: boolean } | null>(() =>
    initial && templeScene(initial) ? { id: initial, first: !loadTempleProgress().seen.includes(initial) } : null)
  const [came, setCame] = useState<TempleSceneId | null>(null)
  const scene = here ? templeScene(here.id) : undefined

  const record = (change: (p: TempleProgress) => TempleProgress) => setProgress(old => {
    const next = change(old)
    if (next !== old) saveTempleProgress(next)
    return next
  })

  const open = (id: TempleSceneId) => {
    const target = templeScene(id)
    if (!target) return
    const first = !progress.seen.includes(id)
    // Spoken here, inside the click that opens the window (iOS needs that).
    if (first) speakEntry(target, hero, autoRead)
    record(p => withSeen(p, id))
    setHere({ id, first })
    onEvent?.('open', id)
  }

  // What the visit opened on, told once (development mounts effects twice).
  const told = useRef(false)
  useEffect(() => {
    if (told.current) return
    told.current = true
    if (here) { record(p => withSeen(p, here.id)); onEvent?.('open', here.id) }
    else onEvent?.('map')
  })

  return <div className={css.layer} dir="rtl" lang="he" data-calm={calm || undefined}>
    {scene && here
      ? <TempleWindow key={scene.id} scene={scene} hero={hero} calm={calm} autoRead={autoRead} first={here.first}
        onMap={() => { setCame(here.id); setHere(null); onEvent?.('map') }}
        onGo={open}
        onWatched={service => record(p => withWatched(p, scene.id, service))}
        onQuizDone={right => record(p => withQuiz(p, scene.id, right))}
        onService={() => onEvent?.('service', scene.id)}
        onQuiz={() => onEvent?.('quiz', scene.id)} />
      : <TempleMap scenes={TEMPLE_SCENES} progress={progress} focusId={came} onOpen={open} onClose={() => { stopSpeaking(); onClose() }} />}
  </div>
}
