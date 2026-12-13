// Runs every `test:*` script of package.json, one after the other, and keeps
// going when one fails (the old `npm test` was a chain of `&&` and stopped at
// the first red one, hiding the rest). Prints a table at the end and exits 1
// if any failed. `node scripts/run-all-tests.mjs [substring ...]` runs only
// the scripts whose name contains one of the substrings.
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const only = process.argv.slice(2)
const names = Object.keys(pkg.scripts).filter(
  n => n.startsWith('test:') && (only.length === 0 || only.some(o => n.includes(o))),
)
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
const rows = []
for (const name of names) {
  const t0 = Date.now()
  console.log(`\n=== npm run ${name} ===`)
  const r = spawnSync(npm, ['run', '--silent', name], { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' })
  rows.push({ name, ok: r.status === 0, secs: ((Date.now() - t0) / 1000).toFixed(1) })
}
console.log('\n=== summary ===')
for (const r of rows) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name.padEnd(28)} ${r.secs}s`)
const failed = rows.filter(r => !r.ok)
console.log(`\n${rows.length - failed.length} passed, ${failed.length} failed of ${rows.length}`)
if (failed.length) console.log('failed: ' + failed.map(r => r.name).join(', '))
process.exit(failed.length ? 1 : 0)
