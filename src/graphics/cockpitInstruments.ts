import { TAU } from '../game/math'
import { cabinMounts, floorHeight, instrumentScale, profiles, wheelMount } from './carProfile'
import type { Batch, Surface, V } from './mesh'
import {
  accent,
  bezel,
  black,
  carbon,
  consoleFrame,
  face,
  hide,
  light,
  navigationFrame,
  pedals,
  steel,
} from './interior'

// The instrument height keeps the digits in the opening of each wheel
// through a full turn. Offsets align the gear and boost with the side pods.
const clusters = [
  { y: -0.326, left: -0.08, right: 0.082, segments: 27 },
  { y: -0.303, left: -0.08, right: 0.082, segments: 27 },
  { y: -0.321, left: -0.093, right: 0.094, segments: 21 },
  { y: -0.316, left: -0.08, right: 0.082, segments: 18 },
  { y: -0.324, left: -0.097, right: 0.097, segments: 25 },
  { y: -0.307, left: -0.078, right: 0.078, segments: 8, drop: 0.012 },
  { y: -0.319, left: -0.105, right: 0.105, segments: 29, drop: 0.008 },
  { y: -0.306, left: -0.08, right: 0.08, segments: 28, drop: 0.014 },
]

// The VX and LM use a chamfered surround on their binnacles.
function wedge(b: Batch, x: number, y: number, z: number, w: number, h: number, depth: number, s: Surface) {
  const edge = (i: number, t: number): V => {
    const k = i < 4 ? 1 : -1
    const u = i < 4 ? i : 7 - i
    return [
      x + k * ([0.445, 0.5, 0.419, 0.359][u] * w - t * depth),
      y + ([0.5, 0.374, -0.38, -0.5][u] * h - (u < 2 ? t : -t) * depth),
      z - (1 - t) * depth,
    ]
  }
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8
    b.quad(edge(i, 0), edge(j, 0), edge(j, 1), edge(i, 1), s)
    b.tri([x, y, z], edge(i, 1), edge(j, 1), s)
  }
}

// A deep brushed-metal drum stands between two shallower auxiliary pods.
// The SP's analogue needle sweeps the scale outside the digital readout.
function touringDials(b: Batch, y: number, z: number) {
  const { left, right, drop = 0 } = clusters[6]
  for (const x of [left, right, 0]) {
    const cy = x ? y - drop : y,
      radius = x ? 0.047 : 0.081
    const front = z - (x ? 0.003 : 0)
    b.tube([x, cy, z - 0.051], [x, cy, front - 0.005], radius + 0.009, [0x55291f, 15], 40, radius + 0.005)
    b.tube([x, cy, front - 0.006], [x, cy, front], radius + 0.005, light(0x05070c), 40, radius)
    b.ring([x, cy, front + 0.0008], radius + 0.004, radius - 0.001, [0xd4c9b8, 1], 48)
    b.ring([x, cy, front + 0.001], radius - 0.002, radius - 0.0035, light(0xffeaba, 0.82), 48)
    if (x) continue
    for (let j = -12; j <= 12; j++) {
      const a = j * 0.118
      const tick = (r: number): V => [Math.sin(a) * r, y + Math.cos(a) * r, front + 0.002]
      b.beam(tick(j % 3 ? 0.073 : 0.07), tick(0.076), 0.001, 0.0016, light(j > 8 ? 0xff4433 : 0xffedcf))
    }
    // Store the sweep pivot in UV. The live needle stays in this batch.
    const start = b.count
    b.quad(
      [-0.003, y + 0.054, front + 0.004],
      [0.003, y + 0.054, front + 0.004],
      [0.001, y + 0.076, front + 0.004],
      [-0.001, y + 0.076, front + 0.004],
      [0xff4c25, 27, 1.55]
    )
    b.setUVFrom(start, 0, y)
  }
}

function binnacle(b: Batch, model: number, y: number, z: number) {
  const screen = light(0x05070c)
  if (model === 6) touringDials(b, y, z)
  else if (model === 7) {
    // A sun hood over a single wide display. The outer bars flank the
    // two small gauges, leaving an uninterrupted shift ribbon above them.
    wedge(b, 0, y, z - 0.01, 0.416, 0.148, 0.016, carbon)
    wedge(b, 0, y, z - 0.004, 0.388, 0.135, 0.007, [0x555961, 1])
    wedge(b, 0, y, z, 0.377, 0.125, 0.004, screen)
    b.box(0, y + 0.071, z - 0.003, 0.362, 0.008, 0.051, carbon)
    for (const d of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        const x = d * (0.122 + j * 0.009)
        b.beam(
          [x, y - 0.022, z + 0.002],
          [x + d * 0.014, y + 0.021, z + 0.002],
          0.0015,
          0.004,
          light(j === 0 ? accent[7] : 0xff3822, 0.94 - j * 0.2)
        )
      }
      b.beam([d * 0.061, y - 0.038, z + 0.001], [d * 0.052, y + 0.019, z + 0.001], 0.0014, 0.0015, [0x778394, 1])
    }
  } else if (model === 3) {
    // A bolted rally computer with a hood over the flat shift bar.
    bezel(b, 0, y, z - 0.009, 0.377, 0.174, 0.029, carbon, 0.11)
    bezel(b, 0, y, z - 0.004, 0.36, 0.151, 0.013, [0x546663, 1], 0.12)
    bezel(b, 0, y, z, 0.34, 0.137, 0.009, screen, 0.11)
    b.box(0, y + 0.081, z + 0.002, 0.364, 0.008, 0.033, carbon)
    for (const d of [-1, 1]) {
      for (const v of [-1, 1])
        b.tube([d * 0.177, y + v * 0.06, z - 0.005], [d * 0.177, y + v * 0.06, z], 0.004, steel, 6)
      for (let j = 0; j < 3; j++)
        face(b, d * 0.144, y + 0.024 - 0.021 * j, z + 0.002, 0.011, 0.012, light(accent[model], 0.96 - 0.21 * j))
    }
  } else if (model === 4) {
    // Twin brushed drums frame a recessed central speedometer. Leave the
    // space between the rings clear even at three digits and full boost.
    bezel(b, 0, y, z - 0.014, 0.33, 0.179, 0.031, 0x3b241d, 0.52)
    bezel(b, 0, y, z - 0.008, 0.312, 0.158, 0.014, steel, 0.48)
    bezel(b, 0, y, z - 0.004, 0.307, 0.148, 0.011, screen, 0.46)
    const { left, right } = clusters[model]
    for (const x of [left, right]) {
      b.ring([x, y, z], 0.05, 0.046, steel, 44)
      b.ring([x, y, z + 0.001], 0.044, 0.042, light(accent[model], 0.82), 44)
      for (let j = -5; j <= 5; j++) {
        const a = j * 0.19
        const tick = (r: number): V => [x + r * Math.sin(a), y + r * Math.cos(a), z + 0.002]
        b.beam(tick(j % 2 ? 0.038 : 0.035), tick(0.041), 0.0018, 0.0018, light(0xffe2bc, 0.92))
      }
    }
  } else if (model === 5) {
    // The LM's flat rim leaves a narrow strip for the two shift banks.
    // Keep the speed centred, with the smaller readouts a little lower.
    wedge(b, 0, y, z - 0.008, 0.36, 0.145, 0.017, carbon)
    wedge(b, 0, y, z - 0.004, 0.345, 0.134, 0.005, [0x7f789a, 1])
    wedge(b, 0, y, z, 0.336, 0.127, 0.004, screen)
    for (const d of [-1, 1]) {
      b.beam(
        [d * 0.052, y + 0.013, z + 0.002],
        [d * 0.052, y - 0.035, z + 0.002],
        0.002,
        0.002,
        light(accent[model], 0.66)
      )
    }
  } else if (model === 2) {
    // Overlapping chrome pods. All three digital readouts sit just inside
    // the raised bezels, with the tachometer in the larger centre drum.
    for (const d of [-1, 1, 0]) {
      const x = d * 0.095,
        r = d ? 0.052 : 0.065,
        front = d ? z - 0.003 : z
      bezel(b, x, y, front - 0.002, 2 * r + 0.012, 2 * r + 0.012, 0.026, 0x38282a, 1)
      b.ring([x, y, front], r, r - 0.004, steel, 44)
      b.ring([x, y, front + 0.001], r - 0.005, r - 0.0065, light(0xf1d3a9, 0.76), 44)
      const edge = (i: number): V => [
        x + r * Math.cos((TAU * i) / 44),
        y + r * Math.sin((TAU * i) / 44),
        front - 0.001,
      ]
      for (let i = 0; i < 44; i++) b.tri([x, y, front - 0.001], edge(i), edge(i + 1), screen)
    }
  } else if (model === 1) {
    wedge(b, 0, y, z - 0.012, 0.436, 0.176, 0.017, carbon)
    wedge(b, 0, y, z - 0.006, 0.411, 0.155, 0.005, steel)
    wedge(b, 0, y, z, 0.396, 0.144, 0.004, screen)
    for (const d of [-1, 1])
      for (let i = 0; i < 3; i++) {
        const x = d * (0.155 + 0.012 * i)
        b.quad(
          [x, y + 0.049, z + 0.001],
          [x + d * 0.006, y + 0.049, z + 0.001],
          [x - d * 0.009, y - 0.003, z + 0.001],
          [x - d * 0.015, y - 0.003, z + 0.001],
          light(accent[model], 0.9 - 0.21 * i)
        )
      }
  } else {
    bezel(b, 0, y, z - 0.012, 0.428, 0.185, 0.037, carbon, 0.15)
    bezel(b, 0, y, z - 0.004, 0.403, 0.165, 0.016, steel, 0.17)
    bezel(b, 0, y, z, 0.389, 0.156, 0.009, screen, 0.16)
    for (const d of [-1, 1]) {
      b.beam(
        [d * 0.187, y + 0.06, z + 0.002],
        [d * 0.157, y - 0.054, z + 0.002],
        0.007,
        0.007,
        light(accent[model], 0.76)
      )
      b.beam(
        [d * 0.171, y + 0.06, z + 0.002],
        [d * 0.141, y - 0.054, z + 0.002],
        0.003,
        0.003,
        light(accent[model], 0.63)
      )
    }
  }
}

// Send one threshold per segment to the shader. The LM has two banks
// running from the outside in and shares a threshold for each pair.
function tachometer(b: Batch, model: number, y: number, z: number) {
  const n = clusters[model].segments
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n
    const color =
      model === 7 ? (t < 0.58 ? 0xff5331 : 0xffaa36) : model === 3 && t > 0.63 ? 0xeaff56 : accent[model]
    const paint: Surface = [t > 0.81 ? 0xff3248 : color, 13, 1.25]
    if (model === 5) {
      for (const d of [-1, 1])
        face(b, d * (0.109 - 0.056 * t), y + 0.021 + 0.007 * t, z, 0.0054, 0.007, paint, [t, 0, t, 1])
      continue
    }
    const mark = (side: number, tip: number): V => {
      const a = 2 * t - 1 + (side * 0.78) / n
      if (model === 6) {
        const r = 0.061 + 0.006 * tip
        return [Math.sin(a * 1.416) * r, y + Math.cos(a * 1.416) * r, z]
      }
      if (model === 7) return [0.133 * a + 0.004 * tip, y + 0.031 + tip * (0.006 + 0.007 * t), z]
      if (model === 3) return [0.095 * a, y + 0.036 + 0.01 * tip - 0.005 * Math.floor(Math.abs(a) * 1.5), z]
      if (model === 4) return [0.065 * a, y + 0.046 - 0.009 * a * a + tip * 0.009, z]
      if (model === 2) {
        const r = 0.047 + 0.008 * tip
        return [Math.sin(a * 1.025) * r, y + Math.cos(a * 1.025) * r, z]
      }
      if (model === 1) return [0.069 * a + 0.003 * tip, y + 0.029 + tip * (0.007 + Math.floor(i / 7) * 0.0016), z]
      return [0.086 * a, y + 0.04 - 0.011 * a * a + tip * 0.009, z]
    }
    b.quad(mark(-1, 0), mark(1, 0), mark(1, 1), mark(-1, 1), paint, [t, 0, t, 1])
  }
}

function cluster(b: Batch, model: number) {
  const color = accent[model]
  const z = -0.817
  const { y, left, right, drop = 0 } = clusters[model]
  binnacle(b, model, y, z)
  tachometer(b, model, y, z + 0.003)
  const sides = y - drop
  const warm = model === 2 || model === 4 || model === 6
  const label = warm ? 0xf0d8b4 : 0xd4dfed
  // Trim the empty margins of the atlas cells. Each quad has an opaque
  // background, so overlapping cells can cut a neighbour's last stroke.
  const text = (i: number, x: number, h: number, w: number, col: number) =>
    face(b, x, h, z + 0.004, w, 0.014, [col, 4], [i * 0.25, 0.544, (i + 1) * 0.25, 0.706])
  const digit = (id: number, x: number, h: number, w: number, col: number) =>
    face(b, x, h, z + 0.005, w * 0.76, w * 1.342, [col, id, 1.25], [0.12, 0.11, 0.88, 0.89])
  const speed = y + (model === 2 ? -0.002 : 0.001)
  for (let i = 0; i < 3; i++) digit(5 + i, (i - 1) * 0.032, speed, 0.039, warm ? 0xffecd2 : 0xe5f4ff)
  digit(8, left, sides + 0.003, 0.033, color)
  for (let i = 0; i < 3; i++) digit(9 + i, right - 0.006 + (i - 1) * 0.017, sides + 0.006, 0.022, 0x89f6ff)
  text(0, left, sides - 0.026, 0.051, label)
  text(1, 0, y - (model === 2 ? 0.035 : model === 5 ? 0.033 : 0.034), model === 5 ? 0.055 : 0.064, label)
  text(2, right, sides - 0.027, 0.051, 0x61eaff)
  face(b, right + 0.027, sides + 0.004, z + 0.005, 0.0136, 0.019, [0x89f6ff, 12], [0.843, 0.544, 0.907, 0.706])
  for (let i = 0; i < 11; i++) {
    const t = (i + 0.5) / 11
    face(b, right + (i - 5) * 0.0046, sides - 0.014, z + 0.004, 0.0037, 0.0048, [0x19deff, 14, 1.4], [t, 0, t, 1])
  }
}

function outlet(b: Batch, x: number, y: number, z: number, w: number, model: number) {
  const g = consoleFrame,
    color = accent[model]
  if (model === 3 || model === 4) {
    const rally = model === 3
    const h = rally ? 0.081 : 0.06
    const radius = rally ? 0.13 : 0.5
    bezel(b, x, y, z - 0.004, w + 0.014, h + 0.013, 0.01, [rally ? 0x677d7b : 0xa89a8b, g + 1], radius)
    bezel(b, x, y, z, w, h, 0.01, [black, g], radius)
    if (rally)
      for (let i = -2; i <= 2; i++) b.box(x + i * w * 0.16, y, z + 0.002, 0.004, h - 0.011, 0.004, [0x525b60, g])
    for (let i = -2; i <= 2; i++) {
      const span = w - (rally ? 0.012 : 0.013 + 0.007 * i * i)
      b.box(x, y + i * h * 0.156, z + 0.004, span, 0.004, 0.006, [rally ? 0x829296 : 0xac9f8d, g + 1])
    }
    b.box(x, y, z + 0.009, 0.039, 0.012, 0.008, [0x393945, g])
    b.box(x, y, z + 0.014, 0.027, 0.003, 0.002, [color, g + 3])
  } else if (model === 5) {
    const r = Math.min(0.054, w * 0.49)
    b.tube([x, y, z - 0.023], [x, y, z], r, [black, g], 8)
    b.ring([x, y, z + 0.002], r, r - 0.006, [0x8e8ca4, g + 1], 8)
    b.ring([x, y, z + 0.003], r - 0.008, r - 0.011, [color, g + 3, 0.82], 8)
    for (let i = -2; i <= 2; i++)
      b.box(x + 0.01 * i, y, z + 0.002, 0.005, 0.066 - Math.abs(i) * 0.009, 0.004, [0x4c4964, g])
    b.box(x, y, z + 0.006, 0.045, 0.006, 0.003, [0x9395ab, g + 1])
  } else if (model === 6) {
    // Chrome eyeball outlets with horizontal vanes and a knurled dial.
    const r = w * 0.5
    b.tube([x, y, z - 0.028], [x, y, z], r + 0.005, [0x512a23, g + 15], 32, r)
    b.ring([x, y, z + 0.001], r, r - 0.005, [0xd4c9b8, g + 1], 36)
    b.ring([x, y, z + 0.001], r - 0.005, 0.001, [black, g], 36)
    for (let j = -3; j <= 3; j++) {
      const h = j * 0.203
      b.box(x, y + h * r, z + 0.003, 2 * r * Math.sqrt(0.72 ** 2 - h * h), 0.0028, 0.003, [0x82786c, g + 1])
    }
    b.box(x, y, z + 0.006, 0.026, 0.007, 0.006, [0xc8c2b2, g + 1])
    b.box(x, y, z + 0.01, 0.015, 0.0018, 0.002, [color, g + 3, 0.81])
  } else if (model === 2) {
    const r = w * 0.5
    b.tube([x, y, z - 0.034], [x, y, z], r, [black, g], 32)
    b.ring([x, y, z + 0.001], r, r - 0.005, [0x9499b3, g + 1], 32)
    b.ring([x, y, z + 0.002], r - 0.006, r - 0.008, [color, g + 3, 0.8], 32)
    // Spiral vanes run from the central hub to the inner chrome lip.
    for (let j = 0; j < 9; j++) {
      const blade = (u: number, v: number): V => {
        const a = (TAU * j) / 9 + 0.49 * u + v * 0.45
        const radius = 0.008 + (r - 0.021) * u
        return [x + radius * Math.cos(a), y + radius * Math.sin(a), z + 0.004 - v * 0.003]
      }
      b.grid(3, 1, blade, [0x5d606d, g])
      b.grid(3, 1, (u, v) => blade(u, -0.12 * v), [0xa49892, g + 1])
    }
    b.tube([x, y, z], [x, y, z + 0.006], 0.012, [black, g], 16, 0.009)
    b.ring([x, y, z + 0.007], 0.009, 0.007, [0xdac6b4, g + 1], 16)
  } else if (model === 1 || model === 7) {
    wedge(b, x, y, z - 0.005, w + 0.012, 0.078, 0.007, [0x8a889b, g + 1])
    wedge(b, x, y, z, w, 0.068, 0.004, [black, g])
    for (let i = -4; i <= 4; i++) {
      const k = i * w * 0.093
      b.beam([x + k, y + 0.024, z + 0.002], [x + k * 0.87 - 0.006, y - 0.023, z + 0.002], 0.004, 0.006, [
        0x5b545f,
        g,
      ])
    }
    b.box(x, y, z + 0.006, w * 0.75, 0.006, 0.005, [0x9696a4, g + 1])
    b.box(x, y, z + 0.01, w * 0.39, 0.003, 0.005, [color, g + 3])
  } else {
    const h = 0.074
    bezel(b, x, y, z - 0.006, w + 0.016, h + 0.014, 0.014, [0x81889a, g + 1])
    bezel(b, x, y, z, w, h, 0.015, [black, g])
    for (let i = -2; i <= 2; i++)
      b.box(x, y + i * 0.011, z + 0.002, w - 0.028, 0.0035, 0.004, [i === 0 ? 0x697080 : 0x383b49, g])
    b.box(x, y, z + 0.007, 0.029, 0.009, 0.008, [0xa5afbe, g + 1])
    b.box(x, y, z + 0.012, 0.018, 0.002, 0.001, [color, g + 3])
  }
}

function navigation(b: Batch, model: number) {
  const g = navigationFrame
  const x = 0.426,
    y = -0.298,
    z = -0.786
  const color = accent[model]
  const radius = [0.18, 0.075, 0.28, 0.107, 0.222, 0.063, 0.257, 0.084][model]
  // The screen and its retaining lip are one assembly. The GT bolts through
  // the brushed surround, the VX clips into a shallow carbon recess.
  bezel(
    b,
    x,
    y,
    z - 0.007,
    0.393,
    0.192,
    0.017,
    [
      [0x626a7b, 0x40303a, 0xbcb3a8, 0x465e5a, 0xab9888, 0x454260, 0xd4c9b8, 0x34363e][model],
      g + (model === 1 || model === 5 || model === 7 ? 2 : 1),
    ],
    radius
  )
  bezel(b, x, y, z, 0.374, 0.175, 0.008, [black, g], radius)
  b.grid(3, 1, (u, v) => [x + (u - 0.5) * 0.333, y + (v - 0.5) * 0.148, z + 0.002 + u * 0.004], [color, g + 20])
  if (model === 0 || model === 4) b.box(x, y - 0.081, z + 0.002, 0.309, 0.003, 0.005, [color, g + 3, 0.79])
  for (const d of [-1, 1]) {
    if (model === 6) {
      const k = x + d * 0.178
      b.tube([k, y, z - 0.007], [k, y, z + 0.014], 0.012, [0xd4c9b8, g + 1], 16)
      b.tube([k, y, z + 0.014], [k, y, z + 0.017], 0.009, [black, g], 16)
      b.box(k, y + 0.005, z + 0.018, 0.0016, 0.006, 0.001, [color, g + 3])
      for (let i = -1; i <= 1; i++) b.box(k, y - 0.04 + 0.011 * i, z + 0.004, 0.01, 0.003, 0.004, [0x938678, g + 1])
    } else if (model === 7) {
      for (let i = 0; i < 3; i++) {
        const k = x + d * (0.17 + i * 0.006)
        b.beam([k, y - 0.07, z + 0.003], [k + d * 0.006, y + 0.07, z + 0.003], 0.003, 0.003, [
          i ? 0x53545e : color,
          g + (i ? 2 : 3),
        ])
      }
    } else if (model === 3) {
      const k = x + d * 0.181
      b.box(k, y, z + 0.002, 0.021, 0.175, 0.013, [0x273538, g + 2])
      for (const v of [-1, 1]) {
        b.tube([k, y + v * 0.073, z + 0.008], [k, y + v * 0.073, z + 0.011], 0.006, [0x9aabb0, g + 1], 6)
      }
      for (let j = -2; j <= 2; j++)
        b.box(k, y + 0.019 * j, z + 0.009, 0.012, 0.01, 0.006, [j ? 0x536366 : color, g + (j ? 1 : 3)])
    } else if (model === 5) {
      for (let j = 0; j < 8; j++) {
        const t = (j + 0.5) / 8
        face(
          b,
          x + d * 0.176,
          y + (t - 0.5) * 0.152,
          z + 0.003,
          0.008,
          0.014,
          [d < 0 ? 0xff5641 : 0x5dffc7, g + (d < 0 ? 21 : 22), 1.15],
          [t, 0, t, 1]
        )
      }
    } else if (model === 1) {
      for (let j = 0; j < 3; j++) {
        const k = x + d * (0.134 - 0.013 * j)
        b.beam([k, y - 0.085, z + 0.003], [k + d * 0.005, y - 0.078, z + 0.003], 0.003, 0.005, [
          color,
          g + 3,
          0.95 - 0.27 * j,
        ])
      }
    } else if (model === 2) {
      for (const v of [-1, 1]) {
        const k = x + d * 0.173,
          h = y + v * 0.059
        b.tube([k, h, z], [k, h, z + 0.003], 0.004, [0xbeafa3, g + 1], 8)
        b.box(k, h, z + 0.004, 0.005, 0.0015, 0.001, [black, g])
      }
    }
  }
}

function centreStack(b: Batch, model: number, trim: Surface, cx: number) {
  const color = accent[model],
    g = consoleFrame
  const floor = (floorHeight - cabinMounts[model].eye[1]) / instrumentScale(model)
  const deck = [-0.798, -0.778, -0.818, -0.81, -0.823, -0.765, -0.802, -0.747][model]
  const lining: Surface = [
    [0x1c1f29, 0x2c1e28, 0x362723, 0x1b2d32, 0x39251d, 0x262036, 0x542619, 0x22232c][model],
    g,
  ]
  // Recessed centre stack. Keep its lips behind the steering wheel, including
  // when the driver's eye moves laterally under braking.
  const tunnel = (u: number, v: number, bias = 0): V => {
    const bend = Math.max(0, 2 * v - 1) ** 3
    return [
      cx + (u - 0.5) * (0.402 - 0.067 * v ** 3),
      -0.366 - 0.5 * v + (0.866 + deck) * bend,
      -0.73 + 0.048 * v + 0.111 * v ** 3 + 0.047 * bend + bias,
    ]
  }
  b.grid(2, 12, tunnel, lining)
  // Continue horizontally between the seats. The narrower rear section
  // carries the padded armrest and shallow, ribbed phone tray.
  const front = tunnel(0, 1)[2]
  const sill = (u: number, v: number, y = deck): V => [
    cx + (u - 0.5) * (0.255 + 0.08 * (1 - v) ** 3),
    y,
    front + 0.67 * v,
  ]
  const arm = (u: number, v: number): V => [
    cx - 0.119 * Math.cos(u * Math.PI),
    deck +
      [0.09, 0.115, 0.075, 0.096, 0.102, 0.083, 0.078, 0.061][model] *
        Math.sin(u * Math.PI) ** 0.27 *
        Math.min(1, v * 6) ** 0.31,
    -0.287 + 0.417 * v,
  ]
  b.grid(2, 8, sill, lining)
  b.grid(18, 12, arm, trim)
  b.box(cx, deck + 0.002, front + 0.114, 0.23, 0.008, 0.174, [black, g + 24])
  for (let i = -4; i <= 4; i++)
    b.box(cx, deck + 0.006, front + 0.114 + i * 0.017, 0.201, 0.003, 0.007, [0x232330, g])
  for (const side of [0, 1]) {
    const sign = side ? -1 : 1
    b.grid(6, 12, (u, v) => tunnel(side + u * sign * 0.033, v, 0.002 + 0.004 * Math.sin(u * Math.PI)), [
      0x777d93,
      g + 1,
    ])
    b.grid(1, 12, (u, v) => tunnel(side + (0.034 + u * 0.008) * sign, v, 0.005), [color, g + 3, 0.66])
    // Side returns close the console against the under-dash panel.
    b.grid(1, 12, (u, v) => tunnel(side, v, -0.265 * u), [black, g])
    const foot = (p: V): V => [p[0], floor, p[2]]
    const a = tunnel(side, 1),
      z = tunnel(side, 1, -0.265)
    b.quad(a, z, foot(z), foot(a), [black, g])
    b.grid(1, 8, (u, v) => sill(side, v, deck + u * (floor - deck)), lining)
    b.grid(1, 8, (u, v) => sill(side + sign * (0.013 + 0.018 * u), v, deck + 0.0015), [0x777d93, g + 1])
  }
  // Recessed storage below the switches, with a brushed pull.
  bezel(b, cx, -0.592, -0.675, 0.32, 0.094, 0.024, [black, g])
  bezel(b, cx, -0.601, -0.669, 0.307, 0.069, 0.01, trim)
  b.box(cx, -0.57, -0.667, 0.112, 0.007, 0.009, [0x8a8c96, g + 1])
  // Rotary selector and two banks of recessed switches at the tunnel base.
  const x = cx,
    y = model === 1 || model === 5 || model === 7 ? -0.671 : -0.685
  bezel(b, x, y - 0.023, -0.618, 0.273, 0.132, 0.055, trim)
  b.tube([x, y, -0.623], [x, y, -0.585], 0.041, [0x555761, g + 1], 24, 0.035)
  b.ring([x, y, -0.584], 0.035, 0.03, [black, g])
  b.ring([x, y, -0.583], 0.031, 0.029, [color, g + 3, 0.48], 24, 'z', 0.06 * TAU, 0.38 * TAU)
  b.box(x, y + 0.022, -0.583, 0.003, 0.01, 0.002, [0xd5d6df, g + 1])
  for (const d of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const k = x + 0.081 * d,
        h = y - 0.025 * i
      b.box(k, h, -0.611, 0.043, 0.022, 0.019, [black, g])
      b.box(k, h + 0.003, -0.601, 0.021, 0.003, 0.002, [i ? 0x62646c : color, g + 3, 0.45])
    }
  }
}

// The RS uses guarded toggles that can be operated in gloves. An LM driver
// gets a pair of indexed rotary selectors and a central starter switch.
function switchPanel(b: Batch, model: number, cx: number, z: number) {
  const g = consoleFrame
  const y = -0.474
  for (const d of [-1, 1]) outlet(b, cx + d * 0.084, -0.393, z + 0.007, 0.126, model)
  bezel(b, cx, y, z + 0.008, 0.317, 0.075, 0.016, [black, g], 0.18)
  if (model === 3) {
    for (let i = -2; i <= 2; i++) {
      const x = cx + i * 0.056
      const color = i === -2 ? 0xff5b34 : accent[model]
      const base: V = [x, y, z + 0.012]
      const tip: V = [x, y + (i < 0 ? -0.011 : 0.011), z + 0.04]
      b.ring(base, 0.012, 0.007, [0x879396, g + 1], 12)
      b.tube(base, tip, 0.004, steel, 10, 0.006)
      b.tube(tip, [x, tip[1], tip[2] + 0.005], 0.006, [color, g + 3, 0.85], 12)
      b.box(x, y + 0.025, z + 0.009, 0.023, 0.004, 0.003, [color, g + 3, 0.8])
      for (const d of [-1, 1])
        b.beam([x + d * 0.019, y + 0.027, z + 0.009], [x + d * 0.019, y - 0.019, z + 0.032], 0.012, 0.005, [
          0x637381,
          g + 1,
        ])
    }
  } else {
    for (const d of [-1, 1]) {
      const x = cx + d * 0.092
      b.tube([x, y, z + 0.008], [x, y, z + 0.033], 0.025, [0x686581, g + 1], 12, 0.021)
      b.ring([x, y, z + 0.034], 0.021, 0.017, [d < 0 ? 0xffaa42 : 0x37ffe5, g + 3], 24)
      b.box(x, y, z + 0.037, 0.009, 0.032, 0.009, [black, g])
      b.box(x, y + 0.011, z + 0.042, 0.004, 0.007, 0.002, [0xf0f6ff, g + 3])
      for (let i = -3; i <= 3; i++) {
        const a = 0.54 * i
        const mark = (r: number): V => [x + r * Math.sin(a), y + r * Math.cos(a), z + 0.01]
        b.beam(mark(0.029), mark(0.034), 0.002, 0.002, [0xc4c8d4, g + 1])
      }
    }
    b.tube([cx, y, z + 0.008], [cx, y, z + 0.023], 0.026, [0x6a3041, g + 1], 24)
    b.ring([cx, y, z + 0.024], 0.022, 0.019, [0xff432f, g + 3], 24)
    b.ring([cx, y, z + 0.024], 0.011, 0.009, [0xfedddb, g + 3], 24, 'z', TAU * 0.34, TAU * 0.82)
    b.box(cx, y + 0.007, z + 0.024, 0.002, 0.012, 0.001, [0xfedddb, g + 3])
  }
}

function climatePanel(b: Batch, model: number, cx: number, z: number) {
  const color = accent[model],
    g = consoleFrame
  const ventW = model === 2 || model === 6 ? 0.087 : 0.126
  for (const d of [-1, 1]) {
    outlet(b, cx + d * 0.084, -0.393, z + 0.007, ventW, model)
    const k = cx + d * 0.122
    b.tube([k, -0.461, z - 0.004], [k, -0.461, z + 0.042], 0.028, [0x252835, g], 24, 0.024)
    b.ring([k, -0.461, z + 0.043], 0.024, 0.02, [0x9297ae, g + 1], 24)
    b.ring([k, -0.461, z + 0.044], 0.019, 0.017, [d < 0 ? 0xff462a : 0x54e4ff, g + 3], 24)
    b.box(k, -0.448, z + 0.046, 0.0028, 0.007, 0.002, [0xeff9ff, g + 3])
    for (let tick = -4; tick <= 4; tick++) {
      const a = (tick * TAU) / 12
      b.beam(
        [k + 0.02 * Math.sin(a), -0.461 + 0.02 * Math.cos(a), z + 0.044],
        [k + 0.023 * Math.sin(a), -0.461 + 0.023 * Math.cos(a), z + 0.044],
        0.0013,
        0.0014,
        [0xb2b7c9, g + 1]
      )
    }
  }
  bezel(b, cx, -0.458, z + 0.028, 0.192, 0.05, 0.032, [black, g])
  for (let i = 0; i < 5; i++) {
    const k = cx + (i - 2) * 0.037
    b.box(k, -0.457, z + 0.034, 0.032, 0.024, 0.012, [0x353746, g])
    b.box(k, -0.446, z + 0.042, 0.031, 0.002, 0.002, [0x687484, g + 1])
    const glyph: [number, number] = [i === 0 ? color : 0xbac1dd, g + 3]
    if (i === 0 || i === 2) {
      b.ring(
        [k, -0.457, z + 0.042],
        0.007,
        0.0054,
        glyph,
        16,
        'z',
        i === 0 ? TAU * 0.345 : 0,
        i === 0 ? TAU * 0.81 : TAU
      )
      b.box(k, -0.454, z + 0.043, 0.002, 0.008, 0.002, glyph)
    } else if (i === 1 || i === 3) {
      b.box(k, -0.457, z + 0.042, 0.013, 0.002, 0.002, glyph)
      if (i === 3) b.box(k, -0.457, z + 0.043, 0.002, 0.013, 0.002, glyph)
    } else {
      for (let j = -1; j <= 1; j++) b.box(k + j * 0.005, -0.457, z + 0.043, 0.002, 0.012, 0.001, glyph)
    }
  }
}

function controls(b: Batch, model: number) {
  const g = consoleFrame
  const round = model === 2 || model === 6
  const wedge = model === 1 || model === 5 || model === 7
  const trim: Surface = [
    [0x2b2d38, 0x3c2931, 0x462e2a, 0x253538, 0x4d3325, 0x302944, 0x833522, 0x2e303b][model],
    g + (round || model === 4 ? 0 : 2),
  ]
  const scale = instrumentScale(model)
  const cx = -cabinMounts[model].eye[0] / scale
  centreStack(b, model, trim, cx)
  // Set the panel back from the wheel so the driver's knuckles clear
  // its left shoulder even when the steering is at full lock.
  const z = -0.681
  bezel(b, cx, -0.452, z, 0.349, 0.196, 0.046, trim, wedge ? 0.105 : 0.3)
  if (model === 3 || model === 5 || model === 7) switchPanel(b, model, cx, z)
  else climatePanel(b, model, cx, z)
  bezel(b, cx, -0.39, z + 0.016, 0.026, 0.031, 0.019, [black, g])
  b.tri(
    [cx, -0.379, z + 0.018],
    [cx - 0.011, -0.398, z + 0.018],
    [cx + 0.011, -0.398, z + 0.018],
    [0xff3628, g + 3]
  )
  b.tri([cx, -0.386, z + 0.019], [cx - 0.005, -0.394, z + 0.019], [cx + 0.005, -0.394, z + 0.019], [black, g])
  // The passenger outlet follows the far end of the fascia. Both GT pods
  // drop below the corners of its much shorter windshield.
  const drop = round || model === 4 ? 0.05 / scale : 0
  const passenger = cx + 0.57 / scale
  bezel(
    b,
    -0.263,
    -0.31 - drop,
    -0.766,
    0.245,
    0.155,
    0.041,
    [[0x252835, 0x33262e, 0x382620, 0x223137, 0x3f2a1c, 0x25223a, 0x502e25, 0x242934][model], g],
    0.48
  )
  bezel(b, -0.298, -0.307 - drop, -0.74, 0.154, 0.127, 0.028, trim, round ? 0.84 : 0.35)
  bezel(b, passenger + 0.009, -0.327 - drop, -0.764, 0.183, 0.139, 0.041, trim, round ? 0.84 : 0.35)
  outlet(b, -0.298, -0.303 - drop, model === 1 ? -0.731 : -0.725, round ? 0.102 : 0.117, model)
  outlet(b, passenger, -0.322 - drop, model === 1 ? -0.755 : -0.747, round ? 0.098 : 0.142, model)
}

function column(b: Batch, model: number) {
  const color = accent[model]
  const mount = wheelMount(model)
  const scale = instrumentScale(model)
  const y = mount.y / scale,
    z = mount.z / scale,
    tilt = mount.tilt
  // Steering column, shroud and ribbed boot behind the hub.
  const axis = (dist: number): V => [0, y + Math.sin(tilt) * dist, z - Math.cos(tilt) * dist]
  // The slanted boot stops short of the rotating lower spokes. Only the
  // concentric shaft reaches into the back of the steering wheel.
  const collar = 0.065
  bezel(b, 0, y - 0.097, z - 0.115, 0.261, 0.169, 0.031, 0x181923)
  b.tube([0, y - 0.099, z - 0.123], axis(collar), 0.079, black, 32, 0.055)
  b.tube(axis(collar + 0.006), axis(0), 0.045, hide, 24)
  for (let i = 0; i < 4; i++) {
    const r = 0.056 + i * 0.0055
    b.ring([0, y - 0.011 - 0.014 * i, z - 0.041 - 0.014 * i], r, r - 0.005, 0x272a36, 28)
  }
  // Bridge the boot to the lower fascia behind the cluster. The steering
  // shaft moves with its mounting point, the bulkhead end stays fixed.
  const socket = -0.848,
    nose = z - 0.12
  b.box(0, y - 0.116, (socket + nose) * 0.5, 0.153, 0.075, nose - socket, 0x161923)
  // Set the fixed paddles deeper behind the GT's more inclined rim.
  for (const d of [-1, 1]) {
    const x = d * [0.142, 0.141, 0.15, 0.144, 0.154, 0.136, 0.154, 0.139][model],
      h = y + 0.011,
      front = z - (model === 2 || model === 4 || model === 6 ? 0.066 : 0.06),
      length = [0.133, 0.147, 0.116, 0.128, 0.113, 0.138, 0.113, 0.149][model]
    bezel(b, x, h, front - 0.011, 0.044, length, 0.017, black)
    bezel(b, x, h, front - 0.005, 0.038, length - 0.009, 0.018, steel)
    bezel(b, x, h, front - 0.002, 0.028, length - 0.026, 0.006, model === 2 || model === 6 ? 0x3c3133 : carbon)
    face(b, x, h + 0.014, front, 0.017, 0.003, light(color))
    if (d > 0) face(b, x, h + 0.014, front, 0.003, 0.017, light(color))
    face(b, x, h + length * 0.34, front, 0.019, 0.003, light(color, 0.82))
    for (let i = 0; i < 5; i++) face(b, x, h - 0.019 - i * 0.005, front, 0.017, 0.002, steel)
    b.beam([d * 0.043, y - 0.047, front - 0.017], [x, y - 0.002, front - 0.02], 0.015, 0.022, hide)
  }
}

function floorMats(b: Batch, model: number, floor: number, rail: number) {
  const g = consoleFrame
  const eye = cabinMounts[model].eye[0]
  const carpet: Surface = [
    [0x111420, 0x19151a, 0x231718, 0x141f25, 0x281b19, 0x191525, 0x2a1814, 0x15171d][model],
    g + 24,
  ]
  const piped: Surface = [
    [0x29364b, 0x452329, 0x47302a, 0x215548, 0x653724, 0x443065, 0x803c24, 0x772421][model],
    g + 15,
  ]
  for (const side of [1, -1]) {
    // Cut the driver's mat around the footrest. Mirror the opposite mat
    // about the vehicle centreline, with an uninterrupted leading edge.
    const contour = [
      [-0.274, -0.19],
      [0.127, -0.19],
      [0.147, -0.214],
      [0.147, -0.851],
      [0.125, -0.883],
    ]
    if (side === 1)
      contour.push(
        [-0.143, -0.883],
        [-0.162, -0.859],
        [-0.162, rail + 0.146],
        [-0.178, rail + 0.182],
        [-0.271, rail + 0.196],
        [-0.287, rail + 0.224]
      )
    else contour.push([-0.255, -0.883], [-0.287, -0.859])
    contour.push([-0.287, -0.214])
    const point = (i: number, k: number, h: number): V => {
      const [x, z] = contour[i % contour.length]
      return [side * (eye - 0.04 + (x + 0.04) * k) - eye, floor + h, -0.478 + (z + 0.478) * k]
    }
    for (let i = 0; i < contour.length; i++) {
      const j = i + 1
      b.quad(point(i, 1, 0), point(j, 1, 0), point(j, 0.99, 0.006), point(i, 0.99, 0.006), [black, g])
      b.quad(point(i, 0.99, 0.006), point(j, 0.99, 0.006), point(j, 0.976, 0.005), point(i, 0.976, 0.005), piped)
      b.tri(point(0, 0, 0.005), point(i, 0.976, 0.005), point(j, 0.976, 0.005), carpet)
    }
  }
  // Low chevron ribs on the rubber wear patch sit under the driver's heels.
  const heel = rail + 0.271
  b.box(-0.011, floor + 0.006, heel, 0.267, 0.005, 0.178, [black, g + 24])
  for (let i = -4; i <= 4; i++)
    b.grid(
      2,
      3,
      (u, v) => [
        -0.011 + (u - 0.5) * 0.246,
        floor + 0.0086 + 0.0018 * Math.sin(v * Math.PI),
        heel + 0.017 * i + 0.009 * v - 0.023 * Math.abs(u - 0.5),
      ],
      [0x21232d, g + 24]
    )
}

function footwell(b: Batch, model: number) {
  const { eye } = cabinMounts[model]
  const { frontAxle, roof } = profiles[model]
  const rail = Math.max(-0.922, frontAxle + 0.51 - eye[2], roof[0] + 0.086 - eye[2])
  const mount = -0.485 * instrumentScale(model)
  const floor = floorHeight - eye[1]
  floorMats(b, model, floor, rail)
  b.box(0, mount, rail, 0.238, 0.055, 0.064, [black, consoleFrame])
  // From left to right: a fixed footrest, suspended brake and accelerator.
  // The upper edge of each plate leans away from the driver's heel.
  for (const i of [-1, 0, 1]) {
    const rest = i < 0,
      gas = i > 0
    const start = b.count
    const g = rest ? consoleFrame : pedals + 32 * i
    const angle = rest ? 0.58 : gas ? 0.36 : 0.28
    const c = Math.cos(angle),
      s = Math.sin(angle)
    const w = rest ? 0.09 : gas ? 0.061 : 0.108,
      h = rest ? 0.182 : gas ? 0.128 : 0.082
    const x = rest ? -0.233 : gas ? 0.064 : -0.083,
      y = floor + (rest ? (0.5 * h + 0.004) * c + 0.016 * s : gas ? 0.106 : 0.127),
      z = rail + (rest ? 0.104 : gas ? 0.08 : 0.097)
    const at = (dx: number, dy: number, dz: number): V => [x + dx, y + dy * c + dz * s, z - dy * s + dz * c]
    if (rest) {
      for (const d of [-1, 1]) {
        const low = at(d * w * 0.5, -h * 0.5, -0.014)
        const high = at(d * w * 0.5, h * 0.5, -0.014)
        b.quad(low, high, [high[0], floor, high[2]], [low[0], floor, low[2]], [black, g])
      }
    } else {
      const boss = at(0, 0, -0.047)
      b.beam([x, mount, rail + 0.017], boss, 0.018, 0.022, [0x242736, g])
      b.tube(boss, at(0, 0, -0.01), 0.014, [black, g], 10)
    }
    // Rubber backing, chamfered alloy face and raised anti-slip strips.
    const edge = (j: number, margin: number, depth: number) => {
      const d = j < 4 ? 1 : -1
      const cut = model === 1 ? 0.011 : 0.006
      const corner = j % 4 === 0 || j % 4 === 3
      return at(
        d * (w * 0.5 + margin - (corner ? cut : 0)),
        d * (j % 4 < 2 ? 1 : -1) * (h * 0.5 + margin - (corner ? 0 : cut)),
        depth
      )
    }
    for (let j = 0; j < 8; j++) {
      const k = (j + 1) % 8
      b.quad(edge(j, 0.004, -0.016), edge(k, 0.004, -0.016), edge(k, 0.002, -0.003), edge(j, 0.002, -0.003), [
        black,
        g,
      ])
      b.quad(edge(j, 0.002, -0.003), edge(k, 0.002, -0.003), edge(k, 0, 0), edge(j, 0, 0), [0x888995, g + 1])
      b.tri(at(0, 0, 0), edge(j, 0, 0), edge(k, 0, 0), [model === 2 ? 0x493e3c : 0x454958, g + 1])
    }
    const rows = rest ? 10 : gas ? 7 : 4
    for (let i = 0; i < rows; i++) {
      const k = (i - (rows - 1) / 2) * 0.015
      b.oriented(
        at(0, k, 0.001),
        [w - 0.019, 0, 0],
        [0, c * 0.007, -s * 0.007],
        [0, s * 0.004, c * 0.004],
        [black, g]
      )
    }
    for (const d of [-1, 1]) {
      const k = d * (h * 0.5 - 0.008)
      b.tube(at(0, k, 0), at(0, k, 0.0015), 0.003, [0x858998, g + 1], 6)
    }
    // The shader rotates the complete arm, including its pad, about this pin.
    if (!rest) b.setUVFrom(start, mount, rail + 0.017)
  }
}

export function cockpitInstruments(b: Batch, model: number) {
  const start = b.count
  cluster(b, model)
  navigation(b, model)
  controls(b, model)
  column(b, model)
  b.scaleFrom(start, instrumentScale(model))
  // The pedals are fitted from the floor and front axle, independently of
  // the size of the instrument mouldings.
  footwell(b, model)
}
