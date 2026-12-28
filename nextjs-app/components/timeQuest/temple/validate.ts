/**
 * The rules every Temple scene keeps, as one pure function. A scene's own test
 * calls it with the sources file and expects no message.
 */
import { stripNikud } from '../courtCards'
import { SCENE_IDS } from './templeProgress'
import type { Prim, Quote, TempleCard, TempleScene, Vec3 } from './types'

export interface SourceText { ref: string; he: string }
const REF_PREFIXES = ['משנה, ', 'תורה, ', 'נביאים, ', 'תלמוד בבלי, ', 'רמב״ם, ']
const NAME = /יהוה/

const inside = (p: Vec3, lo: Vec3, hi: Vec3, slack = 0.01) => p.every((v, i) => v >= lo[i] - slack && v <= hi[i] + slack)

export function validateScene(scene: TempleScene, sources: SourceText[]): string[] {
  const out: string[] = []
  const bad = (m: string) => out.push(`${scene.id}: ${m}`)
  const text = new Map(sources.map(s => [s.ref, stripNikud(s.he)]))
  const { lo, hi } = scene.size

  const quote = (q: Quote, where: string) => {
    const src = text.get(q.src)
    if (src === undefined) return bad(`${where}: no source entry "${q.src}"`)
    if (q.text.trim() !== q.text || q.text.length < 6) bad(`${where}: a quote is trimmed and at least six letters`)
    if (!src.includes(q.text)) bad(`${where}: not the source's words: "${q.text.slice(0, 40)}"`)
    if (NAME.test(q.text)) bad(`${where}: a quote never shows the Name`)
    if (q.text.includes('…') || q.text.includes('...')) bad(`${where}: an elision is two quotes, never dots inside one`)
    if (!REF_PREFIXES.some(p => q.ref.startsWith(p))) bad(`${where}: the reference starts with one of ${REF_PREFIXES.join(' | ')}`)
  }
  const card = (c: TempleCard, key: string) => {
    if (c.id !== key) bad(`card ${key}: its id is "${c.id}"`)
    if (!c.title.trim()) bad(`card ${key}: no title`)
    if (c.quotes.length === 0) bad(`card ${key}: no quote`)
    c.quotes.forEach((q, i) => quote(q, `card ${key} quote ${i + 1}`))
    for (const s of [c.title, c.lead ?? '']) if (NAME.test(stripNikud(s))) bad(`card ${key}: the Name is never written`)
    if (c.go && (c.go.place === scene.id || !SCENE_IDS.includes(c.go.place) || !c.go.label.trim())) bad(`card ${key}: "go" leads to another window, with a label`)
  }

  if (!scene.title.trim() || !scene.blurb.trim()) bad('a title and a blurb')
  if (scene.eye < 2 || scene.eye > 3.5) bad('eye height is a child\'s: 2 to 3.5 amot')
  if (!lo.every((v, i) => v < hi[i])) bad('size.lo is below size.hi')
  card(scene.entry, scene.entry.id)
  if (!scene.entry.lead || !scene.entry.lead.includes('איור')) bad('the entry card says the picture is an illustration (איור)')
  if (scene.access === 'view' && !/(מביט|מבט|להביט|רואים|מסתכל)/.test(scene.entry.lead ?? '')) bad('a view\'s entry card says the child looks in')
  for (const [key, c] of Object.entries(scene.cards)) card(c, key)

  // Stands: unique, inside, linked both ways, all reachable from the start.
  const stands = new Map(scene.stands.map(s => [s.id, s]))
  if (stands.size !== scene.stands.length) bad('stand ids are unique')
  if (!stands.has(scene.start)) bad(`start "${scene.start}" is a stand`)
  for (const s of scene.stands) {
    if (!inside([s.at[0], lo[1], s.at[1]], lo, hi)) bad(`stand ${s.id} is inside the scene`)
    if (!s.label.trim()) bad(`stand ${s.id} has a label`)
    for (const t of s.to) {
      if (!stands.has(t)) bad(`stand ${s.id} leads to unknown "${t}"`)
      else if (!stands.get(t)!.to.includes(s.id)) bad(`stand ${s.id} -> ${t} has no way back`)
    }
    for (const o of scene.stands) if (o !== s && Math.hypot(o.at[0] - s.at[0], o.at[1] - s.at[1]) < 2) bad(`stands ${s.id} and ${o.id} are under two amot apart`)
  }
  const seen = new Set<string>([scene.start]); const queue = [scene.start]
  while (queue.length) for (const t of stands.get(queue.pop()!)?.to ?? []) if (!seen.has(t)) { seen.add(t); queue.push(t) }
  for (const s of scene.stands) if (!seen.has(s.id)) bad(`stand ${s.id} cannot be reached from the start`)

  // Things: unique, inside, each with its card.
  const things = new Set(scene.things.map(t => t.id))
  if (things.size !== scene.things.length) bad('thing ids are unique')
  if (scene.things.length === 0) bad('at least one thing to learn about')
  for (const t of scene.things) {
    if (!scene.cards[t.card]) bad(`thing ${t.id}: no card "${t.card}"`)
    if (!inside(t.at, lo, hi)) bad(`thing ${t.id} is inside the scene`)
    if (t.stand && !stands.has(t.stand)) bad(`thing ${t.id}: unknown stand "${t.stand}"`)
    if (!t.label.trim()) bad(`thing ${t.id} has a label`)
  }

  // Prims, flames, actors.
  const groups = new Set<string>()
  const point = (p: Vec3, where: string) => { if (!p.every(Number.isFinite)) bad(`${where}: a point is three numbers`) }
  scene.prims.forEach((p: Prim, i) => {
    if (p.g) groups.add(p.g)
    if (p.k === 'box' || p.k === 'slope') { point(p.lo, `prim ${i}`); point(p.hi, `prim ${i}`); if (!p.lo.every((v, j) => v < p.hi[j])) bad(`prim ${i}: a box's lo is below its hi`) }
    else if (p.k === 'cyl') { point(p.at, `prim ${i}`); if (!(p.r > 0 && p.h > 0)) bad(`prim ${i}: a cylinder has a radius and a height`) }
    else if (p.k === 'rod') { point(p.a, `prim ${i}`); point(p.b, `prim ${i}`); if (!(p.r > 0)) bad(`prim ${i}: a rod has a radius`) }
    else if (p.k === 'drape') {
      point(p.lo, `prim ${i}`); point(p.hi, `prim ${i}`)
      if (!p.lo.every((v, j) => v < p.hi[j])) bad(`prim ${i}: a drape's lo is below its hi`)
      if (p.hi[0] - p.lo[0] <= p.hi[2] - p.lo[2]) bad(`prim ${i}: a drape is wide along x and thin along z`)
      if (p.loop && p.loop !== 'x-' && p.loop !== 'x+') bad(`prim ${i}: a drape is looped at x- or x+`)
    }
    else if (p.k === 'cherub') { point(p.at, `prim ${i}`); if (!(p.h > 0) || (p.look !== 'x-' && p.look !== 'x+')) bad(`prim ${i}: a cherub has a height and looks along x`) }
    else { point(p.at, `prim ${i}`) }
  })
  if (scene.prims.length === 0) bad('no geometry')
  // A stand's cut names groups that exist, or nothing is opened.
  for (const s of scene.stands) for (const g of s.cut ?? []) if (!groups.has(g)) bad(`stand ${s.id}: cuts unknown group "${g}"`)
  const flameGroups = new Set(scene.flames.map(f => f.group).filter(Boolean) as string[])
  scene.flames.forEach((f, i) => { if (!inside(f.at, lo, hi)) bad(`flame ${i} is inside the scene`) })
  if (scene.flames.filter(f => f.light).length > 3) bad('at most three flames cast light (a phone draws this)')
  const actors = new Map(scene.actors.map(a => [a.id, a]))
  if (actors.size !== scene.actors.length) bad('actor ids are unique')
  for (const a of scene.actors) if (!inside(a.at, lo, hi)) bad(`actor ${a.id} is inside the scene`)

  // Services.
  const serviceIds = new Set<string>()
  for (const sv of scene.services) {
    if (serviceIds.has(sv.id)) bad(`service ${sv.id} twice`); serviceIds.add(sv.id)
    if (sv.steps.length < 2) bad(`service ${sv.id}: at least two steps`)
    const stepIds = new Set<string>()
    for (const st of sv.steps) {
      const where = `service ${sv.id} step ${st.id}`
      if (stepIds.has(st.id)) bad(`${where}: twice`); stepIds.add(st.id)
      if (!st.title.trim()) bad(`${where}: no title`)
      quote(st.quote, where)
      if (st.stand && !stands.has(st.stand)) bad(`${where}: unknown stand "${st.stand}"`)
      if (!inside(st.look, lo, hi)) bad(`${where}: looks outside the scene`)
      for (const m of st.moves) {
        if (!actors.has(m.actor)) bad(`${where}: unknown actor "${m.actor}"`)
        for (const p of [...(m.via ?? []), ...(m.to ? [m.to] : [])]) if (!inside(p, lo, hi)) bad(`${where}: ${m.actor} walks out of the scene`)
      }
      for (const f of st.fx ?? []) {
        if (f.k === 'flames' && !flameGroups.has(f.group)) bad(`${where}: no flames in group "${f.group}"`)
        if (f.k === 'group' && !groups.has(f.g)) bad(`${where}: no prims in group "${f.g}"`)
        if (f.k === 'smoke' && !inside(f.at, lo, hi)) bad(`${where}: smoke outside the scene`)
      }
    }
  }

  // Questions.
  if (scene.quiz.length < 2) bad('at least two questions')
  scene.quiz.forEach((q, i) => {
    const where = `question ${i + 1}`
    if (!q.q.trim().endsWith('?')) bad(`${where}: ends with a question mark`)
    if (q.options.length < 2 || q.options.length > 4) bad(`${where}: two to four options`)
    if (new Set(q.options.map(o => o.trim())).size !== q.options.length) bad(`${where}: options differ`)
    if (!(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length)) bad(`${where}: the answer is one of the options`)
    quote(q.quote, where)
    for (const s of [q.q, ...q.options]) if (NAME.test(stripNikud(s))) bad(`${where}: the Name is never written`)
  })
  return out
}
