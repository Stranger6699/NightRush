import { mix } from '../game/math'
import type { V } from './mesh'

// All dimensions in metres. The axles and overhangs also locate the spray,
// light flares and exhaust flames on the moving car.
export const profiles = [
  {
    frontAxle: -1.365,
    rearAxle: 1.405,
    length: 2.26,
    trackHalf: 0.828,
    tireHalfWidth: 0.139,
    tireRadius: 0.352,
    height: 1.354,
    roof: [-1.06, -0.2, 0.42, 1.54],
    frontWidth: 0.91,
    rearWidth: 0.939,
    hood: 0.69,
    deck: 0.925,
    shutLine: 0.5,
  },
  {
    frontAxle: -1.44,
    rearAxle: 1.36,
    length: 2.315,
    trackHalf: 0.848,
    tireHalfWidth: 0.151,
    tireRadius: 0.352,
    height: 1.158,
    roof: [-1.51, -0.46, 0.085, 1.22],
    frontWidth: 0.95,
    rearWidth: 0.98,
    hood: 0.57,
    deck: 0.875,
    shutLine: 0.425,
  },
  {
    frontAxle: -1.35,
    rearAxle: 1.335,
    length: 2.22,
    trackHalf: 0.817,
    tireHalfWidth: 0.131,
    tireRadius: 0.352,
    height: 1.376,
    roof: [-0.795, -0.026, 0.59, 1.465],
    frontWidth: 0.89,
    rearWidth: 0.917,
    hood: 0.75,
    deck: 0.95,
    shutLine: 0.625,
  },
] as const

export const sillHeight = 0.145
export const topSteps = 18
export const sideSteps = 12

// Dense samples near the shoulder form a rolled edge with a vertical tangent.
export const span = (u: number) => {
  const q = u * u * u * u
  return u * (1.125 - 0.125 * q * q)
}
export const roll = (u: number) => {
  const q = u * u
  const cube = q * q * q
  return q * (0.014 + 0.048 * cube * cube)
}
export const sideTuck = (v: number) => (1 - v) * (0.005 + 0.051 * (1 - v) * (1 - v))

// The front and rear join the quarter panels at a common cross section.
// One half is described here, from the centre line out and the sill up.
export function endSection(model: number, end: -1 | 1) {
  const p = profiles[model]
  const width = end === -1 ? p.frontWidth : p.rearWidth
  const height = end === -1 ? p.hood : p.deck
  const z = end * (p.length - 0.2)
  const top = (u: number): V => [span(u) * width, height - roll(u), z]
  const side = (v: number): V => [width - sideTuck(v), mix(sillHeight, height - roll(1), v), z]
  return { width, height, z, side, top }
}
