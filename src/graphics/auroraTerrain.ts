import { mix, smooth } from '../game/math'
import type { Track } from '../game/track'
import { Batch, type Surface, type V } from './mesh'
import { place } from './trackside'

// All the blocks share a single height field, including the road cut. The same
// triangles support the trees, houses and pylons on both sides of each valley.
const block = 480
const blocks = 12
const stone: Surface = [0x526479, 28]
const tunnelRock: Surface = [0x8695a9, 30]

function hash(x: number, z: number) {
  let h = Math.imul(x, 1597334677) ^ Math.imul(z, 3812015801)
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d)
  return (h ^ (h >>> 15)) / 0x80000000
}

function noise(x: number, z: number, size: number) {
  const i = Math.floor(x / size)
  const j = Math.floor(z / size)
  const u = smooth(0, 1, x / size - i)
  const v = smooth(0, 1, z / size - j)
  return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v)
}

// Wind the ridgelines away from the axes of the grid. Two sharper, unequal
// summits frame the start straight and the descent back into the village.
function relief(x: number, z: number) {
  const u = x + 83 * noise(x, z, 218)
  const v = z + 97 * noise(x + 458, z, 283)
  const crag = 1 - Math.abs(noise(u, v, 355))
  const main = 112 + 144 * noise(u + 396, v + 241, 517) + 100 * crag ** 3
  const west = 149 - Math.hypot((u + 73) * 0.9, (v + 845) * 0.67)
  const east = 215 - Math.hypot((u - 316) * 0.77, (v + 887) * 0.82)
  const town = smooth(720, 300, Math.hypot(x, z + 530))
  return Math.max(main - 58 * town, west, east) + 39 * noise(u, v, 96) + 16 * noise(x, z, 46) + 8 * hash(x, z)
}

export class AuroraTerrain {
  private readonly step: number
  private readonly count: number
  private readonly x0: number
  private readonly z0: number
  private readonly heights: Float32Array
  constructor(track: Track, low: boolean) {
    const step = (this.step = low ? 24 : 16)
    const count = (this.count = (blocks * block) / step + 1)
    this.x0 = Math.round(track.mapX / 96) * 96 - (blocks * block) / 2
    this.z0 = Math.round(track.mapZ / 96) * 96 - (blocks * block) / 2
    const elevations = (this.heights = new Float32Array(count * count))
    // Rasterise nearby road samples once. Looking up the closest branch for
    // every vertex by walking the whole twelve-kilometre lap would be costly.
    const bed = new Float32Array(count * count)
    const density = new Float32Array(count * count)
    const distance = new Float32Array(count * count).fill(Infinity)
    const reach = Math.ceil(320 / step)
    for (let k = 0; k < track.count; k += 4) {
      const p = track.nodes[k]
      const u = (p.x - this.x0) / step
      const v = (p.z - this.z0) / step
      const s = track.step * k
      // Switch the exposed side at the saddles. Leave a broad terrace for
      // the village on both sides of the start/finish line.
      const town = smooth(640, 235, Math.min(s, track.length - s))
      const bank = (0.56 * Math.sin(s / 322) + 0.22 * Math.cos(s / 138)) * (1 - town)
      for (let j = Math.ceil(v - reach); j <= v + reach; j++) {
        const dz = (j - v) ** 2
        for (let i = Math.ceil(u - reach); i <= u + reach; i++) {
          const d = Math.sqrt((i - u) ** 2 + dz) * step
          if (d >= 320) continue
          const n = j * count + i
          if (d < distance[n]) {
            distance[n] = d
            bed[n] = p.y
          }
          // A saddle belongs to both switchbacks. Blend their shoulders by
          // distance rather than stepping abruptly from one level to another.
          const side = (((i - u) * p.rx + (j - v) * p.rz) * step) / Math.max(d, 1)
          const slope = 0.17 - town * 0.09 + side * bank
          const weight = ((320 - d) / (200 + d * d)) ** 2
          elevations[n] += weight * (p.y - 6 + (d - 22) * slope)
          density[n] += weight
        }
      }
    }
    for (let j = 0; j < count; j++) {
      for (let i = 0; i < count; i++) {
        const x = this.x0 + i * step
        const z = this.z0 + j * step
        const n = j * count + i
        const d = distance[n]
        let h = relief(x, z)
        if (d < 315) {
          const shape = (d - 22) * 0.29 * noise(x, z, 113) + noise(x, z, 48) * Math.min(9, d / 8)
          const shoulder = elevations[n] / density[n] + shape
          // Keep even the diagonal of a low-detail cell beneath the deck.
          h = mix(Math.min(shoulder, bed[n] + (d - 29) * 0.97), h, smooth(95, 315, d))
        }
        elevations[n] = Math.max(-11, h)
      }
    }
  }

  height(x: number, z: number) {
    const u = (x - this.x0) / this.step
    const v = (z - this.z0) / this.step
    const i = Math.min(Math.floor(u), this.count - 2)
    const j = Math.min(Math.floor(v), this.count - 2)
    const a = u - i
    const b = v - j
    const n = j * this.count + i
    const h = this.heights
    // Batch.grid splits each square from (0,0) to (1,1).
    return (
      h[n] * (1 - Math.max(a, b)) +
      h[n + this.count + 1] * Math.min(a, b) +
      (a > b ? h[n + 1] * (a - b) : h[n + this.count] * (b - a))
    )
  }

  build(emit: (batch: Batch) => void) {
    const size = block / this.step
    for (let j = 0; j < blocks; j++) {
      for (let i = 0; i < blocks; i++) {
        const b = new Batch()
        b.grid(
          size,
          size,
          (u, v) => {
            const x = this.x0 + (i + u) * block
            const z = this.z0 + (j + v) * block
            return [x, this.height(x, z), z]
          },
          stone
        )
        emit(b)
      }
    }
  }
}

// Cap each tunnel with a separate rock shell. The inside of the arch stays
// above the fans and the stepped rock face meets the steel portal on both ends.
export function tunnelRidge(b: Batch, t: Track, ground: AuroraTerrain, start: number, end: number) {
  const first = Math.round((start * t.length) / t.step)
  const last = Math.round((end * t.length) / t.step)
  const rows = Math.ceil((last - first) / 4)
  const half = t.half + 2.75
  let previous: V[] = []
  for (let i = 0; i <= rows; i++) {
    const p = t.nodes[first + Math.round(((last - first) * i) / rows)]
    const rise = Math.sin((Math.PI * i) / rows)
    const face = i === 0 ? 1 : i === rows ? -1 : 0
    const ridge: V[] = []
    for (let k = -6; k <= 6; k++) {
      const dx = (Math.abs(k) === 6 ? 12 : 9.5) * k + 2.9 * hash(i, k)
      const shoulder = Math.abs(k) / 6
      const h = 30 + 59 * rise + 13 * noise(p.x + dx, p.z - dx * 0.54, 55)
      const top = face
        ? 31 - 25 * (k / 5) ** 2 + 2.4 * hash(first, k)
        : Math.max(10.9, h * (1 - shoulder ** 1.75) + 5.4 * hash(k, i))
      // Keep the rock cut planar above the lintel, even at the narrow
      // triangles that spread out from each corner of the opening.
      const back = face * Math.min(0, (10.11 - top) * 0.23)
      const q = place(p, dx, top, back)
      if (Math.abs(k) === 6) q[1] = ground.height(q[0], q[2]) - 14
      ridge.push(q)
    }
    if (face) {
      const lip = ridge.map((_, k) => place(p, ((k - 6) * half) / 4, 10.11))
      for (const side of [-1, 1]) {
        lip[6 + side * 5] = place(p, side * half, -1)
        lip[6 + side * 6] = place(p, side * half, -124)
        const wall = (f: number, y: number) => place(p, side * (half + 9.6 * f), y, face * (0.72 + 7.8 * f))
        b.quad(wall(0, -16), wall(1, -16), wall(1, 3.6), wall(0, 9.87), [0x71829c, 6])
        b.beam(wall(0, 9.82), wall(1, 3.55), 0.86, 0.55, 0xb7d7ec)
        for (const f of [0.31, 0.64, 0.98]) {
          const h = 9.87 - 6.27 * f
          b.beam(wall(f, -16), wall(f, h), 0.82, 0.96, 0x515869)
          b.beam(wall(f, h - 1.07), wall(f, h - 0.61), 0.9, 1.01, [0xffba62, 2, 1.21])
        }
      }
      for (let k = 0; k < 12; k++) {
        b.tri(lip[k], lip[k + 1], ridge[k + 1], tunnelRock)
        b.tri(lip[k], ridge[k], ridge[k + 1], tunnelRock)
      }
    }
    if (i)
      for (let k = 0; k < 12; k++) {
        b.tri(previous[k], ridge[k], ridge[k + 1], tunnelRock)
        b.tri(previous[k], previous[k + 1], ridge[k + 1], tunnelRock)
      }
    previous = ridge
  }
}
