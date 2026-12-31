'use client'

// The bubble of an abbreviation (every `.bm-ab` button on the page): it opens under the word, follows it
// while any container scrolls (the page scrolls inside its own element, not the window), and closes on
// Escape, on a press anywhere else and on a second press of the same word.

import { useEffect, useLayoutEffect, useRef, useState } from 'react'

export function AbbrTip() {
  const [word, setWord] = useState<HTMLElement | null>(null)
  const tip = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const hit = (e.target as Element).closest?.<HTMLElement>('.bm-ab') ?? null
      setWord(open => (hit === open ? null : hit))
    }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setWord(null) }
    document.addEventListener('click', onClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('click', onClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [])

  useLayoutEffect(() => {
    const box = tip.current
    if (!word || !box) return
    const place = () => {
      const r = word.getBoundingClientRect()
      const width = box.offsetWidth
      const page = document.documentElement.clientWidth
      box.style.left = `${Math.max(8, Math.min(page - width - 8, r.left + r.width / 2 - width / 2))}px`
      const under = r.bottom + 6
      box.style.top = `${under + box.offsetHeight > window.innerHeight ? r.top - box.offsetHeight - 6 : under}px`
    }
    place()
    word.setAttribute('aria-describedby', 'bm-tip')
    // capture: scroll events of an inner container do not bubble
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    return () => {
      word.removeAttribute('aria-describedby')
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
    }
  }, [word])

  return (
    <div ref={tip} id="bm-tip" role="status" className={word ? 'bm-tip' : 'bm-tip bm-tip-closed'}>
      {word?.dataset.t}
    </div>
  )
}
