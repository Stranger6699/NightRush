import { type Mesh } from 'three'
import { type RoadPoint, type Track } from '../game/track'
import { angleDiff, randomSource } from '../game/math'
import { billboard, City, dark, neon, offset, panel, steel, tower, wall } from './architecture'
import { Batch, fromHex, type Surface, type V } from './mesh'
import { buildBay, buildSky, buildPlants, buildWater } from './districts'
import { StreetScene } from './streets'

export const place = (p: RoadPoint, lateral: number, h: number, back = 0): V => [
  p.x + p.rx * lateral - p.rz * back,
  p.y + h,
  p.z + p.rz * lateral + p.rx * back,
]
const railColor = 0x222941
const reflector = 0xffd88b
const lamps = [0x91d9ff, 0xffcb86, 0xff5f42, 0xe2ceff]

function fence(b: Batch, t: Track, i: number, side: number, primary: number, secondary: number) {
  const j = (i + 1) % t.count,
    p = t.nodes[i],
    q = t.nodes[j]
  const half = t.half,
    s = i * t.step
  const covered = t.inTunnel(s + t.step * 0.5)
  const accent = side < 0 ? primary : secondary
  const a = (dx: number, y: number) => place(p, side * (half + dx), y)
  const c = (dx: number, y: number) => place(q, side * (half + dx), y)
  const ribbon = (dx: number, y0: number, x1: number, y1: number, surface: Surface, uv = 1) =>
    b.quad(a(dx, y0), c(dx, y0), c(x1, y1), a(x1, y1), surface, [0, 0, uv, 1])
  ribbon(0.01, -0.57, 0.01, 0.045, 0x141d33)
  ribbon(0.01, 0.045, 0.265, 0.55, [0x4a5272, 10])
  ribbon(0.265, 0.55, 0.265, 0.842, railColor)
  ribbon(0.265, 0.842, 0.887, 0.842, steel)
  ribbon(0.26, 0.597, 0.26, 0.717, neon(accent, i % 9 === 8 ? 0.36 : 1.35))
  ribbon(-0.07, 0.041, 0.015, 0.035, neon(accent, 0.93))
  ribbon(0.65, 0.99, 0.65, 1.085, wall)
  if (i % 2 === 0) {
    b.box(...a(0.635, 0.961), 0.116, 0.39, 0.124, steel, p.yaw)
    b.box(...a(0.569, 1.026), 0.03, 0.074, 0.28, neon(reflector), p.yaw)
  }
  const bend = angleDiff(t.node(s - 18).yaw, t.node(s + 29).yaw)
  if (Math.abs(bend) > 0.27 && Math.sign(bend) !== side) {
    // Arrow tips point into the corner no matter which side is visible.
    const start = -s / 2.7
    b.quad(
      a(0.54, 1.081),
      c(0.54, 1.081),
      c(0.54, 2.44),
      a(0.54, 2.44),
      [0xffe645, 5, 1.25],
      [start, 0, start - t.step / 2.7, 1]
    )
    ribbon(0.53, 2.44, 0.53, 2.504, neon(0xff8539, 1.33))
  } else if (i % 12 < 6 && !covered && t.index !== 1) {
    // Physical rails alias less under multisampling than a cutout grid.
    ribbon(0.686, 1.42, 0.686, 1.459, steel)
    ribbon(0.686, 1.788, 0.686, 1.837, steel)
    ribbon(0.656, 1.794, 0.656, 1.809, neon(accent, 0.64))
    for (const node of [p, q])
      b.box(...place(node, side * (half + 0.67), 1.464), 0.067, 0.78, 0.062, railColor, node.yaw)
  }
  if (i % 13 === 0) b.box(...a(0.581, 1.13), 0.14, 0.31, 0.156, neon(accent, 1.91), p.yaw)
}

function lightPole(b: Batch, p: RoadPoint, half: number, side: number, style: number, color: number) {
  const x = side * (half + 0.99)
  const h = [8.3, 9.34, 7.28, 8.95][style]
  const pt = (dx: number, y: number, z = 0) => place(p, x - side * dx, y, z)
  b.box(...pt(0, 1.04), 0.59, 2.36, 0.51, steel, p.yaw)
  b.box(...pt(0, h * 0.5), 0.19, h, 0.214, wall, p.yaw)
  b.beam(pt(0, h - 0.71), pt(1.21, h), 0.227, 0.194, steel)
  b.beam(pt(1.21, h), pt(3.32, h), 0.47, 0.151, wall)
  b.box(...pt(2.31, h - 0.102), 1.953, 0.095, 0.4, neon(lamps[style], 2.54), p.yaw)
  b.box(...pt(0, h * 0.5, 0.114), 0.057, h * 0.781, 0.05, neon(color, 0.95), p.yaw)
  b.box(...pt(0, 2.5), 0.31, 0.092, 0.354, 0x818799, p.yaw)
}

function tubeSection(b: Batch, t: Track, i: number, accent: number, secondary: number) {
  const a = t.nodes[i],
    b1 = t.nodes[(i + 1) % t.count]
  const half = t.half + 1.53
  const ribbon = (x0: number, y0: number, x1: number, y1: number, surface: Surface) => {
    b.quad(place(a, x0, y0), place(b1, x0, y0), place(b1, x1, y1), place(a, x1, y1), surface)
  }
  const color = t.index === 0 ? secondary : accent
  const lit = i % 5 === 0
  for (const d of [-1, 1]) {
    ribbon(d * half, -0.3, d * half, 5.58, [0x363344, 6])
    ribbon(d * half, 5.58, d * (half - 3.27), 8.71, lit ? neon(color, 1.13) : 0x373547)
    ribbon(d * (half - 0.04), 2.564, d * (half - 0.04), 2.823, neon(color, 1.34))
    ribbon(d * (half - 0.044), 3.064, d * (half - 0.044), 3.15, neon(secondary, 1.48))
    ribbon(d * (half - 0.04), 4.94, d * (half - 0.04), 5.31, steel)
    ribbon(d * (half - 3.26), 8.71, 0, 8.72, lit ? 0x383040 : 0x141520)
    ribbon(d * (half - 3.4), 8.639, d * (half - 3.68), 8.639, neon(0xace6ff, lit ? 0.35 : 1.66))
    for (const f of [1.6, 3.5, 5.4]) ribbon(d * f, 8.74 - 0.09, d * (f + 0.49), 8.65, wall)
    if (lit) {
      b.box(...place(a, d * (half - 0.19), 2.86), 0.49, 5.82, 0.51, wall, a.yaw)
      b.box(...place(a, d * (half - 0.449), 3.24), 0.095, 4.52, 0.41, neon(color, 1.59), a.yaw)
      b.box(...place(a, d * 4.18, 8.41), 8.46, 0.32, 0.41, steel, a.yaw)
      b.box(...place(a, d * 4.18, 8.24), 4.92, 0.094, 0.23, neon(color, 1.5), a.yaw)
    }
    if (i % 19 === 0)
      billboard(b, ...place(a, d * (half - 0.29), 4.15), 6.61, 1.59, a.yaw + d * Math.PI * 0.5, 14, 1.14)
  }
}

function gate(b: Batch, t: Track, s: number, id: number, accent: number) {
  const p = t.at(s),
    w = t.half
  const y = 7.08
  const box = (x: number, h: number, z: number, width: number, height: number, depth: number, surface: Surface) =>
    b.box(...place(p, x, h, z), width, height, depth, surface, p.yaw)
  const isStart = id === 0
  for (const d of [-1, 1]) {
    const outer = (w + 0.25) * d
    box(outer, y * 0.5, 0, 0.852, y, 1.047, steel)
    box(outer, y * 0.5, 0.56, 0.272, y, 0.126, neon(accent, 1.56))
    box(outer, y * 0.5, -0.58, 0.454, y, 0.126, neon(accent, 0.92))
    b.beam(place(p, outer, 4.48), place(p, outer - d * 3.34, y), 0.537, 0.418, wall)
    b.beam(place(p, outer, 4.18, 0.356), place(p, outer - d * 3.67, y, 0.356), 0.155, 0.13, neon(accent, 1.37))
    box((w - 2.28) * d, y, 0, 5.22, 1.44, 0.772, dark)
    for (let i = 0; i < 9; i++)
      b.beam(
        place(p, (w - 1.4 - i * 0.49) * d, y + 0.53, 0.44),
        place(p, (w - 1.9 - i * 0.49) * d, y - 0.57, 0.44),
        0.108,
        0.179,
        neon(accent, 1.11)
      )
  }
  box(0, y, 0, w * 2.21, 1.365, 0.677, wall)
  box(0, y + 0.832, 0, w * 2.15, 0.105, 0.878, neon(0xebffff, 1.54))
  box(0, y - 0.732, 0, w * 2.125, 0.076, 0.776, neon(accent, 1.84))
  if (isStart) {
    billboard(b, ...place(p, 0, y, 0.59), 8.31, 1.88, p.yaw, 12, 1.13)
    for (const d of [-1, 1])
      for (let i = 0; i < 6; i++)
        for (let j = 0; j < 3; j++) {
          box(
            d * (4.44 + i * 0.46),
            y - 0.43 + 0.43 * j,
            0.455,
            0.465,
            0.441,
            0.094,
            (i + j) % 2 ? neon(0xc7dfff, 1) : dark
          )
        }
  } else {
    const label = id === 1 ? [19, 16, 14, 18][t.index] : 13
    billboard(b, ...place(p, 0, y, 0.547), 6.71, 1.498, p.yaw, label, 1.12)
  }
}

function overhead(b: Batch, t: Track, s: number, color: number, wide = false) {
  const p = t.at(s),
    w = t.half
  const h = 10 + (wide ? 1.3 : 0)
  const r = p.yaw + (wide ? 0.28 : -0.139)
  const pt = (x: number, y: number, z = 0) => offset(p.x, p.y, p.z, r, x, y, z)
  b.box(...pt(0, h), w * 5.4, 1.2, wide ? 10 : 4.7, railColor, r)
  for (const d of [-1, 1]) {
    const edge = wide ? 5 : 2.35
    b.box(...pt(0, h + 0.79, d * edge), w * 5.42, 0.45, 0.244, steel, r)
    b.box(...pt(0, h + 0.51, d * (edge + 0.179)), w * 5.42, 0.156, 0.081, neon(color, 1.68), r)
    b.box(...pt(0, h - 0.69, d * (edge - 0.23)), w * 5.4, 0.113, 0.185, neon(0xc7f1ff, 1.5), r)
    b.box(...pt(d * (w + 4.24), h * 0.5), 1.87, h, 3.12, wall, r)
    for (let i = 0; i < 8; i++) {
      const x = (i + 0.25) * 2.14 * d
      b.beam(pt(x, h + 1.13, edge), pt(x + 1.23, h + 2.41, edge), 0.12, 0.133, wall)
    }
    b.box(...pt(0, h + 2.36, d * edge), w * 5.37, 0.13, 0.19, steel, r)
  }
  return { origin: pt(0, h + 0.6), yaw: r }
}

function clearance(t: Track, x: number, z: number, r: number) {
  const cutoff = (r + t.half + 1.5) ** 2
  for (let i = 0; i < t.count; i += 4) {
    const p = t.nodes[i]
    if ((x - p.x) ** 2 + (z - p.z) ** 2 < cutoff) return false
  }
  return true
}

function streets(b: Batch, t: Track, s: number, d: number, j: number, rand: () => number) {
  const p = t.at(s),
    theme = t.index
  const w = 13 + rand() * 15,
    depth = 12 + rand() * 12
  const dist = t.half + depth * 0.5 + 5 + rand() * 5
  const yaw = p.yaw + d * (Math.PI * 0.5 - 0.07)
  const height = rand() * 74 + 23
  const center = place(p, d * dist, -4)
  if (!clearance(t, center[0], center[2], Math.hypot(depth, w) * 0.452)) return
  const colors = [0x1a2538, 0x252342, 0x20213a, 0x26293e, 0x242741]
  const col = colors[Math.floor(rand() * colors.length)]
  tower(b, ...center, w, height, depth, yaw, col, Math.floor(rand() * 45326), 2)
  const pt = (x: number, h: number, z: number) => offset(...center, yaw, x, h + 4, z + 0.5 * depth)
  if (t.inTunnel(s)) return
  const light = [0x9b82ff, 0x37d7ff, 0x39ffc2, 0xff314d, 0xff3b89, 0xff7b3c][Math.floor(rand() * 6)]
  // Storefronts beneath recessed service floors.
  b.box(...pt(0, 3.03, 0.45), w, 6.69, 1.93, dark, yaw)
  b.box(...pt(0, 5.83, 1.24), w + 0.4, 0.413, 1.39, steel, yaw)
  b.box(...pt(0, 5.71, 1.98), w, 0.143, 0.124, neon(light, 1.47), yaw)
  const count = Math.max(3, Math.floor(w / 4)),
    width = w / count
  for (let i = 0; i < count; i++) {
    const x = -w * 0.5 + (i + 0.5) * width
    panel(b, ...pt(x, 1.934, 1.424), width - 0.38, 3.74, yaw, [0x393b51, 6])
    b.box(...pt(x, 3.8, 1.49), width - 0.18, 0.109, 0.18, neon(0xc7ecff, 1.51), yaw)
    b.box(...pt(x + width * 0.5, 2.08, 1.52), 0.243, 4.31, 0.19, steel, yaw)
  }
  const idx = 8 + Math.floor(rand() * 16)
  billboard(b, ...pt(0, 4.794, 1.55), w * 0.84, 1.55, yaw, idx, 1.08)
  const large = rand() > 0.32
  if (large) {
    const size = Math.min((height - 11) * 0.446, w * 0.685, 11.7)
    const ad = theme === 2 ? -3 : -1 - Math.floor(rand() * 4)
    billboard(b, ...pt(-d * w * 0.074, 7.38 + size, 0.83), size, 2 * size, yaw - d * 0.039, ad, 1.03)
    b.box(...pt(w * 0.381, 8.12 + size, 0.63), 0.29, size * 1.91, 0.58, neon(light, 1.47), yaw)
  }
  // Projecting signs face the approaching driver.
  const height2 = 7.3 + rand() * 5.52
  const base = place(p, d * (dist - depth * 0.5 - 2.07), 7.8 + height2 / 2, w * 0.397)
  billboard(b, ...base, 2.54, height2, p.yaw + d * 0.18, j % 8, 1.23)
  b.box(...place(p, d * (dist - depth * 0.5 - 1.53), 7.77, w * 0.4), 2.78, 0.19, 0.39, steel, p.yaw)
  b.box(...place(p, d * (t.half + 2.41), 0.116), 4.76, 0.35, 23, steel, p.yaw)
}

function districts(city: City, t: Track) {
  const rand = randomSource(85 + t.index * 101)
  const floor = t.index === 3 ? -94 : -22
  for (let z = -880; z <= 880; z += 240) {
    const b = new Batch()
    for (let x = -880; x <= 880; x += 80)
      for (let j = 0; j < 3; j++) {
        const xx = t.mapX + x + rand() * 32,
          zz = t.mapZ + z + j * 80 + rand() * 32
        const w = 20 + rand() * 35
        if (t.index === 1 && Math.hypot(x, z) < 670) continue
        if (!clearance(t, xx, zz, 50 + w * 0.82)) continue
        const h = (t.index === 3 ? 133 : 28) + rand() ** 1.72 * (t.index === 2 ? 76 : 177)
        tower(
          b,
          xx,
          floor,
          zz,
          w,
          h,
          w,
          Math.PI * rand() * 0.5,
          [0x232540, 0x272748, 0x1b3044][j],
          Math.floor(rand() * 99111),
          1
        )
      }
    city.batch(b)
  }
}

export class Circuit {
  private water?: Mesh
  readonly street: StreetScene
  constructor(
    readonly city: City,
    readonly track: Track
  ) {
    this.street = new StreetScene(city, track)
  }
  async build(report: (v: number) => Promise<void>) {
    const city = this.city,
      t = this.track,
      theme = t.index
    const rand = randomSource(1709 + t.index)
    const primary = fromHex(t.course.accent),
      secondary = fromHex(t.course.secondary)
    const opening = new Batch()
    gate(opening, t, 0, 0, primary)
    gate(opening, t, t.length / 3, 1, primary)
    gate(opening, t, (t.length * 2) / 3, 2, secondary)
    for (const pad of t.pads) {
      const p = t.at(pad.s)
      for (const d of [-1, 1]) {
        for (let i = 0; i < 4; i++)
          opening.box(
            ...place(p, d * (t.half + 0.59), 1.24, i * 3 - 4.5),
            0.23,
            1.65,
            0.431,
            neon(0x24efff, 1.82),
            p.yaw
          )
      }
    }
    city.batch(opening)
    // Separate chunks let the frustum and distance tests reject whole blocks.
    for (let j = 0; j < t.count; j += 50) {
      const b = new Batch()
      for (let i = j; i < Math.min(t.count, j + 50); i++) {
        const s = t.step * i
        const tunnel = t.inTunnel(s + t.step * 0.5)
        for (const d of [-1, 1]) {
          fence(b, t, i, d, primary, secondary)
          if (!tunnel && i % 16 === (d === 1 ? 0 : 8))
            lightPole(b, t.nodes[i], t.half, d, theme, d === 1 ? secondary : primary)
        }
        if (tunnel) tubeSection(b, t, i, primary, secondary)
        if (i % 38 === 0 && i > 0 && !tunnel && i < t.count - 8) {
          const d = i % 76 === 0 ? 1 : -1,
            p = t.nodes[i]
          if (theme !== 0 || rand() > 0.35)
            billboard(
              b,
              ...place(p, d * (t.half + 3.17), 4.26),
              5.63,
              2.76,
              p.yaw + d * 0.59,
              8 + Math.floor(rand() * 16),
              1.13
            )
        }
        if (theme === 0 && i % 14 === 0)
          for (const d of [-1, 1]) streets(b, t, s + (d > 0 ? 8 : 0), d, i + (d > 0 ? 1 : 0), rand)
        if (theme !== 0) {
          const p = t.nodes[i],
            q = t.nodes[(i + 1) % t.count],
            x = t.half + 0.53
          b.quad(place(p, -x, -0.64), place(p, x, -0.64), place(q, x, -0.64), place(q, -x, -0.64), wall)
          for (const d of [-x, x]) {
            b.quad(place(p, d, -0.71), place(q, d, -0.71), place(q, d, 0.48), place(p, d, 0.48), wall)
          }
        }
        if (i % 21 === 0 && theme !== 0) {
          const p = t.nodes[i]
          b.box(p.x, p.y - 54.17, p.z, 2.84, 107.3, 4.41, steel, p.yaw)
        }
      }
      city.batch(b)
      if (j % 200 === 0) await report(0.08 + (0.57 * j) / t.count)
    }
    const special = new Batch()
    if (theme === 0 || theme === 2) {
      for (const f of [0.044, 0.209, 0.324, 0.425, 0.534, 0.616, 0.736, 0.892, 0.95]) {
        const at = t.length * f
        if (t.inTunnel(at)) continue
        const rail = overhead(special, t, at, rand() < 0.5 ? primary : secondary, rand() > 0.5)
        if (theme === 0 && (f === 0.044 || f === 0.425 || f === 0.736))
          this.street.train(special, at, rail.origin, rail.yaw, f === 0.425 ? -1 : 1)
      }
    }
    city.batch(special)
    await report(0.7)
    if (theme === 1) buildBay(city, t)
    if (theme === 2) buildPlants(city, t, clearance)
    if (theme === 3) buildSky(city, t, clearance)
    await report(0.82)
    districts(city, t)
    if (theme === 1 || theme === 3) {
      this.water = buildWater(city, t)
    }
    await report(0.96)
  }
  dispose() {
    if (this.water) {
      this.water.removeFromParent()
      this.water.geometry.dispose()
      if (!Array.isArray(this.water.material)) this.water.material.dispose()
    }
  }
}
