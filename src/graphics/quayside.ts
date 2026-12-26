import { randomSource, TAU } from '../game/math'
import type { RoadPoint } from '../game/track'
import type { Batch, Surface, V } from './mesh'
import { beacon, concrete, frame, lamp, seaLevel, steel, yardHeight as yard } from './shoreline'

const freight = [0x385876, 0x9e3724, 0xcf7938, 0xaaa59a, 0x346566, 0x62333a, 0x953521, 0x2d4052]
const safety: Surface = [0xfaa80c, 31, 1.48]
const boxHeight = 2.64

// U intervals 2..3 and 4..5 select the corrugated sides and the end doors
// in harbour.glsl. Only the load on the hook needs a visible underside,
// a profiled wall silhouette and protruding door hardware.
function container(b: Batch, p: RoadPoint, x: number, y: number, z: number, color: number, lifted = false) {
  const pt = frame(p, seaLevel)
  const corner = (u: number, v: number, w: number) => pt(x + 1.265 * u, y + boxHeight * v, z + 6.11 * w)
  const paint: Surface = [color, 31]
  for (const side of [-1, 1]) {
    if (lifted) {
      b.grid(
        140,
        1,
        (u, v) => corner(side * (0.978 + 0.022 * Math.sin(TAU * 35 * u)), v, 2 * u - 1),
        paint,
        [2, 0, 3, 1]
      )
    } else
      b.quad(corner(side, 0, -1), corner(side, 0, 1), corner(side, 1, 1), corner(side, 1, -1), paint, [2, 0, 3, 1])
    b.quad(corner(-1, 0, side), corner(1, 0, side), corner(1, 1, side), corner(-1, 1, side), paint, [4, 0, 5, 1])
  }
  b.quad(corner(-1, 1, -1), corner(1, 1, -1), corner(1, 1, 1), corner(-1, 1, 1), color)
  if (!lifted) return
  b.quad(corner(-1, 0, -1), corner(1, 0, -1), corner(1, 0, 1), corner(-1, 0, 1), steel)
  const start = b.count
  const fitting = (a: number, h: number, d: number, w: number, height: number, l: number, mat: Surface) =>
    b.box(...pt(x + a, y + h, z + d), w, height, l, mat, p.yaw)
  for (const side of [-1, 1]) {
    for (const h of [0.07, boxHeight - 0.07]) fitting(side * 1.239, h, 0, 0.092, 0.16, 12.26, paint)
    for (const end of [-1, 1]) {
      fitting(side * 1.216, boxHeight / 2, end * 6.05, 0.15, boxHeight, 0.16, paint)
      for (const h of [0.086, boxHeight - 0.087]) {
        fitting(side * 1.211, h, end * 6.044, 0.19, 0.178, 0.199, [0x80311d, 31])
        fitting(side * 1.309, h, end * 6.044, 0.008, 0.063, 0.117, 0x180e0e)
      }
    }
    for (const offset of [-0.981, -0.286, 0.286, 0.981]) {
      fitting(offset, boxHeight / 2, side * 6.143, 0.053, boxHeight - 0.16, 0.055, 0xb7a79a)
      for (const h of [0.21, 1.56, 2.42]) fitting(offset, h, side * 6.149, 0.116, 0.092, 0.086, steel)
      fitting(offset - Math.sign(offset) * 0.14, 0.77, side * 6.183, 0.36, 0.035, 0.053, 0xc5afa2)
    }
  }
  b.setUVFrom(start, 6, 0, 31)
}

function ship(b: Batch, p: RoadPoint, index: number, random: () => number) {
  // Bow towards the approaching player. Keep the wheelhouse beyond the
  // working crane, clear of the active hoist and visible over the rail.
  const origin = frame(p, seaLevel)
  const shift = index === 0 ? -37 : 0
  const pt = (x: number, y: number, z: number) => origin(22 + x, y, shift + z)
  const box = (dx: number, y: number, z: number, w: number, h: number, d: number, mat: Surface) =>
    b.box(...pt(dx, y, z), w, h, d, mat, p.yaw)
  const hull: Surface = [[0x1c2a42, 0x393137, 0x273545, 0x202935][index], 31]
  const deck = index === 0 ? 16.6 : 11
  const stations = [
    [-55, 8.4, 0],
    [-42, 10.6, 0],
    [32, 10.6, 0],
    [43, 9.5, 0.6],
    [53, 5.8, 1.63],
    [60, 0.38, 2.64],
  ]
  for (let i = 1; i < stations.length; i++) {
    const [z0, w0, y0] = stations[i - 1],
      [z1, w1, y1] = stations[i]
    for (const side of [-1, 1]) {
      const a = (u: number, h: number) => pt(side * u * w0, h, z0)
      const c = (u: number, h: number) => pt(side * u * w1, h, z1)
      const u = 16 + (z0 + 55) / 115,
        v = 16 + (z1 + 55) / 115
      b.quad(a(0.82, -1.4), c(0.82, -1.4), c(0.89, 2.2), a(0.89, 2.2), [0x873621, 31], [u, -1.4, v, 2.2])
      b.quad(a(0.89, 2.2), c(0.89, 2.2), c(1, deck + y1), a(1, deck + y0), hull, [u, 2.2, v, deck])
      b.quad(a(1, deck + y0), c(1, deck + y1), c(0, deck + y1), a(0, deck + y0), steel)
      b.quad(a(1, deck + y0), c(1, deck + y1), c(1, deck + y1 + 1.37), a(1, deck + y0 + 1.37), hull, [
        u,
        deck,
        v,
        deck + 1.37,
      ])
      b.beam(a(1, deck + y0), c(1, deck + y1), 0.13, 0.19, 0x4f5253)
      b.beam(a(1, deck + y0 + 1.37), c(1, deck + y1 + 1.37), 0.17, 0.21, 0xc89551)
      if (z0 >= 32) {
        const rail = (t: number, h: number) =>
          pt(side * (w0 + (w1 - w0) * t), deck + y0 + (y1 - y0) * t + h, z0 + (z1 - z0) * t)
        for (const h of [1.8, 2.28]) b.quad(rail(0, h), rail(1, h), rail(1, h + 0.072), rail(0, h + 0.072), steel)
        for (let j = 0; j < 4; j++) {
          const t = j / 4
          b.quad(rail(t, 1.38), rail(t + 0.008, 1.38), rail(t + 0.008, 2.35), rail(t, 2.35), steel)
        }
      }
    }
  }
  const paintStart = b.count
  for (const [z, w, y] of [stations[0], stations.at(-1)!])
    box(0, (deck + y + 0.37) * 0.5, z, w * 2, deck + y + 2.37, 0.19, hull)
  // Superstructure, multi-level navigation bridge and paired exhausts.
  const white: Surface = [0xe9e5d6, 31, 1.22]
  box(0, deck + 5.51, -43, 14.62, 11.04, 14.27, white)
  box(0, deck + 11.15, -40.3, 19.86, 0.54, 8.8, white)
  box(0, deck + 12.22, -40.3, 18.88, 1.73, 8.1, 0x132637)
  box(0, deck + 13.18, -40.3, 19.39, 0.33, 8.66, white)
  box(0, deck + 12.3, -48.7, 5.26, 4.39, 3.78, [0xbb4b24, 31])
  box(0, deck + 14.62, -48.7, 5.36, 1.16, 3.84, steel)
  b.setUVFrom(paintStart, 6, 0, 31)
  for (const side of [-1, 1]) {
    const x = side * 7.36
    // Hawse pipes and stockless anchors are proud of the curved bow.
    const anchor = (a: number, h: number, d: number) => pt(side * (4.97 + a - 0.78 * d), deck + h, 54 + d)
    b.tube(anchor(-0.42, -1.58, 0), anchor(0.25, -1.58, 0), 0.99, 0x685147, 9, 0.87)
    b.tube(anchor(0.25, -1.58, 0), anchor(0.27, -1.58, 0), 0.68, 0x1f1b1d, 9)
    b.beam(anchor(0.29, -1.6, 0), anchor(0.44, -3.33, 0.22), 0.37, 0.44, 0x423f3e)
    b.beam(anchor(0.44, -3.33, -0.66), anchor(0.44, -3.33, 1.09), 0.41, 0.43, 0x464340)
    for (const hook of [-1, 1]) {
      b.beam(anchor(0.44, -3.33, 0.22 + hook * 0.77), anchor(0.65, -2.53, 0.22 + hook * 1.02), 0.35, 0.42, 0x454040)
    }
    for (const z of [37, 46, 51]) {
      const w = z === 37 ? 9.93 : z === 46 ? 8.31 : 6.48
      const h = deck + (z === 37 ? 0.32 : z === 46 ? 0.92 : 1.45)
      box(side * w, h + 1.72, z, 0.16, 0.8, 0.17, steel)
      box(side * w, h + 2.15, z, 0.32, 0.28, 0.43, lamp)
    }
    for (let level = 0; level < 3; level++) {
      const y = deck + 2.81 + level * 2.9
      box(x, y, -43, 0.16, 0.82, 11.43, 0x252d3a)
      box(x, y - 0.92, -43, 1.11, 0.18, 13.63, 0xc1b6a5)
      box(x + side * 0.51, y, -43, 0.075, 0.079, 13.63, steel)
      for (let i = 0; i < 5; i++) {
        const a = x + side * 0.11
        const z = -48.35 + 2.38 * i
        b.quad(
          pt(a, y - 0.46, z),
          pt(a, y - 0.46, z + 0.91),
          pt(a, y + 0.46, z + 0.91),
          pt(a, y + 0.46, z),
          0xc6bdb0
        )
        if ((i + level) % 3 === 0)
          b.quad(
            pt(a, y - 0.21, z + 1.01),
            pt(a, y - 0.21, z + 2.13),
            pt(a, y + 0.22, z + 2.13),
            pt(a, y + 0.22, z + 1.01),
            [0xffb75d, 2, 0.83]
          )
      }
    }
    for (let i = 0; i < 5; i++) box(side * 9.48, deck + 12.3, -44.2 + 1.94 * i, 0.14, 1.84, 0.13, 0xcabfae)
    for (let i = 0; i < 10; i++) {
      const x = -9.27 + 2.06 * i
      const z = -40.3 + side * 4.1
      b.quad(
        pt(x, deck + 11.4, z),
        pt(x + 0.14, deck + 11.4, z),
        pt(x + 0.14, deck + 13.2, z),
        pt(x, deck + 13.2, z),
        0xcec4b4
      )
    }
    box(side * 9.35, deck + 13.49, -36.25, 0.37, 0.4, 0.39, [side === 1 ? 0xff5233 : 0x48ffb4, 2, 1.62])
    box(side * 9.66, deck + 11.3, -37, 0.42, 0.31, 1.27, lamp)
    box(side * 3.63, deck + 13.52, -36.24, 0.32, 0.26, 0.34, lamp)
    box(side * 1.56, deck + 15.64, -48.7, 1.27, 1.09, 1.67, steel)
    box(side * 8.41, deck + 4.37, -44, 1.8, 1.58, 6.43, 0xe46725)
    box(side * 8.41, deck + 5.17, -44, 1.73, 0.44, 5.11, 0xe1d9c3)
    const mooring = 14.8 * Math.round((shift + side * 59) / 14.8)
    const chock = side === 1 ? 3.1 : 2.15
    const edge = side === 1 ? -8.64 : -9.93
    box(edge, deck + chock - 1.21, side * 45, 0.49, 2.67, 0.57, steel)
    b.beam(pt(-12.11, yard + 0.71, mooring - shift), pt(edge, deck + chock, side * 45), 0.14, 0.14, steel)
    const rail = (y: number, z: number) => pt(side * 10.54, deck + y, z)
    for (const h of [1.78, 2.16])
      b.quad(rail(h, -33), rail(h, 32), rail(h + 0.075, 32), rail(h + 0.075, -33), steel)
    for (let i = -32; i < 32; i += 2.93)
      b.quad(rail(1.31, i), rail(1.31, i + 0.068), rail(2.19, i + 0.068), rail(2.19, i), steel)
    for (let i = -3; i <= 2; i++) {
      box(side * 10.54, deck + 1.65, i * 11, 0.15, 0.86, 0.16, steel)
      box(side * 10.54, deck + 2.15, i * 11, 0.31, 0.24, 0.42, lamp)
    }
    for (const h of [13.76, 14.16]) box(side * 9.23, deck + h, -40.3, 0.09, 0.074, 8.21, steel)
    for (let j = 0; j < 3; j++) box(side * 9.23, deck + 13.71, -44.31 + j * 4, 0.11, 0.96, 0.11, steel)
  }
  for (let j = 0; j < 3; j++) {
    const y = deck + 2.84 + j * 2.9
    box(0, y - 0.91, -35.78, 14.62, 0.13, 0.51, 0xc1b6a5)
    for (let i = -3; i <= 3; i++) {
      const x = i * 1.93
      b.quad(
        pt(x - 0.59, y - 0.39, -35.81),
        pt(x + 0.59, y - 0.39, -35.81),
        pt(x + 0.59, y + 0.39, -35.81),
        pt(x - 0.59, y + 0.39, -35.81),
        (i + j) % 4 === 0 ? [0xffb765, 2, 0.81] : 0x252634
      )
    }
  }
  box(0, deck + 17.29, -40, 0.31, 7.98, 0.31, 0xeee2c9)
  for (let i = 0; i < 3; i++) {
    box(0, deck + 14.92 + i * 2.1, -40, 6.88 - i * 1.68, 0.19, 0.22, steel)
    box(2.35 - i * 0.68, deck + 15.61 + i * 2.1, -40, 0.1, 1.39, 0.11, steel)
  }
  box(0.71, deck + 16.65, -39.53, 2.33, 0.36, 0.42, 0xd1c5b7)
  box(-2.8, deck + 14.67, -41.62, 0.23, 2.69, 0.24, steel)
  b.tube(pt(-2.8, deck + 15.03, -41.62), pt(-2.8, deck + 16.31, -41.62), 0.84, 0xe3ddd1, 8, 0.5)
  box(0, deck + 21.28, -40, 0.47, 0.43, 0.39, lamp)
  box(0, deck + 1.63, 51, 1.46, 1.61, 1.57, steel)
  box(0, deck + 5.83, 51, 0.17, 8.21, 0.18, steel)
  box(0, deck + 10.18, 51, 0.38, 0.47, 0.37, lamp)
  for (let row = -3; row <= 3; row++)
    for (let j = 0; j < 5; j++) {
      // The ship at the highest section is still being loaded. Keep the
      // forecastle clear and step down the stacks towards the waiting hook.
      const count =
        index === 0
          ? Math.min(4 - j, 1 + Math.floor(random() * 2) + (row < 2 ? 1 : 0))
          : 1 + Math.floor(random() * 4)
      for (let k = 0; k < count; k++)
        container(
          b,
          p,
          22 + row * 2.65,
          deck + k * boxHeight,
          shift - 26.5 + j * 12.64,
          freight[Math.floor(random() * freight.length)]
        )
    }
}

// The telescoping frame seats on the four corner castings of a 40-foot
// box. Return ropes meet in pairs over each sheave at either end.
function spreader(b: Batch, p: RoadPoint, x: number, top: number, z: number, ropes: number, lifting: boolean) {
  const origin = frame(p, seaLevel + top)
  const pt = (a: number, h: number, d: number) => origin(x + a, h, z + d)
  const box = (a: number, h: number, d: number, w: number, height: number, length: number, mat: Surface) =>
    b.box(...pt(a, h, d), w, height, length, mat, p.yaw)
  const rubber = 0x242325
  const hub = 0xb6a591
  box(0, 0.43, 0, 1.52, 0.48, 10.51, safety)
  box(0, 0.91, 0, 1.84, 0.59, 2.63, safety)
  for (const side of [-1, 1]) {
    box(0.91 * side, 0.34, 0, 0.32, 0.48, 11.69, safety)
    box(0, 0.36, side * 5.87, 2.28, 0.61, 0.57, safety)
    box(0, 0.68, side * 4.58, 2.25, 0.64, 0.8, safety)
    box(0, 0.87, side * 3.98, 1.84, 0.32, 0.41, steel)
    box(0, 0.93, side * 3.75, 1.31, 0.17, 0.078, lamp)
    for (const end of [-1, 1]) {
      const d = 4.58 * side
      for (const strand of [-1, 1]) {
        b.beam(
          pt(end * 0.85, 1.21, d + strand * 0.32),
          pt(end * 1.33, ropes, d + strand * 0.61),
          0.066,
          0.066,
          steel
        )
      }
      box(end * 1.147, 0.34, side * 5.91, 0.49, 0.61, 0.59, safety)
      box(end * 1.147, 0.059, side * 5.91, 0.41, 0.12, 0.49, steel)
      const label = (a: number, h: number) => pt(end * (1.147 + a), h, side * 6.212)
      b.quad(label(-0.21, 0.13), label(0.21, 0.13), label(0.21, 0.58), label(-0.21, 0.58), [0xeaa315, 8])
      if (!lifting) continue
      const edge = (h: number, l: number) => pt(1.41 * end, h, side * l)
      b.quad(edge(0.07, 5.6), edge(0.07, 6.21), edge(0.62, 6.21), edge(0.92, 5.6), safety)
      b.tube(pt(1.38 * end, 0.46, side * 5.94), pt(end * 1.45, 0.46, side * 5.94), 0.164, steel, 8)
      b.tube(pt(1.45 * end, 0.46, side * 5.94), pt(end * 1.48, 0.46, side * 5.94), 0.088, hub, 6)
      for (const lip of [-1, 1]) {
        const q = (h: number, d: number) => pt(end * (0.855 + lip * 0.11), h, side * d)
        b.quad(q(0.97, 4.09), q(0.97, 5.15), q(1.61, 4.83), q(1.61, 4.33), safety)
      }
    }
    if (!lifting) continue
    box(0, 0.69, side * 5.91, 2.8, 0.11, 0.74, safety)
    box(0, 0.915, side * 4.61, 2.43, 0.17, 1.16, safety)
    b.tube(pt(-1.064, 1.24, side * 4.58), pt(1.064, 1.24, side * 4.58), 0.324, steel, 8)
    b.tube(pt(-1.14, 1.24, side * 4.58), pt(1.14, 1.24, side * 4.58), 0.171, hub, 6)
    for (const d of [-0.077, 0.077])
      for (const end of [-1, 1]) {
        // Flexible hydraulic hoses from the powerpack to the outer locks.
        b.grid(
          7,
          5,
          (u, v) => {
            const arc = Math.sin(Math.PI * u)
            return pt(
              side * (0.799 + arc * 0.49 + d + 0.041 * Math.cos(TAU * v)),
              0.88 + 0.38 * arc + 0.041 * Math.sin(TAU * v),
              end * (1.18 + u * 3.11)
            )
          },
          rubber
        )
      }
    for (const h of [0.111, 0.624]) box(0.91 * side, h, 0, 0.41, 0.096, 11.61, safety)
    for (const d of [-3.03, -1.22, 1.22, 3.03]) box(1.09 * side, 0.36, d, 0.13, 0.69, 0.16, steel)
    box(side * 1.1, 0.37, 0, 0.043, 0.29, 2.21, [0xeeab12, 8])
  }
}

function crane(b: Batch, p: RoadPoint, z: number, orange: Surface, trolley: number) {
  const origin = frame(p, seaLevel + yard)
  const scale = 1.1
  const pt = (x: number, y: number, d: number) => origin(x, y * scale, z + d)
  const box = (x: number, y: number, d: number, w: number, h: number, l: number, s: Surface) =>
    b.box(...pt(x, y, d), w, h * scale, l, s, p.yaw)
  const paintStart = b.count
  const lifting = z === 0
  const hoist = lifting ? 21.52 : 24.07
  for (const side of [-1, 1]) {
    const d = side * 3.43
    // Rail-mounted travelling bogies, outriggers and tower bracing.
    box(side * 8, 1.12, 0, 2.26, 1.81, 12.64, steel)
    box(side * 8, 2.16, 0, 2.52, 0.53, 11.73, orange)
    box(side * 8, 1.22, 6.34, 2.11, 1.41, 0.12, [0xeeb23b, 8])
    for (const sign of [-1, 1]) {
      const x = sign * 8
      box(x, 6.38, d, 1.57, 8.16, 1.84, orange)
      b.beam(pt(x, 10.22, d), pt(0, 28.42, d), 1.62, 1.81, orange)
      box(x, 10.11, d, 1.92, 0.74, 2.09, orange)
      // Visible folds and splice plates along the edges of the legs.
      const leg = (v: number, edge: number) => pt(x * (1 - v) + edge, 10.24 + 18.18 * v, d + side * 0.826)
      for (const a of [-0.78, 0.78]) b.quad(leg(0, a), leg(0, a + 0.112), leg(1, a + 0.112), leg(1, a), 0x653521)
      for (const v of [0.28, 0.59, 0.81])
        b.quad(leg(v, -0.83), leg(v, 0.84), leg(v + 0.009, 0.84), leg(v + 0.009, -0.83), 0x61362d)
    }
    box(0, 10.12, d, 15.17, 1.04, 1.21, orange)
    box(0, 37.32, d, 1.59, 17.75, 1.42, orange)
    box(6, 29.12, d, 60, 2.32, 1.48, orange)
    box(6, 27.97, d, 60, 0.27, 1.67, 0x642f21)
    box(6, 30.41, d, 60, 0.25, 1.92, orange)
    box(36, 29.53, d, 1.49, 3.8, 1.8, orange)
    box(36.17, 27.72, d, 3.16, 0.25, 3.31, steel)
    box(36.82, 29.56, d, 0.17, 3.33, 0.29, steel)
    box(36.19, 31.4, d, 0.97, 0.21, 1.29, steel)
    box(36.19, 31.68, d, 0.28, 0.39, 0.29, beacon)
    // Hoist drum projecting through the outer cheek, with a smaller hub.
    b.tube(pt(36, 30.27, d + side * 0.85), pt(36, 30.27, d + side * 1.12), 0.53, steel, 8)
    b.tube(pt(36, 30.27, d + side * 1.12), pt(36, 30.27, d + side * 1.26), 0.29, orange, 6)
    box(37.71, 28.8, d, 0.09, 0.1, 3.38, steel)
    for (const end of [-1, 1]) {
      box(37.71, 28.29, d + 1.61 * end, 0.11, 1.12, 0.114, steel)
      const ledge = (x: number, y: number) => pt(x, y, d + 1.61 * end)
      for (const h of [28.24, 28.77])
        b.quad(ledge(34.58, h), ledge(37.69, h), ledge(37.69, h + 0.085), ledge(34.58, h + 0.085), steel)
      for (const x of [34.58, 36.04])
        b.quad(ledge(x, 27.72), ledge(x + 0.083, 27.72), ledge(x + 0.083, 28.81), ledge(x, 28.81), steel)
    }
    box(36.56, 28.06, d + 1.42 * side, 1.94, 0.44, 0.12, [0xfaa91c, 8])
    b.beam(pt(-20.7, 30.57, d), pt(0, 46, d), 0.24, 0.24, steel)
    b.beam(pt(0, 46, d), pt(34, 30.53, d), 0.22, 0.23, steel)
    b.beam(pt(0, 46, d), pt(19, 30.53, d), 0.19, 0.19, steel)
    box(34.97, 27.69, d, 1.29, 0.45, 1.17, steel)
    box(34.97, 27.38, d, 1.06, 0.21, 0.99, [0xffb547, 2, 2.51])
    // Catwalk perimeter and loops of trailing cable underneath the boom.
    const rail = (x: number, y: number) => pt(x, y, d + side * 0.88)
    for (const h of [30.97, 31.52])
      b.quad(rail(-24, h), rail(36, h), rail(36, h + 0.083), rail(-24, h + 0.083), steel)
    for (let x = -24; x <= 36; x += 3)
      b.quad(rail(x, 30.48), rail(x + 0.091, 30.48), rail(x + 0.091, 31.56), rail(x, 31.56), steel)
    const rib = (x: number, y: number) => pt(x, y, d + side * 0.762)
    for (let x = -23; x < 36; x += 4.66)
      b.quad(rib(x, 28), rib(x + 0.11, 28), rib(x + 0.11, 30.33), rib(x, 30.33), 0x6b3828)
    const ladder = (x: number, h: number) => pt(x, h, d + side * 0.79)
    for (const x of [-0.41, 0.41])
      b.quad(ladder(x, 30.38), ladder(x + 0.093, 30.38), ladder(x + 0.093, 46.66), ladder(x, 46.66), steel)
    for (let h = 30.67; h < 46.55; h += 0.42)
      b.quad(ladder(-0.37, h), ladder(0.47, h), ladder(0.47, h + 0.084), ladder(-0.37, h + 0.084), steel)
    box(0, 37.06, d + side * 0.86, 2.57, 0.21, 2.09, steel)
    const cage = (x: number, h: number) => pt(x, h, d + side * 1.85)
    for (const h of [37.6, 38.09])
      b.quad(cage(-1.23, h), cage(1.23, h), cage(1.23, h + 0.081), cage(-1.23, h + 0.081), steel)
    for (const x of [-1.21, 0.24, 1.18])
      b.quad(cage(x, 37.09), cage(x + 0.074, 37.09), cage(x + 0.074, 38.17), cage(x, 38.17), steel)
    for (const end of [-1, 1])
      b.beam(pt(end * 1.16, 37, d + side * 1.73), pt(end * 0.71, 35.82, d + side * 0.49), 0.13, 0.16, orange)
    const window = (x: number, h: number) => pt(x, h, side * 3.91)
    for (let j = 0; j < 5; j++) {
      const x = -22.36 + j * 1.59
      b.quad(
        window(x, 31.57),
        window(x + 1.22, 31.57),
        window(x + 1.22, 32.34),
        window(x, 32.34),
        j === 3 ? [0xffaa59, 2, 0.79] : 0x192534
      )
    }
    for (let i = -1; i <= 1; i++) {
      const x = i * 13 + 10
      box(x, 27.87, d + side * 0.69, 1.3, 0.32, 0.69, steel)
      box(x, 27.66, d + side * 0.69, 1.01, 0.14, 0.47, lamp)
    }
    for (let i = 0; i < 8; i++) {
      const step = (trolley + 22) / 8
      b.grid(
        5,
        1,
        (u, v) => pt(-22 + step * (i + u), 27.9 - (1.7 + 0.14 * (i % 3)) * Math.sin(u * Math.PI) - 0.085 * v, d),
        steel
      )
    }
  }
  box(0, 46.02, 0, 1.99, 1.22, 8.66, orange)
  box(0, 46.74, 0, 2.83, 0.21, 9.86, steel)
  box(0, 47.14, 0, 0.37, 0.56, 0.36, beacon)
  for (const side of [-1, 1]) {
    box(side * 1.31, 47.72, 0, 0.094, 0.094, 9.56, steel)
    for (let i = -2; i <= 2; i++) box(side * 1.31, 47.27, i * 2.37, 0.096, 1.06, 0.097, steel)
  }
  for (const x of [-8, 8]) {
    box(x, 10.11, 0, 1.84, 1.09, 7.11, orange)
    box(x, 10.88, 0, 3.1, 0.27, 9.32, steel)
    box(x, 11.54, 0, 2.17, 1.3, 3.8, orange)
    box(x, 12.43, 0, 1.04, 0.21, 1.11, lamp)
    const rail = (y: number, d: number) => pt(x + Math.sign(x) * 1.47, y, d)
    for (const h of [11.44, 11.94])
      b.quad(rail(h, -4.59), rail(h, 4.59), rail(h + 0.072, 4.59), rail(h + 0.072, -4.59), steel)
    for (let j = -2; j <= 2; j++) {
      const d = j * 2.27
      b.quad(rail(10.93, d), rail(10.93, d + 0.091), rail(12, d + 0.091), rail(12, d), steel)
    }
  }
  // Stair flights and landings zig-zag up the tower under the machinery.
  for (let i = 0; i < 6; i++) {
    const h = 2.46 + i * 4.21
    const x = -9.66 + Math.max(0, i - 2) * 1.82
    const end = x + (i >= 2 ? 1.82 : 0)
    const d = i % 2 ? -2.91 : 2.91
    const step = (v: number, y: number, edge = 0): V =>
      pt(x + (end - x) * v + edge, h + 4.21 * v + y, d * (1 - 2 * v))
    b.beam(step(0, 0), step(1, 0), 1.12, 0.28, steel)
    b.beam(step(0, 1.19, -0.51), step(1, 1.19, -0.51), 0.093, 0.09, orange)
    box(x, h, d, 1.79, 0.28, 1.19, orange)
    for (let j = 0; j < 4; j++) {
      const a = (h: number, offset: number) => step(j * 0.25 + offset, h, -0.51)
      b.quad(a(0, 0), a(0, 0.014), a(1.22, 0.014), a(1.22, 0), steel)
    }
    if (lifting)
      for (let j = 0; j < 17; j++) {
        const a = (k: number, w: number) => step((j + k) / 17, 0.31 - (k * 4.21) / 17, w)
        b.quad(a(0, -0.53), a(1, -0.53), a(1, 0.53), a(0, 0.53), 0x887969)
      }
  }
  box(-2.38, 27.73, 2.91, 1.76, 0.37, 1.36, orange)
  box(-18.5, 31.73, 0, 9.1, 2.4, 7.76, 0x5f5350)
  box(-18.5, 33.12, 0, 9.39, 0.41, 7.97, steel)
  box(-13.84, 31.69, 0, 0.38, 1.24, 6.82, 0x34343d)
  box(trolley, 27.74, 0, 3.94, 1.23, 11.32, safety)
  box(trolley + 2.25, 26.64, 0, 1.67, 2.61, 2.75, [0x233846, 15])
  box(trolley + 2.25, 25.31, 0, 1.96, 0.34, 3.05, safety)
  box(trolley + 3.1, 26.63, 0, 0.09, 2.59, 0.13, safety)
  box(trolley + 3.11, 26.11, 0, 0.072, 0.18, 2.76, safety)
  box(trolley + 2.19, 25.09, 0, 0.57, 0.13, 1.04, lamp)
  for (const side of [-1, 1]) {
    box(trolley + 2.97, 26.61, side * 1.33, 0.19, 2.61, 0.19, safety)
    box(trolley + 2.08, 26.11, side * 1.39, 1.76, 0.21, 0.11, safety)
    box(trolley + 2.76, 25.43, side * 1.42, 1.03, 0.47, 0.13, [0xfcaa0e, 8])
    box(trolley, 27.39, side * 5.67, 2.68, 0.71, 0.084, steel)
    box(trolley, 27.39, side * 5.78, 1.61, 0.23, 0.095, lamp)
  }
  const top = yard + (hoist - 0.4) * scale
  spreader(b, p, trolley, top, z, (27.8 - hoist) * scale, lifting)
  b.setUVFrom(paintStart, 6, 0, 31)
  if (lifting) container(b, p, trolley, top - boxHeight, z, 0xae402d, true)
}

export function terminal(b: Batch, p: RoadPoint, index: number) {
  const pt = frame(p, seaLevel + yard)
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, mat: Surface) =>
    b.box(...pt(x, y, z), w, h, d, mat, p.yaw)
  const orange: Surface = [[0xe76728, 0xdf7039, 0xb9451d, 0xed6922][index], 31, 1.17]
  const random = randomSource(3407 + 97 * index)
  box(-9, -3.52, 0, 38, 7.04, 194, [0x756864, 31])
  box(9.54, -0.26, 0, 1.25, 0.57, 194, concrete)
  for (const d of [-1, 1]) {
    box(d * 8, 0.13, 0, 0.54, 0.26, 190, steel)
    box(d * 8 + 0.51, 0.012, 0, 0.095, 0.043, 190, 0xe59d4e)
    const buoy = (h: number) => pt(12, h - yard, d * 106)
    b.tube(buoy(-0.84), buoy(1.13), 1.42, steel, 8, 1.1)
    b.tube(buoy(1.13), buoy(4.13), 0.65, d === 1 ? 0xe0483f : 0x239c83, 8, 0.39, false)
    b.box(...buoy(4.49), 0.76, 0.76, 0.76, [d === 1 ? 0xff4945 : 0x52ffe1, 9, 2.3])
    box(-11.31, 9.34, d * 74, 0.33, 18.68, 0.33, steel)
    box(-11.31, 18.72, d * 74, 0.97, 0.49, 4.18, steel)
    for (let j = -1; j <= 1; j++) box(-10.8, 18.46, d * 74 + j * 1.31, 0.29, 0.51, 0.91, lamp)
  }
  for (let i = -6; i <= 6; i++) {
    const z = i * 14.8
    box(10.33, -2.49, z, 0.78, 4.71, 1.53, 0x21232a)
    box(9.82, -0.18, z, 1.1, 0.51, 2.19, [0xebb62c, 8])
    box(9.83, 0.53, z, 0.56, 0.93, 0.76, steel)
    box(9.83, 1.06, z, 0.95, 0.29, 1.29, steel)
    if (i % 2 === 0) box(9.83, 1.23, z, 0.32, 0.17, 0.59, lamp)
  }
  for (let j = -6; j <= 6; j++)
    for (let i = 0; i < 2; i++) {
      // A clear aisle connects the access bridge to the travelling cranes.
      if (!j || (index === 0 && j > 0 && i === 1)) continue
      const rows = 1 + Math.floor(random() * (index === 0 && j > 0 ? 2 : 4))
      for (let k = 0; k < rows; k++)
        container(
          b,
          p,
          -18 + i * 3.2,
          yard + k * boxHeight,
          j * 13.73,
          freight[Math.floor(random() * freight.length)]
        )
    }
  for (const z of index === 1 ? [0, 49] : [-44, 0, 44]) crane(b, p, z, orange, z === 0 ? 22 : -16 - random() * 4)
  ship(b, p, index, random)
}
