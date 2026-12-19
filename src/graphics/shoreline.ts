import { TAU } from '../game/math'
import type { Track } from '../game/track'
import type { V } from './mesh'

export const segments = 96
export const pierGates = [94, 13, 47] as const
export const quayLevel = -5.8

// Take the support of the whole circuit in this radial direction. The
// shoreline and each access bridge meet on the same straight section.
export function coastEdge(track: Track, i: number) {
  const a = (TAU * (i % segments)) / segments
  const x = Math.sin(a),
    z = -Math.cos(a)
  let extent = 0
  for (const p of track.nodes) extent = Math.max(extent, x * (p.x - track.mapX) + z * (p.z - track.mapZ))
  const radius = extent + 236 + 34 * (1 + Math.sin(a * 7))
  return { x, z, radius }
}

export function coastGate(track: Track, i: number): V {
  const a = coastEdge(track, i),
    b = coastEdge(track, i + 1)
  return [
    track.mapX + (a.x * a.radius + b.x * b.radius) * 0.5,
    quayLevel,
    track.mapZ + (a.z * a.radius + b.z * b.radius) * 0.5,
  ]
}
