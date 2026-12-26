import { TAU } from '../game/math'
import type { RoadPoint, Track } from '../game/track'
import type { Surface, V } from './mesh'
import { place } from './trackside'

export const segments = 96
export const pierSites = [
  { lap: 0.245, offset: -73, gate: 94 },
  { lap: 0.44, offset: -73, gate: 13 },
  { lap: 0.718, offset: -73, gate: 47 },
  { lap: 0.056, offset: -97, gate: 74 },
] as const
export const pierGates = pierSites.map(({ gate }) => gate)
export const seaLevel = -11
export const quayLevel = -5.8
export const yardHeight = 5.5
export const concrete: Surface = [0xb8aba1, 31]
export const steel = 0x383842
export const lamp: Surface = [0xffb958, 2, 1.62]
export const beacon: Surface = [0xff3217, 9, 2.1]

// Local X points right of the course, Z back towards the grid. Quays
// and vessels have separate level datums independent of the road grade.
export function frame(p: RoadPoint, elevation = p.y) {
  const origin = { ...p, y: elevation }
  return (x: number, y: number, z = 0) => place(origin, x, y, z)
}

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
