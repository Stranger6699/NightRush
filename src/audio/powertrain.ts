import { cars, isRoadster } from '../game/catalog'
import { clamp, damp, smooth } from '../game/math'
import type { Race } from '../game/race'
import { type AudioPhase, filter, gain, Mixer, saturate, smoothParam } from './graph'

const voices = {
  R7: { cylinders: 6, limit: 7550, voice: 0.94, boost: 0.8, trim: 0.84, shift: 1 },
  VX: { cylinders: 10, limit: 8750, voice: 1.15, boost: 0.46, trim: 0.64, shift: 1.21 },
  GT: { cylinders: 4, limit: 6840, voice: 0.81, boost: 1.29, trim: 0.69, shift: 0.83 },
  RS: { cylinders: 5, limit: 7960, voice: 1.03, boost: 1.41, trim: 0.64, shift: 1.1 },
  S9: { cylinders: 8, limit: 6310, voice: 0.71, boost: 0, trim: 0.68, shift: 0.72 },
  LM: { cylinders: 12, limit: 9450, voice: 1.28, boost: 0, trim: 0.98, shift: 1.32 },
  SP: { cylinders: 4, limit: 8020, voice: 1.08, boost: 0, trim: 0.64, shift: 1.14 },
  XR: { cylinders: 8, limit: 8870, voice: 1.19, boost: 0.84, trim: 0.8, shift: 1.25 },
  H1: { cylinders: 0, limit: 17300, voice: 1.32, boost: 1.19, trim: 0.56, shift: 0 },
}
export const engines = cars.map(c => voices[c.code])

/** Web Audio band-limits both the H1 rotor pair and the two-revolution
 * firing cycles used by the engines. Slightly uneven firing keeps each
 * exhaust pulse train distinct from the lower intake harmonics. */
function motorWave(ctx: BaseAudioContext, model: number, intake: boolean) {
  const { cylinders: n } = engines[model]
  if (!n) {
    // A low magnetic hum under a second, brighter rotor. Leave gaps
    // between their harmonics so the pitch stays legible under boost.
    const tones = intake
      ? [0, 0, 0.33, 0, 0.52, 0, 0.21, 0, 0.085, 0, 0.044, 0, 0.016]
      : [0, 0.82, 0.37, 0.31, 0, 0.14, 0.04, 0.074, 0, 0.048]
    return ctx.createPeriodicWave(new Float32Array(tones.length), Float32Array.from(tones))
  }
  const real = new Float32Array(97),
    imag = new Float32Array(97)
  for (let h = 1; h < real.length; h++) {
    const body = Math.exp(-0.5 * ((h - n / 2) / 1.32) ** 2)
    // The S9 exhaust favours one bank of a cross-plane V8. Resolve its
    // 90°, 180°, 270°, 180° firing intervals on the same 720° cycle.
    const phase = (h * Math.PI) / 4
    const bank =
      cars[model].code === 'S9' && !intake
        ? Math.hypot(
            1 + Math.cos(phase) + Math.cos(3 * phase) + Math.cos(6 * phase),
            Math.sin(phase) + Math.sin(3 * phase) + Math.sin(6 * phase)
          ) / 4
        : 0
    const pulse = h % n === 0 ? 1 : h % (n / 2) === 0 ? 0.43 : 0.16 + bank * 0.74
    const strength = intake ? body + 0.28 * pulse : pulse * 0.91 + body * 0.34
    const amp = (strength * Math.exp(-h / (n * (intake ? 0.96 : 3.18)))) / (1 + h * 0.037)
    const offset = h * 0.47 + 1.22 * Math.sin(h * 15.7 + model * 1.9 + (intake ? 3.1 : 0))
    real[h] = amp * Math.cos(offset)
    imag[h] = amp * Math.sin(offset)
  }
  return ctx.createPeriodicWave(real, imag)
}

function engineNode(ctx: BaseAudioContext, out: AudioNode, wave: PeriodicWave) {
  const node = ctx.createOscillator()
  node.setPeriodicWave(wave)
  node.frequency.value = 9
  node.connect(out)
  node.start()
  return node
}

type Opponent = { voice: OscillatorNode; gain: GainNode; pan: StereoPannerNode; model: number }

export class Powertrain {
  private readonly exhaust: OscillatorNode
  private readonly induction: OscillatorNode
  private readonly throttle: GainNode
  private readonly rasp: GainNode
  private readonly spool: GainNode
  private readonly turbo: BiquadFilterNode
  private readonly resonance: BiquadFilterNode
  private readonly combustion: GainNode
  private readonly exhaustNote: BiquadFilterNode
  private readonly air: GainNode
  private readonly airFilter: BiquadFilterNode
  private readonly asphalt: GainNode
  private readonly asphaltLoop: AudioBufferSourceNode
  private readonly drift: GainNode
  private readonly slide: BiquadFilterNode
  private readonly wheels: StereoPannerNode
  private readonly boost: GainNode
  private readonly field: Opponent[] = []
  private readonly waves: PeriodicWave[][]
  private model = 0
  private rpm = 0
  private tunnel = 0
  private wind = 0
  private rainLevel = 0

  constructor(private readonly mixer: Mixer) {
    const { ctx, drive } = mixer
    this.waves = engines.map((_, i) => [motorWave(ctx, i, false), motorWave(ctx, i, true)])
    this.throttle = gain(ctx, drive, 0)
    this.resonance = filter(ctx, this.throttle, 'lowpass', 1400, 0.3)
    const motor = saturate(ctx, this.resonance, 0.26, 1.72)
    this.exhaust = engineNode(ctx, gain(ctx, motor, 0.6), this.waves[0][0])
    this.induction = engineNode(ctx, gain(ctx, motor, 0.62), this.waves[0][1])
    this.rasp = gain(ctx, motor, 0)
    mixer.loop(mixer.white, filter(ctx, this.rasp, 'bandpass', 915, 0.8))
    // Fast combustion variation and slower induction wobble.
    const v = ctx.createBiquadFilter()
    v.type = 'lowpass'
    v.frequency.value = 63
    mixer.loop(mixer.white, v)
    for (const [osc, amount] of [
      [this.exhaust, 284],
      [this.induction, 374],
    ] as const) {
      const micro = ctx.createGain()
      micro.gain.value = amount
      v.connect(micro)
      micro.connect(osc.detune)
    }
    // The raw pressure impulses modulate warm, unpitched stereo noise.
    // The exhaust resonance follows load even while the RPM is constant.
    this.combustion = gain(ctx, drive, 0)
    this.exhaustNote = filter(ctx, this.combustion, 'bandpass', 193, 1.18)
    const pulses = gain(ctx, this.exhaustNote, 0.78)
    const control = ctx.createGain()
    control.gain.value = 1.19
    this.exhaust.connect(control)
    control.connect(pulses.gain)
    mixer.loop(mixer.road, pulses, 1.44)
    this.spool = gain(ctx, drive, 0)
    this.turbo = filter(ctx, this.spool, 'bandpass', 1910, 18)
    mixer.loop(mixer.white, this.turbo, 0.96)
    this.air = gain(ctx, drive, 0)
    this.airFilter = filter(ctx, this.air, 'lowpass', 1000)
    mixer.loop(mixer.road, this.airFilter, 1.31)
    this.asphalt = gain(ctx, drive, 0)
    this.asphaltLoop = mixer.loop(mixer.road, filter(ctx, this.asphalt, 'lowpass', 425))
    this.wheels = ctx.createStereoPanner()
    this.wheels.connect(drive)
    this.drift = gain(ctx, this.wheels, 0)
    this.slide = filter(ctx, this.drift, 'bandpass', 1100, 10)
    const rubber = filter(ctx, gain(ctx, this.drift, 0.29), 'bandpass', 1520, 1.32)
    const tireNoise = mixer.loop(mixer.white, this.slide)
    tireNoise.connect(rubber)
    this.boost = gain(ctx, drive, 0)
    mixer.loop(mixer.road, filter(ctx, this.boost, 'highpass', 270), 1.52)

    for (let i = 0; i < 5; i++) {
      const pan = ctx.createStereoPanner()
      pan.connect(drive)
      const volume = gain(ctx, pan, 0)
      const model = i % engines.length
      const voice = engineNode(ctx, filter(ctx, volume, 'lowpass', 1580), this.waves[model][0])
      this.field.push({ voice, gain: volume, pan, model })
    }
  }

  update(race: Race | null, phase: AudioPhase, dt: number, rainEnabled: boolean) {
    const { ctx, reflections, rain } = this.mixer
    const now = ctx.currentTime
    const active = race && (phase === 'race' || phase === 'countdown')
    const target =
      !rainEnabled || phase === 'paused' || phase === 'result'
        ? 0
        : !active
          ? 0.073
          : race.track.index === 0
            ? 0.044
            : 0
    if (target !== this.rainLevel) {
      this.rainLevel = target
      smoothParam(rain.gain, target, now, 0.19)
    }
    if (!active) return
    const player = race.player
    if (this.model !== player.model) {
      this.model = player.model
      this.exhaust.setPeriodicWave(this.waves[this.model][0])
      this.induction.setPeriodicWave(this.waves[this.model][1])
    }
    const engine = engines[this.model]
    const bike = engine.cylinders === 0
    const speed = clamp(Math.abs(player.speed) / 92)
    const idle = phase === 'countdown'
    const pedal = idle ? 0.23 + 0.14 * Math.sin(now * 9.6) : player.throttle
    const gate = player.shiftTimer > 0.089 ? 0.37 : 1
    const targetRpm = idle ? (bike ? 0.19 : 0.19 + pedal * 0.35) : player.rpm
    const gas = player.powered
    this.rpm = damp(this.rpm || targetRpm, targetRpm, gate < 1 ? 52 : 27, dt)
    const rev = clamp(this.rpm, 0.137, 1)
    const frequency = (rev * engine.limit) / 120
    const flutter = 1 + 0.0024 * Math.sin(45 * now) + 0.0018 * Math.cos(79 * now)
    smoothParam(this.exhaust.frequency, frequency * flutter, now, 0.011)
    const rotor = bike ? 1.01 + 0.034 * player.drift + 0.026 * Number(gas) : 0.996 + 0.0007 * Math.sin(29 * now)
    smoothParam(this.induction.frequency, frequency * rotor, now, 0.018)
    smoothParam(this.resonance.frequency, (487 + 1410 * rev + 970 * pedal) * engine.voice, now)
    smoothParam(this.throttle.gain, engine.trim * (0.114 + 0.104 * pedal + 0.058 * rev) * gate, now, 0.022)
    smoothParam(this.rasp.gain, bike ? 0 : rev * (0.112 + 0.37 * pedal), now)
    smoothParam(this.combustion.gain, bike ? 0 : (0.109 + 0.136 * pedal + 0.083 * rev) * gate, now, 0.018)
    smoothParam(this.exhaustNote.frequency, 82 + rev * engine.voice * 218 + 33 * pedal, now)
    smoothParam(this.spool.gain, engine.boost * (0.041 + 0.147 * pedal) * rev, now)
    smoothParam(this.turbo.frequency, 990 + rev * 1970 + speed * 350, now, 0.091)

    this.wind = damp(this.wind, speed, 11, dt)
    smoothParam(this.asphalt.gain, bike ? 0 : Math.sqrt(speed) * 0.167, now)
    smoothParam(this.asphaltLoop.playbackRate, 0.35 + 1.41 * speed, now)
    const exposed = bike || isRoadster(this.model)
    smoothParam(this.air.gain, this.wind ** 1.61 * (exposed ? 0.266 : 0.207), now)
    smoothParam(this.airFilter.frequency, 538 + this.wind ** 2 * (exposed ? 3040 : 2441), now)
    smoothParam(this.boost.gain, gas ? 0.317 : 0, now, gas ? 0.042 : 0.133)
    const slip = Math.min(1, player.drift * 0.47 + Math.abs(player.slip) * 1.4 + player.brake * 0.34)
    const grip = smooth(0.085, 0.64, slip) * smooth(0.03, 0.4, speed)
    smoothParam(this.drift.gain, bike ? 0 : grip * 0.48, now, 0.053)
    smoothParam(this.wheels.pan, player.steering * -0.41, now)
    smoothParam(this.slide.frequency, 583 + 620 * speed + 120 * grip + 63 * Math.sin(now * 29), now)
    this.tunnel = damp(this.tunnel, Number(race.track.inTunnel(player.s)), 8, dt)
    smoothParam(reflections.gain, this.tunnel * 0.245, now, 0.075)
    if (this.rainLevel > 0) smoothParam(rain.gain, this.rainLevel * (1 - this.tunnel), now, 0.14)

    // Signed relative speed raises the pitch of an approaching rival. Pan
    // comes from the player's local right vector and follows counter-steer.
    const cos = Math.cos(player.yaw),
      sin = Math.sin(player.yaw)
    for (let i = 0; i < this.field.length; i++) {
      const v = this.field[i],
        rival = race.online ? race.all[i + 1] : race.rivals[i]
      const dx = rival ? rival.x - player.x : 0,
        dz = rival ? rival.z - player.z : 0
      const d2 = dx * dx + dz * dz
      if (
        !rival ||
        rival.track !== player.track ||
        rival.eliminatedAt ||
        rival.rescueRemaining ||
        d2 > 68 ** 2 ||
        (race.dream && !race.online && Math.abs(race.track.trafficDelta(player.s, rival.s)) > 68)
      ) {
        smoothParam(v.gain.gain, 0, now, 0.08)
        continue
      }
      if (v.model !== rival.model) {
        v.model = rival.model
        v.voice.setPeriodicWave(this.waves[v.model][0])
      }
      const d = Math.sqrt(d2 + 6)
      const rel = Math.sign(dx * sin - dz * cos) * (player.speed - rival.speed)
      const shift = 1 + clamp(rel / 343, -0.21, 0.21)
      const proximity = (race.online ? race.surfaceVisibility(rival) : 1) / (1 + d2 / 121)
      smoothParam(v.voice.frequency, ((rival.rpm * engines[v.model].limit) / 120) * shift, now)
      smoothParam(v.pan.pan, clamp(((dx * cos + dz * sin) / d) * 1.46, -1, 1), now)
      smoothParam(v.gain.gain, proximity * (0.071 + rival.throttle * 0.046), now)
    }
  }
}
