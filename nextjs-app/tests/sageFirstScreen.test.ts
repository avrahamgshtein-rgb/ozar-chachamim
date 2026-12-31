/**
 * The first screen of a sage's page ("קודם החכם, אחר כך הכפתורים"): the hero holds who he is and, as its lead, his core
 * idea; under it the actions in two tiers, the primary row (only what this page holds: research, episode, video, at most
 * three) and the secondary strip (everything else, one sideways-scrolling row on a phone); the support link lives in the
 * sticky top bar; the biography opens the main column, before the episode and the videos; and the chat's code is loaded
 * only when the chat is asked for (components/chat/ChatLauncher.tsx). The page itself needs Next to render, so this
 * checks its source by rule, renders the launcher and the widget's closed button to compare them, and names no sage id.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import * as ReactNS from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ChatLauncher } from '../components/chat/ChatLauncher'
import { ChatWidget } from '../components/chat/ChatWidget'
import type { Locale } from '../lib/types'

// the component files are transformed with the classic JSX runtime here (Next uses the automatic one)
;(globalThis as { React?: unknown }).React = ReactNS

let passed = 0
let failed = 0
function test(name: string, fn: () => void) {
  try {
    fn()
    console.log(`  ok  ${name}`)
    passed++
  } catch (e) {
    console.log(`  FAIL ${name}\n       ${(e as Error).message}`)
    failed++
  }
}

const src = (rel: string) => readFileSync(path.join(__dirname, '..', rel), 'utf8').replace(/\r\n/g, '\n')  // the working copy may be CRLF on Windows; git and the server hold LF
const page = src('app/[locale]/sage/[id]/page.tsx')
const LOCALES: Locale[] = ['he', 'en', 'ru']
const HEBREW = /[\u0590-\u05FF]/

const heroStart = page.indexOf('<header\n            className="sage-hero')
const heroEnd = page.indexOf('</header>', heroStart)
const hero = page.slice(heroStart, heroEnd)
const navStart = page.indexOf('<nav className="no-print sticky top-0')
const bar = page.slice(navStart, page.indexOf('</nav>', navStart))
const primaryStart = page.indexOf('<div className="no-print mt-6 flex flex-wrap gap-2">')
const primary = page.slice(primaryStart, page.indexOf('\n              </div>\n', primaryStart))
const stripStart = page.indexOf('<ul role="list" className="sage-strip no-print')
const strip = page.slice(stripStart, page.indexOf('</ul>', stripStart))
const body = page.slice(page.indexOf('export default async function SagePage'))

/** The `{ he, en, ru }` entry `key` of a `const S = { … }` table in a source file. */
function strings(source: string, key: string): Record<Locale, string> {
  const m = source.match(new RegExp(`\\b${key}: \\{ he: '([^']*)', en: '([^']*)', ru: '([^']*)' \\}`))
  assert.ok(m, `the string ${key}`)
  return { he: m[1], en: m[2], ru: m[3] }
}

console.log('the hero: identity, then the core idea as its lead')

test('the page and its parts are where the checks look for them', () => {
  for (const [name, at] of [['hero', heroStart], ['bar', navStart], ['primary row', primaryStart], ['strip', stripStart]] as const) {
    assert.ok(at > 0, `${name} found`)
  }
  assert.ok(heroStart < primaryStart && primaryStart < stripStart && stripStart < heroEnd, 'both tiers sit inside the hero, the primary first')
})

test('the core idea is rendered once, inside the hero, as a blockquote under an h2 with the existing label', () => {
  assert.equal((body.match(/\{sage\.core_concept\}/g) ?? []).length, 1, 'one place renders the idea')
  const at = page.indexOf('{sage.core_concept}')
  assert.ok(at > heroStart && at < heroEnd, 'that place is inside the hero')
  assert.equal((body.match(/t\.coreConcept/g) ?? []).length, 1, 'the label once')
  assert.match(hero, /<section aria-labelledby="sage-lead-title"[^>]*>\s*<h2 id="sage-lead-title"[^>]*>\{t\.coreConcept\}<\/h2>\s*<blockquote dir="auto"/)
  // the lead comes after who he is (the portrait and the text) and before the actions
  assert.ok(hero.indexOf('sage-lead') > hero.indexOf(': heroText}') && hero.indexOf('sage-lead') < hero.indexOf('no-print mt-6'))
  assert.doesNotMatch(body.slice(body.indexOf('</header>')), /<Section title=\{t\.coreConcept\}>/, 'the old section below the hero is gone')
})

test('exactly one <h1>', () => {
  assert.equal((page.match(/<h1\b/g) ?? []).length, 1)
})

console.log('the actions in two tiers')

test('the primary row holds at most three links, each an anchor the page has, in the order research, listen, video', () => {
  const hrefs = [...primary.matchAll(/href=("[^"]*"|\{[^}]*\})/g)].map(m => m[1])
  assert.deepEqual(hrefs, ['"#research"', '"#listen"', '"#video"'])
  assert.equal((primary.match(/<a\b/g) ?? []).length, 3)
  assert.doesNotMatch(primary, /<Link\b|<button\b|<AskSageButton/)
  // each is drawn only when its section is: the same condition guards the link and its target
  assert.match(primary, /\{researchDocs\.length > 0 && \(\s*<a href="#research"/)
  assert.match(primary, /\{sage\.spotify_url && \(\s*<a href="#listen"/)
  assert.match(primary, /\{videos\.length > 0 && \(\s*<a href="#video"/)
  assert.match(body, /\{sage\.spotify_url && \(\s*<div id="listen" className="scroll-mt-20">/)
  assert.match(body, /\{videos\.length > 0 && \(\s*<div id="video" className="scroll-mt-20/)
  assert.match(body, /\{researchDocs\.length > 0 && \(\s*<div[^>]*>\s*<ResearchReader /)
  assert.match(src('components/sages/ResearchReader.tsx'), /id="research"/)
  // a page with none of the three draws no empty row
  assert.match(page, /\{\(researchDocs\.length > 0 \|\| sage\.spotify_url \|\| videos\.length > 0\) && \(\s*<div className="no-print mt-6 flex flex-wrap gap-2">/)
  // at least 44 px each
  assert.equal((primary.match(/className="sage-primary-action inline-flex min-h-11 /g) ?? []).length, 3)
})

test('the secondary strip is a list in the hero, in the order of the plan where the existing suites allow it', () => {
  assert.match(strip, /^<ul role="list" className="sage-strip no-print/)
  // the study page of בית המדרש joined the strip on 2026-12-31, after the kids' stations: eight chips now
  const order = ['href="#writings"', 'href="#quiz"', '<AskSageButton', 'stationAnchor(route.key, station.n)', 'href={beitMidrashHref(raw.id)}', 'href={`/${loc}?sage=${raw.id}`}', 'href={towerPath(loc, raw.id)}', 'href={connectHref(loc, raw.id)}']
  let last = -1
  for (const piece of order) {
    const at = strip.indexOf(piece)
    assert.ok(at > last, `${piece} comes next in the strip`)
    last = at
  }
  // every chip is a list item
  assert.equal((strip.match(/<li\b/g) ?? []).length, order.length)
})

test('every destination the old hero had is still linked from the hero or the bar', () => {
  const both = hero + bar
  for (const dest of ['href="#research"', 'href="#listen"', 'href="#video"', 'href="#writings"', 'href="#quiz"',
    '/he/kids#${stationAnchor(route.key, station.n)}', 'href={`/${loc}?sage=${raw.id}`}', 'href={towerPath(loc, raw.id)}',
    'href={connectHref(loc, raw.id)}', 'href={`/${loc}/support`}', '<AskSageButton subject={askSubject} locale={loc} />']) {
    assert.ok(both.includes(dest), dest)
  }
  // the kids' stations stay on the Hebrew page only
  assert.match(page, /const kidsStops = loc === 'he' \? stationsOfSage\(raw\.id\) : \[\]/)
})

test('support is in the sticky top bar, not in the hero, with a short label in three languages and the full title as its name', () => {
  assert.ok(!hero.includes('/support'), 'the hero has no support link')
  assert.match(bar, /<Link href=\{`\/\$\{loc\}\/support`\} aria-label=\{SUPPORT_TITLE\[loc\]\}/)
  assert.match(bar, /<span aria-hidden className="text-sm">♡<\/span>/)
  assert.match(bar, /<span className="sage-bar-support-label">\{S\.support\[loc\]\}<\/span>/)
  assert.match(bar, /sage-bar-support flex h-9 /, '36 px high like the bar\'s other buttons')
  // first in the bar's right-hand group: back, support, share, music, theme, languages
  assert.ok(bar.indexOf('sage-bar-support') < bar.indexOf('<ShareButton'))
  const support = strings(page, 'support')
  assert.deepEqual(support, { he: 'תמיכה', en: 'Support', ru: 'Поддержка' })
  for (const l of ['en', 'ru'] as const) assert.doesNotMatch(support[l], HEBREW)
})

test('the strip, the primary row and the bar label are styled by .sage- rules only, appended to globals.css', () => {
  const css = src('app/globals.css')
  const block = css.slice(css.lastIndexOf('/*', css.indexOf('The sage page\'s first screen (stage 3)')))
  assert.ok(block.length > 200)
  const rules = block.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@media[^{]*\{/g, '')
  const selectors = [...rules.matchAll(/([^{}]+)\{/g)].map(m => m[1].trim()).filter(Boolean)
  assert.ok(selectors.length >= 6)
  for (const sel of selectors) {
    for (const part of sel.split(',')) assert.match(part.trim(), /^\.sage-/, `${part.trim()} starts with .sage-`)
  }
  assert.match(block, /\.sage-strip \{[^}]*overflow-x: auto;[^}]*scroll-snap-type: x[^}]*scrollbar-width: none;/)
  assert.match(block, /\.sage-strip::-webkit-scrollbar \{ display: none; \}/)
  assert.match(block, /\.sage-strip > li > a,\s*\.sage-strip > li > button \{ min-height: 2\.75rem;/)
  assert.match(block, /@media \(min-width: 768px\) \{\s*\.sage-strip \{ flex-wrap: wrap;[^}]*overflow: visible;/)
  assert.match(block, /@media \(max-width: 359\.98px\) \{\s*\.sage-bar-support-label \{ display: none; \}/)
})

console.log('the order under the hero')

test('the biography opens the main column, before the episode and the videos, then works, writings and the journey', () => {
  const bio = body.indexOf('<Section title={t.biography}>')
  const order = [bio, body.indexOf('<div id="listen"'), body.indexOf('<div id="video"'), body.indexOf('<Section title={t.works}>'),
    body.indexOf('<WritingsSection '), body.indexOf('<Section title={t.migrationPath}>')]
  for (let i = 0; i < order.length; i++) assert.ok(order[i] > 0, `section ${i} found`)
  for (let i = 1; i < order.length; i++) assert.ok(order[i] > order[i - 1], `section ${i} after section ${i - 1}`)
  assert.ok(bio > body.indexOf('</header>'), 'the biography is below the hero')
  assert.equal((body.match(/\{sage\.bio\}/g) ?? []).length, 1)
  // the note that the text is Hebrew stays directly under the hero
  const after = body.slice(body.indexOf('</header>'))
  assert.match(after, /^<\/header>\s*\{untranslated && S\.untranslated\[loc\] && \(/)
})

console.log('the chat loads when it is asked for')

test('the page does not import ChatWidget; it draws ChatLauncher, which imports the widget dynamically', () => {
  assert.doesNotMatch(page, /from '@\/components\/chat\/ChatWidget'/)
  assert.doesNotMatch(page, /<ChatWidget\b/)
  assert.match(page, /import \{ ChatLauncher \} from '@\/components\/chat\/ChatLauncher'/)
  assert.match(page, /<ChatLauncher locale=\{loc\} initialSubject=\{askSubject\} pageSageId=\{raw\.id\} \/>/)
  const launcher = src('components/chat/ChatLauncher.tsx')
  assert.match(launcher, /^'use client'/)
  assert.match(launcher, /import\('\.\/ChatWidget'\)/)
  // the only static mention of the widget's module is a type import, which the compiler erases
  const statics = launcher.match(/^import .*ChatWidget.*$/gm) ?? []
  assert.deepEqual(statics, ["import type { ChatWidget as ChatWidgetComponent } from './ChatWidget'"])
  // the download starts before the press
  for (const ev of ['onPointerEnter={load}', 'onTouchStart={load}', 'onFocus={load}']) assert.ok(launcher.includes(ev), ev)
})

test('a first "ask about the sage" or question is caught by the launcher and handed to the widget once it listens', () => {
  const launcher = src('components/chat/ChatLauncher.tsx')
  assert.match(launcher, /onAskAboutSage\(subject => \{ setHandover\(\{ kind: 'subject', subject \}\); load\(\) \}\)/)
  assert.match(launcher, /onAskQuestion\(text => \{ setHandover\(\{ kind: 'question', text \}\); load\(\) \}\)/)
  assert.match(launcher, /if \(handover\.kind === 'subject'\) askAboutSage\(handover\.subject\)\s*else askQuestion\(handover\.text\)/)
  // the press opens the widget as if its own button had been pressed
  assert.match(launcher, /initialOpen=\{openAtStart\}/)
  assert.match(launcher, /placement="page"/)
  const widget = src('components/chat/ChatWidget.tsx')
  assert.match(widget, /const \[isOpen, setIsOpen\] = useState\(initialOpen\)/)
  assert.match(widget, /useRef<'starter' \| 'input' \| null>\(initialOpen \? 'input' : null\)/)
  assert.doesNotMatch(launcher, /track\(/, 'no event of its own: chat_open fires in the widget as before')
})

test('the launcher draws the same button, in the same place, as the widget closed on a sage page', () => {
  const button = (html: string) => {
    const m = html.match(/<button[^>]*class="([^"]*)"[^>]*>([\s\S]*?)<\/button>/)
    assert.ok(m, 'a button')
    return { classes: new Set(m[1].split(/\s+/).filter(Boolean)), svg: m[2].match(/d="([^"]*)"/)![1], label: html.match(/aria-label="([^"]*)"/)![1], title: html.match(/title="([^"]*)"/)![1] }
  }
  for (const locale of LOCALES) {
    const a = button(renderToStaticMarkup(ReactNS.createElement(ChatLauncher, { locale })))
    const b = button(renderToStaticMarkup(ReactNS.createElement(ChatWidget, { locale, placement: 'page' })))
    assert.deepEqual([...a.classes].sort(), [...b.classes].sort(), `${locale}: the same classes`)
    assert.equal(a.svg, b.svg)
    assert.equal(a.label, b.label)
    assert.equal(a.title, b.title)
    if (locale !== 'he') assert.doesNotMatch(a.label + a.title, HEBREW)
  }
})

console.log(`\n${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
