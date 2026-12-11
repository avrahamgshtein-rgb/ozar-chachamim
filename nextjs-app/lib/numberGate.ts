/**
 * The number gate: addition and subtraction for a child in the first grade, asked
 * without a single letter. The owner's children are learning it and find it hard,
 * and a word in the question is a second obstacle for a reader who is still
 * learning to read, so a sum here is digits, a sign and a question mark, and the
 * help beside it is counters to count. Nothing in this file produces a word.
 */

export type Op = '+' | '−'

/** One sum as it is asked: `a op b = ?`, with the answer among the choices. */
export type Sum = {
  a: number
  b: number
  op: Op
  answer: number
  choices: number[]
}

/** A rung of the ladder. `cap` is the largest number that may appear anywhere. */
export type Level = {
  /** 1-based, and what the row of dots counts. */
  step: number
  kind: 'add' | 'sub' | 'both'
  cap: number
}

/**
 * Addition first, then subtraction, then the two mixed, each within ten before
 * twenty: the order the first grade meets them in.
 */
export const LEVELS: Level[] = [
  { step: 1, kind: 'add', cap: 5 },
  { step: 2, kind: 'add', cap: 10 },
  { step: 3, kind: 'sub', cap: 10 },
  { step: 4, kind: 'both', cap: 10 },
  { step: 5, kind: 'add', cap: 20 },
  { step: 6, kind: 'sub', cap: 20 },
  { step: 7, kind: 'both', cap: 20 },
]

/** How many in a row move the child up a rung, and how many wrong move him down. */
export const UP = 5
export const DOWN = 3

export const levelAt = (step: number): Level =>
  LEVELS[Math.min(LEVELS.length, Math.max(1, Math.round(step))) - 1]

const pick = <T,>(list: T[], rnd: () => number): T => list[Math.floor(rnd() * list.length)]

/**
 * A sum the child can reach: nothing above the rung's cap, no answer below zero,
 * and never `a + 0` or `a − 0`, which teach nothing and read as a mistake.
 */
export function makeSum(level: Level, rnd: () => number): Sum {
  const op: Op = level.kind === 'add' ? '+' : level.kind === 'sub' ? '−' : rnd() < .5 ? '+' : '−'
  let a: number, b: number, answer: number
  if (op === '+') {
    a = 1 + Math.floor(rnd() * (level.cap - 1))
    b = 1 + Math.floor(rnd() * (level.cap - a))
    answer = a + b
  } else {
    a = 2 + Math.floor(rnd() * (level.cap - 1))
    b = 1 + Math.floor(rnd() * (a - 1))
    answer = a - b
  }
  return { a, b, op, answer, choices: choicesFor(answer, level.cap, rnd) }
}

/**
 * Three buttons: the answer and two near neighbours, so the child has to count
 * rather than tell a small number from a large one. Never below zero, never above
 * the rung's cap, never the same number twice.
 */
export function choicesFor(answer: number, cap: number, rnd: () => number): number[] {
  const out = [answer]
  const near = [-3, -2, -1, 1, 2, 3]
    .map(d => answer + d)
    .filter(n => n >= 0 && n <= cap)
  while (out.length < 3 && near.length) {
    const n = pick(near, rnd)
    if (!out.includes(n)) out.push(n)
    near.splice(near.indexOf(n), 1)
  }
  // A cap so low that three distinct numbers do not exist is not a real rung, but
  // the list must still hold the answer and nothing repeated.
  for (let n = 0; out.length < 3 && n <= cap; n++) if (!out.includes(n)) out.push(n)
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/** The sum as it is written on the gate. Digits and signs; never a letter. */
export const sumText = (sum: Sum): string => `${sum.a} ${sum.op} ${sum.b} = ?`

/**
 * The counters drawn under each side. For a subtraction the second row is the part
 * taken away, which is why it is drawn struck through rather than beside the first.
 */
export const pipsFor = (sum: Sum): { left: number; right: number; struck: boolean } =>
  sum.op === '+'
    ? { left: sum.a, right: sum.b, struck: false }
    : { left: sum.a, right: sum.b, struck: true }

export type GateState = { step: number; run: number; miss: number; solved: number; best: number }

export const freshGate = (): GateState => ({ step: 1, run: 0, miss: 0, solved: 0, best: 0 })

/**
 * What a press does. Right: the run grows and five in a row move up a rung. Wrong:
 * the run is lost and three wrong in a row move DOWN a rung, so a child who is
 * out of his depth is carried back rather than left to fail at the same gate.
 */
export function gradeGate(state: GateState, right: boolean): GateState {
  if (!right) {
    const miss = state.miss + 1
    return miss >= DOWN
      ? { ...state, run: 0, miss: 0, step: Math.max(1, state.step - 1) }
      : { ...state, run: 0, miss }
  }
  const run = state.run + 1
  const solved = state.solved + 1
  const best = Math.max(state.best, run)
  return run >= UP
    ? { step: Math.min(LEVELS.length, state.step + 1), run: 0, miss: 0, solved, best }
    : { ...state, run, miss: 0, solved, best }
}

const KEY = 'ozar-time-quest-numbers'

export function loadGate(): GateState {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null')
    if (!raw || typeof raw !== 'object') return freshGate()
    const num = (v: unknown, max: number) =>
      typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.round(v))) : 0
    return {
      step: Math.max(1, num(raw.step, LEVELS.length)),
      run: num(raw.run, UP),
      miss: num(raw.miss, DOWN),
      solved: num(raw.solved, 1e6),
      best: num(raw.best, 1e6),
    }
  } catch { return freshGate() }
}

export function saveGate(state: GateState) {
  try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* a locked store is a game without a record */ }
}
