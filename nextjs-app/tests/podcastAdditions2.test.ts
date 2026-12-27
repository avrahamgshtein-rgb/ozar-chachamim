/**
 * The six sages added on 27 December 2026 from the podcast episodes of 19-26 December that had no
 * card on the site (ids 717-722; data/podcast-site-gap-2026-12c.json found them,
 * data/podcast-additions-2026-12c.json records them). Like the eleven of 18 December, none of them
 * has a research paper: the only source behind every sentence is the Hebrew Wikipedia article named
 * in the record — and, where the card quotes a Mishnah or a Gemara, the Wikisource page — each with
 * its page id and revision, and every claim carries the verbatim quote it rests on.
 *
 * What this file guards, the way the earlier batches' tests do:
 *   - the record holds exactly 717-722, once each, in id order;
 *   - an id still belongs to the sage it was written for (ids drift, names do not), in BOTH copies
 *     of data.json, and the node of each copy equals the node in the record field for field;
 *   - the episode on the node is one the gap file found missing, and no two sages share one;
 *   - every claim has a quote of its own from a source that is named with a page id and a revision;
 *   - no year is written that the era string does not hold (these six have none at all);
 *   - the sage shows in all three languages, and his place, field and tags are translatable;
 *   - he has a region and a map point (a sage with neither is invisible on the map and in the tower);
 *   - the two gazetteer changes the batch made are really in lib/locationCoords.ts;
 *   - he has a portrait decision, and a kept portrait has its files and its entry;
 *   - has_research is false and there is no paper file;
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
  portrait: { image: string; decision: string; kind?: string; crop?: number[]; note: string }
  notes: string[]
  has_research: boolean
  recorded_links: unknown[]
}

const rec = read('data/podcast-additions-2026-12c.json') as {
  counts: Record<string, number>
  sages: Rec[]
  not_added: Array<{ episode_title: string; episode: string; reason: string }>
  gazetteer_changes: Array<{ file: string; key: string; change: string; source: string; why: string }>
}
const gap = read('data/podcast-site-gap-2026-12c.json') as {
  counts: Record<string, unknown>
  new_since_last_gap: Array<{ episode_url: string; classification: string; sage_id: string | null }>
}
const appData = read('nextjs-app/public/data.json') as { nodes: Array<Record<string, unknown>> }
const rootData = read('data.json') as { nodes: Array<Record<string, unknown>> }
const portraitsReview = read('data/portraits-review.json') as {
  portraits: Record<string, { label: string; episode: string; image: string; kind: string; crop: number[] }>
  _left_out: Record<string, { label: string; reason: string }>
}
const portraitsData = read('nextjs-app/public/data-portraits.json') as Record<string, { label: string; kind: string }>

const IDS = ['717', '718', '719', '720', '721', '722']
const TERMS: Record<'en' | 'ru', TermDict> = { en: termsEn.terms as TermDict, ru: termsRu.terms as TermDict }
const AND = { en: 'and', ru: 'и' } as const
const OVERLAY = { en: sagesEn as Record<string, { label?: string; bio?: string; core_concept?: string }>,
                  ru: sagesRu as Record<string, { label?: string; bio?: string; core_concept?: string }> }
const HEBREW = /[א-ת]/
const sages = getAllSages()
const byId = new Map(sages.map(s => [s.id, s]))

console.log('\nthe podcast additions of 27 December 2026 (ids 717-722)')

test('the record holds exactly the ids 717-722, once each, in id order', () => {
  assert.deepEqual(rec.sages.map(r => r.id), IDS)
})

test('the counts of the record agree with the corpus the app serves', () => {
  assert.equal(rec.counts.added, IDS.length)
  assert.equal(rec.counts.links_added, 0)
  assert.equal(rec.counts.links_before, rec.counts.links_after)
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

test('the sheet row of the record says the same as the node, cell for field', () => {
  const pairs: Array<[string, string]> = [['מזהה', 'id'], ['סוג פרק', 'chapter_type'], ['שם הדמות/הנושא', 'label'],
    ['שנים/תקופה', 'era'], ['אזור/מרחב', 'location'], ['תקופה', 'era_label'], ['תחום עיקרי', 'field'],
    ['תגיות', 'tags'], ['תקציר (2–3 שורות)', 'bio'], ['רעיון מרכזי/חידוש', 'central_idea'],
    ['קישור ספוטיפיי', 'spotify_url']]
  for (const r of rec.sages) {
    for (const [cell, field] of pairs) {
      assert.equal(r.sheet_row[cell], r.node[field], `${r.id}: the cell "${cell}" differs from the node's ${field}`)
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
  const others = sages.filter(s => !IDS.includes(s.id) && s.spotify_url && seen.has(s.spotify_url))
  assert.deepEqual(others.map(s => s.id), [], 'an episode of this batch is also on a sage from another batch')
})

test('each episode is one the gap file of 27 December found new and added now', () => {
  const added = new Map(gap.new_since_last_gap.filter(e => e.classification === 'added_now').map(e => [e.episode_url, e.sage_id]))
  assert.equal(added.size, IDS.length, `the gap file marks ${added.size} episodes as added_now`)
  for (const r of rec.sages) {
    assert.ok(added.has(r.episode), `${r.id}: ${r.episode} is not marked added_now in the gap file`)
    assert.equal(added.get(r.episode), r.id, `${r.id}: the gap file gives that episode to ${added.get(r.episode)}`)
  }
})

test('every source was really fetched: a Hebrew Wikipedia or Wikisource page with a page id and a revision', () => {
  for (const r of rec.sages) {
    assert.ok(r.sources.length >= 1, `${r.id}: no source`)
    assert.ok(r.sources.some(s => s.url.startsWith('https://he.wikipedia.org/wiki/')), `${r.id}: no Hebrew Wikipedia article`)
    for (const s of r.sources) {
      assert.match(s.url, /^https:\/\/he\.(wikipedia|wikisource)\.org\/wiki\//, `${r.id}: ${s.url}`)
      assert.ok(Number.isInteger(s.pageid) && s.pageid > 0, `${r.id}: ${s.url} has no page id`)
      assert.ok(Number.isInteger(s.rev) && s.rev > 0, `${r.id}: ${s.url} has no revision`)
    }
  }
})

test("every claim carries a verbatim quote of its own, from one of the sage's sources", () => {
  for (const r of rec.sages) {
    assert.ok(r.support.length >= 5, `${r.id}: only ${r.support.length} supported claims`)
    const revs = new Map(r.sources.map(s => [s.url, s.rev]))
    for (const s of r.support) {
      assert.ok(s.claim.trim().length > 0, `${r.id}: a claim with no text`)
      assert.ok(s.quote.trim().length >= 20, `${r.id}: the quote of "${s.claim}" is too short to be one`)
      assert.ok(HEBREW.test(s.quote), `${r.id}: the quote of "${s.claim}" holds no Hebrew`)
      assert.ok(revs.has(s.source), `${r.id}: the quote of "${s.claim}" names a source the record does not list`)
      assert.equal(s.rev, revs.get(s.source), `${r.id}: the quote of "${s.claim}" names another revision than its source`)
    }
  }
})

test('a year is only ever written where the era string holds it, and the era key is one of the eleven', () => {
  for (const r of rec.sages) {
    const n = r.node as { era: string; era_key: string; era_label: string; birth_year?: number | null; death_year?: number | null; date_precision?: string | null }
    assert.ok((ALL_PERIODS as readonly string[]).includes(n.era_key), `${r.id}: era_key ${n.era_key}`)
    assert.ok(n.era_label.trim().length > 0, `${r.id}: no era_label`)
    for (const y of [n.birth_year, n.death_year]) {
      if (y === undefined || y === null) continue
      assert.ok(n.era.includes(String(y)), `${r.id}: the year ${y} is not in the era "${n.era}"`)
    }
    if (n.birth_year === undefined || n.birth_year === null) {
      assert.ok(n.death_year === undefined || n.death_year === null, `${r.id}: a death year with no birth year`)
      assert.ok(n.date_precision === undefined || n.date_precision === null, `${r.id}: a date precision with no years`)
    }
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

test('the two gazetteer changes the record names are really in lib/locationCoords.ts', () => {
  const src = readFileSync(join(REPO, 'nextjs-app', 'lib', 'locationCoords.ts'), 'utf-8')
  assert.equal(rec.gazetteer_changes.length, 2)
  for (const g of rec.gazetteer_changes) {
    assert.equal(g.file, 'nextjs-app/lib/locationCoords.ts')
    assert.ok(src.includes(`'${g.key}':`), `locationCoords.ts has no entry for ${g.key}`)
    const m = g.change.match(/(\d+\.\d+), (\d+\.\d+)\s*$/)
    assert.ok(m, `the change of ${g.key} names no pair of coordinates`)
    assert.ok(src.includes(`lat: ${m![1]}`) && src.includes(`lng: ${m![2]}`), `${g.key}: ${m![1]}, ${m![2]} is not in locationCoords.ts`)
  }
  // Araba is the point of 719, and Lod the first place of 718 and of 507.
  assert.deepEqual(resolveCoords(byId.get('719')!), { lat: 32.852, lng: 35.338 })
  assert.deepEqual(resolveCoords(byId.get('718')!), { lat: 31.951, lng: 34.888 })
  assert.deepEqual(resolveCoords(byId.get('507')!), { lat: 31.951, lng: 34.888 })
})

test('every sage has a portrait decision, and a kept portrait has its entry and its files', () => {
  for (const r of rec.sages) {
    const kept = portraitsReview.portraits[r.id]
    const out = portraitsReview._left_out[r.id]
    assert.ok(kept || out, `${r.id}: the portrait review neither keeps him nor leaves him out`)
    assert.equal(!!kept, r.portrait.decision === 'keep', `${r.id}: the record and the review disagree`)
    if (!kept) continue
    assert.equal(kept.label, r.label, `${r.id}: the review calls him "${kept.label}"`)
    assert.equal(kept.episode, r.episode.split('/').pop(), `${r.id}: the review names another episode`)
    assert.equal(kept.image, r.portrait.image, `${r.id}: the review names another picture`)
    assert.deepEqual(kept.crop, r.portrait.crop, `${r.id}: the review crops it elsewhere`)
    assert.ok(kept.crop[2] >= 240, `${r.id}: a crop of ${kept.crop[2]}px looks soft at 384`)
    assert.ok(portraitsData[r.id], `${r.id}: no entry in data-portraits.json`)
    assert.equal(portraitsData[r.id].kind, kept.kind, `${r.id}: data-portraits.json calls it a ${portraitsData[r.id].kind}`)
    for (const p of [`nextjs-app/public/portraits/${r.id}.webp`, `nextjs-app/public/portraits/${r.id}.sm.webp`,
                     `nextjs-app/assets/og/portraits/${r.id}.jpg`]) {
      assert.ok(existsSync(join(REPO, p)), `${r.id}: ${p} was not built`)
    }
  }
})

test('none of the six claims a research paper, and none has a paper file', () => {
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

test('what the sources say about a relation is written in the notes, not as a link', () => {
  const notes = (id: string) => rec.sages.find(r => r.id === id)!.notes.join(' ')
  assert.ok(notes('718').includes('הקפר'), '718: the notes do not name his teacher הקפר')
  assert.ok(/יוחנן/.test(notes('721')), '721: the notes do not name רבי יוחנן')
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
    assert.match(r.published, /^2026-12-(19|2[0-6])$/, `${r.id}: published "${r.published}"`)
  }
})

test('the gap file adds up: every feed item resolved, and the linked and unlinked cover them all', () => {
  const c = gap.counts as Record<string, number>
  assert.equal(c.feed_items, c.feed_items_resolved, 'an item of the feed was not resolved to an episode')
  assert.equal(c.linked_by_spotify_url_after + c.unlinked_after, c.feed_items, 'linked plus unlinked is not the feed')
  assert.equal(c.linked_by_spotify_url_after - c.linked_by_spotify_url_before, IDS.length)
  assert.equal(c.missing_from_site_added_now, IDS.length)
})

console.log(`\n${passed} passed, ${failed} failed\n`)
process.exit(failed ? 1 : 0)
