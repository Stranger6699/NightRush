import { randomSource, TAU } from '../game/math'
import type { RoadPoint, Track } from '../game/track'
import type { City } from './architecture'
import { add, Batch, cross, mul, sub, unit, type Surface, type V } from './mesh'
import { beacon, coastGate, concrete, frame, lamp, pierSites, seaLevel, steel, yardHeight } from './shoreline'
import { type AttachFixture, bridgeSpans } from './trackside'
import { terminal } from './quayside'

export { seaLevel }
type Site = Pick<City, 'batch'>

// Leave room for the spectator canopies at the outer ends, as well as
// the cable anchorages and pylons along the length of the bridge.
export function inBridgeSpan(t: Track, s: number) {
  return (
    t.index === 1 &&
    bridgeSpans.some(
      ([start, count, span]) => Math.abs(t.delta(s, start + (count - 1) * span * 0.5)) <= count * span * 0.5 + 19
    )
  )
}

// A steel socket pivots about its base. Use the actual line to the crown
// so both ends stay coaxial on a curve, including the changing road grade.
function stay(b: Batch, q: RoadPoint, top: V) {
  const pt = frame(q)
  const foot = pt(0, 0.81)
  const span = sub(top, foot)
  const length = Math.hypot(...span)
  const axis = unit(span)
  const right = unit(cross(axis, [0, 1, 0]))
  const up = cross(right, axis)
  const jacket = (start: number, end: number, r1: number, r2: number, color: number, twisted = false) =>
    b.grid(
      6,
      1,
      (u, v) => {
        const at = add(foot, mul(axis, start + (end - start) * v))
        const r = r1 + (r2 - r1) * v
        return add(at, add(mul(right, r * Math.cos(TAU * u)), mul(up, r * Math.sin(TAU * u))))
      },
      [color, 31],
      twisted ? [8, start, 9, end] : [7, start, 7, end]
    )
  jacket(0, 1.19, 0.34, 0.204, 0x696468)
  jacket(0.79, 0.95, 0.268, 0.269, 0xc3b7ae)
  jacket(1.19, 1.206, 0.204, 0.089, 0x5e5551)
  jacket(1.17, length, 0.091, 0.089, 0xd6ccc4, true)
  jacket(length - 0.74, length + 0.04, 0.145, 0.211, steel)
  b.box(q.x, q.y + 0.22, q.z, 1.02, 0.61, 1.26, concrete, q.yaw)
  const mount = b.count
  const metal: Surface = [0x635d5e, 31]
  // The socket swings on a pin between the gussets. The four hold-down
  // bolts are shaded on the horizontal flange, never on the cable jacket.
  for (const d of [-1, 1]) {
    b.quad(
      pt(d * 0.32, 0.56, -0.39),
      pt(d * 0.32, 0.56, 0.39),
      pt(d * 0.32, 0.996, 0.124),
      pt(d * 0.32, 0.996, -0.124),
      metal
    )
    b.quad(
      pt(-0.32, 0.56, d * 0.39),
      pt(0.32, 0.56, d * 0.39),
      pt(0.32, 0.996, d * 0.124),
      pt(-0.32, 0.996, d * 0.124),
      metal
    )
    b.quad(
      pt(d * 0.464, 0.51, -0.557),
      pt(d * 0.464, 0.51, 0.557),
      pt(d * 0.464, 0.596, 0.557),
      pt(d * 0.464, 0.596, -0.557),
      metal
    )
    b.quad(
      pt(-0.464, 0.51, d * 0.557),
      pt(0.464, 0.51, d * 0.557),
      pt(0.464, 0.596, d * 0.557),
      pt(-0.464, 0.596, d * 0.557),
      metal
    )
  }
  b.tube(pt(-0.371, 0.81), pt(0.371, 0.81), 0.107, [0x343034, 31], 6)
  b.setUVFrom(mount, 7, 0)
  b.quad(
    pt(-0.464, 0.596, -0.557),
    pt(0.464, 0.596, -0.557),
    pt(0.464, 0.596, 0.557),
    pt(-0.464, 0.596, 0.557),
    metal,
    [12, 0, 13, 1]
  )
}

function bridge(b: Batch, t: Track, s: number, span: number, height: number) {
  const p = t.at(s),
    pt = frame(p)
  const width = t.half + 2.95
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, mat: Surface) =>
    b.box(...pt(x, y, z), w, h, d, mat, p.yaw)
  // Chamfered forms catch grazing light on both the inclined legs and
  // the flared concrete pier rising from a single marine foundation.
  const section = (x: number, y: number, w: number, z: number) => {
    const c = 0.21
    return [
      pt(x - w, y, z - c),
      pt(x - w + c, y, z),
      pt(x + w - c, y, z),
      pt(x + w, y, z - c),
      pt(x + w, y, -z + c),
      pt(x + w - c, y, -z),
      pt(x - w + c, y, -z),
      pt(x - w, y, -z + c),
    ]
  }
  const cast = (lower: V[], upper: V[]) => {
    for (let i = 0; i < lower.length; i++) {
      const j = (i + 1) % lower.length
      b.quad(lower[i], lower[j], upper[j], upper[i], concrete)
    }
  }
  const footing = seaLevel - p.y
  box(0, footing + 0.41, 0, 19.6, 3.24, 8.14, concrete)
  box(0, footing + 2.12, 0, 19.96, 0.35, 8.47, concrete)
  const shoulder = section(0, -6.4, 8.84, 3.46)
  cast(section(0, footing + 2.15, 9.18, 3.63), shoulder)
  cast(shoulder, section(0, -2.3, width + 2.02, 3.46))
  box(0, -1.83, 0, width * 2 + 4.36, 1.12, 7.27, concrete)
  box(0, -1.29, 0, width * 2 + 4.4, 0.16, 7.36, steel)
  const opening = 5.14
  const crown = 0.92
  const legAt = (k: number) => width + (crown - width) * k
  const brace = 15.4
  const braceWidth = legAt((brace - opening) / (height - opening))
  box(0, brace, 0, braceWidth * 2, 1.42, 2.44, concrete)
  box(0, height - 0.64, 0, 3.97, 1.39, 3.14, concrete)
  box(0, height + 0.15, 0, 4.52, 0.28, 3.51, steel)
  for (const side of [-1, 1]) {
    const x = width * side
    box(side * 9.56, footing + 2.54, 0, 0.41, 0.59, 0.43, beacon)
    const knee = section(x, opening, 1.63, 2.18)
    cast(section(x, -1.37, 1.71, 2.25), knee)
    cast(knee, section(crown * side, height, 1.054, 1.57))
    box(x, -0.8, 0, 3.98, 1.08, 5.3, concrete)
    box(x, 4.02, 0, 3.48, 0.19, 4.66, steel)
    box(x, 4.56, 0, 3.82, 1.04, 4.87, concrete)
    box(side * 1.69, height + 0.49, 0, 0.29, 0.48, 0.43, beacon)
    // The cross-head haunches are below the deck of the maintenance walk.
    b.beam(
      pt(side * (braceWidth - 3.1), brace - 0.51),
      pt(side * (braceWidth + 0.29), brace - 2.57),
      2.23,
      0.62,
      concrete
    )
    for (const direction of [-1, 1]) {
      const face = -direction
      box(x - side * 1.31, opening + 0.03, face * 2.29, 0.37, 0.22, 0.24, lamp)
      let previous = frame(t.at(s, x))
      const count = span > 90 ? 9 : 7
      for (let i = 1; i <= count; i++) {
        const distance = (direction * span * 0.5 * i) / count
        const q = t.at(s + distance, x)
        const next = frame(q)
        const girder = (dx: number, y: number, ex: number, h: number, surface: Surface) =>
          b.quad(previous(side * dx, y), next(side * dx, y), next(side * ex, h), previous(side * ex, h), surface)
        b.quad(
          previous(-1.89 * side, -0.014),
          next(-1.89 * side, -0.014),
          next(1.05 * side, -0.014),
          previous(1.05 * side, -0.014),
          concrete,
          [14, 0, 15, 1]
        )
        girder(1.05, -0.014, 1.05, -1.02, concrete)
        girder(1.05, -1.02, -1.89, -1.02, steel)
        previous = next
        if (i === count) continue
        // The cable fan meets the tower at its actual tapered face.
        const k = 0.41 + (0.555 * i) / (count - 1)
        stay(b, q, pt(side * legAt(k), opening + (height - opening) * k, face * (2.16 - 0.61 * k)))
      }
    }
  }
}

function turbine(b: Batch, x: number, z: number, h: number, yaw: number, phase: number, rpm: number) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  const hub = (u: number, v: number, w: number): V => [x + c * u - s * w, h + v, z + s * u + c * w]
  const coat = b.count
  b.tube([x, seaLevel - 1, z], [x, seaLevel + 5, z], 2.07, [0xe3a432, 31], 9, 1.81, false)
  b.tube([x, seaLevel - 0.36, z], [x, seaLevel + 0.94, z], 2.14, [0x433834, 31], 9, 2.1, false)
  b.grid(
    14,
    1,
    (u, v) => {
      const r = 1.58 - 0.94 * v
      return hub(r * Math.cos(TAU * u), (seaLevel + 5 - h) * (1 - v), r * Math.sin(TAU * u))
    },
    [0xf8eee9, 31, 1.12]
  )
  b.tube([x, seaLevel + 4.66, z], [x, seaLevel + 5.28, z], 2.46, steel, 9)
  for (const dx of [-0.54, 0.54]) {
    b.beam(hub(dx, seaLevel - h, 2.07), hub(dx, seaLevel - h + 5.88, 2.07), 0.105, 0.1, steel)
    b.box(...hub(dx, seaLevel - h + 5.89, 2.07), 0.2, 0.17, 0.17, lamp, yaw)
  }
  b.box(...hub(0, 0, -0.72), 2.49, 2.31, 5.22, [0xeee2d4, 31], yaw)
  b.box(...hub(0, 0, -3.38), 2.37, 0.74, 0.18, steel, yaw)
  b.box(...hub(0, 1.43, -2.2), 0.5, 0.56, 0.54, beacon, yaw)
  b.tube(hub(0, 0, 1.76), hub(0, 0, 3.17), 1.49, [0xe8ddca, 31], 10, 1.32, false)
  b.tube(hub(0, 0, 3.17), hub(0, 0, 4.09), 1.32, [0xffece1, 31], 10, 0.38)
  b.setUVFrom(coat, 6, 0, 31)
  // Store the blade plane in metres, not a 0..1 decal. mesh.vert turns
  // every vertex about its own shaft in the same draw as the static tower.
  const rate = 32 + (rpm * TAU) / 60
  const radius = h * 0.56
  for (let blade = 0; blade < 3; blade++) {
    const angle = phase + (blade * TAU) / 3
    const section = (u: number, r: number) => {
      const chord = (u - 0.5) * (0.31 + 2.13 * Math.min(r * 4.5, (1 - r) * 1.28)) - r * r
      return [
        radius * r * Math.cos(angle) + chord * Math.sin(angle),
        radius * r * Math.sin(angle) - chord * Math.cos(angle),
      ] as const
    }
    for (const [start, end, left, right, steps, color] of [
      [0.02, 0.976, 0, 0.31, 6, 0xbfb9b9],
      [0.02, 0.976, 0.31, 1, 6, 0xfff3dc],
      [0.976, 1, 0, 1, 1, 0xb15539],
    ]) {
      b.grid(
        1,
        steps,
        (u, v) => hub(...section(left + (right - left) * u, start + (end - start) * v), 2.77),
        [color, rate],
        (_, u, v) => [...section(left + (right - left) * u, start + (end - start) * v)]
      )
    }
  }
}

function windFarms(city: Site) {
  const random = randomSource(7934)
  // Each row follows a surveyed line in open water. Rotors face the same
  // prevailing wind, including across the two sides of a hairpin.
  // Batch each lighthouse with its nearest farm. Distant breakwaters can
  // then be culled without a draw call per rock or one bay-wide bound.
  for (const { x, z, dx, dz, n, base, tower } of [
    { x: 116, z: -81, dx: 1, dz: -98, n: 5, base: 41, tower: [68, -423, 33] as const },
    { x: -124, z: 152, dx: 6, dz: 93, n: 4, base: 50, tower: [88, 356, 27] as const },
    { x: 715, z: -322, dx: 87, dz: -18, n: 4, base: 35, tower: [830, -176, 32] as const },
    { x: 924, z: 66, dx: -96, dz: 18, n: 4, base: 46 },
    { x: 108, z: 110, dx: 82, dz: -20, n: 4, base: 39 },
    { x: 407, z: 464, dx: 86, dz: 0, n: 4, base: 42 },
  ]) {
    const b = new Batch()
    if (tower) lighthouse(b, tower[0], tower[1], tower[2])
    const height = base + random() * 2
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
  const ring = (y: number, h: number, r: number, material: Surface, r2 = r) =>
    b.grid(24, 1, (u, v) => point(u * TAU, y + h * v, r + (r2 - r) * v), material)
  const rail = (y: number, r: number, count: number) => {
    for (const h of [0.53, 1.05]) ring(y + h, 0.086, r, 0x7e746a)
    for (let i = 0; i < count; i++) {
      const a = (TAU * i) / count,
        w = 0.052 / r
      b.quad(point(a - w, y, r), point(a + w, y, r), point(a + w, y + 1.14, r), point(a - w, y + 1.14, r), steel)
    }
  }
  // Each armour block lies half in the berm. Slice the submerged faces
  // with the rest of the harbour so the surf follows the irregular edge.
  const rand = randomSource(281 * x + 51 * z)
  const armour = b.count
  b.tube(base(-1.4), base(3.2), 15.76, [0x342b26, 31], 22, 11.94, false)
  for (let i = 0; i < 76; i++) {
    const outer = i >= 49
    const a = outer ? (TAU * (i - 49 + rand() * 0.68)) / 27 : (TAU * i) / 49
    const r = outer ? 16.3 + rand() * 2.05 : (i % 2 === 0 ? 14.91 : 12.77) + rand() * 0.7
    const h = outer ? 0.26 + rand() ** 2 * 1.39 : (15.6 - r) * 0.69 + rand() * 1.55 + 1.19
    const rock: Surface = [[0x715547, 0x7f6657, 0x5b5048, 0x5a483e][i % 4], 31]
    const center = point(a, h, r - 0.58)
    const lower: V[] = [],
      upper: V[] = []
    for (let j = 0; j < 5; j++) {
      const theta = a + (TAU * (j + 0.32 * rand())) / 5
      const radius = outer ? 0.66 + rand() * 1.41 : 1.51 + 0.89 * rand()
      const offset: V = [radius * Math.cos(theta), 0, radius * Math.sin(theta)]
      lower.push(add(point(a, -0.91, r + 0.43), offset))
      upper.push(
        add(
          point(a, h - (outer ? 0.17 + rand() * 0.42 : 0.38 + 0.98 * rand()), r - 0.34),
          mul(offset, 0.56 + 0.31 * rand())
        )
      )
    }
    for (let j = 0; j < 5; j++) {
      const k = (j + 1) % 5
      b.quad(lower[j], lower[k], upper[k], upper[j], rock)
      b.tri(upper[j], upper[k], center, rock)
    }
  }
  b.setUVFrom(armour, 10, 0, 31)
  b.tube(base(2.22), base(3.81), 12.36, concrete, 24)
  rail(3.76, 11.98, 28)
  b.tube(base(3.77), base(6.89), 7.24, concrete, 24)
  rail(6.86, 6.89, 18)
  const ladder = (d: number, y: number) => point(0.47 + d, y, 7.34)
  for (const d of [-0.057, 0.057]) b.beam(ladder(d, 3.7), ladder(d, 7.91), 0.072, 0.072, steel)
  for (let i = 0; i < 11; i++)
    b.beam(ladder(-0.057, 3.96 + 0.29 * i), ladder(0.057, 3.96 + 0.29 * i), 0.052, 0.051, steel)
  const coat = b.count
  const red: Surface = [0xbf2817, 31]
  const white: Surface = [0xf4e3ce, 31]
  const radius = (k: number) => 4.87 - 1.83 * k
  const span = (height - 6.82) / 5
  for (let i = 0; i < 5; i++) {
    ring(6.82 + span * i, span, radius(i / 5), i % 2 ? white : red, radius((i + 1) / 5))
  }
  b.setUVFrom(coat, 6, 0, 31)
  // Recessed casement windows and a steel service door on each approach.
  for (let i = 0; i < 3; i++) {
    const a = (TAU * i) / 3 + 0.92
    const yaw = a - Math.PI * 0.5
    const panel = (y: number, r: number, w: number, h: number, d: number, mat: Surface) =>
      b.box(...point(a, y, r), w, h, d, mat, yaw)
    panel(5.09, 7.25, 1.56, 2.65, 0.43, 0xbaab98)
    panel(5.02, 7.49, 1.21, 2.46, 0.11, 0x373238)
    panel(6.29, 7.59, 1.29, 0.086, 0.19, lamp)
    for (const k of [0.31, 0.69, 0.89]) {
      const y = 6.82 + (height - 6.82) * k
      const r = radius(k)
      panel(y, r, 1.14, 1.77, 0.29, 0xc2ac8e)
      panel(y, r + 0.17, 0.84, 1.48, 0.11, 0x211f25)
      panel(y, r + 0.23, 0.075, 1.48, 0.049, steel)
      panel(y - 0.85, r + 0.17, 1.27, 0.182, 0.34, 0x786653)
    }
  }
  // A narrow lens core, open cage, vent cap and lightning conductor leave
  // the silhouette of the lantern legible even with bloom switched on.
  b.tube(base(height - 0.24), base(height + 0.39), 3.22, steel, 20, 3.95)
  rail(height + 0.36, 3.79, 14)
  b.tube(base(height + 0.38), base(height + 1.36), 2.22, 0x69251a, 16)
  b.tube(base(height + 1.35), base(height + 3.96), 0.97, [0xffb043, 2, 1.3], 14)
  b.tube(base(height + 2.17), base(height + 3.12), 1.12, [0xffe296, 2, 2.85], 14)
  for (const h of [1.34, 2.64, 3.92]) ring(height + h, 0.09, 2.11, 0x594438)
  for (let i = 0; i < 10; i++) {
    const a = (TAU * i) / 10
    b.beam(point(a, height + 1.34, 2.11), point(a, height + 4.19, 2.11), 0.11, 0.123, steel)
  }
  b.tube(base(height + 3.96), base(height + 4.21), 2.53, steel, 16)
  b.tube(base(height + 4.19), base(height + 5.01), 2.44, 0x4d342c, 16, 1.76, false)
  b.tube(base(height + 5.01), base(height + 5.51), 1.76, 0x4d342c, 16, 0.48, false)
  for (const a of [0.83, 3.97]) {
    b.beam(point(a, height + 0.36, 3.67), point(a, height + 3.79, 3.67), 0.075, 0.08, steel)
    b.beam(point(a, height + 3.79, 3.67), point(a, height + 5.34, 3.67), 0.036, 0.04, 0xbbb6ac)
  }
  b.tube(base(height + 5.49), base(height + 5.92), 0.53, steel, 9)
  b.box(...base(height + 6.96), 0.12, 2.31, 0.12, steel)
  b.box(...base(height + 8.06), 0.21, 0.32, 0.23, beacon)
}

function accessBridge(b: Batch, p: RoadPoint, gate: V) {
  const start = frame(p, seaLevel + yardHeight)(-25, 0)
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

export function buildBay(city: Site, t: Track, attach?: AttachFixture) {
  for (const [start, count, span] of bridgeSpans) {
    const b = new Batch()
    for (let i = 0; i < count; i++) bridge(b, t, start + i * span, span, i === 1 ? 46 : 40)
    const pylons = city.batch(b)
    attach?.(pylons)
  }
  windFarms(city)
  const shore = new Batch()
  for (const [i, { lap, offset, gate }] of pierSites.entries()) {
    const b = new Batch()
    const p = t.at(lap * t.length, offset)
    terminal(b, p, i)
    accessBridge(shore, p, coastGate(t, gate))
    city.batch(b)
  }
  city.batch(shore)
}
