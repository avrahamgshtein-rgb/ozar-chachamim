import { test } from 'node:test'
import { ok, equal, deepEqual } from 'node:assert/strict'
import {
  LEVELS, UP, DOWN, levelAt, makeSum, choicesFor, sumText, pipsFor,
  freshGate, gradeGate, type GateState,
} from '../lib/numberGate'

/** A deterministic generator, so a failure here can be reproduced exactly. */
function rng(seed: number) {
  let s = seed >>> 0
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 }
}

test('a sum never asks for more than the rung teaches, and never for a negative answer', () => {
  for (const level of LEVELS) {
    const rnd = rng(level.step * 7919)
    for (let i = 0; i < 4000; i++) {
      const sum = makeSum(level, rnd)
      ok(sum.a >= 1 && sum.a <= level.cap, `a out of range on rung ${level.step}: ${sum.a}`)
      ok(sum.b >= 1, `b must be at least one: adding or taking nothing teaches nothing (${sum.b})`)
      ok(sum.answer >= 0, `a first-grader is never asked for a negative answer: ${sumText(sum)}`)
      ok(sum.answer <= level.cap, `the answer passes the rung's cap: ${sumText(sum)}`)
      if (sum.op === '+') equal(sum.a + sum.b, sum.answer, sumText(sum))
      else { equal(sum.a - sum.b, sum.answer, sumText(sum)); ok(sum.b < sum.a, 'takes away more than there is') }
      if (level.kind === 'add') equal(sum.op, '+')
      if (level.kind === 'sub') equal(sum.op, '−')
    }
  }
})

test('the three buttons hold the answer once, and two near neighbours', () => {
  for (const level of LEVELS) {
    const rnd = rng(level.step * 104729)
    for (let i = 0; i < 4000; i++) {
      const sum = makeSum(level, rnd)
      equal(sum.choices.length, 3, 'three buttons')
      equal(new Set(sum.choices).size, 3, `a number twice on the buttons: ${sum.choices}`)
      ok(sum.choices.includes(sum.answer), `the answer is not among the buttons: ${sumText(sum)}`)
      for (const c of sum.choices) {
        ok(c >= 0 && c <= level.cap, `a button outside the rung: ${c}`)
        // Near neighbours, so the child counts instead of picking the odd one out.
        ok(Math.abs(c - sum.answer) <= 3, `a button far from the answer: ${c} for ${sumText(sum)}`)
      }
    }
  }
})

test('the answer does not sit in the same place every time', () => {
  const seen = [0, 0, 0]
  const rnd = rng(31337)
  for (let i = 0; i < 3000; i++) {
    const sum = makeSum(levelAt(4), rnd)
    seen[sum.choices.indexOf(sum.answer)]++
  }
  for (const n of seen) ok(n > 3000 * .25, `the answer favours one button: ${seen}`)
})

test('nothing the child reads is a letter', () => {
  const rnd = rng(5)
  for (const level of LEVELS) for (let i = 0; i < 500; i++) {
    const sum = makeSum(level, rnd)
    // Digits, the two signs, equals, question mark and spaces: nothing else.
    ok(/^[0-9+−= ?]+$/.test(sumText(sum)), `a letter crept into the question: ${sumText(sum)}`)
    for (const c of sum.choices) ok(/^[0-9]+$/.test(String(c)), `a button is not a number: ${c}`)
  }
})

test('the counters match the sum, and a subtraction strikes out the part taken', () => {
  const rnd = rng(11)
  for (let i = 0; i < 1000; i++) {
    const add = makeSum(levelAt(2), rnd)
    deepEqual(pipsFor(add), { left: add.a, right: add.b, struck: false })
    const sub = makeSum(levelAt(3), rnd)
    deepEqual(pipsFor(sub), { left: sub.a, right: sub.b, struck: true })
    // Counting the counters has to give the answer, or the help lies to the child.
    equal(add.a + add.b, add.answer)
    equal(sub.a - sub.b, sub.answer)
  }
})

test('five right move up a rung; three wrong in a row carry the child back', () => {
  let s = freshGate()
  for (let i = 0; i < UP - 1; i++) s = gradeGate(s, true)
  equal(s.step, 1, 'four right is not yet a rung')
  equal(s.run, UP - 1)
  s = gradeGate(s, true)
  equal(s.step, 2, 'the fifth right moves up')
  equal(s.run, 0, 'the run starts again on the new rung')
  equal(s.solved, UP)
  equal(s.best, UP, 'the best run is the five that moved him up')

  // One wrong loses the run but not the rung.
  let t: GateState = { step: 3, run: 2, miss: 0, solved: 9, best: 4 }
  t = gradeGate(t, false)
  equal(t.step, 3)
  equal(t.run, 0)
  equal(t.miss, 1)
  for (let i = 1; i < DOWN; i++) t = gradeGate(t, false)
  equal(t.step, 2, 'three wrong in a row carry him back a rung')
  equal(t.miss, 0, 'and he starts the easier rung with a clean slate')

  // Never below the first rung, never above the last.
  let low = { step: 1, run: 0, miss: DOWN - 1, solved: 0, best: 0 }
  low = gradeGate(low, false)
  equal(low.step, 1, 'there is no rung below the first')
  let high = { step: LEVELS.length, run: UP - 1, miss: 0, solved: 0, best: 0 }
  high = gradeGate(high, true)
  equal(high.step, LEVELS.length, 'there is no rung above the last')
})

test('a right answer always counts, even at the top of the ladder', () => {
  let s: GateState = { step: LEVELS.length, run: 0, miss: 0, solved: 40, best: 9 }
  for (let i = 0; i < 20; i++) s = gradeGate(s, true)
  equal(s.solved, 60, 'every right answer is counted')
  ok(s.best >= 9, 'the best run is never lost')
})

test('the rungs run from adding within five to both within twenty', () => {
  equal(LEVELS[0].kind, 'add')
  equal(LEVELS[0].cap, 5)
  equal(LEVELS[LEVELS.length - 1].kind, 'both')
  equal(LEVELS[LEVELS.length - 1].cap, 20)
  // Caps never go backwards, so the ladder only gets harder.
  for (let i = 1; i < LEVELS.length; i++) ok(LEVELS[i].cap >= LEVELS[i - 1].cap, 'a rung got easier')
  equal(levelAt(0).step, 1, 'a broken save falls back to the first rung')
  equal(levelAt(99).step, LEVELS.length, 'a broken save cannot climb past the last')
})

test('choices hold up at the very edges of a rung', () => {
  const rnd = rng(77)
  for (const [answer, cap] of [[0, 5], [5, 5], [20, 20], [0, 20]] as const) {
    const c = choicesFor(answer, cap, rnd)
    equal(new Set(c).size, 3, `repeated button at answer ${answer} cap ${cap}: ${c}`)
    ok(c.includes(answer))
    for (const n of c) ok(n >= 0 && n <= cap, `button ${n} outside 0..${cap}`)
  }
})
