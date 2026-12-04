import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import batch from '../../data/owner-sync-2026-12-followup.json'
import core from '../public/data.json'
import youtube from '../public/data-youtube.json'
import links from '../public/data-research-links.json'
import {parseResearchDoc} from '../lib/researchParse'
for (const [id, expected] of Object.entries(batch.original_reports)) {
  const sage=core.nodes.find(n=>n.id===id)
  assert.equal(sage?.label,expected.label)
  assert(sage.has_research && sage.spotify_url.startsWith('https://open.spotify.com/episode/'))
  const [original]=JSON.parse(readFileSync(new URL(`../public/research/${id}.json`, import.meta.url),'utf8'))
  assert.equal(original.title,expected.title)
  assert.equal(original.word_count,expected.word_count)
  assert.equal(createHash('sha256').update(original.content).digest('hex'),expected.content_sha256)
  const doc=parseResearchDoc(original)
  assert(!doc.fallback && doc.citationCount>0,id)
  const dims=doc.blocks.flatMap(b=>b.kind==='table'?[[b.rows.length,b.rows[0].length]]:[])
  assert.deepEqual(dims,expected.table_dimensions,id)
  const sources=doc.blocks.flatMap(b=>b.kind==='bibliography'?b.entries:[])
  assert.equal(sources.length,expected.bibliography_items,id)
}
const video=youtube.sages as Record<string,{label:string} & Partial<Record<'he'|'en'|'ru',{id:string}[]>>>
for(const [id,e] of Object.entries({...batch.media_only,...batch.verified_media})){
  const n=core.nodes.find(s=>s.id===id)
  assert.equal(n?.spotify_url,'https://open.spotify.com/episode/'+e.spotify)
  if('youtube_he' in e) assert(video[id].he?.some(v=>v.id===e.youtube_he))
}
assert(video['701'].he?.some(v=>v.id==='U0dTn050B04'))
assert(video['702'].en?.some(v=>v.id==='yVg9gQFEt_o'))
assert(video['702'].ru?.some(v=>v.id==='rw5Zgqslty8'))
assert(links.links.some(e=>e.source==='684'&&e.target==='702'&&e.type==='predecessor'))
assert(links.links.some(e=>e.source==='41'&&e.target==='701'&&e.type==='oppose'))
console.log('December follow-up: verified 9 complete research reports and phase 2 media/relationships')
