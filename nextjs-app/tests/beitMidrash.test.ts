/**
 * "בית המדרש": the study pages (content/beit-midrash/<sage id>.json, lib/beitMidrash.ts). Pinned here: the three
 * pages and their two sugyot each, every voice a step or a sugya names (defined, and given words on the daf),
 * the roster id of each page and voice (matched by NAME, ids drift), the Ramchal's maze (connected, solvable),
 * the runs' links and abbreviations, and the one BEIT_MIDRASH_REVIEWED switch in both its states.
 * Imports the real production modules.
 */
import assert from 'node:assert/strict'
import {
  BEIT_MIDRASH_PATH, BEIT_MIDRASH_REVIEWED, BEIT_MIDRASH_SAGES, DRAFT_NOTICE, beitMidrashHref, beitMidrashRobots,
  beitMidrashSitemapPaths, draftNotice, getBeitMidrash, hasBeitMidrash,
} from '../lib/beitMidrash'
import { mazePath } from '../lib/beitMidrashMaze'
import type { BeitMidrashSage, Run, Sugya } from '../lib/beitMidrashTypes'
import { getAllSages } from '../lib/serverData'

let passed = 0
let failed = 0
function test(name: string, fn: () => void) {
  try { fn(); passed++; console.log(`  ok  ${name}`) } catch (e) { failed++; console.log(`  FAIL ${name}\n       ${(e as Error).message}`) }
}

const PAGE_IDS = ['328', '202', '93']

// What the roster label of each id the pages name must contain. Ids drift, names do not: an id that now belongs
// to another sage would put his link (or a whole study page) on the wrong man, as tests/quiz.test.ts and
// tests/portraits.test.ts guard their own per-id files. A new sageId needs its line here.
const NAMES: Record<string, string> = {
  '328': 'הלר',
  '202': 'איגר',
  '93': 'לוצאטו',
  '18': 'ברטנורא',
  '41': 'הרמב"ם',
  '486': 'יונה גירונדי',
  '507': 'אליעזר בן הורקנוס',
  '522': 'יהודה בר יחזקאל',
  '591': 'גמליאל דיבנה',
  '594': 'רש"י',
  '703': 'אביי',
}

const roster = new Map(getAllSages().map(s => [String(s.id), s.label]))
const filled = (v: unknown) => typeof v === 'string' && v.trim().length > 0
const runsOf = (s: Sugya): Run[] => [...s.top.runs, ...s.side.paragraphs.flat(), ...s.main.paragraphs.flat()]
const sugyot = (): Array<[string, BeitMidrashSage, Sugya]> =>
  BEIT_MIDRASH_SAGES.flatMap(p => p.sugyot.map(s => [`${p.id}/${s.id}`, p, s] as [string, BeitMidrashSage, Sugya]))
// every object anywhere in a page that has the key, wherever a later file may put a run
const holders = (v: unknown, key: string): Array<Record<string, unknown>> => {
  if (Array.isArray(v)) return v.flatMap(x => holders(x, key))
  if (!v || typeof v !== 'object') return []
  const own = Object.prototype.hasOwnProperty.call(v, key) ? [v as Record<string, unknown>] : []
  return [...own, ...Object.values(v).flatMap(x => holders(x, key))]
}

test('three pages, 328, 202 and 93, each with two sugyot', () => {
  assert.deepEqual(BEIT_MIDRASH_SAGES.map(p => p.id), PAGE_IDS)
  for (const p of BEIT_MIDRASH_SAGES) {
    assert.equal(p.sugyot.length, 2, p.id)
    assert.equal(new Set(p.sugyot.map(s => s.id)).size, 2, `${p.id}: two sugyot with one id`)
  }
})

test('every sugya is complete: its heading texts, the daf and at least two steps', () => {
  for (const [at, , s] of sugyot()) {
    for (const k of ['id', 'tab', 'title', 'ref', 'hint'] as const) assert.ok(filled(s[k]), `${at}: empty ${k}`)
    assert.ok(filled(s.top.label) && s.top.runs.some(r => filled(r.text)), `${at}: empty top`)
    for (const side of ['side', 'main'] as const) {
      assert.ok(filled(s[side].label), `${at}: ${side} has no label`)
      assert.ok(s[side].paragraphs.length >= 1, `${at}: ${side} has no paragraph`)
      s[side].paragraphs.forEach((p, i) => assert.ok(p.some(r => filled(r.text)), `${at}: ${side} paragraph ${i} is empty`))
    }
    assert.ok(s.steps.length >= 2, `${at}: ${s.steps.length} steps`)
    s.steps.forEach((step, i) => {
      for (const k of ['title', 'explain', 'question'] as const) assert.ok(filled(step[k]), `${at}: step ${i} has no ${k}`)
    })
  }
})

test('every voice a step or voiceOrder names is defined in the page\'s voices', () => {
  for (const [at, p, s] of sugyot()) {
    assert.ok(s.voiceOrder.length > 0, `${at}: no voices`)
    assert.equal(new Set(s.voiceOrder).size, s.voiceOrder.length, `${at}: a voice twice in voiceOrder`)
    const named = [...s.voiceOrder, ...s.steps.flatMap(step => step.voices)]
    for (const k of named) {
      assert.ok(Object.prototype.hasOwnProperty.call(p.voices, k), `${at}: voice "${k}" is not defined`)
      assert.ok(filled(p.voices[k].name) && filled(p.voices[k].sub), `${at}: voice "${k}" has no name`)
      assert.ok(['amo', 'ris', 'ach'].includes(p.voices[k].tone), `${at}: voice "${k}" tone ${p.voices[k].tone}`)
    }
  }
})

test('every voice in voiceOrder has words on the daf', () => {
  for (const [at, , s] of sugyot()) {
    for (const k of s.voiceOrder) {
      assert.ok(runsOf(s).some(r => r.voice === k && filled(r.text)), `${at}: pressing "${k}" would light nothing`)
    }
  }
})

test('each page id is the sage the page is about, by name', () => {
  for (const id of PAGE_IDS) {
    const label = roster.get(id)
    assert.ok(label, `id ${id} is not in the roster`)
    assert.ok(label.includes(NAMES[id]), `id ${id} is now "${label}", not ${NAMES[id]}`)
  }
})

test('every voice\'s sageId is in the roster, under the expected name', () => {
  for (const p of BEIT_MIDRASH_SAGES) {
    for (const [k, v] of Object.entries(p.voices)) {
      if (v.sageId === undefined) continue
      const label = roster.get(v.sageId)
      assert.ok(label, `${p.id}: voice "${k}" points at ${v.sageId}, not in the roster`)
      assert.ok(NAMES[v.sageId], `${p.id}: voice "${k}" points at ${v.sageId}, which NAMES does not list`)
      assert.ok(label.includes(NAMES[v.sageId]), `${p.id}: voice "${k}" points at "${label}", not ${NAMES[v.sageId]}`)
    }
  }
})

test('the maze of the first sugya of 93: its passages join neighbours inside the grid', () => {
  const maze = getBeitMidrash('93')?.sugyot[0].maze
  assert.ok(maze, 'no maze')
  const inside = (c: number[]) => c.length === 2 && c.every(n => Number.isInteger(n) && n >= 0 && n < maze.size)
  assert.ok(Number.isInteger(maze.size) && maze.size >= 2)
  assert.ok(maze.edges.length > 0)
  for (const e of maze.edges) {
    assert.equal(e.length, 4, `edge ${e}`)
    const a = e.slice(0, 2)
    const b = e.slice(2)
    assert.ok(inside(a) && inside(b), `edge ${e} leaves the grid`)
    assert.equal(Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]), 1, `edge ${e} joins cells that are not neighbours`)
  }
  assert.ok(inside(maze.start) && inside(maze.goal), 'start or goal outside the grid')
})

test('the maze is connected and solvable from start to goal', () => {
  const maze = getBeitMidrash('93')!.sugyot[0].maze!
  const path = mazePath(maze.edges, maze.start, maze.goal)
  assert.ok(path.length > 1, 'no way from the start to the goal')
  assert.deepEqual(path[0], maze.start)
  assert.deepEqual(path[path.length - 1], maze.goal)
  for (let x = 0; x < maze.size; x++) {
    for (let y = 0; y < maze.size; y++) {
      assert.ok(mazePath(maze.edges, maze.start, [x, y]).length > 0, `cell ${x},${y} cannot be reached`)
    }
  }
})

test('every href is http(s), and every abbreviation has its text and its expansion', () => {
  for (const p of BEIT_MIDRASH_SAGES) {
    const links = holders(p, 'href')
    assert.ok(links.length > 0, `${p.id}: no link found (the walk is broken, or the sources lost their links)`)
    for (const r of links) assert.match(String(r.href), /^https?:\/\/\S+$/, `${p.id}: href ${String(r.href)}`)
    for (const r of holders(p, 'abbr')) {
      assert.ok(filled(r.text), `${p.id}: an abbreviation with no text (${String(r.abbr)})`)
      assert.ok(filled(r.abbr), `${p.id}: "${String(r.text)}" has no expansion`)
    }
  }
})

test('the switch off (not yet reviewed): the notice, no sitemap, noindex', () => {
  assert.equal(draftNotice(false), DRAFT_NOTICE)
  assert.ok(filled(DRAFT_NOTICE))
  assert.deepEqual(beitMidrashSitemapPaths(false), [])
  for (const locale of ['he', 'en', 'ru']) assert.deepEqual(beitMidrashRobots(locale, false), { index: false, follow: true }, locale)
})

test('the switch on: no notice, the index and three pages in the sitemap, only Hebrew indexed', () => {
  assert.equal(draftNotice(true), null)
  assert.deepEqual(beitMidrashSitemapPaths(true), [BEIT_MIDRASH_PATH, ...PAGE_IDS.map(id => `/he/beit-midrash/${id}`)])
  assert.equal(beitMidrashRobots('he', true), undefined)
  for (const locale of ['en', 'ru']) assert.deepEqual(beitMidrashRobots(locale, true), { index: false, follow: true }, locale)
})

test('with no argument the three follow BEIT_MIDRASH_REVIEWED', () => {
  assert.equal(draftNotice(), draftNotice(BEIT_MIDRASH_REVIEWED))
  assert.deepEqual(beitMidrashSitemapPaths(), beitMidrashSitemapPaths(BEIT_MIDRASH_REVIEWED))
  assert.deepEqual(beitMidrashRobots('he'), beitMidrashRobots('he', BEIT_MIDRASH_REVIEWED))
})

test('the lookups: the three by string or number, nothing for any other id', () => {
  for (const id of PAGE_IDS) {
    assert.equal(hasBeitMidrash(id), true, id)
    assert.equal(getBeitMidrash(Number(id))?.id, id)
    assert.equal(beitMidrashHref(id), `/he/beit-midrash/${id}`)
  }
  assert.ok(roster.has('41'), '41 is meant to be a real sage')
  assert.ok(!roster.has('999999'), '999999 is meant to be no sage')
  for (const id of ['41', 41, '999999', '', 'constructor']) {
    assert.equal(hasBeitMidrash(id), false, String(id))
    assert.equal(getBeitMidrash(id), null, String(id))
  }
})

console.log(`\n${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
