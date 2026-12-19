import { type Mesh, type ShaderMaterial, Uniform } from 'three'
import { randomSource, TAU } from '../game/math'
import { Batch, type Surface, type V } from './mesh'
import { signalUV, signMap } from './signs'
import { createMaterial, type World } from './world'
import trackside from './shaders/trackside.glsl?raw'
import cityFrag from './shaders/city.frag?raw'

export const wall = 0x252b41,
  steel = 0x36384b,
  dark = 0x101320
export const neon = (color: number, energy = 1.4): Surface => [color, 2, energy]
export function offset(x: number, y: number, z: number, yaw: number, dx: number, dy: number, dz: number): V {
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  return [x + dx * c - dz * s, y + dy, z + dx * s + dz * c]
}

export function panel(
  b: Batch,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  yaw: number,
  s: Surface,
  uv: [number, number, number, number] = [0, 0, 1, 1]
) {
  const point = (u: number, v: number) => offset(x, y, z, yaw, u * w * 0.5, v * h * 0.5, 0)
  b.quad(point(-1, -1), point(1, -1), point(1, 1), point(-1, 1), s, uv)
}

export function billboard(
  b: Batch,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  yaw: number,
  index: number,
  emission = 1.12,
  frame = true
) {
  const art = index < 0
  const j = Math.abs(index) - 1
  const box = art
    ? ([j * 0.25 + 0.002, 0.005, (j + 1) * 0.25 - 0.002, 0.995] as [number, number, number, number])
    : signalUV(index)
  if (frame) {
    b.box(...offset(x, y, z, yaw, 0, 0, -0.17), w + 0.31, h + 0.31, 0.27, dark, yaw)
    b.box(...offset(x, y, z, yaw, 0, h * 0.5 + 0.13, -0.13), w + 0.32, 0.079, 0.37, steel, yaw)
  }
  panel(b, x, y, z, w, h, yaw, [0xffffff, art ? 3 : 4, emission], box)
}

export function tower(
  b: Batch,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  yaw: number,
  color: number,
  seed: number,
  detail = 1
) {
  const rand = randomSource(seed)
  const p = (dx: number, dy: number, dz: number) => offset(x, y, z, yaw, dx, dy, dz)
  const pt = (a: number, k = 0) => p(((a === 0 || a === 3 ? -1 : 1) * w) / 2, k, ((a < 2 ? 1 : -1) * d) / 2)
  const stepX = 1.67 + rand() * 1.45,
    stepY = 2.57 + rand() * 1.85
  const a = Math.floor(rand() * 433),
    t = Math.floor(rand() * 297)
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4,
      l = i % 2 ? d : w
    b.quad(
      pt(i),
      pt(j),
      pt(j, h),
      pt(i, h),
      [color, 1],
      [a, t, a + Math.max(1, Math.round(l / stepX)), t + h / stepY]
    )
  }
  b.quad(pt(0, h), pt(1, h), pt(2, h), pt(3, h), wall)
  if (detail === 0) return
  const edge = [0x39ceff, 0xff4262, 0x31ffe9, 0x8465ff, 0xff8e3f, 0xf557bc][Math.floor(rand() * 6)]
  const y0 = h * 0.45 + rand() * 0.38 * h
  if (rand() > 0.44) {
    for (const v of [-1, 1])
      b.box(...p(v * w * 0.499, (h + y0) * 0.5, d * 0.503), 0.127, h - y0, 0.127, neon(edge, 0.9), yaw)
    if (rand() > 0.37) b.box(...p(0, h - 0.35, d * 0.507), w, 0.23, 0.13, neon(edge, 0.85), yaw)
  }
  if (rand() > 0.25) {
    const h2 = rand() * 11 + 4
    b.box(...p(0, h + h2 * 0.5, 0), w * 0.7, h2, d * 0.78, dark, yaw)
    const m = rand() * 21 + 7
    b.box(...p(w * 0.18, h + h2 + m * 0.5, -d * 0.14), 0.38, m, 0.38, steel, yaw)
    b.box(...p(w * 0.18, h + h2 + m, -d * 0.14), 0.43, 0.79, 0.43, [0xff2442, 9, 2], yaw)
  }
  if (detail < 2) return
  for (let f = 4; f < h; f += stepY * (rand() > 0.69 ? 2 : 4)) {
    const r = rand()
    b.box(...p(0, f, 0), w + 0.4, 0.32, d + 0.4, wall, yaw)
    if (r > 0.67) b.box(...p(0, f + 0.26, d * 0.5 + 0.21), w * 0.966, 0.119, 0.116, neon(edge, 0.94), yaw)
  }
  for (let j = 0; j < 4; j++) {
    const loc = pt(j, h * 0.5)
    b.box(...loc, 0.61, h, 0.61, dark, yaw)
  }
}

export class City {
  readonly material: ShaderMaterial
  readonly meshes: Mesh[] = []
  readonly clock = new Uniform(0)
  private signs = signMap()
  constructor(readonly world: World) {
    this.material = createMaterial(world, trackside + cityFrag, {
      uTime: this.clock,
      uAds: new Uniform(world.ads),
      uSigns: new Uniform(this.signs),
    })
  }
  batch(b: Batch) {
    if (!b.count) return
    const mesh = b.mesh(this.material)
    this.meshes.push(mesh)
    this.world.city.add(mesh)
    return mesh
  }
  skyline(cx: number, cz: number, radius: number, floor: number, seed: number, count = 225) {
    const rand = randomSource(seed)
    for (let k = 0; k < 10; k++) {
      const b = new Batch()
      for (let i = 0; i < count / 10; i++) {
        const a = (TAU * (k + rand())) / 10
        const r = radius + rand() * 291
        const x = cx + Math.sin(a) * r,
          z = cz - Math.cos(a) * r
        const h = 27 + rand() ** 1.68 * 208
        const w = 13 + rand() * 49
        const base = [0x21264a, 0x242339, 0x29284b, 0x183351, 0x34314d][i % 5]
        tower(b, x, floor, z, w, h, w * 1.1, a, base, i * 763 + k, 1)
        if (rand() > 0.84) {
          const v = offset(x, floor + h * 0.7, z, a, 0, 0, w * 0.55 + 0.39)
          billboard(b, ...v, w * 0.55, w * 1.1, a, -1 - Math.floor(rand() * 4), 1.11, false)
        }
      }
      this.batch(b)
    }
  }
  clear() {
    this.clock.value = 0
    for (const m of this.meshes) {
      m.removeFromParent()
      m.geometry.dispose()
    }
    this.meshes.length = 0
  }
  dispose() {
    this.clear()
    this.material.dispose()
    this.signs.dispose()
  }
}
