import {
  CanvasTexture,
  RepeatWrapping,
  DataTexture,
  RGBAFormat,
  LinearFilter,
  LinearMipmapLinearFilter,
  Texture,
  TextureLoader,
} from 'three'
import { cars } from '../game/catalog'
import { randomSource } from '../game/math'

export function canvasMap(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d')!)
  const tex = new CanvasTexture(canvas)
  tex.anisotropy = 4
  return tex
}

export function asphaltMap() {
  // Independent channels at multiple frequencies. The surface shader also
  // uses these channels for the broken reflections and car paint flecks.
  const rand = randomSource(94817)
  const size = 512
  const data = new Uint8Array(size * size * 4)
  const layers = [5, 10, 20, 40, 80, 160, 320].map(n => {
    const grid = Float32Array.from({ length: n * n }, rand)
    return (x: number, y: number) => {
      const fx = (x * n) / size,
        fy = (y * n) / size
      const i = fx | 0,
        j = fy | 0
      const u = fx - i,
        v = fy - j
      const h = u * u * (3 - 2 * u),
        k = v * v * (3 - 2 * v)
      return (
        (1 - k) * ((1 - h) * grid[j * n + i] + h * grid[j * n + ((i + 1) % n)]) +
        k * ((1 - h) * grid[((j + 1) % n) * n + i] + h * grid[((j + 1) % n) * n + ((i + 1) % n)])
      )
    }
  })
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const k = 4 * (j * size + i)
      const [a, b, c, d, e, f, g] = layers.map(l => l(i, j))
      data[k] = (a * 0.38 + b * 0.26 + c * 0.16 + d * 0.1 + e * 0.064 + f * 0.025 + g * 0.015) * 255
      data[k + 1] = (d * 0.21 + e * 0.29 + f * 0.25 + g * 0.25) * 255
      data[k + 2] = rand() * 255
      data[k + 3] = rand() * 255
    }
  const map = new DataTexture(data, size, size, RGBAFormat)
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.wrapS = map.wrapT = RepeatWrapping
  map.needsUpdate = true
  return map
}

export function decalMap(model: number) {
  return canvasMap(1024, 512, c => {
    const car = cars[model]
    c.fillStyle = '#100f19'
    c.fillRect(0, 0, 512, 188)
    c.strokeStyle = '#e1dede'
    c.lineWidth = 5
    c.strokeRect(8, 9, 496, 169)
    c.fillStyle = '#d4e5ff'
    c.textAlign = 'center'
    c.font = '900 italic 32px "Exo 2",Arial'
    c.fillText('N I G H T   R U S H', 256, 49)
    c.font = '900 114px "Barlow Condensed",Impact'
    c.fillText('NR - ' + car.number, 256, 150)
    c.fillStyle = '#c7cdd6'
    c.font = '900 italic 55px "Exo 2",Arial'
    c.fillText(car.make.split('').join(' '), 766, 113, 470)
    c.save()
    c.translate(0, 194)
    c.transform(1, 0, -0.19, 1, 62, 0)
    c.fillStyle = '#fff'
    c.fillRect(15, 0, 312, 312)
    c.fillStyle = '#000'
    c.textAlign = 'center'
    c.font = '900 45px "Barlow Condensed",Impact'
    c.fillText('NIGHTRUSH', 171, 50)
    c.font = '900 284px "Barlow Condensed",Impact'
    c.fillText(car.number, 171, 274, 285)
    c.fillStyle = '#fff'
    c.textAlign = 'left'
    c.font = '900 104px "Exo 2",Arial'
    c.fillText(car.make, 357, 123, 572)
    c.fillRect(357, 147, 551, 7)
    c.font = '900 56px "Barlow Condensed",Impact'
    c.fillText('S P E C   //  ' + car.code + '   RACING', 352, 226, 548)
    c.restore()
  })
}

export function lightMap() {
  // HDR strip lighting reflected by polished metal and glass.
  return canvasMap(1024, 512, c => {
    const grad = c.createLinearGradient(0, 0, 0, 512)
    for (const [f, col] of [
      [0, '#353955'],
      [0.31, '#273961'],
      [0.46, '#557494'],
      [0.48, '#15122e'],
      [0.55, '#0a0816'],
      [1, '#17172c'],
    ] as const)
      grad.addColorStop(f, col)
    c.fillStyle = grad
    c.fillRect(0, 0, 1024, 512)
    const rand = randomSource(1839)
    for (let i = 0; i < 100; i++) {
      const x = rand() * 1024,
        w = rand() * 32 + 5,
        h = rand() * 125
      c.fillStyle = rand() > 0.4 ? '#15152b' : '#0b0c16'
      c.fillRect(x, 267 - h, w, h)
      c.fillStyle = ['#c7edff', '#55ccff', '#593f79', '#fd6fb1', '#ffc582'][i % 5]
      for (let j = 0; j < 14; j++) if (rand() > 0.57) c.fillRect(x + 3, 268 - j * 9, w * 0.48, 2)
    }
    for (const [x, y, w, h, col] of [
      [0, 125, 238, 8, '#80d6ff'],
      [24, 142, 198, 2, '#c9f5ff'],
      [312, 97, 298, 27, '#f9f6ff'],
      [345, 131, 272, 5, '#d4eaff'],
      [69, 192, 17, 68, '#98f3ff'],
      [118, 199, 68, 24, '#72a8ff'],
      [470, 182, 11, 78, '#77ecff'],
      [515, 164, 44, 94, '#4bcbff'],
      [606, 207, 86, 17, '#dce6fe'],
      [691, 178, 6, 90, '#ffa0f3'],
      [724, 160, 40, 79, '#ff247b'],
      [796, 221, 203, 6, '#f32552'],
      [821, 173, 80, 21, '#d93e90'],
      [766, 142, 188, 5, '#ff8aa9'],
      [23, 340, 384, 6, '#365196'],
    ] as const) {
      c.fillStyle = col
      c.fillRect(x, y, w, h)
    }
  })
}

const decals = new Map<number, Texture>()
export function carDecals(i: number) {
  if (!decals.has(i)) decals.set(i, decalMap(i))
  return decals.get(i)!
}

export async function loadBillboards() {
  const tex = await new TextureLoader().loadAsync('./art/billboards.png')
  tex.anisotropy = 4
  return tex
}
export function clearDecals() {
  for (const d of decals.values()) d.dispose()
  decals.clear()
}
