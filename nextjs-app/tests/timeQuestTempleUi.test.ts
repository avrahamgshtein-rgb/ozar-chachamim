import { deepEqual, equal, ok } from 'node:assert/strict'
import { test } from 'node:test'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import {
  MAP_GROUPS, emptyTempleProgress, parseTempleProgress, placeLabels, starred, templeBadge,
  withGuide, withQuiz, withSeen, withWatched,
} from '../components/timeQuest/temple/templeProgress'
import type { LabelSpot } from '../components/timeQuest/temple/types'

// The Temple windows' React side (round 32): the record, the pure decisions of
// the window and source-level checks (a CSS module cannot be imported here).
const root = join(__dirname, '..')
const dir = join(root, 'components/timeQuest/temple')
const read = (path: string) => readFileSync(join(root, path), 'utf8')
const win = read('components/timeQuest/temple/TempleWindow.tsx')
const page = read('app/[locale]/time-quest/temple/page.tsx')

test('the record: garbage and other shapes are discarded', () => {
  for (const raw of [null, undefined, '', 'x', '7', 'null', '[]', '{}', '{"v":2,"seen":["heichal"]}']) {
    deepEqual(parseTempleProgress(raw), emptyTempleProgress(), String(raw))
  }
})

test('the record: repairs, dropping duplicates and what is not a place', () => {
  const p = parseTempleProgress(JSON.stringify({
    v: 1,
    seen: ['heichal', 'heichal', 'nowhere', 7, null, 'altar'],
    watched: ['heichal:lamps', 'heichal:lamps', 'nowhere:x', 'heichal', 'heichal:', 'a:b:c', 3],
    quiz: { heichal: 3, altar: -1, wood: 1.5, gazit: '2', nowhere: 4 },
  }))
  deepEqual(p, { seen: ['heichal', 'altar'], watched: ['heichal:lamps'], quiz: { heichal: 3 } })
  deepEqual(parseTempleProgress('{"v":1,"seen":"heichal","watched":{},"quiz":null}'), emptyTempleProgress())
})

test('the record: marks are added once, the best result is kept', () => {
  let p = withSeen(emptyTempleProgress(), 'oil')
  equal(withSeen(p, 'oil'), p)
  p = withWatched(p, 'oil', 's')
  equal(withWatched(p, 'oil', 's'), p)
  p = withQuiz(p, 'oil', 2)
  equal(withQuiz(p, 'oil', 1), p)
  ok(!starred(p, 'oil', 3))
  ok(starred(withQuiz(p, 'oil', 3), 'oil', 3))
  ok(!starred(p, 'oil', 0))
  deepEqual(parseTempleProgress(JSON.stringify({ v: 1, ...p })), p)
})

test('the map names every place once', () => {
  const ids = MAP_GROUPS.flatMap(g => g.ids)
  equal(new Set(ids).size, ids.length)
  deepEqual([...ids].sort(), ['altar', 'chashaim', 'devir', 'gazit', 'golah', 'heichal', 'moked', 'nazir', 'oil', 'wood'])
})

test('cards: the badge by the refs, and {guide} becomes the companion', () => {
  equal(templeBadge(['משנה, מסכת מידות ב, ה']), 'מן המשנה')
  equal(templeBadge(['תורה, שמות כה, לא']), 'מן התורה')
  equal(templeBadge(['משנה, x', 'תורה, y']), 'מן המקורות')
  equal(templeBadge([]), 'מן המקורות')
  equal(withGuide({ id: 'a', title: 't', lead: 'עם {guide}', quotes: [] }, 'המגיד').lead, 'עם המגיד')
})

test('labels: hidden under the bars, kept inside the sides, never on one another', () => {
  const spot = (id: string, x: number, y: number, kind: 'thing' | 'stand' = 'thing', visible = true): LabelSpot => ({ id, kind, x, y, visible })
  const size = () => ({ w: 100, h: 44 })
  const area = { width: 360, top: 70, bottom: 600 }
  const placed = placeLabels([
    spot('under-top', 180, 40), spot('under-bottom', 180, 700), spot('off', 180, 300, 'thing', false),
    spot('edge', 2, 200), spot('a', 180, 300), spot('s', 180, 300, 'stand'),
  ], size, area)
  equal(placed.get('thing:under-bottom'), null)
  equal(placed.get('thing:off'), null)
  equal(placed.get('thing:edge')!.x, 54)
  // The stand keeps its point; the thing on it moves off.
  deepEqual(placed.get('stand:s'), { x: 180, y: 300 })
  ok(Math.abs(placed.get('thing:a')!.y - 300) >= 44)
  for (const at of placed.values()) if (at) ok(at.y - 22 >= 70 && at.y + 22 <= 600)
})

test('no temple file, nor the page, imports three at the top level', () => {
  const files: string[] = [join(root, 'app/[locale]/time-quest/temple/page.tsx')]
  const walk = (d: string) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (e.isDirectory()) walk(join(d, e.name))
      else if (/\.tsx?$/.test(e.name)) files.push(join(d, e.name))
    }
  }
  if (existsSync(dir)) walk(dir)
  for (const file of files) {
    const src = readFileSync(file, 'utf8')
    ok(!/^\s*import\s+(?!type\b)[^;'"]*?from\s+['"]three(\/[^'"]*)?['"]/m.test(src), file)
    ok(!/^\s*import\s+['"]three(\/[^'"]*)?['"]/m.test(src), file)
  }
  ok(win.includes("await import('three')"))
})

test('the window: stands are named as walking or looking', () => {
  ok(win.includes('aria-label={scene.access === \'walk\' ? `ללכת אל ${stand.label}` : `להביט מ${stand.label}`}'))
  for (const words of ['מה יש כאן', 'לראות את העבודה', 'שאלות', 'מבעד לעיניים של', 'גוררים כדי להביט סביב · נוגעים בעיגול כדי להתקדם', 'ראיתם את כל הסדר', 'המכשיר הזה לא מציג תלת־ממד']) {
    ok(win.includes(words), words)
  }
  // The voice is stopped on closing paths, never from an effect cleanup.
  ok(!/return \(\) => \{[^}]*stopSpeaking/.test(win))
  // It sends no analytics.
  ok(!win.includes('track('))
  ok(!read('components/timeQuest/temple/TempleVisit.tsx').includes('track('))
})

test('the page is Hebrew only and not indexed', () => {
  ok(page.includes('robots: { index: false, follow: true }'))
  ok(page.includes("if (!isValidLocale(locale)) notFound()"))
  ok(page.includes("if (locale !== 'he') redirect('/he/time-quest/temple')"))
  ok(page.includes("canonical: absoluteUrl('/he/time-quest/temple')"))
  ok(page.includes("title: 'בית המקדש בתלת־ממד · שערי הזמן'"))
})
