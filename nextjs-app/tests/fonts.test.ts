// The site's fonts live in the repo. next/font/google downloads them on every build, and on 2026-12-31 that
// failed the deploy workflow twice in a row, with nothing wrong in the site.  npm run test:fonts
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const root = join(__dirname, '..')
let passed = 0
let failed = 0
function test(name: string, fn: () => void) {
  try { fn(); passed++; console.log(`  ok  ${name}`) } catch (e) { failed++; console.error(`FAIL  ${name}\n      ${(e as Error).message}`) }
}

const source = readFileSync(join(root, 'app/fonts.ts'), 'utf8')
const calls = source.split('= localFont({').slice(1).map(c => c.slice(0, c.indexOf('\n})')))
const family = (c: string) => /'font-family', value: '([^']+)'/.exec(c)?.[1]
const files = (c: string) => [...c.matchAll(/path: '\.\.\/([^']+)'/g)].map(m => m[1])
const weights = (c: string) => [...c.matchAll(/weight: '(\d+)'/g)].map(m => m[1]).join(',')

test('no file of the app imports next/font/google', () => {
  for (const dir of ['app', 'components', 'lib'])
    for (const f of readdirSync(join(root, dir), { recursive: true }) as string[])
      if (/\.tsx?$/.test(f)) assert.ok(!/from ['"]next\/font\/google/.test(readFileSync(join(root, dir, f), 'utf8')), join(dir, f))
})

test('every font file is a real WOFF2 in the repo, and none is left unused', () => {
  const used = new Set(calls.flatMap(files))
  for (const f of used) {
    assert.ok(existsSync(join(root, f)), f)
    assert.equal(readFileSync(join(root, f)).subarray(0, 4).toString('latin1'), 'wOF2', f)
  }
  assert.deepEqual(readdirSync(join(root, 'assets/fonts')).filter(f => f.endsWith('.woff2')).map(f => `assets/fonts/${f}`).sort(), [...used].sort())
})

test('the two families keep the names the CSS asks for, with their weights and a Hebrew and a Latin subset', () => {
  const expected: Record<string, [string, number]> = { 'Frank Ruhl Libre': ['300,400,500,700,900', 3], Heebo: ['300,400,500,600,700', 5] }
  for (const [name, [w, subsets]] of Object.entries(expected)) {
    const own = calls.filter(c => family(c) === name)
    assert.equal(own.length, subsets, name)
    for (const c of own) assert.equal(weights(c), w, name)
    for (const range of ['u+0590-05ff', 'u+00??']) assert.equal(own.filter(c => c.includes(range)).length, 1, `${name} ${range}`)
  }
  assert.equal(calls.filter(c => !family(c) || !c.includes("'unicode-range'")).length, 0)
})

test('the licences are kept beside the files', () => {
  for (const f of ['OFL-frankruhllibre.txt', 'OFL-heebo.txt']) assert.match(readFileSync(join(root, 'assets/fonts', f), 'utf8'), /SIL OPEN FONT LICENSE/i)
})

console.log(`\n${passed} passed, ${failed} failed`)
if (failed) process.exit(1)
