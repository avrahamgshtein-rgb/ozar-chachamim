import { deepEqual, equal, ok } from 'node:assert/strict'
import { test } from 'node:test'
import { getAllConnections, getAllSages, getSageById } from '../lib/serverData'
import { buildTimeQuest } from '../lib/timeQuest'
import { STREET_GRIDS, denseRows, deriveAlbum, earnedKeys, nameLines, stickerName, stickerTilt, stickerView, streetLayout, type Album } from '../components/timeQuest/album'
import { SCENES } from '../components/timeQuest/scenes'
import { shortName } from '../lib/tower'
import { FIND_KINDS, readProgress, type Progress } from '../components/timeQuest/progress'

// The page's own call (app/[locale]/time-quest/page.tsx).
const degree = new Map<string, number>()
for (const link of getAllConnections()) for (const id of [link.source, link.target]) degree.set(id, (degree.get(id) ?? 0) + 1)
const stops = buildTimeQuest(getSageById, getAllSages, id => degree.get(id) ?? 0)
const ids = stops.map(s => s.id)
const findName = (period: string, kind: string) => `${period}/${kind}`

const empty: Progress = { done: 0, current: 0, finished: false, found: {}, met: {} }
const finished: Progress = {
  done: stops.length, current: stops.length - 1, finished: true,
  found: Object.fromEntries(stops.map(s => [s.id, [...FIND_KINDS]])),
  met: Object.fromEntries(stops.map(s => [s.id, s.locals.map(l => l.id)])),
}
// Three stations done, a few finds and meetings here and there, and junk the
// save may hold (a sage who no longer stands in the street).
const mid = readProgress({
  done: 3, current: 3,
  found: { [ids[0]]: ['clue', 'lore'], [ids[2]]: ['object'], [ids[3]]: ['find1'] },
  met: { [ids[0]]: [stops[0].locals[0]?.id, 'no-such-sage'], [ids[3]]: stops[3].locals.slice(0, 2).map(l => l.id) },
}, ids)

/** What the album must say, computed straight from the save without album.ts. */
function expected(p: Progress) {
  let earned = 0, total = 0, finds = 0
  stops.forEach((stop, i) => {
    total += 1 + stop.locals.length
    if (i < p.done) earned++
    const met = new Set(p.met[stop.id] ?? [])
    earned += stop.locals.filter(l => met.has(l.id)).length
    finds += (p.found[stop.id] ?? []).length
  })
  return { earned, total, finds, findsTotal: stops.length * FIND_KINDS.length, stations: p.done, stationsTotal: stops.length }
}
const totals = (a: Album) => ({ earned: a.earned, total: a.total, finds: a.finds, findsTotal: a.findsTotal, stations: a.stations, stationsTotal: a.stationsTotal })

test('the album is the save, read: empty, midway and finished, on the real corpus', () => {
  for (const [label, p] of [['empty', empty], ['mid', mid], ['finished', finished]] as const) {
    const album = deriveAlbum(stops, p, findName)
    deepEqual(totals(album), expected(p), label)
    equal(album.pages.length, 11, `${label}: one page a station`)
    album.pages.forEach((page, i) => {
      equal(page.host.earned, i < p.done, `${label} ${i}: the host is met through done`)
      equal(page.stamped, i < p.done, `${label} ${i}: the stamp`)
      equal(page.reached, i <= p.done, `${label} ${i}: reached`)
      const met = new Set(p.met[page.id] ?? [])
      page.locals.forEach(s => equal(s.earned, met.has(s.id), `${label} ${i}: ${s.key}`))
      page.finds.forEach(s => equal(s.earned, (p.found[page.id] ?? []).includes(s.id as never), `${label} ${i}: ${s.key}`))
    })
  }
  const all = deriveAlbum(stops, finished, findName)
  equal(all.earned, all.total, 'a finished save earns every person sticker')
  equal(all.finds, all.findsTotal)
  equal(deriveAlbum(stops, empty, findName).earned, 0)
  // Keys are unique across the album, as the "new" marks need.
  const keys = all.pages.flatMap(p => [p.host, ...p.locals, ...p.finds].map(s => s.key))
  equal(new Set(keys).size, keys.length)
  equal(earnedKeys(all).length, all.total + all.findsTotal)
})

test('an unearned sticker carries no name, in its text or its accessible name', () => {
  const album = deriveAlbum(stops, mid, findName)
  const names = new Set(stops.flatMap(s => [s.name, ...s.locals.map(l => l.name)]))
  let hidden = 0
  for (const page of album.pages) {
    const stickers = [page.host, ...page.locals, ...page.finds]
    stickers.forEach((s, n) => {
      const view = stickerView(s, n + 1)
      if (s.earned) { ok(s.name, s.key); return }
      hidden++
      equal(s.name, null, s.key)
      equal(view.text, '?')
      for (const name of names) {
        ok(!view.text.includes(name) && !view.label.includes(name), `${s.key} shows ${name}`)
      }
      // Not even the find's own words.
      ok(!view.label.includes(findName(s.period, s.id)), s.key)
    })
  }
  ok(hidden > 100, `${hidden} hidden stickers checked`)
  // And an earned one is named with the name the game's card shows.
  const page0 = album.pages[0]
  const local0 = page0.locals[0]
  equal(local0.earned, true)
  equal(local0.name, stops[0].locals[0].name)
  ok(stickerView(local0, 1).label.startsWith(stops[0].locals[0].name))
})

test('the tilt alternates ±3° and is level in calm mode', () => {
  deepEqual([0, 1, 2, 3].map(n => stickerTilt(n, false)), [-3, 3, -3, 3])
  deepEqual([0, 1, 2, 3].map(n => stickerTilt(n, true)), [0, 0, 0, 0])
})

// ---------- one look for every card (round 29) ----------
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
const SRC = (f: string) => readFileSync(join(__dirname, '../components/timeQuest', f), 'utf8')

test('the parchment Sheet keeps its focus trap, its Escape and its closing path', () => {
  const panels = SRC('Panels.tsx')
  const sheet = panels.slice(panels.indexOf('export function Sheet('), panels.indexOf('export function Encounter('))
  ok(/document\.addEventListener\('keydown', key, true\)/.test(sheet), 'listens on the document, in capture')
  ok(/event\.key === 'Escape'/.test(sheet), 'Escape closes')
  ok(/event\.key !== 'Tab'/.test(sheet) && /first\.focus\(\)/.test(sheet) && /last\.focus\(\)/.test(sheet), 'Tab wraps both ways')
  ok(/role="dialog" aria-modal="true"/.test(sheet))
  ok(/const close = \(\) => \{ stopSpeaking\(\); onClose\(\) \}/.test(sheet), 'speech stops on the closing path, not in a cleanup')
  ok(!/return \(\) => \{?\s*stopSpeaking/.test(sheet))
})

test('the number gate closes on Escape, as every other card does', () => {
  const gate = SRC('NumberGate.tsx')
  ok(/event\.key === 'Escape'/.test(gate) && /document\.addEventListener\('keydown', key, true\)/.test(gate))
  ok(/aria-modal="true"/.test(gate))
})

test('every card is parchment: dark ink on a light ground, at 7:1 or more', () => {
  const css = SRC('TimeQuest.module.css')
  const block = css.slice(css.indexOf('round 29: one look for every card'))
  ok(/\.sheet, \.numbersPanel, \.win \{[^}]*--ink: #2a1a06/.test(block))
  const lum = (hex: string) => {
    const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
    return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]
  }
  const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05) }
  // Body ink and the dim ink on the lightest and the darkest grounds the cards use.
  for (const ink of ['#2a1a06', '#4a3518', '#5a3600', '#054238', '#5a2e00']) {
    for (const ground of ['#fffaf0', '#f6ead0', '#efe0bd', '#fbf3df', '#efe3c6', '#e4d6b4', '#fff3c4']) {
      ok(ratio(ink, ground) >= 7, `${ink} on ${ground}: ${ratio(ink, ground).toFixed(1)}`)
    }
  }
})

test('the album never puts a name in an unearned sticker, and its key shows earned of all', () => {
  const src = SRC('AlbumSheet.tsx')
  ok(src.includes("s.earned ? keepWords(view.text) : '\\u00a0'"), 'the name line is empty until earned')
  ok(src.includes("{style && !s.earned && <span className={styles.stickerAsk} aria-hidden>?</span>}"), 'a "?" over the silhouette')
  ok(/silhouette=\{!s\.earned\}/.test(src), 'a silhouette of the same figure')
  ok(/aria-label=\{view\.label\}/.test(src), 'the accessible name comes from stickerView')
  const quest = SRC('TimeQuest.tsx')
  ok(/<b dir="ltr" className=\{styles\.keyCount\}>\{album\.earned\}\/\{album\.total\}<\/b>/.test(quest), 'the album key carries earned of all')
})

// ---------- round 29, review: the album a child can read ----------

const lum = (hex: string) => {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
  return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]
}
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05) }
/** color-mix(in srgb, a p%, b), as the band's ground is written. */
const mix = (a: string, p: number, b: string) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * p + parseInt(b.slice(i, i + 2), 16) * (1 - p)).toString(16).padStart(2, '0')).join('')

test('a sticker shows the card\'s own name without its epithet, by the tower\'s rule', () => {
  for (const stop of stops) for (const name of [stop.name, ...stop.locals.map(l => l.name)]) {
    const shown = stickerName(name)
    // The same words as lib/tower.ts::shortName, or the whole name where that leaves a bare title.
    ok(shown === shortName(name) || shown === name, `${name} -> ${shown}`)
    ok(name.startsWith(shown) || name.includes(shown), `${shown} is words of ${name}`)
  }
})

test('every street name stays within two lines in its cell, and a full phone page within four rows', () => {
  deepEqual(nameLines('הרב עבדאללה סומך', 9), ['הרב', 'עבדאללה', 'סומך'])
  // A maqaf is a place to break, and stays on its line.
  deepEqual(nameLines('אליאן עמדו לוי\u05beולנסי', 9), ['אליאן', 'עמדו לוי\u05be', 'ולנסי'])
  equal(denseRows([1, 1, 2, 1, 2], 4), 2)
  equal(denseRows([2, 1, 2, 2], 3), 3)
  for (const [size, grids] of Object.entries(STREET_GRIDS)) {
    for (const stop of stops) {
      const names = stop.locals.map(l => stickerName(l.name))
      const lay = streetLayout(names, grids)
      const cap = grids.find(g => g.cols === lay.cols)!.cap
      names.forEach((n, i) => {
        // A long name has two cells and the gap between them: more than twice the characters.
        const lines = nameLines(n, lay.long[i] ? cap * 2 + 1 : cap).length
        ok(lines <= 2, `${size} ${stop.era}: ${n} takes ${lines} lines`)
      })
      if (lay.cols) {
        const rows = denseRows(lay.long.map(l => (l ? 2 : 1)), lay.cols)
        ok(rows <= 4, `${size} ${stop.era}: ${rows} rows`)
      }
    }
    // A sticker not earned has no name, so it is never long.
    deepEqual(streetLayout([null, null], grids).long, [false, false])
  }
})

test('sticker names are 14 px and more on a phone, 16 on a wide screen; a find has no caption', () => {
  const css = SRC('TimeQuest.module.css')
  const album = css.slice(css.indexOf('round 29: the album ----------'), css.indexOf("The dashboard's album key"))
  const sizes = [...album.matchAll(/\.stickerName \{[^}]*?font-size: (\d+)px/g)].map(m => Number(m[1]))
  ok(sizes.length >= 2 && Math.min(...sizes) >= 14, `name sizes ${sizes}`)
  const wide = album.slice(album.indexOf('@media (min-width: 900px)'))
  ok(/\.stickerName \{ font-size: (1[6-9]|[2-9]\d)px/.test(wide), 'at least 16 px on a wide screen')
  ok(!/stickerName[^{]*\{[^}]*font-size: (\d|1[0-3])(\.\d+)?px/.test(css), 'no rule sets a sticker name under 14 px')
  ok(!/stickerName[^{]*\{[^}]*font-size: [.\d]+rem/.test(css), 'and none in rem')
  const rule = album.slice(album.indexOf('.stickerName {'), album.indexOf('}', album.indexOf('.stickerName {')))
  ok(/white-space: normal/.test(rule) && !/nowrap|ellipsis|line-clamp/.test(rule), 'a name wraps at a space and is never cut short')
  ok(/word-break: keep-all/.test(album), 'and never inside a word')
  const src = SRC('AlbumSheet.tsx')
  ok(src.includes('{style && <span className={styles.stickerName}'), 'only a figure sticker has a name line')
  ok(/!card \? setSaid\(view\.label\)/.test(src), 'a find says its name when tapped')
})

test('each page is its station\'s: the band in its colours at 7:1, the stamp level in calm', () => {
  const src = SRC('AlbumSheet.tsx')
  ok(/const scene = SCENES\[stop\.period\]/.test(src) && /'--era-glow' as string\]: scene\.glow/.test(src))
  ok(/`\$\{calm \? 0 : -12\}deg`/.test(src), 'the stamp is set down at a slant, level in calm')
  for (const [period, scene] of Object.entries(SCENES)) {
    const band = mix(scene.glow, .6, '#fffaf0')
    ok(ratio('#2a1a06', band) >= 7, `${period}: title on the band ${ratio('#2a1a06', band).toFixed(1)}`)
    ok(ratio(scene.glow, '#2a1a06') >= 7, `${period}: the number ${ratio(scene.glow, '#2a1a06').toFixed(1)}`)
    ok(ratio('#8a1c10', band) >= 4.5, `${period}: the stamp ${ratio('#8a1c10', band).toFixed(1)}`)
  }
})

test('the Beit Midrash rows are parchment, every state at 7:1 or more', () => {
  const css = SRC('TimeQuest.module.css')
  const hall = css.slice(css.indexOf('The Beit Midrash on parchment'))
  const ground = (sel: string) => hall.match(new RegExp(sel.replace(/[.[\]]/g, '\\$&') + ' \\{[^}]*background: (#[0-9a-f]{6})'))?.[1]
  const plain = ground('.sheet .hallItem'), built = ground('.sheet .hallItem[data-done]')
  equal(plain, '#fffaf0'); equal(built, '#fff3c4')
  const inks = { name: '#2a1a06', rule: '#4a3518', count: '#5a3600', mark: '#4a3518', builtMark: '#14532d' }
  for (const [what, ink] of Object.entries(inks)) for (const g of [plain!, built!]) {
    ok(ratio(ink, g) >= 7, `${what} ${ink} on ${g}: ${ratio(ink, g).toFixed(1)}`)
  }
  ok(css.includes('--panel2: #fffaf0'), 'every --panel2 user inside a card is light too')
  // The number gate's answered choices, right and wrong, read at 7:1 as well.
  ok(css.includes('.numbersPanel .choice[data-right] { background: #14532d;') && ratio('#ffffff', '#14532d') >= 7)
  ok(css.includes('.numbersPanel .choice[data-wrong] { background: #f1d6cc; border-color: #8a3a1a; color: #5a2e00;') && ratio('#5a2e00', '#f1d6cc') >= 7)
})

test('the dashboard says one word under a key; the count rides on the key', () => {
  const quest = SRC('TimeQuest.tsx')
  const words = [...quest.matchAll(/className=\{styles\.keyWord\}>([^<]*)<\/span>/g)].map(m => m[1])
  ok(words.length >= 4, `${words}`)
  for (const w of words) ok(!/\d|\//.test(w), `"${w}" carries no number`)
  equal([...quest.matchAll(/className=\{styles\.keyCount\}/g)].length, 2, 'the house and the album')
  const css = SRC('TimeQuest.module.css')
  ok(/\.keyCount \{[^}]*position: absolute/.test(css))
})

test('the guest chip steps aside while a card is open, and the old journal is gone', () => {
  const quest = SRC('TimeQuest.tsx')
  // The rule itself is guestChipAction (tests/timeQuestDaily.test.ts); the chip is drawn by it alone.
  ok(/chipAction !== null && guest &&\s*<button type="button" className=\{styles\.guestChip\}/.test(quest))
  ok(/sheetOpen: sheet !== null, passage: passage !== null, opening: opening !== null/.test(quest))
  ok(!/export function Journal/.test(SRC('Panels.tsx')))
  ok(!/\.journal \{/.test(SRC('TimeQuest.module.css')))
})
