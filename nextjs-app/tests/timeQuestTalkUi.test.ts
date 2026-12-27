import { deepEqual, equal, ok } from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { cardKey, questSpeech, type SpeechCard } from '../components/timeQuest/readAloud'
import { askFeedback, askMeLabel, askQuestion, askerLine, hostWarmups, openAsks, topicQuestion } from '../components/timeQuest/talk'
import { TALK_TOPICS, type CharacterTalk, type TalkAsk, type TalkAskKind, type TalkTopicId } from '../components/timeQuest/talkTypes'

const ask = (kind: TalkAskKind, from: TalkTopicId | null): TalkAsk =>
  ({ kind, from, options: ['א', 'ב', 'ג'], correct: 1, note: `עובדה ${kind}` })
const talk: CharacterTalk = { topics: [], asks: [ask('era', null), ask('work', 'works'), ask('place', null), ask('teacher', 'teachers')] }
const kinds = (list: TalkAsk[]) => list.map(a => a.kind)
const none = new Set<TalkAskKind>()
const read = (f: string) => readFileSync(join(__dirname, '..', 'components', 'timeQuest', f), 'utf8')

test('every topic and ask has a question, for a man and for a woman', () => {
  for (const id of TALK_TOPICS) for (const f of [false, true]) ok(topicQuestion(id, f).length > 3, id)
  ok(topicQuestion('more', false) !== topicQuestion('more', true))
  for (const kind of ['era', 'place', 'work', 'teacher', 'student'] as const) ok(askQuestion(kind).endsWith('?'))
  equal(askerLine({ name: 'שאלתי', feminine: false }), 'שאלתי שואל')
  equal(askerLine({ name: 'שירה', feminine: true }), 'שירה שואלת')
  ok(askMeLabel(false) !== askMeLabel(true))
})

test('a character never asks about what was not seen, nor twice what was answered', () => {
  deepEqual(kinds(openAsks(talk, new Set(), none)), ['era', 'place'])
  deepEqual(kinds(openAsks(talk, new Set<TalkTopicId>(['works']), none)), ['era', 'work', 'place'])
  deepEqual(kinds(openAsks(talk, new Set<TalkTopicId>(['works']), new Set<TalkAskKind>(['era', 'work']))), ['place'])
})

test('the host warms up with at most two, and only on what was seen', () => {
  deepEqual(kinds(hostWarmups(talk, new Set())), ['era', 'place'])
  deepEqual(kinds(hostWarmups(talk, new Set<TalkTopicId>(['works', 'teachers']))), ['era', 'work'])
  deepEqual(hostWarmups({ topics: [], asks: [ask('work', 'works')] }, new Set()), [])
})

test('the feedback: the note only on a right answer or from the second miss', () => {
  const work = ask('work', 'works'), era = ask('era', null)
  equal(askFeedback(work, { solved: false, missed: 0, choice: null }, false), '')
  equal(askFeedback(work, { solved: true, missed: 1, choice: 1 }, false), `✓ נכון! ${work.note}`)
  equal(askFeedback(work, { solved: false, missed: 1, choice: 0 }, false), `עוד לא — בחרו שוב. חזרו ושאלו: ${topicQuestion('works', false)}`)
  equal(askFeedback(era, { solved: false, missed: 1, choice: 0 }, false), 'עוד לא — בחרו שוב. הביטו בראש הכרטיס.')
  equal(askFeedback(work, { solved: false, missed: 2, choice: 2 }, false), `עוד לא. ${work.note}`)
})

test('the voice reads the question before the answer, numbers the options, and keys differ', () => {
  const said: SpeechCard = { kind: 'talk', id: '1', topic: 'works', asker: 'שאלתי שואל', question: 'מה כתבת?', answer: 'פירוש לתורה.' }
  deepEqual(questSpeech(said), ['שאלתי שואל: מה כתבת?', 'פירוש לתורה.'])
  const asked: SpeechCard = { kind: 'ask', id: '1', ask: 'work', question: askQuestion('work'), options: ['א', 'ב', 'ג'] }
  deepEqual(questSpeech(asked), ['מה מאלה כתבתי?', '1. א', '2. ב', '3. ג'])
  const keys = [said, { ...said, topic: 'idea' as const }, asked, { ...asked, ask: 'era' as const }].map(cardKey)
  equal(new Set(keys).size, 4)
})

test('the cards build the chips from the data, and the game says who is asking', () => {
  const panels = read('Panels.tsx')
  ok(/talk\.topics\.map\(/.test(panels))
  ok(panels.includes('topicQuestion(t.id, feminine)'))
  ok(panels.includes('text={current.answer}'))
  const game = read('TimeQuest.tsx')
  const tags = [...game.matchAll(/<(?:Encounter|LocalCard)\b[^]*?\/>/g)].map(m => m[0])
  equal(tags.length, 3)
  for (const tag of tags) ok(tag.includes('asker={asker}'), tag.slice(0, 40))
})
