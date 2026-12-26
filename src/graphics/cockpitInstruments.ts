import { mix, smooth, TAU } from '../game/math'
import { cabinMounts, floorHeight, instrumentScale, wheelMount } from './carProfile'
import { profiles } from '../showroom/models/chassis'
import { centreStack } from './cockpitConsole'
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
} from './interior'

// The instrument height keeps the digits in the opening of each wheel
// through a full turn. Offsets align the gear and boost with the side pods.
export const r7ClusterY = -0.326
export const clusters = [
  { y: r7ClusterY, left: -0.08, right: 0.082, segments: 27 },
  { y: -0.303, left: -0.08, right: 0.082, segments: 27 },
  { y: -0.321, left: -0.096, right: 0.096, segments: 23, drop: 0.004 },
  { y: -0.316, left: -0.08, right: 0.082, segments: 18, drop: 0.006 },
  { y: -0.324, left: -0.097, right: 0.097, segments: 17, drop: 0.004 },
  { y: -0.307, left: -0.078, right: 0.078, segments: 8, drop: 0.02 },
  { y: -0.319, left: -0.108, right: 0.108, segments: 29, drop: 0.014 },
  { y: -0.306, left: -0.08, right: 0.08, segments: 28, drop: 0.024 },
]

const lcd: Surface = [0x05070c, finish.cluster]
const smoked: Surface = [0x141a25, finish.glass]
const seal: Surface = [0x202330, finish.rubber]

// Countersunk socket heads. Both the shoulder and the hex recess follow
// the local tilt of the panel, even on the articulated pedals.
function socket(b: Batch, at: Mount, r: number, group: number) {
  const p = (u: number, radius: number, h: number) =>
    at(r * radius * Math.cos(TAU * u), r * radius * Math.sin(TAU * u), r * h)
  b.grid(10, 1, (u, v) => p(u, 1 - v * 0.21, v * 0.36), [0xb6bdc2, group + 1])
  b.grid(10, 1, (u, v) => p(u, 0.79 - v * 0.78, 0.36), [0x64636b, group + 1])
  b.grid(6, 1, (u, v) => p(u, 0.42 - v * 0.41, 0.39), [black, group + finish.cavity])
}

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
    band(0.001, -0.006, carbon, lip)
    band(0.003, -0.001, seal, lip)
    band(0.0045, 0.0015, metal, lip)
    band(0.006, 0.0015, [0x515567, 1], lip)
    band(0.008, 0.0005, metal, lip * 0.72)
    band(0.011, 0.001, seal)
    band(0.014, 0, smoked)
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
    lcd
  )
}

// Turned metal dial cases. The shadow line sits halfway down the inner
// wall and the visible edge of the lens picks up a hairline reflection.
// Recess the GT/SP flank pods behind the centre case. The S9 reverses
// that arrangement, with a glass speedo panel between two raised bells.
function drum(b: Batch, model: number, x: number, y: number, z: number, r: number) {
  const n = x ? 36 : 52
  const twin = model === 4
  const edge: Surface = [model === 2 ? 0xc1afa0 : twin ? 0xb8b0a9 : 0xe3d4c3, 1]
  const point = (u: number, radius: number, depth: number): V => [
    x + radius * Math.cos(TAU * u),
    y + radius * Math.sin(TAU * u),
    z + depth,
  ]
  let start = r + (twin ? 0.004 : 0.008)
  let back = twin ? -0.001 : -0.043
  const band = (radius: number, depth: number, mat: Surface) => {
    b.grid(n, 1, (u, v) => point(u, mix(start, radius, v), mix(back, depth, v)), mat)
    start = radius
    back = depth
  }
  if (!twin) band(r + 0.006, -0.006, [model === 6 ? 0x562e23 : 0x302120, 15])
  band(r + 0.003, 0.001, seal)
  band(r + 0.001, 0.0028, edge)
  band(r - 0.001, 0.003, [0x756e6a, 1])
  band(r - 0.0022, 0.0022, edge)
  band(r - 0.003, 0.0006, smoked)
  band(r - 0.0038, 0, twin ? light(0xff8334, 0.96) : [0x52443e, 1])
  const center: V = [x, y, z]
  for (let i = 0; i < n; i++) b.tri(center, point(i / n, start, 0), point((i + 1) / n, start, 0), lcd)
}

// The scales are cut in front of the glass but behind the lit segments.
// All angles are clockwise from 12 o'clock, like the live tach pointer.
function dialTick(
  b: Batch,
  x: number,
  y: number,
  z: number,
  a: number,
  inner: number,
  outer: number,
  ink: Surface,
  width = 0.0016
) {
  const dx = Math.sin(a),
    dy = Math.cos(a)
  const p = (r: number, w: number): V => [x + dx * r + dy * w * width * 0.5, y + dy * r - dx * w * width * 0.5, z]
  b.quad(p(inner, -1), p(inner, 1), p(outer, 1), p(outer, -1), ink)
}

function touringDials(b: Batch, model: number, y: number, z: number) {
  const { left, right, drop = 0 } = clusters[model]
  const sp = model === 6
  for (const x of [left, right]) drum(b, model, x, y - drop, z - 0.004, 0.05)
  drum(b, model, 0, y, z, sp ? 0.08 : 0.063)
  if (!sp) return
  // Cream painted divisions, longer at each major interval, and a
  // contrasting redline. The inner arc is driven by the real RPM.
  for (let j = -12; j <= 12; j++) {
    const major = j % 3 === 0
    dialTick(
      b,
      0,
      y,
      z + 0.002,
      j * 0.118,
      major ? 0.069 : 0.072,
      0.075,
      light(j > 8 ? 0xff5032 : 0xffebc5, major ? 1 : 0.83),
      major ? 0.002 : 0.0012
    )
  }
  // Store the pivot once on every vertex of the red needle, including
  // its bevel. The shadow moves with it, never over the speed digits.
  const start = b.count
  const pointer = (w: number, d: number, ink: Surface) =>
    b.quad(
      [-w, y + 0.053, z + d],
      [w, y + 0.053, z + d],
      [w * 0.32, y + 0.076, z + d],
      [-w * 0.32, y + 0.076, z + d],
      ink
    )
  pointer(0.0036, 0.0034, [0x531515, 27])
  pointer(0.0022, 0.0042, [0xff391b, 27, 1.2])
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
    // A bolted rally computer with four exposed socket screws.
    for (const d of [-1, 1]) {
      for (const v of [-1, 1])
        socket(b, (dx, dy, dz) => [d * 0.178 + dx, y + v * 0.06 + dy, z + 0.002 + dz], 0.0046, 0)
      for (let j = 0; j < 3; j++)
        face(b, d * 0.144, y + 0.024 - 0.021 * j, z + 0.002, 0.011, 0.012, light(accent[model], 0.96 - 0.21 * j))
    }
  } else if (model === 4) {
    // Twin brushed drums frame a recessed central speedometer. Leave the
    // space between the rings clear even at three digits and full boost.
    const { left, right, drop = 0 } = clusters[model]
    const cy = y - drop
    for (const x of [left, right]) {
      drum(b, model, x, cy, z + 0.0008, 0.048)
      for (let j = -7; j <= 7; j++)
        dialTick(b, x, cy, z + 0.002, j * 0.153, j % 3 ? 0.04 : 0.037, 0.043, light(0xffd0a7, j % 3 ? 0.56 : 0.94))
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
    let color = accent[model]
    if (model === 7) color = t < 0.46 ? 0xff4e1e : 0xffba1d
    if (model === 3 && t > 0.63) color = 0xeaff56
    if (model === 2) color = 0xff9d33
    const paint: Surface = [
      t > 0.81 && model !== 5 ? 0xff3724 : model === 0 && t > 0.7 ? 0xffb04c : color,
      13,
      model === 0 || model === 2 ? 1 : 1.1,
    ]
    if (model === 5) {
      for (const d of [-1, 1])
        face(b, d * (0.109 - 0.056 * t), y + 0.021 + 0.007 * t, z, 0.0054, 0.007, paint, [t, 0, t, 1])
      continue
    }
    const mark = (side: number, tip: number): V => {
      const a = 2 * t - 1 + (side * (model === 2 ? 0.61 : 0.8)) / n
      if (model === 6) {
        const r = 0.061 + 0.006 * tip
        return [Math.sin(a * 1.416) * r, y + Math.cos(a * 1.416) * r, z]
      }
      if (model === 7) return [0.128 * a + 0.003 * tip, y + 0.028 + tip * (0.006 + 0.002 * t), z]
      if (model === 3) return [0.095 * a, y + 0.036 + 0.01 * tip - 0.005 * a * a, z]
      if (model === 4) return [0.065 * a, y + 0.044 - 0.007 * a * a + tip * 0.009, z]
      if (model === 2) {
        const r = 0.049 - (i % 4 === 3 ? 0.0027 : 0) + tip * (i % 4 === 3 ? 0.0097 : 0.007)
        return [Math.sin(a * 1.025) * r, y + Math.cos(a * 1.025) * r, z]
      }
      if (model === 1) return [0.072 * a + 0.0034 * tip, y + 0.033 + tip * 0.009, z]
      return [0.086 * a + 0.0022 * tip, y + 0.04 - 0.011 * a * a + tip * (0.007 + t * 0.003), z]
    }
    b.quad(mark(-1, 0), mark(1, 0), mark(1, 1), mark(-1, 1), paint, [t, 0, t, 1])
  }
}

function cluster(b: Batch, model: number) {
  const color = model === 2 ? 0xff982b : accent[model]
  const z = -0.817
  const { y, left, right, drop = 0 } = clusters[model]
  binnacle(b, model, y, z)
  tachometer(b, model, y, z + 0.003)
  const sides = y - drop
  const ink = model === 2 ? color : model === 6 ? 0xffead0 : 0xf4f7fc
  const label = model === 2 || model === 6 ? ink : 0xe6eaf0
  const boost = model === 6 ? 0x8df4e5 : 0x78f2ff
  // Trim the empty margins of the atlas cells so a label's backing
  // cannot cut a neighbour's last stroke.
  const text = (i: number, x: number, h: number, w: number, col: number) =>
    face(b, x, h, z + 0.004, w, 0.014, [col, 4], [i * 0.25 + 0.023, 0.544, (i + 1) * 0.25 - 0.023, 0.706])
  const digit = (id: number, x: number, h: number, w: number, col: number) =>
    face(b, x, h, z + 0.005, w * (id < 9 ? 0.8 : 0.76), w * 1.26, [col, id, 1.04], [0.12, 0.11, 0.88, 0.89])
  const speed = y + (model === 2 ? -0.002 : 0.001)
  for (let i = 0; i < 3; i++) digit(5 + i, (i - 1) * 0.032, speed, 0.039, ink)
  digit(8, left, sides + 0.003, 0.033, color)
  // Nitro tops out at 100, so the hundreds cell can only show a 1.
  // Trim its blank margins to clear the protruding GT/SP centre bezel
  // without pushing the percent sign under the inside of the wheel.
  face(b, right - 0.02, sides + 0.006, z + 0.005, 0.011, 0.022 * 1.26, [boost, 9, 1.04], [0.25, 0.11, 0.75, 0.89])
  digit(10, right - 0.006, sides + 0.006, 0.022, boost)
  digit(11, right + 0.011, sides + 0.006, 0.022, boost)
  text(0, left, sides - 0.026, 0.051, label)
  text(1, 0, y - (model === 2 ? 0.035 : model === 5 ? 0.033 : 0.034), model === 5 ? 0.055 : 0.064, label)
  // Keep the start of the LM's label clear of its raised centre hub.
  text(2, right + (model === 5 ? 0.004 : 0), sides - 0.027, 0.051, boost)
  // The flat racing wheels sweep closer to the upper outside corner.
  const percentY = sides + (model === 5 || model === 7 ? 0.001 : 0.004)
  face(b, right + 0.027, percentY, z + 0.005, 0.0136, 0.019, [boost, 12], [0.843, 0.544, 0.907, 0.706])
  for (let i = 0; i < 20; i++) {
    const t = (i + 0.5) / 20
    face(b, right + (t - 0.5) * 0.052, sides - 0.014, z + 0.004, 0.0026, 0.0034, [boost, 14, 1.04], [t, 0, t, 1])
  }
}

function navigation(b: Batch, model: number) {
  const g = navigationFrame
  const at = navigationMount(model)
  const color = accent[model]
  const classic = model === 2 || model === 4 || model === 6
  const trim: Surface = [classic ? 0xb3a491 : model === 3 ? 0x68777c : model === 1 ? 0x645257 : 0x8a929f, g + 1]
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
      [0.001, -0.006, gasket],
      [0.003, -0.001, trim],
      [0.0045, 0.0015, trim],
      [0.006, 0.001, [classic ? 0x675849 : 0x495263, g + 1]],
      [0.007, -0.001, gasket],
      [0.009, 0.002, blackGlass],
      [0.013, 0.0025, blackGlass],
      [0.015, -0.001, pocket],
    ],
    pocket
  )
  // The mask is separate from the active pixels. Its polished edge ends
  // outside all four map corners even from the inboard edge of the seat.
  surround(b, at, 0.341, 0.153, 0.003, -0.0008, [
    [0.0014, 0.001, blackGlass],
    [0.002, 0.0003, [0x31333c, g + 1]],
  ])
  b.grid(3, 1, (u, v) => at((u - 0.5) * 0.333, (v - 0.5) * 0.148, 0), [color, g + 20])
  const strip = (x: number, y: number, w: number, h: number, material: Surface, z = 0.004) =>
    b.grid(1, 1, (u, v) => at(x + (u - 0.5) * w, y + (v - 0.5) * h, z), material)
  for (const d of [-1, 1]) {
    const x = model === 6 && d < 0 ? -0.181 : d * 0.178
    if (model === 6) {
      const wheel = (u: number, r: number, depth: number) =>
        at(x + r * Math.sin(TAU * u), r * Math.cos(TAU * u), depth)
      b.grid(20, 1, (u, v) => wheel(u, 0.0077 - v * 0.001, 0.001 + v * 0.0065), [0x827769, g + 1])
      b.grid(20, 1, (u, v) => wheel(u, 0.0067 - v * 0.0015, 0.0075 + v * 0.0009), trim)
      b.grid(20, 1, (u, v) => wheel(u, 0.0052 - v * 0.0051, 0.0084 - v * 0.0008), blackGlass)
      strip(x, 0.0028, 0.0013, 0.0035, [0xffdea1, g + 3], 0.0086)
      for (let i = -1; i <= 1; i++) strip(0.177 * d, -0.038 + 0.01 * i, 0.008, 0.0016, trim, 0.003)
    } else if (model === 3 || model === 2) {
      for (const v of [-1, 1]) socket(b, (dx, dy, dz) => at(x + dx, v * 0.063 + dy, 0.0028 + dz), 0.0051, g)
      if (model === 3)
        for (let j = -2; j <= 2; j++) {
          strip(x, j * 0.018, 0.012, 0.013, gasket)
          strip(x, j * 0.018, 0.009, 0.009, [j ? 0x596167 : color, g + (j ? 1 : 3)], 0.0044)
          strip(x, j * 0.018 + 0.004, 0.009, 0.001, trim, 0.0047)
        }
    } else if (model === 5) {
      strip(x, 0, 0.012, 0.147, gasket, 0.003)
      for (let j = 0; j < 8; j++) {
        const t = (j + 0.5) / 8
        strip(x, 0.144 * (t - 0.5) + 0.007, 0.009, 0.001, trim, 0.0044)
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
        const depth = model === 0 ? 0.006 : 0.0048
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
        } else {
          strip(x, y, 0.012, 0.022, pocket, 0.003)
          b.grid(
            1,
            3,
            (u, v) => at(x + 0.0105 * (u - 0.5), y + 0.02 * (v - 0.5), depth - 0.0011 * (v * 2 - 1) ** 2),
            gasket
          )
        }
        strip(x, y, 0.0056, 0.0016, [j ? 0xa4b0ba : color, g + 3, 0.68], depth + 0.0005)
        if (j > 0) strip(x, y, 0.0016, 0.0056, trim, depth + 0.0006)
      }
    }
  }
}

// Symbols are cut into the actual switches. Keep stroke widths close to
// two millimetres so they still register in the compact cockpit view.
function powerSymbol(b: Batch, x: number, y: number, z: number, radius: number, ink: Surface) {
  b.ring([x, y, z], radius, radius * 0.77, ink, 18, 'z', TAU * 0.345, TAU * 0.81)
  face(b, x, y + radius * 0.67, z, 0.24 * radius, radius * 1.07, ink)
}

function fanSymbol(b: Batch, x: number, y: number, z: number, ink: Surface) {
  for (let j = 0; j < 4; j++) {
    b.grid(
      1,
      5,
      (u, v) => {
        const a = j * 0.25 * TAU + v * 1.13
        const r = 0.0011 + v * 0.0055 + u * (0.0013 + 0.0025 * Math.sin(v * Math.PI))
        return [x + Math.cos(a) * r, y + Math.sin(a) * r, z]
      },
      ink
    )
  }
}

// Section through the knurled knobs, including a fixed mounting ring,
// the movable sleeve and a recessed face. The long centre switch on
// the two track cars has its own red lens in place of the rotary scale.
function rotary(b: Batch, model: number, x: number, y: number, z: number, side: number) {
  const g = consoleFrame
  const race = model === 5 || model === 7
  const starter = !side
  const bright: Surface = [model === 6 ? 0xe0c9ad : model === 2 ? 0xbfb1a1 : 0xb9bec6, g + 1]
  const satin: Surface = [race ? 0x888490 : 0x68676c, g + 1]
  const dark: Surface = [0x181a22, g + finish.rubber]
  const front = race ? 0.021 : 0.017
  const ring = (u: number, r: number, d: number): V => [x + r * Math.sin(TAU * u), y + r * Math.cos(TAU * u), z + d]
  let radius = 0.029
  let depth = -0.002
  const band = (r: number, d: number, mat: Surface) => {
    b.grid(32, 1, (u, v) => ring(u, mix(radius, r, v), mix(depth, d, v)), mat)
    radius = r
    depth = d
  }
  band(0.027, 0.002, [black, g + finish.cavity])
  band(0.0255, 0.004, satin)
  band(0.024, 0.0045, dark)
  // A folded strip makes real ridges instead of a painted cylinder.
  // Leave the black rotor free of the brighter, stationary tick marks.
  const grip: Surface = race || model === 6 ? [0x969293, g + 1] : [0x666673, g + 1]
  const tooth: Surface = [race ? 0x686671 : 0x42434b, g + 1]
  for (let i = 0; i < 32; i++) {
    const flank = (k: number, r: number, d: number) => ring((i + k) / 32, r, d)
    const a = flank(0.5, 0.0246, 0.006)
    const c = flank(0.5, 0.0246, front - 0.003)
    for (const k of [0, 1])
      b.quad(flank(k, 0.024, 0.0045), flank(k, 0.024, front - 0.002), c, a, k === 0 ? grip : tooth)
    b.tri(flank(0, 0.024, 0.0045), a, flank(1, 0.024, 0.0045), dark)
    b.tri(flank(0, 0.024, front - 0.002), c, flank(1, 0.024, front - 0.002), satin)
  }
  depth = front - 0.002
  band(0.023, front, bright)
  band(0.0225, front + 0.0004, satin)
  band(0.021, front, starter ? [0xaf2d23, g + 1] : dark)
  const arc: Surface = [race ? (side < 0 ? 0xffb42e : 0x2bf7e8) : side < 0 ? 0xff4926 : 0x65e3ff, g + 3, 0.96]
  if (starter) {
    band(0.0187, front, [0xff3720, g + 3])
    band(0.015, front + 0.0018, [0xc02521, g + finish.glass])
    band(0.0001, front + 0.0023, [0x8f1414, g + finish.glass])
    powerSymbol(b, x, y, z + front + 0.0027, 0.0108, [0xffefe3, g + 3, 1.08])
    return
  }
  band(0.0001, front - 0.001, [0x191a20, g + finish.rubber])
  const ink: Surface = [0xe5e4de, g + 3, 0.94]
  const f = z + front + 0.0004
  b.ring(
    [x, y, f],
    0.0197,
    race ? 0.0167 : 0.0178,
    arc,
    24,
    'z',
    -TAU * (race ? 0.211 : 0.132),
    TAU * (race ? 0.922 : 0.764)
  )
  if (race) {
    if (model === 5) {
      for (const r of [0.0095, 0.0063])
        b.ring([x, y - 0.004, f], r, r - 0.0018, arc, 8, 'z', TAU * 0.125, TAU * 0.25)
      face(b, x, y - 0.0025, f, 0.0024, 0.005, arc)
    } else if (side > 0) fanSymbol(b, x, y, f, ink)
    else {
      b.ring([x, y - 0.004, f], 0.0036, 0.0001, ink, 12)
      face(b, x, y + 0.003, f, 0.0027, 0.011, ink)
    }
  } else {
    face(b, x, y + 0.013, f, 0.0023, 0.0056, ink)
    if (model === 6 && side < 0)
      b.ring([x, y, f + 0.0002], 0.0197, 0.0178, [0x86b5ff, g + 3, 0.79], 12, 'z', TAU * 0.25, TAU * 0.382)
  }
  for (let i = -4; i <= 4; i++) {
    const a = (i * TAU) / 12
    if (model === 5) b.ring([x + Math.sin(a) * 0.031, y + Math.cos(a) * 0.031, z + 0.0024], 0.0015, 0.0006, ink, 6)
    else dialTick(b, x, y, z + 0.0024, a, 0.03, i % 2 ? 0.032 : 0.033, race ? ink : satin, 0.002)
  }
}

// Five individually guarded switch stations. Each metal lever pivots in
// a retaining nut. The vinyl sleeves stop short of the bare shafts, and
// lean in the same two directions as the rally-car reference.
function toggles(b: Batch, cx: number, y: number, z: number) {
  const g = consoleFrame
  const caseMetal: Surface = [0x68696c, g + 1]
  const bright: Surface = [0xd0d2cf, g + 1]
  const rubber: Surface = [0x13151a, g + finish.rubber]
  for (let i = 0; i < 5; i++) {
    const x = cx + (i - 2) * 0.056
    const color = i === 0 ? 0xff4229 : 0x24e4b9
    // Fold each guard back into the plate and chamfer its exposed edge.
    for (const side of [-1, 1]) {
      const at: Mount = (u, v, d) => [x + side * 0.019 + u, y + v, z + 0.007 - v * 0.105 + d]
      const rail = (u: number, v: number, d: number) => at((u - 0.5) * 0.009, (v - 0.5) * 0.057, d)
      b.quad(rail(0, 0, 0), rail(1, 0, 0), rail(1, 1, 0), rail(0, 1, 0), caseMetal)
      for (const j of [0, 1]) {
        const u = 1.32 * j - 0.16
        b.quad(rail(u, 0, -0.003), rail(j, 0, 0), rail(j, 1, 0), rail(u, 1, -0.003), bright)
        b.quad(rail(u, 0, -0.01), rail(u, 1, -0.01), rail(u, 1, -0.003), rail(u, 0, -0.003), caseMetal)
        const p = at(0, (j - 0.5) * 0.046, 0.0004)
        b.ring(p, 0.0024, 0.00135, bright, 6)
        face(b, p[0], p[1], p[2] + 0.0001, 0.0023, 0.0023, rubber)
      }
    }
    const bulb: Surface = [color, g + finish.glass]
    b.box(x, y + 0.027, z + 0.004, 0.029, 0.0046, 0.006, [color, g + 3, 0.9])
    // The sleeve is swept round the angled shaft, so even the lower
    // pair read as cylinders from far above the lever's pivot.
    const base: V = [x, y + 0.004, z + 0.001]
    const tilt = i < 2 ? -0.36 : 0.31
    const stem = (length: number): V => [x, base[1] + length * Math.sin(tilt), base[2] + length * Math.cos(tilt)]
    b.ring(base, 0.012, 0.007, caseMetal, 8)
    b.tube(base, stem(0.005), 0.009, bright, 10, 0.007, false)
    b.ring(stem(0.005), 0.0072, 0.003, rubber, 10)
    b.tube(stem(0.004), stem(0.014), 0.0033, bright, 8, 0.0039, false)
    const sleeve = (u: number, v: number, r: number): V => {
      const p = stem(v)
      const dy = r * Math.sin(TAU * u)
      return [x + r * Math.cos(u * TAU), p[1] + dy * Math.cos(tilt), p[2] - dy * Math.sin(tilt)]
    }
    b.grid(10, 1, (u, v) => sleeve(u, 0.013 + v * 0.002, 0.0038 + v * 0.0015), bulb)
    b.grid(10, 1, (u, v) => sleeve(u, 0.015 + v * 0.02, 0.0053), bulb)
    b.grid(10, 2, (u, v) => sleeve(u, 0.035 + v * 0.0023, 0.0053 - 0.0052 * v ** 3), bulb)
  }
}

function switchPanel(b: Batch, model: number, cx: number, z: number) {
  const g = consoleFrame
  const y = -0.513
  surround(
    b,
    (u, v, d) => [cx + u, y + v, z + d],
    0.315,
    0.074,
    0.007,
    -0.003,
    [
      [0.002, 0.002, [black, g + finish.cavity]],
      [0.004, 0.005, [0x48494f, g + 1]],
      [0.005, 0.006, [0x1e2028, g + finish.rubber]],
    ],
    [0x191b22, g + finish.rubber]
  )
  if (model === 3) toggles(b, cx, y, z + 0.006)
  else for (const side of [-1, 0, 1]) rotary(b, model, cx + side * 0.092, y + 0.003, z + 0.006, side)
}

function climatePanel(b: Batch, model: number, cx: number, z: number) {
  const g = consoleFrame
  const y = -0.513
  const gap: Surface = [0x08090c, g + finish.cavity]
  const satin: Surface = [model === 6 || model === 2 ? 0x827b73 : 0x656873, g + 1]
  for (const d of [-1, 1]) rotary(b, model, cx + d * 0.127, y + 0.004, z, d)
  surround(
    b,
    (u, v, w) => [cx + u, y + v, z + w],
    0.186,
    0.05,
    0.008,
    -0.001,
    [
      [0.002, 0.003, satin],
      [0.004, 0.004, [0x33333d, g + finish.rubber]],
      [0.005, 0.002, gap],
    ],
    gap
  )
  for (let i = 0; i < 5; i++) {
    const x = cx + (i - 2) * 0.035
    const rocker = (u: number, v: number, d: number): V => [x + u, y + v, z + d + 0.11 * v]
    surround(
      b,
      rocker,
      0.0335,
      0.037,
      0.003,
      0.001,
      [
        [0.001, 0.006, [0x12141a, g + finish.rubber]],
        [0.002, 0.0073, [0x383942, g + 1]],
      ],
      [model === 6 || model === 2 ? 0x292728 : 0x25282f, g + finish.rubber]
    )
    b.grid(1, 1, (u, v) => rocker(0.028 * (u - 0.5), 0.014 + v * 0.0018, 0.0076 + 0.0006 * v), satin)
    const ink: Surface = [i === 0 ? accent[model] : 0xe4e7eb, g + 3, 0.9]
    const f = z + 0.009
    if (i === 0 || (i === 2 && (model === 0 || model === 2))) {
      powerSymbol(b, x, y, f, 0.0072, ink)
    } else if (i === 1 || i === 3) {
      face(b, x, y, f, 0.013, 0.002, ink)
      if (i === 3) face(b, x, y, f, 0.002, 0.013, ink)
    } else if (model === 1 && i === 2) {
      b.ring([x, y - 0.012, f], 0.0184, 0.0167, ink, 12, 'z', TAU * 0.16, TAU * 0.18)
      for (const d of [-1, 1])
        b.quad(
          [x + d * 0.01, y + 0.003, f],
          [x + d * 0.008, y + 0.003, f],
          [x + d * 0.004, y - 0.005, f],
          [x + d * 0.006, y - 0.005, f],
          ink
        )
      for (let j = -1; j <= 1; j++) face(b, x + j * 0.003, y - 0.003, f, 0.0015, 0.007, ink)
    } else if (model === 4 && i === 2) {
      b.ring([x, y, f], 0.0072, 0.0058, ink, 18)
      for (let j = 0; j < 4; j++) dialTick(b, x, y, f, (TAU * j) / 4, 0.0045, 0.0088, ink)
    } else if (model === 0 || model === 1 || i === 2) fanSymbol(b, x, y, f, ink)
    else {
      for (let j = -1; j <= 1; j++)
        b.grid(
          1,
          6,
          (u, v) => [x + j * 0.005 + u * 0.0018 + 0.001 * Math.sin(TAU * v), y - 0.006 + 0.012 * v, f],
          ink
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
    g + (round || model === 4 ? 15 : model === 1 ? finish.suede : 2),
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
  // Join the driver-facing screen to the exact back edge of the control
  // surround. A diagonal join across the top bevel used to leave a bright
  // triangle above the passenger-side outlet on the steeper screens.
  const widthAtTop = (0.373 - 2 * r) * (1 + 0.39 * 0.089)
  const returnLip = (u: number, v: number): V => {
    const p = display((u - 0.5) * 0.367, -0.09, -0.003)
    return [mix(p[0], cx + (u - 0.5) * widthAtTop, v), mix(p[1], y + 0.089, v), mix(p[2], z - 0.025, v)]
  }
  const rail: Surface = [round || model === 4 ? 0xb69f85 : model === 3 ? 0x667274 : 0x989da8, g + 1]
  b.grid(5, 1, returnLip, [0x171920, g + finish.rubber])
  for (const d of [0, 1]) {
    b.grid(
      3,
      3,
      (u, v) => {
        const p = returnLip(d, u)
        return [mix(p[0], cx + (2 * d - 1) * 0.163, v * v), p[1] - 0.085 * v, p[2] - 0.071 * v]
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
      [0.002, -0.012, trim],
      [0.005, -0.004, rail],
      [0.007, -0.002, [round || model === 4 ? 0x7f6f63 : 0x717780, g + 1]],
      [0.009, -0.001, trim],
      [0.011, 0.001, [0x313846, g + 1]],
      [0.013, -0.001, gap],
    ],
    [round || model === 4 ? 0x2f2726 : 0x23242a, g + (model === 5 ? 2 : finish.rubber)]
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
      [0.0015, 0.003, gap],
      [0.0025, 0.0065, [0x42444a, g + 1]],
      [0.004, 0.008, [0x24262c, g + finish.rubber]],
    ],
    [0x191b23, g + finish.rubber]
  )
  const warning: V = [cx, ventY - 0.002, z + 0.0083]
  b.ring(warning, 0.0122, 0.0086, [0xff321d, g + 3], 3, 'z', TAU / 4)
  b.ring(warning, 0.0065, 0.0043, [0xe52614, g + 3, 0.82], 3, 'z', TAU / 4)
}

// The fixed shift blades are pressed metal. Bend the blade, polished
// return, finger ridges and engraved symbols through the same profile.
// The VX has a notched inner edge, the tourers narrower champagne blades.
function paddle(b: Batch, model: number, side: number, y: number, z: number) {
  const classic = model === 2 || model === 4 || model === 6
  const track = model === 5 || model === 7
  const width = [0.032, 0.035, 0.029, 0.036, 0.031, 0.034, 0.027, 0.034][model]
  const height = [0.132, 0.15, 0.116, 0.124, 0.113, 0.138, 0.113, 0.149][model]
  const x = [0.141, 0.141, 0.148, 0.143, 0.152, 0.135, 0.152, 0.138][model]
  const front = z - (classic ? 0.066 : 0.06)
  const bright: Surface = [classic ? 0xe0c8ab : model === 5 ? 0xc6bddd : 0xc5cbd0, 1]
  const satin: Surface = [classic ? 0x887b6c : model === 1 ? 0x8b7b73 : 0x70747c, 1]
  const at = (u: number, v: number, d: number, inset = 0): V => {
    const q = 2 * v - 1
    const top = smooth(0.55, 1, v)
    const cut = model === 1 ? 0.011 * smooth(0.665, 0.75, v) : 0
    const taper = (classic ? 0.001 : 0.0025) * q ** 2 + 0.004 * q ** 10
    const dx = (u - 0.5) * (width - 2 * (inset + taper)) + cut * (1 - u)
    return [
      side * (x + dx - top * (model === 1 ? 0.018 : 0.006)),
      y + 0.011 + q * (0.5 * height - inset) + top * (0.5 - u) * (model === 1 ? 0.011 : 0.004),
      front + d + dx * 0.19 - (0.004 + 0.002 * u) * q * q,
    ]
  }
  let margin = 0,
    back = -0.023
  const bevel = (inset: number, depth: number, s: Surface) => {
    for (const edge of [0, 1]) {
      b.grid(12, 1, (u, v) => at(edge, u, mix(back, depth, v), mix(margin, inset, v)), s)
      b.grid(1, 1, (u, v) => at(u, edge, mix(back, depth, v), mix(margin, inset, v)), s)
    }
    margin = inset
    back = depth
  }
  b.grid(1, 12, (u, v) => at(u, v, back), [black, finish.rubber])
  bevel(0.0006, -0.008, [0x191921, finish.rubber])
  bevel(0.0013, -0.003, satin)
  bevel(0.003, -0.001, bright)
  bevel(0.0044, 0, classic || model === 1 ? satin : [0x363a43, 1])
  const material: Surface = track ? carbon : model === 3 ? [0x303637, 1] : satin
  b.grid(1, 12, (u, v) => at(u, v, 0, margin), material)
  const line = (v: number, w: number, h: number, s: Surface) =>
    b.grid(1, 1, (i, j) => at(0.5 + (i - 0.5) * w, v + ((j - 0.5) * h) / height, 0.0007, margin), s)
  if (model !== 1 && model !== 7) {
    const ink = light(model === 6 ? 0xfff1da : model === 0 ? 0xbaefff : accent[model], 0.93)
    line(0.665, 0.66, 0.0023, ink)
    if (side > 0) line(0.665, 0.105, 0.012, ink)
    if (model === 3 || model === 5 || model === 4) line(0.861, 0.68, 0.002, ink)
  }
  if (model !== 1 && model !== 0) {
    for (let j = 0; j < 4; j++) {
      const h = 0.135 + 0.042 * j
      line(h, 0.7, 0.002, [0x0f1118, finish.cavity])
      line(h - 0.014, 0.7, 0.0011, satin)
    }
  }
  const pin = at(0.5, 0.43, -0.014)
  b.beam([side * 0.043, y - 0.047, front - 0.017], pin, 0.015, 0.022, hide)
  b.tube(pin, [pin[0], pin[1], pin[2] - 0.014], 0.012, [0x23232b, 1], 10, 0.009)
}

function column(b: Batch, model: number) {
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
  const bulkhead = -0.848,
    nose = z - 0.12
  b.box(0, y - 0.116, (bulkhead + nose) * 0.5, 0.153, 0.075, nose - bulkhead, 0x161923)
  for (const side of [-1, 1]) paddle(b, model, side, y, z)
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

function pedalPlate(b: Batch, model: number, at: Mount, w: number, h: number, g: number, rows: number) {
  const rubber: Surface = [0x181a20, g + finish.rubber]
  const alloy = [0x8d939c, 0x898a90, 0x978c81, 0x777c80, 0x9d9089, 0xb6b4bf, 0xa4998d, 0x797979][model]
  const radius = model === 1 || model === 3 || model === 7 ? 0.009 : 0.015
  surround(
    b,
    at,
    w + 0.008,
    h + 0.008,
    radius,
    -0.016,
    [
      [0.001, -0.004, rubber],
      [0.002, -0.0025, [0x5b5d61, g + 1]],
      [0.004, 0, [0xc4c3c2, g + 1]],
    ],
    [alloy, g + 1]
  )
  // An extruded rubber rib with a rounded shoulder at either end. The
  // LM has hidden rear fixings, so its strips reach closer to the edge.
  const pitch = (h - (model === 5 ? 0.025 : 0.042)) / (rows - 1)
  for (let j = 0; j < rows; j++) {
    const y = (j - (rows - 1) * 0.5) * pitch
    b.grid(
      5,
      3,
      (u, v) => {
        const end = 1.44 * Math.abs(2 * u - 1)
        const a = Math.PI * (v - 0.5)
        return at(
          Math.sign(u - 0.5) * (w * 0.5 - 0.013 + 0.0044 * Math.sin(end)),
          y + 0.0045 * Math.cos(end) * Math.sin(a),
          0.0034 * Math.cos(end) * Math.cos(a)
        )
      },
      rubber
    )
  }
  if (model !== 5) for (const d of [-1, 1]) socket(b, (x, y, z) => at(x, y + d * (h * 0.5 - 0.008), z), 0.0038, g)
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
      // Folded arm on a through-pin. Its stamped front ridge is visible
      // on either side of the steering column in the raised seat.
      const hinge: V = [x, mount, rail + 0.017]
      b.tube([x - 0.015, mount, hinge[2]], [x + 0.015, mount, hinge[2]], 0.019, [0x5d6066, g + 1], 10)
      b.beam(hinge, boss, 0.018, 0.022, [0x2b2e35, g + 1])
      b.beam([x, mount, rail + 0.028], at(0, 0, -0.036), 0.011, 0.003, [0x494951, g + 1])
      b.tube(boss, at(0, 0, -0.01), 0.014, [black, g + finish.rubber], 10, 0.019)
    }
    pedalPlate(b, model, at, w, h, g, rest ? 9 : gas ? 6 : 4)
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
