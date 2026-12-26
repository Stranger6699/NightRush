import { cars, isRoadster } from '../game/catalog'
import { mix, TAU } from '../game/math'
import { wheelProfile } from './carProfile'
import { surround } from './dashboard'
import type { Batch, Surface, V } from './mesh'
import { accent, bezel, black, carbon, face, finish, hide, light, steel } from './interior'

function rim(b: Batch, model: number, point: ReturnType<typeof wheelProfile>['point']) {
  const color = accent[model]
  const band = (a: number, arc: number, bias: number, skin: Surface, n = 3) =>
    b.grid(n, 18, (u, v) => point(a + u * arc, v * TAU, bias), skin)
  const base = [0x262934, 0x29232d, 0x492d29, 0x1b2229, 0x47261c, 0x242334, 0x8b3924, 0x1b1d26][model]
  band(0, TAU, 0, model === 0 ? [base, 15] : base, 128)
  const leather: Surface = [
    [0x303545, 0x392833, 0x422927, 0x28413f, 0x583429, 0x382e52, 0x4a211b, 0x343741][model],
    24,
  ]
  for (const center of [0, Math.PI]) {
    const width = [0.604, 0.679, 0.604, 0.74, 0.52, 0.81, 0.478, 0.711][model]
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
      const gap = (model === 1 || model === 5 || model === 7) && Math.sin(a) > 0 ? 0.267 : 0.137
      if (Math.abs(Math.cos(a + 0.0165)) < gap) continue
      const height = (Math.abs(i) * Math.PI) / 56 < width ? 0.00186 : 0.00062
      const stitch = (t: number, u: number, bias: number) =>
        b.quad(
          point(a, t, bias),
          point(a + 0.033, u, bias),
          point(a + 0.033, u + 0.077, bias),
          point(a, t + 0.077, bias),
          [model === 6 ? 0xf0c189 : color, 15]
        )
      stitch(2.05, 2.23, height)
      if (model !== 2 && model !== 4 && model !== 6) stitch(2.23, 2.05, height + 0.00025)
    }
  }
  const top = Math.PI * 0.5
  if (model === 6) {
    band(top - 0.026, 0.052, 0.0009, [0xf0c189, 15], 5)
    for (const d of [-1, 1]) {
      band(top + d * 0.047, d * 0.018, 0.0008, steel)
      band(top + d * 0.077, d * 0.012, 0.0008, [0xf0c189, 15])
    }
  } else if (model === 7) {
    // Bright centre band with a five-stage redline warning on each side.
    band(top - 0.388, 0.776, 0.001, carbon, 24)
    band(top - 0.049, 0.098, 0.0018, light(color), 6)
    for (const d of [-1, 1]) {
      band(top + d * 0.397, d * 0.029, 0.001, [0xe23527, 15])
      for (let j = 0; j < 5; j++) {
        const t = 0.63 + 0.074 * j
        b.grid(
          2,
          3,
          (u, v) => point(top + d * (0.314 - 0.06 * j + 0.042 * u), 1.33 + 0.48 * v, 0.0017),
          [j < 2 ? 0xffb12d : 0xff3020, 13, 1.4],
          [t, 0, t, 1]
        )
      }
    }
  } else if (model === 5) {
    // Twelve shift lamps on the flat upper edge. The centre pair changes
    // last, so a driver can see the two banks converge with increasing RPM.
    band(top - 0.316, 0.632, 0.001, carbon, 20)
    for (const d of [-1, 1]) {
      band(top + d * 0.33, d * 0.053, 0.0011, light(color), 4)
      for (let i = 0; i < 6; i++) {
        const t = (i + 0.5) / 6
        const a = top + d * (0.268 - 0.047 * i)
        b.grid(
          2,
          4,
          (u, v) => point(a + 0.035 * (u - 0.5), 1.29 + 0.62 * v, 0.0016),
          [i >= 5 ? 0xff362d : i >= 3 ? 0xffcc36 : 0x5df5bc, 13, 1.23],
          [t, 0, t, 1]
        )
      }
    }
  } else if (model === 3) {
    // A wide fluorescent centre stripe stays legible on wet stages.
    band(top - 0.051, 0.102, 0.001, light(0xeaff56), 6)
    for (const d of [-1, 1]) band(top + d * 0.073, d * 0.031, 0.001, light(color, 0.92))
  } else if (model === 1) {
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
    const width = model === 2 ? 0.025 : model === 4 ? 0.036 : model === 0 ? 0.041 : 0.055
    band(top - width, width * 2, 0.00084, model === 0 ? [0xf4e531, 15, 1.65] : light(color, 0.93), 6)
    for (const side of [-1, 1]) band(top + side * (width + 0.02), side * 0.015, 0.00073, steel)
  }
}

const recess: Surface = [0x0b0e19, finish.cavity]
const graphite: Surface = [0x414a59, 1]
const anodized: Surface = [0xb6c1ca, 1]

// The R7 uses a pair of cast wings. Each carries a recessed rocker bank
// and one thumb switch. The polished roll dies into the grip at the rim.
function r7Wing(b: Batch, d: number, radius: number) {
  const color = accent[0]
  const section = (u: number, v: number, h: number): V => {
    const flare = Math.sin(Math.PI * u)
    return [
      d * mix(0.036, radius - 0.003, u),
      -0.001 - 0.019 * u + (0.028 + 0.004 * flare - 0.006 * u) * v,
      h + 0.003 * flare - 0.005 * u,
    ]
  }
  const strip = (y: number, z: number, endY: number, endZ: number, s: Surface) =>
    b.grid(10, 1, (u, v) => section(u, mix(y, endY, v), mix(z, endZ, v)), s)
  strip(1, -0.011, 1, 0.011, graphite)
  strip(1, 0.011, 0.94, 0.016, anodized)
  strip(0.94, 0.016, 0.84, 0.017, steel)
  strip(0.84, 0.017, 0.78, 0.015, graphite)
  strip(0.78, 0.015, -0.83, 0.015, carbon)
  strip(-0.83, 0.015, -0.905, 0.016, light(color, 0.72))
  strip(-0.905, 0.016, -1, 0.013, steel)
  strip(-1, 0.013, -1, -0.011, graphite)

  const pod = (x: number, y: number, z: number): V => [d * (0.106 + x), y - 0.011 - 0.143 * x, z + 0.015 - 0.05 * x]
  surround(
    b,
    pod,
    0.084,
    0.041,
    0.012,
    -0.003,
    [
      [0.001, 0.004, recess],
      [0.002, 0.0055, graphite],
      [0.004, 0.004, [0x292e3a, finish.rubber]],
    ],
    recess
  )
  const x = d * 0.087
  const y = -0.008
  const lip = (r: number, depth: number, end: number, high: number, surface: Surface) =>
    b.grid(
      24,
      1,
      (u, v) => {
        const radius = mix(r, end, v)
        return [x + radius * Math.cos(TAU * u), y + radius * Math.sin(TAU * u), mix(depth, high, v)]
      },
      surface
    )
  lip(0.016, 0.019, 0.0157, 0.025, graphite)
  lip(0.0157, 0.025, 0.014, 0.027, anodized)
  lip(0.014, 0.027, 0.013, 0.026, graphite)
  lip(0.013, 0.026, 0.0118, 0.025, light(color, 0.93))
  lip(0.0118, 0.025, 0.0107, 0.028, graphite)
  lip(0.0107, 0.028, 0.0001, 0.029, [0x252b33, finish.rubber])
  face(b, x, y, 0.0293, 0.011, 0.0018, light(0xe7f7ff))
  if (d > 0) face(b, x, y, 0.0294, 0.0018, 0.011, light(0xe7f7ff))

  // Each switch has a dished face and a backlit pressure bar. The three
  // UV thresholds must stay fixed as the wheel turns under the driver's eye.
  for (let i = 0; i < 3; i++) {
    const key = (x: number, y: number, z: number) => pod(0.017 + x, (1 - i) * 0.011 + y, z)
    surround(
      b,
      key,
      0.032,
      0.0102,
      0.0028,
      0.004,
      [
        [0.0006, 0.008, graphite],
        [0.0017, 0.009, [0x737e8f, 1]],
      ],
      [0x252932, finish.rubber]
    )
    const t = 1 - (i + 0.5) / 3
    const led: Surface = [d < 0 ? 0xff422e : color, d < 0 ? 21 : 22, 1.22]
    b.grid(1, 1, (u, v) => key(-0.001 + 0.012 * u, (v - 0.5) * 0.0027, 0.0093), led, [t, 0, t, 1])
    for (let j = 0; j < 3; j++)
      b.grid(1, 1, (u, v) => key(-0.011 + 0.0028 * j + 0.0011 * u, (v - 0.5) * 0.004, 0.0096), steel)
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
    if (model === 0) {
      // Fork around the number plate, widening into the flat base.
      const fork = (u: number, v: number, relief: number): V => {
        const h = 0.105 * u
        const flare = Math.pow(2 * u - 1, 2)
        return [d * (0.033 + 0.012 * flare + v * (0.011 + 0.004 * flare)), -0.044 - h, 0.013 - 0.008 * u + relief]
      }
      b.grid(10, 1, (u, v) => fork(u, 2 * v - 1, 0), carbon)
      for (const side of [-1, 1]) {
        b.grid(10, 1, (u, v) => fork(u, side * (1 + 0.21 * v), -0.003 * v), side > 0 ? steel : graphite)
        b.grid(10, 1, (u, v) => fork(u, side * 1.21, -0.003 - 0.017 * v), graphite)
      }
      continue
    }
    const root = d * [0.034, 0.067, 0.014, 0.021, 0.058, 0.068][model]
    b.beam(
      [d * 0.036, -0.028, -0.002],
      [root, bottom, -0.006],
      0.021,
      0.034,
      model === 2 || model === 4 ? steel : carbon
    )
    b.beam(
      [d * 0.049, -0.044, 0.011],
      [root + d * 0.011, bottom, 0.006],
      0.005,
      0.004,
      model === 1 || model === 5 ? light(accent[model], 0.8) : steel
    )
  }
  // Engraved racing number between the lower spokes.
  const h = -0.081
  bezel(
    b,
    0,
    h,
    0.013,
    model === 1 || model === 5 ? 0.115 : 0.089,
    0.027,
    0.01,
    model === 2 || model === 4 ? steel : carbon,
    0.41
  )
  bezel(b, 0, h, 0.016, 0.048, 0.023, 0.004, light(0x05070c))
  const num = cars[model].number
  for (let i = 0; i < 2; i++) {
    const n = Number(num[i])
    face(b, (i - 0.5) * 0.011, h, 0.017, 0.013, 0.019, [accent[model], 4], [n / 12, 0.75, (n + 1) / 12, 1])
  }
}

// Twin illuminated pressure ladders flank the RS pushbuttons and the LM
// rotary dials. The left and right thresholds use the actual pedal travel.
function wheelSwitches(b: Batch, model: number, d: number) {
  const rally = model === 3
  const x = d * 0.112
  const color = d < 0 ? 0xff4939 : accent[model]
  const y = rally ? -0.012 : -0.023
  bezel(b, x, y, 0.022, 0.089, rally ? 0.066 : 0.058, 0.013, black, rally ? 0.29 : 0.41)
  if (rally) {
    for (const offset of [-1, 1]) {
      const k = x + d * 0.014 * offset
      b.tube([k, y, 0.022], [k, y, 0.029], 0.012, steel, 12)
      b.tube([k, y, 0.029], [k, y, 0.034], 0.0095, offset > 0 ? [color, 15] : hide, 16)
      face(b, k, y, 0.035, 0.008, 0.0018, light(0xf0f3ff))
      if (offset > 0) face(b, k, y, 0.035, 0.0018, 0.008, light(0xf0f3ff))
    }
  } else {
    b.tube([x, y, 0.022], [x, y, 0.037], 0.018, [d < 0 ? 0xca3625 : 0x357d85, 1], 12, 0.015)
    b.ring([x, y, 0.038], 0.015, 0.011, steel, 24)
    b.tube([x, y, 0.037], [x, y, 0.039], 0.011, hide, 24)
    face(b, x, y + 0.007, 0.04, 0.003, 0.007, light(0xf9fbff))
    for (let j = -3; j <= 3; j++) {
      const a = (j * TAU) / 10
      const tick = (r: number): V => [x + r * Math.sin(a), y + r * Math.cos(a), 0.023]
      b.beam(tick(0.02), tick(0.025), 0.0018, 0.0018, j === 0 ? light(color) : steel)
    }
  }
  for (let i = 0; i < 5; i++) {
    const t = (i + 0.5) / 5
    const k = x + d * (rally ? 0.011 * (i - 2) : 0.031)
    const h = y + (rally ? 0.022 : 0.009 * (i - 2))
    face(b, k, h, 0.024, rally ? 0.008 : 0.004, rally ? 0.004 : 0.006, [color, d < 0 ? 21 : 22, 1.3], [t, 0, t, 1])
  }
}

function hub(b: Batch, model: number, radius: number) {
  const color = accent[model]
  for (const d of [-1, 1]) {
    if (model === 0) {
      r7Wing(b, d, radius)
      continue
    }
    const skin = model === 2 || model === 4 ? steel : carbon
    // Keys sit on the sloped spokes, within reach of the driver's thumbs.
    const tip = radius - 0.004
    // Sweep the LM spokes down to clear the gauges at full lock.
    const drop = model === 5 ? 0.014 : 0
    b.beam([d * 0.041, -0.003 - drop, 0.004], [d * tip, -0.032 - drop, 0], 0.026, 0.058, skin)
    b.beam([d * 0.049, 0.024 - drop, 0.017], [d * 0.16, -0.001 - drop, 0.014], 0.006, 0.006, steel)
    b.beam(
      [d * 0.054, -0.031 - drop, 0.018],
      [d * 0.158, -0.05 - drop, 0.014],
      0.005,
      0.005,
      model === 2 || model === 4 ? steel : light(color, 0.83)
    )
    if (model === 2) {
      for (let i = 0; i < 3; i++) {
        const x = d * (0.086 + 0.027 * i),
          y = -0.008 - i * 0.006
        b.tube([x, y, 0.015], [x, y, 0.021], 0.0102, black, 18)
        b.ring([x, y, 0.022], 0.0115, 0.0098, steel, 16)
      }
    } else if (model === 4) {
      // A recessed black slot runs along each polished S9 spoke.
      b.beam([d * 0.07, -0.007, 0.017], [d * 0.16, -0.027, 0.014], 0.004, 0.024, black)
      b.beam([d * 0.073, -0.007, 0.019], [d * 0.157, -0.026, 0.016], 0.003, 0.005, light(color, 0.9))
      for (const u of [0.069, 0.16]) {
        const y = 0.008 - 0.219 * u
        b.tube([d * u, y, 0.012], [d * u, y, 0.021], 0.012, black, 16)
        b.ring([d * u, y, 0.022], 0.011, 0.008, steel, 16)
      }
    } else if (model === 3 || model === 5) wheelSwitches(b, model, d)
    else spokeKeys(b, d, color)
  }
  // Rolled leather horn boss with a machined metal inset and model badge.
  const curve = [0.84, 0.47, 1, 0.38, 0.95, 0.22][model]
  const width = [0.133, 0.128, 0.114, 0.136, 0.125, 0.14][model]
  const height = model === 5 ? 0.087 : model === 1 ? 0.104 : 0.114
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
    model === 2 || model === 4
      ? 0x432923
      : model === 1 || model === 5
        ? carbon
        : model === 0
          ? [0x303542, 15]
          : hide,
    curve
  )
  if (model === 5) {
    // Compact rectangular boss with a cyan/amber stripe on either side.
    bezel(b, 0, 0, 0.051, 0.107, 0.061, 0.008, steel, 0.22)
    bezel(b, 0, 0, 0.053, 0.102, 0.056, 0.004, light(0x05070c), 0.22)
    face(b, 0, 0, 0.054, 0.063, 0.032, [color, 4], [0.354, 0.023, 0.646, 0.227])
    for (const d of [-1, 1]) {
      face(b, 0.042 * d, 0, 0.054, 0.004, 0.034, light(d < 0 ? 0xffaa42 : 0x37ffe5))
      for (const v of [-1, 1]) b.tube([d * 0.056, 0.029 * v, 0.044], [d * 0.056, 0.029 * v, 0.05], 0.003, steel, 6)
    }
    return
  }
  if (model === 0) {
    // The badge sits under a shallow domed lens inside the machined lip.
    // Project the mark from the face so the lettering stays straight.
    const r = 0.0325
    b.grid(
      12,
      12,
      (u, v) => {
        const sx = u * 2 - 1
        const sy = v * 2 - 1
        const x = sx * Math.sqrt(1 - 0.5 * sy * sy)
        const y = sy * Math.sqrt(1 - 0.5 * sx * sx)
        return [r * x, r * y, 0.055 - 0.0036 * (x * x + y * y)]
      },
      [0x131b27, finish.badge],
      ([x, y]) => [x / r, y / r]
    )
    b.tube([0, 0, 0.044], [0, 0, 0.051], 0.034, graphite, 48)
    b.tube([0, 0, 0.047], [0, 0, 0.05], 0.038, graphite, 48, 0.037, false)
    b.tube([0, 0, 0.05], [0, 0, 0.0525], 0.037, anodized, 48, 0.035, false)
    b.tube([0, 0, 0.0525], [0, 0, 0.0505], 0.035, graphite, 48, 0.0338, false)
  } else {
    b.tube([0, 0, 0.044], [0, 0, 0.051], 0.037, light(0x05070c), 42)
    b.ring([0, 0, 0.052], 0.037, 0.034, steel, 48)
    face(b, 0, 0, 0.053, 0.052, 0.028, [color, 4], [0.354, 0.023, 0.646, 0.227])
  }
  b.ring([0, 0, 0.052], 0.033, 0.0318, light(color, 0.85), 48)
  for (let i = 0; i < 36; i++) {
    const a = (i * TAU) / 36
    if (i % 6 === 3) continue
    const tick = (r: number): V => [r * Math.cos(a), r * Math.sin(a), 0.048]
    b.beam(tick(0.039), tick(i % 3 ? 0.0403 : 0.042), 0.001, 0.0012, steel)
  }
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) * TAU) / 6
    const x = Math.cos(a) * 0.044,
      y = Math.sin(a) * 0.044
    b.tube([x, y, 0.044], [x, y, 0.048], 0.0036, steel, 6)
    b.tube([x, y, 0.048], [x, y, 0.049], 0.0018, black, 6)
  }
}

// The SP's three pressed spokes share a rolled cutout and a riveted horn
// button. Keep the chrome lip around each slot proud of the recessed inset.
function touringHub(b: Batch, radius: number) {
  for (const angle of [-0.184, Math.PI + 0.184, -Math.PI * 0.5]) {
    const c = Math.cos(angle),
      s = Math.sin(angle)
    const point = (r: number, w: number, z: number): V => [c * r - s * w, s * r + c * w, z - 0.082 * r]
    const edge = (u: number, v: number): V =>
      point(0.032 + u * (radius - 0.036), (2 * v - 1) * (0.027 - 0.008 * u), 0.021)
    b.grid(12, 2, edge, [0xc4b9ac, 1])
    for (const side of [0, 1]) {
      b.grid(
        12,
        2,
        (u, v) => {
          const p = edge(u, side)
          p[2] -= v * 0.017
          return p
        },
        [0x595664, 1]
      )
    }
    const slot = (u: number, scale: number, z: number) => {
      const a = TAU * u
      const r = 0.051 * Math.cos(a)
      return point(0.113 + scale * r, 0.012 * scale * Math.sin(a) * (1 - 3 * r), z)
    }
    b.grid(28, 1, (u, v) => slot(u, 1 - v * 0.185, 0.023 - v * 0.001), steel)
    b.grid(28, 2, (u, v) => slot(u, 0.815 - v * 0.814, 0.022), black)
    b.beam(point(0.079, 0, 0.023), point(0.143, 0, 0.023), 0.002, 0.002, [0x74513d, 1])
  }
  b.tube([0, 0, -0.015], [0, 0, 0.034], 0.053, [0xb1a494, 1], 42, 0.049)
  b.ring([0, 0, 0.035], 0.048, 0.038, [0x372321, 15], 48)
  for (let i = 0; i < 6; i++) {
    const a = (TAU * i) / 6
    const x = 0.043 * Math.cos(a),
      y = 0.043 * Math.sin(a)
    b.tube([x, y, 0.035], [x, y, 0.037], 0.0031, steel, 8)
    face(b, x, y, 0.0375, 0.0038, 0.0009, black)
  }
  b.tube([0, 0, 0.034], [0, 0, 0.047], 0.038, black, 36, 0.035)
  b.ring([0, 0, 0.048], 0.035, 0.032, [0xdbc5a4, 1], 42)
  b.ring([0, 0, 0.048], 0.031, 0.029, light(accent[6], 0.78), 42)
  face(b, 0, 0, 0.049, 0.047, 0.026, [0xffe8bc, 4], [0.354, 0.023, 0.646, 0.227])
}

// The XR's carbon yoke drops the spokes below the digits at full lock.
// Pressure strips read the pedals on the corresponding side of the hub.
function racingHub(b: Batch, radius: number, bottom: number) {
  const lime = accent[7]
  for (const d of [-1, 1]) {
    b.beam([d * 0.035, -0.014, 0], [d * (radius - 0.003), -0.044, 0], 0.023, 0.052, carbon)
    b.beam([d * 0.032, -0.034, 0], [d * 0.09, bottom, -0.003], 0.016, 0.028, carbon)
    b.beam([d * 0.042, -0.047, 0.011], [d * 0.084, bottom, 0.007], 0.003, 0.006, light(lime, 0.78))
    bezel(b, d * 0.108, -0.031, 0.018, 0.092, 0.047, 0.015, black, 0.25)
    const x = d * 0.132
    b.tube([x, -0.031, 0.015], [x, -0.031, 0.027], 0.016, steel, 12, 0.013)
    b.tube([x, -0.031, 0.027], [x, -0.031, 0.031], 0.011, d < 0 ? 0xbe2627 : 0xa5b81a, 16)
    face(b, x, -0.031, 0.032, 0.012, 0.002, light(0xfff4e1))
    if (d > 0) face(b, x, -0.031, 0.032, 0.002, 0.012, light(0xfff4e1))
    for (let i = 0; i < 5; i++) {
      const t = (i + 0.5) / 5
      face(
        b,
        d * (0.077 + 0.007 * i),
        -0.031,
        0.02,
        0.0048,
        0.008 + t * 0.012,
        [d < 0 ? 0xff3727 : lime, d < 0 ? 21 : 22, 1.1],
        [t, 0, t, 1]
      )
    }
  }
  bezel(b, 0, -0.009, 0.03, 0.141, 0.089, 0.039, carbon, 0.34)
  bezel(b, 0, -0.009, 0.04, 0.124, 0.072, 0.024, [0x464650, 1], 0.3)
  bezel(b, 0, -0.009, 0.045, 0.118, 0.065, 0.017, black, 0.28)
  face(b, 0, -0.009, 0.046, 0.068, 0.033, [lime, 4], [0.354, 0.023, 0.646, 0.227])
  for (const d of [-1, 1])
    for (let i = 0; i < 2; i++) {
      const x = d * (0.041 + 0.009 * i)
      b.beam([x, -0.02, 0.047], [x + d * 0.006, 0.002, 0.047], 0.001, 0.004, light(i ? 0xff3823 : lime))
    }
}

export function steering(b: Batch, model: number) {
  const start = b.count
  const { scale, radius, bottom, point } = wheelProfile(model)
  rim(b, model, point)
  if (isRoadster(model)) {
    if (model === 6) touringHub(b, radius)
    else racingHub(b, radius, bottom)
  } else {
    bridge(b, model, bottom)
    hub(b, model, radius)
  }
  b.scaleFrom(start, scale)
}
