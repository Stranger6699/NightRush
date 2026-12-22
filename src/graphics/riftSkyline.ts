import { InstancedBufferAttribute, InstancedBufferGeometry, Float32BufferAttribute } from 'three'
import { clamp, randomSource } from '../game/math'
import type { Track } from '../game/track'

// Each site is a fixed piece of the landscape. A gap in the street, a bend
// or a view out across the bay is a good place to see one. The camera never
// moves or rotates it, even in a replay, reflection or another driver's view.
export function skylineSites(track: Track, seed: number) {
  const random = randomSource(seed ^ ((track.index + 1) * 0x276ab32))
  const street = track.index === 0
  const city = street || track.index === 3
  const sites = []
  for (const far of [true, false]) {
    const spacing = far ? 286 : street || track.index === 2 ? 72 : city ? 103 : 141
    const count = Math.ceil(track.length / spacing)
    let side = random() < 0.5 ? -1 : 1
    for (let i = 0; i < count; i++) {
      const s = (track.length * (i + random() * 0.54)) / count
      if (track.inTunnel(s)) continue
      const p = track.at(s)
      if (random() < 0.78) side *= -1
      const distance = far ? 318 + 247 * random() : street ? 92 + 55 * random() : 144 + random() * 117
      const bearing =
        p.yaw + side * (far ? 0.23 + random() * 0.72 : city ? 0.021 + random() * 0.15 : 0.14 + random() * 0.51)
      const tilt = (random() < 0.5 ? -1 : 1) * ((far ? 0.62 : 0.19) + 0.83 * random())
      const yaw = bearing + (random() - 0.5) * 0.78
      const span = distance * ((far ? 0.34 : 0.24) + 0.19 * random())
      const x = p.x + Math.sin(bearing) * distance
      const z = p.z - Math.cos(bearing) * distance
      const angle = (far ? 0.24 : 0.14) + random() * 0.146 + clamp(p.pitch, -0.06, 0.1)
      // The other side of a valley can carry a higher stretch of the road.
      // Lift a whole fault clear of it, including the tips and loose glass.
      let ground = p.y
      const radius = (0.61 * span + 24) ** 2
      for (let j = 0; j < track.count; j += 7) {
        const q = track.nodes[j]
        if (q.y > ground && (x - q.x) ** 2 + (z - q.z) ** 2 < radius) ground = q.y
      }
      const bottom = span * (0.51 * Math.cos(tilt) + 0.19 * Math.abs(Math.sin(tilt)))
      const y = Math.max(ground + 12 + bottom, p.y + 3 + distance * angle)
      sites.push({ x, y, z, yaw, tilt, span, distance, far, phase: random(), vista: Math.floor(random() * 4) })
    }
  }
  return sites
}

// All the openings and their detached, tumbling facets share a draw call.
// A positive local z identifies a shard, with barycentric xy for its rim.
export function skylineGeometry(track: Track, seed: number, views: number) {
  const sites = skylineSites(track, seed)
  const g = new InstancedBufferGeometry()
  const vertices = [-0.42, -0.52, 0, 0.42, -0.52, 0, -0.42, 0.52, 0, 0.42, 0.52, 0]
  const indices = [0, 1, 2, 2, 1, 3]
  for (let i = 1; i <= 24; i++) {
    const at = vertices.length / 3
    vertices.push(0, 0, i, 1, 0, i, 0, 1, i)
    indices.push(at, at + 1, at + 2)
  }
  g.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  g.setIndex(indices)
  const origins = [],
    poses = [],
    data = []
  for (const site of sites) {
    const { x, y, z, yaw, tilt, span, phase, distance, vista, far } = site
    origins.push(x, y, z, span)
    poses.push(Math.cos(yaw), Math.sin(yaw), Math.cos(tilt), Math.sin(tilt))
    data.push(phase, distance, vista % views, Number(far))
  }
  g.setAttribute('aOrigin', new InstancedBufferAttribute(new Float32Array(origins), 4))
  g.setAttribute('aPose', new InstancedBufferAttribute(new Float32Array(poses), 4))
  g.setAttribute('aSite', new InstancedBufferAttribute(new Float32Array(data), 4))
  g.instanceCount = sites.length
  return g
}
