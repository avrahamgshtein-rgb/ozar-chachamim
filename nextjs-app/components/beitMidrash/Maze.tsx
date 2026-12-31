'use client'

// The maze of the parable: the walker sees only what is near him, until he asks the one who stands on the
// balcony in the middle. All its words come from the data; no way is drawn before it is asked for.

import { useState, type KeyboardEvent } from 'react'
import type { MazeData } from '@/lib/beitMidrashTypes'
import { CELL, centre, mazePath, passages, wallPath } from '@/lib/beitMidrashMaze'

const PAD: Array<{ d: string; arrow: string; key: string; at: string }> = [
  { d: '0,-1', arrow: '▲', key: 'ArrowUp', at: 'col-start-2 row-start-1' },
  { d: '-1,0', arrow: '◀', key: 'ArrowLeft', at: 'col-start-1 row-start-2' },
  { d: '0,1', arrow: '▼', key: 'ArrowDown', at: 'col-start-2 row-start-2' },
  { d: '1,0', arrow: '▶', key: 'ArrowRight', at: 'col-start-3 row-start-2' },
]

export function Maze({ maze }: { maze: MazeData }) {
  const [walk, setWalk] = useState({ at: maze.start, steps: 0, shown: false, message: '' })
  const side = maze.size * CELL
  const [x, y] = walk.at

  const go = (d: string) => {
    const [dx, dy] = d.split(',').map(Number)
    setWalk(w => {
      const next = [w.at[0] + dx, w.at[1] + dy]
      if (!passages(maze.edges)(w.at, next)) return { ...w, message: maze.wall }
      const steps = w.steps + 1
      const arrived = next[0] === maze.goal[0] && next[1] === maze.goal[1]
      return {
        at: next,
        steps,
        shown: arrived || w.shown,
        message: arrived ? `${maze.arrivedBefore}${steps}${maze.arrivedAfter}` : `${steps}${maze.steps}`,
      }
    })
  }

  const onKeyDown = (e: KeyboardEvent) => {
    const hit = PAD.find(p => p.key === e.key)
    if (!hit) return
    e.preventDefault()
    go(hit.d)
  }

  return (
    <div className="bm-maze no-print" onKeyDown={onKeyDown}>
      <svg viewBox={`-4 -4 ${side + 8} ${side + 8}`} role="img" aria-label={maze.label} tabIndex={0}>
        <defs>
          <radialGradient id="bm-maze-light">
            <stop offset=".55" stopColor="#fff" />
            <stop offset="1" stopColor="#000" />
          </radialGradient>
          <mask id="bm-maze-mask">
            <rect x="-4" y="-4" width={side + 8} height={side + 8} fill="#000" />
            <circle cx={centre(x)} cy={centre(y)} r="38" fill="url(#bm-maze-light)" />
          </mask>
        </defs>
        <g mask={walk.shown ? undefined : 'url(#bm-maze-mask)'}>
          <rect x="-4" y="-4" width={side + 8} height={side + 8} fill="#d9c79c" />
          <path d={wallPath(maze.edges, maze.size)} fill="none" stroke="#1f5a35" strokeWidth="6" strokeLinecap="round" />
          <rect x={maze.goal[0] * CELL + 2} y={maze.goal[1] * CELL + 2} width={CELL - 4} height={CELL - 4} fill="#b4540a" />
          {walk.shown && (
            <path
              d={mazePath(maze.edges, walk.at, maze.goal).map((c, i) => `${i ? 'L' : 'M'}${centre(c[0])} ${centre(c[1])}`).join('')}
              fill="none" stroke="#b4540a" strokeWidth="3" strokeDasharray="5 4"
            />
          )}
        </g>
        <circle cx={centre(x)} cy={centre(y)} r="6" fill="#e8b84b" stroke="#0a0806" strokeWidth="2" />
      </svg>
      <div className="grid min-w-0 justify-items-start gap-3.5">
        <h3 className="font-serif text-2xl font-bold text-ink-50">{maze.title}</h3>
        <p className="text-ink-200">{maze.intro}</p>
        <div dir="ltr" role="group" aria-label={maze.padLabel} className="grid grid-cols-[repeat(3,3.25rem)] gap-1.5">
          {PAD.map(p => (
            <button key={p.d} type="button" aria-label={maze.directions[p.d]} onClick={() => go(p.d)}
              className={`${p.at} h-[3.25rem] rounded-lg border border-ink-500 bg-ink-800 text-xl text-ink-100`}>
              <span aria-hidden>{p.arrow}</span>
            </button>
          ))}
        </div>
        <button type="button" aria-pressed={walk.shown}
          onClick={() => setWalk(w => ({ ...w, shown: !w.shown, message: w.shown ? '' : maze.revealed }))}
          className="min-h-[46px] rounded-lg bg-gold-500 px-5 py-2 font-semibold text-ink-900">
          {walk.shown ? maze.back : maze.ask}
        </button>
        <p role="status" className="min-h-[3.3em] text-ink-300">{walk.message}</p>
      </div>
    </div>
  )
}
