// The Women's Court's words (round 30): every quote is the Mishnah's, stored
// once with its provenance; our own words say nothing about the place.
import { deepEqual, equal, ok } from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  AZARA_CARDS, AZARA_DOWN_LABEL, AZARA_NIGHT_ACTION, AZARA_SPOT_LABEL, AZARA_UP_LABEL,
  COURT_CARDS, COURT_DAY_ACTION, COURT_DOOR_LABEL, COURT_NIGHT_ACTION, COURT_SPOT_LABEL, SCENE_CARDS,
  cardForAzaraSpot, cardForSpot, stripNikud, type AzaraCardId, type AzaraSpotKey, type CourtCardId, type CourtSpotKey,
} from '../components/timeQuest/courtCards'
import { cardKey, questSpeech } from '../components/timeQuest/readAloud'
import { SCORE, cueLength, D_DORIAN, MASTER_GAIN } from '../components/timeQuest/sfx'

interface SourceText { ref: string; he_ref: string; version: string; url: string; he: string; fetched?: string }
const sources = JSON.parse(readFileSync(join(__dirname, '../../data/time-quest-court-sources.json'), 'utf8')) as { fetched: string; texts: SourceText[] }

// The Hebrew reference a card shows -> the stored text it quotes.
const REF_OF: Record<string, string> = {
  'משנה, מסכת מידות ב, ה': 'Mishnah Middot 2:5',
  'משנה, מסכת סוכה ה, ב': 'Mishnah Sukkah 5:2',
  'משנה, מסכת סוכה ה, ג': 'Mishnah Sukkah 5:3',
  'משנה, מסכת סוכה ה, ד': 'Mishnah Sukkah 5:4',
  // Round 31, the Court of Israel.
  'משנה, מסכת מידות ב, ו': 'Mishnah Middot 2:6',
  'משנה, מסכת מידות ג, א': 'Mishnah Middot 3:1',
  'משנה, מסכת מידות ג, ג': 'Mishnah Middot 3:3',
  'משנה, מסכת מידות ג, ו': 'Mishnah Middot 3:6',
  'משנה, מסכת מידות ג, ז': 'Mishnah Middot 3:7',
  'משנה, מסכת מידות ד, ו': 'Mishnah Middot 4:6',
  'תורה, ספר ויקרא ו, ו': 'Leviticus 6:6',
}

/** Both sides alike: no points, the maqaf as a space, every quote mark one kind, spaces folded. */
const norm = (s: string) => stripNikud(s).replace(/\u05BE/g, ' ').replace(/["'״׳“”„]/g, '"').replace(/\s+/g, ' ').trim()

/** Both scenes' cards: every rule of the round-30 cards holds for the round-31 ones. */
const CARDS = Object.values(SCENE_CARDS)
const AZ_CARDS = Object.values(AZARA_CARDS)
const AZ_SPOTS: AzaraSpotKey[] = ['exit', 'ramp', 'laver', 'altar', 'duchan', 'heichal']
const SPOTS: CourtSpotKey[] = ['exit', 'steps', 'balcony', 'lamp1', 'lamp2', 'lamp3', 'lamp4', 'nazir', 'wood', 'lepers', 'oil']

/** Every string of ours: titles, leads, labels, actions. Never a quote. */
const OURS: string[] = [
  ...CARDS.flatMap(c => [c.title, c.lead ?? '']),
  ...Object.values(COURT_SPOT_LABEL), COURT_DOOR_LABEL, COURT_NIGHT_ACTION, COURT_DAY_ACTION,
  ...Object.values(AZARA_SPOT_LABEL), AZARA_UP_LABEL, AZARA_DOWN_LABEL, AZARA_NIGHT_ACTION,
].filter(Boolean)
/** The round-31 strings of ours alone. */
const AZ_OURS: string[] = [
  ...AZ_CARDS.flatMap(c => [c.title, c.lead ?? '']),
  ...Object.values(AZARA_SPOT_LABEL), AZARA_UP_LABEL, AZARA_DOWN_LABEL, AZARA_NIGHT_ACTION,
].filter(Boolean)

test('the sources file holds the eleven texts, each with a version and a URL', () => {
  equal(sources.fetched, '2026-12-23')
  equal(sources.texts.length, 11)
  for (const t of sources.texts) if (!Object.values(REF_OF).slice(0, 4).includes(t.ref)) equal(t.fetched, '2026-12-24', `${t.ref}: round 31's date`)
  deepEqual(sources.texts.map(t => t.ref).sort(), Object.values(REF_OF).sort())
  for (const t of sources.texts) {
    ok(t.version.length > 0, `${t.ref}: version`)
    ok(/^https:\/\/www\.sefaria\.org\/api\/v3\/texts\//.test(t.url), `${t.ref}: url`)
    ok(t.he_ref.length > 0, `${t.ref}: he_ref`)
    ok(/[\u05D0-\u05EA]/.test(t.he) && !/<[^>]+>/.test(t.he), `${t.ref}: Hebrew, no tags`)
  }
})

test('every quote is a continuous run of the stored text its reference names', () => {
  let n = 0
  for (const card of CARDS) {
    for (const q of card.quotes) {
      const ref = REF_OF[q.ref]
      ok(ref, `${card.id}: unknown ref ${q.ref}`)
      const src = sources.texts.find(t => t.ref === ref)!
      ok(norm(src.he).includes(norm(q.text)), `${card.id}: not in ${ref}: ${q.text}`)
      ok(!q.text.includes('…') && !q.text.includes('...'), `${card.id}: an elision is two quotes`)
      equal(q.text, stripNikud(q.text), `${card.id}: shown without nikud`)
      n++
    }
  }
  ok(n >= CARDS.length)
})

test('every card has one to three quotes, each with a reference', () => {
  for (const id of Object.keys(SCENE_CARDS) as (keyof typeof SCENE_CARDS)[]) {
    const c = SCENE_CARDS[id]
    equal(c.id, id)
    ok(c.quotes.length >= 1 && c.quotes.length <= 3, `${id}: ${c.quotes.length} quotes`)
    for (const q of c.quotes) ok(q.text.trim() && q.ref.trim(), `${id}: quote and ref`)
  }
})

test('the cards carry what the plan asks', () => {
  ok(COURT_CARDS.entry.lead && /איור/.test(COURT_CARDS.entry.lead) && /לא שחזור מדויק/.test(COURT_CARDS.entry.lead), 'entry says it is an illustration')
  ok(COURT_CARDS.entry.quotes.some(q => q.text.includes('מאה ושלשים וחמש')), 'entry quotes the size')
  ok(COURT_CARDS.lamps.quotes.some(q => q.ref === 'משנה, מסכת סוכה ה, ב' && q.text.includes('ומנורות של זהב')), 'lamps: Sukkah 5:2')
  ok(COURT_CARDS.night.quotes.some(q => q.ref === 'משנה, מסכת סוכה ה, ג' && q.text.includes('מאור בית השואבה')), 'night: Sukkah 5:3')
  ok(COURT_CARDS.oil.quotes.some(q => q.text.includes('בית שמניה')), 'oil: Abba Shaul')
  ok(COURT_CARDS.balcony.quotes.some(q => q.text.includes('והקיפוה כצוצרה')), 'balcony')
  ok(COURT_CARDS.steps.quotes.some(q => q.ref === 'משנה, מסכת סוכה ה, ד'), 'steps: the Levites')
})

test('our words give no number of lamp stands', () => {
  const NUMBER = /\d|אחת|אחד|שתי|שני|שלוש|שלש|ארבע|חמש|שש|שבע|שמונה|תשע|עשר|הרבה|כמה/
  for (const s of OURS) {
    const words = s.split(/\s+/)
    words.forEach((w, i) => {
      if (!/מנור/.test(w)) return
      const near = [words[i - 2], words[i - 1], words[i + 1], words[i + 2]].filter(Boolean).join(' ')
      ok(!NUMBER.test(near), `a number by the lamps: ${s}`)
    })
    if (/מנור/.test(s)) ok(!/\d/.test(s), `a digit by the lamps: ${s}`)
  }
})

test('our words never say the player lights the lamps', () => {
  const LIGHT = /(להדליק|אדליק|נדליק|תדליק|תדליקו|הדלקת|הדלקתם|הדלקנו|הדלקתי|הדליקו|מדליק)/
  for (const s of OURS) ok(!LIGHT.test(s), s)
})

test('cardForSpot: every spot, the four lamps on one card, exit none', () => {
  for (const s of SPOTS) {
    const c = cardForSpot(s)
    if (s === 'exit') equal(c, null)
    else ok(c && COURT_CARDS[c], s)
    ok(COURT_SPOT_LABEL[s], `label ${s}`)
  }
  for (const s of ['lamp1', 'lamp2', 'lamp3', 'lamp4'] as const) equal(cardForSpot(s), 'lamps')
  equal(COURT_SPOT_LABEL.exit, 'חזרה לרחוב')
  equal(COURT_SPOT_LABEL.lamp1, 'המנורות')
  deepEqual(Object.keys(COURT_SPOT_LABEL).sort(), [...SPOTS].sort())
})

test('our labels use gershayim and geresh, never ASCII quotes', () => {
  for (const s of OURS) ok(!/["']/.test(s), s)
  for (const c of CARDS) for (const q of c.quotes) ok(!/["']/.test(q.text + q.ref), q.text)
})

test('every court card is read aloud: title, lead, then each quote and its ref', () => {
  const keys = new Set<string>()
  const FORBIDDEN = ['🔊', '✕', COURT_NIGHT_ACTION, COURT_DAY_ACTION, AZARA_NIGHT_ACTION, AZARA_UP_LABEL, AZARA_DOWN_LABEL, 'http', 'מן המשנה', 'מן התורה', 'מן המקורות']
  for (const c of CARDS) {
    const lines = questSpeech({ kind: 'court', card: c })
    ok(lines.length > 0, c.id)
    const all = lines.join(' ')
    ok(all.includes(c.title), `${c.id}: title`)
    for (const q of c.quotes) ok(all.includes(q.ref), `${c.id}: ref spoken`)
    ok(all.indexOf(c.title) < all.indexOf(c.quotes[0].ref), `${c.id}: title first`)
    for (const f of FORBIDDEN) ok(!all.includes(f), `${c.id}: says ${f}`)
    const key = cardKey({ kind: 'court', card: c })
    equal(key, `court:${c.id}`)
    keys.add(key)
  }
  equal(keys.size, CARDS.length)
})

test('the night cue: short, soft, triangle, D dorian, under the master', () => {
  ok(SCORE.night && SCORE.night.length > 0)
  ok(cueLength('night') <= 1.6, `${cueLength('night')} s`)
  ok(MASTER_GAIN <= .25)
  for (const n of SCORE.night) {
    equal(n.wave, 'triangle')
    ok(n.gain > 0 && n.gain <= .35)
    ok(n.attack > 0 && n.release > 0)
    ok((D_DORIAN as readonly string[]).includes(n.note![0]), n.note!)
  }
})

test('the cover: about 300 ms in and 400 ms out', () => {
  // Read from the source: the component imports CSS, which node cannot load.
  const cover = readFileSync(join(__dirname, '../components/timeQuest/CourtCover.tsx'), 'utf8')
  const COVER_IN_MS = Number(/export const COVER_IN_MS = (\d+)/.exec(cover)?.[1])
  const COVER_OUT_MS = Number(/export const COVER_OUT_MS = (\d+)/.exec(cover)?.[1])
  ok(COVER_IN_MS >= 200 && COVER_IN_MS <= 400, `${COVER_IN_MS}`)
  ok(COVER_OUT_MS >= 300 && COVER_OUT_MS <= 500, `${COVER_OUT_MS}`)
  const css = readFileSync(join(__dirname, '../components/timeQuest/TimeQuest.module.css'), 'utf8')
  ok(/\.courtCover\[data-calm\]\s*\{\s*animation:\s*none/.test(css), 'calm has no animation')
  const src = readFileSync(join(__dirname, '../components/timeQuest/CourtCover.tsx'), 'utf8')
  ok(!/playCue|speakLines|stopSpeaking|track\(/.test(src), 'no sound, no speech, no event')
})

test('the court sheet never starts or stops speech itself and sends no event', () => {
  const src = readFileSync(join(__dirname, '../components/timeQuest/CourtSheet.tsx'), 'utf8')
  ok(!/speakLines|stopSpeaking|track\(|useEffect/.test(src), src)
  ok(/speech=\{\{ kind: 'court', card: c \}\}/.test(src))
})

// ---------- round 31: the Court of Israel ----------

test('azara: the cards carry what the plan asks, each from its own mishnah', () => {
  deepEqual(Object.keys(AZARA_CARDS).sort(), ['altar', 'azara', 'azaraNight', 'duchan', 'heichal', 'laver', 'ramp'])
  for (const id of Object.keys(AZARA_CARDS) as AzaraCardId[]) equal(AZARA_CARDS[id].id, id)
  const has = (id: AzaraCardId, ref: string, words: string) =>
    ok(AZARA_CARDS[id].quotes.some(q => q.ref === ref && q.text.includes(words)), `${id}: ${ref} ${words}`)
  ok(AZARA_CARDS.azara.lead && /איור/.test(AZARA_CARDS.azara.lead) && /לא שחזור מדויק/.test(AZARA_CARDS.azara.lead), 'entry says it is an illustration')
  equal(AZARA_CARDS.azara.lead, COURT_CARDS.entry.lead, 'the same framing line as the Women\'s Court')
  has('azara', 'משנה, מסכת מידות ב, ו', 'עזרת ישראל היתה ארך מאה אמה ושלשים וחמש')
  has('duchan', 'משנה, מסכת מידות ב, ו', 'והדוכן נתון עליה')
  has('altar', 'משנה, מסכת מידות ג, א', 'המזבח היה')
  has('ramp', 'משנה, מסכת מידות ג, ג', 'וכבש היה לדרומו של מזבח')
  has('laver', 'משנה, מסכת מידות ג, ו', 'הכיור היה בין האולם ולמזבח')
  has('heichal', 'משנה, מסכת מידות ג, ו', 'מעלות')
  has('heichal', 'משנה, מסכת מידות ג, ז', 'פתחו של אולם')
  has('heichal', 'משנה, מסכת מידות ד, ו', 'וההיכל')
  has('azaraNight', 'תורה, ספר ויקרא ו, ו', 'אש תמיד תוקד')
  // Only one card carries a line of ours.
  for (const c of AZ_CARDS) if (c.id !== 'azara') equal(c.lead, undefined, c.id)
})

test('azara: nothing the model lacks is quoted', () => {
  const ABSENT = /גפן|פרוכת|שלחן|מנורה|מנורות|קטרת|ארון/
  for (const c of AZ_CARDS) for (const q of c.quotes) ok(!ABSENT.test(q.text), `${c.id}: ${q.text}`)
})

test('azara: our words give no measurement, number or fact', () => {
  const MEASURE = /\d|אמה|אמות|ארך|אורך|רחב|רוחב|גובה|גבוה|גבה|מאה|עשרים|שלשים|ארבעים|שתים|שנים|אחת|שלש|שלוש|ארבע|חמש|שש|שבע|שמונה|תשע|עשר/
  // A sentence of fact needs a verb of being or doing; our words are names and actions.
  const FACT = /(^|\s)(היה|היתה|היו|הוא|היא|נמצא|נמצאת|עמד|עמדה|עומד|עומדת|בנו|נבנה)(\s|$|[,.])/
  for (const s of AZ_OURS) {
    if (s === AZARA_CARDS.azara.lead) continue  // the one framing line, held by the test above
    ok(!MEASURE.test(s), `a measure in our words: ${s}`)
    ok(!FACT.test(s), `a fact in our words: ${s}`)
  }
  ok(!MEASURE.test(AZARA_CARDS.azara.lead!), 'the framing line gives no measure')
})

test('cardForAzaraSpot: every spot, each its own card, the way down none', () => {
  for (const s of AZ_SPOTS) {
    const c = cardForAzaraSpot(s)
    if (s === 'exit') equal(c, null)
    else { equal(c, s); ok(AZARA_CARDS[c!], s) }
    ok(AZARA_SPOT_LABEL[s], `label ${s}`)
  }
  deepEqual(Object.keys(AZARA_SPOT_LABEL).sort(), [...AZ_SPOTS].sort())
  equal(AZARA_SPOT_LABEL.exit, AZARA_DOWN_LABEL)
  equal(AZARA_UP_LABEL, 'לעלות אל עזרת ישראל')
  equal(AZARA_DOWN_LABEL, 'לרדת אל עזרת הנשים')
  equal(AZARA_NIGHT_ACTION, 'לראות את המזבח בלילה')
})

test('the two scenes\' cards share no id, so each is read aloud under its own key', () => {
  const court = Object.keys(COURT_CARDS), azara = Object.keys(AZARA_CARDS)
  for (const id of azara) ok(!court.includes(id), id)
  equal(Object.keys(SCENE_CARDS).length, court.length + azara.length)
  for (const id of court) equal(SCENE_CARDS[id as CourtCardId], COURT_CARDS[id as CourtCardId])
})

test('the court sheet: the night button on the four night cards, the extra action, the right labels', () => {
  const src = readFileSync(join(__dirname, '../components/timeQuest/CourtSheet.tsx'), 'utf8')
  ok(/lamps: COURT_NIGHT_ACTION, night: COURT_NIGHT_ACTION/.test(src), 'court night cards')
  ok(/altar: AZARA_NIGHT_ACTION, azaraNight: AZARA_NIGHT_ACTION/.test(src), 'azara night cards')
  ok(/extra\?: \{ label: string; onAction: \(\) => void \}/.test(src), 'the extra action prop')
  ok(/onClick=\{extra\.onAction\}>\{extra\.label\}/.test(src), 'the extra action button')
  ok(/SCENE_CARDS\[card\]/.test(src), 'both scenes\' cards')
})
