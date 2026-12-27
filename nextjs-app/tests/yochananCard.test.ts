/**
 * The card of Rabbi Yochanan bar Nappacha (id 716), added on 21 December 2026 from the owner's podcast
 * episode of 20 December and his three videos (data/podcast-additions-2026-12b.json is the record).
 * He has no research paper: every sentence of his bio and core idea rests on a quote from one of three
 * pages that were fetched (the Hebrew Wikipedia article, Bava Metzia 84a and the Rambam's introduction
 * to the Mishneh Torah, both on Hebrew Wikisource), each with a page id and a revision.
 *
 * What this file guards:
 *   - the record holds exactly 716, and the id still belongs to Rabbi Yochanan bar Nappacha, in BOTH copies
 *     of data.json, which stay byte-identical; the node of each copy equals the record's, field for field;
 *   - he is NOT Rabban Yochanan ben Zakkai (592), who keeps his own episode, label and paper;
 *   - every claim has a quote of its own from a source named with a revision, and each of the six links has one;
 *   - three languages with no Hebrew left in them, a region and a map point, a vocabulary for his place, field and tags;
 *   - the six links exist in the corpus the app serves, each in the direction its quote reads;
 *   - his three videos are each on the page of their own language only;
 *   - the portrait is an illustration drawn without a beard on purpose, and the review says why;
 *   - the Rambam's list (generation 36) now holds him, behind Shmuel, so Shmuel's own road is unchanged;
 *   - the chat finds him for "רבי יוחנן" and Rabban Yochanan ben Zakkai for "רבן יוחנן בן זכאי".
 *
 * Not asserted: a total number of sages or links (the next batch adds more). The quotes were verified
 * against the pages by machine when the record was made; the pages are not in the repository.
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { getAllConnections, getAllSages } from '../lib/serverData'
import { translateTerm, type TermDict } from '../lib/terms'
import { regionsOf } from '../lib/regions'
import { resolveCoords } from '../lib/locationCoords'
import { sageVideos } from '../lib/youtube'
import { portraitOf } from '../lib/portraits'
import { SINAI_CHAIN } from '../lib/sinaiChain'
import { buildSinaiIndex, resolveChain, sinaiPath } from '../lib/sinaiPath'
import { buildLineageIndex } from '../components/viz/lineage'
import { extractMentionedSages } from '../lib/rag/entityExtraction'
import { localNamesFor } from '../lib/rag/buildContext'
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

interface Rec {
  id: string
  label: string
  episode_title: string
  episode: string
  published: string
  node: Record<string, unknown>
  en: { label: string; bio: string; core_concept: string }
  ru: { label: string; bio: string; core_concept: string }
  sources: Array<{ title: string; url: string; pageid: number; rev: number }>
  support: Array<{ claim: string; quote: string; source: string; rev: number }>
  notes: string[]
  has_research: boolean
  recorded_links: Array<{ source: string; target: string; type: string; label_source: string; label_target: string; quote: string; source_url: string; rev: number }>
}
const rec = read('data/podcast-additions-2026-12b.json') as { counts: Record<string, number>; sages: Rec[] }
const sage716 = rec.sages[0]
const appData = read('nextjs-app/public/data.json') as { nodes: Array<Record<string, unknown>>; links: Array<Record<string, string>> }
const rootData = read('data.json') as { nodes: Array<Record<string, unknown>>; links: Array<Record<string, string>> }
const reviewJson = read('data/portraits-review.json') as { portraits: Record<string, { kind: string; note?: string }> }
const HEBREW = /[א-ת]/

const sages = getAllSages()
const byId = new Map(sages.map(s => [s.id, s]))
const connections = getAllConnections()

console.log('\nthe card of Rabbi Yochanan bar Nappacha (716)')

test('the record holds exactly one sage, 716, and says what was added', () => {
  assert.equal(rec.sages.length, 1)
  assert.equal(sage716.id, '716')
  assert.equal(rec.counts.added, 1)
  assert.equal(rec.counts.links_added, 6)
  assert.equal(rec.counts.sages_after - rec.counts.sages_before, 1)
  assert.ok(sages.length >= rec.counts.sages_after, `the app serves ${sages.length} sages`)
})

test('716 is Rabbi Yochanan bar Nappacha in the corpus and in both copies of data.json, which are byte-identical', () => {
  assert.equal(byId.get('716')?.label, 'רבי יוחנן בר נפחא')
  for (const [name, data] of [['nextjs-app/public/data.json', appData], ['data.json', rootData]] as const) {
    const node = data.nodes.find(n => n.id === '716')
    assert.deepEqual(node, sage716.node, `${name}: the node differs from the record`)
    assert.equal(data.nodes.filter(n => n.id === '716').length, 1)
  }
  assert.equal(readFileSync(join(REPO, 'data.json'), 'utf-8'), readFileSync(join(REPO, 'nextjs-app/public/data.json'), 'utf-8'))
})

test('he is not Rabban Yochanan ben Zakkai: 592 keeps his label, his episode and his paper', () => {
  const zakkai = byId.get('592')!
  assert.equal(zakkai.label, 'רבן יוחנן בן זכאי')
  assert.equal(zakkai.spotify_url, 'https://open.spotify.com/episode/2xtPjdgHnPUi784yQ4DxHg')
  assert.equal(zakkai.has_research, true)
  assert.notEqual(zakkai.spotify_url, byId.get('716')!.spotify_url)
  assert.equal(byId.get('716')!.has_research, false)
  assert.ok(!existsSync(join(REPO, 'nextjs-app/public/research/716.json')), 'a paper file exists but has_research is false')
})

test('the episode is the owner\'s of 20 December 2026, an episode address, and no other sage holds it', () => {
  assert.match(sage716.episode, /^https:\/\/open\.spotify\.com\/episode\/[A-Za-z0-9]{22}$/)
  assert.equal(sage716.node.spotify_url, sage716.episode)
  assert.equal(sage716.published, '2026-12-20')
  assert.deepEqual(sages.filter(s => s.spotify_url === sage716.episode).map(s => s.id), ['716'])
})

test('the sources were really fetched: a page id and a revision each; the three the plan names', () => {
  assert.deepEqual(sage716.sources.map(s => [s.pageid, s.rev]), [[7381, 44400127], [168843, 1179793], [205275, 2985986]])
  for (const s of sage716.sources) assert.match(s.url, /^https:\/\/he\.wiki(pedia|source)\.org\/wiki\//)
})

test('every claim carries a verbatim quote of its own, from one of the sources', () => {
  assert.ok(sage716.support.length >= 14, `${sage716.support.length} claims`)
  const urls = new Map(sage716.sources.map(s => [s.url, s.rev]))
  for (const s of sage716.support) {
    assert.ok(s.claim.trim().length > 0)
    assert.ok(s.quote.trim().length >= 20, `the quote of "${s.claim}" is too short to be one`)
    assert.ok(HEBREW.test(s.quote))
    assert.equal(urls.get(s.source), s.rev, `the quote of "${s.claim}" names a source or revision the record does not list`)
  }
})

test('the years are the article\'s, written only as it gives them, and the era key is amoraim', () => {
  const n = sage716.node as { era: string; era_key: string; birth_year: number; death_year: number }
  assert.equal(n.era_key, 'amoraim')
  assert.ok(n.era.includes(String(n.birth_year)) && n.era.includes(String(n.death_year)))
  assert.equal(n.era, 'כ־180–כ־279 לספירה')
  assert.ok(sage716.support[0].quote.includes('180–279 לספירה לערך'))
})

test('he shows in English and in Russian: a label, a bio and a core concept with no Hebrew left in them', () => {
  const OVERLAY = { en: sagesEn as Record<string, Record<string, string>>, ru: sagesRu as Record<string, Record<string, string>> }
  assert.equal(sage716.en.label, 'Rabbi Yochanan bar Nappacha')
  assert.equal(sage716.ru.label, 'Рабби Йоханан бар Напаха')
  for (const loc of ['en', 'ru'] as const) {
    const e = OVERLAY[loc]['716']
    assert.ok(e, `no entry in sages.${loc}.json`)
    for (const k of ['label', 'bio', 'core_concept'] as const) {
      assert.ok(e[k] && e[k].trim().length > 0, `${loc} ${k} is empty`)
      assert.ok(!HEBREW.test(e[k]), `${loc} ${k} still holds Hebrew letters`)
      assert.equal(e[k], sage716[loc][k], `${loc} ${k} differs from the record`)
    }
  }
})

test('the place, field and tags are translated by the vocabulary, in both languages', () => {
  const T: Record<'en' | 'ru', TermDict> = { en: termsEn.terms as TermDict, ru: termsRu.terms as TermDict }
  const AND = { en: 'and', ru: 'и' } as const
  const n = sage716.node as { field: string; location: string; tags: string }
  for (const loc of ['en', 'ru'] as const) {
    for (const [what, text] of [['field', n.field], ['location', n.location], ['tags', n.tags]] as const) {
      assert.ok(translateTerm(text, T[loc], AND[loc]), `${loc} has no words for the ${what} "${text}"`)
    }
  }
})

test('he has a region and a map point, so he is on the map and in a sector of the tower', () => {
  const s = byId.get('716')!
  assert.deepEqual(regionsOf(s.location), ['eretz-israel'])
  assert.ok(resolveCoords(s), `"${s.location}" resolves to no map point`)
})

test('the six links exist in the corpus the app serves, each in the direction its quote reads', () => {
  assert.equal(sage716.recorded_links.length, 6)
  const want = [['580', '716'], ['7', '716'], ['698', '716'], ['716', '623'], ['716', '543'], ['716', '8']]
  assert.deepEqual(sage716.recorded_links.map(l => [l.source, l.target]), want)
  const urls = new Map(sage716.sources.map(s => [s.url, s.rev]))
  for (const l of sage716.recorded_links) {
    assert.equal(l.type, 'teacher')
    assert.equal(byId.get(l.source)?.label, l.label_source, `${l.source} is now "${byId.get(l.source)?.label}"`)
    assert.equal(byId.get(l.target)?.label, l.label_target, `${l.target} is now "${byId.get(l.target)?.label}"`)
    assert.equal(urls.get(l.source_url), l.rev)
    assert.ok(l.quote.length >= 20 && HEBREW.test(l.quote))
    assert.ok(connections.some(c => c.source === l.source && c.target === l.target && c.type === 'teacher'),
      `the corpus has no teacher link ${l.source} -> ${l.target}`)
    for (const [name, data] of [['nextjs-app/public/data.json', appData], ['data.json', rootData]] as const) {
      const link = data.links.find(x => x.source === l.source && x.target === l.target)
      assert.ok(link, `${name} has no link ${l.source} -> ${l.target}`)
      assert.ok(link.evidence_source.includes(l.source_url) && link.evidence_source.includes(l.quote), `${name}: the evidence of ${l.source} -> ${l.target}`)
    }
  }
  // no pair twice, and no link the other way round
  for (const [a, b] of want) assert.equal(connections.filter(c => (c.source === a && c.target === b) || (c.source === b && c.target === a)).length, 1, `${a}-${b}`)
})

test('his three videos are each on the page of their own language only', () => {
  const ids = { he: 'no-ppe8WhJo', en: '7-aQ6IQ1qN8', ru: 'M-Lpw-T5QOg' } as const
  for (const loc of ['he', 'en', 'ru'] as const) {
    const v = sageVideos('716', loc)
    assert.deepEqual(v.map(x => x.id), [ids[loc]], `${loc}`)
    assert.ok(v[0].seconds > 0 && v[0].title.length > 0)
  }
  assert.equal(sageVideos('716', 'he')[0].seconds, 797)
  assert.ok(HEBREW.test(sageVideos('716', 'he')[0].title) && !HEBREW.test(sageVideos('716', 'en')[0].title) && !/[Ѐ-ӿ]/.test(sageVideos('716', 'en')[0].title))
  assert.ok(/[Ѐ-ӿ]/.test(sageVideos('716', 'ru')[0].title))
})

test('the portrait is an illustration drawn without a beard on purpose, and the review says why', () => {
  const p = portraitOf('716')
  assert.ok(p, 'no portrait')
  assert.equal(p.kind, 'illustration')
  const entry = reviewJson.portraits['716']
  assert.equal(entry.kind, 'illustration')
  assert.ok(existsSync(join(REPO, 'nextjs-app/public/portraits/716.webp')))
  assert.ok(existsSync(join(REPO, 'nextjs-app/public/portraits/716.sm.webp')))
  assert.ok(existsSync(join(REPO, 'nextjs-app/assets/og/portraits/716.jpg')))
  assert.match(entry.note ?? '', /beard/, 'the note does not say the missing beard is on purpose')
  assert.match(entry.note ?? '', /הדרת פנים/, 'the note does not name the Talmud\'s words')
  assert.match(entry.note ?? '', /Bava Metzia 84a/)
})

test('the Rambam\'s list (generation 36) holds him behind Shmuel, so Shmuel\'s road is unchanged', () => {
  const st = SINAI_CHAIN.find(s => s.gen === 36)!
  assert.deepEqual(st.match, ['שמואל (האמורא)', 'רבי יוחנן בר נפחא'])
  const station = resolveChain(sages).find(s => s.gen === 36)!
  assert.deepEqual(station.ids, ['482', '716'], 'Shmuel stays the first of the station, the id a road passes through')
  // Rabban Yochanan ben Zakkai is generation 30's, as before
  const g30 = resolveChain(sages).find(s => s.gen === 30)!
  assert.deepEqual(g30.alongside.flatMap(a => a.ids), ['592'])
  assert.ok(!resolveChain(sages).some(s => s.gen !== 36 && s.ids.includes('716')), 'he stands at another station too')
})

test('the roads: he stands on the Rambam\'s list, and the students the Rambam and the article name reach it through him', () => {
  const si = buildSinaiIndex(sages, buildLineageIndex(byId, connections))
  const own = sinaiPath(si, '716')!
  assert.equal(own.hops, 0)
  assert.equal(own.entry.gen, 36)
  assert.equal(own.entry.id, '716')
  for (const id of ['623', '543', '8']) {
    const road = sinaiPath(si, id)
    assert.ok(road, `${id} has no road`)
    assert.ok(road.steps.some(s => s.id === '716' && s.kind === 'chain'), `${id}'s road does not pass through him`)
    assert.equal(road.hops, 1, `${id}'s road is one link below the Rambam's list`)
  }
  // Shmuel's own road and the Sinai end are as they were
  assert.equal(sinaiPath(si, '482')!.entry.id, '482')
  assert.equal(si.moses, resolveChain(sages)[0].ids[0] ?? null)
})

test('the chat finds him for "רבי יוחנן" and Rabban Yochanan ben Zakkai for "רבן יוחנן בן זכאי", in every language', () => {
  const first = (q: string, loc: 'he' | 'en' | 'ru') => extractMentionedSages(q, sages, localNamesFor(sages, loc)).map(m => m.sage.id)
  for (const q of ['מי היה רבי יוחנן?', 'ספר לי על רבי יוחנן', 'מי היה רבי יוחנן בר נפחא?']) {
    assert.equal(first(q, 'he')[0], '716', q)
  }
  // A question that also names ריש לקיש in full: since he joined the roster on 27 December 2026 (721)
  // the matcher leads with him, by its own rule that the sage more of whose name the question holds
  // comes first ("ריש לקיש" is his whole label, "רבי יוחנן" is two words of four). Both are found.
  {
    const q = 'מה לימד רבי יוחנן וריש לקיש?'
    const ids = first(q, 'he')
    assert.equal(ids[0], '721', q)
    assert.ok(ids.includes('716'), `${q}: Rabbi Yochanan is not offered`)
  }
  for (const q of ['רבן יוחנן בן זכאי', 'מי היה רבן יוחנן בן זכאי?', 'מה עשה רבי יוחנן בן זכאי ביבנה']) {
    assert.equal(first(q, 'he')[0], '592', q)
  }
  assert.equal(first('Who was Rabbi Yochanan?', 'en')[0], '716')
  assert.equal(first('Who was Rabban Yochanan ben Zakkai?', 'en')[0], '592')
  assert.ok(first('מי היה רבי יוחנן?', 'he').includes('592'), 'the other Yochanan is still offered')
})

test('the record notes the beardless portrait, the Rambam\'s qualification and the years\' source', () => {
  const notes = sage716.notes.join('\n')
  assert.match(notes, /זקן/)
  assert.match(notes, /הראב"ד/)
  assert.match(notes, /180–279/)
})

console.log(`\n${passed} passed, ${failed} failed\n`)
process.exit(failed ? 1 : 0)
