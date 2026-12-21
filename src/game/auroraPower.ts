import { mod, smooth } from './math'
import { lampStride, tunnelStride } from './roadLighting'
import type { Track } from './track'

// One byte per circuit. The same address drives the lens, its halo, the pool
// on the road, the reflection on the car and the sound of the failing ballast.
// R: staggered street lights, G/B: left/right tube, A: service buildings.
const spacing = lampStride / 2
// The first three street circuits briefly try to recover during the start.
// Keep these times independent of the seed so a driver always sees a fault.
const startingPhases = [0.056, 2.44, -1.31]
export const fixtureKey = (i: number, side: number, covered: boolean) =>
  covered ? 4 * Math.floor(i / tunnelStride) + (side < 0 ? 1 : 2) : 4 * (i / spacing)
export function buildingKey(track: Track, metres: number) {
  const slot = Math.round(mod(metres, track.length) / (track.step * spacing))
  return 4 * (slot % Math.ceil(track.count / spacing)) + 3
}

// Stateless sampling lets a replay jump straight into any burst, including
// the negative race times of the starting sequence.
function noise(id: number) {
  id = Math.imul(id ^ (id >>> 16), 0x7feb352d)
  id = Math.imul(id ^ (id >>> 15), 0x846ca68b)
  return ((id ^ (id >>> 16)) >>> 0) / 4294967296
}

function pulse(age: number, width: number) {
  return smooth(0, 0.018, age) * (1 - smooth(width * 0.48, width, age))
}

export function lampPower(key: number, time: number, seed: number) {
  const id = Math.imul(seed + 1, 65537) ^ key
  const period = 3.9 + 2.4 * noise(id)
  // Lose the supply first at the right-hand pole during the countdown and
  // then just past the line. Subsequent resets wander independently.
  const start =
    key > 0 && key <= startingPhases.length * 4 && key % 4 === 0 ? startingPhases[key / 4 - 1] : undefined
  const phase = start ?? period * noise(id ^ 7031)
  const cycle = Math.floor((time + phase + 1) / period)
  const trip = id ^ Math.imul(cycle + 1, 147361)
  const staged = !cycle && start !== undefined
  const age = time + phase - cycle * period - (staged ? 0 : 1.74 * noise(trip ^ 7963) - 0.87)
  if (age < 0 || age > 1.35) return 0
  const second = 0.29 + 0.23 * noise(trip ^ 893)
  const third = second + 0.32 + 0.25 * noise(trip ^ 81887)
  return (
    pulse(age, 0.13 + 0.1 * noise(trip)) +
    pulse(age - second, 0.095 + 0.15 * noise(trip ^ 194)) * (0.53 + 0.47 * noise(trip ^ 9983)) +
    (noise(trip ^ 191) > 0.34 ? 0.78 * pulse(age - third, 0.18) : 0)
  )
}

// A signed gain keeps the nearest short on its own side of the stereo field.
// Sample a handful of poles on either side of the car, including the lap seam.
export function nearbyArc(track: Track, progress: number, time: number, seed = 0) {
  if (track.course.id !== 'aurora') return 0
  const position = Math.round(mod(progress, track.length) / (track.step * spacing))
  const count = Math.ceil(track.count / spacing)
  let gain = 0
  for (let d = -2; d <= 2; d++) {
    const slot = mod(position + d, count)
    const i = slot * spacing
    const distance = Math.abs(track.delta(progress, i * track.step))
    if (distance >= 43 || track.inTunnel((i + 0.5) * track.step)) continue
    const side = slot % 2 ? -1 : 1
    const k = (1 - smooth(4, 43, distance)) * lampPower(fixtureKey(i, side, false), time, seed)
    if (k > Math.abs(gain)) gain = side * k
  }
  return gain
}
