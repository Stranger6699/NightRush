import type { Vector4 } from 'three'
import { mod, smooth } from './math'
import type { Track } from './track'

// Integrate the gusts analytically. The offsets (xy) advect every flake in
// world space, the derivative (zw) stretches it along the instantaneous wind.
// Seeking to a frame, including a negative countdown, needs no previous pose.
export function stormWind(t: number, target: Vector4) {
  const a = 0.72 * t + 0.18
  const b = 1.81 * t - 0.42
  const c = 0.47 * t + 0.8
  return target.set(
    11 * t + 6 * Math.sin(a) - 1.6 * Math.cos(b),
    -3.4 * t + 9 * Math.sin(c) + 0.7 * Math.sin(b),
    11 + 4.32 * Math.cos(a) + 2.896 * Math.sin(b),
    -3.4 + 4.23 * Math.cos(c) + 1.267 * Math.cos(b)
  )
}

// The wind and fog share the same shelter as the player. Individual flakes
// are additionally clipped to the entrance plane so the roof stays dry.
export function stormStrength(track: Track, progress: number, time: number) {
  const s = mod(progress, track.length)
  let exposed = 1
  for (const [start, end] of track.course.tunnels) {
    const inside = Math.min(s - start * track.length, end * track.length - s)
    if (inside > -10) exposed *= 1 - smooth(-10, 18, inside)
  }
  if (!exposed) return 0
  const height = smooth(20, 183, track.at(s).y)
  const gust = 0.16 * Math.cos(0.72 * time + 0.18) + 0.07 * Math.sin(1.81 * time - 0.42)
  return exposed * Math.min(1, 0.66 + 0.2 * height + gust)
}
