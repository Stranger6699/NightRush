import { randomSource, TAU } from '../game/math'
import type { RoadPoint, Track } from '../game/track'
import { type City, billboard, dark, neon, offset, steel, tower } from './architecture'
import { Batch, type Surface, type V } from './mesh'
import { seaLevel } from './harbour'
import { waterline } from './waterline'
import { type AttachFixture, place, serviceArches, suspensionRings } from './trackside'
import { createMaterial } from './world'
import waterFrag from './shaders/water.frag?raw'

type Clear = (t: Track, x: number, z: number, r: number) => boolean

export function buildWater(city: City, t: Track) {
  const b = new Batch()
  const y = t.index === 1 ? seaLevel : -58
  if (t.index === 1) {
    const line = waterline(city.meshes, y, t.mapX, t.mapZ)
    city.world.water.uFoam.value = line.texture
    city.world.water.uFoamBounds.value.copy(line.bounds)
  }
  const p = (dx: number, dz: number): V => [t.mapX + dx, y, t.mapZ + dz]
  b.quad(p(-2500, 2500), p(2500, 2500), p(2500, -2500), p(-2500, -2500), 0xffffff)
  const water = b.mesh(createMaterial(city.world, waterFrag, city.world.water))
  city.world.road.add(water)
  return water
}

export { buildBay } from './harbour'

const yard = -8.8

function refinery(b: Batch, p: RoadPoint, side: number, r: number, h: number, style: number, vents: V[]) {
  // Local +Z is the service side facing the road.
  const yaw = p.yaw + side * Math.PI * 0.5
  const pt = (x: number, y: number, z = 0) => offset(p.x, 0, p.z, yaw, x, y, z)
  const accent = side < 0 ? 0xff5237 : 0x36eed1
  const warm = neon(0xffc490, 1.36)
  const metal = [0x565063, 0x55474a, 0x354453, 0x655c64][style]
  const ring = (y: number, radius: number, height: number, color: Surface, caps = false) =>
    b.tube(pt(0, y), pt(0, y + height), radius, color, 14, radius, caps)
  b.box(...pt(0, yard + 0.21), r * 2.74, 0.42, r * 2.74, steel, yaw)
  if (style === 1) {
    const roof = r + 5.4
    // Put clerestory windows above the pipe feeds, leaving a solid
    // machinery floor beneath the twin exhaust stacks.
    b.box(...pt(0, (yard + roof) * 0.5), 2.12 * r, roof - yard, 1.65 * r, [0x685762, 6], yaw)
    b.box(...pt(0, roof), 2.23 * r, 0.61, 1.76 * r, steel, yaw)
    const seed = Math.floor(h * 3)
    for (const d of [-1, 1]) {
      const pane = (x: number, y: number) => pt(x * r, roof + y, d * r * 0.829)
      b.quad(
        pane(-1, -4.57),
        pane(1, -4.57),
        pane(1, -0.93),
        pane(-1, -0.93),
        [0x53606a, 1],
        [0, seed, 9, seed + 1]
      )
      for (let i = -2; i <= 2; i++) {
        const x = r * i * 0.508
        b.box(...pt(x, (yard + roof) * 0.5, d * r * 0.842), 0.37, roof - yard, 0.48, steel, yaw)
      }
      const x = r * 0.5 * d,
        top = roof + h * (d < 0 ? 1.22 : 0.91)
      const stack = (y: number) => pt(x, y)
      const width = (y: number) => r * (0.185 + (0.135 * (top - y)) / (top - roof))
      b.tube(stack(roof), stack(top), width(roof), 0x99807a, 10, width(top), false)
      for (let i = 0; i < 3; i++) {
        const low = top - i * 5 - 2.3
        b.tube(stack(low), stack(low + 2.3), width(low) + 0.03, 0xb74736, 10, width(low + 2.3) + 0.03, false)
      }
      b.tube(stack(top - 0.45), stack(top), r * 0.228, steel, 10)
      b.tube(stack(top - 0.09), stack(top + 0.37), r * 0.21, neon(0xff873e, 1.68), 10)
      vents.push(stack(top + 0.37))
      b.box(...pt(x, roof + 1.4), r, 2.8, r, steel, yaw)
    }
    b.box(...pt(0, roof, r * 0.889), r * 2.16, 0.18, 0.18, neon(accent, 1.19), yaw)
    const sill = yard + 0.42
    b.box(...pt(0, (4.02 + sill) / 2, r * 0.862), r * 0.72, 4.02 - sill, 0.83, dark, yaw)
    b.box(...pt(0, (3.78 + sill) / 2, r * 0.862 + 0.46), r * 0.62, 3.78 - sill, 0.18, [0x63535f, 6], yaw)
    b.box(...pt(0, 4.13, r * 0.862 + 0.39), r * 0.68, 0.23, 0.71, warm, yaw)
    return
  }
  const drum = style === 0
  const top = drum ? h * 0.45 : h
  const radius = drum ? r : r * 0.76
  b.tube(pt(0, yard), pt(0, top), radius, metal, 14, radius, false)
  b.tube(pt(0, top), pt(0, top + 2), radius, steel, 14, 0.29 * radius)
  b.tube(pt(0, top + 1.97), pt(0, top + 3.23), 0.28 * radius, metal, 8)
  b.box(...pt(0, top + 3.6), 0.47, 0.74, 0.47, [0xff4835, 9, 2.1])
  // Access decks with outer handrails, pipe risers and a return into
  // the tank, including the risers that come up from below the flyover.
  for (let level = top - 0.43; level > 1; level -= drum ? 31 : 14) {
    ring(level, radius + 0.83, 0.34, steel, true)
    ring(level + 1.42, radius + 0.79, 0.097, 0xbba894)
    ring(level - 0.18, radius + 0.54, 0.19, neon(accent, 1.22))
    for (let n = 0; n < 7; n++) {
      const a = (n * TAU) / 7
      const post = (y: number, x: number): V => [
        p.x + (radius + 0.79) * Math.cos(a) - x * Math.sin(a),
        level + y,
        p.z + (radius + 0.79) * Math.sin(a) + x * Math.cos(a),
      ]
      b.quad(post(0, -0.074), post(1.46, -0.074), post(1.46, 0.074), post(0, 0.074), steel)
      if (n % 3 === 0) b.quad(post(1.33, -0.37), post(1.66, -0.37), post(1.66, 0.37), post(1.33, 0.37), warm)
    }
  }
  for (const d of [-1, 1]) {
    const x = d * radius * 0.58
    const h0 = top * (d < 0 ? 0.68 : 0.82)
    const color = d === 1 ? 0x9e6551 : 0x617c8a
    b.tube(pt(x, yard, radius + 0.76), pt(x, h0, radius + 0.76), 0.44, color, 7, 0.44, false)
    b.tube(pt(x, h0, radius + 0.76), pt(x, h0, radius * 0.69), 0.44, color, 7)
    b.box(...pt(x, h0 - 1, radius + 0.77), 1.05, 0.27, 1.05, steel, yaw)
  }
  if (drum) {
    ring(top * 0.33, radius + 0.02, 0.28, 0xb86439)
    const sill = yard + 3.52
    b.box(...pt(0, (4.55 + sill) / 2, radius + 0.05), 3.7, 4.55 - sill, 0.74, [0x373143, 6], yaw)
    b.box(...pt(0, 4.63, radius + 0.58), 3.99, 0.21, 0.65, warm, yaw)
  } else if (style === 3) {
    billboard(b, ...pt(0, top * 0.51, radius + 0.34), radius * 1.1, radius * 0.54, yaw, 14, 0.96)
  }
  b.box(...pt(0, yard + 1.56, radius + 0.92), 4.46, 3.12, 2.82, 0x514557, yaw)
  b.box(...pt(0, yard + 2.19, radius + 2.36), 3.97, 0.91, 0.13, neon(0xffce85, 0.86), yaw)
  b.box(...pt(0, yard + 3.32, radius + 0.92), 4.87, 0.41, 3.17, steel, yaw)
}

function manifold(b: Batch, t: Track, clear: Clear, p: RoadPoint, q: RoadPoint) {
  const dx = q.x - p.x,
    dz = q.z - p.z
  const length = Math.hypot(dx, dz)
  if (length > 86) return
  for (let i = 1; i < 10; i++) if (!clear(t, p.x + (dx * i) / 10, p.z + (dz * i) / 10, 10)) return
  const point = (k: number, y: number): V => [p.x + dx * k, y, p.z + dz * k]
  b.beam(point(0, 3), point(1, 3), 1.62, 0.49, steel)
  b.tube(point(0, 3.84), point(1, 3.84), 0.61, 0x99503c, 8, 0.61, false)
  b.tube(point(0, 5.04), point(1, 5.04), 0.39, 0x688181, 7, 0.39, false)
  for (const f of [0.25, 0.5, 0.75]) {
    b.beam(point(f, yard), point(f, 3), 0.59, 0.58, steel)
    b.box(...point(f, 4.39), 2.02, 2.52, 0.63, steel, Math.atan2(dx, -dz))
    b.box(...point(f, 5.73), 2.24, 0.21, 0.75, neon(0xffb467, 1.27), Math.atan2(dx, -dz))
  }
}

// Connect several open-air stretches with paired supply lines. The
// supports follow the centreline even on the tight return bends.
function pipeRack(b: Batch, t: Track, start: number, side: number) {
  const station = (s: number, dx: number, y: number): V => {
    const p = t.at(s, (t.half + 6.92 + dx) * side)
    return [p.x, y, p.z]
  }
  const count = 7
  for (let j = 0; j <= count; j++) {
    const s = start + j * 11
    const p = t.at(s, side * (t.half + 6.92))
    b.box(p.x, (yard + 1.3) * 0.5, p.z, 0.43, 1.3 - yard, 0.46, steel, p.yaw)
    b.box(p.x, 1.23, p.z, 2.93, 0.26, 0.48, 0x7e5a56, p.yaw)
    for (const d of [-1, 1]) {
      const pt = (x: number, y: number) => station(x, d * 0.65, y)
      const color = d === 1 ? 0xb07a54 : 0x617c92
      if (j < count) b.tube(pt(s, 1.86), pt(s + 11, 1.86), 0.49, color, 8, 0.49, false)
      if (!j || j === count) b.tube(pt(s, 1.86), pt(s, yard), 0.49, color, 8)
      b.tube(pt(s - 0.3, 1.86), pt(s + 0.3, 1.86), 0.58, steel, 8, 0.58, false)
    }
    b.box(p.x, 2.47, p.z, 2.38, 0.09, 0.21, neon(side < 0 ? 0xff8b49 : 0x7ffcee, 1.19), p.yaw)
  }
}

function serviceArch(b: Batch, t: Track, s: number, i: number, spacing: number) {
  const p = t.at(s)
  const col = i % 2 === 1 ? 0xff5a36 : 0x27ffd5
  b.box(p.x, p.y + 14.09, p.z, 0.91, 0.75, 1.25, steel, p.yaw)
  for (const d of [-1, 1]) {
    const point = (x: number, y: number) => offset(p.x, p.y, p.z, p.yaw, x * d, y, 0)
    const edge = t.half + 2.44
    b.box(...point(edge, yard * 0.5), 1.29, -yard + 0.64, 1.61, steel, p.yaw)
    b.box(...point(edge, 0.75), 1.66, 1.71, 1.78, 0x765552, p.yaw)
    b.beam(point(edge, 0.34), point(t.half - 0.84, 11.9), 1.16, 0.85, steel)
    b.beam(point(edge - 0.47, 0.63), point(t.half - 1.32, 11.82), 0.48, 0.19, neon(col, 1.41))
    b.beam(point(t.half - 0.84, 11.9), point(0, 14.1), 1.14, 0.68, 0x725155)
    b.beam(point(t.half - 1.35, 11.61), point(0, 13.74), 0.53, 0.21, neon(col, 1.29))
    b.beam(point(t.half - 0.43, 10.38), point(t.half - 3.26, 12.31), 0.61, 0.39, steel)
    if (i > 0) {
      const q = t.at(s - spacing, d * 4.63)
      b.tube(point(4.63, 13.56), [q.x, 13.56, q.z], 0.31, 0x85534a, 8)
    }
  }
}

export function buildPlants(city: City, t: Track, clear: Clear, attach?: AttachFixture) {
  const vents: V[] = []
  const rand = randomSource(1612)
  const ground = new Batch()
  ground.quad([-1500, yard, 1500], [1500, yard, 1500], [1500, yard, -1500], [-1500, yard, -1500], 0x1a202b)
  city.batch(ground)
  const plants: { x: number; z: number; r: number }[] = []
  const previous: (RoadPoint | undefined)[] = []
  // The racks and arches share the nearest factory draw, keeping their
  // bounds local without a separate draw call for each utility line.
  const sectors = Array.from({ length: 12 }, () => new Batch())
  for (const [j, b] of sectors.entries()) {
    for (let i = 0; i < 11; i++) {
      const n = j * 11 + i,
        s = (n / 132) * t.length
      if (t.inTunnel(s) && t.inTunnel(s - 48) && t.inTunnel(s + 48)) continue
      const side = n % 2 === 0 ? -1 : 1
      const p = t.at(s, side * (32 + rand() * 29))
      const r = 5.21 + rand() * 5.12
      if (!clear(t, p.x, p.z, r + 9) || plants.some(q => (p.x - q.x) ** 2 + (p.z - q.z) ** 2 < (r + q.r + 6) ** 2))
        continue
      plants.push({ x: p.x, z: p.z, r })
      refinery(b, p, side, r, 22 + rand() * 33, (n + j) % 4, vents)
      const q = previous[n % 2]
      if (q) manifold(b, t, clear, p, q)
      previous[n % 2] = p
    }
  }
  // Only the pipes and arches follow the deck when the refinery rolls away.
  // Keep the existing sector batches intact for ordinary races.
  const fixtures = attach ? new Batch() : undefined
  for (const [f, side] of [
    [0.183, 1],
    [0.24, -1],
    [0.402, 1],
    [0.457, -1],
    [0.66, -1],
    [0.711, 1],
    [0.872, -1],
    [0.928, 1],
    [0.974, -1],
  ]) {
    pipeRack(fixtures ?? sectors[Math.floor(f * sectors.length)], t, f * t.length, side)
  }
  // Stations in metres leave a gap for each tunnel mouth and lamp post.
  for (const [start, count, spacing] of serviceArches) {
    const b = fixtures ?? sectors[Math.floor((start / t.length) * sectors.length)]
    for (let i = 0; i < count; i++) serviceArch(b, t, start + spacing * i, i, spacing)
  }
  for (const b of sectors) city.batch(b)
  if (fixtures) attach?.(city.batch(fixtures))
  return vents
}

function observationDeck(b: Batch, p: RoadPoint, roof: number, color: number, seed: number) {
  const center = (h: number): V => [p.x, roof + h, p.z]
  const viewing = (a: number, h: number, r: number): V => [p.x + r * Math.cos(a), roof + h, p.z + r * Math.sin(a)]
  b.tube(center(-0.41), center(1.69), 10.1, 0x4b465d, 20, 15.63)
  b.tube(center(1.51), center(1.94), 15.72, neon(color, 1.19), 20, 15.72, false)
  // A glazed observation floor, supported by the flared skirt below it.
  for (let i = 0; i < 20; i++) {
    const a = (i * TAU) / 20,
      c = ((i + 1) * TAU) / 20
    b.quad(
      viewing(a, 1.91, 15.37),
      viewing(c, 1.91, 15.37),
      viewing(c, 5.2, 14.12),
      viewing(a, 5.2, 14.12),
      [0x50446e, 1],
      [i * 3, seed, i * 3 + 3, seed + 1]
    )
  }
  b.tube(center(5.19), center(5.93), 14.65, steel, 20, 13.81)
  b.tube(center(5.9), center(11.39), 5.73, 0x8e84a2, 10, 2.51)
  b.tube(center(11.36), center(28), 0.63, 0xa28fae, 6, 0.23, false)
  b.box(...center(28.46), 0.59, 0.96, 0.59, [0xff4331, 9, 1.83])
}

function skyTower(b: Batch, p: RoadPoint, side: number, n: number, roof: number, width: number) {
  const yaw = p.yaw + side * 1.24
  const color = n % 3 ? 0xc388f8 : 0x7dfce7
  const pt = (x: number, y: number, z: number) => offset(p.x, roof, p.z, yaw, x, y, z)
  const style = (n + Math.floor(n / 8)) % 4
  const seed = 2879 + n * 17
  tower(b, p.x, -85, p.z, width, roof + 85, width, yaw, [0x504b68, 0x423e5b, 0x41436a, 0x343e5e][style], seed, 0)
  if (style === 0 || style === 3) {
    observationDeck(b, p, roof, color, n + 5)
  } else {
    const crown = width * 0.74
    b.box(...pt(0, 0.41, 0), width + 0.85, 0.85, width + 0.85, steel, yaw)
    tower(b, p.x, roof + 0.82, p.z, crown, 9.2, crown, yaw, 0x484061, seed + 101, 0)
    b.box(...pt(0, 10.11, 0), crown + 0.34, 0.29, crown + 0.34, neon(color, 1.12), yaw)
    for (const d of [-1, 1]) {
      const x = d * (width * 0.5 - 0.33),
        z = width * 0.5 - 0.62
      b.box(...pt(x, -4.15, z), 0.82, 39, 2.22, 0x4c445e, yaw)
      b.box(...pt(x, -4.15, z + 1.126), 0.24, 39, 0.075, neon(color, 1.23), yaw)
      b.box(...pt(x, 15.66, z), 0.45, 0.65, 0.48, [0xff6e60, 9, 1.67], yaw)
    }
  }
  if (n % 3 === 1) {
    const w = width * 0.69
    billboard(b, ...pt(0, -w - 7, width * 0.5 + 0.38), w, w * 2, yaw, n % 2 === 0 ? -4 : -1, 0.92)
  }
}

function skywalk(b: Batch, p: RoadPoint, q: RoadPoint, y: number) {
  const length = Math.hypot(q.x - p.x, q.z - p.z)
  if (length < 37 || length > 126) return
  const yaw = Math.atan2(q.z - p.z, q.x - p.x)
  const x = (q.x + p.x) * 0.5,
    z = (q.z + p.z) * 0.5
  b.box(x, y, z, length, 0.73, 4.83, steel, yaw)
  tower(b, x, y + 0.33, z, length, 3.65, 4.31, yaw, 0x403b5c, 561, 0)
  b.box(x, y + 4.19, z, length, 0.44, 4.72, steel, yaw)
  for (const d of [-1, 1]) {
    const pt = (u: number, h: number) => offset(x, y, z, yaw, u, h, d * 2.22)
    b.box(...pt(0, 3.86), length, 0.13, 0.16, neon(0xa7fbff, 1.09), yaw)
    const count = Math.ceil(length / 7)
    for (let i = 0; i < count; i++) {
      const x0 = length * (i / count - 0.5)
      b.beam(pt(x0, i % 2 ? 0.27 : 3.97), pt(x0 + length / count, i % 2 ? 3.97 : 0.27), 0.23, 0.34, steel)
    }
  }
}

function ringSpan(b: Batch, t: Track, start: number, count: number, spacing: number) {
  let last: V[] = []
  for (let i = 0; i < count; i++) {
    const p = t.at(start + spacing * i)
    const radius = 14.48 - 1.41 * Math.sin((i * Math.PI) / 4)
    const color = i % 2 ? 0xff9ae9 : 0x86fff6
    const pt = (a: number, r: number, z: number) =>
      place(p, (radius + r) * Math.cos(a), 1.2 + (radius + r) * Math.sin(a), z + Math.cos(a) * 2.23)
    const band = (r0: number, z0: number, r1: number, z1: number, surface: Surface) =>
      b.grid(48, 1, (u, v) => pt(u * TAU, r0 + (r1 - r0) * v, z0 + (z1 - z0) * v), surface)
    // An angled box section with an inset light. Its curved faces share
    // vertices, avoiding the end caps and gaps between individual beams.
    band(0.51, -0.52, 0.51, 0.51, steel)
    band(0.51, 0.51, -0.16, 0.51, 0x746c81)
    band(-0.16, 0.51, -0.42, 0.51, neon(color, 1.38))
    band(-0.42, 0.51, -0.49, 0.33, steel)
    band(-0.49, 0.33, -0.49, -0.37, neon(color, 0.81))
    band(-0.49, -0.37, -0.48, -0.52, dark)
    band(-0.48, -0.52, 0.51, -0.52, steel)
    for (let k = 0; k < 12; k++) {
      const a = (k * TAU) / 12
      b.quad(
        pt(a - 0.018, -0.42, 0.55),
        pt(a + 0.018, -0.42, 0.55),
        pt(a + 0.018, 0.51, 0.55),
        pt(a - 0.018, 0.51, 0.55),
        dark
      )
      b.quad(
        pt(a - 0.012, -0.28, 0.57),
        pt(a + 0.012, -0.28, 0.57),
        pt(a + 0.012, 0.32, 0.57),
        pt(a - 0.012, 0.32, 0.57),
        neon(0xffd49a, 1.25)
      )
    }
    for (const d of [-1, 1]) {
      const a = d === 1 ? 0 : Math.PI
      const foot = place(p, d * (t.half - 0.33), -1.19, d * 2.04)
      b.beam(foot, pt(a - d * 0.17, 0, 0), 1.48, 0.84, 0x57576e)
      b.beam(foot, pt(a - d * 0.45, 0, 0), 0.92, 0.41, steel)
    }
    const anchors = [Math.PI * 0.32, Math.PI * 0.68].map(a => pt(a, 0, 0))
    if (i) for (const k of [0, 1]) b.beam(last[k], anchors[k], 0.18, 0.19, steel)
    last = anchors
  }
}

export function buildSky(city: City, t: Track, clear: Clear, attach?: AttachFixture) {
  const rand = randomSource(47953)
  const sites: RoadPoint[] = []
  const previous: { p: RoadPoint; roof: number }[] = []
  for (let j = 0; j < 12; j++) {
    const b = new Batch()
    for (let i = 0; i < 8; i++) {
      const n = j * 8 + i,
        side = n % 2 ? 1 : -1
      const p = t.at((n * t.length) / 96, side * (36 + rand() * 28))
      if (!clear(t, p.x, p.z, 22) || sites.some(q => (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < 35 * 35)) continue
      sites.push(p)
      const roof = p.y + 11 + rand() ** 1.3 * 116
      skyTower(b, p, side, n, roof, 13 + rand() * 6)
      const prev = previous[n % 2]
      // Higher than both the tallest crest and the crown of any ring.
      if (prev && Math.min(roof, prev.roof) > 74 && n % 3 === 0) skywalk(b, p, prev.p, 54)
      previous[n % 2] = { p, roof }
    }
    city.batch(b)
  }
  // Start and pitch in metres, set between pier heads, signs and lamps.
  for (const [start, count, spacing] of suspensionRings) {
    const b = new Batch()
    ringSpan(b, t, start, count, spacing)
    const rings = city.batch(b)
    attach?.(rings)
  }
}
