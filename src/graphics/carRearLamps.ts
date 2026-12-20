import { mix } from '../game/math'
import { alloy, carbon, darkMetal, gap } from './carShell'
import type { Batch, Surface, V } from './mesh'

export type Patch = (u: number, v: number, lift?: number) => V
export const ruby: Surface = [0xa30a21, 7, 0.92]
export const red: Surface = [0xff1024, 7, 1.68]
export const led: Surface = [0xff3438, 7, 2.24]
export const glass: Surface = [0x48151c, 19]
const reverse: Surface = [0x8a97af, 27]

// Centres of the outer light guides, in the local coordinates of the rear panel.
export const lightCenters = [
  [0.703, 0.699],
  [0.692, 0.744],
  [0.57, 0.722],
  [0.77, 0.746],
  [0.706, 0.781],
  [0.694, 0.688],
  [0.589, 0.702],
  [0.711, 0.697],
] as const

// SP. A single oval tail light echoes the front projector. A bright
// chrome return and a shallow clear dome stand proud of the painted tail.
export function roadsterLamps(b: Batch, face: Patch, lenses: Batch) {
  const [x, y] = lightCenters[6]
  const ring = (u: number, r: number, lift: number) => {
    const a = Math.PI * 2 * u
    const c = Math.cos(a),
      s = Math.sin(a)
    return face(
      x + r * 0.189 * c * (1 + 0.163 * s * s),
      y - 0.068 + r * (0.103 * s * (1 + 0.32 * c * c) + 0.013 * c),
      lift
    )
  }
  const band = (a: number, z: number, h: number, k: number, mat: Surface) =>
    b.grid(36, 1, (u, v) => ring(u, mix(a, z, v), mix(h, k, v)), mat)
  band(1, 0.965, -0.007, 0.013, gap)
  band(0.965, 0.89, 0.013, 0.027, alloy)
  band(0.89, 0.805, 0.027, 0.019, ruby)
  band(0.805, 0.556, 0.019, 0.027, red)
  band(0.744, 0.638, 0.024, 0.029, led)
  band(0.556, 0.414, 0.027, 0.01, ruby)
  band(0.414, 0.36, 0.01, 0.014, darkMetal)
  b.grid(36, 3, (u, v) => ring(u, 0.36 - 0.359 * v, 0.014 + 0.007 * v * (2 - v)), reverse)
  for (let i = -2; i <= 2; i++) {
    const dx = i * 0.021
    b.grid(1, 2, (u, v) => face(x + dx + 0.003 * u, y - 0.087 + 0.038 * v + 0.071 * dx, 0.022), darkMetal)
  }
  lenses.grid(36, 6, (u, v) => ring(u, 0.904 - 0.903 * v, 0.028 + 0.024 * v * (2 - v)), glass)
}

// XR. The two raked branches form an arrow. The inner branch narrows
// into individual light bars and ends beside the reverse projector.
export function spyderLamps(b: Batch, face: Patch, lenses: Batch) {
  const [cx, cy] = lightCenters[7]
  for (const high of [true, false]) {
    const guide: Patch = (u, v, d = 0) => {
      const x = mix(high ? 0.183 + 0.054 * v : 0.532 - 0.075 * v, 0.807 + 0.084 * v, u)
      const y = high ? cy + (x - cx) * 0.07 : mix(0.582, 0.708, u)
      return face(x, y + (v - 0.5) * (high ? 0.036 : 0.043), (high ? 0.039 : 0.028) + d)
    }
    b.grid(20, 2, guide, ruby)
    for (const e of [0, 1]) {
      b.grid(20, 1, (u, v) => guide(u, e, 0.002 - 0.027 * v), carbon)
      b.grid(1, 3, (u, v) => guide(e, v, 0.002 - 0.027 * u), carbon)
    }
    b.grid(20, 1, (u, v) => guide(u, 0.109 + 0.782 * v, 0.005), red)
    b.grid(20, 1, (u, v) => guide(u, 0.447 + 0.273 * v, 0.008), led)
    lenses.grid(20, 4, (u, v) => guide(u, v, 0.005 + 0.013 * Math.sin(v * Math.PI)), glass)
  }
  for (let i = 0; i < 3; i++) {
    const vane: Patch = (u, v, d = 0) =>
      face(0.311 + 0.044 * i + 0.025 * u + 0.021 * v, 0.579 + 0.004 * i + v * 0.036, 0.025 + d)
    b.grid(2, 2, vane, ruby)
    b.grid(1, 2, (u, v) => vane(0.111 + 0.725 * u, v, 0.006), red)
  }
  b.grid(6, 2, (u, v) => face(0.206 + 0.083 * u + 0.021 * v, 0.578 + 0.034 * v, 0.024), reverse)
}

// RS. The middle row of each tower contains the reversing cells. The
// remaining pixels turn the corner into a short guide on the hatch door.
export function pixelLamps(b: Batch, face: Patch, lenses: Batch) {
  const [outer, cy] = lightCenters[3]
  const cx = outer - 0.083
  const tower: Patch = (u, v, lift = 0) => {
    const q = 2 * u - 1,
      t = 2 * v - 1
    const edge = (q * t) ** 6
    const x = cx + q * (0.136 - 0.011 * edge) + t * 0.005
    const y = cy + t * (0.141 - 0.012 * edge)
    return face(x, y, 0.022 + 0.012 * (1 - q * q) + lift)
  }
  // Use the same vertical rows at both levels of detail. Coarser chords
  // across the top bevel would cover parts of the upper row of pixels.
  b.grid(12, 11, tower, gap)
  for (const e of [0, 1]) {
    const bevel = (v: number) => 0.011 - 0.032 * v
    b.grid(12, 2, (u, v) => tower(u, e + (2 * e - 1) * v * 0.032, bevel(v)), darkMetal)
    b.grid(2, 11, (u, v) => tower(e + (2 * e - 1) * u * 0.032, v, bevel(u)), carbon)
  }
  for (let row = 0; row < 3; row++)
    for (let column = 0; column < 3; column++) {
      const clear = row === 1 && column < 2
      const cell = (u: number, v: number, h: number) =>
        tower(0.058 + column * 0.304 + 0.274 * u, 0.056 + row * 0.305 + 0.278 * v, h)
      b.grid(4, 2, (u, v) => cell(u, v, 0.003), clear ? darkMetal : ruby)
      b.grid(4, 2, (u, v) => cell(0.074 + 0.852 * u, 0.089 + 0.822 * v, 0.006), clear ? reverse : red)
      b.grid(4, 1, (u, v) => cell(0.11 + 0.78 * u, 0.65 + 0.186 * v, 0.008), clear ? reverse : led)
    }
  lenses.grid(12, 11, (u, v) => tower(u, v, 0.011 + 0.011 * Math.sin(v * Math.PI)), glass)
  for (let i = 0; i < 3; i++) {
    const tile: Patch = (u, v, h = 0) => face(0.281 + 0.086 * i + u * 0.072, 0.787 + 0.041 * v, 0.018 + h)
    b.grid(4, 2, tile, ruby)
    b.grid(4, 1, (u, v) => tile(u, 0.125 + 0.75 * v, 0.004), red)
    lenses.grid(4, 2, (u, v) => tile(u, v, 0.008 + 0.005 * Math.sin(v * Math.PI)), glass)
  }
}

// S9. Both straight rails and the 180-degree return use the same cross
// section. The two halves join on the centreline to enclose the script.
export function racetrackLamps(b: Batch, face: Patch, lenses: Batch) {
  const [cx, top] = lightCenters[4]
  const cy = top - 0.09
  const rail = (arc: boolean, d: number, steps: number) => {
    const path: Patch = (u, v, lift = 0) => {
      const r = 0.059 + 0.062 * v
      const a = (u - 0.5) * Math.PI
      const x = arc ? cx + r * Math.cos(a) : cx * u
      const y = cy + (arc ? Math.sin(a) : d) * r
      return face(x, y, 0.026 + lift)
    }
    for (const edge of [0, 1]) b.grid(steps, 1, (u, v) => path(u, edge, 0.003 - 0.023 * v), darkMetal)
    b.grid(steps, 2, path, ruby)
    b.grid(steps, 2, (u, v) => path(u, 0.102 + 0.796 * v, 0.004), red)
    b.grid(steps, 1, (u, v) => path(u, 0.53 + 0.223 * v, 0.006), led)
    lenses.grid(steps, 4, (u, v) => path(u, v, 0.004 + 0.017 * Math.sin(v * Math.PI)), glass)
  }
  for (const d of [-1, 1]) rail(false, d, 16)
  rail(true, 1, 20)
  // The small vanes catch the strip lights in the rotating showroom.
  for (let i = 0; i < 8; i++) {
    const x = 0.327 + i * 0.049
    const vane: Patch = (u, v, h = 0) =>
      face(x + u * 0.026 + v * 0.031, cy - 0.038 + 0.076 * v, 0.016 + 0.011 * u + h)
    b.grid(1, 2, (u, v) => vane(0.8 * u, v), i < 3 ? reverse : darkMetal)
    b.grid(1, 2, (u, v) => vane(0.8 + 0.2 * u, v), i < 3 ? darkMetal : ruby)
    b.grid(1, 2, (u, v) => vane(1, v, -0.019 * u), carbon)
  }
}

// LM. Narrow split guides rise toward the endplates. Each lower guide
// breaks into swept fins before reaching the centre reversing lamp.
export function finLamps(b: Batch, face: Patch, lenses: Batch) {
  const [cx, cy] = lightCenters[5]
  const path: Patch = (u, v, lift = 0) => {
    const x = mix(0.245 + 0.071 * (1 - v), 0.817 + 0.072 * v, u)
    const y = cy + 0.017 + 0.09 * (x - cx) + 0.043 * (v - 0.5) - 0.022 * Math.sin(Math.PI * u)
    return face(x, y, 0.026 + lift)
  }
  b.grid(22, 2, path, ruby)
  for (const e of [0, 1]) {
    b.grid(22, 1, (u, v) => path(u, e, 0.003 - 0.026 * v), carbon)
    b.grid(1, 3, (u, v) => path(e, v, 0.003 - 0.026 * u), carbon)
  }
  b.grid(22, 1, (u, v) => path(u, 0.071 + 0.858 * v, 0.004), red)
  b.grid(22, 1, (u, v) => path(u, 0.46 + 0.31 * v, 0.006), led)
  lenses.grid(22, 4, (u, v) => path(u, v, 0.004 + 0.016 * Math.sin(v * Math.PI)), glass)
  for (let i = 0; i < 7; i++) {
    const span = 0.036 + 0.006 * i
    const vane: Patch = (u, v, h = 0) => {
      const x = 0.354 + 0.057 * i + 0.037 * u + span * v
      const y = 0.602 + 0.002 * i + (0.025 + i ** 2 * 0.0012) * v
      return face(x, y, 0.026 + h)
    }
    b.grid(2, 2, vane, ruby)
    b.grid(1, 2, (u, v) => vane(0.13 + 0.74 * u, v, 0.006), red)
    b.grid(1, 2, (u, v) => vane(1, v, 0.004 - u * 0.022), carbon)
  }
  b.grid(6, 1, (u, v) => face(0.206 + 0.106 * u + 0.032 * v, 0.602 + v * 0.024, 0.02), reverse)
}
