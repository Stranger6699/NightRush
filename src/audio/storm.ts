import { Vector4 } from 'three'
import { avalancheAt, iceAt, rockAt, rockBounces, rockfalls, summitSlide } from '../game/auroraDanger'
import { nearbyArc } from '../game/auroraPower'
import { stormStrength, stormWind } from '../game/auroraWeather'
import { isHoverBike } from '../game/catalog'
import { clamp, mod, smooth } from '../game/math'
import type { Race } from '../game/race'
import { filter, gain, type Mixer, smoothParam } from './graph'

// Drive the ambience from the exact time used by the scene. The envelopes
// are sampled, so a seek into a rock's third bounce doesn't replay its fall.
export function debrisSound(s: number, time: number) {
  for (const site of rockfalls) {
    const gap = Math.abs(site.s - s)
    if (gap > 115) continue
    const rock = rockAt(site, time)
    if (!rock) break
    const { age, opacity } = rock
    let bounce = 0
    for (const [i, at] of rockBounces.entries()) {
      if (age < at) break
      bounce += 0.48 ** i * Math.exp(-11 * (age - at))
    }
    const level = opacity * (1 - smooth(0, 115, gap))
    return {
      pan: site.side * 0.64,
      bass: level * (bounce + 0.19 * smooth(5, rockBounces[0], age)),
      grit: level * (0.3 + bounce),
    }
  }
  const distance = Math.max(0, summitSlide.start - s, s - summitSlide.end)
  const slide = distance < 210 && avalancheAt(time)
  if (slide) {
    const level = slide.strength * (1 - smooth(10, 210, distance))
    return { pan: -0.55 * smooth(5, -60, slide.front), bass: level, grit: 0.72 * level }
  }
}

export class StormAudio {
  private readonly sources: AudioBufferSourceNode[] = []
  private readonly wind = new Vector4()
  private readonly air
  private readonly howl
  private readonly bass
  private readonly grit
  private readonly ice
  private readonly arc

  constructor(private readonly mixer: Mixer) {
    const { ctx, drive, road, white } = mixer
    const layer = (buffer: AudioBuffer, speed: number, hz: number, q: number) => {
      const pan = ctx.createStereoPanner()
      pan.connect(drive)
      const level = gain(ctx, pan, 0)
      const band = filter(ctx, level, 'bandpass', hz, q)
      this.sources.push(mixer.loop(buffer, band, speed))
      return { level: level.gain, hz: band.frequency, pan: pan.pan }
    }
    this.air = layer(road, 0.78, 390, 0.65)
    this.howl = layer(road, 1.19, 678, 6.1)
    this.bass = layer(road, 0.47, 86, 0.81)
    this.grit = layer(white, 0.83, 980, 1.35)
    this.ice = layer(white, 1.21, 2700, 1.6)
    this.arc = layer(white, 1, 4700, 0.91)
  }

  update(race: Race, countdown: number, reduced: boolean) {
    const { track, player } = race
    const now = this.mixer.ctx.currentTime
    const time = race.elapsed - countdown
    const s = mod(player.s, track.length)
    const exposure = stormStrength(track, s, time)
    const wind = stormWind(time, this.wind)
    const cross = wind.z * Math.cos(player.yaw) + wind.w * Math.sin(player.yaw)
    const speed = clamp(Math.abs(player.speed) / 90)
    smoothParam(this.air.level, exposure * (0.24 + speed * 0.15), now, 0.11)
    smoothParam(this.air.hz, 270 + speed * 360, now, 0.15)
    smoothParam(this.howl.level, exposure ** 2 * 0.37, now, 0.16)
    smoothParam(this.howl.hz, 450 + 17 * wind.z + 90 * speed, now, 0.18)
    smoothParam(this.howl.pan, clamp(-cross / 28, -0.6, 0.6), now, 0.14)

    const debris = debrisSound(s, race.elapsed)
    smoothParam(this.bass.level, (debris?.bass ?? 0) * 0.83, now, 0.022)
    smoothParam(this.grit.level, (debris?.grit ?? 0) * 0.21, now, 0.03)
    smoothParam(this.bass.pan, debris?.pan ?? 0, now)
    smoothParam(this.grit.pan, debris?.pan ?? 0, now)
    const ice = isHoverBike(player.model) ? 0 : iceAt(s, player.offset)
    smoothParam(this.ice.level, ice * speed * (0.11 + 0.28 * Math.abs(player.slip)), now)
    smoothParam(this.ice.hz, 1740 + speed * 1420, now)

    const arc = reduced ? 0 : nearbyArc(track, player.s, time, race.powerSeed)
    smoothParam(this.arc.level, Math.abs(arc) * 0.29, now, arc ? 0.003 : 0.013)
    if (arc) {
      smoothParam(this.arc.hz, 2600 + 2700 * Math.abs(arc), now, 0.007)
      smoothParam(this.arc.pan, Math.sign(arc) * 0.76, now, 0.009)
    }
  }

  dispose() {
    for (const source of this.sources) source.stop()
  }
}
