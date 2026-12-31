'use client'

// The working part of a study page: the tabs of the sugyot, the two ways of learning ("עשר דקות" with the
// explanations, "עיון" without) and the one bubble that opens an abbreviation.

import { useState, type KeyboardEvent } from 'react'
import type { Sugya, Voice } from '@/lib/beitMidrashTypes'
import { SugyaPanel } from './SugyaPanel'
import { AbbrTip } from './AbbrTip'

export function StudyDesk({ sageId, sugyot, voices }: { sageId: string; sugyot: Sugya[]; voices: Record<string, Voice> }) {
  const [tab, setTab] = useState(0)
  const [iyun, setIyun] = useState(false)

  // right to left: the next tab is on the left
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const n = sugyot.length
    const to = e.key === 'ArrowLeft' ? (tab + 1) % n
      : e.key === 'ArrowRight' ? (tab + n - 1) % n
      : e.key === 'Home' ? 0
      : e.key === 'End' ? n - 1
      : null
    if (to === null) return
    e.preventDefault()
    setTab(to)
    e.currentTarget.querySelectorAll<HTMLButtonElement>('[role=tab]')[to]?.focus()
  }

  return (
    <div className={iyun ? 'bm-iyun' : undefined}>
      <div className="no-print mb-6 mt-12 flex flex-wrap items-center justify-between gap-2.5">
        <div role="tablist" aria-label="סוגיות" onKeyDown={onKeyDown} className="flex flex-wrap rounded-xl bg-ink-800 p-1">
          {sugyot.map((s, i) => (
            <button key={s.id} type="button" role="tab" id={`bm-tab-${s.id}`} aria-controls={`bm-${s.id}`}
              aria-selected={i === tab} tabIndex={i === tab ? 0 : -1} onClick={() => setTab(i)} className="bm-switch">
              {s.tab}
            </button>
          ))}
        </div>
        <div role="group" aria-label="דרך הלימוד" className="flex rounded-xl bg-ink-800 p-1">
          <button type="button" aria-pressed={!iyun} onClick={() => setIyun(false)} className="bm-switch">עשר דקות</button>
          <button type="button" aria-pressed={iyun} onClick={() => setIyun(true)} className="bm-switch">עיון</button>
        </div>
      </div>
      {sugyot.map((s, i) => <SugyaPanel key={s.id} sageId={sageId} sugya={s} voices={voices} hidden={i !== tab} />)}
      <AbbrTip />
    </div>
  )
}
