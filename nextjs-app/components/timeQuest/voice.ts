'use client'

/**
 * The game's voice: the device's own Hebrew voice (Web Speech API, free, nothing
 * is sent anywhere), the way components/sages/ListenResearch.tsx uses it.
 *
 * One speaker for the whole page, so the card's 🔊 button, the toggle that
 * reads every card by itself and the station changing all talk to the same
 * thing. What is said is readAloud.ts; this file only says it.
 *
 * The background music steps aside while the voice speaks (holdSoundtrack) and
 * is released when it stops, ends, fails or the page goes away.
 */
import { useEffect, useState, useSyncExternalStore } from 'react'
import { VOICE_LANGS } from '@/lib/speech'
import { holdSoundtrack, releaseSoundtrack } from '@/lib/soundtrack'

const RATES = [0.85, 1, 1.15, 1.3, 1.5]
const RATE_KEY = 'ozar-listen-rate'

let run = 0
// Who is speaking (a card's key), or null.
let owner: string | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach(fn => fn())
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }

const supported = () => typeof window !== 'undefined' && 'speechSynthesis' in window

function pickVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const matching = voices.filter(v => VOICE_LANGS.he.some(c => v.lang.toLowerCase().replace('_', '-').startsWith(c)))
  // a voice on the device first (works offline, starts at once), then any
  return matching.find(v => v.localService) ?? matching[0] ?? null
}

function rateNow(): number {
  try { const r = Number(localStorage.getItem(RATE_KEY)); return RATES.includes(r) ? r : 1 } catch { return 1 }
}

function finish(myRun: number) {
  if (myRun !== run) return
  owner = null
  releaseSoundtrack('speech')
  emit()
}

/** Cancel at once. With a key, only if that card is the one speaking. */
export function stopSpeaking(key?: string) {
  if (key !== undefined && owner !== key) return
  run++
  if (supported()) { try { window.speechSynthesis.cancel() } catch { /* noop */ } }
  if (owner !== null) { owner = null; emit() }
  releaseSoundtrack('speech')
}

/**
 * Say the lines one after the other. The first utterance is started right
 * here, synchronously, so a caller that is a click handler keeps the user
 * gesture (iOS speaks only inside one). Returns false when this device has no
 * Hebrew voice, and then nothing was started.
 */
export function speakLines(key: string, lines: string[]): boolean {
  if (!supported() || lines.length === 0) return false
  const synth = window.speechSynthesis
  const voice = pickVoice(synth.getVoices())
  if (!voice) return false
  const myRun = ++run
  try { synth.cancel() } catch { /* noop */ }
  owner = key
  holdSoundtrack('speech')
  emit()
  const rate = rateNow()
  const next = (i: number) => {
    if (myRun !== run) return
    if (i >= lines.length) { finish(myRun); return }
    const u = new SpeechSynthesisUtterance(lines[i])
    u.voice = voice
    u.lang = voice.lang
    u.rate = rate
    u.onend = () => next(i + 1)
    u.onerror = e => {
      if (myRun !== run) return
      if (e.error === 'interrupted' || e.error === 'canceled') return
      finish(myRun) // an error ends the reading and gives the music back
    }
    try { synth.speak(u) } catch { finish(myRun) }
  }
  next(0)
  return true
}

/** The key of the card now speaking, or null. */
export function useSpeakingKey(): string | null {
  return useSyncExternalStore(subscribe, () => owner, () => null)
}

/** True once the device is known to have a Hebrew voice (they arrive late in Chrome). */
export function useHebrewVoice(): boolean {
  const [has, setHas] = useState(false)
  useEffect(() => {
    if (!supported()) return
    const load = () => setHas(pickVoice(window.speechSynthesis.getVoices()) !== null)
    load()
    window.speechSynthesis.addEventListener('voiceschanged', load)
    return () => window.speechSynthesis.removeEventListener('voiceschanged', load)
  }, [])
  return has
}
