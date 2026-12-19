import { cars } from '../game/catalog'
import { TAU } from '../game/math'
import { wheelProfile } from './carProfile'
import type { Batch, Surface, V } from './mesh'
import { accent, bezel, black, carbon, face, hide, light, steel } from './interior'

function rim(b: Batch, model: number, point: ReturnType<typeof wheelProfile>['point']) {
  const color = accent[model]
  const band = (a: number, arc: number, bias: number, skin: Surface, n = 3) =>
    b.grid(n, 18, (u, v) => point(a + u * arc, v * TAU, bias), skin)
  band(0, TAU, 0, [0x262934, 0x29232d, 0x492d29][model], 128)
  const leather: Surface = [[0x303545, 0x392833, 0x422927][model], 24]
  for (const center of [0, Math.PI]) {
    const width = model === 1 ? 0.679 : 0.604
    band(center - width, width * 2, 0.0013, leather, 30)
    for (const side of [-1, 1]) {
      const edge = center + side * width
      band(edge - side * 0.008, side * 0.023, 0.0017, black)
      band(edge + side * 0.018, side * 0.012, 0.0012, model === 1 ? light(color, 0.82) : steel)
      if (model === 1) band(edge + side * 0.049, side * 0.012, 0.0012, steel)
    }
    // Flat stitches follow the rim instead of modelling hidden thread backs.
    for (let i = -26; i <= 26; i++) {
      const a = center + (i * Math.PI) / 56
      const gap = model === 1 && Math.sin(a) > 0 ? 0.267 : 0.137
      if (Math.abs(Math.cos(a + 0.0165)) < gap) continue
      const height = (Math.abs(i) * Math.PI) / 56 < width ? 0.00186 : 0.00062
      const stitch = (t: number, u: number, bias: number) =>
        b.quad(
          point(a, t, bias),
          point(a + 0.033, u, bias),
          point(a + 0.033, u + 0.077, bias),
          point(a, t + 0.077, bias),
          [color, 15]
        )
      stitch(2.05, 2.23, height)
      if (model !== 2) stitch(2.23, 2.05, height + 0.00025)
    }
  }
  const top = Math.PI * 0.5
  if (model === 1) {
    // Twin alignment marks bracket a small bank of live shift lights.
    for (const side of [-1, 1]) band(top + side * 0.197, side * 0.047, 0.0011, light(color), 4)
    for (let i = -3; i <= 3; i++) {
      const t = (i + 3.5) / 7
      b.grid(
        2,
        3,
        (u, v) => point(top - i * 0.047 + (u - 0.5) * 0.034, 1.51 + v * 0.33, 0.0013),
        [i > 1 ? 0xff1a2a : 0xff9232, 13, 1.23],
        [t, 0, t, 1]
      )
    }
  } else {
    const width = model === 2 ? 0.025 : 0.055
    band(top - width, width * 2, 0.00084, light(model === 0 ? 0xe3f92a : color, 0.93), 6)
    for (const side of [-1, 1]) band(top + side * (width + 0.02), side * 0.015, 0.00073, steel)
  }
}

function spokeKeys(b: Batch, d: number, color: number) {
  bezel(b, d * 0.107, -0.013, 0.022, 0.083, 0.046, 0.008, black)
  const x = d * 0.086
  b.tube([x, -0.01, 0.022], [x, -0.01, 0.026], 0.014, hide, 18)
  b.ring([x, -0.01, 0.027], 0.0135, 0.0111, light(color), 20)
  face(b, x, -0.01, 0.028, 0.011, 0.002, light(0xecf3ff))
  if (d === 1) face(b, x, -0.01, 0.028, 0.002, 0.011, light(0xecf3ff))
  // The two key banks show brake and throttle pressure respectively.
  for (let i = 0; i < 3; i++) {
    const y = 0.001 - 0.013 * i,
      k = d * 0.124,
      t = (i + 0.5) / 3
    b.box(k, y, 0.024, 0.033, 0.011, 0.004, 0x373c4d)
    b.box(k, y + 0.004, 0.026, 0.029, 0.001, 0.001, steel)
    face(
      b,
      k + d * 0.006,
      y,
      0.027,
      0.013,
      0.0026,
      [d < 0 ? 0xff422e : color, d < 0 ? 21 : 22, 1.36],
      [1 - t, 0, 1 - t, 1]
    )
    face(b, k - d * 0.008, y, 0.027, 0.003, 0.003, light(0xe6eafd, 0.85))
  }
}

function bridge(b: Batch, model: number, bottom: number) {
  for (const d of [-1, 1]) {
    const root = d * [0.034, 0.067, 0.014][model]
    b.beam([d * 0.036, -0.028, -0.002], [root, bottom, -0.006], 0.021, 0.034, model === 2 ? steel : carbon)
    b.beam(
      [d * 0.049, -0.044, 0.011],
      [root + d * 0.011, bottom, 0.006],
      0.005,
      0.004,
      model === 1 ? light(accent[model], 0.8) : steel
    )
  }
  // Engraved racing number between the lower spokes.
  const h = -0.081
  bezel(b, 0, h, 0.013, model === 1 ? 0.115 : 0.089, 0.027, 0.01, model === 2 ? steel : carbon, 0.41)
  bezel(b, 0, h, 0.016, 0.048, 0.023, 0.004, light(0x05070c))
  const num = cars[model].number
  for (let i = 0; i < 2; i++) {
    const n = Number(num[i])
    face(b, (i - 0.5) * 0.011, h, 0.017, 0.013, 0.019, [accent[model], 4], [n / 12, 0.75, (n + 1) / 12, 1])
  }
}

function hub(b: Batch, model: number, radius: number) {
  const color = accent[model]
  for (const d of [-1, 1]) {
    const skin = model === 2 ? steel : carbon
    // Keys sit on the sloped spokes, within reach of the driver's thumbs.
    const tip = radius - 0.004
    b.beam([d * 0.041, -0.003, 0.004], [d * tip, -0.032, 0], 0.026, 0.058, skin)
    b.beam([d * 0.049, 0.024, 0.017], [d * 0.16, -0.001, 0.014], 0.006, 0.006, steel)
    b.beam(
      [d * 0.054, -0.031, 0.018],
      [d * 0.158, -0.05, 0.014],
      0.005,
      0.005,
      model === 2 ? steel : light(color, 0.83)
    )
    if (model === 2) {
      for (let i = 0; i < 3; i++) {
        const x = d * (0.086 + 0.027 * i),
          y = -0.008 - i * 0.006
        b.tube([x, y, 0.015], [x, y, 0.021], 0.0102, black, 18)
        b.ring([x, y, 0.022], 0.0115, 0.0098, steel, 16)
      }
    } else spokeKeys(b, d, color)
  }
  // Rolled leather horn boss with a machined metal inset and model badge.
  const curve = model === 1 ? 0.47 : model === 0 ? 0.84 : 1
  const width = [0.133, 0.128, 0.114][model]
  const height = model === 1 ? 0.104 : 0.114
  bezel(b, 0, -0.004, 0.026, width, height, 0.036, black, curve)
  bezel(b, 0, -0.004, 0.035, width - 0.008, height - 0.006, 0.014, steel, curve)
  bezel(
    b,
    0,
    -0.004,
    0.047,
    width - 0.013,
    height - 0.01,
    0.018,
    model === 2 ? 0x432923 : model === 1 ? carbon : hide,
    curve
  )
  b.tube([0, 0, 0.044], [0, 0, 0.051], 0.037, light(0x05070c), 42)
  b.ring([0, 0, 0.052], 0.037, 0.034, steel, 48)
  b.ring([0, 0, 0.052], 0.033, 0.0318, light(color, 0.85), 48)
  for (let i = 0; i < 36; i++) {
    const a = (i * TAU) / 36
    if (i % 6 === 3) continue
    const tick = (r: number): V => [r * Math.cos(a), r * Math.sin(a), 0.048]
    b.beam(tick(0.039), tick(i % 3 ? 0.0403 : 0.042), 0.001, 0.0012, steel)
  }
  face(b, 0, 0, 0.053, 0.052, 0.028, [color, 4], [0.354, 0.023, 0.646, 0.227])
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) * TAU) / 6
    const x = Math.cos(a) * 0.044,
      y = Math.sin(a) * 0.044
    b.tube([x, y, 0.044], [x, y, 0.048], 0.0036, steel, 6)
    b.tube([x, y, 0.048], [x, y, 0.049], 0.0018, black, 6)
  }
}

export function steering(b: Batch, model: number) {
  const start = b.count
  const { scale, radius, bottom, point } = wheelProfile(model)
  rim(b, model, point)
  bridge(b, model, bottom)
  hub(b, model, radius)
  b.scaleFrom(start, scale)
}
