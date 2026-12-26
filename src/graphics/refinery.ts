import type { Mesh, Vector3 } from 'three'
import { randomSource, TAU } from '../game/math'
import type { RoadPoint, Track } from '../game/track'
import type { City } from './architecture'
import { Batch, type Surface, type V } from './mesh'
import { type AttachFixture, place, serviceArches } from './trackside'

type Clear = (t: Track, x: number, z: number, r: number) => boolean
export type PlantLighting = { vents: V[]; lamps: V[]; beacons: V[] }
export type PlantDetail = { mesh: Mesh; farCount: number }

// Detail goes at the end of the same index buffer. Keep every light source
// and structural silhouette in the first part, including the stair stringers.
class PlantBlock extends Batch {
  private readonly fittings: (() => void)[] = []

  detail(build: () => void) {
    this.fittings.push(build)
  }

  finish(city: Pick<City, 'batch'>, detail?: PlantDetail[]) {
    const farCount = this.indexCount
    for (const build of this.fittings) build()
    const mesh = city.batch(this)
    if (mesh && farCount < this.indexCount) detail?.push({ mesh, farCount })
    return mesh
  }
}

export function setPlantDetail(blocks: PlantDetail[], eye?: Vector3, low = false) {
  // Distance to the nearest point of the block, not its centre. Even the
  // nearest handrails and flange lips are subpixel before the switch.
  for (const block of blocks) {
    const geo = block.mesh.geometry
    const full = !eye || geo.boundingSphere!.distanceToPoint(eye) < (low ? 178 : 327)
    geo.setDrawRange(0, full ? Infinity : block.farCount)
  }
}

const yard = -8.8
const steel: Surface = [0x68727a, 64]
const iron: Surface = [0x3c424b, 64]
const bright: Surface = [0xb0bec6, 64]
const copper: Surface = [0xad4e39, 64]
const blue: Surface = [0x587c9a, 64]
const rail: Surface = [0xeaaa37, 64, 1.76]
const sodium: Surface = [0xffad5c, 2, 1.97]
const arc: Surface = [0xd2eeff, 2, 1.77]
const beacon: Surface = [0xff180c, 9, 2.4]

// The distant workshops are opaque shells. One quad covers a whole face,
// including its steelwork, glazing and work lights, in 6 x 4.8 m bays.
function workshop(b: Batch, a: V, c: V, roof: number, levels = Math.round((roof - a[1]) / 4.8)) {
  const bays = Math.max(1, Math.round(Math.hypot(a[0] - c[0], a[2] - c[2]) / 6))
  const u = 16 + Math.abs(Math.round(a[0]) % 41)
  // V above 64 separates the wall chart from the tunnel's axial steel.
  const v = 128 + (Math.round(a[2]) % 53)
  b.quad(a, c, [c[0], roof, c[2]], [a[0], roof, a[2]], iron, [u, v, u + bays, v + levels])
}

// Two tapered flues share a boiler house and a high strip of windows.
// Keep each steam emitter inside the dark mouth between the aviation lights.
function boilerHouse(b: PlantBlock, p: RoadPoint, side: number, r: number, h: number, lighting: PlantLighting) {
  const yaw = p.yaw + side * Math.PI * 0.5
  const pt = (x: number, y: number, z = 0) => place(p, -side * z, y, side * x)
  const roof = 5.4 + r
  const front = r * 0.825
  b.box(...pt(0, (yard + roof) / 2), 2.12 * r, roof - yard, 2 * front, iron, yaw)
  b.box(...pt(0, roof), 2.23 * r, 0.44, 1.76 * r, steel, yaw)
  const seed = Math.floor(h * 3)
  for (const d of [-1, 1]) {
    const wall = (x: number, y: number, gap: number) => pt(x, y, d * (front + gap))
    const end = d * (1.06 * r + 0.036)
    workshop(b, pt(end, yard, -front), pt(end, yard, front), roof)
    // Project corrugated panels in metres so their ribs meet at the eaves.
    b.quad(
      wall(-r, yard, 0.01),
      wall(r, yard, 0.01),
      wall(r, roof, 0.01),
      wall(-r, roof, 0.01),
      [0x817268, 64],
      [-18 - r, yard, -18 + r, roof]
    )
    const pane = (x: number, y: number) => wall(x * r, roof + y, 0.046)
    b.quad(pane(-1, -3.33), pane(1, -3.33), pane(1, -0.92), pane(-1, -0.92), [0x53606a, 1], [0, seed, 9, seed + 1])
    for (let i = -2; i <= 2; i++) {
      const x = r * i * 0.508
      b.box(...wall(x, (yard + roof) * 0.5, 0.147), 0.24, roof - yard, 0.33, steel, yaw)
    }
    const x = r * 0.5 * d
    const top = roof + h * (d < 0 ? 1.22 : 0.91)
    const stack = (y: number) => pt(x, y)
    const width = (y: number) => r * (0.136 + (0.125 * (top - y)) / (top - roof))
    const lip = width(top) + 0.22
    // Adjacent paint bands meet on one circle. Two almost coplanar shells
    // here caused shimmering edges when seen through all five arches.
    const pitch = Math.min(3.45, (top - roof) * 0.13)
    for (let i = 0; i <= 5; i++) {
      const low = i === 5 ? roof : top - (i + 1) * pitch
      const high = top - i * pitch
      b.grid(
        16,
        1,
        (u, v) => {
          const y = low + (high - low) * v
          return pt(x + Math.cos(TAU * u) * width(y), y, Math.sin(TAU * u) * width(y))
        },
        [i % 2 === 0 ? 0xbe382d : 0xc2c3bf, 64]
      )
    }
    b.tube(stack(top - 0.44), stack(top), lip, iron, 12)
    for (const k of [-1, 1]) {
      const tip = pt(x + k * lip * 0.8, top + 0.18)
      b.box(...tip, 0.31, 0.38, 0.31, beacon, yaw)
      lighting.beacons.push(tip)
    }
    lighting.vents.push(stack(top))
    b.box(...pt(x, roof + 1.2), 0.78 * r, 2.4, 0.78 * r, steel, yaw)
    b.detail(() => {
      const feed = (y: number) => pt(x, y, width(y) + 0.24)
      b.tube(feed(roof + 2.3), feed(top - 5 * pitch), 0.118, iron, 6, 0.118, false)
      for (let y = roof + 4; y < top - 5 * pitch; y += 6)
        b.tube(stack(y), stack(y + 0.156), width(y) + 0.09, iron, 12, width(y) + 0.09, false)
      // Balustrade along the roof is visible at eye height on a long approach.
      for (const y of [roof + 0.78, roof + 1.42])
        b.quad(wall(-r, y, 0.24), wall(r, y, 0.24), wall(r, y + 0.081, 0.24), wall(-r, y + 0.081, 0.24), rail)
      for (let j = -4; j <= 4; j++) {
        const x = (r * j) / 4
        b.quad(
          wall(x - 0.05, roof, 0.24),
          wall(x + 0.05, roof, 0.24),
          wall(x + 0.05, roof + 1.45, 0.24),
          wall(x - 0.05, roof + 1.45, 0.24),
          rail
        )
      }
    })
    b.box(...wall(-x, roof + 1.15, 0.26), 0.105, 1.91, 0.105, steel, yaw)
    b.box(...wall(-x, roof + 2.12, 0.31), 0.74, 0.23, 0.35, arc, yaw)
    b.box(...wall(0, 4.29, 0.56), 1.76, 0.24, 0.55, sodium, yaw)
    lighting.lamps.push(wall(0, 4.29, 0.84))
  }
  const sill = yard + 0.42
  b.box(...pt(0, (4.02 + sill) / 2, front + 0.19), r * 0.72, 4.02 - sill, 0.52, iron, yaw)
  b.box(...pt(0, (3.78 + sill) / 2, front + 0.51), r * 0.62, 3.78 - sill, 0.17, [0x63535f, 6], yaw)
  b.box(...pt(-0.62 * r, 3.02, front + 0.41), 1.94, 2.52, 0.68, bright, yaw)
  b.box(...pt(-0.62 * r, 3.02, front + 0.78), 1.54, 0.93, 0.11, [0x242734, 6], yaw)
}

// The two landings sit on successive galleries, clear of the feed pipes.
function accessStair(
  b: PlantBlock,
  shell: (a: number, y: number, radius: number) => V,
  side: number,
  deck: number,
  top: number
) {
  const step = (u: number, x: number, h = 0) => shell(side * (2.72 - 1.93 * u), top - 14 * (1 - u) + h, deck + x)
  b.detail(() => {
    const steps = 66
    for (let i = 0; i < steps; i++) {
      const lo = i / steps,
        hi = (i + 1) / steps
      const a = step(lo, -0.07, 14 / steps),
        c = step(lo, 0.98, 14 / steps)
      b.quad(step(lo, -0.07), step(lo, 0.98), c, a, iron)
      b.quad(a, c, step(hi, 0.98), step(hi, -0.07), steel)
    }
  })
  b.grid(24, 1, (u, v) => step(u, 1, v * 0.37 - 0.12), iron)
  for (const h of [0.79, 1.38]) b.grid(24, 1, (u, v) => step(u, 1, h + v * 0.082), rail)
  for (let i = 0; i <= 12; i++) {
    const a = i / 12
    b.quad(step(a, 1), step(a + 0.004, 1), step(a + 0.004, 1, 1.44), step(a, 1, 1.44), rail)
    if (i % 2 === 0) b.beam(step(a, 1), step(a, -1.16, -1.92), 0.17, 0.18, steel)
  }
}

// The straight sections, roof and handrails are continuous revolved shells.
// The lamp centres match the cylindrical coordinates in refinery.glsl.
function vessel(
  b: PlantBlock,
  p: RoadPoint,
  side: number,
  r: number,
  height: number,
  drum: boolean,
  lighting: PlantLighting,
  detailed = false
) {
  const radius = drum ? r : r * 0.57
  const top = drum ? height * 0.45 : height
  const sides = drum ? 24 : 16
  const yaw = p.yaw + side * Math.PI * 0.5
  const pt = (x: number, y: number, z = 0) => place(p, -side * z, y, side * x)
  const shell = (a: number, y: number, w: number) => pt(Math.sin(a) * w, y, Math.cos(a) * w)
  const ring = (y: number, w: number, h: number, mat: Surface, end = w) =>
    b.grid(sides, 1, (u, v) => shell(u * TAU, y + v * h, w + (end - w) * v), mat)
  b.grid(
    sides,
    1,
    (u, v) => shell(u * TAU, top + (yard - top) * v, radius),
    [drum ? 0xc0b8af : 0xaebac2, 65],
    [0, 0, 48, top - yard]
  )
  const crown = radius * 0.23
  // Negative V marks a roof panel and measures inward from the lit rim.
  const rim = drum ? -1 : -13
  b.grid(
    sides,
    1,
    (u, v) => shell(u * TAU, top + v * 1.4, radius + v * (crown - radius)),
    [0xaba69c, 65],
    [0, rim, 48, rim - (radius - crown)]
  )
  b.tube(pt(0, top + 1.37), pt(0, top + 2.41), crown, steel, 10)
  b.box(...pt(0, top + 2.65), 0.47, 0.62, 0.47, beacon)
  lighting.beacons.push(pt(0, top + 2.7))
  const deck = radius + 1.09
  if (drum) {
    // Four caged work lights are clamped to the top gallery handrail.
    for (let i = 0; i < 4; i++) {
      const a = ((i + 0.5) * TAU) / 4
      const lamp = (w: number, h: number) => shell(a + w / deck, top + h, deck)
      b.quad(lamp(-0.32, 0.91), lamp(0.32, 0.91), lamp(0.32, 1.26), lamp(-0.32, 1.26), sodium)
      lighting.lamps.push(lamp(0, 1.09))
    }
  }
  if (detailed && radius >= 8.7 && top > 15.2) accessStair(b, shell, side, deck, top - 0.43)
  for (let level = top - 0.43; level > 0.77; level -= 14) {
    ring(level - 0.21, deck, 0.26, iron)
    ring(level, radius, 0, steel, deck)
    ring(level + 1.3, deck, 0.095, rail)
    b.detail(() => {
      ring(level + 0.72, deck, 0.076, rail)
      for (let i = 0; i < sides; i++) {
        const a = (i * TAU) / sides
        const da = 0.051 / deck
        b.quad(
          shell(a - da, level, deck),
          shell(a + da, level, deck),
          shell(a + da, level + 1.38, deck),
          shell(a - da, level + 1.38, deck),
          rail
        )
      }
    })
    for (let i = 0; i < 4; i++) {
      const a = (i * TAU) / 4
      const y = level - 2.77
      const fixture = (q: number, h: number, w: number) => shell(a + q / radius, y + h, radius + w)
      lighting.lamps.push(fixture(0, 0.019, 0.49))
      b.quad(
        fixture(-0.45, 0.17, 0.47),
        fixture(0.45, 0.17, 0.47),
        fixture(0.45, -0.09, 0.47),
        fixture(-0.45, -0.09, 0.47),
        sodium
      )
      b.quad(
        fixture(-0.48, 0.18, 0.5),
        fixture(0.48, 0.18, 0.5),
        fixture(0.48, 0.18, -0.2),
        fixture(-0.48, 0.18, -0.2),
        iron
      )
      b.quad(
        fixture(-0.071, 2.53, 0.91),
        fixture(0.071, 2.53, 0.91),
        fixture(0.071, 1.31, -0.16),
        fixture(-0.071, 1.31, -0.16),
        steel
      )
    }
    if (!drum || (detailed && level === top - 0.43)) {
      const post = (h: number, w = 0) => shell(-0.47, level + h, deck + w)
      b.box(...post(1.19), 0.108, 2.39, 0.101, steel, yaw)
      b.beam(post(2.37), post(2.56, 0.39), 0.1, 0.1, steel)
      b.box(...post(2.56, 0.49), 0.48, 0.21, 0.41, arc, yaw)
    }
  }
  for (const d of [-1, 1]) {
    const x = d * radius * 0.58,
      y = top * (d < 0 ? 0.68 : 0.82)
    const z = radius + 1.54
    const paint = d === 1 ? blue : copper
    // The straight lengths share the end rings of the swept elbow.
    const bend = 0.84
    const feed = (u: number, a: number, h = 0, w = 0) => {
      const arcRadius = bend + 0.36 * Math.sin(TAU * u)
      return pt(
        x + 0.36 * Math.cos(TAU * u),
        y - bend + arcRadius * Math.sin(a) + h,
        z - bend + arcRadius * Math.cos(a) + w
      )
    }
    b.grid(8, 1, (u, v) => feed(u, 0, v * (yard - y + bend)), paint)
    b.grid(8, detailed ? 4 : 2, (u, v) => feed(u, Math.PI * v * 0.5), paint)
    b.grid(8, 1, (u, v) => feed(u, Math.PI * 0.5, 0, v * (radius * 0.69 - z + bend)), paint)
    b.detail(() => {
      for (let h = y - 1; h > 0; h -= 8) b.tube(pt(x, h, z), pt(x, h + 0.19, z), 0.44, steel, 8, 0.44, false)
    })
  }
  if (!detailed) return
  b.detail(() => {
    // Inspection ports follow the slope of the conical roof.
    for (let i = 0; i < 6; i++) {
      const a = (TAU * (i + 0.21)) / 6
      const cap = (h: number) => shell(a, top + h, radius * 0.71)
      b.tube(cap(0.3), cap(0.98), 0.327, steel, 8, 0.327, false)
      b.tube(cap(0.93), cap(1.08), 0.454, iron, 8)
    }
    // The ladder is outside the shell, with stand-offs and a curved safety cage.
    const ladder = (x: number, y: number, z = 0) => {
      const w = radius + 1.36 + z
      return pt(0.918 * x + 0.397 * w, y, 0.918 * w - 0.397 * x)
    }
    for (const d of [-1, 1])
      b.box(...ladder(0.42 * d, (yard + top + 1) / 2), 0.085, top + 1 - yard, 0.09, rail, yaw)
    for (let y = yard; y < top + 1; y += 0.37)
      b.quad(ladder(-0.42, y), ladder(0.42, y), ladder(0.42, y + 0.06), ladder(-0.42, y + 0.06), rail)
    for (let y = yard + 3; y < top + 1; y += 2.61) {
      const hoop = (a: number, h: number) => ladder(0.49 * Math.cos(a), h, 0.77 * Math.sin(a))
      b.grid(8, 1, (u, v) => hoop(u * Math.PI, y + 0.067 * v), rail)
      for (const d of [-1, 1]) b.beam(ladder(d * 0.42, y), ladder(d * 0.42, y, -1.59), 0.11, 0.089, steel)
    }
    for (const x of [-0.34, 0, 0.34])
      b.box(...ladder(x, (yard + top + 3) / 2, x === 0 ? 0.77 : 0.56), 0.059, top - yard - 3, 0.062, rail, yaw)
  })
}

function manifold(b: Batch, t: Track, clear: Clear, p: RoadPoint, q: RoadPoint) {
  const dx = q.x - p.x,
    dz = q.z - p.z
  const length = Math.hypot(dx, dz)
  if (length > 86) return
  for (let i = 1; i < 10; i++) if (!clear(t, p.x + (dx * i) / 10, p.z + (dz * i) / 10, 10)) return
  const point = (k: number, y: number): V => [p.x + dx * k, y, p.z + dz * k]
  const yaw = Math.atan2(dx, -dz)
  b.beam(point(0, 3), point(1, 3), 1.62, 0.49, steel)
  b.tube(point(0, 3.84), point(1, 3.84), 0.61, copper, 8, 0.61, false)
  b.tube(point(0, 5.04), point(1, 5.04), 0.39, blue, 8, 0.39, false)
  for (const f of [0.25, 0.5, 0.75]) {
    b.beam(point(f, yard), point(f, 3), 0.49, 0.47, steel)
    b.box(...point(f, 4.39), 1.57, 2.54, 0.31, iron, yaw)
    b.box(...point(f, 5.73), 0.97, 0.23, 0.57, sodium, yaw)
    b.beam(point(f, 0.27), point(f + 0.059, 2.82), 0.2, 0.24, steel)
  }
}

// All joint plates use one polar mapping, including those on vertical drops.
// The two faces have captive bolts and the turned outer edge has a gasket.
function pipeFlange(
  b: Batch,
  point: (u: number, radius: number, along: number) => V,
  radius: number,
  paint: Surface
) {
  const outside = radius + 0.164
  b.grid(16, 1, (u, v) => point(u, outside, (v - 0.5) * 0.248), paint, [4, 0, 5, 1])
  for (const d of [-1, 1])
    b.grid(16, 1, (u, v) => point(u, outside - 0.18 * v, d * (0.124 + 0.028 * v)), [0x978678, 68], [2, 0, 3, 1])
}

// The curved elbow and both straight lengths share their end rings. The
// material's longitudinal coordinate measures the distance around the bend.
function riser(b: PlantBlock, p: RoadPoint, x: number, y: number, out: number, paint: Surface, radius: number) {
  const bend = radius * 2.47
  const length = (Math.PI * bend) / 2
  const bottom = y - bend
  const main = radius > 0.4
  const sides = main ? 12 : 8
  const pt = (dx: number, h: number, z: number) => place(p, x + dx, h, out * z)
  b.grid(
    sides,
    main ? 5 : 3,
    (u, v) => {
      const a = u * TAU,
        theta = v * Math.PI * 0.5
      const r = bend + radius * Math.sin(a)
      return pt(radius * Math.cos(a), bottom + r * Math.cos(theta), r * Math.sin(theta))
    },
    paint,
    [0, 0, 1, length]
  )
  const straight = (u: number, r: number, h: number) => pt(r * Math.cos(u * TAU), h, bend + r * Math.sin(u * TAU))
  b.grid(sides, 1, (u, v) => straight(u, radius, bottom + (yard - bottom) * v), paint, [
    0,
    length,
    1,
    length + bottom - yard,
  ])
  if (main) b.detail(() => pipeFlange(b, (u, r, z) => straight(u, r, bottom - 0.306 + z), radius, paint))
}

const redSupply: Surface = [0xc75339, 68, 1.19]
const blueSupply: Surface = [0x557d9a, 68, 1.14]
const steam: Surface = [0xa5aaad, 68]

function pipeRack(b: PlantBlock, t: Track, start: number, side: number, height: number, count: number) {
  const lane = side * (t.half + 7.31)
  const at = (s: number, dx: number, h: number) => place(t.at(s), lane + side * dx, h)
  const upper = height > 4 || count >= 8
  for (let j = 0; j <= count; j++) {
    const s = start + j * 11
    const p = t.at(s)
    const q = t.at(s + 11)
    const pt = (dx: number, h: number, z = 0) => place(p, lane + side * dx, h, z)
    const y = height - 0.62
    const line = (dx: number, h: number, radius: number, paint: Surface) => {
      const x = lane + side * dx
      const main = radius > 0.4
      if (j < count)
        b.grid(
          main ? 12 : 8,
          1,
          (u, v) => {
            const lateral = x + radius * Math.cos(u * TAU)
            const elev = h + radius * Math.sin(u * TAU)
            const a = place(p, lateral, elev),
              c = place(q, lateral, elev)
            return [a[0] + (c[0] - a[0]) * v, a[1] + (c[1] - a[1]) * v, a[2] + (c[2] - a[2]) * v]
          },
          paint,
          [0, 0, 1, 11]
        )
      if (!j || j === count) riser(b, p, x, h, !j ? 1 : -1, paint, radius)
      if (main)
        b.detail(() => {
          if (j % 3 === 0 || j === count) {
            pipeFlange(
              b,
              (u, r, z) => place(p, x + r * Math.cos(u * TAU), h + r * Math.sin(u * TAU), z),
              radius,
              paint
            )
          } else b.tube(pt(dx, h, -0.077), pt(dx, h, 0.077), 0.491, iron, 12, 0.491, false)
        })
    }
    for (const d of [-1, 1]) {
      b.box(...pt(1.37 * d, (yard + y) / 2), 0.28, y - yard, 0.32, steel, p.yaw)
      b.beam(pt(1.37 * d, y - 1.67), pt(0.08 * d, y), 0.18, 0.21, steel)
    }
    b.box(...pt(0.66, y + 0.53), 0.78, 1.04, 0.34, iron, p.yaw)
    line(-0.66, height, 0.46, blueSupply)
    line(0.66, height + 1.04, 0.46, redSupply)
    if (upper) {
      line(-1.967, y - 1.01, 0.291, redSupply)
      line(0.244, y - 2.02, 0.334, steam)
      b.box(...pt(-2.37, y - 0.78), 0.118, 1.46, 0.163, steel, p.yaw)
      b.box(...pt(-1.84, y - 1.39), 1.15, 0.173, 0.21, steel, p.yaw)
      b.box(...pt(0, y - 2.45), 3.02, 0.232, 0.38, iron, p.yaw)
    }
    b.box(...pt(-0.35, y), 4.47, 0.33, 0.38, steel, p.yaw)
    b.box(...pt(-2.36, y + 0.57), 0.086, 1.26, 0.091, rail, p.yaw)
    if (j % 2 === 1) {
      b.box(...pt(-2.36, y + 1.57), 0.092, 1.08, 0.095, steel, p.yaw)
      b.box(...pt(-2.36, y + 2.21), 0.44, 0.21, 0.71, sodium, p.yaw)
    }
    if (j === count) continue
    for (const x of [-2.42, -1.36]) b.beam(pt(x, y - 0.11), at(s + 11, x, y - 0.11), 0.148, 0.248, iron)
    b.quad(pt(-2.42, y), pt(-1.36, y), at(s + 11, -1.36, y), at(s + 11, -2.42, y), [0x685942, 67], [2, 0, 3, 11])
    b.beam(pt(-1.37, y - 3.24), at(s + 11, -1.37, y - 0.21), 0.18, 0.18, steel)
    for (const h of [y + 0.57, y + 1.16])
      b.quad(pt(-2.36, h), at(s + 11, -2.36, h), at(s + 11, -2.36, h + 0.077), pt(-2.36, h + 0.077), rail)
    b.quad(
      at(s + 5.5, -2.36, y),
      at(s + 5.5, -2.36, y + 1.22),
      at(s + 5.58, -2.36, y + 1.22),
      at(s + 5.58, -2.36, y),
      rail
    )
  }
}

// Build the web, two flanges and the inset work light in a single local
// plane. Both legs and both beams keep their bolt rows on the joint plates.
function archMember(b: Batch, p: RoadPoint, d: number, x: number, y: number, x1: number, y1: number, lit: boolean) {
  const dx = x1 - x,
    dy = y1 - y,
    length = Math.hypot(dx, dy)
  const point = (w: number, k: number, z: number) =>
    place(p, d * (x + dx * k - (dy * w) / length), y + dy * k + (dx * w) / length, z)
  const strip = (w: number, z: number, low: number, high: number, depth: number, width: number, surface: Surface) =>
    b.beam(point(w, low, z), point(w, high, z), depth, width, surface)
  const plate: Surface = [lit ? 0x6b887d : 0x925c50, 66]
  const lamp: Surface = [lit ? 0x52ff92 : 0xff3215, 2, 1.72]
  for (const sign of [-1, 1]) {
    const z = sign * 0.46
    b.quad(
      point(-0.67, -0.04, z),
      point(0.67, -0.04, z),
      point(0.67, 1.04, z),
      point(-0.67, 1.04, z),
      plate,
      [-1, -1, 1, 1]
    )
    strip(0.62 * sign, 0, -0.022, 1.022, 1.22, 0.126, steel)
  }
  strip(0.715, 0, 0.409, 0.591, 0.93, 0.139, iron)
  strip(0.832, 0, 0.418, 0.582, 0.84, 0.135, lamp)
}

function serviceArch(b: Batch, t: Track, s: number, i: number, spacing: number) {
  const p = t.at(s)
  const mint = i % 2 === 0
  const edge = t.half + 2.85
  const shoulder = t.half - 0.46
  const at = (x: number, h: number, z = 0) => place(p, x, h, z)
  b.box(...at(0, 14.11), 0.64, 1.39, 1.26, steel, p.yaw)
  // Transverse header below the ridge. Vertical clevises suspend the line
  // independently of the two longitudinal mains carried over the road.
  b.grid(
    18,
    1,
    (u, v) => at((2 * v - 1) * shoulder, 11.09 + 0.438 * Math.cos(u * TAU), 0.438 * Math.sin(u * TAU)),
    bright,
    [-76, -shoulder, -75, shoulder]
  )
  for (const d of [-1, 1]) {
    const pt = (x: number, h: number, z = 0) => at(x * d, h, z)
    b.box(...pt(edge, (yard + 0.82) / 2), 1.93, 0.82 - yard, 2.12, steel, p.yaw)
    b.box(...pt(edge, 0.81), 2.11, 0.24, 2.21, bright, p.yaw)
    archMember(b, p, d, edge, 0.73, shoulder, 11.98, mint)
    archMember(b, p, d, shoulder, 11.98, 0, 14.24, mint)
    b.beam(pt(shoulder + 0.56, 9.34), pt(shoulder - 2.71, 12.55), 0.82, 0.38, steel)
    b.beam(pt(shoulder + 0.49, 9.37, 0.47), pt(shoulder - 2.74, 12.52, 0.47), 0.19, 0.136, bright)
    b.beam(pt(3.98, 11.11), pt(0.38, 13.82), 0.43, 0.27, steel)
    for (const z of [-0.69, 0.69]) {
      b.quad(
        pt(edge - 0.756, 0.96, z),
        pt(edge + 0.623, 0.96, z),
        pt(edge + 0.241, 2.31, z),
        pt(edge - 1.16, 2.31, z),
        [0xf3a630, 8]
      )
    }
    for (const x of [2.24, 6.6]) {
      b.tube(pt(x - 0.12, 11.09), pt(x + 0.12, 11.09), 0.535, iron, 12, 0.535, false)
      b.box(...pt(x, 11.95, -0.36), 0.16, 1.72, 0.17, steel, p.yaw)
    }
    if (i > 0) {
      const q = t.at(s - spacing)
      const tube = (k: number) => place(q, d * k, 12.08)
      b.tube(pt(4.63, 12.08), tube(4.63), 0.344, d < 0 ? blue : copper, 10)
      b.tube(pt(5.61, 12.08), tube(5.61), 0.21, steel, 8)
    }
    b.box(...pt(5.09, 11.65), 1.75, 0.22, 0.47, steel, p.yaw)
    if (i === 0 && d < 0) {
      // Breaker box, inspection tag and a conduit down to the plinth.
      const x = edge - 0.79
      b.box(...pt(x, 3.43, 0.77), 1.03, 1.38, 0.41, iron, p.yaw)
      b.box(...pt(x, 3.43, 0.99), 0.94, 1.27, 0.078, bright, p.yaw)
      b.box(...pt(x - 0.21, 3.2, 1.05), 0.37, 0.28, 0.051, [0xe59b39, 8], p.yaw)
      b.box(...pt(x + 0.35, 3.41, 1.06), 0.057, 0.33, 0.06, iron, p.yaw)
      b.tube(pt(x + 0.29, 2.91, 0.83), pt(x + 0.82, 0.89, 0.83), 0.081, steel, 8, 0.081, false)
    }
  }
}

// A short pipe crossing on the approach to the tunnel. The lowest truss
// stays above nine metres, clear of the signals, lights and replay cameras.
function pipeBridge(b: Batch, t: Track, s: number) {
  const p = t.at(s)
  const pt = (x: number, y: number, z = 0) => place(p, x, y, z)
  const edge = t.half + 3.62
  for (const d of [-1, 1]) {
    const beam = (x: number, y: number) => pt(x, y, d * 1.23)
    b.box(...beam(0, 9.79), 2 * edge + 1, 0.28, 0.39, iron, p.yaw)
    b.box(...beam(0, 11.07), 2 * edge + 1, 0.26, 0.34, steel, p.yaw)
    for (let i = 0; i < 20; i++) {
      const x = edge * (i / 10 - 1),
        rise = i % 2 === 0
      b.beam(beam(x, rise ? 9.8 : 11.1), beam(x + edge / 10, rise ? 11.1 : 9.8), 0.167, 0.169, steel)
    }
    for (const y of [12.28, 12.94]) b.box(...beam(0, y), edge * 2 + 0.16, 0.081, 0.082, rail, p.yaw)
    for (let i = -4; i <= 4; i++) b.box(...beam((i * edge) / 4, 12), 0.087, 1.91, 0.079, rail, p.yaw)
    const x = d * edge
    b.box(...pt(x, (yard + 10) / 2), 0.83, 10 - yard, 2.12, steel, p.yaw)
    b.beam(pt(x, 6.4), pt(x - d * 2.93, 9.92), 1.09, 0.47, iron)
    b.tube(pt(-edge, 11.65, 0.51 * d), pt(edge, 11.65, 0.51 * d), 0.418, d < 0 ? copper : bright, 10)
    for (let i = -3; i <= 3; i += 2) {
      const x = i * 3.17
      b.tube(pt(x - 0.12, 11.65, 0.51 * d), pt(x + 0.12, 11.65, 0.51 * d), 0.504, iron, 10, 0.504, false)
      b.box(...beam(x, 9.6), 1.07, 0.127, 0.37, arc, p.yaw)
    }
  }
}

// Small pump houses sit between the pipe galleries and the larger tanks.
// Lamps on the cladding point at the service platforms, below the eaves.
function pumpHouse(b: Batch, p: RoadPoint, side: number, lighting: PlantLighting) {
  const yaw = p.yaw + side * Math.PI * 0.5
  const pt = (x: number, y: number, z: number) => place(p, -side * z, y, side * x)
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, mat: Surface) =>
    b.box(...pt(x, y, z), w, h, d, mat, yaw)
  const roof = 7.2
  box(0, (roof + yard) / 2, 0, 16, roof - yard, 6.4, iron)
  box(0, roof, 0, 16.4, 0.34, 6.84, steel)
  workshop(b, pt(-8, yard, -3.24), pt(8, yard, -3.24), roof)
  b.quad(
    pt(-8, yard, 3.23),
    pt(8, yard, 3.23),
    pt(8, roof, 3.23),
    pt(-8, roof, 3.23),
    [0xa29985, 64],
    [-26, yard, -10, roof]
  )
  for (const d of [-1, 1]) {
    workshop(b, pt(8.04 * d, yard, -3.2), pt(8.04 * d, yard, 3.2), roof)
    box(7.84 * d, (roof + yard) / 2, 3.28, 0.24, roof - yard, 0.23, steel)
    box(6.34 * d, 3.42, 3.38, 1.96, 1.37, 0.36, iron)
    box(6.34 * d, 3.42, 3.57, 1.64, 1.17, 0.049, [0x91979d, 6])
    box(6.34 * d, 1.98, 3.4, 0.073, 1.74, 0.074, bright)
    box(5.72 * d, roof + 0.57, 0.2, 2.59, 1.12, 1.83, steel)
    box(5.72 * d, roof + 1.16, 0.2, 2.72, 0.13, 1.93, bright)
    for (let i = 0; i < 3; i++) {
      const x = 6.81 * d + d * 0.27 * i
      box(x, 5.11, 3.44, 0.119, 5.17, 0.124, i === 0 ? copper : steel)
    }
    box(2.28 * d, 2.61, 3.4, 1.53, 2.96, 0.27, iron)
    box(2.28 * d, 3.2, 3.57, 0.57, 0.88, 0.092, [0xffbe73, 2, 0.61])
    box(2.28 * d, 2.28, 3.57, 1.22, 0.083, 0.118, bright)
    for (const y of [1.86, 2.45]) box(5.54 * d, y, 4.94, 5.07, 0.088, 0.081, rail)
    for (let i = 0; i <= 3; i++) box((3.06 + 1.62 * i) * d, 1.81, 4.94, 0.076, 1.35, 0.076, rail)
  }
  box(0, 4.39, 3.49, 1.68, 0.18, 0.66, iron)
  box(0, 4.29, 3.63, 1.41, 0.117, 0.46, sodium)
  lighting.lamps.push(pt(0, 4.29, 3.89))
  box(0, 5.86, 3.31, 12.98, 1.48, 0.13, iron)
  const seed = Math.floor(p.x + p.z)
  b.quad(
    pt(-6.38, 5.21, 3.39),
    pt(6.38, 5.21, 3.39),
    pt(6.38, 6.51, 3.39),
    pt(-6.38, 6.51, 3.39),
    [0x958472, 1],
    [0, seed, 12, seed + 1]
  )
  box(0, 1.1, 4.15, 16, 0.24, 1.95, steel)
  for (let i = -3; i <= 3; i++) b.beam(pt(i * 2.35, -0.4, 3.01), pt(i * 2.35, 1.02, 4.99), 0.15, 0.18, iron)
}

// The refinery has a working intermediate scale between the storage drums
// and the skyline. A pair of columns and a horizontal receiver share the
// same service decks, pipe trays and light fittings, all in one local batch.
function fractionator(b: Batch, p: RoadPoint, side: number, lighting: PlantLighting) {
  const yaw = p.yaw + side * Math.PI * 0.5
  const pt = (x: number, y: number, z = 0) => place(p, -side * z, y, side * x)
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, mat: Surface) =>
    b.box(...pt(x, y, z), w, h, d, mat, yaw)
  const seed = Math.floor(p.x + p.z)
  const upper = 13.8 + Math.abs(seed % 5)
  // The relay room is recessed behind the distribution pipes. Its floor
  // plates line up with the open service decks on the outside.
  workshop(b, pt(-13, 0, 2.26), pt(13, 0, 2.26), upper, 3)
  workshop(b, pt(-13, yard, 2.26), pt(13, yard, 2.26), 0, 2)
  for (const d of [-1, 1]) {
    workshop(b, pt(d * 13, 0, 2.26), pt(d * 13, 0, -6.1), upper, 3)
    const x = d * (d > 0 ? 8.3 : 4.76)
    const high = upper + (d > 0 ? 9 : 19) + Math.abs(Math.floor(p.x * d) % 13)
    const radius = d > 0 ? 2.97 : 2.12
    const at = (u: number, y: number, r: number) => pt(x + r * Math.sin(TAU * u), y, -2.91 + r * Math.cos(TAU * u))
    b.grid(12, 1, (u, v) => at(u, high + (yard - high) * v, radius), [0xb6b4ae, 65], [0, 0, 48, high - yard])
    b.grid(12, 1, (u, v) => at(u, high + 1.7 * v, radius * (1 - 0.91 * v)), bright)
    box(x, high + 1.88, -2.91, 0.392, 0.5, 0.392, beacon)
    lighting.beacons.push(pt(x, high + 1.88, -2.91))
    for (let y = high - 0.43; y > upper; y -= 14) {
      b.grid(12, 1, (u, v) => at(u, y - 0.38 + 0.38 * v, radius + 0.84), iron)
      for (const h of [0.61, 1.21]) b.grid(12, 1, (u, v) => at(u, y + h + 0.097 * v, radius + 0.83), rail)
      for (let i = 0; i < 8; i++) {
        const pole = (span: number, h: number) => at(i / 8 + span, y + h, radius + 0.84)
        b.quad(pole(0, 0), pole(0.006, 0), pole(0.006, 1.26), pole(0, 1.26), rail)
      }
      box(x, y - 2.77, radius - 2.5, 1.17, 0.254, 0.435, sodium)
      lighting.lamps.push(pt(x, y - 2.77, radius - 2.28))
    }
    for (const a of [-1, 1]) {
      const pipe = (y: number, z: number) => pt(x + a * radius * 0.71, y, z)
      const h = high - (a > 0 ? 4.41 : 7.39)
      b.tube(pipe(0, 1.78), pipe(h, 1.78), 0.287, steel, 6, 0.287, false)
      b.tube(pipe(h, 1.78), pipe(h, -2.8), 0.287, bright, 6)
    }
    for (const x of [-13, -4.3, 4.3, 13]) box(x, (upper + yard) / 2, 6.1 * d, 0.36, upper - yard, 0.41, steel)
  }
  for (let i = 0; i < 4; i++) {
    const y = (upper * i) / 3
    box(0, y, 0, 27, 0.44, 12.7, iron)
    for (const h of [0.77, 1.43]) box(0, y + h, 6.28, 26.4, 0.096, 0.087, rail)
    for (let k = -4; k <= 4; k++) {
      const x = k * 3.23
      b.quad(pt(x, y, 6.29), pt(x + 0.09, y, 6.29), pt(x + 0.09, y + 1.46, 6.29), pt(x, y + 1.46, 6.29), rail)
    }
    for (const d of [-1, 1]) {
      box(d * 9.7, y - 0.37, 6.38, 1.27, 0.21, 0.32, sodium)
      lighting.lamps.push(pt(d * 9.7, y - 0.37, 6.56))
      if (!i) continue
      b.beam(pt(d * 13, y, 6.02), pt(d * 4.3, y - upper / 3, 6.02), 0.19, 0.25, steel)
      const h = y - 1.64 + d * 0.466
      b.tube(pt(-13, h, 5.38), pt(13, h, 5.38), 0.32, d > 0 ? bright : copper, 6)
    }
  }
  const drum = (x: number, h: number, z: number) => pt(x - 3.31, upper + 2.24 + h, 3.37 + z)
  b.grid(
    12,
    1,
    (u, v) => drum(10 * v - 5, 1.61 * Math.sin(u * TAU), 1.61 * Math.cos(u * TAU)),
    [0xbbbdbe, 68],
    [0, 0, 1, 10]
  )
  for (const d of [-1, 1]) {
    b.grid(
      12,
      3,
      (u, v) => {
        const r = 1.61 * Math.cos(1.52 * v)
        return drum(d * (5 + 1.41 * Math.sin(1.52 * v)), r * Math.sin(TAU * u), r * Math.cos(TAU * u))
      },
      bright
    )
    box(-3.31 + d * 3.4, upper + 0.63, 3.37, 0.58, 1.19, 1.92, steel)
    box(-3.31 + d * 4.43, upper + 4.25, 3.37, 0.84, 0.86, 0.8, iron)
  }
}

type Works = { x: number; z: number; roof: number }

// Connect neighbouring plants through the open yards. At this distance
// one insulated main above a beam and folded steel supports are sufficient.
function supplyMain(b: Batch, a: Works, c: Works, lighting: PlantLighting) {
  const x = c.x - a.x,
    z = c.z - a.z
  const length = Math.hypot(x, z)
  const y = Math.min(a.roof, c.roof) - 2.35
  const pt = (f: number, h: number, d = 0): V => [a.x + x * f - (z * d) / length, h, a.z + z * f + (x * d) / length]
  b.tube(pt(0, y), pt(1, y), 0.71, bright, 6, 0.71, false)
  b.beam(pt(0, y - 1.08), pt(1, y - 1.08), 2.85, 0.65, iron)
  const spans = Math.max(3, Math.round(length / 21))
  for (let i = 1; i < spans; i++) {
    const f = i / spans,
      w = 0.41 / length
    b.quad(pt(f - w, yard), pt(f + w, yard), pt(f + w, y - 1), pt(f - w, y - 1), steel)
    b.quad(pt(f, yard, -0.81), pt(f, yard, 0.81), pt(f, y - 1, 0.81), pt(f, y - 1, -0.81), iron)
    const d = i % 2 ? 1.18 : -1.18
    b.quad(
      pt(f, y - 0.82, d - 0.12),
      pt(f, y - 0.82, d + 0.12),
      pt(f, y + 1.45, d + 0.12),
      pt(f, y + 1.45, d - 0.12),
      steel
    )
    b.quad(
      pt(f, y + 1.38, d - 0.71),
      pt(f, y + 1.38, d + 0.71),
      pt(f, y + 1.87, d + 0.71),
      pt(f, y + 1.87, d - 0.71),
      sodium
    )
    lighting.lamps.push(pt(f, y + 1.61, d))
  }
}

function industrialHorizon(
  city: Pick<City, 'batch'>,
  t: Track,
  clear: Clear,
  columns: RoadPoint[],
  lighting: PlantLighting
) {
  const rand = randomSource(793)
  const depots: Works[] = []
  for (let strip = 0; strip < 6; strip++) {
    const b = new Batch()
    const works: Works[] = []
    for (let i = 0; i < 54; i++) {
      const x = t.mapX + ((i % 18) - 8.5) * 78 + (rand() - 0.5) * 37
      const z = t.mapZ + (Math.floor(i / 18) + strip * 3 - 8.5) * 72 + (rand() - 0.5) * 37
      if (!clear(t, x, z, 76) || columns.some(p => (p.x - x) ** 2 + (p.z - z) ** 2 < 38 * 38)) continue
      const roof = 4 + rand() * 11
      const width = 17 + rand() * 19
      const at = (u: number, v: number, y = yard): V => [x + u * width * 0.5, y, z + 10.5 * v]
      b.quad(at(-1, 1, roof), at(1, 1, roof), at(1, -1, roof), at(-1, -1, roof), iron)
      const unit = { x, z, roof }
      works[i] = unit
      depots.push(unit)
      if (!clear(t, x, z, 164)) {
        const neighbour = works[i - 18] ?? (i % 18 ? works[i - 1] : undefined)
        if (neighbour && clear(t, (x + neighbour.x) / 2, (z + neighbour.z) / 2, 51))
          supplyMain(b, unit, neighbour, lighting)
      }
      const pair = rand() > 0.37
      for (const d of [-1, 1]) {
        workshop(b, at(-1, d), at(1, d), roof)
        workshop(b, at(d, -1), at(d, 1), roof)
        if (pair || d === 1) {
          const h = roof + 6 + rand() ** 2 * (pair ? 33 : 19)
          const r = pair ? Math.min(width * 0.212, 2.23 + rand() * 3.39) : 8.13
          const cx = x + (pair ? d * width * 0.25 : 0)
          const point = (a: number, y: number, radius: number): V => [
            cx + radius * Math.cos(a),
            y,
            z + radius * Math.sin(a),
          ]
          b.grid(8, 1, (u, v) => point(TAU * u, h + (roof - h) * v, r), [0x767675, 65], [0, 0, 48, h - roof])
          b.grid(8, 1, (u, v) => point(TAU * u, h - 0.53 + v * 0.24, r + 0.14), rail)
          for (const a of [0, Math.PI / 2, Math.PI, 1.5 * Math.PI]) {
            const fixture = (w: number, y: number) => point(a + w / r, h - 3.2 + y, r + 0.15)
            b.quad(fixture(-0.61, 0), fixture(0.61, 0), fixture(0.61, 0.39), fixture(-0.61, 0.39), sodium)
          }
          const light = rand() > 0.6 ? beacon : sodium
          for (let j = 0; j < 8; j++) {
            const a = (TAU * j) / 8
            b.tri(point(a, h, r), point(a + TAU / 8, h, r), point(0, h + 0.61, 0), steel)
          }
          for (const a of [0, Math.PI / 2])
            b.quad(
              point(a, h + 0.51, -0.33),
              point(a, h + 0.51, 0.33),
              point(a, h + 1.21, 0.33),
              point(a, h + 1.21, -0.33),
              light
            )
        }
      }
    }
    city.batch(b)
  }
  return depots
}

// Low compressor sheds take up the open ground between the towers and
// the tank farm. Each shed feeds a real neighbour on the same side of
// the road, so the supply runs cannot become extra gates over the track.
function compressorShed(b: Batch, p: Works, depots: Works[], lighting: PlantLighting) {
  const { x, z, roof } = p
  const at = (u: number, d: number, y = yard): V => [x + u, y, z + d]
  for (const k of [-1, 1]) {
    workshop(b, at(-13, k * 7), at(13, k * 7), roof)
    workshop(b, at(k * 13, -7), at(k * 13, 7), roof)
    b.tube(at(-10, k * 3.2, roof + 1.97), at(10, k * 3.2, roof + 1.97), 1.54, steel, 8)
    for (const u of [-7, 7]) {
      b.box(...at(u, k * 3.2, roof + 0.48), 1.1, 0.96, 2.96, iron)
      b.box(...at(u, k * 6.6, roof + 0.98), 0.19, 2.23, 0.19, steel)
      const lamp = at(u, k * 6.6, roof + 2.27)
      b.box(...lamp, 0.97, 0.41, 0.59, sodium)
      lighting.lamps.push(lamp)
    }
  }
  b.box(x, roof, z, 26.8, 0.42, 14.8, steel)
  const distance = (q: Works) => (q.x - x) ** 2 + (q.z - z) ** 2
  const neighbour = depots.reduce((a, c) => (distance(a) < distance(c) ? a : c))
  if (distance(neighbour) < 85 ** 2) supplyMain(b, p, neighbour, lighting)
  depots.push(p)
}

export function buildPlants(
  city: Pick<City, 'batch'>,
  t: Track,
  clear: Clear,
  attach?: AttachFixture,
  detail?: PlantDetail[]
) {
  const lighting: PlantLighting = { vents: [], lamps: [], beacons: [] }
  const rand = randomSource(1612)
  const ground = new Batch()
  ground.quad([-1500, yard, 1500], [1500, yard, 1500], [1500, yard, -1500], [-1500, yard, -1500], [0x505865, 64])
  city.batch(ground)
  const plants: { x: number; z: number; r: number }[] = []
  const previous: (RoadPoint | undefined)[] = []
  // Keep secondary detail in the same local draw as its plant.
  const sectors = Array.from({ length: 12 }, () => new PlantBlock())
  const sector = (s: number) => sectors[Math.floor((s / t.length) * sectors.length)]
  const fits = (p: RoadPoint, r: number, gap = 6) =>
    clear(t, p.x, p.z, r + 9) && plants.every(q => (p.x - q.x) ** 2 + (p.z - q.z) ** 2 > (r + q.r + gap) ** 2)
  for (const [j, b] of sectors.entries()) {
    for (let i = 0; i < 11; i++) {
      const n = j * 11 + i,
        s = (n / 132) * t.length
      if (t.inTunnel(s) && t.inTunnel(s - 48) && t.inTunnel(s + 48)) continue
      const side = n % 2 === 0 ? -1 : 1
      const p = t.at(s, side * (32 + rand() * 29))
      const r = 5.21 + rand() * 5.12
      if (!fits(p, r)) continue
      plants.push({ x: p.x, z: p.z, r })
      const style = (n + j) % 4
      const h = 22 + rand() * 33
      if (style === 1) boilerHouse(b, p, side, r, h, lighting)
      else vessel(b, p, side, r, h, style === 0, lighting)
      const q = previous[n % 2]
      if (q) manifold(b, t, clear, p, q)
      previous[n % 2] = p
    }
  }
  // A closer rank of storage drums and columns beyond the service walkway.
  for (const [s, lateral, r, h, drum = true] of [
    [31, -31, 9, 41],
    [603, 32, 9, 38],
    [701, -34, 9.6, 35],
    [721, 30, 8.4, 29],
    [737, -44, 5.4, 19, false],
    [846, -30, 8, 43],
    [1262, -31, 8, 31],
    [1460, 31, 8, 46],
    [1567, -31.2, 9.1, 44],
    [1592, 33, 10, 42],
    [2111, 30, 8, 35],
    [2221, 32, 9, 41],
    [2401, -31, 8, 33],
    [2783, -31, 8, 38],
    [2972, 31, 9, 46],
    [3118, -31, 8, 42],
  ] as const) {
    const p = t.at(s, lateral)
    if (!fits(p, r, 3.7)) continue
    plants.push({ x: p.x, z: p.z, r })
    vessel(sector(s), p, Math.sign(lateral), r, h, drum, lighting, drum)
  }
  for (const [s, d] of [
    [2, -1],
    [631, -1],
    [699, 1],
    [733, -1],
    [773, -1],
    [862, 1],
    [1331, -1],
    [1497, 1],
    [1531, -1],
    [2165, -1],
    [2292, 1],
    [2376, 1],
    [2763, 1],
    [2905, 1],
    [2986, -1],
    [3151, -1],
  ]) {
    const p = t.at(s, d * 25.4)
    if (!clear(t, p.x, p.z, 10.7) || plants.some(q => (p.x - q.x) ** 2 + (p.z - q.z) ** 2 < (q.r + 11.7) ** 2))
      continue
    pumpHouse(sector(s), p, d, lighting)
  }
  const columns: RoadPoint[] = []
  for (const [s, d] of [
    [643, 1],
    [730, 1],
    [770, -1],
    [803, 1],
    [879, -1],
    [1375, 1],
    [1451, -1],
    [1512, -1],
    [1556, 1],
    [2110, -1],
    [2209, 1],
    [2317, -1],
    [2764, 1],
    [3018, -1],
    [3110, 1],
  ]) {
    for (const offset of [58, 76, 94, 112]) {
      const p = t.at(s, d * offset)
      if (!fits(p, 17, 4)) continue
      plants.push({ x: p.x, z: p.z, r: 17 })
      columns.push(p)
      fractionator(sector(s), p, d, lighting)
      break
    }
  }
  const depots = industrialHorizon(city, t, clear, columns, lighting)
  for (const [x, z, roof] of [
    [-5, -312, 6],
    [47, -298, 9],
    [54, -246, 5],
    [148, -299, 7],
    [207, -305, 11],
    [262, -289, 6],
    [15, -570, 12],
    [56, -565, 8],
    [119, -494, 12],
    [205, -477, 10],
    [273, -477, 7],
  ]) {
    if (!clear(t, x, z, 43) || depots.some(q => (x - q.x) ** 2 + (z - q.z) ** 2 < 33 ** 2)) continue
    if (plants.every(q => (x - q.x) ** 2 + (z - q.z) ** 2 > (q.r + 16) ** 2))
      compressorShed(sector(x + 740), { x, z, roof }, depots, lighting)
  }
  // Only the pipes and arches follow the deck when the refinery rolls away.
  // Keep the Dream batches local too. An all-course mesh would submit
  // every truss and pipe even if all but the first row were behind the eye.
  const fixtures = attach ? Array.from({ length: 6 }, () => new PlantBlock()) : sectors
  const deck = (s: number) => fixtures[Math.floor((s / t.length) * fixtures.length)]
  for (const s of [817.5, 1548.5, 2377.5]) pipeBridge(deck(s), t, s)
  for (const [s, side, h, count] of [
    [584, 1, 3.2, 7],
    [676, -1, 5.28, 8],
    [772, -1, 3.3, 7],
    [1284, 1, 4.6, 7],
    [1461, -1, 3.7, 10],
    [1511, 1, 3.3, 6],
    [2108, -1, 3.5, 7],
    [2271, 1, 5.1, 7],
    [2785, -1, 4.2, 7],
    [2964, 1, 3.5, 7],
    [3111, -1, 3.7, 7],
  ])
    pipeRack(deck(s), t, s, side, h, count)
  for (const [start, count, spacing] of serviceArches) {
    const b = deck(start)
    for (let i = 0; i < count; i++) serviceArch(b, t, start + spacing * i, i, spacing)
  }
  // Dream Race rotates the surroundings independently of the deck. A static
  // bounding sphere would no longer measure distance in camera space.
  for (const b of sectors) b.finish(city, attach ? undefined : detail)
  if (attach) for (const b of fixtures) if (b.count) attach(b.finish(city))
  return lighting
}
