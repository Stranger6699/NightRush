// Build offline data textures from local copies of the CC0 originals.
// See docs/ART.md for the source files. No network access is required.
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { FloatType } from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'

const input = process.argv[2]
const option = process.argv[3]
if (!input || (option && option !== '--offices'))
  throw new Error('Usage: node scripts/track-textures.mjs <source-directory> [--offices]')
const out = fileURLToPath(new URL('../public/art/', import.meta.url))
const clamp = x => Math.max(0, Math.min(255, Math.round(x)))

async function asphalt() {
  const source = async kind => {
    const map = sharp(resolve(input, 'asphalt_01_' + kind + '_1k.jpg'))
    const { width, height } = await map.metadata()
    if (width !== 1024 || height !== 1024) throw new Error('Expected 1K asphalt maps')
    return map.toColourspace('srgb').raw().toBuffer()
  }
  const [color, height, normal] = await Promise.all(['diff', 'disp', 'nor_gl'].map(source))
  const pixels = Buffer.alloc(1024 * 1024 * 3)
  for (let i = 0; i < pixels.length; i += 3) {
    // Store the tangent slopes around zero. Reserve the highest fidelity
    // channel for stone and pore detail, independent of the lighting.
    pixels[i] = clamp((normal[i] - 128) * 1.48 + 128)
    pixels[i + 1] = clamp((color[i + 1] - 79.8) * 3.75 + (height[i] - 126.9) * 2.28 + 128)
    pixels[i + 2] = clamp((normal[i + 1] - 127) * 1.48 + 128)
  }
  await sharp(pixels, { raw: { width: 1024, height: 1024, channels: 3 } })
    .jpeg({ quality: 91, chromaSubsampling: '4:4:4', mozjpeg: true })
    .toFile(resolve(out, 'asphalt.jpg'))
}

async function skies() {
  // Both upper hemispheres fit in the same panorama. Align their azimuths
  // in the shader so the sun, ocean path and static shadows agree.
  const width = 4096,
    height = 1024
  const pixels = Buffer.alloc(width * height * 3)
  for (const [index, name] of ['industrial_sunset', 'citrus_orchard'].entries()) {
    const bytes = await readFile(resolve(input, name + '_puresky_4k.hdr'))
    const {
      width: w,
      height: h,
      data,
    } = new HDRLoader()
      .setDataType(FloatType)
      .parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
    if (w !== width || h !== 2 * height) throw new Error('Expected 4K panoramas')
    const exposure = index ? 1.079 : 0.833
    const compress = x => Math.pow(x / (x + 2.45 * exposure), 0.489)
    for (let p = 0; p < width * height; p++) {
      const r = compress(data[p * 4]),
        g = compress(data[p * 4 + 1]),
        b = compress(data[p * 4 + 2])
      pixels[p * 3 + index] = clamp((0.282 * r + 0.61 * g + 0.108 * b) * 255)
      if (!index) pixels[p * 3 + 2] = clamp(128 + (r - b) * 255)
    }
  }
  await sharp(pixels, { raw: { width, height, channels: 3 } })
    .webp({ quality: 96, effort: 6 })
    .toFile(resolve(out, 'clouds.webp'))
}

async function weathering() {
  const layer = (name, blur = 0) => {
    const image = sharp(resolve(input, name + '_1k.jpg')).greyscale()
    return (blur ? image.blur(blur) : image).raw().toBuffer()
  }
  const [cement, broad, pour, steel, oxide, rough] = await Promise.all([
    layer('concrete_diff'),
    layer('concrete_diff', 13),
    layer('concrete_wall_009_diff'),
    layer('metal_plate_02_diff'),
    layer('rusty_metal_02_diff'),
    layer('metal_plate_02_rough'),
  ])
  if ([cement, pour, steel, oxide, rough].some(b => b.length !== 1024 * 1024))
    throw new Error('Expected 1K construction material maps')
  // Separate pockmarks from large formwork ridges so metres of retaining
  // wall do not repeat a single recognisable stain. Each channel is centred
  // at half intensity so distant mip levels leave the tint unchanged.
  const pixels = Buffer.alloc(cement.length * 3)
  for (let i = 0; i < cement.length; i++) {
    pixels[3 * i] = clamp(128 + 2.21 * (cement[i] - broad[i]) + 2.47 * (pour[i] - 153.7))
    pixels[3 * i + 1] = clamp(128 + 2.28 * (steel[i] - 74.6) + 0.57 * (rough[i] - 168))
    pixels[3 * i + 2] = clamp(128 + 1.78 * (148 - oxide[i]))
  }
  await sharp(pixels, { raw: { width: 1024, height: 1024, channels: 3 } })
    .jpeg({ quality: 91, chromaSubsampling: '4:4:4', mozjpeg: true })
    .toFile(resolve(out, 'weathering.jpg'))
}

// Project eight room interiors onto the back walls of the curtain-wall
// shader. Each exposure uses its own median luminance before tone mapping.
async function offices() {
  const size = 128
  const sources = ['poly_haven_studio', 'cinema_lobby', 'comfy_cafe', 'newman_lobby']
  // Source index, azimuth, horizontal/vertical FOV (degrees), lens shift,
  // contrast and optional mid-grey level. Preserve the store atlas order.
  const views = [
    [0, 37.125, 71, 74, 0.03, 1.06],
    [1, 265.21875, 74, 83, 0.09, 1.43],
    [3, 257.90625, 49, 61, 0.025, 1.23],
    [0, 268.875, 52, 70, 0.01, 1.14, 0.44],
    [2, 126.28125, 53, 66, 0.08, 1.22],
    [1, 335.53125, 70, 78, 0.055, 1.42],
    [0, 358.3125, 49, 62, 0.044, 1.17, 0.46],
    [2, 296.4375, 76, 68, 0.03, 1.53],
  ]
  const width = size * views.length
  const pixels = Buffer.alloc(width * size)
  const samples = new Float32Array(size * size)
  for (const [index, name] of sources.entries()) {
    const bytes = await readFile(resolve(input, name + '_2k.hdr'))
    const {
      width: w,
      height: h,
      data,
    } = new HDRLoader()
      .setDataType(FloatType)
      .parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
    if (w !== 2048 || h !== 1024) throw new Error('Expected 2K interior panoramas')
    const luma = new Float32Array(w * h)
    for (let i = 0; i < luma.length; i++)
      luma[i] = 0.2126 * data[4 * i] + 0.7152 * data[4 * i + 1] + 0.0722 * data[4 * i + 2]
    // Interpolate across the longitude seam in linear light.
    const sample = (u, v) => {
      const x = ((u + 1) * w) % w,
        y = v * h
      const i = Math.floor(x),
        j = Math.floor(y)
      const next = (i + 1) % w
      const fx = x - i,
        fy = y - j
      const row = offset => luma[offset + i] * (1 - fx) + luma[offset + next] * fx
      return row(j * w) * (1 - fy) + row((j + 1) * w) * fy
    }
    for (const [id, [source, yaw, hfov, vfov, lift, contrast, grey = 0.48]] of views.entries()) {
      if (source !== index) continue
      const sx = Math.tan((hfov * Math.PI) / 360)
      const sy = Math.tan((vfov * Math.PI) / 360)
      for (let y = 0; y < size; y++) {
        const dy = ((2 * (y + 0.5)) / size - 1) * sy - lift
        for (let x = 0; x < size; x++) {
          const dx = ((2 * (x + 0.5)) / size - 1) * sx
          const u = yaw / 360 + Math.atan(dx) / (2 * Math.PI)
          const v = 0.5 + Math.atan2(dy, Math.sqrt(1 + dx * dx)) / Math.PI
          samples[y * size + x] = sample(u, v)
        }
      }
      const median = samples.slice().sort()[samples.length / 2]
      for (let k = 0; k < samples.length; k++) {
        const tone = (samples[k] / (samples[k] + median) - 0.5) * contrast + grey
        pixels[Math.floor(k / size) * width + id * size + (k % size)] = clamp(255 * Math.max(0.03, tone))
      }
    }
  }
  await sharp(pixels, { raw: { width, height: size, channels: 1 } })
    .webp({ quality: 94, effort: 6 })
    .toFile(resolve(out, 'offices.webp'))
}

if (option === '--offices') await offices()
else {
  await asphalt()
  await skies()
  await weathering()
}
