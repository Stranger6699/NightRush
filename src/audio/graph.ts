import { clamp, randomSource } from '../game/math'

export type AudioPhase = 'menu' | 'countdown' | 'race' | 'paused' | 'result'
export type UIAction = 'move' | 'select' | 'back' | 'change' | 'start'

/** All DSP nodes share the same audio clock. The main thread supplies targets,
 * not sample-by-sample modulation, so a slow render frame cannot crackle. */
export function smoothParam(param: AudioParam, value: number, now: number, lag = 0.027) {
  param.setTargetAtTime(value, now, lag)
}

export function gain(ctx: BaseAudioContext, out: AudioNode, level: number) {
  const node = ctx.createGain()
  node.gain.value = level
  node.connect(out)
  return node
}

export function filter(ctx: BaseAudioContext, out: AudioNode, kind: BiquadFilterType, hz: number, q = 0.65) {
  const node = ctx.createBiquadFilter()
  node.type = kind
  node.frequency.value = hz
  node.Q.value = q
  node.connect(out)
  return node
}

/** A smooth knee below the maximum level keeps simultaneous impacts, drums and
 * the countdown from clipping. Below the knee the signal passes unchanged. */
export function saturate(ctx: BaseAudioContext, out: AudioNode, knee: number, drive: number) {
  const node = ctx.createWaveShaper()
  const curve = new Float32Array(4097)
  for (let i = 0; i < curve.length; i++) {
    const x = drive * ((2 * i) / (curve.length - 1) - 1)
    const over = Math.max(0, Math.abs(x) - knee)
    curve[i] = Math.sign(x) * (Math.min(Math.abs(x), knee) + (1 - knee) * Math.tanh(over / (1 - knee)))
  }
  node.curve = curve
  node.connect(out)
  return node
}

/** Stereo pink-ish road wash, white noise for filtered exhaust and one-shots,
 * and a diffuse rain loop. Every channel uses a different deterministic seed. */
function noise(ctx: BaseAudioContext, kind: 'white' | 'road' | 'rain') {
  const rate = kind === 'white' ? ctx.sampleRate : Math.min(22050, ctx.sampleRate)
  const length = Math.round(rate * (kind === 'white' ? 1.57 : kind === 'rain' ? 3.93 : 1.83))
  const b = ctx.createBuffer(kind === 'white' ? 1 : 2, length, rate)
  for (let ch = 0; ch < b.numberOfChannels; ch++) {
    const data = b.getChannelData(ch)
    const rand = randomSource(8091 + ch * 271 + length)
    let low = 0,
      mid = 0,
      air = 0,
      state = ch * 271 + length
    for (let i = 0; i < data.length; i++) {
      state ^= state << 13
      state ^= state >>> 17
      state ^= state << 5
      const v = state / 2147483648
      if (kind === 'white') {
        data[i] = v
        continue
      }
      low += (v - low) * 0.035
      mid += (v - mid) * 0.221
      air += (v - air) * 0.763
      if (kind === 'road') data[i] = low * 1.83 + mid * 0.21 + air * 0.051
      else data[i] = mid * 0.37 + (air - low) * 0.106 + v * 0.025
    }
    if (kind === 'rain') {
      const decay = Math.exp(-236 / rate)
      for (let j = 0; j < 104; j++) {
        const at = Math.floor(rand() * length)
        const hz = 950 + 5400 * rand()
        let level = 0.034 + 0.128 * rand() ** 2
        for (let k = 0; k < rate * 0.019; k++) {
          const t = k / rate
          const v = (rand() - 0.5) * 0.81 + Math.sin(2 * Math.PI * hz * t * (1 + t * 7))
          data[(at + k) % length] += level * v
          level *= decay
        }
      }
    }
    // No hard boundary when long ambient sounds wrap.
    const count = Math.min(256, length)
    for (let i = 0; i < count; i++) {
      const k = Math.sin(((i / count) * Math.PI) / 2)
      data[i] *= k
      data[length - 1 - i] *= k
    }
  }
  return b
}

export class Mixer {
  readonly master: GainNode
  readonly chat: { input: AudioNode; background: AudioParam }
  readonly voice: GainNode
  readonly backing: GainNode
  readonly effects: GainNode
  readonly score: GainNode
  readonly scoreTone: BiquadFilterNode
  readonly drive: GainNode
  readonly rain: GainNode
  readonly reflections: GainNode
  readonly white: AudioBuffer
  readonly road: AudioBuffer
  private readonly rand = randomSource(318)
  private readonly feedback: GainNode

  constructor(
    readonly ctx: BaseAudioContext,
    destination: AudioNode = ctx.destination
  ) {
    this.master = gain(ctx, destination, 0)
    const ceiling = saturate(ctx, this.master, 0.68, 1)
    const guard = ctx.createDynamicsCompressor()
    guard.threshold.value = -10.5
    guard.knee.value = 10
    guard.ratio.value = 5
    guard.attack.value = 0.004
    guard.release.value = 0.13
    guard.connect(ceiling)
    const mix = filter(ctx, guard, 'highpass', 26)
    this.voice = gain(ctx, mix, 0)
    // Room chat and pace notes can overlap. Each controls a separate gain
    // stage so neither speaker resets the other's background level.
    const background = gain(ctx, mix, 1)
    this.chat = { input: mix, background: background.gain }
    // Separate from event accents, so a boost or gear change can't release
    // the music duck in the middle of a spoken direction.
    this.backing = gain(ctx, background, 1)
    this.effects = gain(ctx, this.backing, 0)
    this.score = gain(ctx, this.backing, 0)
    this.scoreTone = filter(ctx, this.score, 'lowpass', Math.min(17000, ctx.sampleRate * 0.45))
    this.drive = gain(ctx, this.effects, 0)
    this.rain = gain(ctx, this.effects, 0)
    this.white = noise(ctx, 'white')
    this.road = noise(ctx, 'road')
    this.loop(noise(ctx, 'rain'), filter(ctx, this.rain, 'lowpass', 4800))

    // Offset tunnel reflections send a bank of sound across the listener.
    this.reflections = gain(ctx, this.effects, 0)
    const returnFilter = filter(ctx, this.reflections, 'lowpass', 3100)
    this.feedback = gain(ctx, returnFilter, 0.24)
    for (const side of [-1, 1]) {
      const delay = ctx.createDelay(0.2)
      delay.delayTime.value = side < 0 ? 0.061 : 0.093
      const pan = ctx.createStereoPanner()
      pan.pan.value = side * 0.84
      this.drive.connect(delay)
      delay.connect(pan)
      pan.connect(returnFilter)
      delay.connect(this.feedback)
      this.feedback.connect(delay)
    }
  }

  loop(buffer: AudioBuffer, out: AudioNode, speed = 1) {
    const node = this.ctx.createBufferSource()
    node.buffer = buffer
    node.loop = true
    node.playbackRate.value = speed
    node.connect(out)
    node.start(this.ctx.currentTime, this.rand() * buffer.duration)
    return node
  }

  levels(volume: number, music: number, sound: number, active: boolean, phase: AudioPhase, voice = 0) {
    const t = this.ctx.currentTime
    const level = (num: number) => clamp(num / 100) ** 1.14
    smoothParam(this.master.gain, active ? level(volume) * 0.9 : 0, t, 0.012)
    smoothParam(this.effects.gain, level(sound), t, 0.023)
    smoothParam(this.voice.gain, level(voice), t, 0.012)
    const race = phase === 'race',
      countdown = phase === 'countdown',
      pause = phase === 'paused'
    smoothParam(this.score.gain, level(music) * (pause ? 0.45 : countdown ? 0.85 : race ? 1.29 : 1.18), t, 0.055)
    smoothParam(
      this.scoreTone.frequency,
      Math.min(pause ? 1150 : countdown ? 4400 : 17300, this.ctx.sampleRate * 0.45),
      t,
      0.09
    )
    smoothParam(this.drive.gain, race || countdown ? 1 : 0, t, 0.032)
  }

  disconnect() {
    this.feedback.disconnect()
    this.master.disconnect()
  }
}
