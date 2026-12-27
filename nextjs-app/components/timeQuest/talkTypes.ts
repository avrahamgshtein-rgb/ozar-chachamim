/**
 * The conversation with a character of the game (round 33): what the traveller
 * can ask, and what the character asks back.
 *
 * Types only, shared by the builder (lib/timeQuestTalk.ts, server) and the cards
 * (Panels.tsx, client). The rule of the dialogue window (round 21) holds for all
 * of it: every ANSWER is the roster's own text (the bio, the core idea, the
 * field, the works, the names of the people the catalogue links), never a
 * sentence the game wrote. The game's own words are only the questions.
 */

/** What the traveller can ask a character about. The order here is the order of the chips. */
export type TalkTopicId = 'more' | 'field' | 'idea' | 'works' | 'teachers' | 'students' | 'family'
export const TALK_TOPICS: TalkTopicId[] = ['more', 'field', 'idea', 'works', 'teachers', 'students', 'family']

/** Someone the catalogue links the character to. `at` says where he stands in the game, when he does. */
export type TalkPerson = {
  id: string
  name: string
  feminine: boolean
  at?: { station: number; local: number | 'host' }
}

export type TalkTopic = {
  id: TalkTopicId
  /** The roster's own text: what is shown and read as the answer. */
  answer: string
  /** For teachers, students and family: the people the answer names, in its order. */
  people?: TalkPerson[]
}

/** What a character asks back. Each is answerable from the card itself or from one topic's answer. */
export type TalkAskKind = 'era' | 'place' | 'work' | 'teacher' | 'student'

export type TalkAsk = {
  kind: TalkAskKind
  options: [string, string, string]
  correct: 0 | 1 | 2
  /** The roster's fact, shown after a right answer and after a second miss. */
  note: string
  /** The topic whose answer holds the fact; null when the card shows it from the start (era, place). */
  from: TalkTopicId | null
}

export type CharacterTalk = { topics: TalkTopic[]; asks: TalkAsk[] }

export const NO_TALK: CharacterTalk = { topics: [], asks: [] }
