// The home page's front door (app/[locale]/page.tsx, components/home/, lib/homeDoor.ts, lib/homeDoorText.ts):
// the era faces, the names the search ships, the rule that decides door or app (and the inline script that
// applies it before the first paint), the door's words in three languages, and the files that must not pull
// the app into the door. Runs on the real corpus; no id is written here.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { getAllConnections, getAllSages, getSageById } from '../lib/serverData'
import { hasPortrait, portraitEntries, PORTRAIT_CREDIT } from '../lib/portraits'
import { isPerson } from '../lib/person'
import { ALL_PERIODS, type Locale } from '../lib/types'
import {
  APP_MARKER, APP_URL_KEYS, HOME_ATTR, appEntryHref, faceName, homeInitScript, homeNames, isAppUrl, neighbourCounts, pickEraFaces,
} from '../lib/homeDoor'
import { HOME_TEXT } from '../lib/homeDoorText'
import { shortName } from '../lib/tower'
import { localizeSage } from '../lib/serverDataTranslator'
import { labelParts } from '../lib/displayName'

let passed = 0
let failed = 0
function test(name: string, fn: () => void) {
  try { fn(); passed++; console.log(`  ok  ${name}`) } catch (e) { failed++; console.log(`  FAIL ${name}\n       ${(e as Error).message}`) }
}

const ROOT = path.join(__dirname, '..')
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8')
const sages = getAllSages()
const links = getAllConnections()
const ids = new Set(sages.map(s => s.id))
const degree = neighbourCounts(links, ids)
const HEBREW = /[\u0590-\u05FF]/

test('era faces: one per era, in the order of the generations, each a person with a portrait', () => {
  const faces = pickEraFaces(sages, links, hasPortrait)
  assert.ok(faces.length >= 8, `only ${faces.length} eras have a face`)
  assert.deepEqual(faces.map(f => f.period), ALL_PERIODS.filter(p => faces.some(f => f.period === p)), 'not in chronological order')
  assert.equal(new Set(faces.map(f => f.period)).size, faces.length, 'an era twice')
  for (const f of faces) {
    const s = getSageById(f.id)!
    assert.equal(s.period, f.period)
    assert.ok(isPerson(s), `${s.label} is not a person`)
    assert.ok(hasPortrait(f.id), `${s.label} has no portrait`)
  }
})

test('era faces: the best-connected eligible sage of the era, ties by id; an era with none is left out', () => {
  const faces = pickEraFaces(sages, links, hasPortrait)
  for (const p of ALL_PERIODS) {
    const pool = sages.filter(s => s.period === p && isPerson(s) && hasPortrait(s.id))
    const face = faces.find(f => f.period === p)
    if (!pool.length) { assert.equal(face, undefined, `${p} has a face with no eligible sage`); continue }
    const best = Math.max(...pool.map(s => degree.get(s.id) ?? 0))
    const first = pool.filter(s => (degree.get(s.id) ?? 0) === best).sort((a, b) => Number(a.id) - Number(b.id))[0]
    assert.equal(face?.id, first.id, `${p}: expected ${first.label}`)
  }
  // deterministic, and indifferent to the order the corpus comes in
  assert.deepEqual(pickEraFaces([...sages].reverse(), [...links].reverse(), hasPortrait), faces)
})

test('era faces: a book or a sage without a portrait is never picked, however connected', () => {
  const s = sages.find(x => isPerson(x) && hasPortrait(x.id))!
  const book = { ...s, id: 'book-x', label: 'מדרש רבה', chapter_type: 'ספר' }
  const plain = { ...s, id: 'plain-x', label: 'פלוני' }
  const many = sages.slice(0, 50).flatMap(o => [{ source: book.id, target: o.id }, { source: plain.id, target: o.id }])
  const faces = pickEraFaces([...sages, book, plain], [...links, ...many], id => id !== plain.id && (id === book.id || hasPortrait(id)))
  assert.ok(!faces.some(f => f.id === book.id || f.id === plain.id))
})

test('the search ships every roster sage exactly once, with a name and a known era', () => {
  const names = homeNames(sages, id => getSageById(id)!.label, degree)
  assert.equal(names.length, sages.length)
  assert.equal(new Set(names.map(n => n[0])).size, sages.length)
  for (const [id, label, period, d] of names) {
    assert.ok(ids.has(id))
    assert.ok(label.trim().length > 0, `${id} has no name`)
    assert.ok(period >= 0 && period < ALL_PERIODS.length)
    assert.equal(ALL_PERIODS[period], getSageById(id)!.period)
    assert.equal(d, degree.get(id) ?? 0)
  }
})

test('isAppUrl: each app key opens the app; nothing, or utm tags alone, keep the door', () => {
  for (const k of APP_URL_KEYS) {
    assert.ok(isAppUrl(`?${k}=1`), k)
    assert.ok(isAppUrl(`utm_source=pwa&${k}=x`), `${k} after a utm tag`)
  }
  for (const k of ['tab', 'sage', 'regions', 'periods', 'journey', 'year', 'view', 'focus']) assert.ok((APP_URL_KEYS as readonly string[]).includes(k), k)
  assert.equal(isAppUrl(''), false)
  assert.equal(isAppUrl('?'), false)
  assert.equal(isAppUrl('?utm_source=pwa'), false)
  assert.equal(isAppUrl('?utm_source=youtube&utm_medium=video&utm_content=show'), false)
  assert.ok(isAppUrl(new URL(`http://x${appEntryHref('he', 'graph')}`).search))
  assert.ok(appEntryHref('ru', 'map').includes(`${APP_MARKER}=1`))
})

test('the inline script marks <html> exactly when isAppUrl says the app', () => {
  const cases = ['', '?utm_source=pwa', '?tab=geography', '?sage=1', '?tab=genealogy&view=sinai&focus=2', '?journey=1&year=1200', '?app=1', '?periods=', '?x=1']
  for (const search of cases) {
    const attrs: Record<string, string> = {}
    const documentElement = { setAttribute: (k: string, v: string) => { attrs[k] = v } }
    vm.runInNewContext(homeInitScript(), { location: { search }, document: { documentElement }, URLSearchParams })
    assert.equal(attrs[HOME_ATTR] === 'app', isAppUrl(search), search)
  }
})

test('the door and the app are swapped by the same attribute the script sets', () => {
  const css = read('components/home/home.module.css')
  assert.match(css, new RegExp(`html\\[${HOME_ATTR}='app'\\]\\) \\.door \\{ display: none`))
  assert.match(css, new RegExp(`html\\[${HOME_ATTR}='app'\\]\\) \\.app \\{ display: block`))
  assert.match(read('app/[locale]/page.tsx'), /homeInitScript\(\)/)
})

test('the door\'s words exist in he, en and ru, and English and Russian hold no Hebrew letter', () => {
  for (const [key, v] of Object.entries(HOME_TEXT)) {
    if (typeof v === 'string') { assert.ok(HEBREW.test(v), `${key} (Hebrew only) is not Hebrew`); continue }
    for (const loc of ['he', 'en', 'ru'] as Locale[]) {
      const s = typeof (v as Record<Locale, unknown>)[loc] === 'function'
        ? [1, 2, 5, 21, 545].map(n => ((v as Record<Locale, (n: number) => string>)[loc])(n)).join(' ')
        : (v as Record<Locale, string>)[loc]
      assert.ok(typeof s === 'string' && s.trim().length > 0, `${key}.${loc} is missing`)
      if (loc === 'he') assert.ok(HEBREW.test(s), `${key}.he is not Hebrew`)
      else assert.ok(!HEBREW.test(s), `${key}.${loc} holds Hebrew: ${s}`)
    }
  }
  assert.equal(HOME_TEXT.countResearch.ru(482), 'исследования')
  assert.equal(HOME_TEXT.countSages.ru(545), 'мудрецов')
  assert.equal(HOME_TEXT.countLinks.ru(21), 'связь')
})

test('no portrait caption is written in components/home: it comes from portraitCredit', () => {
  const dir = path.join(ROOT, 'components/home')
  const captions = Object.values(PORTRAIT_CREDIT).flatMap(r => Object.values(r))
  for (const f of fs.readdirSync(dir)) {
    const src = fs.readFileSync(path.join(dir, f), 'utf8')
    for (const c of [...captions, 'איור', 'Illustration']) assert.ok(!src.includes(c), `${f} writes "${c}"`)
  }
  const door = read('components/home/HomeDoor.tsx')
  assert.match(door, /portraitCredit\(portrait, loc\)/)
  assert.match(door, /portraitAlt\(name, loc, portrait\)/)
  assert.ok(portraitEntries().length > 0)
})

test('neither the page nor the door imports the app; the gate loads it only through next/dynamic', () => {
  const appImport = /^import [^\n]*from '@\/components\/layout\/AppShell'/m
  for (const f of ['app/[locale]/page.tsx', 'components/home/HomeDoor.tsx', 'components/home/HomeGate.tsx', 'components/home/HomeSearch.tsx']) {
    assert.doesNotMatch(read(f), appImport, f)
  }
  const gate = read('components/home/HomeGate.tsx')
  assert.match(gate, /dynamic\(\s*\(\) => import\('@\/components\/layout\/AppShell'\)/)
  assert.match(gate, /ssr: false/)
  // nor the store, the graph or the data: the door bundle stays light
  for (const f of ['components/home/HomeDoor.tsx', 'components/home/HomeGate.tsx', 'components/home/HomeSearch.tsx']) {
    assert.doesNotMatch(read(f), /^import [^\n]*from '@\/(store\/useAppStore|components\/viz\/|lib\/appShellDataLoader)/m, f)
  }
})

test('the guided tour no longer opens by itself; the header\'s "?" still starts it', () => {
  const tour = read('components/ui/OnboardingTour.tsx')
  assert.doesNotMatch(tour, /localStorage\.getItem\(STORAGE_KEY\)/)
  assert.doesNotMatch(tour, /setTimeout\(start/)
  assert.match(tour, /addEventListener\('ozar-start-tour', start\)/)
  assert.match(read('components/layout/Header.tsx'), /new Event\('ozar-start-tour'\)/)
})

test('the page is rebuilt with the Today page, so both show the same sage', () => {
  assert.match(read('app/[locale]/page.tsx'), /export const revalidate = 1800/)
  assert.match(read('app/[locale]/today/page.tsx'), /export const revalidate = 1800/)
  assert.match(read('components/home/HomeDoor.tsx'), /todayFeature\(\)/)
})


test('era-face names: the short name, never cut inside a bracket, never a bare title', () => {
  assert.equal(faceName('רב (אבא אריכא)', shortName), 'רב (אבא אריכא)')
  assert.equal(faceName('Rav (Abba Arikha)', shortName), 'Rav (Abba Arikha)')
  assert.equal(faceName('הרמ״א (רבי משה איסרליש)', shortName), 'הרמ״א')
  for (const f of pickEraFaces(sages, links, hasPortrait)) {
    for (const loc of ['he', 'en', 'ru'] as Locale[]) {
      const n = faceName(labelParts(localizeSage(getSageById(f.id)!, loc).label).name, shortName)
      assert.equal((n.match(/\(/g) ?? []).length, (n.match(/\)/g) ?? []).length, `${loc} ${n}: a bracket cut`)
      assert.ok(!/^(רב|רבי|הרב|Rav|Rabbi|Рав|Рабби)$/.test(n.trim()), `${loc}: a bare title`)
    }
  }
  const door = read('components/home/HomeDoor.tsx')
  assert.match(door, /faceName\(labelParts\(localizeSage\(sage, loc\)\.label\)\.name, shortName\)/)
  // Hebrew names on the door get gershayim, as the share images write them (faces, today's name and tagline, search)
  assert.ok((door.match(/marks\(/g) ?? []).length >= 5, 'names are not passed through gershayim')
  assert.match(door, /from '@\/lib\/hebrewMarks'/)
})

test('the one shown comes first in the page and the other is inert, keyed so the app is moved and not remounted', () => {
  const gate = read('components/home/HomeGate.tsx')
  assert.match(gate, /<div key="app" className=\{styles\.app\} inert=\{shown !== 'app'\}>/)
  assert.match(gate, /<div key="door" className=\{styles\.door\} inert=\{shown !== 'door'\}>/)
  assert.match(gate, /shown === 'app' \? \[app, door\] : \[door, app\]/)
  // every change of the attribute goes through show(), which keeps the state in step
  assert.doesNotMatch(gate.replace(/function show[\s\S]*?\n    \}/, ''), /^\s+markHtml\(/m)
})

test('the door\'s top bar leaves out the link back to the map (it would lead to this page)', () => {
  assert.match(read('components/home/HomeDoor.tsx'), /<SiteTopBar locale=\{loc\} path="" home \/>/)
})

console.log(`\n${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
