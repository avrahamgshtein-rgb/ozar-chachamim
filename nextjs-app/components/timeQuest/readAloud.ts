/**
 * What the game says aloud, for a child who cannot yet read the card.
 *
 * Pure: no DOM, no React, no window. It builds the sentences from the same
 * strings the cards show, and leaves out everything that is not the sage's
 * voice: the provenance label ("מתוך כרטיס המאגר"), the button labels, arrows,
 * the link text and URLs. The speaking itself is voice.ts.
 */
import type { QuestLocal, TimeStop } from '@/lib/timeQuest'
import { speakableText, splitSentences } from '@/lib/speech'
import { stripIsolates } from '@/lib/utils'
import { FIELD_NOTES, OBJECTS } from './fieldNotes'
import type { Challenge } from './puzzles'
import type { FindKind } from './progress'
import type { HallState } from './hallTypes'
import type { CourtCard } from './courtCards'
import type { TalkAskKind, TalkTopicId } from './talkTypes'

export type SpeechCard =
  // The host speaks in two steps, as the card shows them: the intro (name, years,
  // place, what he says) and then, once "להמשיך בשיחה" is pressed, the question.
  | { kind: 'encounter'; stop: TimeStop; step?: 'intro' | 'question' }
  | { kind: 'local'; local: QuestLocal }
  | { kind: 'find'; stop: TimeStop; find: FindKind }
  | { kind: 'gate'; challenge: Challenge; cluesShown?: number }
  | { kind: 'hall'; hall: HallState }
  // The Women's Court (round 30): the title, the framing line, then each of the
  // Mishnah's quotes followed by its reference, as the card shows them.
  | { kind: 'court'; card: CourtCard }
  // A conversation (round 33): the traveller's question and the roster's answer,
  // and what the character asks back with its numbered options.
  | { kind: 'talk'; id: string; topic: TalkTopicId; asker: string; question: string; answer: string }
  | { kind: 'ask'; id: string; ask: TalkAskKind; question: string; options: string[] }

/** The house's closing line, said once when all six parts stand. */
export const HALL_WHOLE_LINE = 'בית המדרש שלם! כל הכבוד!'

/** One piece of text becomes sentences short enough for every browser's voice. */
const pieces = (text: string | undefined | null): string[] => {
  const clean = speakableText(text ?? '')
  return clean ? splitSentences(clean, 240).filter(Boolean) : []
}

/**
 * An option behind its number, so a child can say which. Kept as one piece when
 * it fits: cut at the full stop of "1." the number would be a sentence of its own.
 */
const numbered = (options: string[]): string[] => options.flatMap((option, i) => {
  const clean = speakableText(option)
  if (!clean) return []
  const line = `${i + 1}. ${clean}`
  if (line.length <= 240) return [line]
  const [first, ...rest] = splitSentences(clean, 240 - 3)
  return [`${i + 1}. ${first}`, ...rest]
})

/** A question and its options. */
const asked = (question: string, options: string[]): string[] => [...pieces(question), ...numbered(options)]

/** The years and the place, only what the card has: nothing when it has neither. */
export const spokenDetail = (years: string, place: string): string => [stripIsolates(years), place].filter(Boolean).join(', ')
  // The roster writes a journey as "מרקש → ירושלים" and a life as "1921–1995":
  // a voice would skip the arrow and run the two years together.
  .replace(/\s*[→←]\s*/g, ' אל ')
  .replace(/(\d)\s*[–-]\s*(\d)/g, '$1 עד $2')
const detailOf = (years: string, place: string): string[] => pieces(spokenDetail(years, place))

export function questSpeech(card: SpeechCard): string[] {
  switch (card.kind) {
    case 'encounter': {
      const { stop } = card
      if (card.step === 'question') return asked(stop.question, stop.choices)
      return [...pieces(stop.name), ...detailOf(stop.years, stop.place), ...pieces(stop.bio)]
    }
    case 'local': {
      const { local } = card
      return [...pieces(local.name), ...detailOf(local.years, local.place), ...pieces(local.bio)]
    }
    case 'find': {
      const { stop, find } = card
      if (find === 'lore') {
        const note = FIELD_NOTES[stop.period]
        return [...pieces(note.name), ...pieces(note.lens), ...pieces(note.compare)]
      }
      const object = OBJECTS[stop.period]
      return [...pieces(object.title), ...pieces(object.detail)]
    }
    case 'hall': {
      // Never a sage's name or id: only the bundles' own words and numbers.
      const { hall } = card
      return [...pieces('בית המדרש'), ...hall.bundles.flatMap(b => [
        ...pieces(b.title), ...pieces(b.done ? 'הושלם' : `${b.have} מתוך ${b.need}`), ...pieces(b.rule),
      ]), ...(hall.whole ? pieces(HALL_WHOLE_LINE) : [])]
    }
    case 'court': {
      const { card: court } = card
      return [...pieces(court.title), ...pieces(court.lead),
        ...court.quotes.flatMap(q => [...pieces(q.text), ...pieces(q.ref)])]
    }
    case 'talk': return [...pieces(`${card.asker}: ${card.question}`), ...pieces(card.answer)]
    case 'ask': return asked(card.question, card.options)
    case 'gate': {
      const { challenge } = card
      const head = pieces('שער הזמן')
      if (challenge.kind === 'match') {
        return [...head, ...pieces(challenge.prompt), ...pieces(challenge.card),
          ...numbered(challenge.options.map(o => o.label))]
      }
      if (challenge.kind === 'who') {
        const shown = Math.max(1, Math.min(card.cluesShown ?? 1, challenge.clues.length))
        return [...head, ...pieces(challenge.prompt), ...challenge.clues.slice(0, shown).flatMap(pieces),
          ...numbered(challenge.options.map(o => o.label))]
      }
      return [...head, ...pieces(challenge.prompt),
        ...numbered(challenge.options.map(o => o.label))]
    }
  }
}

/** Which card is speaking, so a card closing stops its own voice and no other. */
export function cardKey(card: SpeechCard): string {
  switch (card.kind) {
    case 'encounter': return `encounter:${card.stop.id}${card.step === 'question' ? ':q' : ''}`
    case 'local': return `local:${card.local.id}`
    case 'find': return `find:${card.stop.id}:${card.find === 'lore' ? 'lore' : 'object'}`
    case 'hall': return card.hall.whole ? 'hall:whole' : 'hall'
    case 'court': return `court:${card.card.id}`
    case 'talk': return `talk:${card.id}:${card.topic}`
    case 'ask': return `ask:${card.id}:${card.ask}`
    case 'gate': return `gate:${card.challenge.kind}:${card.challenge.prompt}`
  }
}

