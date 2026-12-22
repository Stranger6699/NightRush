import { mod, smooth } from '../game/math'
import type { RiftRoute } from '../game/rift'
import type { Track } from '../game/track'
import type { DataTexture, Vector3 } from 'three'

// Use race time so a pause or a change in frame rate cannot jump a blade.
// The second angle remembers which droplets were reached on the outward
// stroke. Glass stays clear on the return, then gradually collects rain.
export function wiperMotion(state: Vector3, seconds: number, rain: number, reduced: boolean) {
  const period = 5.3,
    stroke = 1.04,
    phase = seconds % period
  if (reduced || rain <= 0.001 || seconds < period || phase >= 2.36) {
    state.set(0, 0, 0)
    return
  }
  const range = 1.52 * rain
  const angle = phase < stroke ? range * Math.sin((Math.PI * phase) / stroke) ** 2 : 0
  state.set(angle, phase < stroke / 2 ? angle : range, 1 - smooth(stroke, 2.36, phase))
}

// Measure adaptation in metres. A seek, pause, or a second lap gives the same
// exposure at the same place, without carrying a flash across camera changes.
export function portalLight(track: Track, progress: number, reduced: boolean) {
  const s = mod(progress, track.length)
  for (const [start, end] of track.course.tunnels) {
    const fromEntrance = s - start * track.length
    const toExit = end * track.length - s
    if (fromEntrance < -24 || toExit < -40) continue
    const cover = smooth(-14, 22, fromEntrance) * smooth(-17, 22, toExit)
    const entry = smooth(-24, 3, fromEntrance) * smooth(46, 4, fromEntrance)
    const exit = smooth(50, 1, toExit) * smooth(-40, -2, toExit)
    const adaptation = 0.047 * cover - 0.106 * entry + 0.116 * exit
    return { cover, exposure: 1 + adaptation * (reduced ? 0.23 : 1) }
  }
  return { cover: 0, exposure: 1 }
}

export function wetRoad(track: Track, s: number) {
  return track.course.id === 'night' && !track.inTunnel(s)
}

// A drop on the glass stays with the car. Drive its phase with actual
// distance travelled and dry it over the first few metres of the new road.
// Derive the state from the route so a replay seek gets the same transition.
export function riftWeather(route: RiftRoute, stage: number, s: number) {
  const next = route.gates[stage]
  const last = route.gates[stage - 1]
  const before = next ? Math.abs(next.s - s) : Infinity
  const after = last ? Math.abs(s - last.targetS) : Infinity
  const wet = route.trackAt(stage).course.id === 'night'
  let rain = Number(wet)
  if (last && wet) rain = smooth(0, 19, after)
  if (last?.from.course.id === 'night') rain = 1 - smooth(0, 28, after)
  const glow = 1 - smooth(0, 1, Math.min(before / 14, after / 19))
  return { rain, glow, travel: route.distance(s, stage) }
}

// Sample the same two low-frequency layers used for pools in road.frag. The
// repeat-wrapped asphalt texture is already in memory; no pixel readback.
export function tireWater(track: Track, s: number, x: number, z: number, noise: DataTexture) {
  if (!wetRoad(track, s)) return 0
  const { width, height, data } = noise.image
  if (!data) return 0
  const sample = (frequency: number) =>
    4 * (mod(Math.floor(z * height * frequency), height) * width + mod(Math.floor(x * width * frequency), width))
  const a = sample(0.03125),
    b = sample(0.256)
  const patches =
    (data[a] / 255 - 0.4) * 1.3 + (data[b] / 255 - 0.39) * 0.8 + (data[b + 1] / 255 - 0.43) * 0.21 + 0.13
  return 0.18 + 0.82 * smooth(0.25, 0.625, patches)
}
