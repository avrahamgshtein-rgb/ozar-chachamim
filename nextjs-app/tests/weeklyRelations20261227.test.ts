/** Relationship provenance and served graph for the 27 December 2026 weekly owner sync.
 * Keep the two distinct relations between R. Yochanan and Reish Lakish; do not add
 * another teacher/student duplicate or a speculative relation to namesakes.
 */
import assert from 'node:assert/strict'
import curated from '../public/data-research-links.json'
import { getAllConnections, getSageById } from '../lib/serverData'

const expected = [
  { source: '716', target: '721', type: 'teacher', quote: 'אקרייה ואתנייה ושוייה גברא רבא' },
  { source: '716', target: '721', type: 'family', quote: 'דרבי יוחנן אשתו דריש לקיש' },
  { source: '592', target: '719', type: 'teacher', quote: 'הלך ללמוד תורה אצל רבי יוחנן בן זכאי' },
] as const

assert.equal(getSageById('716')?.label, 'רבי יוחנן בר נפחא')
assert.equal(getSageById('721')?.label, 'ריש לקיש (רבי שמעון בן לקיש)')
assert.equal(getSageById('592')?.label, 'רבן יוחנן בן זכאי')
assert.equal(getSageById('719')?.label, 'רבי חנינא בן דוסא')

const served = getAllConnections()
for (const e of expected) {
  const same = (l: {source: string; target: string; type: string}) =>
    l.source === e.source && l.target === e.target && l.type === e.type
  const rows = curated.links.filter(same)
  assert.equal(rows.length, 1)
  assert.ok(rows[0].evidence_source.includes(e.quote))
  assert.ok(rows[0].evidence_source.includes('https://'))
  assert.ok(rows[0].evidence_source.includes('מחקר:'))
  assert.equal(served.filter(same).length, 1)
  assert.equal(served.filter(l => l.source === e.target && l.target === e.source && l.type === 'student').length, 0)
}
console.log('Weekly relations: 3 verified, source-cited relations served with correct ID, direction, and no teacher/student duplicates')
