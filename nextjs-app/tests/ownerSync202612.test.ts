import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import batch from '../../data/owner-sync-2026-12.json'
import data from '../public/data.json'
import yt from '../public/data-youtube.json'
import relations from '../public/data-paper-links.json'

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')
assert.equal(read('../../data.json'), read('../public/data.json'))
for (const [id, item] of Object.entries(batch.originals)) {
  const node = data.nodes.find(n => n.id === id)
  assert.equal(node?.label, item.label)
  assert.equal(node?.has_research, true)
  assert.equal(node?.spotify_url, 'https://open.spotify.com/episode/' + item.spotify_id)
  const videos = yt.sages as Record<string, { he?: Array<{ id: string }> }>
  assert(videos[id]?.he?.some(v => v.id === item.youtube_he), 'missing precise Hebrew video for ' + id)
  const full = JSON.parse(read(`../public/research/${id}.json`))
  assert.equal(full.length, 1)
  assert.equal(full[0].word_count, item.word_count)
  assert.equal(createHash('sha256').update(full[0].content).digest('hex'), item.content_sha256)
  assert.match(full[0].content, /\[cite: \d+/)
  for (const e of item.relationships) {
    assert(relations.links.some(l => l.source === e.from && l.target === e.to && l.type === e.type &&
      l.quotes.some(q => q.paper === id && full[0].content.includes(q.quote))))
  }
}
console.log('December owner sync: exact recordings, full reports, and evidenced graph edges verified')
