"""Offline studio for the three NIGHTRUSH tracks. No sampled audio.

All voices are oscillators, filtered noise or short feedback delays. This source
is only needed to edit/re-render the score. Vite ships the finished Vorbis files.
"""
from functools import lru_cache
import numpy as np
from scipy import signal

SR = 44100
TAU = 2.0 * np.pi


def seconds(length):
    return np.arange(round(SR * length), dtype=np.float32) / SR


def tune(note):
    return 440.0 * 2.0 ** ((note - 69) / 12.0)


def lp(x, hz, order=2):
    return signal.sosfilt(signal.butter(order, hz, fs=SR, output='sos'), x).astype(np.float32)


def hp(x, hz, order=2):
    return signal.sosfilt(signal.butter(order, hz, 'highpass', fs=SR, output='sos'), x).astype(np.float32)


def bp(x, low, high):
    return hp(lp(x, high), low)


def norm(x):
    return x / max(1e-6, np.max(np.abs(x)))


def attack(t, length):
    return np.clip(t / length, 0, 1)


def fade(t, length):
    return np.clip((t[-1] - t) / length, 0, 1)


def stereo(a, b):
    return np.stack([a, b]).astype(np.float32)


def pitch_drop(t, low, high, rate):
    return TAU * (t * low + (high - low) / rate * (1 - np.exp(-t * rate)))


def ramp_sweep(x, low, high, f):
    """Blend consecutive lowpass bands on a continuous spectral envelope."""
    freqs = np.geomspace(low, high, 5)
    v = np.clip(f, 0, 1) * 4
    y = np.zeros_like(x)
    for i, hz in enumerate(freqs):
        y += lp(x, hz) * np.clip(1 - np.abs(v - i), 0, 1)
    return y


def saw(x, step):
    """PolyBLEP ramps to avoid folding energy from the saw discontinuity."""
    p = x - np.floor(x)
    left = np.clip(1 - p / step, 0, 1)
    right = np.clip(1 - (1 - p) / step, 0, 1)
    return 2 * p - 1 + left * left - right * right


@lru_cache(maxsize=92)
def drum(kind, song, variant=0):
    rand = np.random.default_rng(700 + song * 31 + variant)
    if kind == 'kick':
        t = seconds([.54, .39, .61][song])
        f = [45.8, 49.3, 46.3][song]
        env = attack(t, .00071) * np.exp(-t * [8.3, 11.1, 7.6][song]) * fade(t, .081)
        phase = pitch_drop(t, f, 167, 39.1) + (1 - np.exp(-490 * t)) * 6.31
        body = np.sin(phase) + .21 * np.sin(phase * 2.001 + .8) * np.exp(-16 * t)
        snap = bp(rand.standard_normal(t.size), 1450, 7900) * .19 * np.exp(-251 * t)
        if song == 1:
            body += .25 * np.sin(phase * 3.019) * np.exp(-23 * t)
            snap *= 1.49
        elif song == 2:
            snap *= .63
        return norm(hp(np.tanh(1.68 * body * env + snap), 25))
    if kind in ('snare', 'clap'):
        t = seconds([.56, .41, .54][song])
        f = [179, 206, 165][song] + variant * 1.25
        head = np.sin(pitch_drop(t, f, f * 1.9, 87)) * np.exp(-27 * t)
        head += .39 * np.sin(pitch_drop(t, f * 1.57, f * 1.83, 127)) * np.exp(-24 * t)
        fizz = rand.standard_normal((2, len(t)))
        wire = bp(fizz, 1500, 11300) * .31 * np.exp(-t * [13.1, 19.3, 11.4][song])
        slap = bp(fizz, 682, 2901) * .48
        env = sum((t > offset) * np.exp(-np.maximum(0, t - offset) * 135)
                  for offset in [0, .009, .016, .027])
        slap *= env + .38 * np.exp(-t * 14)
        body = (head * .78 + wire + slap * .38) if kind == 'snare' else slap * .76 + wire * .62
        if song == 1:
            body += bp(fizz[:, ::-1], 2811, 9761) * .53 * np.exp(-27 * t)
        if song == 2:
            body = lp(body, 6204)
        return norm(np.tanh(2.41 * body * attack(t, .0007)) * fade(t, .041))
    if kind in ('hat', 'open', 'crash', 'shake'):
        length = {'hat': .11, 'open': .41, 'crash': 2.25, 'shake': .146}[kind]
        t = seconds(length)
        noise = rand.standard_normal((2, t.size))
        freq = [2537, 3463, 4801, 5671, 7241, 8251, 9022, 12349]
        metal = np.zeros(len(t), np.float32)
        for f in freq:
            metal += np.sin(TAU * (f + variant * 7) * t + 1.8 * np.sin(TAU * 1717 * t)) * .072
        shine = bp(noise + metal, 5350 if kind != 'crash' else 3189, 15040)
        envelope = np.exp(-6.4 * t / length) * attack(t, .018 if kind == 'shake' else .0011)
        return norm(shine * envelope * fade(t, .025))
    if kind == 'rim':
        t = seconds(.22)
        harmonics = np.sin(TAU * (601 + variant * 23) * t) + np.sin(TAU * 1453 * t) * .68
        return norm(hp(harmonics * np.exp(-t * 52), 420) * attack(t, .00031))
    if kind == 'tom':
        t = seconds(.451)
        f = 76 * 2 ** ((3 - variant) / 4)
        tone = np.sin(pitch_drop(t, f, f * 1.78, 65))
        snap = lp(rand.standard_normal(t.size), 4762) * np.exp(-t * 171)
        return norm((tone + .39 * snap) * attack(t, .001) * np.exp(-13 * t) * fade(t, .025))
    raise ValueError(kind)


@lru_cache(maxsize=288)
def synth(kind, note, length, song):
    """Envelope lengths and detune are in physical units, independent of BPM."""
    rand = np.random.default_rng(1521 + note + song * 749)
    f = tune(note)
    if kind in ('sub', 'acid', 'slide'):
        t = seconds(length + .064)
        phase = f * t + .007 * np.sin(13.8 * t)
        phase += (.007 + .016 * (kind == 'slide')) * f * (1 - np.exp(-t * 16))
        a = np.sin(TAU * phase)
        b = np.sin(2 * TAU * phase + np.sin(TAU * phase * 3.0006) * .41)
        saws = saw(phase * 2.001, f * 2 / SR) + .56 * saw(phase * 1.986, f * 2 / SR)
        env = np.exp(-t * [9.4, 5.2, 12.4][song])
        if kind == 'acid':
            phase_b = np.sin(TAU * phase * 4.013)
            fm = np.sin(TAU * phase * 2 - phase_b * (1.36 + 2.42 * env))
            growl = np.tanh(2.72 * (fm * .68 + saws * .76 + b * .61))
            grit = ramp_sweep(growl, 389, 4280, env * .76 + .22 * np.sin(29 * t) ** 2)
            octave = np.sin(TAU * phase * 4.011 + 3.6 * np.sin(TAU * phase * 2.007))
            y = .86 * a + .54 * grit + .24 * b + .19 * octave
        else:
            grit = lp(saws, 350) + env * bp(saws, 354, 2040)
            y = .84 * a + .22 * b + .34 * grit
            if song == 0:
                y += .148 * bp(saws, 182, 1538) * (.78 + .22 * env)
        return np.tanh(1.5 * y) * attack(t, .0034) * fade(t, .068) ** 2 * (.81 + .19 * env)
    if kind == 'keys':
        t = seconds(length + .73)
        ph = TAU * f * t
        env = np.exp(-t * .97) * attack(t, .0028) * fade(t, .684) ** 2
        chime = np.sin(ph * 4.01) * np.exp(-5.3 * t)
        fm = np.sin(ph + chime * 1.71 + .38 * np.sin(2 * ph) * np.exp(-t * 3.9))
        upper = .28 * np.sin(ph * 2.001 + .061 * np.sin(17 * t)) * np.exp(-t * 2.4)
        a = np.tanh(fm + upper + .13 * chime) * env
        return stereo(a + np.sin(ph * 1.003) * env * .22, a + np.sin(ph * .997) * env * .22)

    release = {'pad': .78, 'lead': .193, 'pluck': .294, 'air': .49, 'stab': .128}[kind]
    t = seconds(length + release)
    is_pad = kind == 'pad'
    env = attack(t, .116 if is_pad else .017 if kind == 'lead' else .0046) * fade(t, release) ** 2
    vibrato = (1 - np.exp(-8 * t)) * np.sin(TAU * 5.26 * t)
    phase = f * t + (vibrato * (.026 if kind == 'lead' else .009))
    if kind == 'lead':
        phase += .72 * (np.exp(-t * 71) - 1) * np.clip(f / 580, .32, 1)
    voice = np.zeros((2, len(t)), dtype=np.float32)
    # Stereo unison still retains a centre voice for mono headphones.
    for cents, l, r in [(0, .93, .93), (6.2, .32, .76), (-6.91, .74, .25),
                        (13.33, .041, .48), (-14.02, .49, .052)]:
        detune = 2 ** (cents / 1200.)
        start = rand.random() if cents != 0 else .31
        wave = saw(phase * detune + start, f / SR)
        voice[0] += wave * l
        voice[1] += wave * r
    body = np.sin(phase * TAU)
    if is_pad:
        shimmer = np.sin(2 * phase * TAU + .193 * np.sin(4.1 * t))
        pad = voice * .52 + body * .36 + shimmer * .12
        y = lp(pad, 920 + 140 * song) + bp(pad, 1451, 5720) * (.31 + .13 * np.sin(3 * t))
        return hp(y, 133) * env * (.91 + .09 * np.sin(7.5 * t + note))
    if kind == 'lead':
        pulse = .45 * (saw(phase + .42 + .10 * np.sin(5.9 * t), f / SR) - saw(phase, f / SR))
        if song == 0:
            v = voice * .81 + .43 * pulse - .18 * body
            v += .29 * saw(phase * 2.011, 2 * f / SR)
        elif song == 1:
            edge = np.sin(phase * TAU * 3.006 + np.sin(phase * TAU * 5.01) * .72)
            v = voice * .61 + .69 * np.sin(TAU * phase + edge * (1.66 * np.exp(-5 * t) + .48))
            v += .36 * np.tanh(2.7 * pulse)
        else:
            v = voice * .53 + .47 * pulse + .74 * body
        y = lp(v, [2537, 2788, 1691][song])
        y += bp(v, 1700, 5760) * (.215 + .41 * np.exp(-t * 15))
        return np.tanh(hp(y, 148)) * env * (.68 + .32 * np.exp(-t * 7))
    if kind == 'air':
        x = np.sin(phase * TAU + np.sin(phase * TAU * 2.004) * np.exp(-t * 9.1))
        return (x * .57 + lp(voice, 2210) * .34) * env * np.exp(-t * 5.1)
    brightness = np.exp(-t * (15.6 if kind == 'pluck' else 8.39))
    wave = .83 * voice + .61 * body
    y = lp(wave, max(f * 1.15, 470)) + brightness * bp(wave, 511, 4540)
    if kind == 'stab':
        y = hp(np.tanh(1.81 * y), 140)
    return np.tanh(y) * env * np.exp(-t * (7.87 if kind == 'pluck' else 4.52))


def space(track, duration, rng, width):
    """Stereo early reflections and high-damped diffuse tails."""
    time = seconds(duration)
    noise = rng.standard_normal((2, len(time))).astype(np.float32)
    reflections = hp(lp(noise, 5900), 392)
    reflections *= np.exp(-6.7 * time / duration) * attack(time, .026)
    reflections /= np.sqrt(np.sum(reflections[0] ** 2)) * 1.15
    for ch in (0, 1):
        for k, delay in enumerate((.019, .031, .067, .122)):
            reflections[ch, round(SR * (delay + width * ch * .003))] += .27 / (k + 1)
    wet = signal.oaconvolve(track, reflections, axes=-1).astype(np.float32)
    wet[:, :len(time) - 1] += wet[:, track.shape[1]:]
    return wet[:, :track.shape[1]]
