import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import data from '../public/data.json'
import links from '../public/data-research-links.json'
import videos from '../public/data-youtube.json'
import batch from '../../data/owner-sync-2026-12-abaye-ashi.json'
import abaye from '../public/research/703.json'
import ashi from '../public/research/704.json'
import {parseResearchDoc} from '../lib/researchParse'

for (const [id, [doc]] of Object.entries({'703': abaye, '704': ashi})) {
  const key = id as '703' | '704'
  const expected = batch.original_reports[key]
  const card = data.nodes.find(n => n.id === id)
  assert.equal(card?.label, expected.label)
  assert.equal(card?.spotify_url, expected.spotify_url)
  assert(card?.has_research)
  assert.equal(createHash('sha256').update(doc.content).digest('hex'), expected.content_sha256)
  assert.equal(doc.word_count, doc.content.split(/\s+/).length)
  const parsed = parseResearchDoc(doc)
  assert.equal(parsed.fallback, false)
  assert(parsed.citationCount > 35)
  assert.equal(parsed.blocks.filter(b => b.kind === 'table').length, key === '704' ? 2 : 0)
  assert(parsed.blocks.some(b => b.kind === 'bibliography' && b.entries.length === (key === '703' ? 31 : 54)))
  const media = videos.sages[key] as Record<string, unknown>
  for (const [lang, vid] of Object.entries(expected.youtube)) {
    assert.deepEqual((media[lang] as {id: string}[]).map(v => v.id), [vid])
  }
}
assert.equal(videos.sages['704'].he[0].seconds, 857)
assert.equal(videos.sages['704'].he[0].id, batch.youtube_reverification.id)
for (const expected of batch.relationships) {
  assert.deepEqual(links.links.filter(e => e.source === expected.source && e.target === expected.target), [expected])
}
assert(!links.links.some(e => e.source === '438' && e.target === '703'))
assert(!links.links.some(e => e.source === '576' && e.target === '704'))
console.log('Abaye and Rav Ashi: full reports, verified media and sourced relationships')
