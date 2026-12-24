import { MUSIC_PREF_KEY } from '@/lib/soundtrack'

/**
 * The game's sound effects (round 27), computed and never sampled, like its
 * music (`scripts/build_quest_music.py`: D dorian, 112 BPM). The score is pure
 * data below; the playing is a thin WebAudio layer under it.
 *
 * Nothing is heard unless the visitor has chosen sound: effects follow the one
 * choice the site already has, the 🎵 button (localStorage `ozar-music` = '1'),
 * read when the effect would play. There is no switch of its own. The
 * AudioContext is created on the first effect, which is always inside, or
 * just after, a press of the visitor's (an answer), and never on load.
 */

/** D dorian: D E F G A B C. */
export const D_DORIAN = ['D', 'E', 'F', 'G', 'A', 'B', 'C'] as const
const SEMITONE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
/** Equal temperament, A4 = 440 Hz. `note('D4')`. */
export function freq(name: string): number {
  const m = /^([A-G])(\d)$/.exec(name)
  if (!m) throw new Error(`not a note: ${name}`)
  const midi = 12 * (Number(m[2]) + 1) + SEMITONE[m[1]]
  return 440 * Math.pow(2, (midi - 69) / 12)
}

export type Wave = 'square' | 'triangle' | 'noise'
export interface Note {
  /** A note name, or null for the noise swell. */
  note: string | null
  /** Seconds from the cue's start. */
  at: number
  dur: number
  wave: Wave
  /** Peak level of this voice before the master gain. */
  gain: number
  /** Seconds to rise and to fall: every voice has both, so nothing clicks. */
  attack: number
  release: number
  /** Noise only: the low-pass corner rises from `from` to `to` Hz over the note. */
  sweep?: { from: number; to: number }
}
export type CueName = 'gate' | 'right' | 'wrong' | 'find' | 'night'

/** One eighth note at the music's 112 BPM. */
export const EIGHTH = 60 / 112 / 2
/** The gate's eight rising notes, all of D dorian. */
export const GATE_ARPEGGIO = ['D4', 'F4', 'A4', 'B4', 'D5', 'E5', 'F5', 'A5'] as const
/** The chord of arrival. */
export const ARRIVAL_CHORD = ['D4', 'A4', 'D5'] as const

/** Master level, under the music (about -20 LUFS). */
export const MASTER_GAIN = 0.2

const tone = (note: string, at: number, dur: number, wave: Wave, gain: number, attack = .008, release = .12): Note =>
  ({ note, at, dur, wave, gain, attack, release })

export const SCORE: Record<CueName, Note[]> = {
  // Timed to the passage (gate.ts): the swell from the open door to arrival,
  // the arpeggio through the corridor, the chord at the flash.
  gate: [
    { note: null, at: 0, dur: 3.2, wave: 'noise', gain: .22, attack: 1.6, release: .5, sweep: { from: 300, to: 2600 } },
    ...GATE_ARPEGGIO.map((n, i) => tone(n, .9 + i * EIGHTH, EIGHTH * 1.6, i % 2 ? 'triangle' : 'square', i % 2 ? .5 : .32)),
    ...ARRIVAL_CHORD.map(n => tone(n, 3.2, 1.0, 'triangle', .45, .01, .6)),
    tone('D5', 3.2, .5, 'square', .18, .01, .35),
  ],
  // Two rising notes: the fourth A-D, as the music cadences.
  right: [tone('A4', 0, .12, 'square', .3), tone('D5', .12, .22, 'square', .3, .008, .18)],
  // One soft low note, rounded: never a buzzer.
  wrong: [tone('D3', 0, .3, 'triangle', .45, .03, .2)],
  // One blip.
  find: [tone('A5', 0, .06, 'square', .22, .005, .07)],
  // The court's night (round 30): three slow, soft triangle notes rising
  // through D minor's open chord, never a fanfare. 1.5 s with its release.
  night: [
    tone('D4', 0, .5, 'triangle', .3, .06, .5),
    tone('A4', .25, .5, 'triangle', .26, .06, .5),
    tone('F5', .5, .4, 'triangle', .2, .06, .6),
  ],
}

/** The cue's length in seconds, release included. */
export const cueLength = (cue: CueName): number => Math.max(...SCORE[cue].map(n => n.at + n.dur + n.release))

/** Whether the visitor has chosen sound. Read at play time, never cached. */
export function soundChosen(prefs: Pick<Storage, 'getItem'> | null | undefined): boolean {
  try { return prefs?.getItem(MUSIC_PREF_KEY) === '1' } catch { return false }
}

// ---------- the playing ----------

type Ctx = AudioContext
let ctx: Ctx | null = null
let noise: AudioBuffer | null = null

function context(): Ctx | null {
  if (ctx) return ctx
  const Make = typeof window === 'undefined' ? undefined
    : (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)
  if (!Make) return null
  try { ctx = new Make() } catch { return null }
  return ctx
}

function noiseBuffer(c: Ctx): AudioBuffer {
  if (noise) return noise
  const b = c.createBuffer(1, Math.round(c.sampleRate * 1), c.sampleRate)
  const d = b.getChannelData(0)
  // A fixed seed: the same hiss every time, like the music's.
  let s = 1
  for (let i = 0; i < d.length; i++) { s = (s * 16807) % 2147483647; d[i] = (s / 2147483647) * 2 - 1 }
  noise = b
  return b
}

/** Hand-rolled envelope: from silence, to the peak, held, back to silence. */
function envelope(g: GainNode, start: number, n: Note) {
  const end = start + n.dur
  g.gain.setValueAtTime(0, start)
  g.gain.linearRampToValueAtTime(n.gain, start + n.attack)
  g.gain.setValueAtTime(n.gain, Math.max(start + n.attack, end))
  g.gain.linearRampToValueAtTime(0, end + n.release)
}

/** Every voice of a cue that is sounding now, so `stopCue` can let them go. */
let sounding: { stop: (at: number) => void }[] = []

/**
 * Play a cue, if the visitor has chosen sound. Never throws: a browser with no
 * WebAudio, or one that refuses it, simply stays silent.
 */
export function playCue(cue: CueName): void {
  if (typeof window === 'undefined') return
  let prefs: Storage | null = null
  try { prefs = window.localStorage } catch { prefs = null }
  if (!soundChosen(prefs)) return
  const c = context()
  if (!c) return
  try {
    if (c.state === 'suspended') void c.resume()
    const master = c.createGain()
    master.gain.value = MASTER_GAIN
    master.connect(c.destination)
    const t0 = c.currentTime + .02
    const voices: { stop: (at: number) => void }[] = []
    for (const n of SCORE[cue]) {
      const g = c.createGain()
      envelope(g, t0 + n.at, n)
      g.connect(master)
      const stopAt = t0 + n.at + n.dur + n.release + .02
      if (n.wave === 'noise') {
        const src = c.createBufferSource()
        src.buffer = noiseBuffer(c)
        src.loop = true
        const lp = c.createBiquadFilter()
        lp.type = 'lowpass'
        lp.frequency.setValueAtTime(n.sweep?.from ?? 800, t0 + n.at)
        lp.frequency.exponentialRampToValueAtTime(n.sweep?.to ?? 800, t0 + n.at + n.dur)
        src.connect(lp); lp.connect(g)
        src.start(t0 + n.at); src.stop(stopAt)
        voices.push({ stop: at => fade(g, at, src) })
      } else {
        const osc = c.createOscillator()
        osc.type = n.wave
        osc.frequency.value = freq(n.note!)
        osc.connect(g)
        osc.start(t0 + n.at); osc.stop(stopAt)
        voices.push({ stop: at => fade(g, at, osc) })
      }
    }
    sounding = sounding.concat(voices)
    setTimeout(() => { sounding = sounding.filter(v => !voices.includes(v)) }, (cueLength(cue) + .2) * 1000)
  } catch { /* silence is the fallback */ }
}

function fade(g: GainNode, at: number, src: AudioScheduledSourceNode) {
  try {
    g.gain.cancelScheduledValues(at)
    g.gain.setValueAtTime(g.gain.value, at)
    g.gain.linearRampToValueAtTime(0, at + .08)
    src.stop(at + .1)
  } catch { /* already stopped */ }
}

/** A skipped passage: let what is sounding fall away in 80 ms, without a click. */
export function stopCue(): void {
  if (!ctx) return
  const at = ctx.currentTime
  for (const v of sounding) v.stop(at)
  sounding = []
}

/** A short buzz where the device has one. Callers leave it out in calm mode. */
export function buzz(pattern: number | number[]): void {
  try { if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(pattern) } catch { /* none */ }
}
