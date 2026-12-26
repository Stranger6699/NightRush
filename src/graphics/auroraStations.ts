import type { Mesh } from 'three'
import { mix, randomSource, TAU } from '../game/math'
import { buildingKey } from '../game/auroraPower'
import type { RoadPoint, Track } from '../game/track'
import type { AuroraTerrain } from './auroraTerrain'
import { add, Batch, cross, mul, sub, unit, type Surface, type V } from './mesh'
import { place } from './trackside'
import { wireLamp } from './auroraGrid'

const amber: Surface = [0xffab51, 2, 1.12]
const lamp: Surface = [0xffbb68, 2, 1.81]
const oak = 0x3b241f
const beacon: Surface = [0xff412e, 9, 1.79]
const alloy: Surface = [0x8193a8, 15]
const slate = 0x33374a
const snow = 0xc5e0eb
type Lot = { x: number; z: number; radius: number }

function turn(p: RoadPoint, by: number) {
  const yaw = p.yaw + by
  return { ...p, yaw, rx: Math.cos(yaw), rz: Math.sin(yaw) }
}

type Facade = (x: number, h: number, depth: number) => V

// Side stringers carry the handrail and hide the open ends of the treads.
// Use only the tread and riser of each step in the static batch.
function stairFlight(
  b: Batch,
  face: Facade,
  [x0, y0]: [number, number],
  [x1, y1]: [number, number],
  d: number,
  material: 'wood' | 'steel',
  low: boolean
) {
  const wood = material === 'wood'
  const frame = wood ? oak : slate
  const stepCount = Math.max(1, Math.ceil((y0 - y1) / 0.246))
  const step = (i: number, h: number, dz: number) =>
    face(mix(x0, x1, i / stepCount), mix(y0, y1, h / stepCount), d + dz)
  if (low) {
    b.quad(
      step(0, 0, -0.71),
      step(stepCount, stepCount, -0.71),
      step(stepCount, stepCount, 0.71),
      step(0, 0, 0.71),
      frame
    )
  } else {
    for (let i = 0; i < stepCount; i++) {
      const a = step(i + 1, i, -0.71)
      const c = step(i + 1, i, 0.71)
      b.quad(step(i, i, -0.71), a, c, step(i, i, 0.71), wood ? 0x827067 : 0x96a1a9)
      b.quad(a, c, step(i + 1, i + 1, 0.71), step(i + 1, i + 1, -0.71), frame)
    }
  }
  const at = (t: number, h: number, dz: number) => face(mix(x0, x1, t), mix(y0, y1, t) + h, d + dz)
  for (const z of [-0.73, 0.73]) {
    b.quad(at(0, -0.32, z), at(1, -0.32, z), at(1, 0.18, z), at(0, 0.18, z), frame)
    if (wood && z < 0) continue
    for (const y of low ? [1.07] : [0.54, 1.07])
      spar(b, at(0, y, z), at(1, y, z), wood ? 0.116 : 0.083, wood ? oak : alloy)
    const posts = Math.ceil(Math.abs(x1 - x0) / 1.61)
    for (let i = 0; i <= posts; i++)
      spar(b, at(i / posts, 0.05, z), at(i / posts, 1.09, z), wood ? 0.142 : 0.095, frame)
  }
}

function porch(b: Batch, ground: AuroraTerrain, p: RoadPoint, front: Facade, w: number) {
  const snowLine = (x: number, z: number) => {
    const [u, y, v] = front(x, 0, z)
    return Math.min(-0.28, ground.height(u, v) - y - 0.17)
  }
  // Lead the entry stair towards the uphill corner. On a steep site fold
  // it back against the retaining wall so the door always meets the slope.
  const side = snowLine(w, 1) > snowLine(-w, 1) ? 1 : -1
  const corner = side * (w - 0.32)
  const bottom = snowLine(corner, 1.07)
  const post = (x: number, z: number, h: number) =>
    spar(b, front(x, snowLine(x, z) - 0.28, z), front(x, h, z), 0.21, oak)
  b.box(...front(0, -0.18, 1.03), 2.52, 0.31, 1.87, oak, p.yaw)
  for (const x of [-1.16, 1.16]) post(x, 1.89, 1.05)
  for (const y of [0.48, 1.03]) spar(b, front(-1.2, y, 1.89), front(1.2, y, 1.89), 0.11, oak)
  if (-bottom < 0.81 * (w - 1.47)) {
    stairFlight(b, front, [side * 1.22, 0], [corner, bottom], 1.07, 'wood', ground.low)
  } else {
    const end = -side * (w - 0.64)
    const base = snowLine(end, 2.73)
    const landing = Math.max(0.37 * base, bottom + 0.32)
    b.box(...front(corner + side * 0.76, landing - 0.14, 1.9), 1.61, 0.31, 3.28, oak, p.yaw)
    for (const z of [0.37, 3.44]) post(corner + side * 1.41, z, landing + 1.05)
    for (const y of [0.48, 1.03])
      spar(
        b,
        front(corner + side * 1.41, landing + y, 0.37),
        front(corner + side * 1.41, landing + y, 3.44),
        0.11,
        oak
      )
    stairFlight(b, front, [side * 1.22, 0], [corner, landing], 1.07, 'wood', ground.low)
    stairFlight(b, front, [corner, landing], [end, base], 2.73, 'wood', ground.low)
  }
}

function chalet(b: Batch, p: RoadPoint, ground: AuroraTerrain, rand: () => number) {
  const w = 5.4 + rand() * 3.1
  const d = 4.4 + rand() * 2.2
  const floors = rand() < 0.36 ? 2 : 3
  const roof = 3.24 * floors + 0.45
  const peak = roof + 0.66 * w
  const timber = [0x754531, 0x5c372a, 0x81503c, 0x624039][Math.floor(rand() * 4)]
  // Stone footings span the change in grade under all four walls.
  const heights = [ground.height(p.x, p.z)]
  for (const x of [-w, w])
    for (const z of [-d, d]) {
      const q = place(p, x, 0, z)
      heights.push(ground.height(q[0], q[2]))
    }
  const entrance = place(p, 0, 0, d)
  const base = Math.max(Math.max(...heights) - 0.42, ground.height(entrance[0], entrance[2]) + 0.22)
  const foot = Math.min(...heights) - 3
  const pt = (x: number, h: number, z: number) => place(p, x, base - p.y + h, z)
  ground.contact(p.x, p.z, 2.55 * w, 0.86)
  const [entryX, , entryZ] = pt(1.4, 0, d + 1.9)
  ground.contact(entryX, entryZ, 10, 0.12, 0.86)
  // Flat trim shares the batch with the framing. Keep the overhanging
  // balconies and eaves solid, but omit the hidden backs of the shutters.
  const panel = (
    x: number,
    h: number,
    z: number,
    width: number,
    height: number,
    surface: Surface,
    uv?: [number, number, number, number]
  ) => {
    const corner = (u: number, v: number) => pt(x + width * u, h + height * v, z)
    b.quad(corner(-0.5, -0.5), corner(0.5, -0.5), corner(0.5, 0.5), corner(-0.5, 0.5), surface, uv)
  }
  b.box(p.x, (base + foot) / 2, p.z, w * 2 + 0.28, base - foot, d * 2 + 0.28, [0x808187, 41], p.yaw)
  for (const side of [-1, 1]) {
    const eave = (z: number, h = 0) => pt(side * (w + 0.91), roof - 0.6 + h, z)
    const ridge = (z: number, h = 0) => pt(0, peak + h, z)
    const length = d + 1.01
    b.tri(pt(-w, roof, side * d), pt(w, roof, side * d), ridge(side * d), [timber, 41])
    b.quad(eave(-length), eave(length), ridge(length), ridge(-length), slate)
    // Leave the seams against the fascia sealed while the wind lifts
    // shallow drifts across the roof between the gables.
    b.grid(
      ground.low ? 1 : 3,
      ground.low ? 1 : 5,
      (u, v) => {
        const z = length * (2 * v - 1)
        const drift = Math.sin(Math.PI * u) * Math.sin(Math.PI * v) * (0.164 + 0.11 * Math.sin(z + w))
        return pt(side * (w + 0.91) * (1 - u), mix(roof - 0.6, peak, u) + 0.3 + drift, z)
      },
      [snow, 30],
      [0, 6, 1, 7]
    )
    b.quad(eave(-length), eave(length), eave(length, 0.3), eave(-length, 0.3), 0x8ca3b7)
    for (const z of [-length, length]) {
      b.quad(eave(z, -0.28), ridge(z, -0.28), ridge(z, 0.09), eave(z, 0.09), [oak, 41])
      b.quad(eave(z, 0.09), ridge(z, 0.09), ridge(z, 0.3), eave(z, 0.3), 0x91a8bc)
    }
    // Exposed rafter ends and thawed icicles below the packed roof snow.
    if (!ground.low)
      for (let j = 0; j < 10; j++) {
        const z = length * (j * 0.2 - 0.94)
        const drip = 0.14 + 0.38 * Math.abs(Math.sin(z * 19))
        b.tri(eave(z, -0.025), eave(z + 0.126, -0.025), eave(z + 0.062, -drip), [0xc5d9e7, 15])
        if (j % 2 === 0)
          b.quad(
            eave(z, -0.18),
            eave(z + 0.24, -0.18),
            pt(side * (w - 0.1), roof - 0.08, z + 0.24),
            pt(side * (w - 0.1), roof - 0.08, z),
            oak
          )
      }
    panel(0, roof + 1.03, side * (d + 0.04), 1.66, 1.36, slate)
    for (const x of [-0.33, 0.33]) panel(x, roof + 1.03, side * (d + 0.09), 0.51, 0.94, w > 6.6 ? amber : 0x293744)
    for (const x of [-w, w]) panel(x, roof / 2, (d + 0.033) * side, 0.24, roof, oak)
    panel(0, roof - 0.22, (d + 0.04) * side, 2 * w, 0.31, oak)
    for (let floor = 0; floor < floors; floor++) {
      const h = 3.24 * floor
      for (const gable of [true, false]) {
        const face = (x: number, y: number, offset = 0) =>
          gable ? pt(x, h + y, side * (d + offset)) : pt(side * (w + offset), h + y, x)
        const span = gable ? w : d
        const top = floor === floors - 1 ? roof - h : 3.24
        const row = gable && !floor && side === 1 ? 16 : 12
        b.quad(
          face(-span, 0),
          face(span, 0),
          face(span, top),
          face(-span, top),
          [floor ? timber : 0x909193, 41],
          [-span, row, span, row + top]
        )
        for (const [i, x] of [-3.1, 0, 3.1].entries()) {
          const pane: Surface = rand() < 0.32 ? 0x1b2e41 : rand() < 0.63 ? [0xffa645, 2, 0.86] : [0xffc875, 2, 1.12]
          if (!floor && side === 1 && gable && x === 0) continue
          const window = (z: number, w: number, y: number, top: number, s: Surface) =>
            b.quad(face(x - w, y, z), face(x + w, y, z), face(x + w, top, z), face(x - w, top, z), s, [
              i,
              floor,
              i + 1,
              floor + 1,
            ])
          window(0.042, 0.87, 0.65, 2.44, pane)
          window(0.094, 0.93, 0.59, 2.5, [0x37211b, 43])
          window(0.11, 1.06, 0.52, 0.65, 0x8999ad)
          if (!ground.low && gable && floor && w > 6.15) {
            for (const dx of [-1.19, 1.19])
              panel(
                x + dx,
                h + 1.56,
                side * (d + 0.09),
                0.465,
                1.84,
                [w > 7.3 ? 0x37534c : 0x543528, 43],
                [0, 8, 1, 9]
              )
          }
        }
      }
      if (floor > 0) {
        const z = (d + 1.24) * side
        b.box(...pt(0, h, side * (d + 0.59)), w * 1.85, 0.24, 1.37, oak, p.yaw)
        panel(0, h + 0.65, z, w * 1.85, 0.98, [timber, 43], [0, 5, Math.round(w * 6), 6])
        panel(0, h + 1.13, z, w * 1.87, 0.13, 0x9cb2c5)
        for (const x of [-0.91, 0, 0.91]) panel(x * w, h + 0.58, z + 0.024 * side, 0.18, 1.14, oak)
        for (const x of [-0.91, 0.91]) {
          const edge = (y: number, depth: number) => pt(x * w, h + y, (d + depth) * side)
          b.quad(edge(0, 0), edge(0, 1.24), edge(1.13, 1.24), edge(1.13, 0), [timber, 43], [0, 5, 4, 6])
          b.tri(edge(-0.12, 0), edge(-0.12, 1.2), edge(-1, 0), oak)
        }
      }
    }
  }
  panel(0, 1.31, d + 0.13, 2.05, 2.66, oak)
  panel(0, 1.73, d + 0.19, 1.04, 0.87, amber)
  b.box(...pt(0, 2.75, d + 0.58), 2.43, 0.21, 1.32, snow, p.yaw)
  panel(1.46, 2.12, d + 0.23, 0.31, 0.56, lamp)
  // Some downhill walls expose a full basement. Recess the snow-level
  // windows into the masonry only where their sills clear the ground.
  for (const side of [-1, 1]) {
    const x = side * (w - 1.75)
    const q = pt(x, -2.24, d + 0.34)
    if (ground.height(q[0], q[2]) > q[1]) continue
    panel(x, -1.29, d + 0.17, 2.38, 1.23, 0x333338)
    panel(x, -1.29, d + 0.21, 2.08, 0.94, w > 6.2 ? [0xe59b48, 2, 0.54] : 0x1a2634)
    panel(x, -1.29, d + 0.26, 2.19, 1.02, [0x47372f, 43])
    panel(x, -1.86, d + 0.31, 2.53, 0.14, 0x95a7b9)
  }
  porch(b, ground, p, (x, y, z) => pt(x, y, d + z), w)
  b.box(...pt(w * 0.46, peak - 0.72, -d * 0.39), 0.91, 4.25, 1.22, [0x737780, 41], p.yaw)
  b.box(...pt(w * 0.46, peak + 1.46, -d * 0.39), 1.18, 0.32, 1.52, 0x8d9fb5, p.yaw)
}

// The clock face marks the village on the inside of the opening valley.
function clockTower(b: Batch, p: RoadPoint, ground: AuroraTerrain) {
  const y = ground.height(p.x, p.z) - p.y + 3
  ground.contact(p.x, p.z, 13, 0.8, 0.32)
  const center = (h: number) => place(p, 0, y + h)
  b.box(...center(7), 7.8, 29, 7.8, [0x969398, 41], p.yaw)
  b.box(...center(17.21), 9.16, 0.61, 9.16, slate, p.yaw)
  b.box(...center(8.39), 8.14, 0.33, 8.14, slate, p.yaw)
  b.box(...center(24.85), 10.51, 0.41, 10.51, snow, p.yaw)
  for (let i = 0; i < 4; i++) {
    const face = turn(p, (i * TAU) / 4)
    const pt = (x: number, h: number, d: number) => place(face, x, y + h, d)
    b.quad(
      pt(-4.29, 17.48, 4.29),
      pt(4.29, 17.48, 4.29),
      pt(4.29, 24.71, 4.29),
      pt(-4.29, 24.71, 4.29),
      [0x8d8a8d, 41],
      [-4.29, 21.28, 4.29, 28.51]
    )
    b.box(...pt(-3.84, 6.97, 3.84), 0.65, 19.91, 0.65, [0x9b999e, 41], face.yaw)
    b.quad(pt(-5.25, 25, 5.25), pt(5.25, 25, 5.25), pt(3.91, 26.42, 3.91), pt(-3.91, 26.42, 3.91), snow)
    b.tri(pt(-3.91, 26.42, 3.91), pt(3.91, 26.42, 3.91), center(35.2), i % 2 ? 0x232938 : 0x3b4152)
    b.beam(pt(-3.91, 26.42, 3.91), center(35.2), 0.111, 0.111, amber)
    b.box(...pt(0, 24.56, 5.23), 10.43, 0.18, 0.18, amber, face.yaw)
    b.tube(pt(0, 21.2, 4.29), pt(0, 21.2, 4.48), 2.89, oak, 32)
    b.tube(pt(0, 21.2, 4.48), pt(0, 21.2, 4.56), 2.44, [0xffbf6a, 2, 1.07], 32)
    for (let hour = 0; hour < 12; hour++) {
      const a = (TAU * hour) / 12
      const point = (r: number, x: number) =>
        pt(r * Math.sin(a) + x * Math.cos(a), 21.2 + r * Math.cos(a) - x * Math.sin(a), 4.613)
      const len = hour % 3 === 0 ? 1.69 : 1.94
      b.quad(point(len, -0.096), point(len, 0.096), point(2.29, 0.096), point(2.29, -0.096), 0x231d21)
    }
    for (const [x, h] of [
      [-1.29, 0.97],
      [1.87, 1.12],
    ])
      b.beam(pt(0, 21.2, 4.66), pt(x, h + 21.2, 4.66), 0.26, 0.24, 0x17223b)
    for (let k = 0; k < 4; k++) {
      const y = 2.7 + 3.8 * k
      b.box(...pt(0, y, 3.94), 1.56, 2.44, 0.13, slate, face.yaw)
      b.box(...pt(0, y - 1.26, 4.02), 1.86, 0.22, 0.37, alloy, face.yaw)
      const v = (x: number, h: number) => pt(x, y + h, 4.05)
      const light = k === 1 ? 0x172735 : amber
      b.quad(v(-0.54, -1.03), v(0.54, -1.03), v(0.54, 0.69), v(-0.54, 0.69), light)
      for (let j = 0; j < 6; j++) {
        const arc = (a: number) => v(0.54 * Math.cos(a), 0.69 + 0.54 * Math.sin(a))
        b.tri(v(0, 0.69), arc((j * Math.PI) / 6), arc(((j + 1) * Math.PI) / 6), light)
      }
      b.beam(v(0, -1.04), v(0, 1.18), 0.113, 0.082, oak)
    }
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
    ground.contact(center[0], center[2], 13, 0.81)
    lots.push({ x: center[0], z: center[2], radius: 10 })
    const platform = side < 0 ? low : high
    const foot = floor(x) - 6
    b.box(...pt(x, (foot + platform) / 2), 5.2, platform - foot, 7, [0x494749, 41], p.yaw)
    for (const z of [-3.56, 3.56]) {
      for (const dx of [-2.31, 2.31]) b.beam(pt(x + dx, foot, z), pt(x + dx, platform, z), 0.49, 0.42, alloy)
      b.beam(pt(x, foot, z), pt(x, platform, z), 0.14, 0.16, amber)
    }
    b.box(...pt(x, platform - 3.8), 10.5, 1.47, 9.2, 0xb43231, p.yaw)
    b.box(...pt(x, platform - 1.8), 9.92, 2.54, 8.7, 0x233245, p.yaw)
    b.box(...pt(x, platform - 0.61), 10.23, 0.21, 8.91, amber, p.yaw)
    b.box(...pt(x, platform + 0.16), 11.32, 1.21, 9.74, snow, p.yaw)
    b.box(...pt(x, platform + 1.11), 0.71, 0.83, 0.71, beacon, p.yaw)
    for (const z of [-4.38, 4.38]) {
      for (let j = -2; j <= 2; j++) {
        const w = (u: number, h: number, d = 0) => pt(x + j * 1.81 + u, platform + h, z + Math.sign(z) * d)
        b.quad(w(-0.78, -2.87), w(0.78, -2.87), w(0.78, -0.89), w(-0.78, -0.89), [0xffbc69, 2, 0.73])
        b.quad(
          w(-0.78, -2.87, 0.05),
          w(0.78, -2.87, 0.05),
          w(0.78, -0.89, 0.05),
          w(-0.78, -0.89, 0.05),
          [0x282525, 43]
        )
      }
      for (const d of [-1, 1])
        spar(b, pt(x + d * 2.4, platform - 9, z * 0.81), pt(x + d * 4.65, platform - 4.12, z), 0.46, slate)
    }
    for (let i = 0; i < wireSections; i++) {
      const a = cable(i / wireSections, side)
      const q = cable((i + 1) / wireSections, side)
      spar(b, a, q, 0.119, 0x141a22)
      spar(b, add(a, [0, 0.27, 0]), add(q, [0, 0.27, 0]), 0.069, 0x111620)
    }
  }
  return { p, low, high }
}

export function gondola(key?: number) {
  const b = new Batch()
  const red: Surface = [0xbc2119, 0, 1.17]
  const glass: Surface = [0x172637, 15]
  const trim = 0x14171f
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
  let edge = ring(-2.56, 2.22, 1.22)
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
  band(-2.77, 2.61, 1.56, snow)
  band(-2.86, 2.64, 1.58, red)
  band(-2.97, 2.64, 1.62, trim)
  band(-4.66, 2.84, 1.84, glass)
  band(-4.78, 2.85, 1.85, trim)
  band(-4.83, 2.85, 1.85, alloy)
  band(-5.65, 2.68, 1.7, red)
  band(-5.76, 2.66, 1.69, alloy)
  band(-5.98, 2.36, 1.38, trim)
  cap()
  // Trolley, guide rollers and pinned hanger. The suspended body remains
  // plumb as the roller assembly travels from one tower to the other.
  b.box(0, -0.13, 0, 2.38, 0.21, 0.37, trim)
  b.box(0, -2.46, 0, 3.04, 0.24, 1.31, slate)
  b.box(0, -2.31, 0, 2.76, 0.12, 1.22, snow)
  b.tube([0, -0.34, -0.39], [0, -0.34, 0.39], 0.22, alloy, 8)
  for (const side of [-1, 1]) {
    b.beam([0, -0.34, side * 0.28], [0.38, -1.82, side * 0.28], 0.161, 0.204, alloy)
    b.beam([0.38, -1.82, side * 0.28], [-0.14, -2.31, side * 0.28], 0.19, 0.24, alloy)
    b.beam([0.12, -1.8, side * 0.28], [-1.04, -2.31, side * 0.28], 0.15, 0.17, slate)
    for (const x of [0.48, 0.98]) {
      b.tube([side * x, 0.08, -0.24], [side * x, 0.08, 0.24], 0.205, slate, 8)
      b.tube([side * x, 0.08, -0.28], [side * x, 0.08, 0.28], 0.098, alloy, 8)
    }
    const windows = b.count
    for (const across of [true, false]) {
      const pane = (u: number, v: number, d = 0): V =>
        across
          ? [u, -3.03 - v * 1.56, side * (1.67 + v * 0.2 + d)]
          : [side * (2.69 + v * 0.19 + d), -3.03 - v * 1.56, u]
      const n = across ? 4 : 2
      for (let i = 0; i < n; i++) {
        const x = (i - (n - 1) * 0.5) * 1.09
        const strip = (y: number, bottom: number, surface: Surface, d = 0) =>
          b.quad(
            pane(x - 0.49, y, d),
            pane(x + 0.49, y, d),
            pane(x + 0.49, bottom, d),
            pane(x - 0.49, bottom, d),
            surface
          )
        strip(0, 0.31, [0xd48a48, 2, 0.46])
        strip(0.31, 0.37, i % 2 ? lamp : amber)
        strip(0.37, 0.85, [0xfbbb65, 2, i % 3 ? 0.72 : 0.44])
        strip(0.79, 0.84, trim, 0.024)
        if (i % 2 === 0) {
          b.box(...pane(x - 0.21, 0.73, 0.041), 0.29, 0.41, 0.23, trim)
          b.box(...pane(x - 0.21, 0.55, 0.041), 0.19, 0.18, 0.19, trim)
        }
        spar(b, pane(x - 0.52, 0), pane(x - 0.52, 0.99), 0.102, trim)
        const door = (h: number, d: number): V => (across ? [x - 0.51, h, side * d] : [side * (d + 1), h, x - 0.51])
        spar(b, door(-4.76, 1.865), door(-5.72, 1.71), 0.053, trim)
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

// Thin handrails and lattice spars are double-sided crossed webs rather than
// six faces per bar. They stay legible from the side and from underneath.
function spar(b: Batch, from: V, to: V, width: number, surface: Surface) {
  const dir = unit(sub(to, from))
  const tangent = unit(cross(Math.abs(dir[1]) > 0.97 ? [0, 0, 1] : [0, 1, 0], dir))
  for (const axis of [tangent, cross(dir, tangent)]) {
    const v = mul(axis, width / 2)
    b.quad(sub(from, v), sub(to, v), add(to, v), add(from, v), surface)
  }
}

function serviceDeck(b: Batch, p: RoadPoint, ground: AuroraTerrain, r: number, foot: number, roof: number) {
  const center = (y: number) => place(p, 0, y)
  const radius = 0.66 * r
  ground.contact(p.x, p.z, 2.05 * radius, 0.94)
  const ring = (a: number, y: number, inset = 0) =>
    place(p, Math.cos(a) * (radius + inset), y, Math.sin(a) * (radius + inset))
  const sill = roof - 2.54
  const bays = 32
  const drum = [0x96999c, 0x74747a, 0x95918c, 0x737479, 0x979697, 0x5a5e65]
  b.tube(center(sill - 0.46), center(sill), radius + 0.24, 0x767a83, bays)
  b.tube(center(sill), center(roof - 0.52), radius - 0.18, 0x182333, bays, radius - 0.18, false)
  b.tube(center(roof - 0.52), center(roof - 0.25), radius + 0.22, alloy, bays)
  b.tube(center(roof - 0.25), center(roof - 0.17), radius + 0.27, [0x96e7df, 2, 0.87], bays, radius + 0.27, false)
  b.tube(center(roof - 0.17), center(roof), radius + 0.28, snow, bays)
  const rand = randomSource(Math.round(r * 149))
  for (let i = 0; i < bays; i++) {
    const a = (TAU * i) / bays
    const next = (TAU * (i + 1)) / bays
    const sheet = (
      from: number,
      to: number,
      h1: number,
      h2: number,
      d: number,
      s: Surface,
      uv?: [number, number, number, number]
    ) => {
      b.quad(ring(from, h1, d), ring(to, h1, d), ring(to, h2, d), ring(from, h2, d), s, uv)
    }
    sheet(a, next, foot - 16, sill - 0.46, 0, [drum[i % drum.length], 41], [i, 32, i + 1, 48 + sill - 0.46 - foot])
    const pane = (y: number, h: number, d: number, s: Surface) => sheet(a + 0.012, next - 0.012, y, h, d, s)
    const tint: Surface = rand() < 0.26 ? 0x32404d : [0xffbc70, 2, 0.55 + rand() * 0.55]
    pane(sill + 0.16, roof - 0.68, -0.09, tint)
    // The instrument room and its lower cabinets sit behind the window frame.
    pane(sill + 0.16, sill + 0.33 + rand() * 0.38, -0.07, 0x453d38)
    sheet(a + 0.012, next - 0.012, sill + 0.16, roof - 0.68, -0.05, [0x2d353f, 43], [i, 0, i + 1, 1])
    sheet(a, a + 0.012, roof, roof + 1.23, 0.08, alloy)
    for (const y of [0.65, 1.18]) sheet(a, next, roof + y, roof + y + 0.064, 0.08, alloy)
  }
  // Cable trays climb the uphill side of the drum to the instrument deck.
  for (const x of [-0.21, 0.21]) {
    const angle = 2.67 + x / radius
    spar(b, ring(angle, foot - 9, 0.32), ring(angle, roof + 3.4, 0.32), 0.138, alloy)
  }
  for (let h = roof + 1; h <= roof + 2.85; h += 0.68)
    spar(b, ring(2.67 - 0.94 / radius, h, 0.32), ring(2.67 + 0.94 / radius, h, 0.32), 0.072, slate)
  const front: Facade = (x, y, z) => place(p, x, y, radius + z)
  const [u, , v] = front(5.36, 0, 1.07)
  const [entryX, , entryZ] = front(-2.8, 0, 2.8)
  ground.contact(entryX, entryZ, 9, 0, 0.67)
  const top = foot - 0.42
  const low = Math.min(top - 1, ground.height(u, v) - p.y - 0.31)
  stairFlight(b, front, [-1.61, top], [5.36, low], 1.07, 'steel', ground.low)
  b.box(...front(-3.36, top - 0.16, 0.72), 3.61, 0.32, 2.39, slate, p.yaw)
  b.box(...front(-2.99, top + 1.41, -0.27), 2.53, 2.82, 2.1, 0x39424a, p.yaw)
  b.box(...front(-2.99, top + 1.19, 0.84), 1.83, 2.46, 0.12, [0x818992, 6], p.yaw)
  b.box(...front(-2.99, top + 2.91, 0.37), 2.82, 0.23, 1.69, snow, p.yaw)
  for (const x of [-4.03, -1.91]) b.box(...front(x, top + 2.32, 0.91), 0.29, 0.48, 0.34, lamp, p.yaw)
  for (const x of [-5.01, -3.46, -1.65]) spar(b, front(x, foot - 12, 1.78), front(x, top + 1.14, 1.78), 0.17, slate)
  for (const y of [0.58, 1.12]) spar(b, front(-5.01, top + y, 1.78), front(-1.65, top + y, 1.78), 0.099, alloy)
  spar(b, front(-5.01, foot - 4, 1.78), front(-1.65, top - 0.18, 1.78), 0.18, slate)
  // A separate weatherproof switch cabinet on the lower landing.
  b.box(...front(6.21, low + 0.59, -0.23), 2.06, 3.57, 1.83, slate, p.yaw)
  b.box(...front(6.21, low + 2.43, -0.23), 2.32, 0.19, 2.04, snow, p.yaw)
  for (const x of [5.73, 6.69]) b.box(...front(x, low + 1.13, 0.72), 0.89, 2.24, 0.13, [0x8c9197, 6], p.yaw)
  b.box(...front(6.71, low + 1.85, 0.86), 0.43, 0.19, 0.12, amber, p.yaw)
}

// The parabolic surface, panel boundaries, support lattice and receiver all
// share one axis. Its focus is at r/(4*0.32), independent of dish size.
function telescope(b: Batch, p: RoadPoint, ground: AuroraTerrain, r: number, tilt: number) {
  const foot = ground.height(p.x, p.z) - p.y
  const h = Math.max(foot, -9) + 7.6 + 1.2 * r
  const roof = h - 0.58 * r
  const center = (y: number) => place(p, 0, y)
  serviceDeck(b, p, ground, r, foot, roof)
  b.tube(center(roof), center(roof + 0.19 * r), 0.39 * r, 0x586071, 16, 0.29 * r)
  b.tube(center(roof + 0.19 * r), center(h - 0.08 * r), 0.24 * r, 0x99a5ac, 12, 0.15 * r)
  for (const side of [-1, 1]) {
    b.beam(place(p, side * r * 0.33, roof + 0.72), place(p, side * 0.16 * r, h - 0.14 * r), 0.98, 1.32, alloy)
    b.tube(place(p, side * r * 0.13, h - 0.14 * r), place(p, side * r * 0.27, h - 0.14 * r), 1.11, slate, 12)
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
  const focus = bowl(0, 0, 1 / 1.28)
  const ribs = 24
  b.grid(ribs * 2, 8, (u, v) => bowl(u * TAU, 0.045 + v * 0.955), [0xe2e7ec, 42], [0, 0, ribs, 5])
  for (let i = 0; i < ribs; i++) {
    const a = (TAU * i) / ribs
    const next = (TAU * (i + 1)) / ribs
    const joint = bowl(a, 0.68, -0.106)
    const rim = bowl(a, 1, -0.018)
    b.quad(bowl(a, 1), bowl(next, 1), bowl(next, 1, -0.018), rim, alloy)
    spar(b, center(h - 0.14 * r), joint, 0.14, slate)
    spar(b, joint, rim, 0.183, 0x85898a)
    spar(b, joint, bowl(next, 0.68, -0.106), 0.125, alloy)
    spar(b, joint, bowl(a, 0.48), 0.12, 0x656971)
    spar(b, joint, bowl(next, 0.84), 0.102, 0x616972)
    if (i % 6 === 1) {
      for (const offset of [-0.053, 0.053]) spar(b, bowl(a + offset, 0.87), focus, 0.186, 0x525764)
      b.tube(bowl(a, 0.87), bowl(a, 0.87, 0.018), 0.22, alloy, 6)
    }
  }
  b.tube(bowl(0, 0, -0.13), bowl(0, 0, 0.068), 0.09 * r, 0x626975, 12, 0.046 * r)
  b.tube(bowl(0, 0, 0.068), bowl(0, 0, 0.13), 0.027 * r, alloy, 12, 0.047 * r)
  b.tube(bowl(0, 0, 0.69), focus, 0.074 * r, alloy, 8, 0.043 * r)
  b.box(...focus, 0.59, 0.48, 0.59, beacon)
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
    [7720, -49, 12.45, 0.765],
    [7870, -61, 19, 0.91],
    [8020, -47, 13, 0.71],
  ]) {
    const p = t.at(s, side)
    const first = observatory.count
    telescope(observatory, turn(p, -1.28), ground, r, tilt)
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
