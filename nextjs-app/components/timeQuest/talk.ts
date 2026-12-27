/**
 * The game's own words in a conversation (round 33): the questions, the labels
 * and the feedback frames. Pure: no DOM, no React. Every answer about a sage is
 * the roster's text (talkTypes.ts) and passes through here untouched.
 */
import type { CharacterTalk, TalkAsk, TalkAskKind, TalkTopicId } from './talkTypes'

/** What the traveller asks, addressed to a man or to a woman. */
export function topicQuestion(id: TalkTopicId, feminine: boolean): string {
  switch (id) {
    case 'more': return feminine ? 'ספרי לי עוד עלייך' : 'ספר לי עוד עליך'
    case 'field': return 'במה עסקת?'
    case 'idea': return 'מה הרעיון החשוב שלך?'
    case 'works': return 'מה כתבת?'
    case 'teachers': return 'מי לימד אותך?'
    case 'students': return 'את מי לימדת?'
    case 'family': return 'מי מהמשפחה שלך נמצא במאגר?'
  }
}

/** What the character asks back, in the first person. */
export function askQuestion(kind: TalkAskKind): string {
  switch (kind) {
    case 'era': return 'באיזו תקופה נפגשנו?'
    case 'place': return 'איפה חייתי, לפי הכרטיס שלי?'
    case 'work': return 'מה מאלה כתבתי?'
    case 'teacher': return 'מי מאלה לימד אותי?'
    case 'student': return 'את מי מאלה לימדתי?'
  }
}

/** Who is asking: "שאלתי שואל", "שירה שואלת". */
export const askerLine = (hero: { name: string; feminine: boolean }): string =>
  `${hero.name} ${hero.feminine ? 'שואלת' : 'שואל'}`

/** The child's button that lets the character ask (addressed to him or to her). */
export const askMeLabel = (feminine: boolean): string => `${feminine ? 'תשאלי' : 'תשאל'} אותי שאלה ←`

/** What can be asked now: nothing about a topic not yet seen, nothing already answered right. */
export function openAsks(talk: CharacterTalk, askedTopics: ReadonlySet<TalkTopicId>, answered: ReadonlySet<TalkAskKind>): TalkAsk[] {
  return talk.asks.filter(a => (a.from === null || askedTopics.has(a.from)) && !answered.has(a.kind))
}

/** The host's warm-up questions before his own one. */
export const hostWarmups = (talk: CharacterTalk, askedTopics: ReadonlySet<TalkTopicId>): TalkAsk[] =>
  openAsks(talk, askedTopics, new Set()).slice(0, 2)

/** The line under the options: the roster's note on a right answer or a second miss, else where to look. */
export function askFeedback(ask: TalkAsk, state: { solved: boolean; missed: number; choice: number | null }, feminine: boolean): string {
  if (state.solved) return `✓ נכון! ${ask.note}`
  if (state.choice === null) return ''
  if (state.missed > 1) return `עוד לא. ${ask.note}`
  const where = ask.from === null ? 'הביטו בראש הכרטיס.' : `חזרו ושאלו: ${topicQuestion(ask.from, feminine)}`
  return `עוד לא — בחרו שוב. ${where}`
}
