import { cars } from '../game/catalog'
import { clamp, TAU } from '../game/math'
import { Batch, type Surface, type V } from './mesh'
import { accent, bezel, black, carbon, face, hide, light, steel } from './interior'

const bottom = [-0.153, -0.136, -0.178]

function rim(b: Batch, model: number) {
  const color = accent[model]
  const point = (a: number, t: number, bias = 0): V => {
    const c = Math.cos(a),
      s = Math.sin(a),
      radial = Math.cos(t)
    const grip = c ** 8
    // An inward pad above each spoke locates the thumbs. The VX has flatter
    // sides and a short flat top, the GT has a thinner, circular rim.
    const rest = (model === 2 ? 0.006 : 0.012) * Math.exp(-((s - 0.327) ** 2) / 0.013) * Math.max(0, -radial) ** 2
    const w = (model === 2 ? 0.016 : 0.019) + 0.0045 * grip + bias
    const inset = model === 1 ? 0.006 * grip : 0
    return [
      (0.178 + radial * w - inset - rest) * c,
      clamp(0.179 * s, bottom[model], model === 1 ? 0.17 : 0.179) + radial * w * s,
      w * Math.sin(t) * (1 + 0.15 * grip),
    ]
  }
  const band = (a: number, arc: number, bias: number, skin: Surface, n = 3) =>
    b.grid(n, 18, (u, v) => point(a + u * arc, v * TAU, bias), skin)
  band(0, TAU, 0, model === 2 ? 0x36252a : 0x262934, 128)
  const leather: Surface = [[0x303545, 0x352935, 0x3e2926][model], 24]
  for (const center of [0, Math.PI]) {
    const width = model === 1 ? 0.679 : 0.604
    band(center - width, width * 2, 0.0013, leather, 30)
    for (const side of [-1, 1]) {
      const edge = center + side * width
      band(edge - side * 0.008, side * 0.023, 0.0017, black)
      band(edge + side * 0.018, side * 0.012, 0.0012, model === 1 ? light(color, 0.82) : steel)
      if (model === 1) band(edge + side * 0.049, side * 0.012, 0.0012, steel)
    }
    // The thread sits above the perforated grip but ends at the centre tape.
    for (let i = -26; i <= 26; i++) {
      const a = center + (i * Math.PI) / 56
      if (Math.abs(Math.cos(a)) < 0.137) continue
      const height = (Math.abs(i) * Math.PI) / 56 < width ? 0.00186 : 0.00062
      b.beam(point(a, 2.107, height), point(a + 0.033, 2.234, height), 0.0013, 0.0013, [color, 15])
      b.beam(point(a, 2.244, height), point(a + 0.033, 2.107, height), 0.0013, 0.0013, [color, 15])
    }
  }
  const top = Math.PI * 0.5
  band(top - 0.055, 0.11, 0.00084, light(model === 0 ? 0xe3f92a : color, 0.93), 6)
  for (const side of [-1, 1]) band(top + side * 0.08, side * 0.015, 0.00073, steel)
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

function bridge(b: Batch, model: number) {
  const y = bottom[model]
  for (const d of [-1, 1]) {
    const root = d * (model === 2 ? 0.014 : 0.034)
    b.beam([d * 0.036, -0.028, -0.002], [root, y, -0.006], 0.021, 0.034, model === 2 ? steel : carbon)
    b.beam([d * 0.049, -0.044, 0.011], [root + d * 0.011, y, 0.006], 0.006, 0.005, steel)
  }
  // Engraved racing number between the lower spokes.
  const h = -0.081
  bezel(b, 0, h, 0.013, 0.089, 0.027, 0.01, model === 2 ? steel : carbon, 0.41)
  bezel(b, 0, h, 0.016, 0.048, 0.023, 0.004, light(0x05070c))
  const num = cars[model].number
  for (let i = 0; i < 2; i++) {
    const n = Number(num[i])
    face(b, (i - 0.5) * 0.011, h, 0.017, 0.013, 0.019, [accent[model], 4], [n / 12, 0.75, (n + 1) / 12, 1])
  }
}

function hub(b: Batch, model: number) {
  const color = accent[model]
  for (const d of [-1, 1]) {
    const skin = model === 2 ? steel : carbon
    // Keys sit on the sloped spokes, within reach of the driver's thumbs.
    b.beam([d * 0.041, 0.002, 0.004], [d * 0.173, -0.028, 0], 0.026, 0.065, skin)
    b.beam([d * 0.049, 0.029, 0.017], [d * 0.16, 0.005, 0.014], 0.006, 0.006, steel)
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
  bridge(b, model)
  // Rolled leather horn boss with a machined metal inset and model badge.
  const curve = model === 1 ? 0.57 : model === 0 ? 0.84 : 1
  bezel(b, 0, 0, 0.026, 0.134, 0.115, 0.036, black, curve)
  bezel(b, 0, 0, 0.035, 0.126, 0.11, 0.014, steel, curve)
  bezel(b, 0, 0, 0.047, 0.121, 0.106, 0.018, model === 2 ? 0x291e20 : hide, curve)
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
    const x = Math.cos(a) * 0.047,
      y = Math.sin(a) * 0.047
    b.tube([x, y, 0.044], [x, y, 0.048], 0.0036, steel, 6)
    b.tube([x, y, 0.048], [x, y, 0.049], 0.0018, black, 6)
  }
}

export function steering(b: Batch, model: number) {
  rim(b, model)
  hub(b, model)
}
