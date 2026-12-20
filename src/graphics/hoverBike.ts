import { mix, TAU } from '../game/math'
import { profiles } from './carProfile'
import { alloy, carbon, darkMetal, deckPaint, gap, paint, rubber } from './carShell'
import { fairing } from './hoverForm'
import { bikeMirrors, handlebars, instrumentRack } from './hoverControls'
import { hoverRider } from './hoverRider'
import type { Batch, Surface, V } from './mesh'

// The bike's short aero screen curves over the instrument tray. Its
// geometric parameterisation is also used for wind-driven rain in the visor.
export function hoverScreen(u: number, v: number): V {
  const [base, top] = profiles[8].roof
  const t = 2 * v - 1
  return [
    t * (0.226 - 0.037 * u + 0.009 * Math.sin(Math.PI * u)),
    0.941 + 0.351 * u + 0.024 * Math.sin(Math.PI * u) - (0.054 + 0.033 * u) * t * t,
    mix(base, top, u) + (0.074 - 0.045 * u) * t * t,
  ]
}

export const hoverRearCamera: V = [0, 0.956, 1.342]
export const hoverEmitters: { front: V; rear: V; outlets: V[] } = {
  front: [0.279, 0.793, -1.465],
  rear: [0.154, 1.034, 1.338],
  outlets: [[0.397, 0.641, 1.578]],
}

const iris: Surface = [0xffffff, 11]
const glass: Surface = [0x192841, 19]
const enamel: Surface = [0x0b172c, 2]
const grille: Surface = [0x3b465b, 13]
const headlight: Surface = [0xc6f6ff, 8, 1.45]
const red: Surface = [0xff1833, 7, 1.81]
const pulse = (strength = 1): Surface => [0xffffff, 28, strength]

// The three central shells overlap along a load-bearing carbon spine.
// Leave openings for the rider's knees and the exposed swing links.
function frame(b: Batch) {
  fairing(b, carbon, [
    [-1.422, 0, 0.539, 0.081, 0.046],
    [-1.13, 0, 0.51, 0.205, 0.144],
    [-0.51, 0, 0.493, 0.188, 0.173],
    [0.071, 0, 0.481, 0.132, 0.139],
    [0.59, 0, 0.533, 0.159, 0.16],
    [1.26, 0, 0.563, 0.085, 0.058],
  ])
  fairing(
    b,
    rubber,
    [
      [-0.91, 0, 0.651, 0.216, 0.144],
      [-0.46, 0, 0.682, 0.204, 0.19],
      [0.157, 0, 0.682, 0.139, 0.16],
      [0.57, 0, 0.73, 0.155, 0.153],
      [1.18, 0, 0.848, 0.172, 0.082],
    ],
    0.43
  )
  // A high, pinched tank and deep saddle keep the waist readable in profile.
  const tank = fairing(b, paint, [
    [-0.702, 0, 0.824, 0.144, 0.083],
    [-0.481, 0, 0.868, 0.225, 0.115],
    [-0.242, 0, 0.858, 0.24, 0.129],
    [-0.074, 0, 0.831, 0.182, 0.097],
    [0.091, 0, 0.793, 0.109, 0.055],
  ])
  b.grid(20, 8, (u, v) => tank(-0.611 + 0.641 * u, (v - 0.5) * 0.49, 0.003), carbon)
  b.tube([0, 0.974, -0.341], [0, 0.998, -0.341], 0.066, darkMetal, 24, 0.063)
  b.tube([0, 0.998, -0.341], [0, 1.001, -0.341], 0.05, iris, 24)
  b.box(0, 1.003, -0.341, 0.059, 0.005, 0.014, gap)
  const seat = fairing(
    b,
    [0x262334, 3],
    [
      [-0.034, 0, 0.824, 0.116, 0.048],
      [0.205, 0, 0.815, 0.145, 0.054],
      [0.397, 0, 0.814, 0.169, 0.064],
      [0.531, 0, 0.846, 0.179, 0.077],
      [0.638, 0, 0.923, 0.15, 0.067],
    ],
    0.426
  )
  const start = b.count
  for (const a of [0.758, 0.842]) {
    b.grid(24, 1, (u, v) => seat(0.046 + 0.514 * u, a + 0.036 * v, 0.003), a < 0.8 ? 0x636e88 : gap)
  }
  for (let i = 0; i < 7; i++)
    b.grid(12, 1, (u, v) => seat(0.105 + 0.053 * i + 0.032 * u * u + 0.006 * v, 0.7 * u, 0.003), 0x101323)
  const hip: V = [0.177, 0.711, 0.221]
  b.tube([0.164, 0.524, -0.52], hip, 0.044, iris, 12, 0.027)
  b.tube(hip, [0.187, 0.477, 0.424], 0.033, darkMetal, 12)
  b.tube([0.18, 0.526, -0.54], [0.155, 0.396, 0.375], 0.035, darkMetal, 12)
  b.tube([0.147, 0.48, -0.032], [0.147, 0.713, 0.388], 0.019, alloy, 12)
  b.tube([0.147, 0.475, -0.041], [0.147, 0.5, 0.004], 0.038, darkMetal, 10)
  b.tube([0.147, 0.691, 0.348], [0.147, 0.728, 0.415], 0.039, darkMetal, 10)
  b.beam([0.147, 0.717, 0.394], [0.13, 0.796, 0.435], 0.053, 0.043, carbon)
  for (let i = 0; i < 6; i++) {
    const t = 0.038 * i
    b.tube([0.147, 0.499 + t, -0.006 + 1.8 * t], [0.147, 0.519 + t, 0.03 + 1.8 * t], 0.0325, iris, 10, 0.032, false)
  }
  // The footrest pivots on the lower frame, not on the lifting pod.
  b.beam(hip, [0.232, 0.434, 0.344], 0.043, 0.036, carbon)
  b.tube([0.149, 0.421, 0.326], [0.306, 0.421, 0.326], 0.026, darkMetal, 12)
  b.tube([0.208, 0.421, 0.326], [0.302, 0.421, 0.326], 0.029, rubber, 12)
  b.tube([0.305, 0.421, 0.326], [0.312, 0.421, 0.326], 0.024, alloy, 10)
  for (const [x, y, z] of [hip, [0.19, 0.531, -0.401], [0.204, 0.444, 0.351]]) {
    b.tube([x - 0.019, y, z], [x + 0.028, y, z], 0.041, carbon, 12)
    b.tube([x + 0.028, y, z], [x + 0.036, y, z], 0.025, alloy, 10)
    b.tube([x + 0.036, y, z], [x + 0.038, y, z], 0.012, gap, 6)
  }
  // Slotted inverter casing behind the knee cut-out.
  b.box(0.151, 0.622, -0.292, 0.121, 0.183, 0.318, darkMetal)
  for (let i = 0; i < 8; i++) {
    const z = -0.432 + 0.04 * i
    b.beam([0.218, 0.556, z], [0.218, 0.686, z + 0.046], 0.017, 0.016, carbon)
  }
  b.mirrorX(start)
}

function nose(b: Batch, windows: Batch) {
  const first = b.count
  const deck = fairing(
    b,
    deckPaint,
    [
      [-1.606, 0, 0.723, 0.058, 0.036],
      [-1.513, 0, 0.77, 0.15, 0.074],
      [-1.274, 0, 0.821, 0.244, 0.113],
      [-1.065, 0, 0.845, 0.271, 0.13],
      [-0.84, 0, 0.856, 0.274, 0.136],
      [-0.662, 0, 0.819, 0.19, 0.099],
    ],
    0.36,
    32
  )
  // Constant seam coordinates keep the composite nose free of a bonnet
  // split while retaining the same geometry in the first-person pass.
  b.setUVFrom(first, 0, 1)
  windows.grid(16, 24, hoverScreen, [0x172839, 16])
  b.grid(4, 24, (u, v) => hoverScreen(0.048 * u, v), rubber)
  b.grid(2, 24, (u, v) => hoverScreen(1 + 0.016 * u, v), carbon)
  // Raised crest ends below the tip of the screen.
  b.grid(18, 6, (u, v) => deck(-1.574 + 0.402 * u, (v - 0.5) * (0.7 - 0.24 * u), 0.004), carbon)
  b.grid(12, 4, (u, v) => deck(-1.49 + 0.083 * v, (0.5 - u) * 0.82, 0.009), [0xffffff, 10])
  const hub = (u: number, r: number, d: number): V => {
    const s = Math.sin(TAU * u),
      c = Math.cos(TAU * u)
    return [0.057 * r * c * (1 + 0.29 * s * s), 0.723 + 0.035 * r * s * (1 + 0.29 * c * c), -1.606 + d]
  }
  b.grid(20, 2, (u, v) => hub(u, 1.06 - 0.14 * v, 0.013 - 0.025 * v), carbon)
  b.grid(20, 1, (u, v) => hub(u, 0.92 - 0.104 * v, -0.012 + 0.002 * v), iris)
  b.grid(20, 1, (u, v) => hub(u, 0.816 - 0.087 * v, -0.01 + 0.006 * v), rubber)
  for (let i = 0; i < 20; i++)
    b.tri(hub(i / 20, 0.729, -0.004), hub((i + 1) / 20, 0.729, -0.004), hub(0, 0, -0.004), grille)
  b.box(0, 0.723, -1.612, 0.061, 0.004, 0.004, pulse(0.93))
  const start = b.count
  b.grid(16, 2, (u, v) => hoverScreen(u, 1 - v * 0.018), carbon)
  b.grid(
    16,
    2,
    (u, v) => {
      const p = hoverScreen(u, 1)
      return [p[0] + 0.002 * v, p[1] - 0.013 * v, p[2] + 0.011 * v]
    },
    darkMetal
  )
  for (const t of [0.11, 0.32, 0.55]) {
    const [x, y, z] = hoverScreen(t, 0.988)
    b.tube([x - 0.004, y, z], [x + 0.009, y, z], 0.008, alloy, 8)
  }
  // Headstock fairing and its swept return under the screen.
  fairing(
    b,
    paint,
    [
      [-1.36, 0.191, 0.823, 0.024, 0.037],
      [-1.147, 0.222, 0.893, 0.048, 0.064],
      [-0.872, 0.233, 0.942, 0.061, 0.107],
      [-0.755, 0.209, 0.919, 0.049, 0.075],
      [-0.667, 0.166, 0.869, 0.013, 0.017],
    ],
    0.238,
    16
  )
  b.grid(20, 1, (u, v) => deck(-1.508 + 0.35 * u, 0.666 + 0.103 * v + 0.115 * u, 0.005), gap)
  b.grid(20, 1, (u, v) => deck(-1.508 + 0.35 * u, 0.674 + 0.063 * v + 0.115 * u, 0.008), pulse(0.84))
  b.mirrorX(start)
}

// Intake, shoulder lamp and lift duct form a single cowling on either
// side. The livery projects onto the broad, almost vertical outer cheek.
function intake(b: Batch, windows: Batch) {
  const cheek = fairing(
    b,
    paint,
    [
      [-1.501, 0.246, 0.675, 0.085, 0.073],
      [-1.374, 0.284, 0.657, 0.149, 0.153],
      [-1.119, 0.324, 0.638, 0.163, 0.185],
      [-0.782, 0.34, 0.659, 0.155, 0.185],
      [-0.557, 0.293, 0.675, 0.147, 0.175],
      [-0.375, 0.215, 0.729, 0.093, 0.087],
      [-0.292, 0.175, 0.739, 0.021, 0.015],
    ],
    0.445
  )
  // Undercut the cheek with a dark aerodynamic chine and illuminated rail.
  b.grid(30, 10, (u, v) => cheek(-1.486 + 1.108 * u, 2.123 + 0.716 * v - 0.063 * u, 0.006), carbon)
  b.grid(30, 2, (u, v) => cheek(-1.456 + 1.018 * u, 2.32 + 0.076 * v - 0.058 * u, 0.011), pulse())
  b.grid(30, 2, (u, v) => cheek(-1.448 + 1.032 * u, 2.455 + 0.029 * v - 0.058 * u, 0.009), alloy)
  const nose: V = [0.249, 0.651, -1.546]
  const slot = (u: number, r: number, z: number): V => {
    const c = Math.cos(u * TAU),
      s = Math.sin(u * TAU)
    return [
      nose[0] + 0.089 * c * (1 + 0.39 * s * s) * r,
      nose[1] + 0.059 * s * (1 + 0.33 * c * c) * r + 0.016 * c * r,
      nose[2] + z + 0.019 * c * r,
    ]
  }
  b.grid(24, 4, (u, v) => slot(u, 0.87 + 0.18 * v, -0.012 + 0.039 * v), carbon)
  b.grid(24, 2, (u, v) => slot(u, 1.05 + 0.2 * v, 0.027 + 0.074 * v), paint)
  b.grid(24, 1, (u, v) => slot(u, 0.83 + 0.044 * v, -0.013), iris)
  b.grid(24, 2, (u, v) => slot(u, 0.804 + 0.026 * v, 0.011 - 0.024 * v), gap)
  for (let i = 0; i < 24; i++)
    b.tri(slot(i / 24, 0.81, 0.011), slot((i + 1) / 24, 0.81, 0.011), slot(0, 0, 0.011), grille)
  for (let j = -1; j <= 1; j++)
    b.beam([0.181, 0.639 + j * 0.025, -1.56], [0.317, 0.663 + j * 0.025, -1.531], 0.009, 0.006, darkMetal)
  // Three projectors sit behind a single lens. The white signature wraps
  // around the corner to stay visible at grazing angles.
  const eye = (u: number, v: number, lift: number): V => [
    0.115 + 0.32 * u + 0.022 * v,
    0.714 + 0.08 * u + 0.057 * v + 0.018 * u * u - 0.02 * v * u,
    -1.578 + 0.13 * u + 0.182 * u ** 3 + 0.069 * v - lift,
  ]
  b.grid(24, 8, (u, v) => eye(u, v, 0), enamel)
  b.grid(24, 3, (u, v) => eye(u, 1 + 0.106 * v, -0.032 * v), carbon)
  for (const end of [0, 1]) {
    b.grid(24, 2, (u, v) => eye(u, end, -0.048 * v), carbon)
    b.grid(2, 8, (u, v) => eye(end, v, -0.05 * u), carbon)
  }
  b.grid(24, 2, (u, v) => eye(0.025 + 0.953 * u, 0.793 + 0.152 * v, 0.008), headlight)
  b.grid(12, 2, (u, v) => eye(0.013 + 0.398 * u, 0.074 + 0.121 * v, 0.007), headlight)
  b.grid(2, 6, (u, v) => eye(0.013 + 0.032 * u, 0.092 + 0.785 * v, 0.008), headlight)
  for (let i = 0; i < 3; i++) {
    const t = 0.224 + i * 0.173
    b.grid(6, 4, (u, v) => eye(t + 0.15 * u, 0.303 + 0.332 * v, 0.004), darkMetal)
    b.grid(6, 4, (u, v) => eye(t + 0.019 + 0.11 * u, 0.36 + 0.21 * v, 0.009), headlight)
  }
  b.grid(6, 2, (u, v) => eye(0.84 + 0.121 * u, 0.275 + 0.193 * v, 0.005), [0xff982b, 6, 1.45])
  windows.grid(24, 8, (u, v) => eye(u, v, 0.011 + 0.007 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI)), glass)
  // Planing wing and two fluted pressure bleeds.
  const fin = fairing(
    b,
    carbon,
    [
      [-1.405, 0.381, 0.49, 0.015, 0.013],
      [-1.142, 0.467, 0.507, 0.086, 0.018],
      [-0.916, 0.493, 0.532, 0.075, 0.016],
      [-0.802, 0.469, 0.54, 0.022, 0.01],
    ],
    0.421,
    12
  )
  b.grid(16, 2, (u, v) => fin(-1.259 + 0.447 * u, 0.984 + 0.847 * v, 0.002), iris)
  for (let i = 0; i < 3; i++) {
    const at = (u: number, v: number, h: number) =>
      cheek(-0.944 + 0.101 * i + 0.046 * u - 0.091 * v, 0.293 + 0.619 * v, h)
    b.grid(4, 8, (u, v) => at(u, v, 0.006), gap)
    b.grid(2, 8, (u, v) => at(0.733 + 0.267 * u, v, 0.009 + 0.009 * u), darkMetal)
  }
}

// A ring of insulated coils around the downward-facing magnetic well.
// The split lower lip leaves the levitation glow visible from the side.
function liftPod(b: Batch, z: number, x: number, y: number, w: number, len: number) {
  const at = (u: number, r: number, h: number): V => {
    const a = u * TAU,
      c = Math.cos(a),
      s = Math.sin(a)
    return [x + w * r * c * (1 + 0.191 * s * s), y + h, z + len * r * s * (1 + 0.316 * c * c)]
  }
  const band = (r0: number, r1: number, h0: number, h1: number, s: Surface) =>
    b.grid(32, 2, (u, v) => at(u, mix(r0, r1, v), mix(h0, h1, v)), s)
  band(0.714, 1, 0.202, 0.101, carbon)
  band(1, 0.98, 0.101, 0.077, iris)
  band(0.98, 0.937, 0.077, 0.057, pulse(1.52))
  band(0.937, 0.99, 0.057, 0.045, darkMetal)
  band(0.99, 0.889, 0.045, 0.004, carbon)
  band(0.889, 0.756, 0.004, 0, iris)
  band(0.756, 0.683, 0, 0.013, pulse(1.72))
  band(0.683, 0.437, 0.013, 0.043, gap)
  band(0.437, 0.281, 0.043, 0.05, pulse(1.35))
  for (let i = 0; i < 32; i++)
    b.tri(at(i / 32, 0.281, 0.05), at((i + 1) / 32, 0.281, 0.05), at(0, 0, 0.052), grille)
  for (let i = 0; i < 8; i++) {
    const coil = (u: number, v: number) => at((i + 0.135 + 0.73 * u) / 8, 1.007 - 0.104 * v, 0.094 + 0.077 * v)
    b.grid(4, 2, coil, i % 2 ? iris : darkMetal)
  }
}

// The swept rear cowl is separate from the nacelles below it. Its outer
// tips carry the brake LEDs, leaving a clear corridor for the camera.
function tail(b: Batch, windows: Batch) {
  fairing(b, carbon, [
    [0.439, 0, 0.774, 0.12, 0.066],
    [0.687, 0, 0.846, 0.201, 0.094],
    [1.064, 0, 0.909, 0.231, 0.088],
    [1.314, 0, 0.947, 0.154, 0.052],
  ])
  const cap = fairing(
    b,
    paint,
    [
      [0.568, 0, 0.892, 0.158, 0.056],
      [0.742, 0, 0.94, 0.232, 0.081],
      [1.071, 0, 0.973, 0.262, 0.086],
      [1.305, 0, 0.993, 0.223, 0.051],
    ],
    0.385
  )
  b.grid(18, 6, (u, v) => cap(0.574 + 0.477 * u, (v - 0.5) * 0.976, 0.004), carbon)
  for (let j = 0; j < 4; j++) {
    const z = 0.688 + 0.07 * j
    const slat = (u: number, v: number, depth = 0) =>
      cap(z + 0.022 * v + 0.021 * Math.abs(2 * u - 1), (0.5 - u) * 0.82, 0.007 + 0.008 * v - depth)
    b.grid(12, 2, slat, darkMetal)
    b.grid(12, 1, (u, v) => slat(u, 1, 0.013 * v), carbon)
    for (const end of [0, 1]) b.grid(2, 1, (u, v) => slat(end, u, 0.013 * v), carbon)
  }
  b.grid(10, 6, (u, v) => cap(1.162 + 0.085 * v, (u - 0.5) * 0.636, 0.005), [0xffffff, 10])
  const [x, y, z] = hoverRearCamera
  b.tube([x, y, z - 0.1], [x, y, z - 0.006], 0.032, carbon, 16, 0.027)
  b.tube([x, y, z - 0.007], [x, y, z - 0.002], 0.022, alloy, 16)
  b.tube([x, y, z - 0.002], [x, y, z], 0.018, enamel, 16)
  b.ring([x, y, z + 0.0004], 0.012, 0.009, [0x28698a, 6], 16)
  const lamp = (u: number, v: number, d: number): V => [
    0.019 + 0.239 * u - 0.013 * v,
    0.968 + 0.063 * u + 0.049 * v - 0.026 * u * u,
    1.327 - 0.055 * u ** 4 + 0.007 * v + d,
  ]
  const start = b.count,
    glassStart = windows.count
  b.grid(20, 6, (u, v) => lamp(u, v, 0), [0x391023, 2])
  for (const end of [0, 1]) {
    b.grid(20, 2, (u, v) => lamp(u, end, -v * 0.064), carbon)
    b.grid(2, 6, (u, v) => lamp(end, v, -u * 0.057), carbon)
  }
  for (const edge of [0, 0.629])
    b.grid(20, 2, (u, v) => lamp(0.036 + 0.931 * u, 0.046 + edge + 0.215 * v, 0.004), red)
  b.grid(2, 4, (u, v) => lamp(0.922 + 0.056 * u, 0.148 + 0.636 * v, 0.004), red)
  for (let i = 0; i < 8; i++)
    b.grid(2, 2, (u, v) => lamp(0.096 + 0.102 * i + 0.049 * u, 0.353 + 0.215 * v, 0.004), [0xff6376, 7, 1.17])
  windows.grid(20, 6, (u, v) => lamp(u, v, 0.009), glass)
  // White reversing bars lie below the brake lamp, on the camera bridge.
  b.box(0.103, 0.935, 1.3, 0.126, 0.041, 0.066, rubber)
  b.box(0.103, 0.935, 1.336, 0.101, 0.015, 0.009, [0xb8c9de, 27])
  b.tube([0.162, 0.81, 0.783], [0.294, 0.714, 1.153], 0.045, darkMetal, 10)
  b.tube([0.114, 0.836, 1.055], [0.258, 0.637, 1.273], 0.035, iris, 10)
  b.beam([0.123, 0.914, 1.157], [0.095, 0.771, 1.299], 0.027, 0.03, carbon)
  b.mirrorX(start)
  windows.mirrorX(glassStart)
  // Narrow plate bracket hangs between, and clear of, the two jets.
  b.box(0, 0.794, 1.31, 0.315, 0.123, 0.037, carbon)
  b.box(0, 0.794, 1.328, 0.303, 0.112, 0.012, darkMetal)
  b.quad(
    [-0.146, 0.744, 1.335],
    [0.146, 0.744, 1.335],
    [0.146, 0.844, 1.335],
    [-0.146, 0.844, 1.335],
    [0xffffff, 9]
  )
  b.box(0, 0.852, 1.336, 0.101, 0.005, 0.012, [0xc4dcff, 6])
}

// Annular nozzle with a recessed fan and individually scalloped vectoring
// petals. The last rolled lip and the renderer share an exhaust anchor.
function nozzle(b: Batch) {
  const [x, y, z] = hoverEmitters.outlets[0]
  const ring = (u: number, r: number, d: number): V => [x + r * Math.cos(u * TAU), y + r * Math.sin(u * TAU), z + d]
  const layer = (r0: number, r1: number, d0: number, d1: number, material: Surface) =>
    b.grid(36, 2, (u, v) => ring(u, mix(r0, r1, v), mix(d0, d1, v)), material)
  layer(0.167, 0.176, -0.221, -0.168, darkMetal)
  layer(0.176, 0.167, -0.168, -0.13, iris)
  layer(0.167, 0.157, -0.13, -0.108, pulse(1.19))
  layer(0.157, 0.153, -0.108, -0.008, carbon)
  layer(0.153, 0.142, -0.008, 0, alloy)
  layer(0.142, 0.131, 0, -0.028, darkMetal)
  layer(0.131, 0.124, -0.028, -0.033, pulse(1.48))
  layer(0.124, 0.116, -0.033, -0.092, gap)
  layer(0.116, 0.093, -0.092, -0.101, pulse(1.65))
  layer(0.093, 0.054, -0.101, -0.14, carbon)
  for (let j = 0; j < 12; j++) {
    const vane = (u: number, v: number, h: number) => {
      const r = mix(0.056, 0.11, v)
      return ring((j + u * 0.63 + 0.406 * v) / 12, r, -0.085 + 0.019 * v + h + 0.012 * u)
    }
    b.grid(2, 6, (u, v) => vane(u, v, 0), iris)
    b.grid(2, 6, (u, v) => vane(1, v, -0.012 * u), darkMetal)
    const plate = (u: number, v: number, h: number) => {
      const r = 0.173 - 0.019 * v + 0.004 * Math.sin(Math.PI * u)
      const d = -0.115 + 0.106 * v - 0.018 * Math.abs(2 * u - 1) * v
      return ring((j + 0.022 + 0.952 * u) / 12, r + h, d)
    }
    b.grid(4, 6, (u, v) => plate(u, v, 0), iris)
    b.grid(4, 1, (u, v) => plate(u, 1, -0.012 * v), alloy)
    b.grid(4, 1, (u, v) => plate(u, 0.136 + 0.064 * v, 0.001), carbon)
  }
  b.tube([x, y, z - 0.139], [x, y, z - 0.071], 0.056, darkMetal, 18, 0.054)
  layer(0.054, 0.044, -0.071, -0.057, alloy)
  layer(0.044, 0.029, -0.057, -0.054, pulse(1.82))
  b.tube([x, y, z - 0.081], [x, y, z - 0.044], 0.041, enamel, 18, 0.026)
  b.tube([x, y, z - 0.044], [x, y, z - 0.042], 0.015, pulse(1.64), 12)
}

function nacelle(b: Batch) {
  const cowling = fairing(
    b,
    paint,
    [
      [0.54, 0.323, 0.615, 0.059, 0.111],
      [0.718, 0.355, 0.636, 0.177, 0.189],
      [0.99, 0.398, 0.654, 0.205, 0.209],
      [1.267, 0.407, 0.656, 0.194, 0.181],
      [1.409, 0.397, 0.641, 0.168, 0.166],
    ],
    0.157
  )
  // A recessed vane stack seals the leading face of the nacelle. Its
  // short duct projects forward of the blue shoulder and clears the boot.
  const duct = (u: number, r: number, d: number): V => {
    const a = TAU * u,
      c = Math.cos(a),
      s = Math.sin(a)
    return [0.323 + 0.061 * c * r, 0.615 + 0.119 * s * r, 0.535 + d + 0.01 * s * r]
  }
  b.grid(20, 2, (u, v) => duct(u, 1 + 0.342 * v, -0.027 + 0.084 * v), carbon)
  b.grid(20, 1, (u, v) => duct(u, 1 - 0.151 * v, -0.027 - 0.003 * v), iris)
  b.grid(20, 2, (u, v) => duct(u, 0.849 - 0.165 * v, -0.03 + 0.018 * v), rubber)
  for (let i = 0; i < 20; i++)
    b.tri(duct(i / 20, 0.684, -0.012), duct((i + 1) / 20, 0.684, -0.012), duct(0, 0, -0.012), grille)
  for (let j = -2; j <= 2; j++) {
    const h = 0.615 + 0.028 * j,
      w = 0.042 - 0.003 * j * j
    b.box(0.323, h, 0.513 + j * 0.002, w * 2, 0.008, 0.012, j ? darkMetal : pulse(0.78))
  }
  b.grid(24, 12, (u, v) => cowling(0.578 + 0.809 * u, 2.041 + 1.941 * v, 0.004), carbon)
  b.grid(24, 2, (u, v) => cowling(0.595 + 0.77 * u, 2.172 + 0.097 * v, 0.008), pulse(0.85))
  for (const a of [1.02, 1.17])
    b.grid(
      24,
      2,
      (u, v) => cowling(0.685 + 0.662 * u, a + 0.035 * v - 0.306 * u, 0.006),
      a > 1.1 ? pulse(0.83) : gap
    )
  // Sloping grille along the top cheek of each pod.
  b.grid(18, 8, (u, v) => cowling(0.751 + 0.528 * u + 0.042 * v, 0.025 + 0.526 * v, 0.004), [0x485066, 21])
  for (let i = 0; i < 6; i++) {
    const z = 0.798 + i * 0.078
    b.grid(2, 8, (u, v) => cowling(z + 0.017 * u + 0.042 * v, 0.012 + 0.55 * v, 0.007 + 0.012 * u), iris)
    b.grid(2, 8, (u, v) => cowling(z + 0.017 + 0.004 * u + 0.042 * v, 0.012 + 0.55 * v, 0.019 - 0.014 * u), carbon)
  }
  // The lower braces and outer tail vane make each thruster read as an
  // independent unit, including in the straight-on chase view.
  b.tube([0.142, 0.579, 0.461], [0.346, 0.591, 0.793], 0.053, iris, 12)
  b.tube([0.129, 0.52, 0.903], [0.388, 0.503, 1.098], 0.042, darkMetal, 12)
  const fin = fairing(
    b,
    carbon,
    [
      [0.982, 0.542, 0.609, 0.026, 0.041],
      [1.157, 0.564, 0.616, 0.061, 0.059],
      [1.4, 0.552, 0.661, 0.048, 0.097],
      [1.539, 0.558, 0.709, 0.017, 0.083],
    ],
    0.39,
    12
  )
  b.grid(14, 6, (u, v) => fin(1.011 + 0.524 * u, 0.033 + 0.876 * v, 0.005), iris)
  b.grid(14, 2, (u, v) => fin(1.064 + 0.467 * u, 1.147 + 0.21 * v, 0.004), pulse(0.9))
  nozzle(b)
}

export function hoverBike(b: Batch, windows: Batch) {
  frame(b)
  nose(b, windows)
  tail(b, windows)
  instrumentRack(b, false)
  bikeMirrors(b, false)
  handlebars(b, false)
  hoverRider(b)
  const start = b.count,
    glassStart = windows.count
  intake(b, windows)
  nacelle(b)
  liftPod(b, -1.011, 0.309, 0.281, 0.148, 0.39)
  liftPod(b, 0.997, 0.386, 0.29, 0.181, 0.37)
  b.mirrorX(start)
  windows.mirrorX(glassStart)
}
