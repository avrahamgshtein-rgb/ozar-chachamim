/**
 * The eleven sages added on 18 December 2026 from the podcast episodes that had no card on the site
 * (ids 705-715; data/podcast-site-gap-2026-12.json found them, data/podcast-additions-2026-12.json
 * records them). None of them has a research paper: the only source behind every sentence is the
 * Hebrew Wikipedia article named in the record, with its page id and revision, and every claim in a
 * bio or a core idea carries the verbatim quote it rests on.
 *
 * What this file guards, the way the earlier batches' tests do:
 *   - the record holds exactly 705-715, once each, in id order;
 *   - an id still belongs to the sage it was written for (ids drift, names do not), in BOTH copies
 *     of data.json, and the node of each copy equals the node in the record field for field;
 *   - the episode on the node is the episode the gap file found missing, and no two share one;
 *   - every claim has a quote of its own from a source that is named with a revision;
 *   - the sage shows in all three languages: an English and a Russian label, bio and core concept
 *     with no Hebrew left in them, and a place, field and tags the vocabulary can translate;
 *   - he has a region and a map point (a sage with neither is invisible on the map and in the tower);
 *   - has_research is false and there is no paper file, so nothing claims a paper that is not there;
 *   - Pascal Levy stays out, with the reason, and is on no card.
 *
 * Not asserted on purpose: a total number of sages or sheet rows (the next batch adds more).
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { getAllSages } from '../lib/serverData'
import { translateTerm, type TermDict } from '../lib/terms'
import { regionsOf } from '../lib/regions'
import { resolveCoords } from '../lib/locationCoords'
import { ALL_PERIODS } from '../lib/types'
import termsEn from '../public/i18n/terms.en.json'
import termsRu from '../public/i18n/terms.ru.json'
import sagesEn from '../public/i18n/sages.en.json'
import sagesRu from '../public/i18n/sages.ru.json'

let passed = 0
let failed = 0

function test(name: string, fn: () => void) {
  try {
    fn()
    console.log(`  ok  ${name}`)
    passed++
  } catch (e) {
    console.log(`  FAIL ${name}`)
    console.log(`       ${(e as Error).message}`)
    failed++
  }
}

const REPO = join(__dirname, '..', '..')
const read = (p: string) => JSON.parse(readFileSync(join(REPO, p), 'utf-8'))

interface Support { claim: string; quote: string; source: string; rev: number }
interface Rec {
  id: string
  label: string
  episode_title: string
  episode: string
  published: string
  node: Record<string, unknown>
  sheet_row: Record<string, unknown>
  en: { label: string; bio: string; core_concept: string }
  ru: { label: string; bio: string; core_concept: string }
  sources: Array<{ title: string; url: string; pageid: number; rev: number }>
  support: Support[]
  notes: string[]
  has_research: boolean
  recorded_links: unknown[]
}

const rec = read('data/podcast-additions-2026-12.json') as {
  counts: Record<string, number>
  sages: Rec[]
  not_added: Array<{ episode_title: string; episode: string; reason: string }>
  region_keywords_added: Array<{ keyword: string; region: string }>
}
const gap = read('data/podcast-site-gap-2026-12.json') as {
  missing_from_site: Array<{ episode_url: string; title: string }>
}
const appData = read('nextjs-app/public/data.json') as { nodes: Array<Record<string, unknown>> }
const rootData = read('data.json') as { nodes: Array<Record<string, unknown>> }

const IDS = ['705', '706', '707', '708', '709', '710', '711', '712', '713', '714', '715']
const TERMS: Record<'en' | 'ru', TermDict> = { en: termsEn.terms as TermDict, ru: termsRu.terms as TermDict }
const AND = { en: 'and', ru: 'и' } as const
const OVERLAY = { en: sagesEn as Record<string, { label?: string; bio?: string; core_concept?: string }>,
                  ru: sagesRu as Record<string, { label?: string; bio?: string; core_concept?: string }> }
const HEBREW = /[א-ת]/
const sages = getAllSages()
const byId = new Map(sages.map(s => [s.id, s]))

console.log('\nthe podcast additions of December 2026 (ids 705-715)')

test('the record holds exactly the ids 705-715, once each, in id order', () => {
  assert.deepEqual(rec.sages.map(r => r.id), IDS)
})

test('the counts of the record agree with the corpus the app serves', () => {
  assert.equal(rec.counts.added, IDS.length)
  assert.equal(rec.counts.links_added, 0)
  assert.equal(rec.counts.sages_after - rec.counts.sages_before, IDS.length)
  assert.ok(sages.length >= rec.counts.sages_after, `the app serves ${sages.length} sages, fewer than the ${rec.counts.sages_after} after this batch`)
})

test('an id still belongs to the sage it was written for, in both copies of data.json', () => {
  for (const r of rec.sages) {
    assert.equal(byId.get(r.id)?.label, r.label, `${r.id}: the corpus now says "${byId.get(r.id)?.label}"`)
    for (const [name, data] of [['nextjs-app/public/data.json', appData], ['data.json', rootData]] as const) {
      const node = data.nodes.find(n => n.id === r.id)
      assert.ok(node, `${r.id} is missing from ${name}`)
      assert.equal(node.label, r.label, `${r.id}: ${name} says "${node.label}"`)
    }
  }
})

test('the node of each copy of data.json equals the node in the record, field for field', () => {
  for (const r of rec.sages) {
    for (const [name, data] of [['nextjs-app/public/data.json', appData], ['data.json', rootData]] as const) {
      assert.deepEqual(data.nodes.find(n => n.id === r.id), r.node, `${r.id}: ${name} differs from the record`)
    }
  }
})

test('the episode on the node is the one the record names, an episode address, and no two sages share one', () => {
  const seen = new Set<string>()
  for (const r of rec.sages) {
    assert.match(r.episode, /^https:\/\/open\.spotify\.com\/episode\/[A-Za-z0-9]{22}$/, `${r.id}: ${r.episode}`)
    assert.equal(r.node.spotify_url, r.episode, `${r.id}: the node's spotify_url`)
    assert.equal(byId.get(r.id)?.spotify_url, r.episode, `${r.id}: the corpus's spotify_url`)
    assert.ok(!seen.has(r.episode), `${r.id}: the episode ${r.episode} is on another sage too`)
    seen.add(r.episode)
  }
})

test('each episode is one the gap file found missing from the site', () => {
  const missing = new Set(gap.missing_from_site.map(e => e.episode_url))
  for (const r of rec.sages) assert.ok(missing.has(r.episode), `${r.id}: ${r.episode} is not in the gap file`)
})

test('every sage has a source that was really fetched: a Hebrew Wikipedia article with a page id and a revision', () => {
  for (const r of rec.sages) {
    assert.ok(r.sources.length >= 1, `${r.id}: no source`)
    for (const s of r.sources) {
      assert.match(s.url, /^https:\/\/he\.wikipedia\.org\/wiki\//, `${r.id}: ${s.url}`)
      assert.ok(Number.isInteger(s.pageid) && s.pageid > 0, `${r.id}: pageid`)
      assert.ok(Number.isInteger(s.rev) && s.rev > 0, `${r.id}: rev`)
    }
  }
})

test('every claim carries a verbatim quote of its own, from one of the sage\'s sources', () => {
  for (const r of rec.sages) {
    assert.ok(r.support.length >= 3, `${r.id}: only ${r.support.length} supported claims`)
    const urls = new Set(r.sources.map(s => s.url))
    for (const s of r.support) {
      assert.ok(s.claim.trim().length > 0, `${r.id}: a claim with no text`)
      assert.ok(s.quote.trim().length >= 20, `${r.id}: the quote of "${s.claim}" is too short to be one`)
      assert.ok(HEBREW.test(s.quote), `${r.id}: the quote of "${s.claim}" holds no Hebrew`)
      assert.ok(urls.has(s.source), `${r.id}: the quote of "${s.claim}" names a source the record does not list`)
      assert.ok(Number.isInteger(s.rev) && s.rev > 0, `${r.id}: the quote of "${s.claim}" has no revision`)
    }
  }
})

test('a year is only ever written where the era string holds it, and the era key is one of the eleven', () => {
  for (const r of rec.sages) {
    const n = r.node as { era: string; era_key: string; era_label: string; birth_year?: number; death_year?: number }
    assert.ok((ALL_PERIODS as readonly string[]).includes(n.era_key), `${r.id}: era_key ${n.era_key}`)
    assert.ok(n.era_label.trim().length > 0, `${r.id}: no era_label`)
    for (const y of [n.birth_year, n.death_year]) {
      if (y === undefined) continue
      assert.ok(n.era.includes(String(y)), `${r.id}: the year ${y} is not in the era "${n.era}"`)
    }
    if (n.birth_year === undefined) assert.equal(n.death_year, undefined, `${r.id}: a death year with no birth year`)
  }
})

test('every sage shows in English and in Russian: a label, a bio and a core concept with no Hebrew left in them', () => {
  for (const r of rec.sages) {
    for (const loc of ['en', 'ru'] as const) {
      const e = OVERLAY[loc][r.id]
      assert.ok(e, `${r.id}: no entry in sages.${loc}.json`)
      for (const k of ['label', 'bio', 'core_concept'] as const) {
        const v = e[k]
        assert.ok(v && v.trim().length > 0, `${r.id}: ${loc} ${k} is empty`)
        assert.ok(!HEBREW.test(v), `${r.id}: ${loc} ${k} still holds Hebrew letters`)
        assert.equal(v, r[loc][k], `${r.id}: ${loc} ${k} differs from the record`)
      }
    }
  }
})

test('the place, field and tags of every sage are translated by the vocabulary, in both languages', () => {
  for (const r of rec.sages) {
    const n = r.node as { field: string; location: string; tags: string }
    for (const loc of ['en', 'ru'] as const) {
      for (const [what, text] of [['field', n.field], ['location', n.location], ['tags', n.tags]] as const) {
        assert.ok(translateTerm(text, TERMS[loc], AND[loc]), `${r.id}: ${loc} has no words for the ${what} "${text}"`)
      }
    }
  }
})

test('every sage has a region and a map point, so he is on the map and in a sector of the tower', () => {
  for (const r of rec.sages) {
    const sage = byId.get(r.id)!
    assert.ok(regionsOf(sage.location).length > 0, `${r.id}: "${sage.location}" maps to no region`)
    assert.ok(resolveCoords(sage), `${r.id}: "${sage.location}" resolves to no map point`)
  }
})

test('the region keywords the batch added are in lib/regions.ts and belong to the places of these sages', () => {
  const src = readFileSync(join(REPO, 'nextjs-app', 'lib', 'regions.ts'), 'utf-8')
  const places = rec.sages.map(r => (r.node as { location: string }).location).join(' ; ')
  for (const { keyword, region } of rec.region_keywords_added) {
    assert.ok(src.includes(`['${keyword}', '${region}']`), `regions.ts does not hold ['${keyword}', '${region}']`)
    assert.ok(places.includes(keyword), `the keyword ${keyword} is in no place of 705-715`)
  }
})

test('none of the eleven claims a research paper, and none has a paper file', () => {
  for (const r of rec.sages) {
    assert.equal(r.has_research, false, `${r.id}: the record claims a paper`)
    assert.equal(r.node.has_research, false, `${r.id}: the node claims a paper`)
    assert.equal(byId.get(r.id)?.has_research, false, `${r.id}: the corpus claims a paper`)
    for (const suffix of ['', '.en', '.ru']) {
      const p = join(REPO, 'nextjs-app', 'public', 'research', `${r.id}${suffix}.json`)
      assert.ok(!existsSync(p), `${r.id}: a paper file exists at ${p} but has_research is false`)
    }
  }
})

test('the batch records no link, and the record says so', () => {
  for (const r of rec.sages) assert.deepEqual(r.recorded_links, [], `${r.id}: a link was recorded`)
})

test('Pascal Levy stays out, with the reason, and is on no card', () => {
  const out = rec.not_added.find(e => e.episode_title.includes('פסקל לוי'))
  assert.ok(out, 'the record does not say why פסקל לוי was left out')
  assert.match(out.reason, /שנת פטירה/, 'the reason does not name the death year that is the threshold')
  assert.match(out.episode, /^https:\/\/open\.spotify\.com\/episode\//)
  assert.ok(!sages.some(s => s.label.includes('פסקל')), 'פסקל לוי is on the roster after all')
})

test('every sage carries the title and the date of the episode he came from', () => {
  for (const r of rec.sages) {
    assert.ok(r.episode_title.trim().length > 0, `${r.id}: no episode title`)
    assert.match(r.published, /^\d{4}-\d{2}-\d{2}$/, `${r.id}: published "${r.published}"`)
  }
})

console.log(`\n${passed} passed, ${failed} failed\n`)
process.exit(failed ? 1 : 0)
