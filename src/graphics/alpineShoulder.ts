import { randomSource } from '../game/math'
import { lampStride } from '../game/roadLighting'
import type { Track } from '../game/track'
import type { Batch, Surface, V } from './mesh'

const snow: Surface = [0xd8ebff, 40]

// A cut bank between the outer lane stripe and the armco. Use the wrapped
// node for both sides of a join, even at the lap seam. The U coordinate
// follows the lamp spacing so the warm patches stay under their luminaires.
export function snowbank(b: Batch, t: Track, i: number, side: number) {
  const profile = (index: number) => {
    const k = index % t.count
    const p = t.nodes[k]
    const rough = Math.sin(k * 1.47 + side) * 0.5 + Math.sin(k * 2.37 - side) * 0.5
    const drift = Math.sin(k * 0.24 + side * 1.9)
    const h = 0.347 + 0.075 * drift + 0.133 * rough
    const cap = 0.071 + 0.032 * Math.sin(k * 0.83) - 0.029 * rough
    const at = (x: number, y: number): V => [
      p.x + p.rx * side * (t.half + x),
      p.y + y,
      p.z + p.rz * side * (t.half + x),
    ]
    return [
      at(-0.563 - 0.086 * drift - 0.122 * rough, -0.024),
      at(-0.31 - rough * 0.108, h * (0.72 + 0.118 * Math.sin(k * 2.8))),
      at(-0.063 + 0.083 * rough, h),
      at(0.52, 0.14),
      // A separate lip on the upper rolled rib. Curl it over the metal
      // without obscuring the reflectors on the posts below.
      at(0.145, 0.802),
      at(0.136 - 0.68 * cap, 0.852 + 0.35 * cap),
      at(0.255 + 0.039 * rough, 0.86 + cap),
      at(0.35, 0.86),
    ]
  }
  const a = profile(i)
  const c = profile(i + 1)
  const u = i / lampStride + (side < 0 ? 0.5 : 0)
  const v = side < 0 ? 0 : 4
  for (let k = 0; k < 3; k++)
    b.quad(a[k], c[k], c[k + 1], a[k + 1], snow, [u, v + k, u + 1 / lampStride, v + k + 1])
  b.quad(a[4], c[4], c[5], a[5], snow, [u, v + 3.14, u + 1 / lampStride, v + 3.39])
  b.quad(a[5], c[5], c[6], a[6], snow, [u, v + 3.39, u + 1 / lampStride, v + 3.74])
  b.quad(a[6], c[6], c[7], a[7], snow, [u, v + 3.74, u + 1 / lampStride, v + 3.99])
}

// Low wedges of loose snow at the foot of the plough cut. Project each end
// onto the same two sections as the road, including its change of gradient.
export function ploughDebris(b: Batch, t: Track, i: number, side: number) {
  const random = randomSource((i + 1) * 1877 + side * 308)
  const p = t.nodes[i]
  const q = t.nodes[(i + 1) % t.count]
  const at = (f: number, edge: number, h: number): V => {
    const x = side * (t.half - edge)
    return [
      p.x + x * p.rx + f * (q.x - p.x + x * (q.rx - p.rx)),
      p.y + h + f * (q.y - p.y),
      p.z + x * p.rz + f * (q.z - p.z + x * (q.rz - p.rz)),
    ]
  }
  const v = side < 0 ? 0 : 4
  const count = random() < 0.43 ? 2 : 1
  for (let j = 0; j < count; j++) {
    const f = (j + 0.31 + random() * 0.38) / count
    const r = 0.024 + random() * 0.115
    const edge = 0.51 + random() * 0.24
    const tip = at(f, edge, r * 1.15)
    const a = at(f - r, edge + r * 0.29, -0.012)
    const c = at(f + 0.78 * r, edge - 0.02, -0.012)
    const u = (i + f) / lampStride + (side < 0 ? 0.5 : 0)
    const span = r / lampStride
    b.quad(tip, a, at(f - 0.1 * r, edge + 1.41 * r, -0.012), c, snow, [u, v + 0.83, u - span, v + 0.26])
    b.quad(tip, c, at(f + 0.2 * r, edge - 1.76 * r, -0.012), a, snow, [u, v + 0.83, u + span, v + 1.49])
  }
}
