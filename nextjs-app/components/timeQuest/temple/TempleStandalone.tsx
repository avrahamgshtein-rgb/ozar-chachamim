'use client'

/**
 * The Temple windows on their own page: the traveller, the calm switch and the
 * read-aloud switch are the game's own saved choices; `?place=<id>` opens that
 * window at once; closing goes to the game.
 */
import { useEffect, useState } from 'react'
import type { HeroKey } from '../heroes'
import { loadCalm, loadHero, loadVoice } from '../progress'
import { templeScene } from './scenes'
import { TempleVisit } from './TempleVisit'
import type { TempleSceneId } from './types'

interface Choices { hero: HeroKey; calm: boolean; autoRead: boolean; initial: TempleSceneId | null }

export function TempleStandalone() {
  // Read after mount: the server knows none of it.
  const [choices, setChoices] = useState<Choices | null>(null)
  useEffect(() => {
    const place = new URLSearchParams(window.location.search).get('place')
    setChoices({
      hero: loadHero() ?? 'saltiel',
      calm: loadCalm() ?? window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      autoRead: loadVoice(),
      initial: (place && templeScene(place as TempleSceneId)?.id) || null,
    })
  }, [])
  if (!choices) return null
  return <TempleVisit {...choices} onClose={() => window.location.assign('/he/time-quest')} />
}
