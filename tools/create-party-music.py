"""Synthesize two original, short looping cues; no downloaded music or packages."""
from array import array
from math import sin, pi, exp
from pathlib import Path
import wave

TARGET = Path(__file__).resolve().parents[1] / 'frontend' / 'src' / 'static' / 'audio'
TARGET.mkdir(parents=True, exist_ok=True)
RATE = 16000
BEAT = 0.4
LENGTH = 12.8

def compose(filename, notes, soft=False):
    data = [0.0] * round(RATE * LENGTH)
    for beat, note in enumerate(notes):
        if note is None:
            continue
        frequency = 440 * 2 ** ((note - 69) / 12)
        offset = round(beat * BEAT * RATE)
        duration = 1.5 if soft else 0.85
        for j in range(round(duration * RATE)):
            t = j / RATE
            envelope = min(1, t / 0.012) * exp(-t * (2.7 if soft else 5.2))
            fundamental = sin(2 * pi * frequency * t)
            overtone = 0.22 * sin(2 * pi * frequency * (2 if soft else 2.76) * t) * exp(-3 * t)
            data[(offset + j) % len(data)] += 0.19 * envelope * (fundamental + overtone)
    for chord, bass in enumerate([48, 53, 55, 48]):
        for step in (0, 4):
            offset = round((chord * 8 + step) * BEAT * RATE)
            frequency = 440 * 2 ** ((bass - 69) / 12)
            for j in range(round(2 * RATE)):
                t = j / RATE
                envelope = min(1, t / 0.04) * exp(-t * 2)
                data[(offset + j) % len(data)] += 0.07 * envelope * sin(2 * pi * frequency * t)
    pcm = array('h', [round(max(-0.85, min(0.85, sample)) * 32767) for sample in data])
    with wave.open(str(TARGET / filename), 'wb') as audio:
        audio.setnchannels(1); audio.setsampwidth(2); audio.setframerate(RATE); audio.writeframes(pcm.tobytes())
    print(filename, len(data) / RATE, 'seconds', (TARGET / filename).stat().st_size, 'bytes')

compose('winter-bells.wav', [76, None, 79, 77, 74, None, 72, 74, 77, None, 81, 79, 77, 76, 74, None,
                              74, 79, None, 83, 81, None, 79, 77, 76, None, 74, 72, 76, 74, 72, None])
compose('window-snow.wav', [72, None, 76, None, 79, None, 76, None, 69, None, 72, None, 77, None, 76, None,
                             71, None, 74, None, 79, None, 77, None, 76, None, 72, None, 67, None, 72, None], soft=True)
