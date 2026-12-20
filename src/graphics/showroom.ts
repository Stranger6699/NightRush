import { billboard, type City, dark, neon, offset, panel, steel, tower, wall } from './architecture'
import { Batch, type V } from './mesh'
import { randomSource, TAU } from '../game/math'
import { shop } from './storefronts'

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
    const width = 12 + rand() * 15
    const depth = 16 + rand() * 9
    tower(b, x, -28, z, width, h, depth, a, col, i * 179 + 1, 2)
    if (i % 3 === 1 && h > 54)
      billboard(b, ...offset(x, -28, z, a, -width * 0.24, h * 0.53, depth / 2 + 0.56), 4, 16, a, i % 8, 0.97)
  }
  const addBlock = (x: number, d: number, w: number, h: number, angle: number, seed: number, color: number) => {
    const center = loc(x, -12, d)
    tower(b, ...center, w, h + 12, w * 0.64, A + angle, color, seed, 2)
    return (cx: number, cy: number, cz = 0) => offset(...center, A + angle, cx, cy + 12, w * 0.32 + 0.48 + cz)
  }
  const east = addBlock(19.8, 61, 22, 59, 0.27, 1618, 0x14162b)
  billboard(b, ...east(-4.3, 7.45, 0.5), 6.04, 11.42, A + 0.27, -1, 0.92)
  billboard(b, ...east(0.48, 7, 0.56), 2.06, 10.67, A + 0.27, 0, 1.31)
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
      tower(b, ...p(0, -3, -5), 10.8, 21 + rand() * 32, 10, angle, 0x1b1b32, i + 71 + side * 17, 2)
      shop(b, p, angle, 10.8, (i * 3 + (side < 0 ? 3 : 0)) % 8, 0.5)
      billboard(b, ...p(3, 9.64, 0.56), 3.51, 7.5, angle, -(((i + 2) % 4) + 1), 0.81)
    }
    for (let i = 0; i < 3; i++) {
      const angle = A + Math.PI + 0.13 * side
      const pt = loc((i + 0.5) * 13.12 * side, -3, -46)
      tower(b, ...pt, 12.4, 21 + rand() * 19, 8, angle, wall, i + 11, 2)
      billboard(b, ...offset(...pt, angle, 0, 12.4, 4.56), 7.6, 15.8, angle, -1 - ((i + 1) % 4))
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
  // Use the deck's actual gradient for every pier and parapet.
  const height = (x: number) => 7.35 - x * 0.016
  const rail = (x: number, y: number, z = 0) => loc(x, height(x) + y, 72 + x * 0.21 + z)
  b.beam(rail(-120, 0), rail(125, 0), 3.19, 0.93, 0x1c2038)
  b.beam(rail(-120, 0.47, -1.68), rail(125, 0.47, -1.68), 0.071, 0.085, neon(0xff2468, 1.28))
  b.beam(rail(-120, -0.38, -1.68), rail(125, -0.38, -1.68), 0.061, 0.097, neon(0xb387ff, 1.33))
  b.beam(rail(-120, 1.21, -1.53), rail(125, 1.21, -1.53), 0.094, 0.091, steel)
  for (let x = -120; x <= 125; x += 5) {
    b.box(...rail(x, 0.83, -1.53), 0.077, 0.83, 0.084, wall, A)
    if (x % 15 === 0) {
      b.box(...rail(x, -height(x) / 2), 1.24, height(x), 1.61, steel, A)
      b.box(...rail(x, -0.74), 2.17, 0.71, 2.46, wall, A)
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
