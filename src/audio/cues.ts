import { clamp, randomSource } from '../game/math'
import type { Trigger } from '../game/vehicle'
import { filter, gain, Mixer, type UIAction } from './graph'
import { engines } from './powertrain'

// The three scores are in E, F# and A minor.
const transpose = [0, 2, 5]

// Only the third chime crosses the stereo field. At the line the radio
// resolves the unfinished phrase, instead of playing the first two again.
const blueSign = [76, 79, 83] as const
export function dreamPhrase(stage: number, song: number) {
  const notes = stage === 4 ? blueSign.slice(2) : stage === 3 ? blueSign.slice(0, 2) : blueSign
  return notes.map((note, i) => ({
    hz: 440 * 2 ** ((note + transpose[song] - 69) / 12),
    after: i * 0.18,
    behindGlass: stage === 2 && i === 2,
    length: stage === 4 ? 1.48 : 0.67,
  }))
}

export class Cues {
  song = 0
  private readonly random = randomSource(7439)
  private readonly last = new Map<string, number>()
  private pitch = 1

  constructor(private readonly mixer: Mixer) {}

  private allow(id: string, gap: number) {
    const t = this.mixer.ctx.currentTime
    if (t - (this.last.get(id) ?? -1) < gap) return false
    this.last.set(id, t)
    return true
  }

  private pulse(
    hz: number,
    end: number,
    length: number,
    volume: number,
    after = 0,
    type: OscillatorType = 'sine',
    ramp = 0.004,
    hold = 0,
    out: AudioNode = this.mixer.effects
  ) {
    const { ctx } = this.mixer
    const t = ctx.currentTime + after
    const env = gain(ctx, out, 0)
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(volume, t + ramp)
    if (hold) env.gain.linearRampToValueAtTime(volume * 0.83, t + ramp + hold)
    env.gain.exponentialRampToValueAtTime(0.00001, t + length)
    const note = ctx.createOscillator()
    note.type = type
    note.frequency.setValueAtTime(hz * this.pitch, t)
    note.frequency.exponentialRampToValueAtTime(end * this.pitch, t + length * 0.68)
    note.connect(env)
    note.start(t)
    note.stop(t + length + 0.003)
  }

  private burst(start: number, end: number, length: number, volume: number, after = 0, q = 0.9, pan = 0) {
    const { ctx, effects, white } = this.mixer
    const t = ctx.currentTime + after
    const stereo = ctx.createStereoPanner()
    stereo.pan.value = pan
    stereo.connect(effects)
    const env = gain(ctx, stereo, 0)
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(volume, t + 0.005)
    env.gain.exponentialRampToValueAtTime(0.00001, t + length)
    const band = filter(ctx, env, 'bandpass', start, q)
    band.frequency.setValueAtTime(start, t)
    band.frequency.exponentialRampToValueAtTime(end, t + length * 0.62)
    const src = ctx.createBufferSource()
    src.buffer = white
    src.connect(band)
    src.start(t, this.random() * 0.3)
    src.stop(t + length)
  }

  private chord(notes: number[], gain: number, interval: number, delayed = 0) {
    notes.forEach((note, i) => {
      const hz = 440 * 2 ** ((note + transpose[this.song] - 69) / 12)
      this.pulse(hz * 1.006, hz, 0.58, gain, delayed + interval * i, 'triangle', 0.011)
      this.pulse(hz * 2.012, hz * 2, 0.24, gain * 0.22, delayed + interval * i + 0.004)
    })
  }

  private radio(stage: number) {
    const { ctx, effects } = this.mixer
    for (const { hz, after, behindGlass, length } of dreamPhrase(stage, this.song)) {
      let out: AudioNode = effects
      if (behindGlass) {
        const side = ctx.createStereoPanner()
        side.pan.value = -0.82
        side.connect(effects)
        out = filter(ctx, side, 'lowpass', hz * 1.12, 1.13)
      }
      const level = stage === 4 ? 0.215 : 0.17
      this.pulse(hz * 1.003, hz, length, level, after, 'sine', 0.009, 0.054, out)
      this.pulse(hz * 2.005, hz * 2, length * 0.55, level * 0.27, after, 'sine', 0.004, 0, out)
      if (stage === 4) this.pulse(hz / 2, hz / 2, length, 0.108, 0.018, 'triangle', 0.08)
    }
  }

  ui(action: UIAction) {
    if (!this.allow(action, action === 'move' ? 0.05 : 0.085)) return
    this.pitch = 1
    if (action === 'move') {
      this.burst(3240, 1530, 0.057, 0.132)
      this.pulse(880, 426, 0.078, 0.088)
    } else if (action === 'back') {
      this.pulse(593, 287, 0.22, 0.142, 0, 'triangle')
      this.burst(800, 240, 0.15, 0.196)
    } else if (action === 'change') {
      this.pulse(103, 67, 0.265, 0.171)
      this.burst(901, 2801, 0.177, 0.157)
      this.chord([69, 76], 0.091, 0.039)
    } else if (action === 'select') {
      this.burst(1400, 830, 0.141, 0.156)
      this.pulse(195, 92, 0.157, 0.137)
      this.chord([74, 81], 0.117, 0.051)
    } else {
      this.pulse(118, 43, 0.71, 0.263)
      this.burst(411, 3291, 0.82, 0.396)
      this.chord([57, 64, 69, 76], 0.132, 0.057)
    }
  }

  countdown(value: number) {
    this.pitch = 1
    if (value > 0 && value < 1) {
      // Short pickup at the amber light. Leave space for the green downbeat.
      this.pulse(740, 880, 0.127, 0.139, 0, 'triangle', 0.003, 0.021)
      this.burst(3340, 1850, 0.068, 0.138)
      return
    }
    const go = value === 0
    this.burst(2797, 832, 0.163, 0.16)
    this.pulse(go ? 138 : 103, 47, 0.228, 0.18)
    const f = (go ? 987.77 : 493.88) * 2 ** (transpose[this.song] / 12)
    this.pulse(f, f, go ? 0.71 : 0.38, 0.217, 0, 'triangle', 0.004, go ? 0.085 : 0.044)
    this.pulse(f * 1.5, f * 1.5, 0.374, 0.066)
    if (go) {
      this.burst(490, 4688, 0.84, 0.267)
      this.pulse(f * 2, f * 2, 0.38, 0.034, 0.135)
    }
  }

  event(name: Trigger, value = 1, model = 0, side = 0) {
    if (!this.allow(name, name === 'shift' ? 0.115 : name === 'draft' ? 0.6 : 0.171)) return
    this.pitch = 1
    switch (name) {
      case 'rift':
        // Symmetric rush, then a short glassy fifth. Keep the centre free
        // for the co-driver and leave the engine running through the cut.
        this.burst(3700, 315, 0.32, 0.29, 0, 1.2, -0.78)
        this.burst(2900, 285, 0.36, 0.29, 0.012, 1.2, 0.78)
        this.pulse(124, 45, 0.36, 0.18, 0, 'sine', 0.016)
        this.chord([76, 83], 0.063, 0.048, 0.054)
        break
      case 'dreamRadio':
        this.radio(value)
        break
      case 'dreamFall':
        this.burst(4100, 148, 0.49, 0.34, 0, 1.2)
        this.pulse(196, 39, 0.59, 0.19, 0, 'sine', 0.03)
        break
      case 'launch':
      case 'exit':
        this.burst(445, 2880, 0.52, 0.404, 0, 0.56)
        this.chord(name === 'launch' ? [64, 71, 76] : [67, 71, 76], 0.117, 0.05, 0.036)
        break
      case 'draft':
        this.chord([76, 83], 0.112, 0.047)
        this.burst(750, 2870, 0.31, 0.19)
        break
      case 'turn': {
        const grade = Math.abs(value)
        const pan = 0.76 * Math.sign(value)
        this.burst(2600, 1250, 0.19, 0.32, 0, 1.9, pan)
        const f = (grade === 3 ? 880 : grade === 2 ? 740 : 660) * 2 ** (transpose[this.song] / 12)
        this.pulse(f, f, 0.24, 0.135, 0, 'triangle', 0.005, 0.027)
        if (grade === 3) this.pulse(f, f, 0.19, 0.13, 0.128, 'triangle')
        break
      }
      case 'hazard': {
        // A short falling pair, centred so it can't be mistaken for the
        // directional pace note that may play on the same approach.
        const f = 1174.66 * 2 ** (transpose[this.song] / 12)
        this.pulse(f, f, 0.136, 0.117, 0, 'sine', 0.005, 0.02)
        this.pulse(f * 0.75, f * 0.75, 0.177, 0.126, 0.1, 'sine', 0.006, 0.027)
        break
      }
      case 'warning': {
        const hz = value <= 2 ? 1175 : 784
        this.pulse(hz, hz, 0.25, 0.191, 0, 'triangle', 0.005, 0.06)
        this.burst(1700, 630, 0.17, 0.213)
        break
      }
      case 'elimination':
        this.pulse(295, 86, 0.38, 0.209, 0, 'triangle')
        this.burst(2070, 144, 0.41, 0.265)
        break
      case 'boost':
      case 'pad':
        this.pulse(156, 45, 0.63, 0.282)
        this.burst(465, 3430, 0.88, 0.69, 0, 0.49)
        this.pulse(147, 752, 0.82, 0.116, 0.07, 'triangle', 0.091)
        if (name === 'pad') this.chord([74, 81, 86], 0.088, 0.057)
        break
      case 'impact': {
        const hit = 0.15 + clamp(value) * 0.85
        this.pitch = 0.91 + 0.19 * this.random()
        this.pulse(166, 31, 0.59, hit * 0.57)
        this.burst(789, 65, 0.69, hit * 1.27, 0, 0.46, 0.33 * side)
        this.burst(4505, 873, 0.36, hit * 0.49, 0.019, 0.82, 0.47 * side)
        for (let i = 0; i < 4; i++) {
          const hz = 512 + this.random() * 2797
          this.burst(hz, hz * 0.71, 0.28, hit * 0.48, 0.032 + this.random() * 0.19, 8, 0.65 * side)
        }
        break
      }
      case 'shift':
        if (!engines[model].cylinders) break
        this.pitch = engines[model].shift
        this.pulse(132, 51, 0.173, 0.148)
        this.burst(1210, 220, 0.129, 0.33, 0, 0.38)
        if (value > 1) this.burst(4010, 1220, 0.37, 0.188, 0.027, 2.12)
        else this.pulse(114, 227, 0.225, 0.083, 0, 'triangle')
        break
      case 'drift':
        this.burst(739, 1764, 0.34, 0.311, 0, 1.42)
        break
      case 'bank':
        if (value > 0) this.chord([69, 76, 81], 0.068, 0.045)
        else this.pulse(310, 136, 0.27, 0.071, 0, 'triangle')
        break
      case 'sector':
        this.chord([69, 76], 0.066, 0.063)
        break
      case 'lap':
        this.chord([64, 69, 76, 81], 0.095, 0.072)
        break
      case 'pass':
        this.burst(643, 237, 0.33, 0.233)
        this.chord([72, 79], 0.055, 0.04)
        break
      case 'reset':
        this.burst(2098, 168, 0.53, 0.256)
        this.chord([76, 69, 57], 0.074, 0.058)
        break
      case 'finish':
        this.pulse(165, 46, 1.23, 0.291)
        this.burst(339, 4296, 1.04, 0.36)
        this.chord(value === 1 ? [52, 59, 64, 67, 71, 76, 83] : [52, 57, 64, 69], 0.128, 0.084)
        this.chord([59, 64, 67, 71], 0.088, 0.016, 0.79)
    }
  }
}
