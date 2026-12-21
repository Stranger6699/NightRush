import type { Vector4 } from 'three'
import { fixtureKey } from '../game/auroraPower'
import { mod, smooth } from '../game/math'
import type { Track } from '../game/track'
import { lampOffset, lampStride, roadLamps, tunnelStride } from './roadSurface'
import { place } from './trackside'

// The transverse tubes hang below the ribs. These centre points are also
// used when building the meshes and the glints on the glass and clear coat.
export const tubeLight = { offset: 4.18, height: 8.163 }
export const gateLightHeight = 6.19

export function onGantry(track: Track, s: number) {
  const gate = (Math.round((3 * s) / track.length) * track.length) / 3
  return Math.abs(s - gate) <= 1.56
}

export function lampAt(i: number, side: number, covered: boolean, distanceToSign = Infinity) {
  if (!covered && side < 0 && Math.abs(distanceToSign) < 2.5) return false
  return covered ? i % tunnelStride === 0 : i % lampStride === (side > 0 ? 0 : lampStride / 2)
}

type Lamp = { s: number; x: number; y: number; z: number; sign: number; key: number; power: number }
export function routeLamps(track: Track, sign = Infinity) {
  const banks: Lamp[][] = [[], []]
  for (let i = 0; i < track.count; i++) {
    const s = i * track.step
    const covered = track.inTunnel(s + track.step * 0.5)
    for (const side of [-1, 1]) {
      if (!lampAt(i, side, covered, s - sign)) continue
      const offset = covered ? tubeLight.offset : track.half - lampOffset
      const h = covered
        ? tubeLight.height
        : onGantry(track, s)
          ? gateLightHeight
          : roadLamps[track.index].height - 0.027
      const [x, y, z] = place(track.nodes[i], side * offset, h)
      banks[side < 0 ? 0 : 1].push({
        s,
        x,
        y,
        z,
        sign: covered ? -1 : 1,
        key: fixtureKey(i, side, covered),
        power: 1,
      })
    }
  }
  return banks
}

// Bracket the car independently on each side. At a pole the departing
// light has zero weight, so changing the pair never flashes, even in reverse.
function bracket(samples: readonly { s: number }[], s: number) {
  let lo = 0,
    hi = samples.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (samples[mid].s <= s) lo = mid + 1
    else hi = mid
  }
  return lo
}

export function sampleLamps(banks: Lamp[][], length: number, s: number, target: Vector4[]) {
  for (let k = 0; k < 2; k++) {
    const lamps = banks[k]
    const j = bracket(lamps, s)
    const prev = lamps[j - 1] ?? lamps[lamps.length - 1]
    const next = lamps[j] ?? lamps[0]
    const mix = smooth(prev.s - (j === 0 ? length : 0), next.s + (j === lamps.length ? length : 0), s)
    target[k * 2].set(prev.x, prev.y, prev.z, prev.sign * (1 - mix) * prev.power)
    target[k * 2 + 1].set(next.x, next.y, next.z, next.sign * mix * next.power)
  }
}

// Capture once when the course loads. The two stops at a portal blend the
// interior over a few metres instead of reflecting the sky deep underground.
export function reflectionLayout(track: Track, low: boolean) {
  const { length } = track
  // Stretch the spacing on long passes. Keep the portals at their exact
  // stations without allocating a new six-face capture every 460 metres.
  const spacing = length > 5000 ? length / 8 : 460
  const sources = [0]
  const stops = [{ s: 0, source: 0, cover: 0 }]
  const capture = (s: number) => sources.push(s) - 1
  let start = 0,
    firstTube = 0
  const outdoor = (end: number) => {
    const samples = low
      ? 0
      : Math.max(0, Math.ceil((end - start) / spacing) - Number(start === 0) - Number(end === length))
    let source = 0
    for (let i = 0; i < samples; i++) {
      const s = start + ((end - start) * (i + 0.5)) / samples
      source = capture(s)
      if (i === 0 && start !== 0) stops.push({ s: start, source, cover: 0 })
      stops.push({ s, source, cover: 0 })
    }
    if (!samples && start !== 0) stops.push({ s: start, source: 0, cover: 0 })
    if (end !== length) stops.push({ s: end, source, cover: 0 })
  }
  for (const [a, b] of track.course.tunnels) {
    outdoor(a * length - 14)
    const source = low && firstTube ? firstTube : capture((a + b) * length * 0.5)
    firstTube ||= source
    stops.push({ s: a * length + 22, source, cover: 1 }, { s: b * length - 22, source, cover: 1 })
    start = b * length + 17
  }
  outdoor(length)
  stops.push({ s: length, source: 0, cover: 0 })
  return { sources, stops }
}

export class RouteLighting {
  readonly lamps: ReturnType<typeof routeLamps>
  layout: ReturnType<typeof reflectionLayout>
  constructor(
    readonly track: Track,
    public low: boolean,
    readonly sign = Infinity
  ) {
    this.lamps = routeLamps(track, sign)
    this.layout = reflectionLayout(track, low)
  }
  setQuality(low: boolean) {
    if (this.low === low) return
    this.low = low
    this.layout = reflectionLayout(this.track, low)
  }
  // Use the mesh's rounded road sample for the opening. Only the nearest
  // portals can affect the view, even when a longer tunnel turns back.
  mouth(progress: number, target: Vector4) {
    const t = this.track
    const s = mod(progress, t.length)
    let best = 114
    target.set(0, 0, 0, 0)
    for (const interval of t.course.tunnels) {
      for (let i = 0; i < 2; i++) {
        const at = interval[i] * t.length
        const distance = Math.abs(s - at)
        if (distance >= best) continue
        const p = t.node(at)
        const x = i ? p.rz : -p.rz,
          z = i ? -p.rx : p.rx
        target.set(x, z, -x * p.x - z * p.z, 1 - smooth(61, 114, distance))
        best = distance
      }
    }
  }
  sample(progress: number, lights: Vector4[], blend: Vector4) {
    const { length } = this.track
    const s = mod(progress, length)
    sampleLamps(this.lamps, length, s, lights)
    const { stops } = this.layout
    const j = bracket(stops, s)
    const a = stops[j - 1],
      b = stops[j]
    const mix = smooth(a.s, b.s, s)
    return blend.set(a.source, b.source, a.source === b.source ? 0 : mix, a.cover + (b.cover - a.cover) * mix)
  }
}
