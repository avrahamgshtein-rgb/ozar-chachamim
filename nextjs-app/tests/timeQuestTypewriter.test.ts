import { deepEqual, equal, ok } from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { getAllSages, getSageById } from '../lib/serverData'
import { buildTimeQuest } from '../lib/timeQuest'
import {
  PAUSE_SENTENCE_MS, TYPE_MAX_MS, TYPE_MS_PER_CHAR, CELEBRATE_MS, celebrateDelay, motionOff, shouldType, tapWhileTyping,
  typingAllowed, typingDuration, typingPlan, typingUnits, writtenPart,
} from '../components/timeQuest/typewriter'

const stops = buildTimeQuest(getSageById, getAllSages)
const lines = stops.flatMap(s => [s.bio, s.question, ...s.locals.map(l => l.bio)]).filter(Boolean)

test('the typed text is the text: every spoken line survives being cut and put back', () => {
  // 92 standing sages (round 23: a station promises only who its ground holds), 11 bios, 11 questions
  ok(lines.length >= 110)
  for (const line of lines) {
    equal(typingUnits(line).join(''), line)
    for (const n of [0, 1, 7, 10_000]) {
      const { written, rest } = writtenPart(line, n)
      equal(written + rest, line)
    }
  }
})

test('nikud stays with its letter', () => {
  const units = typingUnits('\u05e9\u05c1\u05b8\u05dc\u05d5\u05b9\u05dd')   // shin+dot+qamats, lamed, vav+holam, final mem
  equal(units.length, 4)
  ok(units[0].length === 3 && units[2].length === 2)
})

test('the schedule: one wait per unit, a beat after a sentence, never past the cap', () => {
  const plan = typingPlan('אב. גד')
  equal(plan.length, 6)
  equal(plan[0], TYPE_MS_PER_CHAR)
  equal(plan[2], TYPE_MS_PER_CHAR)            // the full stop itself is written at the normal pace; the beat comes after it
  equal(plan[3], TYPE_MS_PER_CHAR + PAUSE_SENTENCE_MS)
  for (const line of lines) {
    const d = typingDuration(line)
    ok(d <= TYPE_MAX_MS + 1e-6, `${line.slice(0, 20)}: ${d}`)
    ok(typingPlan(line).every(ms => ms > 0))
  }
  // A very long line is written faster, to fit.
  const long = 'מילה '.repeat(400)
  ok(Math.abs(typingDuration(long) - TYPE_MAX_MS) < 1e-6)
  equal(typingPlan('').length, 0)
})

test('the pace is a child\'s: the median line is a few seconds, the longest under the cap', () => {
  const d = lines.map(typingDuration).sort((a, b) => a - b)
  ok(d[Math.floor(d.length / 2)] < 6000)
  ok(d[d.length - 1] <= TYPE_MAX_MS + 1e-6)
})

test('reduced motion: either switch turns typing off, and so does the voice', () => {
  equal(motionOff(null, false), false)
  equal(motionOff(undefined, false), false)
  equal(motionOff(true, false), true)       // the game's own button
  equal(motionOff(null, true), true)        // the device's setting
  equal(motionOff(false, true), true)       // the button off does not undo the device
  equal(typingAllowed({ systemReduced: false, quiet: null, voice: false }), true)
  equal(typingAllowed({ systemReduced: false, quiet: true, voice: false }), false)
  equal(typingAllowed({ systemReduced: true, quiet: null, voice: false }), false)
  equal(typingAllowed({ systemReduced: false, quiet: null, voice: true }), false)
  equal(shouldType({ systemReduced: false, quiet: null, voice: false, text: '' }), false)
  equal(shouldType({ systemReduced: false, quiet: null, voice: false, text: 'שלום' }), true)
})

test('a tap while a line is written finishes it and is never also the press of a button', () => {
  const button = { isControl: true, isLink: false, keeps: false }
  deepEqual(tapWhileTyping(true, button), { skip: true, swallow: true })
  deepEqual(tapWhileTyping(true, { isControl: false, isLink: false, keeps: false }), { skip: true, swallow: false })
  deepEqual(tapWhileTyping(true, { isControl: false, isLink: true, keeps: false }), { skip: true, swallow: false })
  deepEqual(tapWhileTyping(true, { isControl: true, isLink: false, keeps: true }), { skip: true, swallow: false })   // ✕ and 🔊 still work
  // The second tap: nothing is being written, so it does what it always did.
  deepEqual(tapWhileTyping(false, button), { skip: false, swallow: false })
})

test('a right answer waits for its glow, except under reduced motion', () => {
  equal(celebrateDelay(null, false), CELEBRATE_MS)
  equal(celebrateDelay(true, false), 0)
  equal(celebrateDelay(null, true), 0)
})

const read = (f: string) => readFileSync(new URL(`../components/timeQuest/${f}`, import.meta.url), 'utf8')

test('no new animation loop, one timer, and no reaching into the world', () => {
  for (const f of ['Panels.tsx', 'CharacterPicture.tsx', 'typewriter.ts']) {
    ok(!/requestAnimationFrame|setInterval/.test(read(f)), f)
  }
  const panels = read('Panels.tsx')
  equal((panels.match(/setTimeout\(/g) ?? []).length, 2)   // the typewriter's, and the right answer's short wait
  ok(/clearTimeout\(id\)/.test(panels))
})

test('the CSS: only transform and opacity move, and both reduced-motion switches turn every animation off', () => {
  const css = read('TimeQuest.module.css')
  const part = css.slice(css.indexOf('the character is alive (round 22)'))
  for (const name of ['.dlgFrame', '.dlgFrame img', '.figureArt', '.dlgReact', '.dlgReact::after']) {
    ok(part.includes(`.quest[data-calm] ${name}`), `calm: ${name}`)
  }
  ok(/@media \(prefers-reduced-motion: reduce\) \{[^}]*\.figureArt[^}]*animation: none/.test(part))
  const keyframes = [...part.matchAll(/@keyframes \w+ \{([^@]*?)\}\s*(?=\n)/g)].map(m => m[1])
  ok(keyframes.length >= 8)
  for (const k of keyframes) ok(!/(box-shadow|width|height|top|left|margin)/.test(k), k)
})
