import { mix, randomSource, smooth, TAU } from '../game/math'
import type { Track } from '../game/track'
import { type City, neon, tower } from './architecture'
import { Batch, type V } from './mesh'
import { coastEdge, pierGates, quayLevel, segments } from './shoreline'

// Layer two ridges with smaller folds rising away from the water. Integer
// harmonics keep the silhouette continuous where the last sector closes.
function ridge(a: number, back: number) {
  const phase = a + 0.35 * back
  const mass = 31 + 15 * Math.sin(phase * 5) + 10 * Math.cos(phase * 9)
  const relief =
    7 * Math.sin(phase * 21) + 4 * Math.cos(phase * 37) + 3.3 * Math.sin(phase * 77) + 1.9 * Math.cos(phase * 171)
  const teeth = Math.sin(301 * phase) + 0.61 * Math.sin(423 * phase)
  return mass + relief + teeth + back * 21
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
          11,
          4,
          (u, v) => {
            const a = (TAU * (i + u)) / count
            const base = edge[i].radius * (1 - u) + edge[j].radius * u
            const bend = a + (1 - v) * (0.034 + 0.016 * Math.sin(41 * a + layer))
            const h = ridge(bend, layer)
            const spine = Math.sin(73 * bend) + 0.47 * Math.sin(157 * bend)
            const r = base + (layer ? 282 : 188) + v * (107 + 19 * Math.sin(17 * a + layer) + 12 * spine)
            const profile = Math.max(6, h) * v + (8 + 6 * spine) * Math.sin(Math.PI * v)
            return [track.mapX + Math.sin(a) * r, level + profile, track.mapZ - Math.cos(a) * r]
          },
          [layer ? 0x493950 : 0x20232e, 25]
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
        // Individual quay lamps leave open water between pools of light.
        for (let k = -1; k <= 1; k++) {
          const d = k * width * 0.37
          b.box(
            wall[0] + d * Math.cos(yaw),
            wall[1] + 0.93,
            wall[2] + d * Math.sin(yaw),
            0.61,
            0.63,
            0.67,
            neon(0xffba6c, 1.68)
          )
        }
      }
      // Keep the cranes on the skyline. The sparse tall clusters are set
      // behind low industrial sheds, away from the open approaches at sea.
      for (let row = 0; row < 3; row++) {
        if (rand() < 0.17 || (gate && row === 0)) continue
        const spacing = (TAU * (Math.min(edge[i].radius, edge[j].radius) + row * 60)) / count
        const size = Math.min(spacing - 4, (11 + 12 * rand()) * (row === 0 ? 1.43 : 1))
        const town = smooth(0.51, 1.2, district)
        const height = row === 0 ? 4 + rand() * 8 : 9 + (7 + 26 * town) * (0.48 + 0.52 * rand()) * row
        const center = quay([36, 114, 176][row] + rand() * 4, -0.1)
        if (!row) {
          const rnd = randomSource(3947 + 117 * i)
          b.box(
            center[0],
            center[1] + height * 0.5,
            center[2],
            size,
            height,
            size * 0.87,
            [0x51414a, 0x37384c, 0x605452][i % 3],
            a
          )
          b.box(center[0], center[1] + height, center[2], size + 0.86, 0.62, size * 0.9, 0x292830, a)
          const wall = (u: number, y: number): V => [
            center[0] + Math.cos(a) * u - Math.sin(a) * (size * 0.435 + 0.11),
            center[1] + y,
            center[2] + Math.sin(a) * u + Math.cos(a) * (size * 0.435 + 0.11),
          ]
          const bays = Math.floor(size / 4.11)
          for (let j = 0; j < bays; j++) {
            const d = size * ((j + 0.5) / bays - 0.5)
            const light = rnd() > 0.66 ? neon(0xffb76a, 0.64 + 0.65 * rnd()) : 0x18202e
            b.quad(
              wall(d - 1.38, height - 2.12),
              wall(d + 1.38, height - 2.12),
              wall(d + 1.38, height - 1.37),
              wall(d - 1.38, height - 1.37),
              light
            )
          }
          if (height > 6.2) {
            const x = size * (rnd() - 0.5) * 0.57
            b.quad(wall(x - 1.89, 0), wall(x + 1.89, 0), wall(x + 1.89, 3.18), wall(x - 1.89, 3.18), 0x312838)
            b.box(...wall(x, 3.44), 1.24, 0.29, 0.61, neon(0xffbe77, 1.42), a)
          }
          if (rnd() > 0.59) {
            b.box(center[0], center[1] + height + 1.31, center[2], 2.43, 2.44, 3.83, 0x47434c, a)
            b.box(center[0], center[1] + height + 3.43, center[2], 0.83, 2.52, 0.84, 0x27242c, a)
          }
          continue
        }
        tower(
          b,
          ...center,
          size,
          height,
          size * 0.86,
          a,
          [0x65465a, 0x48405b, 0x303857][row],
          37 * i + row,
          row === 2 ? 1 : 0
        )
      }
    }
    city.batch(b)
  }
}
