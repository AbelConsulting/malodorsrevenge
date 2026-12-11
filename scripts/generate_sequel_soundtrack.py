"""Generate the Skunked 2: Malodor's Revenge soundtrack (NumPy + SciPy).

This is the sequel's own sound, separate from the inherited Chip Savage
generator: shakuhachi and koto for the ninja hero, taiko drums, a distorted
"Malodor" synth bass, and filtered-noise "stink swells".

Two leitmotifs are shared by every track:
  * HERO_THEME   - a rising, open D-minor call answered by a resolving phrase.
  * MALODOR_RIFF - a syncopated bass swagger built on the flat second (Eb)
                   and tritone (Ab) against D.

Output is 44.1 kHz, 16-bit stereo WAV, rendered circularly so reverb tails
and ringing notes wrap into the start of the loop with no click. Run from the
repository root:

    python scripts/generate_sequel_soundtrack.py
"""

from __future__ import annotations

import argparse
import shutil
import subprocess
import wave
from pathlib import Path

import numpy as np
from scipy import signal

SR = 44100
ROOT = Path(__file__).resolve().parents[1]
MUSIC_DIR = ROOT / "assets" / "audio" / "music"
RNG = np.random.default_rng(2)

# (onset beat, length in beats, MIDI note) per bar; D minor, played in octave 5.
HERO_THEME = (
    ((0, 0.5, 69), (0.5, 0.5, 74), (1, 0.5, 76), (1.5, 2.5, 77)),
    ((0, 0.75, 76), (0.75, 0.75, 74), (1.5, 0.5, 72), (2, 2, 74)),
    ((0, 0.5, 69), (0.5, 0.5, 74), (1, 0.5, 76), (1.5, 1, 77), (2.5, 0.5, 79), (3, 1, 81)),
    ((0, 1.5, 79), (1.5, 0.5, 77), (2, 2, 76)),
    ((0, 0.5, 81), (0.5, 0.5, 79), (1, 0.5, 77), (1.5, 1.5, 81), (3, 1, 84)),
    ((0, 1.5, 81), (1.5, 0.5, 79), (2, 1, 77), (3, 1, 76)),
    ((0, 0.5, 74), (0.5, 0.5, 76), (1, 1, 77), (2, 0.5, 76), (2.5, 0.5, 72), (3, 1, 74)),
    ((0, 3, 74),),
)
HERO_CHORDS = ("Dm", "Bb", "F", "C", "Dm", "Bb", "Gm", "A")

# Malodor's bass swagger as (onset, length, semitones above the bar's root).
MALODOR_RIFF = (
    ((0, 0.7, 0), (0.75, 0.2, 0), (1, 0.45, 12), (1.5, 0.45, 1),
     (2, 0.7, 0), (2.75, 0.2, 6), (3, 0.45, 5), (3.5, 0.45, 3)),
    ((0, 0.7, 1), (0.75, 0.2, 1), (1, 0.45, 13), (1.5, 0.45, 0),
     (2, 0.95, 6), (3, 0.45, 5), (3.5, 0.45, 1)),
)
ROOT_GROOVE = ((0, 0.7, 0), (0.75, 0.2, 0), (1, 0.45, 12), (2, 0.7, 0),
               (2.75, 0.2, 7), (3, 0.45, 10), (3.5, 0.45, 12))
# Malodor's sung line (villain lead), D minor with Eb/Ab colour.
MALODOR_THEME = (
    ((0, 1, 62), (1, 0.5, 65), (1.5, 0.5, 63), (2, 1, 62)),
    ((0, 2, 68), (2, 1, 67), (3, 1, 63)),
    ((0, 1, 62), (1, 0.5, 65), (1.5, 0.5, 63), (2, 0.5, 62), (2.5, 0.5, 60), (3, 1, 62)),
    ((0, 1.5, 63), (1.5, 0.5, 62), (2, 2, 57)),
)
CHORDS = {
    "Dm": (50, (0, 3, 7)), "Eb": (51, (0, 4, 7)), "Bb": (46, (0, 4, 7)),
    "F": (53, (0, 4, 7)), "C": (48, (0, 4, 7)), "Gm": (43, (0, 3, 7)),
    "A": (45, (0, 4, 7)), "Am": (45, (0, 3, 7)),
}


def hz(note: float) -> float:
    return 440.0 * 2.0 ** ((note - 69.0) / 12.0)


def times(seconds: float) -> np.ndarray:
    return np.arange(int(seconds * SR)) / SR


def adsr(n: int, attack: float, release: float, hold: float) -> np.ndarray:
    """Linear attack, sustain until `hold` seconds, then exponential release."""
    t = np.arange(n) / SR
    env = np.minimum(1.0, t / max(attack, 1e-4))
    tail = t > hold
    env[tail] *= np.exp(-(t[tail] - hold) / max(release, 1e-4))
    return env


def lowpass(x: np.ndarray, cutoff: float, order: int = 2) -> np.ndarray:
    return signal.sosfilt(signal.butter(order, cutoff, "low", fs=SR, output="sos"), x)


def bandpass(x: np.ndarray, low: float, high: float, order: int = 2) -> np.ndarray:
    return signal.sosfilt(signal.butter(order, (low, high), "band", fs=SR, output="sos"), x)


def saw(phase: np.ndarray) -> np.ndarray:
    return 2.0 * ((phase / (2 * np.pi)) % 1.0) - 1.0


# --- Instruments -------------------------------------------------------------

def shakuhachi(note: float, dur: float) -> np.ndarray:
    """Breathy bamboo flute: pitch scoop, delayed vibrato and air noise."""
    t = times(dur + 0.35)
    bend = -0.6 * np.exp(-t / 0.035)
    vibrato = 0.18 * np.sin(2 * np.pi * 5.3 * t) * np.clip((t - 0.25) / 0.35, 0, 1)
    phase = 2 * np.pi * np.cumsum(hz(note + bend + vibrato)) / SR
    tone = np.sin(phase) + 0.16 * np.sin(2 * phase) + 0.07 * np.sin(3 * phase)
    f = hz(note)
    air = bandpass(RNG.standard_normal(len(t)), f * 0.9, min(f * 4.0, 16000))
    air *= 0.10 + 0.35 * np.exp(-t / 0.06)
    return (tone + air) * adsr(len(t), 0.05, 0.12, dur)


def koto(note: float, dur: float) -> np.ndarray:
    """Plucked silk string: bright, slightly inharmonic, fast-decaying partials."""
    t = times(min(dur, 1.2) + 1.0)
    f = hz(note)
    out = np.zeros_like(t)
    for k in range(1, 9):
        partial = f * k * (1 + 0.0004 * k * k)
        if partial > 15000:
            break
        out += np.sin(2 * np.pi * partial * t) * np.exp(-t * (2.2 + 1.6 * k)) / k ** 1.1
    out += 0.25 * lowpass(RNG.standard_normal(len(t)), 5000) * np.exp(-t / 0.004)
    return out * adsr(len(t), 0.002, 0.15, min(dur, 1.2) + 0.6)


def growl(note: float, dur: float, bright: float = 900.0, wah: float = 6.0) -> np.ndarray:
    """Malodor's voice: detuned saws, tube-style clipping and an LFO wah."""
    t = times(dur + 0.12)
    slide = -1.0 * np.exp(-t / 0.025)
    out = np.zeros_like(t)
    for cents in (-8, 0, 7):
        phase = 2 * np.pi * np.cumsum(hz(note + slide + cents / 100)) / SR
        out += saw(phase)
    out += 1.2 * np.sin(2 * np.pi * np.cumsum(hz(note - 12 + slide)) / SR)
    out = np.tanh(1.8 * out)
    lfo = 0.5 + 0.5 * np.sin(2 * np.pi * wah * t - np.pi / 2)
    out = lowpass(out, bright * 0.45, 4) * (1 - lfo) + lowpass(out, bright * 1.9, 4) * lfo
    return out * adsr(len(t), 0.006, 0.06, dur)


def pad(chord: str, dur: float) -> np.ndarray:
    root, intervals = CHORDS[chord]
    t = times(dur + 1.2)
    out = np.zeros_like(t)
    for interval in intervals + (12,):
        for cents in (-6, 6):
            out += saw(2 * np.pi * hz(root + 12 + interval + cents / 100) * t)
    return lowpass(out, 1400, 2) * adsr(len(t), 0.7, 0.55, dur)


def taiko(big: bool = True) -> np.ndarray:
    t = times(1.3 if big else 0.4)
    if big:
        f = 52 + 75 * np.exp(-t / 0.035)
        body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.32)
        skin = lowpass(RNG.standard_normal(len(t)), 420) * np.exp(-t / 0.045) * 0.9
        return body + skin
    rim = bandpass(RNG.standard_normal(len(t)), 1800, 5200) * np.exp(-t / 0.018)
    return rim + 0.4 * np.sin(2 * np.pi * 820 * t) * np.exp(-t / 0.03)


def clap() -> np.ndarray:
    t = times(0.35)
    noise = bandpass(RNG.standard_normal(len(t)), 900, 4200)
    bursts = sum(np.exp(-np.maximum(t - d, 0) / 0.006) * (t >= d) for d in (0, 0.011, 0.022))
    return noise * (0.6 * bursts + np.exp(-t / 0.11)) + 0.5 * np.sin(2 * np.pi * 190 * t) * np.exp(-t / 0.05)


def hat(open_: bool = False) -> np.ndarray:
    t = times(0.3 if open_ else 0.06)
    noise = signal.sosfilt(signal.butter(2, 7000, "high", fs=SR, output="sos"), RNG.standard_normal(len(t)))
    return noise * np.exp(-t / (0.09 if open_ else 0.018))


def stink_swell(dur: float) -> np.ndarray:
    """A rising, wobbling cloud of filtered noise with a sour low 'brrr'."""
    t = times(dur)
    noise = RNG.standard_normal(len(t))
    out = np.zeros_like(t)
    centers = np.geomspace(250, 3200, 7)
    for i, c in enumerate(centers):
        when = (i + 0.5) / len(centers) * dur
        band = bandpass(noise, c * 0.8, c * 1.25)
        out += band * np.exp(-((t - when) / (dur * 0.22)) ** 2)
    out *= 0.6 + 0.4 * np.sin(2 * np.pi * 7.5 * t)
    brrr = np.tanh(3 * saw(2 * np.pi * np.cumsum(62 + 10 * t / dur + 4 * np.sin(2 * np.pi * 9 * t)) / SR))
    out += 0.35 * lowpass(brrr, 500) * (t / dur) ** 2
    return out * np.minimum(1, (t / dur) * 1.4) * np.minimum(1, (dur - t) / 0.05)


# --- Mixer -------------------------------------------------------------------

class Mix:
    """Stereo bus with a reverb send; the final render wraps around the loop."""

    def __init__(self, seconds: float):
        self.length = int(seconds * SR)
        size = self.length + 6 * SR
        self.dry = np.zeros((2, size))
        self.send = np.zeros(size)

    def add(self, sound: np.ndarray, at: float, gain: float, pan: float = 0.0, verb: float = 0.15) -> None:
        start = int(at * SR)
        end = min(start + len(sound), self.dry.shape[1])
        sound = sound[: end - start] * gain
        angle = (pan + 1) * np.pi / 4
        self.dry[0, start:end] += sound * np.cos(angle)
        self.dry[1, start:end] += sound * np.sin(angle)
        self.send[start:end] += sound * verb

    def render(self, peak: float) -> np.ndarray:
        t = times(2.6)
        wet = []
        for seed in (11, 12):
            ir = np.random.default_rng(seed).standard_normal(len(t)) * np.exp(-t / 0.55)
            ir = lowpass(ir, 5200) / np.sqrt(np.sum(ir ** 2))
            wet.append(signal.fftconvolve(self.send, ir)[: self.dry.shape[1]])
        full = self.dry + np.array(wet) * 0.9
        looped = np.zeros((2, self.length))
        for offset in range(0, full.shape[1], self.length):
            chunk = full[:, offset: offset + self.length]
            looped[:, : chunk.shape[1]] += chunk
        looped = np.tanh(looped / np.max(np.abs(looped)) * 1.25)
        return looped / np.max(np.abs(looped)) * peak


def play_line(mix: Mix, bars, first_bar: int, bar_len: float, beat: float, voice, gain: float,
              pan: float, transpose: int = 0, verb: float = 0.2) -> None:
    for i, notes in enumerate(bars):
        for onset, length, note in notes:
            mix.add(voice(note + transpose, length * beat), (first_bar + i) * bar_len + onset * beat,
                    gain, pan, verb)


# --- Tracks ------------------------------------------------------------------

def compose_menu() -> np.ndarray:
    """32-bar loop: hero intro, Malodor arrives, showdown, smoky breakdown."""
    bpm = 100
    beat = 60.0 / bpm
    bar = 4 * beat
    mix = Mix(32 * bar)

    sections = {
        "hero": HERO_CHORDS,
        "malodor": ("Dm", "Eb", "Dm", "Eb", "Dm", "Eb", "Bb", "A"),
        "showdown": HERO_CHORDS,
        "breakdown": ("Dm", "Eb", "Dm", "Eb", "Bb", "C", "Gm", "A"),
    }
    chords = [c for name in ("hero", "malodor", "showdown", "breakdown") for c in sections[name]]

    for i, chord in enumerate(chords):
        start = i * bar
        root, intervals = CHORDS[chord]
        section = i // 8
        mix.add(pad(chord, bar), start, 0.020 if section != 2 else 0.026, 0.0, 0.35)

        # Koto ostinato in eighths (sparser in the breakdown).
        steps = (0, 7, 12, 7, 0, 7, 12 + intervals[1], 12)
        for step, interval in enumerate(steps):
            if section == 3 and step % 2:
                continue
            accent = 1.0 if step in (0, 4) else 0.75
            mix.add(koto(root + 12 + interval, beat / 2), start + step * beat / 2,
                    0.11 * accent * (0.7 if section == 1 else 1.0), 0.35 if step % 2 else -0.3, 0.25)

        # Bass: Malodor's riff on D/Eb bars once he has arrived, a root groove elsewhere.
        if section in (1, 2):
            if chord in ("Dm", "Eb"):
                riff, base = MALODOR_RIFF[chord == "Eb"], 38
            elif section == 1:
                riff, base = MALODOR_RIFF[0], root - 12
            else:
                riff, base = ROOT_GROOVE, root - 12
            for onset, length, interval in riff:
                mix.add(growl(base + interval, length * beat), start + onset * beat, 0.11, 0.0, 0.04)
        elif section == 3 and i % 2 == 0:
            mix.add(growl(root - 12, 1.8 * beat, bright=500, wah=1.5), start, 0.08, 0.0, 0.1)

        # Drums.
        if section == 0:
            mix.add(taiko(), start, 0.32, -0.1, 0.2)
            if i % 4 == 3:
                for d in (2.5, 3.0, 3.5):
                    mix.add(taiko(), start + d * beat, 0.18 + 0.05 * (d - 2.5), 0.1, 0.2)
        elif section in (1, 2):
            for d, g in ((0, 0.42), (1.5, 0.22), (2, 0.34)):
                mix.add(taiko(), start + d * beat, g, -0.1, 0.18)
            for d in (1, 3):
                mix.add(clap(), start + d * beat, 0.09, 0.05, 0.3)
            for e in range(8):
                mix.add(hat(open_=e == 7), start + e * beat / 2, 0.035 if e % 2 else 0.05, 0.4, 0.05)
            mix.add(taiko(big=False), start + 3.75 * beat, 0.09, -0.4, 0.1)
            if i in (15, 23):
                for s in range(8):
                    mix.add(taiko(), start + (2 + s / 4) * beat, 0.14 + 0.03 * s, 0.0, 0.2)
        else:
            mix.add(taiko(), start, 0.26 if i < 30 else 0.18, -0.1, 0.3)

    # Melodies: hero theme twice, Malodor's line, then the hero echoing in the smoke.
    play_line(mix, HERO_THEME, 0, bar, beat, shakuhachi, 0.13, -0.15, verb=0.3)
    play_line(mix, MALODOR_THEME * 2, 8, bar, beat, growl, 0.075, 0.15, verb=0.12)
    play_line(mix, HERO_THEME, 16, bar, beat, shakuhachi, 0.15, -0.15, verb=0.3)
    play_line(mix, HERO_THEME, 16, bar, beat, koto, 0.05, 0.45, transpose=12, verb=0.3)
    play_line(mix, HERO_THEME[:2], 26, bar, beat, shakuhachi, 0.08, -0.4, verb=0.5)
    play_line(mix, MALODOR_THEME[:2], 24, bar, beat, koto, 0.07, 0.4, transpose=-12, verb=0.4)

    # Stink swells mark each of Malodor's entrances and the return to the top.
    for at_bar, length in ((7, 1.0), (15, 1.0), (30, 2.0)):
        mix.add(stink_swell(length * bar), at_bar * bar, 0.055, 0.0, 0.4)

    return mix.render(peak=0.60)


TRACKS = {"menu_theme": compose_menu}


def write_wav(name: str, stereo: np.ndarray) -> Path:
    path = MUSIC_DIR / f"{name}.wav"
    pcm = (np.clip(stereo.T, -1, 1) * 32767).astype("<i2")
    with wave.open(str(path), "wb") as out:
        out.setnchannels(2)
        out.setsampwidth(2)
        out.setframerate(SR)
        out.writeframes(pcm.tobytes())
    return path


def encode_ogg(wav_path: Path) -> bool:
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        return False
    result = subprocess.run(
        [ffmpeg, "-y", "-loglevel", "error", "-i", str(wav_path), "-c:a", "libvorbis", "-q:a", "5",
         str(wav_path.with_suffix(".ogg"))],
        check=False, capture_output=True, text=True,
    )
    return result.returncode == 0


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate the Skunked 2 soundtrack.")
    parser.add_argument("tracks", nargs="*", help=f"tracks to render: {', '.join(TRACKS)} (default: all)")
    parser.add_argument("--no-ogg", action="store_true", help="write WAV only")
    args = parser.parse_args()
    unknown = set(args.tracks) - set(TRACKS)
    if unknown:
        parser.error(f"unknown track(s): {', '.join(sorted(unknown))}")
    for name in args.tracks or TRACKS:
        audio = TRACKS[name]()
        path = write_wav(name, audio)
        ogg = not args.no_ogg and encode_ogg(path)
        rms = float(np.sqrt(np.mean(audio ** 2)))
        print(f"{name}: {audio.shape[1] / SR:.1f}s stereo, peak {np.max(np.abs(audio)):.2f}, "
              f"RMS {rms:.3f}" + (" + OGG" if ogg else ""))


if __name__ == "__main__":
    main()
