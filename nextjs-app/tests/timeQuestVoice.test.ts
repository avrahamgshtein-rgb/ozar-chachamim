import { deepEqual, equal, ok } from 'node:assert/strict'
import { test } from 'node:test'
import { getAllSages, getSageById } from '../lib/serverData'
import { buildTimeQuest } from '../lib/timeQuest'
import { speakableText } from '../lib/speech'
import { cardKey, questSpeech, spokenDetail, type SpeechCard } from '../components/timeQuest/readAloud'
import { challengeFor, gateKindFor } from '../components/timeQuest/puzzles'
import { loadVoice, saveVoice } from '../components/timeQuest/progress'

const stops = buildTimeQuest(getSageById, getAllSages)

// What a card shows but a child must never hear read: provenance labels, button
// labels, arrows, links and the marks that decorate a line.
const FORBIDDEN = [
  'מתוך כרטיס המאגר', 'כרטיס הדמות במאגר', 'לדף שלו', 'לדף שלה', 'באוצר חכמים',
  'להמשיך בשיחה', 'לבדוק את הסדר', 'לבטל צעד', 'רמז נוסף', 'סגירה', 'להמשך החקירה',
  '←', '→', '✕', '◆', '▧', '🔊', 'http', 'www.', '/he/',
]

function everyCard(): { name: string; card: SpeechCard }[] {
  const cards: { name: string; card: SpeechCard }[] = []
  stops.forEach((stop, i) => {
    cards.push({ name: `encounter ${stop.period}`, card: { kind: 'encounter', stop } })
    cards.push({ name: `encounter question ${stop.period}`, card: { kind: 'encounter', stop, step: 'question' } })
    cards.push({ name: `lore ${stop.period}`, card: { kind: 'find', stop, find: 'lore' } })
    cards.push({ name: `object ${stop.period}`, card: { kind: 'find', stop, find: 'object' } })
    for (const local of stop.locals) cards.push({ name: `local ${stop.period} ${local.id}`, card: { kind: 'local', local } })
    cards.push({ name: `gate ${stop.period}`, card: { kind: 'gate', challenge: challengeFor(stops, i) } })
  })
  return cards
}

test('questSpeech reads each of the four card kinds from the real corpus', () => {
  const cards = everyCard()
  for (const kind of ['encounter', 'local', 'find', 'gate'] as const) {
    ok(cards.some(c => c.card.kind === kind), `${kind} cards are built`)
  }
  // the gates cover all three puzzle kinds
  deepEqual(new Set(cards.filter(c => c.card.kind === 'gate').map(c => (c.card as any).challenge.kind)),
    new Set(['match', 'who', 'order']))
  for (const { name, card } of cards) {
    const lines = questSpeech(card)
    ok(lines.length >= 2, `${name}: something is read`)
    ok(cardKey(card).length > 0)
  }
  ok(cards.filter(c => c.card.kind === 'local').length >= 100, 'the standing sages are the real roster picks')
})

test('no spoken sentence is empty, over 240 characters, or holds a label, an arrow, a URL or a button word', () => {
  for (const { name, card } of everyCard()) {
    for (const line of questSpeech(card)) {
      ok(line.trim().length > 0, `${name}: empty sentence`)
      ok(line.length <= 240, `${name}: ${line.length} characters`)
      equal(line, line.trim())
      for (const bad of FORBIDDEN) ok(!line.includes(bad), `${name}: "${bad}" in "${line}"`)
    }
  }
})

test('the name comes first, then years and place, then the spoken paragraph', () => {
  for (const stop of stops) {
    const lines = questSpeech({ kind: 'encounter', stop })
    equal(lines[0], speakableText(stop.name))
    const detail = spokenDetail(stop.years, stop.place)
    if (detail) equal(lines[1], speakableText(detail))
    ok(speakableText(stop.bio).startsWith(lines[detail ? 2 : 1]), `${stop.period}: the paragraph follows the name and detail`)
  }
  const local = stops.flatMap(s => s.locals)[0]
  const lines = questSpeech({ kind: 'local', local })
  equal(lines[0], speakableText(local.name))
})

test('the host\'s intro holds no question and no option; the question step holds only them, numbered, nothing repeated', () => {
  for (const stop of stops) {
    const intro = questSpeech({ kind: 'encounter', stop, step: 'intro' })
    deepEqual(questSpeech({ kind: 'encounter', stop }), intro, 'intro is the default')
    const text = intro.join(' ')
    ok(!text.includes(speakableText(stop.question)), `${stop.period}: question in intro`)
    for (const c of stop.choices) ok(!intro.includes(speakableText(c)) && !intro.some(l => /^\d\. /.test(l)), `${stop.period}: option in intro`)
    const q = questSpeech({ kind: 'encounter', stop, step: 'question' })
    equal(q.length, 1 + stop.choices.length, `${stop.period}: question + options only`)
    equal(q[0], speakableText(stop.question))
    deepEqual(q.slice(1), stop.choices.map((c, i) => `${i + 1}. ${speakableText(c)}`))
    ok(!q.includes(speakableText(stop.name)))
    ok(cardKey({ kind: 'encounter', stop }) !== cardKey({ kind: 'encounter', stop, step: 'question' }), 'keys differ per step')
  }
})

test('a card with no years and no place has no empty detail sentence', () => {
  const stop = { ...stops[0], years: '', place: '' }
  const lines = questSpeech({ kind: 'encounter', stop })
  equal(lines[0], speakableText(stop.name))
  ok(speakableText(stop.bio).startsWith(lines[1]), 'the paragraph comes right after the name')
  const local = { ...stops[4].locals[0], years: '', place: '' }
  const spoken = questSpeech({ kind: 'local', local })
  ok(speakableText(local.bio).startsWith(spoken[1]))
  for (const line of [...lines, ...spoken]) ok(line.trim().length > 0)
})

test('the question and all its options are read, numbered, in the order the card shows them', () => {
  for (const stop of stops) {
    const lines = questSpeech({ kind: 'encounter', stop, step: 'question' })
    const options = stop.choices.map((c, i) => `${i + 1}. ${speakableText(c)}`)
    deepEqual(lines.slice(-stop.choices.length), options, `${stop.period}: options`)
    const at = lines.length - stop.choices.length
    ok(lines.slice(0, at).join(' ').includes(speakableText(stop.question).split(' ').slice(0, 3).join(' ')), `${stop.period}: question`)
  }
  stops.forEach((_, i) => {
    const challenge = challengeFor(stops, i)
    const lines = questSpeech({ kind: 'gate', challenge })
    const options = challenge.options.map((o, k) => `${k + 1}. ${speakableText(o.label)}`)
    deepEqual(lines.slice(-options.length), options, `gate ${i}: options`)
    ok(gateKindFor(i) === null || gateKindFor(i) === challenge.kind)
  })
})

test('a "who" gate reads only the clues the card has shown so far', () => {
  const i = stops.findIndex((_, k) => challengeFor(stops, k).kind === 'who')
  ok(i >= 0)
  const challenge = challengeFor(stops, i)
  if (challenge.kind !== 'who') throw new Error('unreachable')
  const one = questSpeech({ kind: 'gate', challenge, cluesShown: 1 })
  const all = questSpeech({ kind: 'gate', challenge, cluesShown: challenge.clues.length })
  ok(all.length >= one.length)
  ok(one.join(' ').includes(speakableText(challenge.clues[0]).slice(0, 12)))
  if (challenge.clues.length > 1) ok(!one.join(' ').includes(speakableText(challenge.clues[1])))
})

test('the read-aloud store: on/off round-trips, anything else is off, a throwing storage does not throw', () => {
  const had = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const data = new Map<string, string>()
  const fake = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => { data.set(k, v) },
  }
  Object.defineProperty(globalThis, 'localStorage', { value: fake, configurable: true })
  try {
    equal(loadVoice(), false, 'default is off')
    saveVoice(true); equal(data.get('ozar-quest-voice'), 'on'); equal(loadVoice(), true)
    saveVoice(false); equal(data.get('ozar-quest-voice'), 'off'); equal(loadVoice(), false)
    for (const junk of ['', 'ON', 'true', '1', 'yes', ' on', 'null']) {
      data.set('ozar-quest-voice', junk)
      equal(loadVoice(), false, `"${junk}" reads as off`)
    }
    Object.defineProperty(globalThis, 'localStorage', {
      value: { getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') } }, configurable: true,
    })
    equal(loadVoice(), false)
    saveVoice(true) // must not throw
  } finally {
    if (had) Object.defineProperty(globalThis, 'localStorage', had); else delete (globalThis as any).localStorage
  }
})
