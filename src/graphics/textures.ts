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
    const grid = new Float32Array(n * n)
    for (let i = 0; i < grid.length; i++) grid[i] = rand()

    // Both axes use the same periodic indices and smoothstep weights.
    const lo = new Uint16Array(size)
    const hi = new Uint16Array(size)
    const weight = new Float64Array(size)
    for (let i = 0; i < size; i++) {
      const t = (i * n) / size
      lo[i] = Math.floor(t)
      hi[i] = (lo[i] + 1) % n
      const u = t - lo[i]
      weight[i] = u * u * (3 - 2 * u)
    }
    function expand(row: number, out: Float64Array) {
      const start = row * n
      for (let x = 0; x < size; x++) {
        const h = weight[x]
        out[x] = (1 - h) * grid[start + lo[x]] + h * grid[start + hi[x]]
      }
    }

    // Scanlines advance at most one grid row at a time. Keep interpolated
    // rows at JS number precision so rounding only happens at the final byte.
    const top = new Float64Array(size)
    const bottom = new Float64Array(size)
    const values = new Float64Array(size)
    expand(0, bottom)
    return {
      values,
      sample(y: number) {
        if (y === 0 || lo[y] !== lo[y - 1]) {
          top.set(bottom)
          expand(hi[y], bottom)
        }
        const k = weight[y]
        for (let x = 0; x < size; x++) values[x] = (1 - k) * top[x] + k * bottom[x]
      },
    }
  })
  const [a, b, c, d, e, f, g] = layers.map(layer => layer.values)
  function packRow(y: number) {
    for (let x = 0; x < size; x++) {
      const k = 4 * (y * size + x)
      data[k] =
        (a[x] * 0.38 + b[x] * 0.26 + c[x] * 0.16 + d[x] * 0.1 + e[x] * 0.064 + f[x] * 0.025 + g[x] * 0.015) * 255
      data[k + 1] = (d[x] * 0.21 + e[x] * 0.29 + f[x] * 0.25 + g[x] * 0.25) * 255
      data[k + 2] = rand() * 255
      data[k + 3] = rand() * 255
    }
  }
  for (let y = 0; y < size; y++) {
    for (const layer of layers) layer.sample(y)
    packRow(y)
  }
  const map = new DataTexture(data, size, size, RGBAFormat)
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.wrapS = map.wrapT = RepeatWrapping
  map.needsUpdate = true
  return map
}

// Keep each graphic legible down to the size of a door in the chase camera.
// The SP carries an enamel oval with pinstripes running into a winged badge.
function roadsterPanel(c: CanvasRenderingContext2D, number: string) {
  const paper = '#fff0cf',
    wine = '#47162a'
  for (const [radius, color] of [
    [165, wine],
    [154, paper],
    [140, wine],
    [134, paper],
  ] as const) {
    c.fillStyle = color
    c.beginPath()
    c.ellipse(192, 158, radius * 1.07, radius * 0.91, -0.19, 0, Math.PI * 2)
    c.fill()
  }
  c.fillStyle = wine
  c.font = '900 italic 210px "Barlow Condensed", Impact'
  c.fillText(number, 183, 229, 230)
  c.translate(678, 158)
  for (const sign of [-1, 1]) {
    c.save()
    c.scale(sign, 1)
    for (let i = 0; i < 3; i++) {
      c.fillStyle = i === 1 ? paper : wine
      c.beginPath()
      c.moveTo(120, -44 + i * 34)
      c.lineTo(320 - i * 28, -71 + i * 44)
      c.lineTo(292 - i * 28, -39 + i * 40)
      c.lineTo(120, -21 + i * 34)
      c.fill()
    }
    c.restore()
  }
  c.fillStyle = paper
  c.strokeStyle = wine
  c.lineWidth = 10
  c.beginPath()
  c.ellipse(0, 0, 169, 86, 0, 0, Math.PI * 2)
  c.fill()
  c.stroke()
  c.fillStyle = wine
  c.font = '900 italic 86px "Exo 2", Arial'
  c.fillText('MIRA', -4, 30, 250)
}

function thrustPanel(c: CanvasRenderingContext2D, car: (typeof cars)[number]) {
  const bike = car.code === 'H1'
  const accent = bike ? '#42f6fb' : '#ff4a2a'
  c.transform(1, 0, -0.2, 1, 72, 0)
  c.fillStyle = '#111626'
  c.beginPath()
  c.moveTo(0, 24)
  c.lineTo(310, 24)
  c.lineTo(362, 64)
  c.lineTo(949, 64)
  c.lineTo(949, 190)
  c.lineTo(841, 255)
  c.lineTo(330, 255)
  c.lineTo(287, 294)
  c.lineTo(0, 294)
  c.fill()
  c.fillStyle = accent
  c.font = '900 275px "Barlow Condensed", Impact'
  c.fillText(car.number, 155, 252, 266)
  c.fillStyle = '#fff'
  c.font = '900 142px "Exo 2", Arial'
  c.fillText(car.make, 630, 192, 561)
  c.strokeStyle = accent
  c.lineWidth = 12
  c.beginPath()
  c.moveTo(346, 224)
  if (bike) {
    c.lineTo(508, 224)
    c.lineTo(545, 195)
    c.lineTo(589, 267)
    c.lineTo(631, 213)
    c.lineTo(663, 224)
  } else {
    c.lineTo(603, 224)
    c.lineTo(656, 272)
    c.lineTo(733, 224)
  }
  c.lineTo(847, 224)
  c.stroke()
}

// Lower 318 px of the same atlas as the plate and sidewall. Keep a clear
// border so the mip levels do not bleed onto the edges of the door.
function racePanel(c: CanvasRenderingContext2D, car: (typeof cars)[number]) {
  const ink = '#0d1120'
  const paper = '#f6f9ff'
  const rally = car.code === 'RS'
  const muscle = car.code === 'S9'
  const flash = rally ? '#d9ff19' : muscle ? '#ff5227' : '#ff3491'
  c.translate(0, 194)
  c.textAlign = 'center'
  if (car.code === 'SP') return roadsterPanel(c, car.number)
  if (car.code === 'XR' || car.code === 'H1') return thrustPanel(c, car)
  if (muscle) {
    // Concentric pinstripes around a vintage roundel.
    for (const [r, color] of [
      [154, ink],
      [145, paper],
      [135, ink],
      [129, paper],
    ] as const) {
      c.fillStyle = color
      c.beginPath()
      c.arc(169, 158, r, 0, Math.PI * 2)
      c.fill()
    }
    c.fillStyle = ink
    c.font = '900 italic 225px "Barlow Condensed",Impact'
    c.fillText(car.number, 162, 237, 202)
  } else {
    // Square rally card and a wider inverted endurance number board.
    c.fillStyle = ink
    c.fillRect(14, 7, 321, 299)
    c.fillStyle = rally ? paper : flash
    c.fillRect(24, 60, 301, rally ? 236 : 9)
    c.fillStyle = rally ? flash : paper
    c.font = '900 italic 40px "Exo 2",Arial'
    c.fillText('NIGHTRUSH', 174, 49, 281)
    c.fillStyle = rally ? ink : paper
    c.font = '900 285px "Barlow Condensed",Impact'
    c.fillText(car.number, 174, 277, 274)
  }
  c.transform(1, 0, -0.19, 1, 385, 0)
  c.textAlign = 'left'
  c.font = '900 150px "Exo 2",Arial'
  c.lineJoin = 'round'
  c.lineWidth = 14
  c.strokeStyle = ink
  c.strokeText(car.make, 0, 146, 612)
  c.fillStyle = paper
  c.fillText(car.make, 0, 146, 612)
  c.fillStyle = ink
  c.fillRect(4, 173, 626, 82)
  c.fillStyle = flash
  for (let j = 0; j < 3; j++) c.fillRect(17 + j * 34, 184, 22, 60)
  c.fillStyle = paper
  c.font = '900 74px "Barlow Condensed",Impact'
  c.fillText(rally ? 'RS  /  RALLY TEAM' : muscle ? 'S9  /  V8 SPORT' : 'LM  /  ENDURANCE', 141, 241, 468)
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
    if (model >= 3) return racePanel(c, car)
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

export type WorldTextures = Awaited<ReturnType<typeof loadWorldTextures>>

// Linear data for our custom shaders. In the asphalt atlas R/B hold tangent
// slopes and G holds aggregate detail. Don't run these through sRGB decoding.
export async function loadWorldTextures() {
  const loader = new TextureLoader()
  const [ads, asphalt, clouds, weathering, offices, shops] = await Promise.all([
    loader.loadAsync('./art/billboards.png'),
    loader.loadAsync('./art/asphalt.jpg'),
    loader.loadAsync('./art/clouds.webp'),
    loader.loadAsync('./art/weathering.jpg'),
    loader.loadAsync('./art/offices.webp'),
    loader.loadAsync('./art/shops.webp'),
  ])
  ads.anisotropy = 4
  asphalt.wrapS = asphalt.wrapT = clouds.wrapS = RepeatWrapping
  asphalt.anisotropy = 8
  weathering.wrapS = weathering.wrapT = RepeatWrapping
  weathering.anisotropy = 4
  return { ads, asphalt, clouds, weathering, offices, shops }
}
export function clearDecals() {
  for (const d of decals.values()) d.dispose()
  decals.clear()
}
