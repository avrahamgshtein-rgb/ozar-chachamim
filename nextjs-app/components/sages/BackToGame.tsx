'use client'

import { useEffect, useState } from 'react'
import { BACK_TO_GAME, GAME_PATH, cameFromGame } from '@/lib/backToGame'
import type { Locale } from '@/lib/types'

/**
 * "Back to the game", for a visitor who came to this page out of the children's game (lib/backToGame.ts); nothing for
 * anyone else. It floats at the foot of the screen, so it is in sight wherever the page is scrolled, on the side
 * away from the chat's button and above the read-aloud player's place.
 */
export function BackToGame({ locale }: { locale: Locale }) {
  const [show, setShow] = useState(false)
  useEffect(() => { setShow(cameFromGame()) }, [])
  if (!show) return null
  return (
    <a href={GAME_PATH} data-back-to-game
      className="no-print fixed bottom-[5.25rem] end-4 z-40 flex min-h-12 items-center gap-2 rounded-full border-2 border-[#7a4d12] bg-[#ffd36b] px-4 font-sans text-base font-bold text-[#241a07] shadow-2xl transition-transform hover:scale-105 focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[#7a4d12] motion-reduce:hover:scale-100 md:end-6">
      <span aria-hidden>🎮</span>{BACK_TO_GAME[locale]}
    </a>
  )
}
