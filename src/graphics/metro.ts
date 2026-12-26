import { mod } from '../game/math'
import type { Track } from '../game/track'
import { Batch, type Surface, type V } from './mesh'
import { streetArt } from './streetArt'
import { place } from './trackside'

const crossings = [0.044, 0.425, 0.736]
const steel: Surface = [0x535d68, 15]
const iron = 0x1a212a
const silver: Surface = [0x939b9c, 15]
const portal = 20
const tunnelCenter = portal + 8
const coaches = [-12.43, 0, 12.43]

export function isMetroCrossing(t: Track, s: number) {
  return t.index === 0 && crossings.some(f => Math.abs(t.delta(s, f * t.length)) < 0.01)
}

// The track, bridge and train share a local frame. The rail head is 23 cm
// above the slab. Even on the narrower crossing the soffit clears the lamps.
export function metroBridge(b: Batch, t: Track, s: number, wide: boolean) {
  const p = t.at(s)
  const yaw = p.yaw + (wide ? 0.19 : -0.139)
  const height = wide ? 11.18 : 10.66
  const frame = { ...p, rx: Math.cos(yaw), rz: Math.sin(yaw) }
  const pt = (x: number, y: number, z = 0) => place(frame, x, y + height, z)
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, surface: Surface) =>
    b.box(...pt(x, y, z), w, h, d, surface, yaw)
  const edge = wide ? 2.96 : 2.56
  box(0, -0.29, 0, 72, 0.58, 2 * edge, 0x252c32)
  for (const side of [-1, 1]) {
    const at = side * tunnelCenter
    const pier = side * (t.half + 4.17)
    const z = side * edge
    box(pier, -(height + 2.75) / 2, 0, 2.27, height - 2.75, 3.46, 0x65686c)
    box(pier, -2.27, 0, 3.26, 0.91, 2 * edge + 0.23, 0x58585c)
    box(pier, -height + 0.53, 0, 2.62, 0.78, 3.79, 0x40434a)
    for (const d of [-1, 1]) {
      b.beam(pt(pier, -4.04, d * 1.06), pt(pier, -2.48, d * (edge - 0.31)), 1.96, 0.85, 0x50545a)
      box(pier, -1.69, d * (edge - 0.21), 2.15, 0.27, 0.66, iron)
      box(pier + d, -height / 2 - 1.1, 1.764, 0.097, height - 2.74, 0.111, steel)
    }
    // The ends run into enclosed station buildings beyond the street wall.
    box(at, 5.39, 0, 16, 0.57, edge * 2.21, 0x242b35)
    for (const d of [-1, 1]) {
      box(at, 2.55, d * edge, 16, 5.1, 0.38, 0x202630)
      const window = (x: number, h: number) => pt(at + x, h, d * (edge + 0.25))
      const row = Math.round(s) + side * d
      b.quad(
        window(-7.89, 0.84),
        window(7.89, 0.84),
        window(7.89, 4.91),
        window(-7.89, 4.91),
        [0x273443, 1],
        [row, 1, row + 8, 2]
      )
      box(at, 0.79, d * (edge + 0.24), 15.9, 0.19, 0.28, steel)
      box(at, 0.38, d * (edge + 0.21), 15.9, 0.33, 0.06, [0x53606f, 6])
      box(at, 5.05, d * (edge + 0.26), 15.9, 0.07, 0.14, [0xffcf91, 2, 0.74])
      box(side * portal, 2.51, d * edge, 0.28, 5.13, 0.57, steel)
    }
    box(side * (portal + 1.3), 2.55, 0, 0.08, 5.13, edge * 2, 0x090d14)
    box(0, 0.11, side * 0.84, 42, 0.22, 0.12, iron)
    box(0, 0.22, side * 0.84, 42, 0.04, 0.17, silver)
    box(0, -1.04, z - side * 0.15, 72, 1.12, 0.21, iron)
    box(0, -1.59, z - side * 0.15, 72, 0.12, 0.55, steel)
    box(0, -0.06, z, 72, 0.22, 0.38, steel)
    box(0, 1.12, z, 40, 0.075, 0.08, steel)
    box(0, 0.69, z, 40, 0.048, 0.05, steel)
    // Insulated power conduits and supports under the maintenance walk.
    for (const y of [-1.27, -1.39]) {
      const z0 = z + 0.137 * side
      b.tube(pt(-portal, y, z0), pt(portal, y, z0), 0.046, iron, 6, 0.046, false)
    }
    for (let i = -6; i < 6; i++) {
      const a = (i * portal) / 6
      const c = ((i + 1) * portal) / 6
      const point = (x: number, y: number) => pt(x, y, z + 0.015 * side)
      b.quad(
        point(a, -1.56),
        point(c, -1.56),
        point(c, -0.1),
        point(a, -0.1),
        [0xffffff, 24, 1.14],
        streetArt.girder
      )
      box(a, 0.56, z, 0.094, 1.15, 0.088, steel)
      box(a, -0.85, z + 0.048 * side, 0.093, 1.49, 0.14, 0x30343b)
      box(a, -1.33, z + 0.146 * side, 0.074, 0.294, 0.117, steel)
      box((a + c) / 2, -0.19, z + 0.14 * side, c - a - 0.14, 0.086, 0.14, [0x1df3ff, 2, 1.32])
    }

    // Stanchions, steady arms and a gently sagging messenger wire. Keep the
    // lower contact wire level with the collector on the middle coach.
    const mast = side * 11.32
    box(mast, 3.64, -edge + 0.26, 0.13, 7.28, 0.17, silver)
    b.beam(pt(mast, 7.05, -edge + 0.27), pt(mast, 6.08, 0.51), 0.095, 0.091, steel)
    b.beam(pt(mast, 5.59, -edge + 0.27), pt(mast, 5.31, 0.29), 0.081, 0.086, steel)
    box(mast, 5.65, 0, 0.093, 1.17, 0.097, iron)
    const wire = (u: number) => pt(u * mast, 5.62 + 0.61 * u * u)
    for (let j = 0; j < 4; j++) {
      b.beam(wire(j / 4), wire((j + 1) / 4), 0.046, 0.043, steel)
      if (j > 0) b.beam(wire(j / 4), pt((j * mast) / 4, 5.03), 0.028, 0.028, iron)
    }
    b.beam(wire(1), pt(side * portal, 5.81), 0.05, 0.05, steel)
    b.beam(pt(mast, 7.21, -edge + 0.27), pt(side * portal, 6.91, -edge + 0.27), 0.043, 0.044, iron)
  }
  box(0, 5.03, 0, 40, 0.043, 0.041, iron)
  box(0, 7.21, -edge + 0.27, 22.64, 0.04, 0.04, iron)
  for (let j = -6; j <= 6; j++) {
    const x = j * 2.86
    box(x, -1.02, 0, 0.13, 0.93, 2 * edge - 0.31, iron)
    box(x, -1.52, 0, 0.27, 0.11, 2 * edge - 0.31, steel)
    if (j % 3 === 0) {
      box(x, -1.69, 0.81, 2.16, 0.22, 0.68, iron)
      box(x, -1.82, 0.81, 1.84, 0.08, 0.52, [0xffecd2, 2, 1.87])
    }
  }
  return { origin: pt(0, 0), yaw }
}

// Shell bands, recessed doors and bogies all move in one draw per crossing.
function coach(b: Batch, x: number, index: number, direction: number) {
  const end = Math.sign(x)
  const pt = (dx: number, y: number, z: number): V => [x + dx, y, z]
  const box = (dx: number, y: number, z: number, w: number, h: number, d: number, surface: Surface) =>
    b.box(...pt(dx, y, z), w, h, d, surface)
  const stripe: Surface = [0xff1355, 2, 0.68]
  box(0, 0.78, 0, 10.88, 0.53, 2.34, iron)
  box(-0.13 * end, 2.44, 0, 11.97 - 0.26 * Math.abs(end), 2.84, 2.87, silver)
  box(0, 3.92, 0, 11.61, 0.19, 2.25, steel)
  for (const side of [-1, 1]) {
    const face = (dx: number, y: number, z: number, w: number, h: number, surface: Surface, bay?: number) => {
      const pos = (u: number, v: number) => pt(dx + u * w, y + h * v, z * side)
      let uv: [number, number, number, number] | undefined
      if (bay !== undefined) {
        // Crop the window view at a narrow door so passengers retain the
        // same proportions as those in the wider seating bays.
        const [u, v, r, top] = streetArt.carriage[bay]
        const span = (r - u) * Math.min(index === 1 ? 0.83 : 1, w / (h * 2))
        const left = dx < 0 ? u : r - span
        uv = (index === 2) === side < 0 ? [left, v, left + span, top] : [left + span, v, left, top]
      }
      b.quad(pos(-0.5, -0.5), pos(0.5, -0.5), pos(0.5, 0.5), pos(-0.5, 0.5), surface, uv)
    }
    const roof = (dx: number, y: number, z: number) => pt(dx, y, side * z)
    b.quad(
      roof(-5.81, 3.81, 1.45),
      roof(5.81, 3.81, 1.45),
      roof(5.73, 4.03, 1.07),
      roof(-5.73, 4.03, 1.07),
      0xb2bdc4
    )
    face(0, 1.29, 1.45, 11.61, 0.34, [0x6e7377, 6])
    face(0, 3.73, 1.45, 11.61, 0.081, steel)
    face(0, 3.58, 1.45, 11.61, 0.047, 0xb6c2c3)
    for (const sign of [-1, 1]) {
      const x = sign * 3.41
      face(x, 2.39, 1.45, 1.52, 2.66, iron)
      face(x, 2.39, 1.46, 1.41, 2.57, [0x929ba9, 15])
      face(x, 2.74, 1.47, 0.97, 1.09, iron)
      face(x, 2.74, 1.48, 0.89, 0.93, [0xffd2ac, 24, 0.88], index % 2)
      face(x, 2.41, 1.49, 0.131, 2.53, iron)
      for (const center of [1.34, 5.01]) {
        const w = center < 2 ? 2.43 : 1.31
        if (sign === end && center > 2) {
          face(sign * 5.12, 2.78, 1.45, 1.37, 1.47, 0x0b1116)
          face(sign * 5.17, 2.77, 1.46, 1.14, 1.25, [0x20303c, 15])
          face(sign * 5.49, 2.74, 1.47, 0.067, 1.24, iron)
        } else {
          face(sign * center, 2.7, 1.45, w, 1.21, iron)
          face(sign * center, 2.7, 1.46, w - 0.13, 1.07, [0xffedda, 24, 1.16], (index + Number(sign > 0)) % 2)
          if (w > 2) face(sign * center, 2.7, 1.47, 0.045, 1.1, iron)
        }
      }
      for (const at of [3.18, 4.86]) {
        const rim = (a: number, r: number, z: number) =>
          pt(sign * at + Math.cos(a) * r, 0.62 + Math.sin(a) * r, side * z)
        // Only the tread and outboard face show below the bogie skirt.
        b.grid(8, 1, (u, v) => rim(u * Math.PI * 2, 0.38, 0.71 + v * 0.48), iron)
        for (let j = 0; j < 8; j++) {
          const a = (j * Math.PI) / 4
          b.tri(rim(0, 0, 1.19), rim(a, 0.38, 1.19), rim(a + Math.PI / 4, 0.38, 1.19), 0x252d39)
          b.tri(rim(0, 0, 1.25), rim(a, 0.174, 1.195), rim(a + Math.PI / 4, 0.174, 1.195), silver)
        }
      }
      box(sign * 4.01, 0.72, 1.21 * side, 2.31, 0.21, 0.12, 0x51555a)
    }
    face(0, 1.82, 1.51, 11.65, 0.183, stripe)
    box(3.27 * side, 4.17, 0, 2.84, 0.31, 1.48, [0x575e6e, 6])
  }
  if (end < 1) box(6.2, 2.36, 0, 0.49, 2.73, 2.55, [0x20222a, 6])
  if (end) {
    const nose = (x: number, y: number, z: number) => pt(end * x, y, z)
    box(end * 5.91, 1.55, 0, 0.41, 1.02, 2.62, silver)
    box(end * 6.12, 1.82, 0, 0.049, 0.18, 2.66, stripe)
    box(end * 5.98, 3.57, 0, 0.074, 0.113, 0.81, [0xffac57, 2, 1.42])
    b.quad(nose(6.11, 2.04, 1.27), nose(6.11, 2.04, -1.27), nose(5.92, 3.66, -1.27), nose(5.92, 3.66, 1.27), iron)
    b.quad(
      nose(5.92, 3.66, 1.27),
      nose(5.92, 3.66, -1.27),
      nose(5.73, 4.03, -1.07),
      nose(5.73, 4.03, 1.07),
      0x889196
    )
    for (const side of [-1, 1]) {
      const edge = (x: number, y: number, z: number) => nose(x, y, z * side)
      b.quad(
        edge(6.14, 2.17, 0.04),
        edge(6.14, 2.17, 1.18),
        edge(5.98, 3.39, 1.18),
        edge(5.98, 3.39, 0.04),
        [0x18252d, 15]
      )
      b.quad(edge(5.71, 2.04, 1.43), edge(6.11, 2.04, 1.27), edge(5.92, 3.66, 1.27), edge(5.71, 3.82, 1.43), iron)
      b.tri(edge(5.71, 3.82, 1.43), edge(5.92, 3.66, 1.27), edge(5.73, 4.03, 1.07), 0x889196)
      b.quad(edge(5.71, 1.04, 1.43), edge(6.11, 1.04, 1.3), edge(6.11, 2.04, 1.3), edge(5.71, 2.04, 1.43), silver)
      const lamp: Surface = end === direction ? [0xffce84, 2, 2.8] : [0xff242e, 2, 1.6]
      box(end * 6.15, 1.59, side * 1.06, 0.077, 0.19, 0.42, lamp)
      b.quad(edge(5.72, 1.46, 1.47), edge(6.16, 1.46, 1.3), edge(6.16, 1.69, 1.3), edge(5.72, 1.69, 1.47), lamp)
    }
  } else {
    for (const d of [-1, 1]) {
      const joint = pt(-0.62, 4.6, d * 0.46)
      b.beam(pt(0.52, 4.03, d * 0.46), joint, 0.08, 0.08, iron)
      b.beam(joint, pt(0.39, 4.95, d * 0.46), 0.064, 0.065, iron)
    }
    box(0.39, 4.97, 0, 0.13, 0.083, 1.63, steel)
  }
}

export function metroTrain(at: number, direction: number) {
  const batch = new Batch()
  const starts: number[] = []
  for (const [index, x] of coaches.entries()) {
    starts.push(batch.indexCount)
    coach(batch, x, index, direction)
  }
  starts.push(batch.indexCount)
  // The first crossing is timed for a standing start. Use race time for
  // all three so replay seeks and reduced motion remain deterministic.
  const phase = at < 200 ? 3.2 : 0
  const range = { x: 0, start: 0, count: 0 }
  const pose = (time: number) => {
    const x = direction * (mod(time + phase + 4, 8) - 4) * 11
    // Cut at a coupling only when it is safely behind a station wall.
    let first = 0,
      end = coaches.length
    while (first < end && x + coaches[first] < -tunnelCenter) first++
    while (end > first && x + coaches[end - 1] > tunnelCenter) end--
    range.x = x
    range.start = starts[first]
    range.count = starts[end] - starts[first]
    return range
  }
  return { batch, pose }
}
