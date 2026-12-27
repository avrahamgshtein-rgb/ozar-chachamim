import { equal, ok } from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

const NEW_EVENTS = ['quest_open', 'quest_station', 'quest_meet', 'quest_answer', 'quest_finish', 'quest_voice', 'quest_hall', 'quest_bundle', 'quest_daily', 'quest_court', 'quest_memory', 'quest_temple', 'quest_talk']
const DIR = join(__dirname, '..', 'components', 'timeQuest')
const ANALYTICS = readFileSync(join(__dirname, '..', 'lib', 'analytics.ts'), 'utf8')

const files = readdirSync(DIR).filter(f => f.endsWith('.tsx')).map(f => ({ f, src: readFileSync(join(DIR, f), 'utf8') }))

/** Every `track(` call: its event name and the text of its argument list. */
function calls(src: string): { name: string; args: string }[] {
  const out: { name: string; args: string }[] = []
  for (const m of src.matchAll(/\btrack\(\s*'([a-z_]+)'/g)) {
    let depth = 1, i = m.index! + m[0].indexOf('(') + 1
    const start = i
    for (; i < src.length && depth; i++) { if (src[i] === '(') depth++; else if (src[i] === ')') depth-- }
    out.push({ name: m[1], args: src.slice(start, i - 1) })
  }
  return out
}

test('every new quest event is in the closed AnalyticsEvent list', () => {
  const union = ANALYTICS.slice(ANALYTICS.indexOf('export type AnalyticsEvent'), ANALYTICS.indexOf('type Props'))
  for (const name of NEW_EVENTS) ok(union.includes(`'${name}'`), name)
})

test('every new quest event is fired from the game, exactly where it belongs', () => {
  const all = files.flatMap(({ f, src }) => calls(src).map(c => ({ ...c, f })))
  for (const name of NEW_EVENTS) equal(all.filter(c => c.name === name).length, name === 'quest_answer' ? 3 : 1, `${name} call sites`)
  for (const c of all) if (c.name.startsWith('quest_')) equal(c.f, 'TimeQuest.tsx')
})

test('no track() call in the game carries a sage name, a sage id, a question or its text (events hold only periods and coarse bands)', () => {
  const ALLOWED = new Set(['locale', 'period', 'ok', 'kind', 'stations', 'met', 'state', 'step', 'bundle', 'streak', 'stage', 'pairs', 'moves', 'place', 'topic', 'who'])
  const FORBIDDEN_WORDS = /\b(name|label|id|ids|question|bio|note|choices|answer|title|years|place|local|sage)\b/
  let seen = 0
  for (const { f, src } of files) {
    for (const c of calls(src)) {
      seen++
      const body = c.args.replace(/^[^,]*,/, '') // the properties, after the event name
      const keys = [...body.matchAll(/([A-Za-z_]+)\s*:/g)].map(m => m[1])
      for (const key of keys) ok(ALLOWED.has(key), `${f}: ${c.name} carries "${key}"`)
      // the values: strip string literals, then no identifier that names a person or a question
      const values = body.replace(/'[^']*'/g, "''").replace(/([A-Za-z_]+)\s*:/g, '')
      ok(!FORBIDDEN_WORDS.test(values.replace(/stop\.period|stops\.length|\bn\b/g, '')), `${f}: ${c.name} value "${values.trim()}"`)
    }
  }
  ok(seen >= 8, 'the scan found the calls')
})
