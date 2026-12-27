import { deepEqual, equal, ok } from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { LEGACY_HOSTS, isTestHost } from '../lib/siteUrl'
import { cameFromGame, clearFromGame, isSagePath, markFromGame } from '../lib/backToGame'

// The owner could not find the way back (2026-12-24): a button on the stage,
// and an error page that says what broke where we test. Source-level checks.
const root = join(__dirname, '..')
const quest = readFileSync(join(root, 'components/timeQuest/TimeQuest.tsx'), 'utf8')
const css = readFileSync(join(root, 'components/timeQuest/TimeQuest.module.css'), 'utf8')
const errorPage = readFileSync(join(root, 'app/[locale]/error.tsx'), 'utf8')

test('one back button, on the stage, calling goTo(index - 1)', () => {
  equal(quest.split('aria-label="חזרה לתחנה הקודמת"').length - 1, 1)
  const at = quest.indexOf('className={styles.backStation}')
  ok(at > 0, 'the button uses .backStation')
  equal(quest.split('styles.backStation').length - 1, 1)
  const tag = quest.slice(quest.lastIndexOf('<button', at), quest.indexOf('</button>', at))
  ok(tag.includes('type="button"'))
  ok(tag.includes('onClick={() => goTo(index - 1)}'))
  ok(tag.includes('→ לתחנה הקודמת'))
  // Inside the HUD column with the station chips.
  const hud = quest.indexOf('className={styles.hudTop}')
  ok(hud > 0 && hud < at && quest.indexOf('</div>', hud) > at, 'inside .hudTop')
})

test('hidden at the first station and in a court, a cover or the passage', () => {
  const at = quest.indexOf('className={styles.backStation}')
  const gate = quest.slice(quest.lastIndexOf('{', quest.lastIndexOf('<button', at)), at)
  for (const part of ['index > 0', 'court === null', 'cover === null', 'passage === null']) ok(gate.includes(part), part)
  // The end screen returns before the stage is drawn.
  ok(quest.indexOf('if (progress.finished && index === stops.length - 1') < at)
})

test('.backStation is a touch target of at least 40 px', () => {
  const rule = /\.backStation\s*\{([^}]*)\}/.exec(css)
  ok(rule, 'rule exists')
  const h = /min-height:\s*(\d+)px/.exec(rule![1])
  ok(h && Number(h[1]) >= 40)
  ok(rule![1].includes('pointer-events: auto'), 'clickable inside the pointer-less HUD')
})

test('the error page shows its detail only on test hosts', () => {
  for (const h of ['localhost', '127.0.0.1', 'ozar-chachamim-app-abc123.vercel.app', 'ozar-chachamim-app-git-some-branch.vercel.app']) equal(isTestHost(h), true, h)
  for (const h of ['www.ozarchachamim.org', 'ozarchachamim.org', 'vercel.app.evil.com', 'example.com', ...LEGACY_HOSTS]) equal(isTestHost(h), false, h)
  ok(errorPage.includes('useEffect(() => { setDetail(isTestHost(window.location.hostname)) }, [])'))
  ok(errorPage.includes('useState(false)'), 'off in the server render')
  ok(/\{detail && \(\s*<pre dir="ltr"/.test(errorPage), 'the block is gated on detail')
  ok(errorPage.includes('slice(0, 300)') && errorPage.includes('slice(0, 3)') && errorPage.includes('slice(0, 200)'))
})

// The finish (2026-12-24): a hook declared below the end screen's early return made
// React throw "Rendered fewer hooks than expected" the moment the last station was
// finished, and the owner met the site's error page on his phone. No hook may be
// called after that return.
test('no hook is called after the end screen returns early', () => {
  const src = readFileSync(join(__dirname, '..', 'components', 'timeQuest', 'TimeQuest.tsx'), 'utf8')
  const lines = src.split('\n')
  const at = lines.findIndex(l => l.includes('if (progress.finished && index === stops.length - 1'))
  ok(at > 0, 'the end screen early return is where the test expects it')
  const late = lines.slice(at + 1).map((l, i) => [at + 2 + i, l] as const)
    .filter(([, l]) => /(^|[^A-Za-z0-9_.])use[A-Z][A-Za-z]*\s*[<(]/.test(l) && !l.trim().startsWith('//') && !l.trim().startsWith('*'))
  deepEqual(late.map(([n, l]) => `${n}: ${l.trim().slice(0, 80)}`), [])
})

// The owner's phone, 2026-12-27: a sage's page opened from the game had no way back to it.
test('a sage page opened from the game offers the way back', () => {
  for (const p of ['/he/sage/505', '/he/sage/505/', '/en/sage/2', '/he/sages']) ok(isSagePath(p), p)
  for (const p of ['/he', '/he/time-quest', '/he/tower/505', '/he/sage', '/he/sage/2/x']) ok(!isSagePath(p), p)
  equal(cameFromGame(), false, 'no storage: no button, and nothing thrown')
  const kept = new Map<string, string>()
  ;(globalThis as { sessionStorage?: unknown }).sessionStorage = {
    getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v) }, removeItem: (k: string) => { kept.delete(k) },
  }
  markFromGame(); equal(cameFromGame(), true)
  clearFromGame(); equal(cameFromGame(), false)
  delete (globalThis as { sessionStorage?: unknown }).sessionStorage
  // One listener in the game covers every link; it sits above the end screen's return (the hooks test below it).
  ok(/addEventListener\('click', leaving, true\)/.test(quest))
  for (const page of ['app/[locale]/sage/[id]/page.tsx', 'app/[locale]/sages/page.tsx'])
    ok(/<BackToGame locale=\{/.test(readFileSync(join(root, page), 'utf8')), page)
})

test('the opening: the two travellers stand side by side, and a low screen can still scroll to the top', () => {
  ok(/\.openingCards\s*\{[^}]*grid-template-columns:\s*1fr 1fr/.test(css))
  ok(/\.opening\s*\{[^}]*justify-content:\s*safe center/.test(css))
})
