import { billboard, type City, dark, neon, offset, panel, steel, tower, wall } from './architecture'
import { Batch, type V } from './mesh'
import { randomSource, TAU } from '../game/math'

// An open roof at the edge of Central. Rear and side blocks remain modelled
// because the player can turn the camera through 360 degrees in the garage.
export function buildShowroom(city: City) {
  const b = new Batch()
  const A = 0.74
  const loc = (x: number, y: number, depth: number): V => offset(0, 0, 0, A, x, y, -depth)
  const rand = randomSource(87233)
  city.skyline(0, 0, 174, -33, 30381, 310)
  for (let i = 0; i < 52; i++) {
    const a = (TAU * (i + 0.57)) / 52
    const r = 89 + rand() * 92
    const x = Math.sin(a) * r,
      z = -Math.cos(a) * r
    const col = [0x161832, 0x2e2853, 0x212543, 0x193048][i % 4]
    const h = rand() * 93 + 37
    tower(b, x, -28, z, 12 + rand() * 15, h, 16 + rand() * 9, a, col, i * 179 + 1, 2)
    if (i % 3 === 1) billboard(b, ...offset(x, 0, z, a, -4, h * 0.31, 15), 4.6, 16, a, i % 7, 0.97)
  }
  const addBlock = (x: number, d: number, w: number, h: number, angle: number, seed: number, color: number) => {
    const center = loc(x, -12, d)
    tower(b, ...center, w, h + 12, w * 0.64, A + angle, color, seed, 2)
    return (cx: number, cy: number, cz = 0) => offset(...center, A + angle, cx, cy + 12, w * 0.32 + 0.48 + cz)
  }
  const east = addBlock(19.8, 61, 22, 59, 0.27, 1618, 0x14162b)
  billboard(b, ...east(-4.3, 8.8, 0.5), 7.25, 13.7, A + 0.27, -1, 0.92)
  billboard(b, ...east(1.02, 8, 0.56), 2.22, 12.62, A + 0.27, 0, 1.31)
  billboard(b, ...east(-3.84, 17.72, 0.4), 9.42, 2.75, A + 0.27, 15, 1.13)
  for (let i = 0; i < 4; i++)
    b.box(...east(-8.56 - i * 0.49, 10, 0.25), 0.126, 22, 0.37, neon(0xee2a88, 1.12), A + 0.27)
  const mid = addBlock(-24.8, 112, 22, 74, 0.32, 710, 0x171e39)
  billboard(b, ...mid(-3.81, 12), 6.67, 14, A + 0.32, -2, 0.78)
  billboard(b, ...mid(2.4, 24.8), 3.48, 21, A + 0.32, 2, 1.38)
  for (let j = 0; j < 4; j++) b.box(...mid(5.1 + j * 0.7, 10), 0.16, 27, 0.21, neon(0x4aa5ff, 1.42), A + 0.32)
  const left = addBlock(-21.6, 49, 15, 54, -0.23, 444, 0x191e34)
  billboard(b, ...left(2.78, 8.54), 2.69, 12.3, A - 0.23, 1, 1.42)
  billboard(b, ...left(-3.81, 17.41), 4.76, 9.76, A - 0.23, -4, 0.81)
  billboard(b, ...left(-1.32, 5.34), 7.41, 2.19, A - 0.23, 8, 1.13)
  const front = addBlock(-22.9, 28, 14, 33, 0.72, 122, 0x0e1428)
  billboard(b, ...front(2.3, 7.64), 3.18, 14.7, A + 0.72, 6, 1.26)
  billboard(b, ...front(-2.43, 9.2), 4.36, 8.62, A + 0.72, -3, 1.11)
  const right = addBlock(26.4, 37, 20, 65, -0.78, 914, 0x1a1f37)
  billboard(b, ...right(-6.2, 7.15), 2.24, 10.14, A - 0.78, 5, 1.57)
  billboard(b, ...right(0.91, 16.37), 9.18, 19, A - 0.78, -4, 1.08)
  // Street level lighting, shopfronts and pedestrian galleries.
  for (const side of [-1, 1]) {
    const angle = A + side * 1.43
    for (let i = 0; i < 5; i++) {
      const pt = loc(side * (14 + 0.51 * i), 0, 21 - 13 * i)
      const p = (x: number, y: number, z: number) => offset(...pt, angle, x, y, z)
      tower(b, ...p(0, -3, -5), 10.8, 21 + rand() * 32, 10, angle, 0x1b1b32, i + 71, 2)
      b.box(...p(0, 2.38, 0), 10.82, 4.77, 0.62, dark, angle)
      for (const j of [-1, 0, 1]) {
        panel(b, ...p(j * 3.43, 1.49, 0.39), 2.96, 2.82, angle, [0x343251, 6])
        b.box(...p(j * 3.43, 3.18, 0.51), 3.35, 0.052, 0.132, neon(j === 0 ? 0xcfffff : 0xfd4072, 1.77), angle)
      }
      billboard(b, ...p(0, 4.6, 0.52), 10.15, 2.26, angle, 8 + ((i * 3 + (side < 0 ? 2 : 0)) % 16), 1.13)
      billboard(b, ...p(3, 9.64, 0.51), 3.51, 7.5, angle, -(((i + 2) % 4) + 1), 0.81)
      b.box(...p(0, 6.03, 0.64), 11.65, 0.26, 1.49, wall, angle)
      b.box(...p(0, 6.13, 1.42), 11.65, 0.082, 0.052, neon(side > 0 ? 0xff3287 : 0x20cdf8, 1.31), angle)
    }
    for (let i = 0; i < 3; i++) {
      const angle = A + Math.PI + 0.13 * side
      const pt = loc((i + 0.5) * 13.12 * side, -3, -29)
      tower(b, ...pt, 12.4, 21 + rand() * 19, 8, angle, wall, i + 11, 2)
      billboard(b, ...offset(...pt, angle, 0, 10, 4.56), 7.6, 15.8, angle, -1 - ((i + 1) % 4))
    }
  }
  // Foreground steel barrier with low clearance lamps.
  for (let i = -9; i <= 9; i++) {
    const px = i * 4.4,
      d = 10 + px * 0.23
    const a = A - Math.atan(0.23)
    const p = (x: number, y: number, z: number) => offset(...loc(px, 0, d), a, x, y, z)
    b.box(...p(0, 0.199, 0), 4.52, 0.413, 0.421, 0x383745, a)
    b.box(...p(0, 0.576, 0), 4.53, 0.071, 0.142, gun, a)
    b.box(...p(0, 0.785, 0), 4.53, 0.086, 0.101, steel, a)
    b.box(...p(-2.03, 0.556, 0), 0.12, 0.718, 0.14, wall, a)
    b.box(...p(0, 0.271, 0.217), 4.12, 0.092, 0.045, 0x0e1524, a)
    const col = px < 1 ? 0x35ceff : 0xff2562
    b.box(...p(-1.73, 0.279, 0.253), 0.65, 0.052, 0.034, neon(col, 2.24), a)
    if (i % 5 === 0) {
      b.box(...p(0, 0.629, 0.127), 0.912, 0.42, 0.048, wall, a)
      panel(b, ...p(0, 0.629, 0.175), 0.893, 0.384, a, [0xffb526, 8], [0, 0, 1.49, 1])
    }
  }
  // Elevated line on the far side of the garage.
  const rail = (x: number, y: number, z = 0) => loc(x, y, 72 + x * 0.21 + z)
  for (const side of [-1, 1]) {
    const d = side === 1 ? 50 : -44
    const v = side === 1 ? 1 : -1
    const a = rail(d * v, 5.77),
      q = rail((d + 82) * v, 8.72)
    b.beam(a, q, 3.19, 0.93, 0x1c2038)
    b.beam(rail(d * v, 6.24, -1.64), rail((d + 82) * v, 9.19, -1.64), 0.071, 0.085, neon(0xff2468, 1.28))
    b.beam(rail(d * v, 5.39, -1.64), rail((d + 82) * v, 8.34, -1.64), 0.061, 0.097, neon(0xb387ff, 1.33))
    for (let i = 0; i < 6; i++) {
      const x = (d + i * 15 + 1) * v
      b.box(...rail(x, 1.2), 1.33, 6.39 + 2 * i, 1.64, steel, A)
    }
  }
  // Luminaires frame the parked vehicle. Tube and cabling follow the curb.
  for (const [x, d, h, col] of [
    [-6.9, 13.8, 6.12, 0x8eedff],
    [9.55, 13.4, 5.31, 0xff5398],
    [-13.41, 11, 8.31, 0x4ddaff],
    [13, -11, 6.2, 0xff8259],
    [-3, -18, 7.7, 0xbfeaff],
  ]) {
    const p = (dx: number, y: number, dz = 0) => loc(x + dx, y, d + dz)
    b.box(...p(0, h / 2), 0.094, h, 0.094, steel, A)
    b.box(...p(0, 0.8), 0.251, 1.6, 0.29, dark, A)
    b.beam(p(0, h - 0.32), p(0.87, h), 0.071, 0.086, wall)
    b.box(...p(0.822, h), 1.793, 0.14, 0.461, dark, A)
    b.box(...p(0.956, h - 0.058, -0.12), 1.41, 0.082, 0.32, neon(col, 2.56), A)
    b.box(...p(-0.053, h * 0.45), 0.018, h * 0.74, 0.083, neon(col, 0.81), A)
    for (let i = 0; i < 4; i++) b.box(...p(0, h - 0.3 * i - 0.1), 0.198, 0.069, 0.136, wall, A)
  }
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 15; i++) {
      const p = (t: number) => loc(-28 + 36 * t, 11 + j * 0.24 - 5.18 * Math.sin(t * Math.PI) + t * 3, 18 + 34 * t)
      b.beam(p(i / 15), p((i + 1) / 15), 0.028 + j * 0.004, 0.03 + j * 0.006, dark)
    }
  city.batch(b)
}
const gun = 0x292b3f
