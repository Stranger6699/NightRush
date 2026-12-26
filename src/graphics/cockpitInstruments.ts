import { mix, smooth, TAU } from '../game/math'
import { cabinMounts, floorHeight, instrumentScale, wheelMount } from './carProfile'
import { profiles } from '../showroom/models/chassis'
import { navigationMount, outlet, surround, type Mount } from './dashboard'
import type { Batch, Surface, V } from './mesh'
import {
  accent,
  bezel,
  black,
  carbon,
  consoleFrame,
  face,
  finish,
  hide,
  light,
  navigationFrame,
  pedals,
  steel,
} from './interior'

// The instrument height keeps the digits in the opening of each wheel
// through a full turn. Offsets align the gear and boost with the side pods.
export const r7ClusterY = -0.326
const clusters = [
  { y: r7ClusterY, left: -0.08, right: 0.082, segments: 27 },
  { y: -0.303, left: -0.08, right: 0.082, segments: 27 },
  { y: -0.321, left: -0.096, right: 0.096, segments: 21, drop: 0.004 },
  { y: -0.316, left: -0.08, right: 0.082, segments: 18, drop: 0.006 },
  { y: -0.324, left: -0.097, right: 0.097, segments: 25, drop: 0.004 },
  { y: -0.307, left: -0.078, right: 0.078, segments: 8, drop: 0.02 },
  { y: -0.319, left: -0.108, right: 0.108, segments: 29, drop: 0.014 },
  { y: -0.306, left: -0.08, right: 0.08, segments: 28, drop: 0.024 },
]

const lcd = light(0x05070c)
const smoked: Surface = [0x141a25, finish.glass]
const seal: Surface = [0x202330, finish.rubber]

// A folded sun hood over the three wide race displays. Only the edges
// carry a finish, so the carbon and aluminium cannot cut across the LCD.
function wedge(b: Batch, model: number, y: number, z: number) {
  const [w, h] = model === 1 ? [0.436, 0.176] : model === 5 ? [0.36, 0.145] : [0.416, 0.148]
  const metal: Surface = [model === 5 ? 0x9087b0 : model === 1 ? 0x939bad : 0x737882, 1]
  const edge = (i: number, inset: number, d: number, hood = 0): V => {
    const k = i < 4 ? 1 : -1
    const u = i < 4 ? i : 7 - i
    return [
      k * ([0.445, 0.5, 0.419, 0.359][u] * w - inset),
      y + [0.5, 0.374, -0.38, -0.5][u] * h - (u < 2 ? inset : -inset),
      z + d + (u === 0 ? hood : 0),
    ]
  }
  const lip = model === 7 ? 0.018 : 0.009
  for (let i = 0; i < 8; i++) {
    const side = (inset: number, d: number, hood = 0) => [
      edge(i, inset, d, hood),
      edge((i + 1) % 8, inset, d, hood),
    ]
    let a = side(0, -0.046)
    const band = (inset: number, d: number, s: Surface, hood = 0) => {
      const p = side(inset, d, hood)
      b.quad(a[0], a[1], p[1], p[0], s)
      a = p
    }
    band(0.002, -0.005, carbon, lip)
    band(0.005, 0, metal, lip)
    band(0.007, 0, metal, lip)
    band(0.01, 0.001, seal)
    band(0.013, 0, smoked)
    b.tri([0, y, z], a[0], a[1], lcd)
  }
}

// A narrow mask separates the brushed metal from the live pixels.
function housing(b: Batch, model: number, y: number, z: number) {
  const [w, h, r] =
    model === 4 ? [0.338, 0.179, 0.071] : model === 3 ? [0.377, 0.174, 0.016] : [0.428, 0.185, 0.029]
  const trim: Surface = [model === 4 ? 0xc6ad91 : model === 3 ? 0x778c88 : 0x94a4b7, 1]
  surround(
    b,
    (x, dy, depth) => [x, y + dy, z + depth],
    w,
    h,
    r,
    -0.047,
    [
      [0.002, -0.013, model === 4 ? [0x3b241d, 15] : carbon],
      [0.006, -0.003, seal],
      [0.009, 0.001, trim],
      [0.011, 0.001, trim],
      [0.013, 0.0025, smoked],
      [0.016, 0, seal],
    ],
    model === 0 ? [0x05070c, finish.cluster] : lcd
  )
}

// Deep metal drums share a rolled lip, a shadow gap and an illuminated
// inner scale. The outer pair sits behind the larger speedometer.
function drum(b: Batch, x: number, y: number, z: number, r: number, sp: boolean) {
  const n = x ? 36 : 52
  const point = (u: number, radius: number, depth: number): V => [
    x + radius * Math.cos(TAU * u),
    y + radius * Math.sin(TAU * u),
    z + depth,
  ]
  const band = (a: number, d: number, end: number, depth: number, mat: Surface) =>
    b.grid(n, 1, (u, v) => point(u, r + mix(a, end, v), mix(d, depth, v)), mat)
  band(0.008, -0.043, 0.006, -0.007, [sp ? 0x512d23 : 0x322327, 15])
  band(0.006, -0.007, 0.004, -0.002, seal)
  band(0.004, -0.002, 0.002, 0.0015, [sp ? 0xd4c9b8 : 0xb1b5bf, 1])
  band(0.002, 0.0015, -0.001, 0.0015, [sp ? 0x918476 : 0x798290, 1])
  band(-0.001, 0.0015, -0.002, 0.0008, smoked)
  band(-0.002, 0.0008, -0.0035, 0, light(sp ? 0xffeaba : 0xf1d3a9, 0.8))
  for (let i = 0; i < n; i++) b.tri([x, y, z], point(i / n, r - 0.0035, 0), point((i + 1) / n, r - 0.0035, 0), lcd)
}

// Slim inlaid marks sit above the face but below the moving pointer.
function dialTick(
  b: Batch,
  x: number,
  y: number,
  z: number,
  a: number,
  inner: number,
  outer: number,
  ink: Surface
) {
  const dx = Math.sin(a),
    dy = Math.cos(a)
  const p = (r: number, w: number): V => [x + dx * r + dy * w, y + dy * r - dx * w, z]
  b.quad(p(inner, -0.0008), p(inner, 0.0008), p(outer, 0.0008), p(outer, -0.0008), ink)
}

function touringDials(b: Batch, model: number, y: number, z: number) {
  const { left, right, drop = 0 } = clusters[model]
  const sp = model === 6
  for (const x of [left, right]) drum(b, x, y - drop, z - 0.004, 0.05, sp)
  drum(b, 0, y, z, sp ? 0.08 : 0.063, sp)
  if (!sp) return
  for (let j = -12; j <= 12; j++)
    dialTick(b, 0, y, z + 0.002, j * 0.118, j % 3 ? 0.073 : 0.07, 0.076, light(j > 8 ? 0xff4433 : 0xffedcf))
  // Store the sweep pivot in UV. The live needle stays in this batch.
  const start = b.count
  b.quad(
    [-0.003, y + 0.054, z + 0.004],
    [0.003, y + 0.054, z + 0.004],
    [0.001, y + 0.076, z + 0.004],
    [-0.001, y + 0.076, z + 0.004],
    [0xff4c25, 27, 1.55]
  )
  b.setUVFrom(start, 0, y)
}

function binnacle(b: Batch, model: number, y: number, z: number) {
  if (model === 6 || model === 2) return touringDials(b, model, y, z)
  if (model === 1 || model === 5 || model === 7) wedge(b, model, y, z)
  else housing(b, model, y, z)
  if (model === 7) {
    // The outer bars flank the two small gauges, leaving an uninterrupted
    // shift ribbon above them.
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
      b.beam([d * 0.055, y - 0.045, z + 0.001], [d * 0.05, y + 0.019, z + 0.001], 0.0014, 0.0015, [0x778394, 1])
    }
  } else if (model === 3) {
    // A bolted rally computer with slotted fasteners in its raised rim.
    for (const d of [-1, 1]) {
      for (const v of [-1, 1]) {
        b.tube([d * 0.178, y + v * 0.06, z - 0.004], [d * 0.178, y + v * 0.06, z + 0.003], 0.004, steel, 6)
        face(b, d * 0.178, y + v * 0.06, z + 0.0035, 0.004, 0.001, seal)
      }
      for (let j = 0; j < 3; j++)
        face(b, d * 0.144, y + 0.024 - 0.021 * j, z + 0.002, 0.011, 0.012, light(accent[model], 0.96 - 0.21 * j))
    }
  } else if (model === 4) {
    // Twin brushed drums frame a recessed central speedometer. Leave the
    // space between the rings clear even at three digits and full boost.
    const { left, right, drop = 0 } = clusters[model]
    const cy = y - drop
    for (const x of [left, right]) {
      b.tube([x, cy, z], [x, cy, z + 0.002], 0.051, steel, 44, 0.049, false)
      b.ring([x, cy, z + 0.002], 0.049, 0.046, [0xbaafa1, 1], 44)
      b.ring([x, cy, z + 0.001], 0.044, 0.042, light(accent[model], 0.82), 44)
      for (let j = -5; j <= 5; j++)
        dialTick(b, x, cy, z + 0.002, j * 0.19, j % 2 ? 0.038 : 0.035, 0.041, light(0xffe2bc, 0.92))
    }
  } else if (model === 5) {
    // The LM's flat rim leaves a narrow strip for the two shift banks.
    // Keep the speed centred, with the smaller readouts a little lower.
    for (const d of [-1, 1]) {
      b.beam(
        [d * 0.052, y + 0.013, z + 0.002],
        [d * 0.052, y - 0.042, z + 0.002],
        0.002,
        0.002,
        light(accent[model], 0.66)
      )
    }
  } else if (model === 1) {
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
    const paint: Surface = [
      t > 0.81 ? 0xff3248 : model === 0 && t > 0.7 ? 0xffb04c : color,
      13,
      model === 0 ? 1 : 1.25,
    ]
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
      return [0.086 * a + 0.0022 * tip, y + 0.04 - 0.011 * a * a + tip * (0.007 + t * 0.003), z]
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
  // Trim the empty margins of the atlas cells so a label's backing
  // cannot cut a neighbour's last stroke.
  const text = (i: number, x: number, h: number, w: number, col: number) =>
    face(b, x, h, z + 0.004, w, 0.014, [col, 4], [i * 0.25, 0.544, (i + 1) * 0.25, 0.706])
  const digit = (id: number, x: number, h: number, w: number, col: number) =>
    face(b, x, h, z + 0.005, w * 0.76, w * 1.342, [col, id, model === 0 ? 1.02 : 1.25], [0.12, 0.11, 0.88, 0.89])
  const speed = y + (model === 2 ? -0.002 : 0.001)
  for (let i = 0; i < 3; i++) digit(5 + i, (i - 1) * 0.032, speed, 0.039, warm ? 0xffecd2 : 0xe5f4ff)
  digit(8, left, sides + 0.003, 0.033, color)
  for (let i = 0; i < 3; i++) digit(9 + i, right - 0.006 + (i - 1) * 0.017, sides + 0.006, 0.022, 0x89f6ff)
  text(0, left, sides - 0.026, 0.051, label)
  text(1, 0, y - (model === 2 ? 0.035 : model === 5 ? 0.033 : 0.034), model === 5 ? 0.055 : 0.064, label)
  // Keep the start of the LM's label clear of its raised centre hub.
  text(2, right + (model === 5 ? 0.004 : 0), sides - 0.027, 0.051, 0x61eaff)
  // The flat racing wheels sweep closer to the upper outside corner.
  const percentY = sides + (model === 5 || model === 7 ? 0.001 : 0.004)
  face(b, right + 0.027, percentY, z + 0.005, 0.0136, 0.019, [0x89f6ff, 12], [0.843, 0.544, 0.907, 0.706])
  for (let i = 0; i < 11; i++) {
    const t = (i + 0.5) / 11
    face(b, right + (i - 5) * 0.0046, sides - 0.014, z + 0.004, 0.0037, 0.0048, [0x19deff, 14, 1.4], [t, 0, t, 1])
  }
}

function navigation(b: Batch, model: number) {
  const g = navigationFrame
  const at = navigationMount(model)
  const color = accent[model]
  const classic = model === 2 || model === 4 || model === 6
  const trim: Surface = [classic ? 0xb4a896 : model === 3 ? 0x798e91 : 0x9198ac, g + 1]
  const blackGlass: Surface = [0x11141c, g + finish.glass]
  const gasket: Surface = [0x151623, g + finish.rubber]
  const pocket: Surface = [0x080c11, g + finish.cavity]
  const radius = [0.016, 0.011, 0.024, 0.012, 0.019, 0.01, 0.025, 0.01][model]
  // The shaded recess runs into the dashboard at the back. The bright
  // bevel turns into a piano-black frame, then a lip over the active glass.
  surround(
    b,
    at,
    0.39,
    0.184,
    radius,
    -0.035,
    [
      [0.001, -0.007, gasket],
      [0.004, -0.003, trim],
      [0.006, -0.002, [0x5f687c, g + 1]],
      [0.008, -0.003, gasket],
      [0.01, 0.002, blackGlass],
      [0.013, 0.002, blackGlass],
      [0.015, -0.0015, pocket],
    ],
    pocket
  )
  b.grid(3, 1, (u, v) => at((u - 0.5) * 0.333, (v - 0.5) * 0.148, 0), [color, g + 20])
  const strip = (x: number, y: number, w: number, h: number, material: Surface, z = 0.004) =>
    b.grid(1, 1, (u, v) => at(x + (u - 0.5) * w, y + (v - 0.5) * h, z), material)
  for (const d of [-1, 1]) {
    const x = model === 6 && d < 0 ? -0.181 : d * 0.178
    if (model === 6) {
      const [a, k, z] = at(x, 0, 0.002)
      b.tube([a, k, z - 0.005], [a, k, z + 0.006], 0.008, trim, 18)
      b.tube([a, k, z + 0.006], [a, k, z + 0.008], 0.0065, gasket, 18)
      strip(x, 0.003, 0.0016, 0.004, [color, g + 3], 0.011)
      for (let i = -1; i <= 1; i++) strip(0.177 * d, -0.038 + 0.01 * i, 0.008, 0.002, trim, 0.003)
    } else if (model === 3 || model === 2) {
      for (const v of [-1, 1]) {
        const [a, k, z] = at(x, v * 0.063, 0.003)
        b.tube([a, k, z - 0.005], [a, k, z + 0.002], 0.0046, trim, 6)
        strip(x, v * 0.063, 0.004, 0.0015, pocket, 0.006)
      }
      if (model === 3)
        for (let j = -2; j <= 2; j++) strip(x, j * 0.018, 0.009, 0.009, [j ? 0x596167 : color, g + (j ? 1 : 3)])
    } else if (model === 5) {
      for (let j = 0; j < 8; j++) {
        const t = (j + 0.5) / 8
        b.grid(
          1,
          1,
          (u, v) => at(x + 0.009 * (u - 0.5), 0.144 * (t - 0.5) + 0.014 * (v - 0.5), 0.004),
          [d < 0 ? 0xff5641 : 0x5dffc7, g + (d < 0 ? 21 : 22), 1.04],
          [t, 0, t, 1]
        )
      }
    } else {
      // Small flush keys and a locator line. Keep the surrounding glass
      // quiet so the player and rival marks stay legible at low resolution.
      for (let j = -1; j <= 1; j++) {
        const y = j * 0.027
        const depth = model === 0 ? 0.006 : 0.004
        if (model === 0) {
          // The side keys turn with the screen. Their bevels stop outside
          // the active map, including at the lowest and closest seat.
          surround(
            b,
            (u, v, d) => at(x + u, y + v, d),
            0.013,
            0.023,
            0.004,
            -0.002,
            [
              [0.0006, 0.0045, gasket],
              [0.0016, depth, [0x798599, g + 1]],
            ],
            [0x292f3b, g + finish.rubber]
          )
        } else strip(x, y, 0.011, 0.021, gasket)
        strip(x, y, 0.0056, 0.0016, [j ? 0xa4b0ba : color, g + 3, 0.74], depth + 0.0005)
        if (j > 0) strip(x, y, 0.0016, 0.0056, trim, depth + 0.0006)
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
      -0.405 - 0.461 * v + (0.866 + deck) * bend,
      -0.73 - 0.064 * smooth(0.62, 0.12, v) + 0.048 * v + 0.111 * v ** 3 + 0.047 * bend + bias,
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
  // A flush cubby leans into the tunnel. Its upper lip is a brushed pull,
  // with a rubber-lined recess behind it instead of a separate handle.
  const tray: Mount = (x, y, d) => [cx + x, -0.603 + y, -0.695 - 0.421 * y + d]
  const shadow: Surface = [black, g + finish.cavity]
  const metal: Surface = [0x8c97aa, g + 1]
  const blackTrim: Surface = [0x262934, g + finish.rubber]
  surround(
    b,
    tray,
    0.345,
    0.064,
    0.012,
    -0.049,
    [
      [0.004, -0.003, trim],
      [0.008, 0, blackTrim],
      [0.011, -0.004, shadow],
    ],
    trim
  )
  b.grid(4, 1, (u, v) => tray(0.157 * (u - 0.5), 0.019 - 0.017 * v, 0.001), shadow)
  b.grid(4, 3, (u, v) => tray(0.148 * (u - 0.5), 0.018 - 0.007 * v, 0.001 + 0.003 * Math.sin(Math.PI * v)), metal)

  // Cant the selector up towards the palm. The dial, index and keys all
  // share this mount so they stay seated as the tunnel rolls towards flat.
  const plate: Mount = (x, y, d) => [cx + x, -0.688 + 0.8 * y + 0.6 * d, -0.625 - 0.6 * y + 0.8 * d]
  surround(
    b,
    plate,
    0.316,
    0.116,
    0.018,
    -0.081,
    [
      [0.003, -0.007, trim],
      [0.007, -0.002, metal],
      [0.01, 0, blackTrim],
    ],
    blackTrim
  )
  const pin = (u: number, r: number, d: number) => plate(Math.sin(u * TAU) * r, Math.cos(u * TAU) * r, d)
  b.grid(32, 1, (u, v) => pin(u, 0.043 - 0.004 * v, 0.005 * v), shadow)
  b.grid(32, 1, (u, v) => pin(u, 0.039 - 0.002 * v, 0.005 + 0.014 * v), metal)
  b.grid(32, 1, (u, v) => pin(u, 0.037 - 0.004 * v, 0.019 + 0.002 * v), [0x6a7483, g + 1])
  b.grid(32, 1, (u, v) => pin(u, 0.033 - 0.0329 * v, 0.021), [0x181d25, g + finish.glass])
  b.grid(21, 1, (u, v) => pin(0.66 * (u - 0.5), 0.029 - 0.002 * v, 0.022), [color, g + 3, 0.59])
  const key = (x: number, y: number, w: number, h: number, d: number, s: Surface) =>
    b.grid(1, 1, (u, v) => plate(x + w * (u - 0.5), y + h * (v - 0.5), d), s)
  key(0, 0.019, 0.003, 0.009, 0.022, metal)
  for (const d of [-1, 1]) {
    const x = d * 0.095
    key(x, 0, 0.061, 0.084, 0.001, shadow)
    for (let i = -1; i <= 1; i++) {
      const h = 0.026 * i
      b.grid(1, 2, (u, v) => plate(x + 0.052 * (u - 0.5), h + 0.022 * (v - 0.5), 0.003 + 0.004 * v * v), trim)
      key(x, h + 0.009, 0.05, 0.002, 0.008, metal)
      key(x, h, 0.019, 0.0025, 0.006, i ? [0x617184, g + 1] : [color, g + 3, 0.59])
    }
  }
}

// The RS uses guarded toggles that can be operated in gloves. An LM driver
// gets a pair of indexed rotary selectors and a central starter switch.
function switchPanel(b: Batch, model: number, cx: number, z: number) {
  const g = consoleFrame
  const y = -0.512
  bezel(b, cx, y, z + 0.008, 0.317, 0.075, 0.016, [black, g], 0.18)
  if (model === 3) {
    for (let i = -2; i <= 2; i++) {
      const x = cx + i * 0.056
      const color = i === -2 ? 0xff5b34 : accent[model]
      const base: V = [x, y, z + 0.012]
      const tip: V = [x, y + (i < 0 ? -0.011 : 0.011), z + 0.033]
      b.ring(base, 0.012, 0.007, [0x879396, g + 1], 12)
      b.tube(base, tip, 0.004, steel, 10, 0.006)
      b.tube(tip, [x, tip[1], tip[2] + 0.005], 0.006, [color, g + 3, 0.85], 12)
      b.box(x, y + 0.025, z + 0.009, 0.023, 0.004, 0.003, [color, g + 3, 0.8])
      for (const d of [-1, 1])
        b.beam([x + d * 0.019, y + 0.027, z + 0.009], [x + d * 0.019, y - 0.019, z + 0.027], 0.012, 0.005, [
          0x637381,
          g + 1,
        ])
    }
  } else {
    for (const d of [-1, 1]) {
      const x = cx + d * 0.092
      b.tube([x, y, z + 0.008], [x, y, z + 0.024], 0.024, [0x686581, g + 1], 16, 0.021)
      b.ring([x, y, z + 0.025], 0.021, 0.017, [d < 0 ? 0xffaa42 : 0x37ffe5, g + 3, 0.88], 24)
      b.ring([x, y, z + 0.025], 0.017, 0.0001, [0x1d1e29, g + finish.rubber], 24)
      b.box(x, y, z + 0.028, 0.009, 0.032, 0.009, [black, g])
      b.box(x, y + 0.011, z + 0.033, 0.004, 0.007, 0.002, [0xf0f6ff, g + 3])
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

// Knurled rotary controls with a shallow, illuminated travel arc. The
// outer index stays fixed on the lower rail, clear of the knob's grip.
function temperature(b: Batch, x: number, y: number, z: number, side: number) {
  const g = consoleFrame
  const silver: Surface = [0x98a4b7, g + 1]
  const dark: Surface = [0x181c25, g + finish.rubber]
  const rubber: Surface = [0x383e48, g + finish.rubber]
  const point = (angle: number, radius: number, depth: number): V => [
    x + radius * Math.sin(angle),
    y + radius * Math.cos(angle),
    z + depth,
  ]
  const ring = (r: number, d: number, r2: number, d2: number, s: Surface) =>
    b.grid(28, 1, (u, v) => point(TAU * u, mix(r, r2, v), mix(d, d2, v)), s)
  ring(0.029, -0.002, 0.027, 0.004, dark)
  ring(0.027, 0.004, 0.025, 0.006, silver)
  ring(0.025, 0.006, 0.024, 0.006, dark)
  for (let i = 0; i < 24; i++) {
    const a = (i * TAU) / 24
    const facet = (k: number, r: number, d: number) => point(a + (k * TAU) / 24, r, d)
    b.quad(
      facet(0, 0.024, 0.006),
      facet(0, 0.024, 0.018),
      facet(0.5, 0.025, 0.018),
      facet(0.5, 0.025, 0.006),
      rubber
    )
    b.quad(facet(1, 0.024, 0.006), facet(1, 0.024, 0.018), facet(0.5, 0.025, 0.018), facet(0.5, 0.025, 0.006), dark)
  }
  ring(0.025, 0.018, 0.023, 0.02, silver)
  ring(0.023, 0.02, 0.021, 0.02, [0x646a76, g + 1])
  ring(0.021, 0.02, 0.0001, 0.019, dark)
  b.ring(
    [x, y, z + 0.0205],
    0.019,
    0.017,
    [side < 0 ? 0xff5437 : 0x68deff, g + 3, 0.82],
    24,
    'z',
    -TAU * 0.117,
    TAU * 0.734
  )
  face(b, x, y + 0.012, z + 0.021, 0.0025, 0.006, [0xe9f3ff, g + 3])
  for (let i = -4; i <= 4; i++) {
    const a = (i * TAU) / 12
    b.quad(
      point(a - 0.026, 0.03, 0.003),
      point(a + 0.026, 0.03, 0.003),
      point(a + 0.026, 0.033, 0.003),
      point(a - 0.026, 0.033, 0.003),
      silver
    )
  }
}

function climatePanel(b: Batch, model: number, cx: number, z: number) {
  const g = consoleFrame
  const y = -0.512
  const gap: Surface = [0x090c13, g + finish.cavity]
  for (const d of [-1, 1]) temperature(b, cx + d * 0.127, y, z, d)
  surround(
    b,
    (u, v, w) => [cx + u, y + v, z + w],
    0.186,
    0.05,
    0.008,
    -0.001,
    [
      [0.002, 0.004, [0x7b8491, g + 1]],
      [0.005, 0.002, gap],
    ],
    gap
  )
  for (let i = 0; i < 5; i++) {
    const x = cx + (i - 2) * 0.035
    const key = (u: number, v: number, d: number): V => [x + (u - 0.5) * 0.032, y + (v - 0.5) * 0.035, z + d]
    if (model === 0) {
      const rocker = (u: number, v: number, d: number) => key(0.5 + u / 0.032, 0.5 + v / 0.035, d + 0.11 * v)
      surround(
        b,
        rocker,
        0.032,
        0.035,
        0.004,
        0.001,
        [
          [0.0008, 0.006, [0x171b24, g + finish.rubber]],
          [0.0018, 0.0074, [0x6b7485, g + 1]],
        ],
        [0x323842, g + finish.rubber]
      )
      b.grid(1, 1, (u, v) => rocker(0.025 * (u - 0.5), 0.012 + v * 0.0024, 0.0076 + 0.0011 * v), [0xaab5c2, g + 1])
    } else {
      b.grid(1, 1, (u, v) => key(u, 0.92 + 0.08 * v, 0.008 - 0.004 * v), [0x737d8c, g + 1])
      b.grid(1, 4, (u, v) => key(u, 0.92 * v, 0.008 - 0.004 * (1 - v) ** 3), [0x272e3a, g + finish.rubber])
    }
    const glyph: Surface = [i === 0 ? accent[model] : 0xc9d2dd, g + 3, 0.82]
    if (i === 0 || i === 2) {
      b.ring([x, y, z + 0.009], 0.007, 0.0053, glyph, 16, 'z', i ? 0 : TAU * 0.345, i ? TAU : TAU * 0.81)
      face(b, x, y + 0.003, z + 0.0095, 0.002, 0.008, glyph)
    } else if (i === 1 || i === 3) {
      face(b, x, y, z + 0.009, 0.013, 0.002, glyph)
      if (i === 3) face(b, x, y, z + 0.0095, 0.002, 0.013, glyph)
    } else {
      for (let j = -1; j <= 1; j++)
        b.grid(
          1,
          6,
          (u, v) => [x + j * 0.005 + u * 0.0015 + 0.001 * Math.sin(TAU * v), y - 0.006 + 0.012 * v, z + 0.009],
          glyph
        )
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
  const center = -cabinMounts[model].eye[0] / scale
  centreStack(b, model, trim, center)
  // The control panel sits between the driver-facing screen and the
  // centre of the tunnel. Make a short dark return beneath the screen,
  // leaving the rocker keys on a flatter face within the driver's reach.
  const display = navigationMount(model)
  const cx = mix(center, 0.397, 0.72)
  const z = -0.721
  const y = -0.476
  const gap: Surface = [black, g + finish.cavity]
  const r = wedge ? 0.014 : round ? 0.03 : 0.023
  const returnLip = (u: number, v: number): V => {
    const p = display((u - 0.5) * 0.367, -0.09, -0.003)
    return [mix(p[0], cx + (u - 0.5) * (0.385 - r), v), mix(p[1], -0.39, v), mix(p[2], z - 0.009, v)]
  }
  b.grid(5, 1, returnLip, [0x20222c, g + finish.rubber])
  for (const d of [0, 1]) {
    b.grid(
      1,
      1,
      (u, v) => {
        const p = returnLip(d, u)
        return [p[0], p[1] - 0.09 * v, p[2] - 0.055 * v]
      },
      trim
    )
  }
  const plate = (u: number, v: number, d: number): V => [cx + u * (1 + 0.39 * v), y + v, z + d]
  surround(
    b,
    plate,
    0.373,
    0.178,
    r,
    -0.025,
    [
      [0.002, -0.009, trim],
      [0.005, -0.004, [0x747c89, g + 1]],
      [0.009, -0.001, trim],
      [0.011, 0.001, [0x313846, g + 1]],
      [0.013, -0.001, gap],
    ],
    [round || model === 4 ? 0x332a2c : 0x232731, g + (model === 3 ? 2 : finish.rubber)]
  )
  const circular = round || model === 5
  const height = circular ? 0.059 : 0.044
  const width = circular ? height : 0.12
  const ventY = y + 0.041
  for (const d of [-1, 1]) outlet(b, model, width, height, (u, v, w) => [cx + d * 0.086 + u, ventY + v, z + w])
  b.grid(1, 1, (u, v) => plate((u - 0.5) * 0.314, 0.003 * v, 0.001), gap)
  if (model === 3 || model === 5 || model === 7) switchPanel(b, model, cx, z)
  else climatePanel(b, model, cx, z)
  surround(
    b,
    (u, v, w) => [cx + u, ventY + v, z + w],
    0.031,
    0.041,
    0.005,
    -0.004,
    [
      [0.002, 0.006, gap],
      [0.004, 0.008, [0x51565f, g + 1]],
    ],
    [0x191b23, g + finish.rubber]
  )
  b.tri(
    [cx, ventY + 0.009, z + 0.009],
    [cx - 0.01, ventY - 0.008, z + 0.009],
    [cx + 0.01, ventY - 0.008, z + 0.009],
    [0xff4030, g + 3]
  )
  b.tri(
    [cx, ventY + 0.003, z + 0.0095],
    [cx - 0.005, ventY - 0.005, z + 0.0095],
    [cx + 0.005, ventY - 0.005, z + 0.0095],
    gap
  )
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
