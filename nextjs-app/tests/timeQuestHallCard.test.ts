import { equal, notEqual, ok } from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { BUNDLE_RULES } from '../components/timeQuest/beitMidrash'
import { BUNDLE_ORDER, BUNDLE_PART, HALL_PART_ORDER, type HallPartId, type HallState } from '../components/timeQuest/hallTypes'
import { cardKey, questSpeech } from '../components/timeQuest/readAloud'

const hallOf = (haveOf: (need: number) => number): HallState => {
  const bundles = BUNDLE_ORDER.map(id => {
    const { title, rule, need } = BUNDLE_RULES[id]
    const have = Math.min(need, haveOf(need))
    return { id, title, rule, have, need, done: have >= need, part: BUNDLE_PART[id] }
  })
  const built = Object.fromEntries(HALL_PART_ORDER.map(p => [p, false])) as Record<HallPartId, boolean>
  for (const b of bundles) built[b.part] = b.done
  const completed = bundles.filter(b => b.done).length
  return { bundles, built, completed, whole: completed === bundles.length }
}
const empty = hallOf(() => 0)
const full = hallOf(need => need)

const panels = readFileSync(new URL('../components/timeQuest/Panels.tsx', import.meta.url), 'utf8')
const css = readFileSync(new URL('../components/timeQuest/TimeQuest.module.css', import.meta.url), 'utf8')

test('the hall speech holds no URL, no arrow and nothing over 240 characters', () => {
  for (const hall of [empty, full, hallOf(n => 1)]) {
    const lines = questSpeech({ kind: 'hall', hall })
    ok(lines.length > 6)
    for (const line of lines) {
      ok(line.length <= 240, line)
      ok(!/https?:|www\.|[→←↔]/.test(line), line)
      ok(!line.includes('"'), line)
    }
  }
})

test('an empty hall and a full hall read differently', () => {
  const a = questSpeech({ kind: 'hall', hall: empty })
  const b = questSpeech({ kind: 'hall', hall: full })
  notEqual(a.join('|'), b.join('|'))
  ok(a.some(l => l.includes('מתוך')))
  ok(b.filter(l => l === 'הושלם').length === 6)
  ok(b.length > a.length - 6) // the whole house adds its closing line
  ok(b[b.length - 1].includes('שלם'))
})

test('the cardKey values are distinct from every other card kind', () => {
  const keys = ['hall', 'hall:whole']
  equal(cardKey({ kind: 'hall', hall: empty }), 'hall')
  equal(cardKey({ kind: 'hall', hall: full }), 'hall:whole')
  for (const k of keys) ok(!/^(encounter|local|find|gate):/.test(k))
})

test('no stopSpeaking inside a useEffect cleanup in Panels.tsx', () => {
  const lines = panels.split('\n')
  lines.forEach((line, i) => {
    if (!line.includes('stopSpeaking')) return
    // Walk back to the nearest effect or function start: a stop may not sit
    // inside a `return () =>` cleanup, nor a one-line effect that returns it.
    ok(!/return\s*\(\)\s*=>[^\n]*stopSpeaking/.test(line), `line ${i + 1}`)
    for (let j = i; j >= Math.max(0, i - 12); j--) {
      if (/return\s*\(\)\s*=>\s*\{\s*$/.test(lines[j])) throw new Error(`stopSpeaking in a cleanup near line ${i + 1}`)
      if (/useEffect\(/.test(lines[j])) break
    }
  })
})

test('every .hall class Panels.tsx uses exists in the stylesheet', () => {
  const used = [...panels.matchAll(/styles\.(hall\w*)/g)].map(m => m[1])
  ok(used.length >= 8)
  for (const name of new Set(used)) ok(new RegExp(`\\.${name}\\b`).test(css), name)
})

test('the card has an aria-label and no img without an alt', () => {
  const card = panels.slice(panels.indexOf('export function HallSheet'))
  ok(/aria-label=/.test(card))
  ok(/label=\{label\}/.test(card)) // the canvas, role=img, takes the label
  ok(!/<img\b(?![^>]*\balt=)/.test(card))
})

test('the six lines a child reads, with the count in an LTR span', () => {
  const card = panels.slice(panels.indexOf('export function HallSheet'))
  ok(/<span dir="ltr">\{b\.have\}\/\{b\.need\}<\/span>/.test(card))
  equal(BUNDLE_ORDER.length, 6)
  for (const id of BUNDLE_ORDER) ok(!BUNDLE_RULES[id].rule.includes('"'))
})

test('the card keeps its picture small enough that the lines show first (measured in a browser at 375x812 and 800x600; the rules are pinned here)', () => {
  const art = css.match(/\.hallArt \{[^}]*\}/)?.[0] ?? ''
  const canvas = css.match(/\.hallArt canvas \{[^}]*\}/)?.[0] ?? ''
  ok(/width: clamp\(128px, \d+%, 1[0-6]\dpx\)/.test(art), 'a height budget: the canvas is 128 to 168 px wide, never the sheet width')
  ok(/min-width: 128px/.test(canvas), 'the legibility floor')
  ok(/@media \(min-width: 600px\)[^]*grid-template-columns: 140px 1fr/.test(css), 'on a wide card the picture stands beside the list')
})
