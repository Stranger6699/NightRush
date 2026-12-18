"""Run once to refresh the music assets. The game never imports Python."""
import argparse
from pathlib import Path
import numpy as np
import pyloudnorm as pyln
import soundfile as sf
from arrangement import TITLES, CHORDS, HOOKS, ANSWERS, SECTIONS, CYCLES, TEMPOS
from synth import SR, TAU, lp, hp, bp, fade, attack, seconds, space, synth, drum


class Master:
    def __init__(self, song, count=0):
        self.song = song
        self.rng = np.random.default_rng(7919 + song)
        self.tick = 60.0 / TEMPOS[song] / 4
        self.bars = count or len(SECTIONS[song]) * 8
        self.size = round(SR * self.tick * 16 * self.bars)
        self.kit = np.zeros((2, self.size), np.float32)
        self.air = np.zeros_like(self.kit)
        self.music = np.zeros_like(self.kit)
        self.bass = np.zeros_like(self.kit)
        self.duck = np.zeros(self.size, np.float32)

    def add(self, track, sound, step, volume, pan=0):
        size = sound.shape[-1]
        start = round(step * self.tick * SR) % self.size
        level = np.array([[min(1, 1 - pan)], [min(1, 1 + pan)]], np.float32) * volume
        data = np.asarray(sound, np.float32) * level
        end = min(size, self.size - start)
        track[:, start:start + end] += data[:, :end]
        if end < size:
            track[:, :size - end] += data[:, end:]

    def beat(self, step, voice, volume, pan=0, variant=0):
        sound = drum(voice, self.song, variant)
        if voice == 'kick':
            start = round(step * SR * self.tick) % self.size
            t = seconds(self.tick * 2.1)
            k = (1 - (1 - np.exp(-18 * t)) ** 2) * .66 + .29 * np.exp(-26 * t)
            end = min(len(k), self.size - start)
            self.duck[start:start + end] += k[:end]
            if end < len(k):
                self.duck[:len(k) - end] += k[end:]
        self.add(self.kit, sound, step, volume, pan)
        if voice in ('clap', 'snare', 'rim', 'tom'):
            self.add(self.air, sound, step, volume * [.69, .42, .66][self.song], pan)

    def play(self, step, voice, note, duration, volume, pan=0, delay=0, space_send=0.41):
        sound = synth(voice, note, round(duration * self.tick, 4), self.song)
        dry = self.bass if voice in ('sub', 'acid', 'slide') else self.music
        self.add(dry, sound, step, volume, pan)
        if dry is self.music:
            self.add(self.air, sound, step, volume * space_send, pan)
        if delay:
            for t, v, side in [(3, .53, -.65), (6, .37, .68), (9, .23, -.48), (12, .15, .48)]:
                self.add(self.music, sound, step + t, volume * delay * v, side)

    def drums(self, bar, part, k):
        song = self.song
        start = bar * 16
        if part == 'break' and k < 4:
            if k == 0:
                self.beat(start, 'kick', .59)
            if k > 1:
                self.beat(start + 12, 'rim', .105, -.3)
            return
        if song == 0:
            kicks = ([0, 4, 8, 12], [0, 4, 8, 12, 15], [0, 4, 8, 11, 12], [0, 4, 8, 12])[k % 4]
            snares = [4, 12]
        elif song == 1:
            kicks = ([0, 3, 9, 10.5], [0, 7, 10], [0, 3, 8, 10], [0, 6, 10, 14])[k % 4]
            snares = [4, 12]
        else:
            kicks = ([0, 6, 10], [0, 3, 6, 10.5, 14], [0, 7, 10], [0, 3, 6, 9, 14])[k % 4]
            snares = [4, 12]
        soft = part == 'intro' and k < 4
        if part == 'break':
            kicks, snares = [0, 10], [8]
        if part in ('climb', 'bridge') and k > 5:
            kicks = [0, 4] if k == 7 else [0, 4, 8]
        if k == 7 and song != 2 and part != 'final':
            kicks = [n for n in kicks if n < 12]
        for i in kicks:
            level = .774 if i % 4 == 0 else .64
            self.beat(start + i, 'kick', level * (.9 if soft else 1))
        for i in snares:
            self.beat(start + i, 'snare', [.414, .49, .366][song] if not soft else .313, 0, k % 3)
            if not soft:
                self.beat(start + i + .039, 'clap', [.261, .318, .251][song], .15 if i == 12 else -.15, k % 3)
        if k % 2 and not soft:
            self.beat(start + 5.94, 'snare', .092, -.29, 1)
            self.beat(start + (11.13 if song == 1 else 14.95), 'rim', .091, .33)
        swing = [.018, .046, .137][song]
        for i in range(16):
            if i % 2 and (soft or part == 'break' or k % 2 == 0 or self.rng.random() < .35):
                continue
            step = start + i + swing * (i % 2) + self.rng.normal() * .013
            v = .129 if i % 2 == 0 else .077
            v *= .88 + .18 * self.rng.random()
            if i % 4 == 2 and not soft and song == 0:
                self.beat(step, 'open', v * 1.18, -.18, i % 3)
            elif i in (6, 14) and not soft:
                self.beat(step, 'open', v * 1.3, .17, k % 3)
            else:
                self.beat(step, 'hat', v * (1.18 if i % 4 == 0 else 1), -.18 + .25 * (i % 2), i % 3)
            if (i % 2 and song != 1 or song == 1 and k > 3) and not soft:
                self.beat(step + .07, 'shake', v * .49, .4, k % 3)
        if part == 'break' or part in ('bridge', 'climb') and k >= 5:
            n = [4, 6, 10, 18][k % 4]
            for j in range(n):
                self.beat(start + j * 16 / n, 'snare', .071 + .235 * ((k % 4) + j / n) / 4)
        elif k % 4 == 3:
            for j, step in enumerate((11, 13.11, 14, 15)):
                self.beat(start + step, 'tom', .181 + j * .032, -.42 + j * .27, j)
        if k == 0 and part not in ('answer', 'break'):
            self.beat(start, 'crash', .195)

    def rhythm(self, bar, part, k, chord):
        song, start = self.song, bar * 16
        root, a, b, c, d = chord
        soft = part == 'intro' and k < 4
        muted = part == 'break' and k < 6
        if muted:
            if k >= 3:
                self.play(start, 'sub', root, 11, .16)
        elif song == 0:
            for i in range(8):
                octave = 12 if i in (3, 7) else 0
                pitch = root + octave
                if i == 6 and k % 2 == 1:
                    pitch += 7
                v = .246 if octave else .318
                self.play(start + i * 2, 'sub', pitch, 1.74 if i % 2 == 0 else 1.41, v * 1.12)
        elif song == 1:
            shape = [
                [(0, 0, 2.61), (3, 0, 3.14), (7, 12, .88), (8, 0, 1.42), (10, 7, 1.6), (12, 0, 3.14)],
                [(0, 0, 2.6), (3, 12, .86), (4, 0, 2.8), (7, 7, 1.8), (10, 0, 2.51), (13, 12, 1.87)],
                [(0, 0, 5.6), (6, 0, .84), (7, 0, 1.3), (9, 12, .89), (10, 0, 3.83), (14, 7, 1.52)],
                [(0, 0, 2.55), (3, 0, .76), (4, 0, 2.12), (7, 12, .83), (8, 7, 1.78), (10, 0, 3.92)]
            ]
            for offset, interval, length in shape[k % 4]:
                self.play(start + offset, 'acid' if not soft else 'sub', root + interval, length,
                          .319 if interval == 0 else .251)
        else:
            shape = [(0, 0, 5.1), (5.98, 12, 1.21), (8, 0, 3.6), (12, 7, 1.6), (14, 0, 1.36)]
            if k % 2:
                shape = [(0, 0, 2.74), (3.11, 7, 1.42), (6, 0, 3.48), (10.53, 0, 2.1), (14, 12, 1.45)]
            for offset, interval, length in shape:
                voice = 'slide' if offset == 0 else 'sub'
                self.play(start + offset, voice, root + interval, length, .333 if interval == 0 else .245)

        pad_level = .111 + .012 * muted - .028 * (song == 1)
        for j, note in enumerate(chord[1:]):
            if song != 1 or muted or k % 2 == 0:
                self.play(start + j * .026, 'pad', note, 15.54, pad_level, (j - 1.5) * .18)
            if song == 2 or part in ('break', 'bridge'):
                self.play(start + j * .044, 'keys', note, 8.64, .133 if j < 3 else .096, (j - 1) * .16, .19)
            if song == 1 and not muted:
                for at, length in [(0, 1.47), (6, .93), (10, 1.53), (14, .91)]:
                    self.play(start + at, 'stab', note, length, .093, -.21 + .13 * j)
            if song == 2:
                self.play(start + 10.18 + j * .041, 'keys', note, 2.25, .082, .1 - j * .1, .25)
        if not muted and part not in ('intro', 'answer') and k % 4 != 3:
            pattern = [a, c, b, d, c, a + 12, b, c, d, b, c, a, d, c, b, c]
            for i in range(0, 16, 1 if song == 0 and not (k % 2) else 2):
                self.play(start + i, 'pluck', pattern[i] + (12 if song != 1 else 0),
                          .76, .085 if i % 2 else .112, .48 * np.sin(1.418 * i), .28)

    def lead(self, bar, part, k):
        song, start = self.song, bar * 16
        answer = part in ('answer', 'bridge') or part == 'final' and k < 4 and song != 1
        melody = ANSWERS[song][k] if answer else HOOKS[song][k]
        if part == 'drive' and k % 2 == 1:
            return
        if part == 'break' and k < 4:
            melody = melody[:2] if k % 2 == 0 else []
        for j, (at, pitch, length) in enumerate(melody):
            if part == 'break' or part == 'intro' and k < 4 or part == 'drive':
                voice = 'air'
                level = .211 if song != 1 else .19
                echo = .65
            else:
                voice = 'keys' if song == 2 and answer else 'lead'
                level = [.241, .261, .221][song]
                echo = .39
            if part == 'climb' and k < 4:
                self.play(start + at, 'pluck', pitch - 12, min(2, length), .196, -.12, .62)
                continue
            if part == 'climb' and k >= 6:
                continue
            if song == 2 and voice == 'lead':
                self.play(start + at + .047, 'air', pitch, length, .079, .25)
            if part == 'intro' and k >= 4:
                # Let the hook stand on its own when the chorus arrives.
                if j > 1 and k % 2 and song != 2:
                    continue
                if song == 0:
                    voice, pitch, level = 'pluck', pitch, .19
                if song == 1:
                    voice, pitch, level = 'stab', pitch - 12, .141
                if song == 2:
                    voice, pitch, level = 'keys', pitch - 12, .162
            level *= 1 if length >= 1.8 else .86
            self.play(start + at, voice, pitch, length, level, .029 * (-1) ** j, echo)
            if part in ('hook', 'final') and (bar >= 40 or song == 1) and length > 1.78:
                self.play(start + at + .058, 'lead', pitch - 12, length * .95, .093, -.18, .13)
            if part == 'break' and k in (1, 3, 5, 7):
                self.play(start + at + .092, 'keys', pitch - 12, length, .119, -.31, .37)

    def transition(self, bar, part):
        if part == 'break':
            return
        bars = 2 if part in ('hook', 'drive', 'final') else 1
        t = seconds(self.tick * 16 * bars)
        proportion = t / t[-1]
        noise = self.rng.normal(size=(2, len(t))).astype(np.float32)
        whoosh = bp(noise, 601, 5833) * (.22 + .78 * proportion ** 2)
        whoosh += lp(noise, 322) * .39
        sample = whoosh * proportion ** 2 * fade(t, .081)
        self.add(self.air, sample, (bar - bars) * 16, .11)
        self.add(self.music, sample, (bar - bars) * 16, .19)
        if part == 'hook':
            base = [40, 42, 45][self.song]
            n = 440 * 2 ** ((base - 69) / 12)
            wave = np.sin(TAU * n * (2.0 ** proportion - 1.0) * t[-1] / np.log(2))
            self.add(self.music, wave * proportion ** 2 * fade(t, .097), (bar - bars) * 16, .093)
        # A de-tuned impact bloom at the downbeat.
        tail = seconds(1.84)
        impact = (np.sin(TAU * (39.2 * tail + np.exp(-9.7 * tail))) * .52 +
                  lp(self.rng.normal(size=len(tail)), 546))
        self.add(self.music, impact * attack(tail, .0034) * np.exp(-tail * 3.49), bar * 16, .242)

    def sprint(self, bar, k, chord):
        # Three new counter-rhythms. Leave the downbeat to the kit and the
        # centre to the hook, with a different reply in the middle eight.
        start, reply = bar * 16, 8 <= bar < 16
        _, a, b, c, d = chord
        if self.song == 0:
            # A wide, galloping answer above the straight eighth-note bass.
            pattern = (c, d, b, a + 12, c, d) if reply else (a, c, b, c, d, b)
            for j, tick in enumerate((2, 3, 6, 10, 11, 14)):
                self.play(start + tick, 'stab', pattern[j], .87, .142, (-1)**j * .35, .16)
            if k % 2 == 0:
                self.beat(start + 15, 'open', .122, .33, k % 3)
        elif self.song == 1:
            # Broken sixteenths between the heavy snares, then half-time stabs.
            for j, tick in enumerate((1.07, 5.07, 7, 9.07, 11, 13.07, 15)):
                self.beat(start + tick, 'rim' if j % 3 == 0 else 'shake',
                          .114 if j % 2 else .154, .29 * (-1)**j, j % 3)
            for j, tick in enumerate((2, 7, 13) if reply else (3, 9, 11, 15)):
                self.play(start + tick, 'pluck', (b, a, c, d)[j] + 12, .8, .176, .26, .24)
        else:
            # A swung bell figure above the electric piano with a second kick.
            for j, tick in enumerate((1.14, 3.14, 6, 9.14, 11.14, 14)):
                pitch = (d, c, a, c, b, a)[j] if reply else (a, c, d, b, c, d)[j]
                self.play(start + tick, 'keys', pitch + 12, 1.34, .15, -.44 + j * .15, .35)
            if k % 2 == 0:
                self.beat(start + 14, 'kick', .54)
        if k == 7:
            for j in range(6):
                self.beat(start + 13 + j * .5, 'snare', .062 + .028 * j, .39 - j * .14, j % 3)

    def render(self, finale=False):
        for i in range(self.bars):
            section, k = divmod(i, 8)
            if finale:
                section = (-2, SECTIONS[self.song].index('answer'), -1)[section]
            part = SECTIONS[self.song][section]
            chord = CHORDS[self.song][CYCLES[self.song][section][k]]
            self.drums(i, part, k)
            self.rhythm(i, part, k, chord)
            self.lead(i, part, k)
            if finale:
                self.sprint(i, k, chord)
            if k == 0:
                self.transition(i, part)
        synth.cache_clear()
        drum.cache_clear()
        wet = space(self.air, [1.7, 1.38, 2.35][self.song], self.rng, 1.3)
        self.music += wet * [.415, .317, .531][self.song]
        # Duck the low end harder than the harmonic stereo bus on each kick.
        self.music *= 1 - np.minimum(.57, self.duck * .61)
        self.bass *= 1 - np.minimum(.87, self.duck * .92)
        x = self.kit + self.bass * .938 + self.music
        x = hp(x, 27)
        x += hp(x, 3401) * .122
        x = np.tanh(x * 1.56)
        meter = pyln.Meter(SR)
        level = meter.integrated_loudness(x.T)
        x *= 10 ** ((-13.8 - level) / 20)
        # Above the knee, reduce inter-sample peak risk.
        tail = np.maximum(np.abs(x) - .64, 0)
        x += np.sign(x) * (.186 * np.tanh(tail / .186) - tail)
        # Remove DC discontinuity at the seam without attenuating the downbeat.
        n = 390
        x[:, :n] -= (x[:, :1] - x[:, -1:]) * np.linspace(1, 0, n)[None, :]
        return x.T


def render(song, bars=0, out=None, finale=False):
    title = TITLES[song] + ('-finale' if finale else '')
    print('Render', title, flush=True)
    result = Master(song, bars or (24 if finale else 0)).render(finale)
    out = out or Path(__file__).resolve().parent.parent / 'music'
    out.mkdir(exist_ok=True, parents=True)
    path = out / (title + '.ogg')
    # Chunk the encoder input so long takes fit Windows' default stack.
    with sf.SoundFile(path, mode='w', samplerate=SR, channels=2, format='OGG',
                      subtype='VORBIS', compression_level=.39) as audio:
        for i in range(0, len(result), 8192):
            audio.write(result[i:i + 8192])
    check, sample_rate = sf.read(path, dtype='float32')
    assert sample_rate == SR and check.shape == result.shape and np.all(np.isfinite(check))
    meter = pyln.Meter(SR)
    print(title, len(result) / SR, 's', round(meter.integrated_loudness(check), 2),
          'LUFS, peak', round(float(np.max(np.abs(check))), 3), 'size', path.stat().st_size, flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--song', type=int, choices=[0, 1, 2])
    parser.add_argument('--bars', type=int, default=0)
    parser.add_argument('--finale', action='store_true', help='Render the 24-bar final-lap loops')
    parser.add_argument('--output', type=Path)
    args = parser.parse_args()
    if args.bars and not args.output:
        parser.error('Choose a separate --output directory for previews')
    if args.finale and args.bars > 24:
        parser.error('The final-lap arrangement lasts 24 bars')
    for track in [0, 1, 2] if args.song is None else [args.song]:
        render(track, args.bars, args.output, args.finale)
