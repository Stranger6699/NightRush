import { type Camera, Mesh, type ShaderMaterial, type Texture, Uniform, type WebGLRenderer } from 'three'
import { randomSource, TAU } from '../game/math'
import { Batch, compileMesh, type Surface, type V } from './mesh'
import { signalUV, signMap } from './signs'
import { storeAtlas } from './storeAtlas'
import { cityMesh } from './visibility'
import { createMaterial, type World } from './world'
import barrierLights from './shaders/barrierLights.glsl?raw'
import trackside from './shaders/trackside.glsl?raw'
import harbour from './shaders/harbour.glsl?raw'
import skyway from './shaders/skyway.glsl?raw'
import shelter from './shaders/shelter.glsl?raw'
import shopfront from './shaders/shopfront.glsl?raw'
import refinery from './shaders/refinery.glsl?raw'
import alpine from './shaders/alpine.glsl?raw'
import cityFrag from './shaders/city.frag?raw'

// Each district uses only its own surface functions. Put the selector in
// the source so a dream ribbon inherits it along with the fragment shader.
const cityShaders = [[shelter, shopfront], [harbour], [refinery], [skyway], [alpine]].map((local, theme) =>
  [barrierLights, trackside, ...local, '#define CITY_DISTRICT ' + theme, cityFrag].join('\n')
)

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
  index: number | [number, number, number, number],
  emission = 1.12,
  frame = true
) {
  // Custom route graphics reuse the scenery atlas alongside the standard signs.
  const custom = Array.isArray(index)
  const art = !custom && index < 0
  const j = art ? -index - 1 : 0
  const box: [number, number, number, number] = custom
    ? index
    : art
      ? [j * 0.25 + 0.002, 0.005, (j + 1) * 0.25 - 0.002, 0.995]
      : signalUV(index)
  if (frame) {
    b.box(...offset(x, y, z, yaw, 0, 0, custom ? -0.24 : -0.17), w + 0.31, h + 0.31, 0.27, dark, yaw)
    b.box(...offset(x, y, z, yaw, 0, h * 0.5 + 0.13, -0.13), w + 0.32, 0.079, 0.37, steel, yaw)
  }
  panel(b, x, y, z, w, h, yaw, [0xffffff, custom ? 24 : art ? 3 : 4, emission], box)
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
  const residential = rand() < 0.36
  const stepX = (residential ? 2.87 : 1.78) + rand() * 0.86
  const floors = Math.max(1, Math.round(h / ((residential ? 2.91 : 3.28) + rand() * 0.7)))
  const stepY = h / floors
  const a = Math.floor(rand() * 433),
    t = Math.floor(rand() * 297)
  const bevel = detail === 1 && !residential && w > 18 && h > 72 && rand() < 0.54 ? 0.16 : 0
  // The window grid uses whole floors. Setbacks, cornices and the glazed
  // crown all meet a slab edge, so they never slice through a lit room.
  const section = (first: number, end: number, width: number, depth: number) => {
    const rx = width / 2
    const rz = depth / 2
    const cut = bevel * Math.min(width, depth)
    const rim = cut
      ? [
          [-rx + cut, rz],
          [rx - cut, rz],
          [rx, rz - cut],
          [rx, -rz + cut],
          [rx - cut, -rz],
          [-rx + cut, -rz],
          [-rx, -rz + cut],
          [-rx, rz - cut],
        ]
      : [
          [-rx, rz],
          [rx, rz],
          [rx, -rz],
          [-rx, -rz],
        ]
    const top = rim.map(([x, z]) => p(x, end * stepY, z))
    for (let i = 0; i < rim.length; i++) {
      const j = (i + 1) % rim.length
      const [x1, z1] = rim[i],
        [x2, z2] = rim[j]
      const bays = Math.max(1, Math.round(Math.hypot(x2 - x1, z2 - z1) / stepX))
      const start = a + i * 31
      b.quad(
        p(x1, first * stepY, z1),
        p(x2, first * stepY, z2),
        top[j],
        top[i],
        [color, residential ? 7 : 1],
        [start, t + first, start + bays, t + end]
      )
    }
    for (let i = 1; i < top.length - 1; i += 2) b.quad(top[0], top[i], top[i + 1], top[i + 2], wall)
  }
  const setback = detail > 0 && h > 52 && rand() > 0.46
  const level = setback ? Math.ceil(floors * (0.69 + 0.15 * rand())) : floors
  section(0, level, w, d)
  if (detail === 0) return
  const roofW = setback ? w * (0.66 + rand() * 0.2) : w
  const roofD = setback ? d * (0.7 + rand() * 0.2) : d
  if (setback) {
    section(level, floors, roofW, roofD)
    if (!bevel) b.box(...p(0, level * stepY, 0), w + 0.28, 0.46, d + 0.28, steel, yaw)
  }
  const edge = [0x39ceff, 0xff4262, 0x31ffe9, 0x8465ff, 0xff8e3f, 0xf557bc][Math.floor(rand() * 6)]
  if (!residential && rand() > 0.28) {
    const base = (setback ? level : Math.floor(floors * 0.5)) * stepY
    const span = roofW - 2 * bevel * Math.min(roofW, roofD)
    for (const v of [-1, 1])
      panel(
        b,
        ...p(v * (span * 0.5 - 0.18), (base + h) / 2, roofD / 2 + 0.07),
        0.17,
        h - base,
        yaw,
        neon(edge, 0.89)
      )
    panel(b, ...p(0, h - 0.34, roofD / 2 + 0.08), span, 0.23, yaw, neon(edge, 0.94))
  }
  const penthouse = Math.min(roofW * 0.23, 7.6)
  if (rand() > 0.19) {
    b.box(...p(roofW * 0.08, h + penthouse / 2, 0), roofW * 0.54, penthouse, roofD * 0.58, [0x2a3143, 6], yaw)
    if (rand() > 0.38) {
      const mast = rand() * 18 + 5
      const top = h + penthouse + mast
      b.box(...p(roofW * 0.18, top - mast / 2, 0), 0.29, mast, 0.29, steel, yaw)
      b.box(...p(roofW * 0.18, top, 0), 0.47, 0.76, 0.47, [0xff2442, 9, 2], yaw)
    }
  }
  if (detail < 2) return
  b.box(...p(0, h, 0), roofW + 0.28, 0.39, roofD + 0.28, steel, yaw)
  const height = level * stepY
  for (const side of [-1, 1]) {
    b.box(...p(side * (w / 2 - 0.19), height / 2, d / 2), 0.5, height, 0.44, wall, yaw)
    if (!residential && w > 15) b.box(...p(side * (w / 2), height / 2, -d * 0.25), 0.29, height, 1.57, dark, yaw)
  }
  const every = residential ? 2 : 4 + Math.floor(rand() * 3)
  for (let i = every; i < level; i += every) {
    const f = i * stepY
    b.box(...p(0, f, 0), w + 0.46, 0.33, d + 0.46, wall, yaw)
    if (residential && f > 11) {
      const points = (x: number, h: number) => p(x, f + h, d / 2 + 0.25)
      b.quad(points(-w / 2, 0), points(w / 2, 0), points(w / 2, 0.8), points(-w / 2, 0.8), [0x455570, 6])
    } else if (rand() > 0.49) panel(b, ...p(0, f, d / 2 + 0.26), w - 0.7, 0.115, yaw, neon(edge, 0.94))
  }
}

export class City {
  compact = false
  private readonly surfaces = new Map<number, ShaderMaterial>()
  readonly meshes: Mesh[] = []
  readonly clock = new Uniform(0)
  private readonly signs: Texture
  private readonly stores: Texture
  constructor(
    readonly world: World,
    private readonly source?: City
  ) {
    this.signs = source?.signs ?? signMap()
    this.stores = source?.stores ?? storeAtlas(world.textures.offices.image, world.textures.shops.image)
    this.compact = !!source
  }
  get material() {
    const { world } = this
    const stored = this.surfaces.get(world.theme)
    if (stored) return stored
    const material = createMaterial(world, cityShaders[world.theme], {
      uTime: this.clock,
      uAds: new Uniform(world.textures.ads),
      uClouds: new Uniform(world.textures.clouds),
      uWeathering: new Uniform(world.textures.weathering),
      uSigns: new Uniform(this.signs),
      uStores: new Uniform(this.stores),
    })
    material.defines.CITY = 1
    this.surfaces.set(world.theme, material)
    return material
  }
  // No batches exist yet. Three can compile the program on an empty mesh
  // while the CPU builds the district, before we photograph it for the paint.
  prepare(renderer: WebGLRenderer, camera: Camera) {
    return renderer.compileAsync(compileMesh(this.material), camera)
  }
  batch(b: Batch) {
    if (!b.count) return
    const mesh = cityMesh(b.geometry(this.compact), this.material)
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
          const size = Math.min(w * 0.55, h * 0.21)
          const v = offset(x, floor + h * 0.47, z, a, 0, 0, w * 0.55 + 0.39)
          billboard(b, ...v, size, size * 2, a, -1 - Math.floor(rand() * 4), 1.11, false)
        }
      }
      this.batch(b)
    }
  }
  // A detail change can replace the landscape while keeping the road meshes.
  clear(from = 0) {
    this.clock.value = 0
    for (const m of this.meshes.splice(from)) {
      m.removeFromParent()
      m.geometry.dispose()
    }
  }
  dispose() {
    this.clear()
    for (const material of this.surfaces.values()) material.dispose()
    this.surfaces.clear()
    if (this.source) return
    this.signs.dispose()
    this.stores.dispose()
  }
}
