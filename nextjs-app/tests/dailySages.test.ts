/**
 * Sages added on the day their episode was published, one at a time (data/daily-sages.json, from
 * 29 December 2026: 723, Rabbi Shabbetai Donnolo). None has a research paper; every claim in the
 * bio and the core idea carries a verbatim quote from a page that was really read. A new sage is
 * one more entry in the record: nothing here names a total, and nothing needs editing for him.
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { getAllSages } from '../lib/serverData'
import { translateTerm, type TermDict } from '../lib/terms'
import { regionsOf } from '../lib/regions'
import { resolveCoords } from '../lib/locationCoords'
import { ALL_PERIODS } from '../lib/types'
import { sageVideos } from '../lib/youtube'

let passed = 0
let failed = 0
function test(name: string, fn: () => void) {
  try { fn(); console.log(`  ok  ${name}`); passed++ } catch (e) {
    console.log(`  FAIL ${name}\n       ${(e as Error).message}`); failed++
  }
}

const REPO = join(__dirname, '..', '..')
const read = (p: string) => JSON.parse(readFileSync(join(REPO, p), 'utf-8'))
type Text = { label: string; bio: string; core_concept: string }
interface Rec {
  id: string; label: string; episode_title: string; episode: string; published: string
  en: Text; ru: Text; node: Record<string, unknown>
  sources: Array<{ kind: 'wikipedia' | 'scan' | 'sefaria'; title: string; url: string; pageid?: number; rev?: number }>
  support: Array<{ claim: string; quote: string; source: string; rev?: number; where?: string }>
  gazetteer_added?: { key: string; lat: number; lng: number }
}
const recs = (read('data/daily-sages.json') as { sages: Rec[] }).sages
const copies = ['data.json', 'nextjs-app/public/data.json'].map(p => ({ p, nodes: read(p).nodes as Array<Record<string, unknown>> }))
const review = read('data/portraits-review.json') as { portraits: Record<string, { label: string; episode: string }>; _left_out: Record<string, { reason: string }> }
const portraits = read('nextjs-app/public/data-portraits.json') as Record<string, unknown>
const terms = { en: read('nextjs-app/public/i18n/terms.en.json').terms as TermDict, ru: read('nextjs-app/public/i18n/terms.ru.json').terms as TermDict }
const overlay = { en: read('nextjs-app/public/i18n/sages.en.json'), ru: read('nextjs-app/public/i18n/sages.ru.json') } as Record<'en' | 'ru', Record<string, Text>>
const sages = getAllSages()
const HEBREW = /[א-ת]/

console.log('\nsages added on the day of their episode')

test('the record holds each sage once, Rabbi Shabbetai Donnolo among them', () => {
  assert.equal(new Set(recs.map(r => r.id)).size, recs.length)
  assert.equal(recs.find(r => r.id === '723')?.label, 'רבי שבתי דונולו')
})

for (const r of recs) {
  const sage = sages.find(s => s.id === r.id)
  test(`${r.id}: the id is still ${r.label}, and both copies of data.json equal the record`, () => {
    assert.equal(sage?.label, r.label)
    for (const c of copies) assert.deepEqual(c.nodes.find(n => n.id === r.id), r.node, c.p)
  })
  test(`${r.id}: his own episode, on no other sage`, () => {
    assert.match(r.episode, /^https:\/\/open\.spotify\.com\/episode\/[A-Za-z0-9]{22}$/)
    assert.equal(sage!.spotify_url, r.episode)
    assert.deepEqual(sages.filter(s => s.spotify_url === r.episode).map(s => s.id), [r.id])
    assert.ok(r.episode_title.trim() && /^\d{4}-\d\d-\d\d$/.test(r.published))
  })
  test(`${r.id}: every claim has a quote from a source that says which page it is`, () => {
    const src = new Map(r.sources.map(s => [s.url, s]))
    for (const s of r.sources) if (s.kind === 'wikipedia') assert.ok(s.pageid! > 0 && s.rev! > 0, s.url)
    assert.ok(r.support.length >= 5)
    for (const s of r.support) {
      const from = src.get(s.source)
      assert.ok(from, `"${s.claim}" names a source the record does not list`)
      assert.ok(s.claim.trim() && s.quote.trim().length >= 20, s.claim)
      if (from!.kind === 'wikipedia') assert.equal(s.rev, from!.rev, s.claim)
      else assert.ok(s.where?.trim(), `"${s.claim}" does not say which page`)
    }
  })
  test(`${r.id}: his years are in the era text, and the era key is known`, () => {
    assert.ok((ALL_PERIODS as readonly string[]).includes(r.node.era_key as string))
    for (const y of [r.node.birth_year, r.node.death_year]) if (y != null) assert.ok(String(r.node.era).includes(String(y)), String(y))
  })
  test(`${r.id}: English and Russian, with no Hebrew left in them`, () => {
    for (const l of ['en', 'ru'] as const) {
      assert.deepEqual(overlay[l][r.id], r[l])
      for (const v of Object.values(r[l])) assert.ok(v.trim() && !HEBREW.test(v), `${l}: ${v.slice(0, 40)}`)
      for (const f of ['field', 'location', 'tags']) assert.ok(translateTerm(r.node[f] as string, terms[l], l === 'en' ? 'and' : 'и'), `${l}: ${f}`)
    }
  })
  test(`${r.id}: a region and a map point`, () => {
    assert.ok(regionsOf(sage!.location).length > 0)
    const at = resolveCoords(sage!)
    assert.ok(at)
    if (r.gazetteer_added) assert.deepEqual(at, { lat: r.gazetteer_added.lat, lng: r.gazetteer_added.lng })
  })
  test(`${r.id}: a portrait decision, and the built files of a kept one`, () => {
    const kept = review.portraits[r.id]
    assert.ok(kept || (review._left_out[r.id] && review._left_out[r.id].reason !== 'no-episode'))
    if (!kept) return
    assert.equal(kept.label, r.label)
    assert.equal(kept.episode, r.episode.split('/').pop())
    assert.ok(portraits[r.id])
    for (const p of ['public/portraits/ID.webp', 'public/portraits/ID.sm.webp', 'assets/og/portraits/ID.jpg']) assert.ok(existsSync(join(REPO, 'nextjs-app', p.replace('ID', r.id))), p)
  })
  test(`${r.id}: no research paper is claimed`, () => {
    assert.equal(sage!.has_research, false)
    assert.ok(!existsSync(join(REPO, 'nextjs-app/public/research', `${r.id}.json`)))
  })
}

test('Rabbi Shabbetai Donnolo has a video in each of the three languages', () => {
  for (const l of ['he', 'en', 'ru'] as const) assert.equal(sageVideos('723', l).length, 1, l)
})

console.log(`\n${passed} passed, ${failed} failed\n`)
process.exit(failed ? 1 : 0)
