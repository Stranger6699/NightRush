// Offline atlas for Aurora Pass. See docs/ART.md for the CC0 sources.
import sharp from 'sharp'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomSource } from '../src/game/math.ts'

const folder = process.argv[2]
if (!folder) throw new Error('Usage: node --import tsx scripts/alpine-atlas.mjs <source-directory>')
const target = fileURLToPath(new URL('../public/art/alpine.webp', import.meta.url))

const { sin, cos, PI, pow, sqrt, hypot, max, min, floor, ceil } = Math
const clip = x => max(0, min(1, x))
const TAU = PI * 2

// Construct each tree once so the upper and side projections share the
// same crown, twig positions and snow load. Particle IDs denote wood,
// needles and snow. The last component flattens deposits on a branch.
function spruce(index) {
  const rnd = randomSource(631979 + index * 17421)
  const cloud = []
  const dot = (x, y, z, r, id, tint, flat = 1) => cloud.push([x, y, z, r, id, tint, flat])
  const line = (x, y, z, u, v, w, r, id, tint) => {
    const n = Math.max(1, ceil(hypot(u, v, w) / (1.38 * r)))
    for (let i = 0; i <= n; i++) dot(x + (u * i) / n, y + (v * i) / n, z + (w * i) / n, r, id, tint)
  }
  const seed = TAU * rnd()
  const bend = y => sin(y * 0.027 + seed) * 2.8 * (1 - y / 512) + sin(y * 0.063 + seed) * 1.3
  for (let y = 5; y < 518; y += 0.46) {
    const r = 0.31 + 0.0113 * y
    dot(bend(y), y, -0.71, r, 0, 0.86 + 0.22 * rnd())
  }
  const crowns = [25, 23, 24, 26][index]
  for (let i = 0; i < crowns; i++) {
    const f = i / (crowns - 1)
    const height = 11 + (index % 2 ? 369 : 396) * f ** 1.11 + (rnd() - 0.5) * 8
    const r = 6 + (index % 2 ? 98 : 114) * f ** (index % 2 ? 0.74 : 0.89) * (1 - 0.11 * f ** 5)
    const a = i * 2.401 + seed
    const count = 4 + floor(rnd() * 3)
    for (let j = 0; j < count; j++) {
      const angle = a + (j * TAU) / count + 0.46 * rnd() - 0.23
      const length = r * (0.73 + 0.37 * rnd())
      const y = height + 15 * (rnd() - 0.5)
      const droop = 0.13 + 0.24 * f + 0.37 * rnd() - (1 - f) ** 4 * 0.21
      const tip = 0.35 + 0.65 * min(1, f * 4.1)
      const snowpack = (index > 1 ? 0.77 : 0.32) * (rnd() * 0.87 + 0.76)
      const bark = 0.91 + 0.25 * rnd()
      const trunk = bend(y)
      const spine = t => {
        const offset = 0.053 * sin(7 * t + angle) * t
        const d = length * t
        return [
          trunk + d * cos(angle + offset),
          y + length * (t * droop + 0.041 * sin(PI * t) + 0.039 * t ** 4),
          d * sin(angle + offset),
        ]
      }
      // Older undersides have desiccated twigs and gaps between the needles.
      const sparse = rnd() < f * 0.11
      const spineStep = ceil(length * 1.14)
      for (let k = 0; k <= spineStep; k++) {
        const t = k / spineStep
        const [x, y, z] = spine(t)
        dot(x, y, z, tip * (1.77 - 1.31 * t), 0, bark)
      }
      const n = ceil(length / (3.84 + 0.76 * rnd()))
      for (let k = 0; k < n; k++) {
        const t = (k + rnd() * 0.7 + 0.3) / n
        const [x, y, z] = spine(t)
        for (const side of [-1, 1]) {
          if ((sparse && rnd() < 0.62) || rnd() < 0.145) continue
          const direction = angle + side * (0.71 + 0.83 * rnd())
          const lean = 0.28 + 0.78 * rnd() + 0.35 * f - 0.32 * t
          const extent = (0.23 + 0.14 * rnd()) * length ** 0.96 * (1 - 0.75 * t) + 4.41 * tip
          const needles = max(2, ceil(extent * 1.18))
          const vigor = (0.42 + 0.58 * t) * (0.77 + 0.41 * rnd())
          const load = snowpack * (0.77 + 0.6 * rnd()) * (sparse ? 0.21 : 1)
          const branchHeight = tip * (0.67 + 1.24 * rnd())
          const phase = TAU * rnd()
          for (let l = 0; l <= needles; l++) {
            const q = l / needles
            const d = extent * q
            const sx = x + cos(direction) * d
            const sy = y + d * (lean - 0.22 * q) + 1.4 * sin(q * PI + phase) * q
            const sz = z + sin(direction) * d
            const scale = branchHeight * (1 - 0.49 * q)
            dot(sx, sy, sz, 0.66 * tip, 0, bark)
            for (let m = 0; m < 3; m++) {
              const a = direction + (m - 1) * 1.05 + rnd() - 0.5
              const b = 0.45 + 0.93 * rnd()
              const reach = (1.67 + 3.86 * rnd()) * scale
              const dx = reach * cos(a)
              const dy = reach * (b - 0.42 * q - 0.19 * t)
              const dz = reach * sin(a)
              const thickness = (0.28 + 0.69 * rnd()) * tip
              line(sx, sy, sz, dx, dy, dz, thickness, 1, vigor * (0.73 + 0.41 * rnd()))
              dot(sx + dx * 0.74, sy + dy * 0.74, sz + dz * 0.74, thickness * 1.16, 1, vigor)
            }
            const snow = load * (1 - q ** 3) * (0.8 + 0.48 * sin(phase + q * 10) + 0.26 * rnd())
            if (snow > 0.23) {
              const r = (0.68 + 2.11 * snow) * tip
              dot(sx, sy - 0.63 * tip, sz, r, 2, 0.88 + 0.21 * rnd(), 0.44 + 0.41 * rnd())
            }
          }
        }
      }
    }
  }
  return cloud
}

const scale = 4
// Render at four times the atlas resolution. A second depth map faces
// the moon and accounts for branches casting shadows on one another.
async function render(tree, top = false) {
  const W = 256 * scale,
    H = (top ? 256 : 512) * scale
  const sun = top ? [-0.59, 0.38, 0.71] : [-0.59, -0.71, 0.38]
  if (top) tree = tree.map(([x, y, z, r, id, c]) => [x, z + 128, 256 - y, r, id, c, 1])
  const X = sun[0],
    Y = sun[1],
    Z = sun[2],
    L = hypot(X, Z)
  const ax = Z / L,
    az = -X / L
  const bx = Y * az,
    by = Z * ax - X * az,
    bz = -Y * ax
  const SW = 832,
    SH = 1216
  const shadow = new Float32Array(SW * SH).fill(-1e4)
  for (const [x, y, z, r] of tree) {
    const s = SW * 0.5 + 2 * (ax * x + az * z),
      t = SH * 0.5 + 2 * (bx * x + by * (y - 256) + bz * z)
    const h = X * x + Y * y + Z * z
    const rad = 2 * r
    for (let j = ceil(t - rad); j <= t + rad; j++)
      for (let i = ceil(s - rad); i <= s + rad; i++) {
        const v = rad * rad - (i - s) * (i - s) - (j - t) * (j - t)
        if (v > 0) shadow[j * SW + i] = max(shadow[j * SW + i], h + 0.5 * sqrt(v))
      }
  }
  const depth = new Float32Array(W * H).fill(-1e4)
  const raw = Buffer.alloc(W * H * 4)
  for (const [x, y, z, r, id, c, f] of tree) {
    const s = (128 + x) * scale,
      t = y * scale,
      rr = r * scale,
      rt = rr * f
    for (let j = max(0, ceil(t - rt)); j <= min(H - 1, t + rt); j++) {
      const ny = (j - t) / rt
      for (let i = max(0, ceil(s - rr)); i <= min(W - 1, s + rr); i++) {
        const nx = (i - s) / rr
        const v = 1 - nx * nx - ny * ny
        if (v < 0) continue
        const nz = sqrt(v),
          k = j * W + i
        const h = nz * r + z
        if (h < depth[k]) continue
        depth[k] = h
        const u = i / scale - 128,
          w = j / scale
        const si = floor(SW * 0.5 + 2 * (ax * u + az * h)),
          sj = floor(SH * 0.5 + 2 * (bx * u + by * (w - 256) + bz * h))
        const sunAt = X * u + Y * w + Z * h
        let light = 0
        for (const delta of [0, -1, 1, -SW, SW])
          light += clip(0.92 + (sunAt - shadow[sj * SW + si + delta]) * 0.45) * 0.2
        const incidence = clip(0.35 + 0.83 * (nx * X + ny * Y + nz * Z))
        const sky = clip(0.61 + 0.39 * (top ? nz : -ny))
        const down = top ? 256 - z : y
        const edge = clip(hypot(x, top ? y - 128 : z) / (0.18 * (top ? down : w) + 6))
        const ao = 0.39 + 0.47 * edge + 0.12 * (1 - down / 512)
        const frost = c * (ao * (0.241 + 0.29 * sky) + 0.74 * light * incidence)
        const leaf = ao * c * (0.49 + 0.54 * sky + 1.11 * light * incidence)
        const rgb =
          id === 1
            ? [14 * leaf, 32 * leaf, 34 * leaf]
            : id === 2
              ? [196 * frost, 221 * frost, 247 * frost]
              : [56 * leaf, 43 * leaf, 39 * leaf]
        for (let n = 0; n < 3; n++) raw[4 * k + n] = Math.round(Math.min(255, rgb[n]))
        raw[4 * k + 3] = 255
      }
    }
  }
  const rgba = await sharp(raw, { raw: { width: W, height: H, channels: 4 } })
    .resize(256, H / scale)
    .raw()
    .toBuffer()
  for (let n = 3; n < rgba.length; n += 4) rgba[n] = Math.round(255 * pow(rgba[n] / 255, 0.78))
  return { input: rgba, raw: { width: 256, height: H / scale, channels: 4 } }
}

async function terrain() {
  const W = 992

  const samples = W * W
  async function relief(name) {
    const read = async (part, mono = false) => {
      const img = sharp(resolve(folder, name + '-' + part + '.jpg')).resize(W, W)
      if (mono) img.greyscale()
      return img.raw().toBuffer()
    }
    const [diff, normal, height, ao] = await Promise.all([
      read('Diffuse', true),
      read('nor_gl'),
      read('Displacement', true),
      read('AO', true),
    ])
    const t = Buffer.alloc(samples)
    const stone = name === 'cliff_side'
    for (let i = 0; i < samples; i++) {
      const nx = normal[i * 3] / 127.5 - 1,
        ny = normal[i * 3 + 1] / 127.5 - 1,
        nz = normal[i * 3 + 2] / 127.5 - 1
      const moon = -0.59 * nx + 0.63 * ny + 0.51 * (nz - 0.88)
      const albedo = diff[i] / 255
      const z = height[i] / 255
      const shade = ao[i] / 255
      const tone = stone
        ? 0.54 + 0.57 * moon + 0.52 * (albedo - 0.43) + 0.39 * (z - 0.54) + 0.34 * (shade - 0.92)
        : 0.52 + 0.42 * moon + 0.36 * (albedo - 0.73) + 0.25 * (z - 0.39) + 0.37 * (shade - 0.55)
      t[i] = Math.round(clip(tone) * 255)
    }
    const sum = t.reduce((a, b) => a + b, 0) / samples
    const sd = Math.sqrt(t.reduce((a, b) => a + (b - sum) ** 2, 0) / samples)
    console.log(name, sum, sd)
    for (let i = 0; i < samples; i++) t[i] = Math.round(clip(0.5 + (0.182 * (t[i] - sum)) / sd) * 255)

    return t
  }
  const [rock, snow] = await Promise.all([relief('cliff_side'), relief('snow_03')])
  const data = Buffer.alloc(1024 * 1024 * 3)
  for (let y = 0; y < 1024; y++)
    for (let x = 0; x < 1024; x++) {
      const k = (x + 1024 * y) * 3
      const i = ((x + W - 16) % W) + W * ((y + W - 16) % W)
      data[k] = rock[i]
      data[k + 1] = snow[i]
      data[k + 2] = Math.round((snow[i] + rock[i]) / 2)
    }
  return { input: data, raw: { width: 1024, height: 1024, channels: 3 }, left: 0, top: 512 }
}

const cards = [await terrain()]
for (let i = 0; i < 4; i++) {
  const tree = spruce(i)
  cards.push({ ...(await render(tree)), left: 256 * i, top: 0 })
  cards.push({ ...(await render(tree, true)), left: 256 * i, top: 1536 })
}
await sharp({ create: { width: 1024, height: 1792, channels: 4, background: '#00000000' } })
  .composite(cards)
  .webp({ quality: 87, alphaQuality: 94, smartSubsample: true, effort: 5 })
  .toFile(target)
