#!/usr/bin/env python3
"""The game's own soundtrack: a chiptune loop for "שערי הזמן".

The site's music is the owner's own Suno track, "Journey of the Sages" - slow,
warm, made for reading a research paper. The game is a pixel-art world that
children walk through, and he asked for music that holds a child's attention
there. So this is a second track, played only on the game's page, written the
way the pictures are drawn: square and triangle waves, an arpeggio under the
melody, a noise hat. Nothing is sampled and nothing is taken from anywhere -
every sample here is computed, so the rights are the site's own.

It is generated, not recorded: never edit the mp3, change this and run it again.

The committed file was made by exactly this command, and the script is
deterministic: re-running it gives the same bytes (checked, md5 d492d97a).

    py -3 scripts/build_quest_music.py --gain-db -2.9 --out nextjs-app/public/audio/gates-of-time.mp3

Measured, not judged by ear (ffmpeg ebur128): the site's track is -20.4 LUFS
integrated, and --gain-db -2.9 puts this one at -19.9, so moving between the
two pages is not a step in loudness. The lead sits in octave 0 (G4-A5), where a
child can hum it: an octave up it measured 1.2-1.8 kHz, which is a whistle and
not a melody. The low-pass corner is 4200 Hz because at 5200 the 2-5 kHz band
was as loud as the whole midrange.

The loop is exact: the last bar ends on the bar line and the echo of the final
note is wrapped around to the beginning, so <audio loop> finds no seam.
"""
from __future__ import annotations
import argparse, math, os, subprocess, sys, tempfile
import numpy as np

SR = 44100
BPM = 112.0
BEAT = 60.0 / BPM          # 0.5357 s
BAR = 4 * BEAT

# D dorian: the mode most adventure music lives in - minor enough to sound old,
# bright enough that a child does not hear it as sad.
ROOT = 293.66  # D4
SCALE = [0, 2, 3, 5, 7, 9, 10]          # semitones of the mode, degree 0 = D


def pitch(degree: int, octave: int = 0) -> float:
    """A scale degree (0 = D4) as a frequency; degrees run past the octave."""
    step = SCALE[degree % 7] + 12 * (degree // 7 + octave)
    return ROOT * (2 ** (step / 12))


def env(n: int, attack: float, decay: float, sustain: float, release: float) -> np.ndarray:
    """A plain ADSR over n samples, in seconds except sustain, which is a level."""
    a, d, r = int(attack * SR), int(decay * SR), int(release * SR)
    a, d, r = min(a, n), min(d, max(n - a, 0)), min(r, n)
    out = np.full(n, sustain, dtype=np.float32)
    if a: out[:a] = np.linspace(0, 1, a, dtype=np.float32)
    if d: out[a:a + d] = np.linspace(1, sustain, d, dtype=np.float32)
    if r: out[n - r:] *= np.linspace(1, 0, r, dtype=np.float32)
    return out


def square(freq: float, dur: float, duty: float = 0.5, vibrato: float = 0.0) -> np.ndarray:
    t = np.arange(int(dur * SR), dtype=np.float32) / SR
    f = freq * (1 + vibrato * np.sin(2 * np.pi * 5.5 * t) * np.minimum(t / 0.18, 1))
    phase = np.cumsum(f) / SR
    return np.where((phase % 1.0) < duty, 1.0, -1.0).astype(np.float32)


def triangle(freq: float, dur: float) -> np.ndarray:
    t = np.arange(int(dur * SR), dtype=np.float32) / SR
    phase = (freq * t) % 1.0
    return (4 * np.abs(phase - 0.5) - 1).astype(np.float32)


def noise(dur: float, seed: int) -> np.ndarray:
    rng = np.random.default_rng(seed)
    return rng.uniform(-1, 1, int(dur * SR)).astype(np.float32)


def add(buf: np.ndarray, at: float, sound: np.ndarray, gain: float = 1.0) -> None:
    """Mix a sound in at a time in seconds; anything past the end wraps to the
    start, which is what makes the loop seamless."""
    i = int(at * SR)
    n = len(sound)
    if i >= len(buf): i %= len(buf)
    end = i + n
    if end <= len(buf):
        buf[i:end] += sound * gain
    else:
        cut = len(buf) - i
        buf[i:] += sound[:cut] * gain
        buf[:n - cut] += sound[cut:] * gain


def lead(buf: np.ndarray, at: float, degree: int, beats: float, octave: int = 0, gain: float = 0.22) -> None:
    """The melody: a bright square with a little vibrato, and an echo a beat
    behind it at a third of the volume - the oldest trick in game music, and the
    reason a single voice does not sound bare.

    Octave 0 puts the tune between G4 and A5, where a child can hum it. An
    octave higher, where it was written first, a square wave at 1.2-1.8 kHz is
    a whistle and not a melody."""
    dur = beats * BEAT * 0.92
    f = pitch(degree, octave)
    tone = square(f, dur, 0.28, vibrato=0.006) * env(int(dur * SR), 0.008, 0.09, 0.72, 0.06)
    add(buf, at, tone, gain)
    add(buf, at + BEAT * 0.75, tone, gain * 0.3)


def bass(buf: np.ndarray, at: float, degree: int, beats: float, gain: float = 0.30) -> None:
    dur = beats * BEAT * 0.9
    tone = triangle(pitch(degree, -1), dur) * env(int(dur * SR), 0.004, 0.05, 0.85, 0.04)
    add(buf, at, tone, gain)


def arp(buf: np.ndarray, at: float, degrees: list[int], steps: int, gain: float = 0.085) -> None:
    """Sixteenth-note arpeggio of the bar's chord, quiet, under everything."""
    step = BEAT / 4
    for k in range(steps):
        d = degrees[k % len(degrees)]
        dur = step * 0.85
        tone = square(pitch(d, 1), dur, 0.12) * env(int(dur * SR), 0.003, 0.03, 0.5, 0.02)
        add(buf, at + k * step, tone, gain)


def kick(buf: np.ndarray, at: float, gain: float = 0.55) -> None:
    dur = 0.16
    t = np.arange(int(dur * SR), dtype=np.float32) / SR
    f = 120 * np.exp(-t * 28) + 44
    tone = np.sin(2 * np.pi * np.cumsum(f) / SR).astype(np.float32)
    add(buf, at, tone * env(len(tone), 0.001, 0.12, 0.0, 0.03), gain)


def snare(buf: np.ndarray, at: float, seed: int, gain: float = 0.22) -> None:
    dur = 0.13
    body = noise(dur, seed) * env(int(dur * SR), 0.001, 0.09, 0.0, 0.03)
    add(buf, at, body, gain)


def hat(buf: np.ndarray, at: float, seed: int, gain: float = 0.07) -> None:
    dur = 0.045
    tick = noise(dur, seed) * env(int(dur * SR), 0.001, 0.03, 0.0, 0.012)
    add(buf, at, tick, gain)


# --------------------------------------------------------------- the tune
# Each section is eight bars. A chord is the scale degrees its arpeggio walks.
CHORDS = {
    'Dm': [0, 2, 4, 2], 'F': [2, 4, 6, 4], 'C': [6, 8, 10, 8],
    'G': [3, 5, 7, 5], 'Bb': [5, 7, 9, 7], 'Am': [4, 6, 8, 6],
}
A_PROG = ['Dm', 'F', 'C', 'G', 'Dm', 'Bb', 'C', 'Dm']
B_PROG = ['Bb', 'C', 'Dm', 'Am', 'Bb', 'C', 'G', 'G']
# (degree, beats) per bar. Degree -9 is a rest.
R = -99
A_MELODY = [
    [(7, 1), (6, 1), (4, 1), (6, 1)],
    [(7, 1.5), (9, .5), (7, 2)],
    [(6, 1), (4, 1), (3, 1), (4, 1)],
    [(3, 2), (R, 2)],
    [(7, 1), (6, 1), (4, 1), (6, 1)],
    [(9, 1.5), (7, .5), (6, 2)],
    [(4, 1), (6, 1), (7, 1), (8, 1)],
    [(7, 3), (R, 1)],
]
B_MELODY = [
    [(11, 1), (9, 1), (7, 2)],
    [(10, 1), (8, 1), (6, 2)],
    [(7, 1), (8, 1), (9, 1), (10, 1)],
    [(11, 2), (R, 2)],
    [(11, 1), (9, 1), (7, 2)],
    [(10, 1), (8, 1), (6, 1), (8, 1)],
    [(9, 1.5), (7, .5), (6, 1), (4, 1)],
    [(3, 3), (R, 1)],
]
BASS_OF = {'Dm': 0, 'F': 2, 'C': 6, 'G': 3, 'Bb': 5, 'Am': 4}


def section(buf: np.ndarray, start: float, prog: list[str], melody: list[list[tuple]],
            *, drums: bool, lead_gain: float, seed: int) -> None:
    for b, (name, bar_notes) in enumerate(zip(prog, melody)):
        at = start + b * BAR
        root = BASS_OF[name]
        bass(buf, at, root, 1.5)
        bass(buf, at + 2 * BEAT, root, 1.0)
        bass(buf, at + 3 * BEAT, root + 4, 0.9, gain=0.22)
        arp(buf, at, CHORDS[name], 16)
        if drums:
            kick(buf, at); kick(buf, at + 2 * BEAT, 0.42)
            snare(buf, at + BEAT, seed + b * 7); snare(buf, at + 3 * BEAT, seed + b * 7 + 3)
            for k in range(8):
                hat(buf, at + k * BEAT / 2, seed + b * 31 + k, 0.06 if k % 2 else 0.085)
        t = at
        for degree, beats in bar_notes:
            if degree != R:
                lead(buf, t, degree, beats, gain=lead_gain)
            t += beats * BEAT


def build() -> np.ndarray:
    bars = 8 + 8 + 8 + 8   # A quiet, B, A loud, B' - about 69 seconds at 112 bpm
    total = int(round(bars * BAR * SR))
    buf = np.zeros(total, dtype=np.float32)
    section(buf, 0 * 8 * BAR, A_PROG, A_MELODY, drums=False, lead_gain=0.20, seed=11)
    section(buf, 1 * 8 * BAR, B_PROG, B_MELODY, drums=True, lead_gain=0.22, seed=29)
    section(buf, 2 * 8 * BAR, A_PROG, A_MELODY, drums=True, lead_gain=0.23, seed=47)
    section(buf, 3 * 8 * BAR, B_PROG, B_MELODY, drums=True, lead_gain=0.22, seed=63)
    # A gentle lowpass: square waves are all upper harmonics, and on a phone
    # speaker they are a hiss. One pole is enough and costs nothing.
    from scipy.signal import butter, sosfilt
    # Measured on the first take: between 2 and 5 kHz the square waves were as
    # loud as the whole middle of the tune (107.1 dB against 109.0), which is
    # the band a parent hears as shrill after twenty minutes. The corner at
    # 4.2 kHz takes 4 dB off there and leaves the melody untouched.
    sos = butter(2, 4200, 'lowpass', fs=SR, output='sos')
    buf = sosfilt(sos, buf).astype(np.float32)
    peak = float(np.max(np.abs(buf)))
    return (buf / peak * 0.89).astype(np.float32)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default='nextjs-app/public/audio/gates-of-time.mp3')
    ap.add_argument('--ffmpeg', default=r'C:\Users\uzer\AI\LatentSync\bin\ffmpeg.exe')
    ap.add_argument('--gain-db', type=float, default=0.0, help='trim to match the site track')
    args = ap.parse_args()
    audio = build() * (10 ** (args.gain_db / 20))
    rms = float(np.sqrt(np.mean(np.square(audio))))
    print(f'{len(audio) / SR:.1f} s, peak {np.max(np.abs(audio)):.3f}, rms {20 * math.log10(rms):.1f} dBFS')
    with tempfile.TemporaryDirectory() as tmp:
        wav = os.path.join(tmp, 'quest.wav')
        pcm = np.clip(audio, -1, 1)
        import wave
        with wave.open(wav, 'wb') as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
            w.writeframes((pcm * 32767).astype('<i2').tobytes())
        os.makedirs(os.path.dirname(args.out) or '.', exist_ok=True)
        subprocess.run([args.ffmpeg, '-y', '-loglevel', 'error', '-i', wav,
                        '-codec:a', 'libmp3lame', '-q:a', '5', '-ar', '44100', args.out], check=True)
    print(f'{args.out}: {os.path.getsize(args.out) / 1024:.0f} KB')
    return 0


if __name__ == '__main__':
    sys.exit(main())
