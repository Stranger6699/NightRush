import { mix, randomSource, TAU } from '../game/math'
import type { Track } from '../game/track'
import type { AuroraTerrain } from './auroraTerrain'
import type { Batch, Surface } from './mesh'
import { place } from './trackside'

type Occupied = (x: number, z: number) => boolean
const granite: Surface = [0x51596a, 30]

// Plough spoil sits on top of the concrete edge. Behind it a windblown
// shelf breaks into a rock cut that buries itself in the height field.
// Keep the endpoint sample in both sections, including across the finish.
function rockCut(
  b: Batch,
  t: Track,
  terrain: AuroraTerrain,
  start: number,
  end: number,
  side: number,
  low: boolean
) {
  const count = Math.ceil((end - start) / (low ? 4 : 2))
  const rows = Array.from({ length: count + 1 }, (_, index) => {
    const k = (start + Math.round(((end - start) * index) / count)) % t.count
    const p = t.nodes[k]
    const at = (offset: number, height: number) => place(p, (t.half + offset) * side, height)
    const ledge = Math.sin(0.29 * k) + 0.8 * Math.sin(0.087 * k + side)
    const wind = Math.sin(1.13 * k + side) * 0.19
    const drop = at(10 + ledge, 0)
    const foot = at(15 + 0.6 * ledge, 0)
    drop[1] = mix(terrain.height(drop[0], drop[2]), p.y, 0.31) - 0.83
    foot[1] = terrain.height(foot[0], foot[2]) - 5
    return [at(1.02, 0.112), at(2.4 + wind, 0.56 + wind), at(6.3 + ledge, 0.05 + 0.35 * ledge + wind), drop, foot]
  })
  b.grid(
    count,
    4,
    (u, v) => {
      const col = Math.min(count - 1, Math.floor(u * count))
      const row = Math.min(3, Math.floor(v * 4))
      const a = rows[col],
        c = rows[col + 1]
      const axis = (k: number) =>
        mix(mix(a[row][k], a[row + 1][k], v * 4 - row), mix(c[row][k], c[row + 1][k], v * 4 - row), u * count - col)
      return [axis(0), axis(1), axis(2)]
    },
    granite,
    [0, 2, 1, 3]
  )
}

// Rounded, split slabs. The square patch runs from the crown to a deeply
// buried skirt, so the same stone can sit on either side of a steep gully.
function outcrop(
  b: Batch,
  terrain: AuroraTerrain,
  x: number,
  z: number,
  r: number,
  yaw: number,
  rand: () => number
) {
  const y = terrain.height(x, z)
  terrain.contact(x, z, 2.27 * r, 0.71)
  const h = 0.53 + 0.52 * rand()
  const phase = TAU * rand()
  const ca = Math.cos(yaw)
  const sa = Math.sin(yaw)
  const divisions = r > 3.25 ? 8 : r < 1.45 ? 4 : 6
  b.grid(
    divisions,
    divisions,
    (u, v) => {
      const dx = 2 * u - 1,
        dz = 2 * v - 1
      const d = Math.max(Math.abs(dx), Math.abs(dz))
      if (!d) return [x, y + h * r, z]
      const radius = Math.hypot(dx, dz)
      const a = Math.atan2(dz, dx)
      const flake = 0.51 * Math.cos(3 * a + phase) + 0.27 * Math.sin(5 * a - 2 * d) + 0.22 * Math.sin(9 * a + phase)
      const scale = ((0.83 * d) / radius + 0.17) * (1 + 0.29 * flake * d)
      const i = dx * scale + 0.16 * d * d
      const j = dz * scale * 0.77
      const split = 0.21 * d * Math.sin(3 * a - phase) + 0.16 * d * flake + 0.087 * Math.sin(7 * dx + 3 * dz)
      const crest = h * (1 - 0.44 * d * d - 0.54 * d ** 4) + split - 2.36 * d ** 9
      return [x + r * (ca * i - sa * j), y + r * crest, z + r * (sa * i + ca * j)]
    },
    granite,
    [0, 4, 1, 5]
  )
}

// Share the forest batches and the same road and building exclusion zones.
// Complete clusters use their station as the seed. Low detail drops loose
// fragments without shifting the parent crag on the skyline.
export function alpineCut(
  b: Batch,
  t: Track,
  terrain: AuroraTerrain,
  start: number,
  end: number,
  occupied: Occupied
) {
  const { low } = terrain
  // Wind scours the high lip above the telescopes. These fractured blades
  // follow the crest, exposing scattered stones lower on the snowfield.
  for (let s = 7690; s < 7758; s += 4) {
    if (s < start || s >= end) continue
    const rand = randomSource(s + 3741)
    const d = 67 + 0.74 * (s - 7690) + rand() * 6
    const p = t.at(s, -d)
    if (!occupied(p.x, p.z)) outcrop(b, terrain, p.x, p.z, 3.7 + rand() * 3.14, -0.72, rand)
    if (low) continue
    for (let j = 0; j < 4; j++) {
      const q = t.at(s + 4.8 * rand(), -29 - rand() * (d - 28))
      if (!occupied(q.x, q.z)) outcrop(b, terrain, q.x, q.z, 0.34 + rand() ** 2 * 1.39, -0.72 + rand() * 0.33, rand)
    }
  }
  for (const side of [-1, 1]) {
    rockCut(b, t, terrain, Math.round(start / t.step), Math.round(end / t.step), side, low)
    for (let s = start; s < end; s += low ? 48 : 24) {
      if (t.inTunnel(s)) continue
      const rand = randomSource(8179 + s * 19 + side)
      const summit = side < 0 && s > 7400 && s < 8020
      const d = summit ? 35 + rand() * 70 : 29 + rand() * 117
      const p = t.at(s + rand() * 17, side * d)
      const y = terrain.height(p.x, p.z)
      if (occupied(p.x, p.z)) continue
      // Prefer the exposed high side and leave ski runs through the village.
      if (!summit && y < p.y + 0.18 * d && rand() > 0.17) continue
      const radius = (1.29 + 4.6 * rand()) * (summit ? 0.82 : 1)
      const angle = 0.8 * Math.sin(s * 0.031) - 0.72
      outcrop(b, terrain, p.x, p.z, radius, angle, rand)
      if (low) continue
      for (let j = 0; j < (summit ? 3 : 1); j++) {
        const x = p.x + (rand() - 0.5) * 21
        const z = p.z + (rand() - 0.5) * 19
        if (!occupied(x, z)) outcrop(b, terrain, x, z, radius * (0.16 + rand() * 0.47), angle + rand() * 0.78, rand)
      }
    }
  }
}
