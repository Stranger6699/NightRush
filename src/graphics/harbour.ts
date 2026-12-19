import { randomSource, TAU } from '../game/math'
import type { RoadPoint, Track } from '../game/track'
import type { City } from './architecture'
import { Batch, type Surface, type V } from './mesh'
import { coastGate, pierGates } from './shoreline'
import { place } from './trackside'

type Site = Pick<City, 'batch'>
export const seaLevel = -11
const concrete = 0xc2b7b0
const steel = 0x46445a
const lamp: Surface = [0xffde9b, 2, 1.8]
const beacon: Surface = [0xff5231, 9, 2.1]
const freight = [0x3a627f, 0x953e37, 0xc38a41, 0x756186, 0x376d69, 0xb4543b]

// Pylon station, pylon count and span in metres. These stations keep
// both fans of stays clear of the staggered lamp arms on each curve.
const spans = [
  [92.75, 3, 105.5],
  [2069.75, 2, 74.5],
  [3333.25, 2, 85.5],
]

// Leave room for the spectator canopies at the outer ends, as well as
// the cable anchorages and pylons along the length of the bridge.
export function inBridgeSpan(t: Track, s: number) {
  return (
    t.index === 1 &&
    spans.some(
      ([start, count, span]) => Math.abs(t.delta(s, start + (count - 1) * span * 0.5)) <= count * span * 0.5 + 19
    )
  )
}

// Local X points to the right of the course and local Z back towards the
// grid. Quays and vessels share a level datum independent of the road pitch.
function frame(p: RoadPoint, elevation = p.y) {
  const origin = { ...p, y: elevation }
  return (x: number, y: number, z = 0) => place(origin, x, y, z)
}

function bridge(b: Batch, t: Track, s: number, span: number, height: number) {
  const p = t.at(s),
    pt = frame(p)
  const width = t.half + 2.95
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, mat: Surface) =>
    b.box(...pt(x, y, z), w, h, d, mat, p.yaw)
  for (const side of [-1, 1]) {
    const x = width * side,
      crown = 1.13 * side
    const footing = seaLevel - p.y
    b.beam(pt(x, footing - 1), pt(x, 5.8), 2.52, 3.08, concrete)
    box(x, footing + 0.6, 0, 4.5, 2.8, 6.3, steel)
    box(x, footing + 2.06, 0, 4.58, 0.36, 6.35, 0xe7943b)
    b.beam(pt(x, 5.42), pt(crown, height), 2.84, 2.26, concrete)
    box(x, 4.08, 0, 2.88, 0.67, 3.32, steel)
    box(x, 4.47, 0, 2.9, 0.12, 3.33, lamp)
    box(crown, height + 0.12, 0, 2.31, 0.85, 3.18, steel)
    box(crown, height + 0.79, 0, 0.41, 0.57, 0.46, beacon)
    for (const direction of [-1, 1]) {
      const face = -direction * 1.45
      b.beam(pt(x, 5.55, face), pt(crown, height, face), 0.13, 1.45, 0x705d65)
      b.beam(
        pt(x - side * 0.83, 5.22, face),
        pt(crown - side * 0.85, height - 0.24, face),
        0.18,
        0.26,
        [0xffbd6a, 2, 1.49]
      )
      // The longest stays end highest on the pylon. A continuous edge
      // girder follows the bend and slope all the way to the next span.
      let last = pt(x, -0.32)
      for (let i = 1; i <= 7; i++) {
        const distance = (direction * (span * 0.5 * i)) / 7
        const q = t.at(s + distance, x)
        const base: V = [q.x, q.y - 0.32, q.z]
        b.beam(last, base, 4.19, 0.83, steel)
        last = base
        if (i === 7) continue
        const f = 0.39 + 0.09 * i
        const top = pt(x + (crown - x) * f, 5.42 + (height - 5.42) * f, face)
        b.beam(top, [q.x, q.y + 0.32, q.z], 0.122, 0.122, 0xf9d6a2)
        b.box(q.x, q.y + 0.32, q.z, 0.61, 0.66, 1.54, 0x86787a, q.yaw)
        b.box(q.x, q.y + 0.66, q.z, 0.47, 0.096, 0.89, lamp, q.yaw)
      }
    }
  }
  box(0, -1.05, 0, width * 2, 1.57, 3.01, concrete)
  const truss = width - ((width - 1.13) * (14.72 - 5.42)) / (height - 5.42)
  box(0, 14.72, 0, truss * 2, 1.02, 1.94, concrete)
  box(0, 14.23, 0, truss * 2 - 1.8, 0.19, 2.07, [0x72e6fb, 2, 1.45])
  for (const d of [-1, 1]) {
    b.beam(pt(d * (truss - 2.8), 14.28), pt(d * truss, 12.15), 1.33, 0.42, concrete)
    box(d * (truss - 1.17), 15.33, 0, 0.44, 0.25, 1.16, lamp)
  }
}

function turbine(b: Batch, x: number, z: number, h: number, yaw: number, phase: number, rpm: number) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  const hub = (u: number, v: number, w: number): V => [x + c * u - s * w, h + v, z + s * u + c * w]
  b.tube([x, seaLevel - 1, z], [x, seaLevel + 5, z], 2.28, 0xbb8335, 9, 2.18, false)
  b.tube([x, seaLevel + 5, z], [x, h, z], 1.81, 0xdacbca, 10, 0.72, false)
  b.tube([x, seaLevel + 4.66, z], [x, seaLevel + 5.28, z], 2.71, steel, 9)
  b.box(...hub(0, 0, -0.72), 2.49, 2.31, 5.22, 0xddd2cc, yaw)
  b.box(...hub(0, 0, -3.38), 2.37, 0.74, 0.18, steel, yaw)
  b.box(...hub(0, 1.43, -2.2), 0.5, 0.56, 0.54, beacon, yaw)
  b.tube(hub(0, 0, 1.76), hub(0, 0, 3.9), 1.42, 0xf9ded0, 10, 0.49)
  // Store the blade plane in metres, not a 0..1 decal. mesh.vert turns
  // every vertex about its own shaft in the same draw as the static tower.
  const rate = 32 + (rpm * TAU) / 60
  const radius = h * 0.53
  for (let blade = 0; blade < 3; blade++) {
    const angle = phase + (blade * TAU) / 3
    const section = (u: number, r: number) => {
      const chord = (u - 0.5) * (0.46 + 1.83 * Math.min(r * 4.5, (1 - r) * 1.28)) - r * r
      return [
        radius * r * Math.cos(angle) + chord * Math.sin(angle),
        radius * r * Math.sin(angle) - chord * Math.cos(angle),
      ] as const
    }
    for (const [start, end, steps, color] of [
      [0.02, 0.9, 4, 0xf6e9df],
      [0.9, 1, 1, 0xf3482b],
    ]) {
      b.grid(
        1,
        steps,
        (u, v) => hub(...section(u, start + (end - start) * v), 2.77),
        [color, rate],
        (_, u, v) => [...section(u, start + (end - start) * v)]
      )
    }
  }
}

function windFarms(city: Site) {
  const random = randomSource(7934)
  // Each row follows a surveyed line in open water. Rotors face the same
  // prevailing wind, including across the two sides of a hairpin.
  for (const [x, z, dx, dz, n] of [
    [116, -81, 1, -98, 5],
    [-98, -62, -2, -94, 4],
    [690, -312, 97, 0, 4],
    [924, 66, -96, 18, 4],
    [108, 110, 82, -20, 4],
    [407, 464, 86, 0, 4],
  ]) {
    const b = new Batch()
    const height = 39 + random() * 17
    for (let i = 0; i < n; i++) {
      turbine(b, x + dx * i, z + dz * i, height, 0.56 + random() * 0.08, random() * TAU, 7.5 + random() * 2.2)
    }
    const sphere = city.batch(b)?.geometry.boundingSphere
    // At most half a radius separates the three static tips from the
    // furthest swept point, even when just one blade enters the frustum.
    if (sphere) sphere.radius += 16
  }
}

function lighthouse(b: Batch, x: number, z: number, height: number) {
  const base = (y: number): V => [x, y + seaLevel, z]
  const point = (a: number, y: number, r: number): V => [x + r * Math.cos(a), y + seaLevel, z + r * Math.sin(a)]
  b.tube(base(-1), base(3.4), 10.8, steel, 14, 8.6)
  b.tube(base(3.4), base(4.31), 8.78, concrete, 14)
  for (let i = 0; i < 5; i++) {
    const y = 4.31 + ((height - 4.31) * i) / 5
    b.tube(
      base(y),
      base(y + (height - 4.31) / 5),
      4.19 - i * 0.39,
      i % 2 ? 0xd5422b : 0xe4d8cb,
      14,
      4.19 - (i + 1) * 0.39,
      false
    )
  }
  b.tube(base(height), base(height + 0.63), 3.74, steel, 14)
  b.tube(base(height + 0.62), base(height + 3.49), 1.81, lamp, 10)
  b.tube(base(height + 3.49), base(height + 5.03), 2.47, 0xa73827, 10, 0.41)
  b.tube(base(height + 1.72), base(height + 1.83), 3.63, 0xccb7a4, 14, 3.63, false)
  for (let i = 0; i < 7; i++) {
    const a = (i * TAU) / 7
    b.beam(point(a, height + 0.58, 3.63), point(a, height + 1.77, 3.63), 0.124, 0.124, steel)
    b.beam(point(a, height + 0.58, 1.87), point(a, height + 3.54, 1.87), 0.206, 0.193, steel)
  }
}

// Model corrugations on the outermost load only. Containers behind that
// row keep their colour blocks without hidden ribs and door hardware.
function container(b: Batch, p: RoadPoint, x: number, y: number, z: number, color: number, exposed: boolean) {
  const pt = frame(p, seaLevel)
  b.box(...pt(x, y, z), 2.53, 2.64, 12.22, color, p.yaw)
  if (!exposed) return
  const wall = (u: number, v: number) => pt(x + 1.29, y + v, z + u)
  for (let i = -5; i <= 5; i++) {
    const u = i * 0.95
    b.quad(wall(u - 0.09, -1.14), wall(u + 0.09, -1.14), wall(u + 0.09, 1.14), wall(u - 0.09, 1.14), [
      color,
      0,
      0.63,
    ])
  }
  b.quad(wall(4.96, 0.22), wall(5.86, 0.22), wall(5.86, 0.91), wall(4.96, 0.91), 0xeedcbb)
}

function ship(b: Batch, p: RoadPoint, index: number, random: () => number) {
  const pt = frame(p, seaLevel)
  const x = 21
  const box = (dx: number, y: number, z: number, w: number, h: number, d: number, mat: Surface) =>
    b.box(...pt(x + dx, y, z), w, h, d, mat, p.yaw)
  const hull = [0x223450, 0x5c4148, 0x2d4562][index]
  const stations = [
    [-59, 0.28, 11],
    [-48, 7.84, 9.13],
    [-34, 9.5, 8],
    [44, 9.5, 8],
    [56, 7.2, 8],
  ]
  for (let i = 1; i < stations.length; i++) {
    const [z0, w0, y0] = stations[i - 1]
    const [z1, w1, y1] = stations[i]
    for (const side of [-1, 1]) {
      const a = (u: number, h: number) => pt(x + side * u * w0, h, z0)
      const c = (u: number, h: number) => pt(x + side * u * w1, h, z1)
      b.quad(a(0.91, -1), c(0.91, -1), c(0.94, 1.7), a(0.94, 1.7), 0x973e32)
      b.quad(a(0.94, 1.7), c(0.94, 1.7), c(1, y1), a(1, y0), hull)
      b.quad(a(1, y0), c(1, y1), c(0, y1), a(0, y0), steel)
      b.beam(a(1, y0), c(1, y1), 0.17, 0.31, 0xcf9e61)
    }
  }
  for (const [z, w, y] of [stations[0], stations.at(-1)!]) box(0, y * 0.5 - 0.5, z, w * 2, y + 1, 0.18, hull)

  for (let row = -2; row <= 2; row++)
    for (let j = 0; j < 5; j++) {
      const count = 1 + Math.floor(random() * 3)
      for (let k = 0; k < count; k++)
        container(
          b,
          p,
          x + row * 2.72,
          9.32 + k * 2.64,
          -27 + j * 12.62,
          freight[Math.floor(random() * freight.length)],
          row === 2
        )
    }
  // Engine-room casing, funnel, wheelhouse glazing and navigation lights.
  box(0, 12.8, 38, 12.7, 9.6, 13.7, 0xbcb6ae)
  box(0, 18.06, 34.85, 17.02, 1.77, 8.52, 0x233749)
  box(0, 19.12, 34.85, 17.45, 0.39, 8.95, 0xd5c6ae)
  box(0, 19.82, 43.2, 5.3, 4.74, 4.33, 0xa04030)
  box(0, 22.16, 43.2, 5.48, 1.03, 4.51, steel)
  box(0, 23.19, 34.8, 0.31, 7.8, 0.34, 0xccc2ab)
  box(0, 24.09, 34.8, 4.48, 0.21, 0.22, 0xccc2ab)
  box(0, 27.15, 34.8, 0.43, 0.49, 0.48, lamp)
  for (const side of [-1, 1]) {
    box(side * 8.48, 19.47, 30.8, 0.45, 0.46, 0.44, [side < 0 ? 0xff3321 : 0x4dffb4, 2, 1.6])
    for (let i = 0; i < 3; i++) box(side * 6.41, 10.13 + i * 2.72, 38, 0.17, 0.72, 11.9, 0x313950)
    for (let i = 0; i < 6; i++) box(side * 6.52, 12.85, 32.38 + i * 2.26, 0.14, 8.72, 0.29, concrete)
    b.beam(pt(10.13, 6.12, side * 64), pt(x - 7, 8.12, side * 43), 0.13, 0.13, steel)
  }
}

function terminal(b: Batch, p: RoadPoint, index: number) {
  const pt = frame(p, seaLevel + 5.5)
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, mat: Surface) =>
    b.box(...pt(x, y, z), w, h, d, mat, p.yaw)
  const orange = [0xc85436, 0xe58237, 0xa64933][index]
  const random = randomSource(3407 + 97 * index)
  box(-9, -3.52, 0, 38, 7.04, 168, 0x5b5261)
  for (const d of [-1, 1]) {
    box(d * 8, 0.13, 0, 0.54, 0.26, 163, steel)
    box(9.61, 0.42, d * 64, 0.69, 0.84, 0.67, 0xf4bf66)
    // Port and starboard channel markers, clear of the mooring lines.
    const buoy = (h: number) => pt(12, h - 5.5, d * 96)
    b.tube(buoy(-0.84), buoy(1.13), 1.42, steel, 8, 1.1)
    b.tube(buoy(1.13), buoy(4.13), 0.65, d === 1 ? 0xe0483f : 0x239c83, 8, 0.39, false)
    b.box(...buoy(4.49), 0.76, 0.76, 0.76, [d === 1 ? 0xff4945 : 0x52ffe1, 9, 2.3])
  }
  for (let i = -5; i <= 5; i++) box(10.23, -2.31, i * 14.8, 0.69, 4.53, 1.48, 0x26283a)
  for (let j = -5; j <= 5; j++)
    for (let i = 0; i < 2; i++) {
      const rows = 1 + Math.floor(random() * 4)
      for (let k = 0; k < rows; k++)
        container(
          b,
          p,
          -18 + i * 3.2,
          5.5 + 1.32 + k * 2.64,
          j * 13.73,
          freight[Math.floor(random() * freight.length)],
          i === 1
        )
    }
  for (const z of index === 1 ? [0, 49] : [-44, 0, 44]) {
    const trolley = z === 0 ? 21 : -14 - random() * 4
    const hoist = z === 0 ? 19 : 14 + random() * 6
    for (const d of [-1, 1]) {
      const side = z + d * 3.41
      box(0, 27, side, 1.24, 38, 1.23, orange)
      box(6, 29, side, 60, 1.39, 1.3, orange)
      b.beam(pt(-8, 1, side), pt(0, 26, side), 1.53, 1.4, orange)
      b.beam(pt(8, 1, side), pt(0, 26, side), 1.53, 1.4, orange)
      b.beam(pt(-21, 29, side), pt(0, 46, side), 0.22, 0.2, steel)
      b.beam(pt(0, 46, side), pt(34, 29, side), 0.21, 0.23, steel)
      b.beam(pt(0, 46, side), pt(19, 29, side), 0.15, 0.14, steel)
      box(d * 8, 1, z, 2.18, 1.64, 11, steel)
      for (const edge of [-1, 1])
        box(trolley + edge * 0.91, (hoist + 28) * 0.5, z + 5 * d, 0.13, 28 - hoist, 0.13, steel)
      box(34, 28.12, side, 0.74, 0.47, 1, lamp)
      box(18, 31.88, side, 36, 0.42, 0.38, orange)
      for (let i = 0; i < 9; i++)
        b.beam(
          pt(i * 4, i % 2 ? 29.43 : 31.88, side),
          pt(i * 4 + 4, i % 2 ? 31.88 : 29.43, side),
          0.32,
          0.33,
          orange
        )
    }
    box(0, 46, z, 1.44, 1, 8.11, orange)
    box(0, 46.77, z, 0.55, 0.67, 0.57, beacon)
    box(0, 9, z, 12.18, 1.67, 8.1, orange)
    box(-18.5, 30.91, z, 9.9, 2.54, 8.22, steel)
    box(trolley, 27.87, z, 3.07, 1.42, 11.48, 0xda9829)
    box(trolley + 2.1, 26.64, z, 2.38, 2.12, 3.47, 0x192d42)
    box(trolley + 2.1, 25.54, z, 2.54, 0.32, 3.84, orange)
    box(trolley, hoist, z, 2.96, 0.86, 11.21, 0xedaf3c)
    if (z === 0) container(b, p, trolley, 5.5 + hoist - 1.75, z, freight[1 + index], true)
  }
  ship(b, p, index, random)
}

function accessBridge(b: Batch, p: RoadPoint, gate: V) {
  const start = frame(p, seaLevel + 5.5)(-25, 0)
  const dx = gate[0] - start[0],
    dz = gate[2] - start[2]
  const length = Math.hypot(dx, dz)
  const pt = (s: number, x: number, y: number): V => [
    start[0] + (s * dx + x * dz) / length,
    start[1] + (s * (gate[1] - start[1])) / length + y,
    start[2] + (s * dz - x * dx) / length,
  ]
  // Overlap both abutments just below grade. The wall opening and the
  // road share a centre even when the shoreline changes with the track.
  b.beam(pt(0, 0, -0.47), pt(length + 4, 0, -0.47), 8.06, 0.89, 0x685d6a)
  for (const side of [-1, 1]) b.beam(pt(3, side * 3.84, 0.27), pt(length, side * 3.84, 0.27), 0.35, 0.66, concrete)
  const spans = Math.ceil(length / 32)
  for (let i = 1; i < spans; i++) {
    const s = (i * length) / spans
    b.beam(pt(s, 0, -6.3), pt(s, 0, -1.18), 2.07, 1.84, steel)
    b.beam(pt(s, -3.78, -1.17), pt(s, 3.78, -1.17), 2.49, 0.62, concrete)
    b.box(...pt(s, i % 2 ? 3.84 : -3.84, 0.76), 0.32, 0.35, 0.32, lamp)
  }
  for (let s = 6; s < length - 9; s += 11) {
    const stripe = (x: number, z: number) => pt(s + z, x, 0.014)
    b.quad(stripe(-0.09, 0), stripe(-0.09, 5), stripe(0.09, 5), stripe(0.09, 0), 0xe6cf9c)
  }
}

export function buildBay(city: Site, t: Track) {
  for (const [start, count, span] of spans) {
    const b = new Batch()
    for (let i = 0; i < count; i++) bridge(b, t, start + i * span, span, i === 1 ? 42 : 36)
    city.batch(b)
  }
  windFarms(city)
  const shore = new Batch()
  lighthouse(shore, 68, -423, 31)
  lighthouse(shore, 736, -185, 19)
  lighthouse(shore, 88, 356, 24)
  for (const [i, f] of [0.245, 0.44, 0.718].entries()) {
    const b = new Batch()
    const p = t.at(f * t.length, -73)
    terminal(b, p, i)
    accessBridge(shore, p, coastGate(t, pierGates[i]))
    city.batch(b)
  }
  city.batch(shore)
}
