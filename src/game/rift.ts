import { courses } from './catalog'
import { randomSource } from './math'
import { trackFor, type Track } from './track'
import type { Vehicle } from './vehicle'

// Keep a run-up after the grid, some driving between gates and a clear
// approach to the finish, even on the shortest circuit.
const windows = [
  [0.095, 0.445],
  [0.54, 0.915],
] as const
export const riftGatesPerLap = windows.length

const drawStart = (random: () => number) => Math.floor(random() * courses.length)
export const riftStart = (seed: number) => drawStart(randomSource(seed))

export type RiftGate = {
  index: number
  /** Cumulative lap fraction. Both roads meet at this same progress. */
  progress: number
  from: Track
  to: Track
  /** Cumulative metres in the source and destination track coordinates. */
  s: number
  targetS: number
  /** Actual length of the stitched road up to the gate. */
  distance: number
}

// The host may prepare five simulations for one room. Cache only the
// candidate sites by track pair, never a race's random choices.
const siteCache = new Map<string, number[]>()

function clear(track: Track, s: number) {
  // Keep the opening away from tunnel mouths, sector arches and pads.
  return (
    !track.inTunnel(s - 25) &&
    !track.inTunnel(s + 25) &&
    Math.abs(s - track.length / 3) > 25 &&
    Math.abs(s - (2 * track.length) / 3) > 25 &&
    !track.pads.some(pad => Math.abs(s - pad.s) < 17)
  )
}

function peak(track: Track, s: number, start: number, end: number) {
  let k = 0
  for (let d = start; d <= end; d += 3) k = Math.max(k, Math.abs(track.node(s + d).curvature))
  return k
}

function crossings(from: Track, to: Track, window: number) {
  const key = from.index + '/' + to.index + '/' + window
  const known = siteCache.get(key)
  if (known) return known
  const [start, end] = windows[window]
  const choices: number[] = []
  let lowest = Infinity
  let fallback = (start + end) / 2
  for (let i = start * 2000; i <= end * 2000; i++) {
    const progress = i / 2000
    const a = progress * from.length
    const b = progress * to.length
    if (!clear(from, a) || !clear(to, b)) continue
    // A driver keeping the same steering angle should get a gentle exit
    // with time to read the new bend. Prefer matching the approach as well.
    const change = Math.abs(from.node(a).curvature - to.node(b).curvature)
    const score = Math.max(peak(from, a, -45, 9) * 0.7, peak(to, b, -6, 75), change * 1.35)
    if (score < lowest) {
      lowest = score
      fallback = progress
    }
    if (score <= 0.0065) choices.push(progress)
  }
  if (!choices.length) choices.push(fallback)
  siteCache.set(key, choices)
  return choices
}

/** One deterministic itinerary shared by all drivers. Only the stage
 * belongs to a car. A driver crossing first cannot switch anyone else's map. */
export class RiftRoute {
  readonly tracks: readonly Track[]
  readonly gates: readonly RiftGate[]
  readonly length: number

  constructor(laps: number, seed: number) {
    const random = randomSource(seed)
    const start = trackFor(drawStart(random))
    const tracks = [start]
    const gates: RiftGate[] = []
    let from = start
    let distance = 0
    let origin = 0
    for (let lap = 0; lap < laps; lap++) {
      for (const window of windows.keys()) {
        // Draw independently, excluding only the road we're on. A course
        // may return later, and a race need not visit the whole catalogue.
        const draw = Math.floor(random() * (courses.length - 1))
        const to = trackFor(draw < from.index ? draw : draw + 1)
        if (!tracks.includes(to)) tracks.push(to)
        const sites = crossings(from, to, window)
        // On revisiting the same road, avoid using the same gate twice.
        // Keep the number of random draws independent of available sites.
        const fresh = lap
          ? sites.filter(site => !gates.some(g => g.from === from && Math.abs((g.progress % 1) - site) < 0.002))
          : sites
        const choices = fresh.length ? fresh : sites
        const progress = lap + choices[Math.floor(random() * choices.length)]
        const s = progress * from.length
        const targetS = progress * to.length
        distance += s - origin
        gates.push({ index: gates.length, progress, from, to, s, targetS, distance })
        from = to
        origin = targetS
      }
    }
    this.tracks = tracks
    this.gates = gates
    this.length = distance + (laps * from.length - origin)
  }

  trackAt(stage: number) {
    return stage ? this.gates[stage - 1].to : this.tracks[0]
  }

  restore(car: Vehicle, stage: number) {
    car.track = this.trackAt(stage)
    car.riftStage = stage
  }

  // The stage is monotone while driving. Reversing across a spent rift
  // doesn't reopen it or let the driver choose a shorter stretch of road.
  cross(car: Vehicle, traffic?: readonly Vehicle[]) {
    const gate = this.gates[car.riftStage]
    if (!gate || car.s < gate.s || car.finish) return
    car.crossRift(gate.to, traffic)
    return gate
  }

  distance(s: number, stage: number): number {
    if (!stage) return s
    const prev = this.gates[stage - 1]
    if (s >= prev.targetS) return prev.distance + (s - prev.targetS)
    // When backing up, compare with drivers before this gate on the same
    // percentage scale, even though the car stays on the destination map.
    return this.distance((s / prev.to.length) * prev.from.length, stage - 1)
  }
}
