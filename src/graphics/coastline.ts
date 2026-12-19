import { mix, randomSource, smooth, TAU } from '../game/math'
import type { Track } from '../game/track'
import { type City, neon, tower } from './architecture'
import { Batch, type V } from './mesh'
import { coastEdge, pierGates, quayLevel, segments } from './shoreline'

// Layer two ridges with smaller folds rising away from the water. Integer
// harmonics keep the silhouette continuous where the last sector closes.
function ridge(a: number, back: number) {
  const phase = a + 0.35 * back
  const mass = 78 + 43 * Math.sin(phase * 5) + 21 * Math.cos(phase * 9)
  const relief =
    15 * Math.sin(phase * 21) + 9 * Math.cos(phase * 37) + 4 * Math.sin(phase * 77) + 2.7 * Math.cos(phase * 171)
  return mass + relief + back * 41
}

function districtAt(i: number) {
  const a = (TAU * (i + 0.5)) / segments
  return Math.sin(a * 4 + 0.7) + Math.sin(a * 9) * 0.38
}

function headland(i: number) {
  return districtAt(i) < -0.61 && !pierGates.some(id => id === i)
}

// Follow the outer extent of the actual circuit, leaving the shipping lanes,
// docks and wind farm in open water even around the two ends of the bay.
export function waterfront(city: City, track: Track) {
  const rand = randomSource(1194)
  const count = segments
  const edge = Array.from({ length: count }, (_, i) => coastEdge(track, i))
  const level = quayLevel
  const point = (i: number, setback: number, y: number): V => {
    const p = edge[i % count]
    return [track.mapX + p.x * (p.radius + setback), y, track.mapZ + p.z * (p.radius + setback)]
  }
  for (let block = 0; block < count; block += 12) {
    const b = new Batch()
    for (let i = block; i < block + 12; i++) {
      const j = (i + 1) % count
      const a = (TAU * (i + 0.5)) / count
      const x = point(i, 0, level)
      const z = point(j, 0, level)
      const yaw = Math.atan2(z[2] - x[2], z[0] - x[0])
      const span = Math.hypot(z[2] - x[2], z[0] - x[0])
      const quay = (d: number, h: number): V => [
        (x[0] + z[0]) * 0.5 + d * Math.sin(a),
        level + h,
        (x[2] + z[2]) * 0.5 - d * Math.cos(a),
      ]
      if (headland(i)) {
        // Blend the sloping shoreline back to the exact ends of the
        // neighbouring sea walls. The same mesh leaves foam in the coves.
        const left = headland((i + count - 1) % count)
        const right = headland(j)
        b.grid(
          15,
          13,
          (u, v) => {
            const fade = (left ? 1 : smooth(0, 0.8, u)) * (right ? 1 : smooth(0, 0.8, 1 - u))
            const angle = (TAU * (i + u)) / count
            const shore = Math.min(1, 13 * v)
            const inland = Math.max(0, (13 * v - 1) / 12)
            const shear = angle + 0.029 * inland + 0.004 * Math.sin(17 * inland + 31 * angle)
            const fold = Math.sin(angle * 47) + 0.52 * Math.sin(angle * 151) + 0.33 * Math.cos(angle * 291)
            const cape = 23 + 8 * Math.sin(angle * 24) + 5 * fold
            const bank = -5 * (1 - shore) + 218 * inland ** 1.5
            const run = bank - fade * cape * (1 - inland)
            const gullies = 2.6 * Math.cos(shear * 184) + 1.44 * Math.sin(shear * 397 - 15 * inland)
            const relief = (21 + 13 * Math.cos(13 * angle) + 5 * fold + gullies) * Math.sin(Math.PI * inland)
            const y = mix(-12, level, shore) + fade * (relief + 1.7 * fold * shore * (1 - inland))
            const p = point(i, run, y),
              q = point(j, run, y)
            return [mix(p[0], q[0], u), y, mix(p[2], q[2], u)]
          },
          [0x353347, 26]
        )
      } else {
        b.quad(point(i, -5, -12), point(j, -5, -12), z, x, 0x403a4e)
        b.quad(x, z, point(j, 218, level), point(i, 218, level), 0x504659)
      }
      for (let layer = 0; layer < 2; layer++) {
        b.grid(
          8,
          3,
          (u, v) => {
            const a = (TAU * (i + u)) / count
            const base = edge[i].radius * (1 - u) + edge[j].radius * u
            const h = ridge(a + 0.06 * (1 - v), layer)
            const r = base + (layer ? 285 : 150) + v * (102 + 18 * Math.sin(17 * a + layer))
            return [track.mapX + Math.sin(a) * r, level + Math.max(18, h) * v, track.mapZ - Math.cos(a) * r]
          },
          [layer ? 0x685378 : 0x312e45, 25]
        )
      }
      const district = districtAt(i)
      const gate = pierGates.some(id => id === i)
      if (headland(i)) continue
      const width = gate ? (span - 13) / 2 : span
      for (const side of gate ? [-1, 1] : [0]) {
        const length = side * (span - width) * 0.5
        const wall = quay(1.7, 0.58)
        wall[0] += Math.cos(yaw) * length
        wall[2] += Math.sin(yaw) * length
        b.box(...wall, width, 1.25, 2.8, 0x938096, yaw)
        b.box(wall[0], wall[1] + 0.8, wall[2], width * 0.94, 0.34, 0.87, neon(0xffb977, 1.24), yaw)
      }
      for (let row = 0; row < 3; row++) {
        if (rand() < 0.14 || (gate && row === 0)) continue
        const spacing = (TAU * (Math.min(edge[i].radius, edge[j].radius) + row * 60)) / count
        const size = Math.min(spacing - 4, (23 + 26 * rand()) * (row === 0 ? 0.69 : 1))
        const height = row === 0 ? 8 + rand() * 19 : 24 + Math.max(26, 64 + district * 59) * rand() ** 1.5 * row
        const center = quay([34, 93, 157][row] + rand() * 4, -0.1)
        tower(
          b,
          ...center,
          size,
          height,
          size * 0.86,
          a,
          [0x65465a, 0x48405b, 0x303857][row],
          37 * i + row,
          row ? 1 : 0
        )
      }
    }
    city.batch(b)
  }
}
