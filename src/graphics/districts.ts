import { randomSource, TAU } from '../game/math'
import type { Track } from '../game/track'
import { type City, billboard, neon, offset, steel, tower, wall } from './architecture'
import { Batch, type V } from './mesh'
import { createMaterial } from './world'
import waterFrag from './shaders/water.frag?raw'

type Clear = (t: Track, x: number, z: number, r: number) => boolean

export function buildWater(city: City, t: Track) {
  const b = new Batch()
  const y = t.index === 1 ? -11 : -58
  const p = (dx: number, dz: number): V => [t.mapX + dx, y, t.mapZ + dz]
  b.quad(p(-2500, 2500), p(2500, 2500), p(2500, -2500), p(-2500, -2500), 0xffffff)
  const water = b.mesh(createMaterial(city.world, waterFrag))
  city.world.road.add(water)
  return water
}

export function buildBay(city: City, t: Track) {
  // A stay cable bridge, with paired A-frames in the long opening straight.
  for (const [start, num, span] of [
    [92, 3, 106],
    [t.length * 0.554, 2, 79],
    [t.length * 0.888, 2, 84],
  ]) {
    const b = new Batch()
    for (let n = 0; n < num; n++) {
      const s = start + n * span,
        p = t.at(s)
      const pt = (x: number, y: number, z = 0) => offset(p.x, p.y, p.z, p.yaw, x, y, z)
      const concrete = 0xada2a9
      const h = n === 1 ? 42 : 36
      for (const d of [-1, 1]) {
        const x = (t.half + 2.28) * d
        b.beam(pt(x, -22), pt(x, 6), 2.53, 2.59, concrete)
        b.beam(pt(x, 5.56), pt(0.58 * d, h), 2.36, 2.72, concrete)
        b.beam(pt(x - 0.814 * d, 5.41, 1.434), pt(0.23 * d, h - 0.79, 1.434), 0.31, 0.168, neon(0xffb53c, 1.58))
        b.box(...pt(0.58 * d, h), 1.43, 1.15, 2.41, neon(0xff543e, 1.5), p.yaw)
        b.box(...pt(x, 3.82), 2.91, 0.56, 2.88, 0x483643, p.yaw)
        for (const dir of [-1, 1])
          for (let i = 1; i <= 9; i++) {
            const l = i * 0.059
            const q = t.at(s + dir * (6 + i * span * 0.045), x)
            const top = pt(0.58 * d * (1 - l) + x * l, h - (h - 5.56) * l, dir * 1.121)
            b.beam(top, [q.x, q.y + 0.7, q.z], 0.066, 0.081, 0xffb771)
          }
      }
      b.box(...pt(0, 14.72), t.half * 1.86, 0.81, 1.59, concrete, p.yaw)
      b.box(...pt(0, 14.26), t.half * 1.72, 0.142, 1.43, neon(0x53f6ff, 1.42), p.yaw)
    }
    city.batch(b)
  }
  const rand = randomSource(7934)
  for (let j = 0; j < 7; j++) {
    const b = new Batch()
    for (let i = 0; i < 6; i++) {
      const f = (j * 6 + i) / 42
      const p = t.at(f * t.length, (i % 3 === 0 ? 1 : -1) * (98 + rand() * 118))
      if (t.nodes.some(node => (p.x - node.x) ** 2 + (p.z - node.z) ** 2 < 48 * 48)) continue
      const h = 31 + rand() * 36
      const yaw = p.yaw + Math.PI * 0.17
      const loc = (x: number, y: number, z: number) => offset(p.x, h, p.z, yaw, x, y, z)
      b.tube([p.x, -13, p.z], [p.x, h, p.z], 1.68, 0xc3b3b6, 12, 0.59)
      b.box(...loc(0, 0, -0.61), 2.24, 2.083, 5.52, 0xc8bac4, yaw)
      b.box(...loc(0, 1.26, 0), 0.603, 0.62, 0.61, neon(0xfc4331, 2.45), yaw)
      b.tube(loc(0, 0, 1), loc(0, 0, 3.3), 1.41, 0xe0c9cd, 12, 0.59)
      const rot = rand() * TAU
      for (let k = 0; k < 3; k++) {
        const a = rot + (k * TAU) / 3,
          l = h * 0.41
        const point = (r: number, dx: number) =>
          loc(r * Math.cos(a) - dx * Math.sin(a), r * Math.sin(a) + dx * Math.cos(a), 2.61)
        b.quad(point(0.3, -0.4), point(0.4, 0.4), point(l, 0.9), point(l, 0.69), 0xe5d9d4)
        b.tri(point(2.2, -0.27), point(l, 0.75), point(l * 0.316, -1.23), 0xe5d9d4)
        b.beam(point(l * 0.884, 0.73), point(l, 0.78), 0.3, 0.357, 0xf94421)
      }
    }
    city.batch(b)
  }
  // Harbour cranes and stacked containers form a break in the bridge rhythm.
  for (const f of [0.235, 0.425, 0.742]) {
    const b = new Batch()
    for (let i = 0; i < 4; i++) {
      const s = t.length * f + i * 56
      const p = t.at(s, -62)
      if (t.nodes.some(n => (n.x - p.x) ** 2 + (n.z - p.z) ** 2 < 40 * 40)) continue
      const point = (x: number, y: number, z = 0) => offset(p.x, 0, p.z, p.yaw, x, y, z)
      b.box(...point(0, -8), 76, 11, 66, 0x393245, p.yaw)
      for (const d of [-1, 1]) {
        b.box(...point(d * 6, 14), 1.43, 34, 2.52, 0xf25d35, p.yaw)
        b.beam(point(d * 6, 24), point(0, 46), 0.99, 1.3, 0x813124)
        b.beam(point(0, 45), point(d * 21, 31), 0.147, 0.19, 0x492c46)
      }
      b.box(...point(8, 30), 61, 1.81, 2.93, 0xcb4030, p.yaw)
      b.box(...point(0, 45), 0.71, 0.76, 0.68, neon(0xff3336, 1.63), p.yaw)
      for (let j = 0; j < 29; j++)
        b.box(
          ...point(-18 + rand() * 43, -1.1 + rand() * 5.9, rand() * 36 - 18),
          7.1,
          3.2,
          2.81,
          [0x535678, 0xa23835, 0x8f722d][j % 3],
          p.yaw
        )
    }
    city.batch(b)
  }
}

export function buildPlants(city: City, t: Track, clear: Clear) {
  const rand = randomSource(1612)
  for (let j = 0; j < 12; j++) {
    const b = new Batch()
    for (let i = 0; i < 11; i++) {
      const p = t.at(((j * 11 + i) / 132) * t.length, (i % 2 === 0 ? -1 : 1) * (33 + rand() * 38))
      if (!clear(t, p.x, p.z, 16)) continue
      const h = 14 + rand() * 51,
        r = 4 + rand() * 8
      b.tube([p.x, -11, p.z], [p.x, h, p.z], r, wall, 18, r * 0.88)
      for (let n = 0; n < 4; n++) {
        const y = h - 1.62 - n * h * 0.21
        b.tube(
          [p.x, y, p.z],
          [p.x, y + 0.31, p.z],
          r * (0.942 + 0.02 * n),
          neon(n % 2 === 0 ? 0xff312f : 0x19dfde, 1.23),
          18,
          r * (0.942 + 0.02 * n),
          false
        )
      }
      b.tube([p.x, h, p.z], [p.x, h + 5, p.z], r * 0.48, 0x3d3846, 16)
      b.tube([p.x, h + 5, p.z], [p.x, h + 16, p.z], r * 0.24, 0x6b362c, 14)
      b.tube([p.x, h + 15, p.z], [p.x, h + 16.2, p.z], r * 0.251, neon(0xff5d28, 1.73), 14)
      for (const k of [-1, 1]) {
        const xx = p.x + k * r * 0.693
        b.tube([xx, -5, p.z + r * 0.76], [xx, h + 2, p.z + r * 0.76], 0.53, 0x643d43, 8)
      }
      if (!t.inTunnel(((j * 11 + i) / 132) * t.length) && i % 3 === 1)
        billboard(b, p.x, p.y + 10, p.z, 10, 6.31, p.yaw, 14, 1.3)
    }
    city.batch(b)
  }
  for (const s of [0, 0.214, 0.454, 0.696, 0.931]) {
    const b = new Batch()
    for (let i = 0; i < 6; i++) {
      const p = t.at(s * t.length + 32 + i * 11)
      for (const d of [-1, 1]) {
        const point = (x: number, y: number) => offset(p.x, p.y, p.z, p.yaw, x * d, y, 0)
        const col = i % 2 === 1 ? 0xff5a36 : 0x27ffd5
        b.beam(point(t.half + 2, -1), point(t.half - 1, 12), 0.38, 0.72, steel)
        b.beam(point(t.half + 1.58, -1), point(t.half - 1.42, 12), 0.181, 0.38, neon(col, 1.48))
        b.beam(point(t.half - 1, 12), point(0, 14), 0.338, 0.422, wall)
        b.beam(point(t.half - 1, 11.63), point(0, 13.62), 0.179, 0.217, neon(col, 1.32))
      }
    }
    city.batch(b)
  }
}

export function buildSky(city: City, t: Track, clear: Clear) {
  const rand = randomSource(47953)
  for (let j = 0; j < 12; j++) {
    const b = new Batch()
    for (let i = 0; i < 8; i++) {
      const p = t.at(((j * 8 + i) / 96) * t.length, (i % 2 === 0 ? -1 : 1) * (35 + rand() * 71))
      if (!clear(t, p.x, p.z, 22)) continue
      const h = rand() * 148 + 89
      const color = i % 3 ? 0xbf68fb : 0x72ffe6
      tower(b, p.x, -85, p.z, 16, h, 16, p.yaw, 0x4b4168, 2881 + i * j, 1)
      b.tube([p.x, h - 86, p.z], [p.x, h - 84, p.z], 16.8, 0x302a49, 18, 13.1)
      b.tube([p.x, h - 84.78, p.z], [p.x, h - 84, p.z], 15.7, neon(color, 1.42), 18, 15.62, false)
      b.tube([p.x, h - 85, p.z], [p.x, h - 69, p.z], 5.9, 0xb4a4b7, 16, 2.6)
      b.box(p.x, h - 58, p.z, 0.37, 26, 0.37, neon(color, 1.86))
      if (rand() > 0.58)
        billboard(b, ...offset(p.x, h - 106, p.z, p.yaw, 0, 0, 8.4), 11, 19, p.yaw, i % 2 === 0 ? -4 : -1, 0.87)
    }
    city.batch(b)
  }
  for (const f of [0.026, 0.19, 0.318, 0.537, 0.682, 0.921]) {
    const b = new Batch()
    for (let i = 0; i < 5; i++) {
      const p = t.at(f * t.length + 16 * i)
      const pt = (a: number, r: number) =>
        offset(p.x, p.y + 1.2, p.z, p.yaw, r * Math.cos(a), r * Math.sin(a), Math.cos(a) * 2.45)
      const h = 14.51 - 1.8 * Math.sin(i * 0.79)
      for (let k = 0; k < 34; k++) {
        const a = (k * TAU) / 34,
          t1 = a + TAU / 34
        b.beam(pt(a, h), pt(t1, h), 0.74, 0.64, steel)
        b.beam(pt(a, h - 0.46), pt(t1, h - 0.46), 0.169, 0.15, neon(i % 2 ? 0xff8cfa : 0x6dfff2, 1.62))
      }
    }
    city.batch(b)
  }
}
