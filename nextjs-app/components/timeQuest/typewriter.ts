/**
 * The typewriter of the dialogue window, decided without a DOM.
 *
 * What a character says is written, not posted. The pace is one constant to
 * change. Measured on the game's 125 spoken lines (a host's opening, a host's
 * question, a local's sentence): median 77 characters, 90% under 125, longest 187.
 * At 50 ms a character the median line takes about four seconds and the longest
 * about nine, which is why the cap below almost never bites.
 *
 * The pace is deliberately faster than a six-year-old reads (about 3.5 words a
 * second against his one and a half): the writing leads the eye, it does not
 * hold the child hostage to it, and a tap anywhere in the card finishes the line.
 */
export const TYPE_MS_PER_CHAR = 50
/** A line that would take longer than this is written faster, to fit. */
export const TYPE_MAX_MS = 9000
/** The extra beat after a sentence ends, and after a comma. */
export const PAUSE_SENTENCE_MS = 220
export const PAUSE_COMMA_MS = 90

const SENTENCE_END = new Set(['.', '!', '?', ':', '…'])
const COMMA = new Set([',', ';', '–', '—'])

/** The text in units a person calls "a letter": a base character with its nikud and marks. */
export function typingUnits(text: string): string[] {
  return text.match(/\P{M}\p{M}*/gu) ?? []
}

/**
 * The wait, in ms, before each unit appears (plan[i] is the wait before unit i
 * is shown). The sum never passes TYPE_MAX_MS.
 */
export function typingPlan(text: string, perChar = TYPE_MS_PER_CHAR, maxMs = TYPE_MAX_MS): number[] {
  const units = typingUnits(text)
  const raw = units.map((_, i) => {
    const before = i > 0 ? units[i - 1] : ''
    const pause = SENTENCE_END.has(before) ? PAUSE_SENTENCE_MS : COMMA.has(before) ? PAUSE_COMMA_MS : 0
    return perChar + pause
  })
  const total = raw.reduce((a, b) => a + b, 0)
  const k = total > maxMs ? maxMs / total : 1
  return raw.map(ms => ms * k)
}

/** Total time a line takes to write. */
export function typingDuration(text: string): number {
  return typingPlan(text).reduce((a, b) => a + b, 0)
}

/** The first `count` units of the text (the rest is "not yet written"). */
export function writtenPart(text: string, count: number): { written: string; rest: string } {
  const units = typingUnits(text)
  const n = Math.max(0, Math.min(units.length, count))
  return { written: units.slice(0, n).join(''), rest: units.slice(n).join('') }
}

/**
 * Whether lines are typed at all: not under reduced motion (the device's setting
 * or the game's own switch) and not while the voice leads (a child following the
 * voice must not also chase letters).
 */
export function typingAllowed(o: { systemReduced: boolean; quiet: boolean | null | undefined; voice: boolean }): boolean {
  return !motionOff(o.quiet, o.systemReduced) && !o.voice
}

/** A line is typed when typing is allowed and it has something in it. */
export function shouldType(o: { systemReduced: boolean; quiet: boolean | null | undefined; voice: boolean; text: string }): boolean {
  return typingAllowed(o) && typingUnits(o.text).length > 0
}

/** Either switch turns the motion off: the game's own "תנועה מופחתת" or the system's. */
export function motionOff(quiet: boolean | null | undefined, systemReduced: boolean): boolean {
  return quiet === true || systemReduced
}

/**
 * A tap while a line is being written finishes it. The tap must not also do what
 * its target does (answer a question, press "continue"): everything but the
 * window's own close and listen buttons is swallowed once. Returns what to do.
 */
export function tapWhileTyping(typing: boolean, target: { isControl: boolean; isLink: boolean; keeps: boolean }): { skip: boolean; swallow: boolean } {
  if (!typing) return { skip: false, swallow: false }
  if (target.keeps) return { skip: true, swallow: false }
  // A link still opens; a button is held back so one tap never does two things.
  return { skip: true, swallow: target.isControl && !target.isLink }
}

/**
 * How long a right answer is left on screen before the game moves on (the card
 * used to close the same instant, so a glow and a hop would never be seen). The
 * hop is 500 ms and the glow 800 ms; the card stays for the glow. Nothing is
 * waited for under reduced motion, where there is no reaction to see.
 */
export const CELEBRATE_MS = 800
export function celebrateDelay(quiet: boolean | null | undefined, systemReduced: boolean): number {
  return motionOff(quiet, systemReduced) ? 0 : CELEBRATE_MS
}
