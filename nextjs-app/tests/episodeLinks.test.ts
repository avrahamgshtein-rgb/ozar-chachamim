/**
 * The two episode-link defects of 2026-12-20, handled on 2026-12-21 (data/episode-link-fix-2026-12-21.json).
 *  - sheet cell L329 (id 328, רבי יום־טוב ליפמן הלר) held the Kli Yakar's episode, which belongs to 488; it is empty now,
 *    and it stays empty, because the podcast has no episode for him at all;
 *  - the invariant that defect broke: among the sheet rows whose id AND name both match a live node — the only rows that
 *    speak the app's id space — no cell of column L may hold an episode another sage's node owns. Rows of the old id space
 *    (the drift CLAUDE.md documents) are skipped: there the id in column A is not a live node, or the name is not that
 *    node's, and 153 of them legitimately hold the episode the same person's live node owns under another id;
 *  - 586 carries one of two identical Spotify uploads; the duplicate is Spotify's, not the data's, and the record keeps both ids.
 * The sheet is read by hand (zip central directory + inline strings), as the other record tests do.
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'

let passed = 0
let failed = 0
function test(name: string, fn: () => void) {
  try { fn(); console.log(`  ok  ${name}`); passed++ } catch (e) { console.log(`  FAIL ${name}\n       ${(e as Error).message}`); failed++ }
}

const ROOT = path.join(__dirname, '..', '..')
const record = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'episode-link-fix-2026-12-21.json'), 'utf8'))
const copies = ['data.json', path.join('nextjs-app', 'public', 'data.json')]
  .map(p => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8')))

type Node = { id: string; label?: string; name?: string; spotify_url?: string }
const nodeOf = (id: string): Node => {
  const n = copies[0].nodes.find((x: Node) => String(x.id) === id)
  assert.ok(n, `no node ${id}`)
  return n!
}
const episodeId = (url: unknown): string => {
  const m = /open\.spotify\.com\/episode\/([A-Za-z0-9]+)/.exec(String(url ?? ''))
  return m ? m[1] : ''
}

/** Column A (id), C (name) and L (the episode link) of every row of the sheet. */
function sheetRows(): { row: number; id: string; name: string; episode: string }[] {
  const buf = fs.readFileSync(path.join(ROOT, 'data', 'חכמי_ישראל.xlsx'))
  let eocd = buf.length - 22
  while (buf.readUInt32LE(eocd) !== 0x06054b50) eocd--
  const count = buf.readUInt16LE(eocd + 10)
  let p = buf.readUInt32LE(eocd + 16)
  for (let i = 0; i < count; i++) {
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20)
    const nlen = buf.readUInt16LE(p + 28), elen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42)
    const name = buf.slice(p + 46, p + 46 + nlen).toString('utf8')
    p += 46 + nlen + elen + clen
    if (name !== 'xl/worksheets/sheet1.xml') continue
    const lh = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28)
    const raw = buf.slice(lh, lh + csize)
    const xml = (method === 8 ? zlib.inflateRawSync(raw) : raw).toString('utf8')
    const unescape = (s: string) => s
      .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)))
      .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    const out: { row: number; id: string; name: string; episode: string }[] = []
    for (const r of xml.matchAll(/<row r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)) {
      const row = Number(r[1])
      if (row === 1) continue
      // a cell is an inline string (<is><t>) or, for the eleven rows added in December 2026, a number (<v>): the id
      // column of those rows is t="n", and reading only inline strings would quietly leave them out of the check.
      const cell = (col: string) => {
        const m = new RegExp(`<c r="${col}${row}"[^>]*>([\\s\\S]*?)</c>`).exec(r[2])
        if (!m) return ''
        const s = /<is><t[^>]*>([\s\S]*?)<\/t><\/is>/.exec(m[1]) ?? /<v>([\s\S]*?)<\/v>/.exec(m[1])
        return s ? unescape(s[1]).trim() : ''
      }
      out.push({ row, id: cell('A'), name: cell('C'), episode: cell('L') })
    }
    assert.ok(out.length > 700, `rows read: ${out.length}`)
    return out
  }
  throw new Error('no sheet')
}
const rows = sheetRows()

test('the record names the one cell that was cleared and the one duplicate that was not touched', () => {
  assert.equal(record.fixed.length, 1)
  assert.equal(record.fixed[0].id, '328')
  assert.equal(record.fixed[0].sheet_cell, 'L329')
  assert.equal(record.fixed[0].after, null)
  assert.equal(record.reported_not_changed.length, 1)
  assert.equal(record.reported_not_changed[0].id, '586')
})

test('sheet cell L329 is empty, and its row is still the sage the record names', () => {
  const r = rows.find(x => x.row === 329)
  assert.ok(r, 'no row 329')
  assert.equal(r!.id, '328')
  assert.equal(r!.name, record.fixed[0].label)
  assert.equal(r!.episode, '', `L329 holds ${r!.episode}`)
})

test('the Kli Yakar keeps the episode that was taken out of 328: node, sheet row, portrait and description line', () => {
  const ep = episodeId(record.fixed[0].before)
  assert.equal(record.fixed[0].episode_owner, '488')
  const kli = nodeOf('488')
  assert.equal(kli.label, 'רבי שלמה אפרים מלונטשיץ (כלי יקר)')
  assert.equal(episodeId(kli.spotify_url), ep)
  const r = rows.find(x => x.id === '488' && x.name === kli.label)
  assert.ok(r && episodeId(r.episode) === ep, 'the sheet row of 488')
  const review = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'portraits-review.json'), 'utf8'))
  assert.equal(review.portraits['488'].episode, ep)
  assert.equal(review.portraits['488'].label, kli.label)
  const desc = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'description-links.json'), 'utf8'))
  const line = desc.spotify.find((x: { sage: string }) => x.sage === '488')
  assert.ok(line && episodeId(line.episode) === ep, 'the description line of 488')
})

test('328 has no episode anywhere in the app: both data.json copies, and the portraits review as no-episode', () => {
  for (const d of copies) {
    const n = d.nodes.find((x: Node) => String(x.id) === '328')
    assert.ok(n, 'no node 328')
    assert.equal(episodeId(n.spotify_url), '', `328 spotify_url: ${n.spotify_url}`)
  }
  const review = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'portraits-review.json'), 'utf8'))
  assert.equal(review.portraits['328'], undefined, '328 must have no portrait: its cover would be another sage\'s')
  assert.equal(review._left_out['328'].reason, 'no-episode')
  const desc = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'description-links.json'), 'utf8'))
  assert.equal(desc.spotify.find((x: { sage: string }) => x.sage === '328'), undefined)
})

test('no sheet row that speaks the app\'s id space holds another sage\'s episode', () => {
  const owner = new Map<string, string[]>()
  for (const n of copies[0].nodes as Node[]) {
    const e = episodeId(n.spotify_url)
    if (e) owner.set(e, [...(owner.get(e) ?? []), String(n.id)])
  }
  let live = 0
  const bad: string[] = []
  for (const r of rows) {
    const n = (copies[0].nodes as Node[]).find(x => String(x.id) === r.id)
    if (!n) continue
    if ((n.label ?? n.name ?? '').trim() !== r.name) continue   // the old id space: nothing to conclude from it
    live++
    const e = episodeId(r.episode)
    const owns = owner.get(e)
    if (e && owns && !owns.includes(r.id)) bad.push(`row ${r.row} (id ${r.id} ${r.name}) holds ${e}, owned by ${owns.join(', ')}`)
  }
  assert.ok(live > 500, `rows in the app's id space: ${live}`)
  assert.deepEqual(bad, [], bad.join('\n       '))
  // the record holds the count of 2026-12-21 (543); every sage added since adds a row (716, Rabbi Yochanan, made it 544),
  // so the count is a floor: a row may join, none may leave
  const recorded = record.counts.sheet_rows_whose_id_and_name_match_a_live_node
  assert.ok(live >= recorded, `rows in the app's id space: ${live}, the record says ${recorded}`)
})

test('586 links one of the two identical uploads, and the record keeps both ids apart', () => {
  const eps = record.reported_not_changed[0].episodes.map((e: { episode_id: string }) => e.episode_id)
  assert.equal(new Set(eps).size, 2)
  const n = nodeOf('586')
  assert.ok(eps.includes(episodeId(n.spotify_url)), `586 links ${n.spotify_url}`)
  // the duplicate the site does not link is linked by nobody
  const other = eps.find((e: string) => e !== episodeId(n.spotify_url))
  for (const d of copies) {
    const holders = (d.nodes as Node[]).filter(x => episodeId(x.spotify_url) === other)
    assert.deepEqual(holders.map(x => String(x.id)), [], `${other} must be linked by nobody`)
  }
})

test('the two data.json copies stay byte-identical', () => {
  const [a, b] = ['data.json', path.join('nextjs-app', 'public', 'data.json')]
    .map(p => fs.readFileSync(path.join(ROOT, p)))
  assert.ok(a.equals(b), 'the two data.json copies differ')
})

console.log(`\n${'-'.repeat(46)}`)
console.log(`episodeLinks: ${passed} passed, ${failed} failed`)
console.log('-'.repeat(46))
process.exit(failed > 0 ? 1 : 0)
