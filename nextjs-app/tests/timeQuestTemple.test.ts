// The Temple windows as a whole (round 32): every registered scene keeps the
// rules, and no temple file brings three.js into the first load.
import { deepEqual, equal, ok } from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { TEMPLE_ACTIONS, stripNikud } from '../components/timeQuest/courtCards'
import { TEMPLE_SCENES, templeScene } from '../components/timeQuest/temple/scenes'
import { validateScene } from '../components/timeQuest/temple/validate'
import type { Quote } from '../components/timeQuest/temple/types'

const root = join(__dirname, '..')
const sources = JSON.parse(readFileSync(join(root, '..', 'data', 'time-quest-temple-sources.json'), 'utf8')) as { texts: { ref: string; he: string }[] }
const ORDER = ['heichal', 'devir', 'altar', 'gazit', 'golah', 'moked', 'wood', 'nazir', 'oil', 'chashaim']

test('the registry holds every window once, in map order', () => {
  deepEqual(TEMPLE_SCENES.map(s => s.id), ORDER)
  equal(new Set(ORDER).size, ORDER.length)
  equal(readdirSync(join(root, 'components/timeQuest/temple/scenes')).filter(f => !['index.ts', 'courtChamber.ts'].includes(f)).length, ORDER.length)
  for (const id of ORDER) equal(templeScene(id as never)?.id, id)
})

test('every scene keeps the rules', () => {
  for (const scene of TEMPLE_SCENES) deepEqual(validateScene(scene, sources.texts), [], scene.id)
})

test('every quote is its source\'s own words, and no text shows the Name', () => {
  const text = new Map(sources.texts.map(t => [t.ref, stripNikud(t.he)]))
  for (const scene of TEMPLE_SCENES) {
    const quotes: Quote[] = [
      ...scene.entry.quotes, ...Object.values(scene.cards).flatMap(c => c.quotes),
      ...scene.services.flatMap(sv => sv.steps.map(s => s.quote)), ...scene.quiz.map(q => q.quote),
    ]
    for (const q of quotes) ok(text.get(q.src)?.includes(q.text), `${scene.id}: ${q.text.slice(0, 30)}`)
    ok(!/יהוה/.test(stripNikud(JSON.stringify(scene))), `${scene.id}: the Name`)
  }
})

test('a view\'s entry card says the guide looks in', () => {
  for (const scene of TEMPLE_SCENES.filter(s => s.access === 'view')) ok(/\{guide\}|מביט/.test(scene.entry.lead ?? ''), scene.id)
})

test('the game\'s cards lead only to registered windows', () => {
  for (const action of Object.values(TEMPLE_ACTIONS)) ok(templeScene(action.place), action.place)
})

test('no temple file imports three at top level', () => {
  const dir = join(root, 'components/timeQuest/temple')
  const files = [
    ...(readdirSync(dir, { recursive: true }) as string[]).filter(f => /\.tsx?$/.test(f)).map(f => join(dir, f)),
    join(root, 'app/[locale]/time-quest/temple/page.tsx'),
  ]
  ok(files.length > 15)
  for (const file of files) {
    const src = readFileSync(file, 'utf8')
    ok(!/^\s*(import|export)(?!\s+type\b)[^\n'"]*?from\s+['"]three(\/[^'"]*)?['"]/m.test(src), file)
    ok(!/^\s*import\s+['"]three/m.test(src), file)
    ok(!/^import\s*\{[^}]*\}\s*from\s+['"]three/m.test(src), file)
  }
})

test('the game loads the windows lazily', () => {
  const quest = readFileSync(join(root, 'components/timeQuest/TimeQuest.tsx'), 'utf8')
  ok(quest.includes("dynamic(() => import('./temple/TempleVisit')"))
  ok(!/^import (?!type)[^\n]*from '\.\/temple\//m.test(quest))
})
