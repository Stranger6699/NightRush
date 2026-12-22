import { Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry } from 'three'
import { randomSource } from '../game/math'
import type { RiftRoute } from '../game/rift'
import type { RoadPoint, Track } from '../game/track'
import { vergePoint, type RiftTear } from './riftWindows'

// Two folded facets share a long broken edge. Instance them at different
// depths around the tears, all in one draw, without any per-frame uploads.
export function riftShards(track: Track, route: RiftRoute, windows: RiftTear[], cracks: RiftTear[]) {
  const origins: number[] = []
  const chips: number[] = []
  const flights: number[] = []
  // Express the throw in road coordinates so chips fly away from the
  // racing line, even on a bend or on the back of a gate in the mirror.
  const launch = (p: RoadPoint, across: number, along: number, up: number) => {
    flights.push(p.rx * across + p.rz * along, up, p.rz * across - p.rx * along)
  }
  const scatter = (w: RiftTear, large: boolean) => {
    const random = randomSource(Math.floor(w.seed * 30001))
    const count = large ? 18 + Math.floor(random() * 8) : 2 + Math.floor(random() * 3)
    for (let i = 0; i < count; i++) {
      const side = i % 2 ? -1 : 1
      const v = 0.1 + random() * 0.8
      const across = large ? 0.27 + random() * 0.11 - 0.46 * Math.abs(v - 0.5) : 0.06 + random() * 0.15
      const p = vergePoint(track, w, 0.5 + side * across, v)
      const size = (large ? 0.32 : 0.15) + w.height * 0.067 * random() ** 2
      origins.push(p.x, p.y, p.z, size)
      chips.push(random() * 96, w.s, w.stage, Number(large))
      const reach = w.height * (0.09 + random() * 0.16)
      launch(p, w.side * reach * 0.41, side * reach, (v - 0.25 + random() * 0.36) * reach)
    }
  }
  for (const w of windows) scatter(w, true)
  for (const w of cracks) scatter(w, false)
  for (const gate of route.gates) {
    if (gate.from !== track && gate.to !== track) continue
    const reverse = gate.to === track
    const s = reverse ? gate.targetS : gate.s
    const random = randomSource(Math.round(gate.progress * 100000))
    for (let i = 0; i < 64; i++) {
      const roof = i >= 34
      const x = roof ? random() * 2 - 1 : (i % 2 ? -1 : 1) * (0.94 + random() * 0.18)
      const y = roof ? 10.4 - Math.abs(x) * 3.7 + random() * 1.4 : 2.25 + random() * 5.6
      const p = track.at(s + random() * 2.2 - 1.1, x * track.half)
      origins.push(p.x, p.y + y, p.z, 0.29 + random() ** 2 * 1.05)
      chips.push(random() * 96, s, gate.index + Number(reverse), reverse ? 3 : 2)
      const across = x * (roof ? 2.6 : 1.8 + random() * 2.4)
      const up = roof ? 1.6 + random() * 2.1 : random() * 2.6
      launch(p, across, (reverse ? 1 : -1) * (0.55 + random() * 3.3), up)
    }
  }
  const geometry = new InstancedBufferGeometry()
  geometry.setAttribute(
    'position',
    new Float32BufferAttribute(
      [0, 0.69, 0, -0.28, -0.18, -0.23, 0, -0.52, 0.03, 0, 0.69, 0, 0, -0.52, 0.03, 0.21, -0.31, -0.12],
      3
    )
  )
  geometry.setAttribute('uv', new Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 2))
  geometry.setAttribute('aOrigin', new InstancedBufferAttribute(new Float32Array(origins), 4))
  geometry.setAttribute('aChip', new InstancedBufferAttribute(new Float32Array(chips), 4))
  geometry.setAttribute('aFlight', new InstancedBufferAttribute(new Float32Array(flights), 3))
  geometry.instanceCount = chips.length / 4
  return geometry
}
