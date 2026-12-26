import { mix, smooth, TAU } from '../game/math'
import { wheelProfile } from './carProfile'
import { surround, type Mount } from './dashboard'
import { accent, carbon, face, finish, light, steel } from './interior'
import type { Batch, Surface, V } from './mesh'
import { steeringRim } from './steeringRim'
import { steeringSpokes } from './steeringSpokes'

const recess: Surface = [0x0b0e19, finish.cavity]
const rubber: Surface = [0x292d36, finish.rubber]
const graphite: Surface = [0x434650, 1]
const anodized: Surface = [0xcdd1d3, 1]
const blackGlass: Surface = [0x0b101a, finish.glass]
const white = light(0xecf4ff, 0.94)

// Turn a continuous ring on the centre boss, switch caps or thumb dials.
// The front is either a flat cap or the seating face for the next part.
function turned(
  b: Batch,
  x: number,
  y: number,
  n: number,
  r: number,
  z: number,
  profile: [number, number, Surface][],
  cap?: Surface
) {
  const p = (u: number, radius: number, depth: number): V => [
    x + radius * Math.cos(TAU * u),
    y + radius * Math.sin(TAU * u),
    depth,
  ]
  for (const [next, depth, surface] of profile) {
    b.grid(n, 1, (u, v) => p(u, mix(r, next, v), mix(z, depth, v)), surface)
    r = next
    z = depth
  }
  if (cap) for (let i = 0; i < n; i++) b.tri([x, y, z], p(i / n, r, z), p((i + 1) / n, r, z), cap)
}

function fastener(b: Batch, x: number, y: number, z: number, radius: number) {
  turned(
    b,
    x,
    y,
    12,
    radius,
    z - 0.001,
    [
      [radius * 0.9, z + 0.0009, recess],
      [radius * 0.73, z + 0.0016, anodized],
      [radius * 0.51, z + 0.0016, graphite],
    ],
    recess
  )
  b.ring([x, y, z + 0.0018], radius * 0.54, radius * 0.4, steel, 6)
}

function pushbutton(b: Batch, x: number, y: number, color: number, plus: boolean, wide = false) {
  const r = wide ? 0.0163 : 0.0133
  turned(
    b,
    x,
    y,
    20,
    r,
    0.019,
    [
      [r, 0.025, recess],
      [r * 0.91, 0.028, anodized],
      [r * 0.79, 0.028, wide ? light(color, 0.92) : graphite],
      [r * 0.77, 0.027, recess],
      [r * 0.74, 0.031, wide ? graphite : [color, 1]],
      [r * 0.62, 0.032, wide ? rubber : [color, 15, 1.28]],
    ],
    wide ? rubber : [color, 15, 1.33]
  )
  face(b, x, y, 0.0324, 0.0115, 0.0019, white)
  if (plus) face(b, x, y, 0.0326, 0.0019, 0.0115, white)
}

function rotary(b: Batch, d: number, y: number) {
  const x = d * 0.111
  const enamel: Surface = [d < 0 ? 0xde4129 : 0x42bac3, 1]
  turned(
    b,
    x,
    y,
    24,
    0.019,
    0.017,
    [
      [0.019, 0.022, graphite],
      [0.018, 0.024, steel],
      [0.017, 0.036, enamel],
      [0.015, 0.038, anodized],
      [0.0135, 0.038, graphite],
      [0.0125, 0.037, recess],
    ],
    rubber
  )
  // Radial knurling on the exposed red/aqua collar, set behind its
  // polished front shoulder so the index stays legible as the wheel turns.
  for (let i = 0; i < 24; i++) {
    b.grid(
      1,
      1,
      (u, v) => {
        const angle = ((i + 0.23 * u) * TAU) / 24
        const radius = 0.0182 - 0.0008 * v
        return [x + radius * Math.cos(angle), y + radius * Math.sin(angle), 0.025 + 0.01 * v]
      },
      [d < 0 ? 0x782018 : 0x215961, 1]
    )
  }
  for (let j = -4; j <= 4; j++) {
    const a = 0.476 * j
    const mark = (r: number, w: number, z: number): V => [
      x + Math.sin(a) * r + Math.cos(a) * w,
      y + Math.cos(a) * r - Math.sin(a) * w,
      z,
    ]
    const tip = j ? 0.025 : 0.027
    const h = j ? 0.00078 : 0.00123
    b.quad(
      mark(0.022, -h, 0.021),
      mark(0.022, h, 0.021),
      mark(tip, h, 0.021),
      mark(tip, -h, 0.021),
      j ? white : enamel
    )
  }
  face(b, x, y + 0.008, 0.0376, 0.0021, 0.0094, white)
}

// Separate key caps, knurled ends and three strips tracking the brake
// and accelerator. The levers turn with their cast spokes.
function rockerKeys(b: Batch, model: number, d: number, y: number) {
  pushbutton(b, d * 0.087, y + 0.002, model === 1 ? accent[1] : 0xafe8ff, d > 0, true)
  for (let i = 0; i < 3; i++) {
    const at: Mount = (x, dy, z) => [d * (0.124 + x), y + (1 - i) * 0.0115 + dy - x * 0.078, z - x * 0.08]
    surround(
      b,
      at,
      0.032,
      0.0109,
      0.0031,
      0.018,
      [
        [0.0006, 0.0245, graphite],
        [0.0015, 0.0255, steel],
      ],
      rubber
    )
    const t = 1 - (i + 0.5) / 3
    const lamp: Surface = [d < 0 ? 0xff482e : accent[model], d < 0 ? 21 : 22, 1.2]
    b.grid(1, 1, (u, v) => at(-0.011 + 0.011 * u, (v - 0.5) * 0.0028, 0.0259), lamp, [t, 0, t, 1])
    for (let j = 0; j < 3; j++)
      b.grid(
        1,
        1,
        (u, v) => at(0.004 + 0.0028 * j + 0.0014 * u, (v - 0.5) * 0.0043, 0.0263),
        j === 1 ? white : steel
      )
  }
}

// The red and green RS plungers sit below a horizontal pressure ladder.
// The LM puts the same feedback outboard of its dials, the XR inboard.
function raceKeys(b: Batch, model: number, d: number, y: number) {
  const color = d < 0 ? 0xff3427 : accent[model]
  if (model === 3) {
    pushbutton(b, d * 0.096, y - 0.008, 0x2c3037, false)
    pushbutton(b, d * 0.127, y - 0.008, d < 0 ? 0xe72219 : 0x0ab58a, true)
  } else if (model === 5) rotary(b, d, y)
  else pushbutton(b, d * 0.133, y - 0.002, d < 0 ? 0xee2a1b : 0xe2c718, d > 0)
  for (let i = 0; i < 5; i++) {
    const t = (i + 0.5) / 5
    const x = d * (model === 3 ? 0.089 + 0.011 * i : model === 5 ? 0.141 : 0.077 + 0.007 * i)
    const cy = y + (model === 3 ? 0.015 : model === 5 ? 0.009 * (i - 2) : -0.002)
    const w = model === 3 ? 0.0087 : 0.0045
    const h = model === 7 ? 0.009 + t * 0.011 : 0.0057
    face(b, x, cy, 0.021, w + 0.002, h + 0.002, recess)
    face(b, x, cy, 0.0216, w, h, [color, d < 0 ? 21 : 22, 1.24], [t, 0, t, 1])
    face(b, x, cy + h * 0.5, 0.0219, w, 0.00085, steel)
  }
}

function switchWing(b: Batch, model: number, d: number, radius: number) {
  const keyY = [-0.014, -0.016, 0, -0.0155, 0, -0.0285, 0, -0.0345][model]
  const top = model === 3 ? 0.031 : 0.027
  const base = model === 0 ? anodized : model === 1 ? graphite : carbon
  const lip: Surface = model === 0 ? anodized : model === 7 ? graphite : [accent[model], 15, 1.37]
  const section = (u: number, v: number, h: number): V => {
    const flare = Math.sin(Math.PI * u)
    return [
      d * mix(0.037, radius - 0.005, u),
      keyY + 0.012 - 0.024 * u + (top + 0.002 * flare - 0.003 * u) * v,
      h + 0.003 * flare - 0.005 * u,
    ]
  }
  const strip = (y: number, z: number, endY: number, endZ: number, s: Surface) =>
    b.grid(10, 1, (u, v) => section(u, mix(y, endY, v), mix(z, endZ, v)), s)
  strip(0.73, -0.011, 1.1, 0.01, graphite)
  strip(1.1, 0.01, 1, 0.015, model === 7 ? carbon : steel)
  strip(1, 0.015, 0.89, 0.017, base)
  strip(0.89, 0.017, 0.8, 0.015, graphite)
  strip(0.8, 0.015, -0.84, 0.015, model === 3 ? rubber : carbon)
  strip(-0.84, 0.015, -1, 0.016, lip)
  strip(-1, 0.016, -1.1, 0.012, model === 0 ? steel : graphite)
  strip(-1.1, 0.012, -1.1, -0.011, graphite)

  const height = model === 3 || model === 5 ? 0.055 : 0.043
  const pod: Mount = (x, y, z) => [d * (0.11 + x), keyY + y - 0.075 * x, z]
  surround(
    b,
    pod,
    0.087,
    height,
    0.009,
    0.009,
    [
      [0.001, 0.017, recess],
      [0.0025, 0.02, graphite],
      [0.004, 0.019, recess],
    ],
    model === 7 || model === 5 ? carbon : rubber
  )
  if (model === 0 || model === 1) rockerKeys(b, model, d, keyY)
  else raceKeys(b, model, d, keyY)
}

// Project the glyph atlas in the face plane of a shallow domed glass badge.
// Its rim sits inside the two concentric turned lips of the horn button.
function glassBadge(b: Batch, model: number, radius: number) {
  const lip: Surface = model === 0 || model === 4 ? anodized : light(accent[model], model === 6 ? 1 : 0.77)
  turned(b, 0, 0, 48, radius + 0.005, 0.043, [
    [radius + 0.005, 0.048, recess],
    [radius + 0.0033, 0.051, graphite],
    [radius + 0.0017, 0.052, lip],
    [radius, 0.051, graphite],
  ])
  b.grid(
    12,
    12,
    (u, v) => {
      const sx = 2 * u - 1,
        sy = 2 * v - 1
      const x = sx * Math.sqrt(1 - 0.5 * sy * sy)
      const y = sy * Math.sqrt(1 - 0.5 * sx * sx)
      return [radius * x, radius * y, 0.0545 - 0.0035 * (x * x + y * y)]
    },
    [0x10141d, finish.badge],
    ([x, y]) => [x / radius, y / radius]
  )
}

function hornButton(b: Batch, model: number) {
  const gt = model === 2,
    sp = model === 6
  const r = sp ? 0.052 : gt ? 0.057 : 0.061
  const metal: Surface = sp ? [0xdfc8a4, 1] : anodized
  const hide: Surface = [model === 0 ? 0x282b37 : model === 4 ? 0x4e2a1f : 0x3a2420, 15]
  turned(
    b,
    0,
    0,
    56,
    r,
    -0.018,
    [
      [r, 0.015, rubber],
      [r + 0.0005, 0.023, graphite],
      [r - 0.002, 0.028, metal],
      [r - 0.0045, 0.031, model === 0 ? graphite : metal],
      [r - 0.005, 0.032, recess],
      [r - 0.006, 0.037, hide],
      [r - 0.009, 0.042, hide],
      [r - 0.012, 0.044, hide],
      [0.034, 0.044, hide],
    ],
    recess
  )
  for (let i = 0; i < 6; i++) {
    const a = (TAU * (i + (sp ? 0 : 0.5))) / 6
    const distance = r - (sp ? 0.0116 : 0.0128)
    fastener(b, Math.cos(a) * distance, Math.sin(a) * distance, 0.044, model === 4 ? 0.0029 : 0.0038)
  }
  glassBadge(b, model, sp ? 0.031 : gt ? 0.0338 : 0.035)
}

function squareHub(b: Batch, model: number) {
  const rally = model === 3
  // The back of the moulding tapers into the shaft so the inside corner
  // clears the lower edge of the speedometer at full lock.
  const at: Mount = (x, y, z) => {
    const t = smooth(-0.02, 0.029, z)
    return [x * mix(0.76, 1, t), y * mix(0.84, 1, t), z]
  }
  surround(
    b,
    at,
    0.132,
    rally ? 0.115 : 0.111,
    rally ? 0.019 : 0.026,
    -0.02,
    [
      [0, 0.019, rubber],
      [0.0015, 0.028, graphite],
      [0.004, 0.035, rally ? steel : graphite],
      [0.007, 0.042, steel],
      [0.009, 0.044, graphite],
    ],
    [rally ? 0x393c41 : 0x302a2c, 15]
  )
  for (const d of [-1, 1]) {
    if (!rally) fastener(b, 0, 0.043 * d, 0.044, 0.0039)
    for (const v of [-1, 1]) {
      fastener(b, d * (rally ? 0.044 : 0.04), v * (rally ? 0.037 : 0.029), 0.044, rally ? 0.0058 : 0.0047)
    }
  }
  glassBadge(b, model, rally ? 0.035 : 0.033)
}

function screenHub(b: Batch, model: number) {
  const lm = model === 5
  const y = lm ? -0.001 : -0.005
  const at: Mount = (x, dy, z) => [x, y + dy, z]
  surround(
    b,
    (x, dy, z) => [x * mix(0.76, 1, smooth(-0.015, 0.042, z)), dy - 0.001, z],
    0.136,
    0.097,
    lm ? 0.02 : 0.024,
    -0.015,
    [
      [0, 0.022, carbon],
      [0.002, 0.031, lm ? graphite : rubber],
      [0.005, 0.037, lm ? anodized : carbon],
      [0.007, 0.042, graphite],
    ],
    lm ? carbon : rubber
  )
  surround(
    b,
    at,
    0.114,
    0.066,
    0.011,
    0.041,
    [
      [0.001, 0.046, graphite],
      [0.003, 0.049, lm ? anodized : graphite],
      [0.0044, 0.0475, blackGlass],
    ],
    light(0x05070c)
  )
  face(b, 0, y, 0.048, 0.068, 0.034, [accent[model], 4], [0.354, 0.023, 0.646, 0.227])
  for (const d of [-1, 1]) {
    if (lm) {
      face(b, 0.044 * d, y, 0.048, 0.0036, 0.035, light(d < 0 ? 0xffaa42 : 0x37ffe5))
      for (const v of [-1, 1]) fastener(b, d * 0.056, y + 0.03 * v, 0.043, 0.0041)
    } else {
      for (let j = 0; j < 2; j++) {
        const x = 0.038 + 0.008 * j
        b.grid(
          1,
          1,
          (u, v) => [d * (x + 0.004 * u + 0.005 * v), y - 0.015 + 0.025 * v, 0.049],
          light(j ? 0xff3620 : accent[model])
        )
      }
    }
  }
}

export function steering(b: Batch, model: number) {
  const start = b.count
  const profile = wheelProfile(model)
  const { scale, radius, bottom } = profile
  steeringRim(b, model, profile)
  steeringSpokes(b, model, radius, bottom)
  if (model !== 2 && model !== 4 && model !== 6) for (const d of [-1, 1]) switchWing(b, model, d, radius)
  if (model === 5 || model === 7) screenHub(b, model)
  else if (model === 1 || model === 3) squareHub(b, model)
  else hornButton(b, model)
  b.scaleFrom(start, scale)
}
