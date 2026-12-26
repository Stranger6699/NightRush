import { mix, smooth } from '../game/math'
import type { Track } from '../game/track'
import { Batch, type Surface, unit, type V } from './mesh'
import { place } from './trackside'

// All the blocks share a single height field, including the road cut. The same
// triangles support the trees, houses and pylons on both sides of each valley.
const block = 480
const blocks = 12
const stone: Surface = [0x526479, 28]
const tunnelRock: Surface = [0x606b7e, 30]
export type AlpineLight = { width: number; data: Uint8Array }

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

// The first chain frames the village. The second rises across the valley
// from the observatory, above the road's 198 m high point. Keep both in the
// terrain itself so the shoulder, side windows and mirrors see real parallax.
const summits = [
  [-315, -714, 182, 0.81, 0.57],
  [-61, -746, 173, 0.97, 0.68],
  [316, -887, 221, 0.77, 0.82],
  [1150, 684, 335, 0.82, 0.85],
  [1385, 813, 376, 0.79, 0.72],
  [1610, 575, 339, 0.91, 0.71],
  [1695, 627, 386, 0.85, 0.79],
  [1766, 639, 426, 0.85, 0.79],
  [1908, 626, 370, 0.85, 0.96],
]

function relief(x: number, z: number, radius: number) {
  const u = x + 64 * noise(x, z, 218)
  const v = z + 71 * noise(x + 458, z, 283)
  const crag = 1 - Math.abs(noise(u, v, 317))
  const town = smooth(720, 300, Math.hypot(x, z + 530))
  let main = 87 + 109 * noise(u + 396, v + 241, 517) + 96 * crag ** 3 - 70 * town
  for (const [cx, cz, h, sx, sz] of summits) {
    const dx = Math.abs(u - cx) * sx
    const dz = Math.abs(v - cz) * sz
    // The knife edge and its runout have different gradients.
    main = Math.max(main, h - Math.max(dx, dz) - Math.min(dx, dz) * 0.46)
  }
  // The outer chain stays in world space so successive saddles reveal
  // different sides of it. Broad folds branch into smaller erosion fans.
  const rise = smooth(1540, 2410, radius) * smooth(3130, 2670, radius)
  const across = u + v * 0.44 + 61 * noise(u, v, 314)
  const along = v - u * 0.23
  if (rise > 0) {
    const divide = 1 - Math.sqrt(noise(across, along, 768) ** 2 + 0.004)
    const spurs = 1 - Math.sqrt(noise(across + 1431, along, 320) ** 2 + 0.009)
    const mass = 197 + 155 * noise(v, u, 956) + 345 * divide ** 2 + 154 * spurs ** 2
    main = Math.max(main, mass * rise)
  }
  const gullies = Math.abs(noise(across, along, 127))
  const channels = Math.abs(noise(across - 0.12 * along, along + gullies * 38, 53))
  const fissures = Math.abs(noise(u * 1.14 + channels * 14, v * 0.84, 29))
  return main + (0.49 - gullies) * (49 + 52 * rise) + (0.4 - channels) * 27 + (0.38 - fissures) * 12
}

export class AuroraTerrain {
  private readonly step: number
  private readonly count: number
  private readonly x0: number
  private readonly z0: number
  private readonly heights: Float32Array
  private readonly cover: Float32Array
  constructor(
    track: Track,
    readonly low: boolean,
    private readonly light?: AlpineLight
  ) {
    const step = (this.step = low ? 24 : 12)
    const count = (this.count = (blocks * block) / step + 1)
    this.x0 = Math.round(track.mapX / 96) * 96 - (blocks * block) / 2
    this.z0 = Math.round(track.mapZ / 96) * 96 - (blocks * block) / 2
    const elevations = (this.heights = new Float32Array(count * count))
    // Rasterise nearby road samples once. Looking up the closest branch for
    // every vertex by walking the whole twelve-kilometre lap would be costly.
    const bed = new Float32Array(count * count)
    const density = (this.cover = new Float32Array(count * count))
    if (light) {
      // Leave the scanned relief in B/A intact when rebaking R/G.
      for (let i = 0; i < light.data.length; i += 4) light.data[i] = light.data[i + 1] = 255
    }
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
        let h = relief(x, z, Math.hypot(x - track.mapX, z - track.mapZ))
        if (d < 315) {
          const shape =
            (d - 22) * 0.29 * noise(x, z, 113) +
            noise(x, z, 48) * Math.min(9, d / 8) +
            smooth(31, 134, d) * (9 * hash(x, z) + 13 * noise(x - 0.53 * z, z, 64))
          const shoulder = elevations[n] / density[n] + shape
          // Keep even the diagonal of a low-detail cell beneath the deck.
          h = mix(Math.min(shoulder, bed[n] + (d - 29) * 0.97), h, smooth(86, 299, d))
        }
        elevations[n] = Math.max(-11, h)
        density[n] = smooth(34, 165, d)
      }
    }
  }

  // A 3.2 km square in the shared atlas stores contact shadows in red and
  // the inverse of the amber spill in green. Marks come from actual tree
  // and building sites, not a random pattern drifting beneath their feet.
  contact(x: number, z: number, radius: number, shadow: number, warmth = 0) {
    if (!this.light) return
    const { data, width } = this.light
    const scale = width / 3200
    const u = (x + 1200) * scale - 0.5
    const v = (z + 1920) * scale - 0.5
    const r = radius * scale
    for (let j = Math.max(0, Math.ceil(v - r)); j < width && j <= v + r; j++)
      for (let i = Math.max(0, Math.ceil(u - r)); i < width && i <= u + r; i++) {
        const strength = Math.max(0, 1 - ((i - u) ** 2 + (j - v) ** 2) / (r * r)) ** 2
        const k = (j * width + i) * 4
        data[k] = Math.min(data[k], 255 * (1 - shadow * strength))
        if (warmth) data[k + 1] = Math.min(data[k + 1], 255 * (1 - warmth * strength))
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
    const { count, heights, step, cover } = this
    // A block's one-sided slope cuts a visible straight line through snow.
    // Sample both neighbours, including the one in the next block.
    const normalAt = ([x, , z]: V): V => {
      const col = Math.round((x - this.x0) / step)
      const row = Math.round((z - this.z0) / step)
      const k = row * count + col
      const left = heights[col === 0 ? k : k - 1]
      const right = heights[col === count - 1 ? k : k + 1]
      const near = heights[row === 0 ? k : k - count]
      const far = heights[row === count - 1 ? k : k + count]
      return unit([left - right, 2 * step, near - far])
    }
    // Ambient occlusion from neighbouring rises and a longer, moonward
    // horizon. Calculate it once, using shared samples across block joins.
    const shade = ([x, , z]: V): [number, number] => {
      const col = Math.round((x - this.x0) / step)
      const row = Math.round((z - this.z0) / step)
      const k = row * count + col
      if (row < 7 || col < 4 || col > count - 5 || row > count - 5) return [1, cover[k]]
      const y = heights[k]
      const riseAt = (direction: number) => {
        return Math.max(0, heights[k + direction] - y, (heights[k + 4 * direction] - y) * 0.25)
      }
      const rise = (riseAt(1) + riseAt(-1) + riseAt(count) + riseAt(-count)) / step
      const shadow = Math.max(heights[k - 3 * count - 1] - y, (heights[k - 7 * count - 1] - y) * 0.43)
      return [1 - 0.37 * smooth(0.94, 3.6, rise) - 0.33 * smooth(0, 2.1 * step, shadow), cover[k]]
    }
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
          stone,
          shade,
          normalAt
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
  const ridges: V[][] = []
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
      // Weld a corrugated face between the lintel and the first row of
      // the mountain. Fold the crest back to expose ledges for the snow.
      b.grid(
        ground.low ? 40 : 80,
        ground.low ? 6 : 10,
        (u, v) => {
          const col = u * 10
          const i = Math.min(9, Math.floor(col))
          const cell = col - i
          const x = u * 95
          const envelope = Math.min(1, 10 * u, 10 * (1 - u))
          const t = mix(v, Math.min(1, v * 1.25), 0.85 * envelope)
          const axis = (k: number) =>
            mix(mix(lip[i + 1][k], lip[i + 2][k], cell), mix(ridge[i + 1][k], ridge[i + 2][k], cell), t)
          const broken = noise(x + first, v * 7, 3.1)
          const crown = Math.max(0, 1 - Math.abs(v - 0.8) * 5)
          const outward =
            face *
            envelope *
            (crown * 1.36 + Math.sin(v * Math.PI) * (4.6 + 3.7 * broken + 1.12 * noise(x + first, v * 31, 2)))
          const height = envelope * crown * (3.8 + 3.1 * broken + 2.42 * noise(x + first, first, 9.7))
          return [axis(0) - outward * p.rz, axis(1) + height, axis(2) + outward * p.rx]
        },
        tunnelRock
      )
      for (const k of [0, 11]) {
        b.tri(lip[k], lip[k + 1], ridge[k + 1], tunnelRock)
        b.tri(lip[k], ridge[k], ridge[k + 1], tunnelRock)
      }
    }
    ridges.push(ridge)
  }
  // Use a shared grid for the crest. A hard normal on every diagonal
  // turned the snow line into a patchwork above the tunnel entrance.
  // Keep the boundary of each end cap and the skirt in the same place.
  const cuts = ground.low ? 1 : 3
  b.grid(
    12 * cuts,
    rows * cuts,
    (u, v) => {
      const across = 12 * u,
        along = rows * v
      const col = Math.min(11, Math.floor(across))
      const row = Math.min(rows - 1, Math.floor(along))
      const sample = (k: number) => {
        const at = (j: number) => mix(ridges[j][col][k], ridges[j][col + 1][k], across - col)
        return mix(at(row), at(row + 1), along - row)
      }
      const x = sample(0),
        y = sample(1),
        z = sample(2)
      const edge = smooth(0, 1, Math.min(across, 12 - across, along, rows - along))
      const crag = noise(x, z, 11) + 0.43 * noise(x - z, z, 4.6)
      const lip = edge * (3.2 * crag + 1.6 * Math.abs(noise(x, z + x * 0.33, 6.9)))
      return [x, y + lip, z]
    },
    tunnelRock
  )
}
