import type { Mesh } from 'three'
import { mix, randomSource, TAU } from '../game/math'
import { buildingKey } from '../game/auroraPower'
import type { RoadPoint, Track } from '../game/track'
import type { AuroraTerrain } from './auroraTerrain'
import { Batch, type Surface, type V } from './mesh'
import { place } from './trackside'
import { wireLamp } from './auroraGrid'

const amber: Surface = [0xffaf55, 2, 1.21]
const mint: Surface = [0x64ffdf, 2, 1.09]
const beacon: Surface = [0xff412e, 9, 1.79]
const alloy: Surface = [0x8193a8, 15]
const slate = 0x33374a
const snow = 0xc5e6f6
type Lot = { x: number; z: number; radius: number }

function turn(p: RoadPoint, by: number) {
  const yaw = p.yaw + by
  return { ...p, yaw, rx: Math.cos(yaw), rz: Math.sin(yaw) }
}

function chalet(b: Batch, p: RoadPoint, ground: AuroraTerrain, rand: () => number) {
  const w = 5.4 + rand() * 3.1
  const d = 4.4 + rand() * 2.2
  const floors = rand() < 0.36 ? 2 : 3
  const roof = 3.24 * floors + 0.45
  const peak = roof + 0.66 * w
  const timber = [0x664449, 0x485665, 0x7d584b, 0x494453][Math.floor(rand() * 4)]
  // Stone footings span the change in grade under all four walls.
  const heights = [ground.height(p.x, p.z)]
  for (const x of [-w, w])
    for (const z of [-d, d]) {
      const q = place(p, x, 0, z)
      heights.push(ground.height(q[0], q[2]))
    }
  const base = Math.max(...heights) + 0.38
  const foot = Math.min(...heights) - 3
  const pt = (x: number, h: number, z: number) => place(p, x, base - p.y + h, z)
  // Flat trim shares the batch with the framing. Keep the overhanging
  // balconies and eaves solid, but omit the hidden backs of the shutters.
  const panel = (x: number, h: number, z: number, width: number, height: number, surface: Surface) => {
    const corner = (u: number, v: number) => pt(x + width * u, h + height * v, z)
    b.quad(corner(-0.5, -0.5), corner(0.5, -0.5), corner(0.5, 0.5), corner(-0.5, 0.5), surface)
  }
  b.box(p.x, (base + foot) / 2, p.z, w * 2 + 0.28, base - foot, d * 2 + 0.28, [0x536077, 6], p.yaw)
  b.box(...pt(0, roof / 2, 0), w * 2, roof, d * 2, [timber, 6], p.yaw)
  for (const side of [-1, 1]) {
    const eave = (z: number, h = 0) => pt(side * (w + 0.91), roof - 0.6 + h, z)
    const ridge = (z: number, h = 0) => pt(0, peak + h, z)
    const length = d + 1.01
    b.tri(pt(-w, roof, side * d), pt(w, roof, side * d), ridge(side * d), timber)
    b.quad(eave(-length), eave(length), ridge(length), ridge(-length), slate)
    b.quad(eave(-length, 0.3), eave(length, 0.3), ridge(length, 0.3), ridge(-length, 0.3), snow)
    b.quad(eave(-length), eave(length), eave(length, 0.3), eave(-length, 0.3), 0x8ca3b7)
    for (const z of [-length, length]) {
      b.quad(eave(z, -0.15), ridge(z, -0.15), ridge(z, 0.3), eave(z, 0.3), slate)
      if (z > 0) b.quad(eave(z + 0.04), ridge(z + 0.04), ridge(z + 0.04, 0.13), eave(z + 0.04, 0.13), amber)
    }
    panel(0, roof + 1.03, side * (d + 0.04), 1.66, 1.36, slate)
    for (const x of [-0.33, 0.33]) panel(x, roof + 1.03, side * (d + 0.09), 0.51, 0.94, w > 6.6 ? amber : 0x293744)
    for (const x of [-w, w]) panel(x, roof / 2, (d + 0.033) * side, 0.24, roof, 0x423341)
    for (let floor = 0; floor < floors; floor++) {
      const h = 3.24 * floor
      const faces = [
        (x: number, y: number) => pt(x, h + y, side * (d + 0.04)),
        (z: number, y: number) => pt(side * (w + 0.04), h + y, z),
      ]
      for (const face of faces) {
        for (const x of [-3.1, 0, 3.1]) {
          const pane: Surface = rand() < 0.32 ? 0x284457 : rand() < 0.63 ? amber : [0xffdb93, 2, 0.96]
          for (const dx of [-0.43, 0.43]) {
            const a = x + dx
            b.quad(face(a - 0.38, 0.71), face(a + 0.38, 0.71), face(a + 0.38, 2.44), face(a - 0.38, 2.44), pane)
          }
        }
      }
      if (floor > 0) {
        b.box(...pt(0, h, side * (d + 0.59)), w * 1.85, 0.24, 1.37, slate, p.yaw)
        panel(0, h + 0.78, side * (d + 1.13), w * 1.85, 0.58, timber)
        panel(0, h + 1.13, side * (d + 1.13), w * 1.87, 0.13, snow)
        for (const x of [-0.88, 0, 0.88]) panel(x * w, h + 0.52, side * (d + 1.08), 0.18, 1.04, slate)
      }
    }
  }
  panel(0, 1.31, d + 0.13, 2.05, 2.66, slate)
  panel(0, 1.73, d + 0.19, 1.04, 0.87, amber)
  b.box(...pt(0, 2.75, d + 0.58), 2.43, 0.21, 1.32, snow, p.yaw)
  b.box(...pt(w * 0.46, peak - 0.72, -d * 0.39), 0.91, 4.25, 1.22, 0x765362, p.yaw)
  b.box(...pt(w * 0.46, peak + 1.46, -d * 0.39), 1.18, 0.32, 1.52, slate, p.yaw)
}

// The clock face marks the village on the inside of the opening valley.
function clockTower(b: Batch, p: RoadPoint, ground: AuroraTerrain) {
  const y = ground.height(p.x, p.z) - p.y + 3
  const center = (h: number) => place(p, 0, y + h)
  b.box(...center(7), 7.8, 29, 7.8, [0x596173, 6], p.yaw)
  b.box(...center(17.21), 9.16, 0.61, 9.16, slate, p.yaw)
  b.box(...center(21.1), 8.58, 7.23, 8.58, 0x60525b, p.yaw)
  b.box(...center(24.85), 10.51, 0.41, 10.51, snow, p.yaw)
  for (let i = 0; i < 4; i++) {
    const face = turn(p, (i * TAU) / 4)
    const pt = (x: number, h: number, d: number) => place(face, x, y + h, d)
    b.tri(pt(-5.25, 25, 5.25), pt(5.25, 25, 5.25), center(35.2), i % 2 ? 0x7b8ba4 : snow)
    b.beam(pt(-5.25, 25, 5.25), center(35.2), 0.16, 0.16, amber)
    b.tube(pt(0, 21.2, 4.29), pt(0, 21.2, 4.48), 2.95, slate, 24)
    b.tube(pt(0, 21.2, 4.48), pt(0, 21.2, 4.56), 2.61, [0xffcc7a, 2, 1.04], 24)
    for (const [x, h] of [
      [-1.29, 0.97],
      [1.87, 1.12],
    ])
      b.beam(pt(0, 21.2, 4.66), pt(x, h + 21.2, 4.66), 0.26, 0.24, 0x17223b)
    for (let k = 0; k < 4; k++) b.box(...pt(0, 2.7 + 3.8 * k, 3.94), 1.37, 2.3, 0.13, amber, face.yaw)
  }
  b.tube(center(35), center(37.4), 0.15, alloy, 6)
  b.box(...center(37.6), 0.42, 0.56, 0.42, beacon)
}

const span = 78
const wireSections = 24
const liftHeight = (left: number, right: number, t: number) => mix(left, right, t) - 14 * t * (1 - t)

function cableway(b: Batch, p: RoadPoint, ground: AuroraTerrain, lots: Lot[]) {
  const pt = (x: number, h: number, z = 0) => place(p, x, h, z)
  const floor = (x: number) => {
    const v = pt(x, 0)
    return ground.height(v[0], v[2]) - p.y
  }
  const low = Math.max(floor(-span) + 12, 23)
  const high = Math.max(floor(span) + 12, 29)
  const cable = (t: number, lane: number): V => pt((2 * t - 1) * span, liftHeight(low, high, t), lane * 2.9)
  // Leave a clearing under each moving car, not just at the terminals.
  for (let i = -6; i <= 6; i++) {
    const [x, , z] = pt(i * 12, 0)
    lots.push({ x, z, radius: 9 })
  }
  for (const side of [-1, 1]) {
    const x = span * side
    const center = pt(x, 0)
    lots.push({ x: center[0], z: center[2], radius: 10 })
    const platform = side < 0 ? low : high
    const foot = floor(x) - 6
    b.box(...pt(x, (foot + platform) / 2), 5.2, platform - foot, 7, slate, p.yaw)
    for (const z of [-3.56, 3.56]) {
      for (const dx of [-2.31, 2.31]) b.beam(pt(x + dx, foot, z), pt(x + dx, platform, z), 0.49, 0.42, alloy)
      b.beam(pt(x, foot, z), pt(x, platform, z), 0.22, 0.22, mint)
    }
    b.box(...pt(x, platform - 3.8), 10.5, 1.47, 9.2, 0xb43231, p.yaw)
    b.box(...pt(x, platform - 1.8), 9.92, 2.54, 8.7, 0x2a5169, p.yaw)
    b.box(...pt(x, platform - 0.61), 10.23, 0.31, 8.91, amber, p.yaw)
    b.box(...pt(x, platform + 0.16), 11.32, 1.21, 9.74, snow, p.yaw)
    b.box(...pt(x, platform + 1.11), 0.71, 0.83, 0.71, beacon, p.yaw)
    for (let i = 0; i < wireSections; i++)
      b.beam(cable(i / wireSections, side), cable((i + 1) / wireSections, side), 0.19, 0.22, 0x192334)
  }
  return { p, low, high }
}

export function gondola(key?: number) {
  const b = new Batch()
  const red: Surface = [0xf84026, 2, 0.86]
  const glass: Surface = [0x334e69, 15]
  const ring = (h: number, w: number, d: number): V[] => [
    [w, h, d - 0.44],
    [w - 0.44, h, d],
    [0.44 - w, h, d],
    [-w, h, d - 0.44],
    [-w, h, 0.44 - d],
    [0.44 - w, h, -d],
    [w - 0.44, h, -d],
    [w, h, 0.44 - d],
  ]
  let edge = ring(-2.02, 2.22, 1.22)
  const band = (h: number, w: number, d: number, surface: Surface) => {
    const next = ring(h, w, d)
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8
      b.quad(edge[i], edge[j], next[j], next[i], surface)
    }
    edge = next
  }
  const cap = () => {
    for (let i = 1; i < 7; i += 2) b.quad(edge[0], edge[i], edge[i + 1], edge[i + 2], slate)
  }
  cap()
  band(-2.28, 2.62, 1.58, red)
  band(-2.41, 2.64, 1.63, slate)
  band(-4.11, 2.84, 1.84, glass)
  band(-4.23, 2.85, 1.85, slate)
  band(-4.38, 2.85, 1.85, snow)
  band(-5.18, 2.65, 1.69, red)
  band(-5.54, 2.17, 1.29, slate)
  cap()
  b.box(0, -0.12, 0, 1.86, 0.33, 0.37, slate)
  for (const side of [-1, 1]) {
    b.beam([0, -0.16, 0], [1.13 * side, -2.1, 0], 0.23, 0.25, alloy)
    b.tube([0.73 * side, 0.09, -0.24], [0.73 * side, 0.09, 0.24], 0.19, alloy, 8)
    const windows = b.count
    for (const across of [true, false]) {
      const pane = (u: number, v: number): V =>
        across ? [u, -2.48 - v * 1.59, side * (1.69 + v * 0.2)] : [side * (2.7 + v * 0.19), -2.48 - v * 1.59, u]
      const n = across ? 4 : 2
      for (let i = 0; i < n; i++) {
        const x = (i - (n - 1) * 0.5) * 1.09
        b.quad(pane(x - 0.49, 0), pane(x + 0.49, 0), pane(x + 0.49, 0.19), pane(x - 0.49, 0.19), amber)
        b.quad(pane(x - 0.49, 0.19), pane(x + 0.49, 0.19), pane(x + 0.49, 0.84), pane(x - 0.49, 0.84), [
          0xffcd94,
          2,
          i % 3 ? 0.61 : 0.39,
        ])
      }
    }
    if (key !== undefined) wireLamp(b, windows, key)
  }
  return b
}

// The race clock also drives replay seeking and the stationary reduced-motion
// pose. Interpolate on the actual cable segments, keeping each body vertical.
export function moveGondola(mesh: Mesh, lift: ReturnType<typeof cableway>, lane: number, time: number) {
  const { p, low, high } = lift
  const t = 0.5 + lane * 0.44 * Math.cos(time * 0.081 + 1.21)
  const index = Math.floor(t * wireSections)
  const a = liftHeight(low, high, index / wireSections)
  const b = liftHeight(low, high, (index + 1) / wireSections)
  const x = (2 * t - 1) * span
  const z = lane * 2.9
  mesh.position.set(p.x + p.rx * x - p.rz * z, p.y + mix(a, b, t * wireSections - index), p.z + p.rz * x + p.rx * z)
}

// A parabolic antenna, its focus and the supporting spars all use the same
// tilted axis. The rim of the reflector stays well above the control room.
function telescope(b: Batch, p: RoadPoint, ground: AuroraTerrain, r: number, tilt: number) {
  const foot = ground.height(p.x, p.z) - p.y
  const h = Math.max(foot, -9) + 7 + 1.13 * r
  const center = (y: number) => place(p, 0, y)
  b.tube(center(foot - 14), center(h - 0.73 * r), r * 0.69, slate, 16, r * 0.6, false)
  b.tube(center(h - 0.73 * r), center(h - 0.65 * r), r * 0.67, alloy, 16)
  b.tube(center(h - 0.65 * r), center(h - 0.43 * r), r * 0.57, 0x324e64, 16)
  b.tube(center(h - 0.46 * r), center(h - 0.43 * r), r * 0.61, mint, 16, r * 0.61, false)
  b.tube(center(h - 0.43 * r), center(h - 0.41 * r), r * 0.64, snow, 16)
  b.tube(center(h - 0.41 * r), center(h + 0.03), r * 0.29, alloy, 12, r * 0.17)
  const deck = (a: number, y: number, w: number) => place(p, Math.cos(a) * w * r, y, Math.sin(a) * w * r)
  for (let i = 0; i < 16; i++) {
    const a = (TAU * i) / 16
    const next = (TAU * (i + 1)) / 16
    b.quad(
      deck(a, h - 0.63 * r, 0.59),
      deck(next, h - 0.63 * r, 0.59),
      deck(next, h - 0.47 * r, 0.59),
      deck(a, h - 0.47 * r, 0.59),
      [0x3d5773, 1],
      [i * 3, 77, i * 3 + 3, 78]
    )
    b.beam(deck(a, foot - 9, 0.685), deck(a, h - 0.73 * r, 0.61), 0.39, 0.42, alloy)
    if (i % 4 === 1) b.beam(deck(a, foot, 0.68), deck(a, h - 0.78 * r, 0.63), 0.12, 0.12, mint)
  }
  const bowl = (a: number, f: number, offset = 0) => {
    const u = Math.sin(a) * f * r
    const v = (f * f * 0.32 + offset) * r
    return place(
      p,
      Math.cos(a) * f * r,
      h + Math.cos(tilt) * v - Math.sin(tilt) * u,
      Math.sin(tilt) * v + Math.cos(tilt) * u
    )
  }
  const focus = bowl(0, 0, 0.78)
  b.grid(24, 5, (u, v) => bowl(u * TAU, 0.05 + v * 0.95), snow)
  for (let i = 0; i < 24; i++) {
    const a = (TAU * i) / 24
    const next = (TAU * (i + 1)) / 24
    b.quad(bowl(a, 1), bowl(next, 1), bowl(next, 1, -0.033), bowl(a, 1, -0.033), i % 3 ? alloy : mint)
    if (i % 2 === 0) {
      const joint = bowl(a, 0.63, -0.12)
      b.beam(center(h - 0.19 * r), joint, 0.17, 0.16, slate)
      b.beam(joint, bowl(a, 1, -0.031), 0.17, 0.16, slate)
    }
    if (i % 8 === 0) b.beam(bowl(a, 0.84), focus, 0.19, 0.19, slate)
  }
  b.tube(bowl(0, 0, 0.72), focus, 0.58, alloy, 8)
  b.box(...focus, 0.61, 0.48, 0.54, beacon)
}

export function mountainStations(t: Track, ground: AuroraTerrain, emit: (batch: Batch) => void, danger = false) {
  const lots: Lot[] = []
  const lifts: (ReturnType<typeof cableway> & { key?: number })[] = []
  for (const [s, angle] of [
    [122, -0.29],
    [6270, 0.39],
  ]) {
    const b = new Batch()
    const key = danger ? buildingKey(t, s) : undefined
    lifts.push({ ...cableway(b, turn(t.at(s), angle), ground, lots), key })
    if (key !== undefined) wireLamp(b, 0, key)
    emit(b)
  }
  const observatory = new Batch()
  for (const [s, side, r, tilt] of [
    [7720, -49, 11, 0.62],
    [7870, -61, 19, 0.91],
    [8020, -47, 13, 0.71],
  ]) {
    const p = t.at(s, side)
    const first = observatory.count
    telescope(observatory, turn(p, -1.14), ground, r, tilt)
    if (danger) wireLamp(observatory, first, buildingKey(t, s))
    lots.push({ x: p.x, z: p.z, radius: r + 5 })
  }
  emit(observatory)
  const rand = randomSource(34028)
  for (const [start, end] of [
    [-438, 331],
    [965, 1190],
    [5080, 5410],
    [11120, 11450],
  ]) {
    const b = new Batch()
    for (let s = start; s < end; s += 22 + rand() * 15) {
      for (const side of [-1, 1]) {
        if (rand() < 0.26) continue
        const p = t.at(s + rand() * 11, side * (30 + rand() * 45))
        if (lots.some(q => (p.x - q.x) ** 2 + (p.z - q.z) ** 2 < (q.radius + 12) ** 2)) continue
        if (ground.height(p.x, p.z) < p.y - 11) continue
        lots.push({ x: p.x, z: p.z, radius: 12 })
        const first = b.count
        chalet(b, turn(p, side * (0.75 + rand() * 0.95)), ground, rand)
        if (danger) wireLamp(b, first, buildingKey(t, s))
      }
    }
    if (start < 0) {
      const p = t.at(250, 35)
      const first = b.count
      clockTower(b, turn(p, 0.48), ground)
      if (danger) wireLamp(b, first, buildingKey(t, 250))
      lots.push({ x: p.x, z: p.z, radius: 10 })
    }
    emit(b)
  }
  return { lots, lifts }
}
