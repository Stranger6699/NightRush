import { isRoadster } from '../../game/catalog'
import { clamp, mix, smooth } from '../../game/math'
import { endSection, roll, sideSteps, sideTuck, sillHeight, span, topSteps } from '../../graphics/carProfile'
import { profiles } from './chassis'
import type { Batch, Surface, V } from '../../graphics/mesh'

export const paint: Surface = [0xffffff, 1]
export const deckPaint = [0xffffff, 22] satisfies Surface
const flank: Surface = [0xffffff, 23]
export const carbon: Surface = [0x191c23, 4]
export const rubber: Surface = [0x14161d, 3]
export const alloy: Surface = [0xa1a5ad, 5]
export const darkMetal: Surface = [0x464c59, 5]
export const gap = 0x090911

// Cubic Hermite stations [distance, ordinate, tangent]. Horizontal tangents
// at the extrema keep the wheel haunches and roof from overshooting.
export function curve(...stations: [number, number, number][]) {
  return (z: number) => {
    let i = 1
    while (i < stations.length - 1 && z > stations[i][0]) i++
    const a = stations[i - 1],
      b = stations[i]
    const width = b[0] - a[0]
    const t = clamp((z - a[0]) / width)
    return mix(a[1], b[1], t * t * (3 - 2 * t)) + width * t * (1 - t) * mix(a[2], -b[2], t)
  }
}

// Clamped cubic through the three-dimensional body stations. Solve for
// the second derivatives together so adjoining spans have the same
// curvature, including the long portions above and behind each wheel.
export function fair(startSlope: number, endSlope: number, ...p: [number, number][]) {
  const end = p.length - 1
  const span = p.slice(1).map(([z], i) => z - p[i][0])
  const slope = span.map((len, i) => (p[i + 1][1] - p[i][1]) / len)
  const a = [0, ...span],
    c = [...span, 0]
  const b = p.map((_, i) => 2 * (a[i] + c[i]))
  const d = p.map((_, i) => 6 * ((slope[i] ?? endSlope) - (slope[i - 1] ?? startSlope)))
  for (let i = 1; i <= end; i++) {
    const v = a[i] / b[i - 1]
    b[i] -= v * c[i - 1]
    d[i] -= v * d[i - 1]
  }
  for (let i = end; i >= 0; i--) d[i] = (d[i] - c[i] * (d[i + 1] ?? 0)) / b[i]
  return (z: number) => {
    let i = 0
    while (i + 1 < end && z > p[i + 1][0]) i++
    const h = span[i]
    const v = clamp((z - p[i][0]) / h),
      u = 1 - v
    return mix(p[i][1], p[i + 1][1], v) + ((h * h) / 6) * ((u * u * u - u) * d[i] + (v * v * v - v) * d[i + 1])
  }
}

function blend5(a: number, b: number, t: number) {
  const v = clamp((t - a) / (b - a))
  return v * v * v * (10 + v * (6 * v - 15))
}

// Heights along the spine and shoulder, half-widths in plan and the door
// cut in side elevation. The spine and shoulder each specify the start
// tangent, four heights in metres and the final slope into the boot lid.
const moulds = [
  {
    spine: [0.184, 0.836, 0.838, 0.902, 0.938, 0.012],
    shoulder: [0.19, 0.916, 0.865, 0.895, 1.004, -0.1094],
    plan: [0.973, 0.9, 0.98],
    door: [-0.735, 0.433, -0.746, 0.483, 0.222],
    opening: 0.397,
    seam: 0.642,
  },
  {
    spine: [0.208, 0.735, 0.757, 0.818, 0.851, 0.012],
    shoulder: [0.381, 0.895, 0.84, 0.879, 0.984, -0.1724],
    plan: [1.003, 0.92, 1.015],
    door: [-1.066, 0.129, -0.803, 0.036, 0.226],
    opening: 0.395,
    seam: 0.612,
  },
  {
    spine: [0.153, 0.892, 0.894, 0.932, 0.951, 0.044],
    shoulder: [0.194, 0.949, 0.908, 0.932, 1.018, -0.0669],
    plan: [0.951, 0.894, 0.961],
    door: [-0.488, 0.6, -0.682, 0.645, 0.239],
    opening: 0.41,
    seam: 0.697,
  },
  {
    spine: [0.151, 0.888, 0.912, 0.946, 0.963, 0.012],
    shoulder: [0.284, 0.973, 0.917, 0.942, 1.03, -0.0372],
    plan: [0.96, 0.904, 0.964],
    door: [-0.757, 0.414, -0.726, 0.45, 0.231],
    opening: 0.415,
    seam: 0.667,
  },
  {
    spine: [0.15, 0.884, 0.893, 0.921, 0.934, 0.012],
    shoulder: [0.186, 0.946, 0.91, 0.961, 1.07, -0.1777],
    plan: [1.006, 0.922, 1.028],
    door: [-0.524, 0.657, -0.584, 0.613, 0.227],
    opening: 0.41,
    seam: 0.695,
  },
  {
    spine: [0.204, 0.749, 0.768, 0.803, 0.846, -0.055],
    shoulder: [0.403, 0.937, 0.847, 0.888, 1.026, -0.2506],
    plan: [1.017, 0.913, 1.034],
    door: [-0.985, 0.164, -0.749, -0.014, 0.247],
    opening: 0.404,
    seam: 0.606,
  },
  {
    spine: [0.255, 0.841, 0.808, 0.801, 0.827, 0.012],
    shoulder: [0.368, 0.935, 0.835, 0.84, 0.939, -0.2688],
    plan: [0.921, 0.832, 0.936],
    door: [-0.613, 0.536, -0.625, 0.512, 0.22],
    opening: 0.414,
    seam: 0.662,
  },
  {
    spine: [0.195, 0.731, 0.762, 0.775, 0.819, 0.012],
    shoulder: [0.393, 0.905, 0.812, 0.84, 0.99, -0.2506],
    plan: [1.025, 0.933, 1.039],
    door: [-0.909, 0.137, -0.728, -0.007, 0.239],
    opening: 0.406,
    seam: 0.6,
  },
] as const

// Car-specific transverse sections. All dimensions in metres. The two
// extremes are the short folded corners of the GT and the continuously
// rolled fenders of the SP. Keep the bumper stations immutable. The
// differences are in the panel sections between them, not the lighting.
// [roll depth, roll exponent, cheek, lip, shoulder begin/end]
const sections = [
  [0.061, 12.3, 0.025, 0.007, 0.247, 0.939],
  [0.058, 11.7, 0.028, 0.005, 0.317, 0.907],
  [0.052, 12.6, 0.029, 0.009, 0.332, 0.934],
  [0.051, 12.9, 0.027, 0.003, 0.275, 0.928],
  [0.079, 11.8, 0.026, 0.007, 0.284, 0.927],
  [0.084, 10.9, 0.027, 0.005, 0.272, 0.914],
  [0.099, 6.85, 0.041, 0.007, 0.184, 0.801],
  [0.061, 11.9, 0.028, 0.005, 0.345, 0.901],
] as const

// Half-bonnet coordinates [transverse station, longitudinal distance].
// The same outline cuts the pressing and locates the rolled duct liner.
type Opening = (u: number, v: number) => [number, number]
const heatOutlets: Partial<Record<number, Opening>> = {
  0: (u, v) => [0.238 + 0.047 * v + (0.145 + 0.037 * v) * u, -1.786 + 0.289 * v + 0.034 * u],
  1: (u, v) => [0.218 + 0.055 * v + (0.116 + 0.072 * v) * u, -1.881 + 0.253 * v + 0.054 * u],
  3: (u, v) => [(0.274 - 0.041 * v) * u, -1.793 + 0.309 * v + 0.033 * u * u],
  4: (u, v) => [0.349 + 0.024 * v + (0.155 - 0.013 * v) * u, -1.92 + 0.675 * v - 0.054 * u],
  6: (u, v) => {
    const half = 0.018 - 0.0094 * (2 * u - 1) ** 12
    return [0.2694 + 0.17 * u + 0.0352 * v, -1.457 + 0.057 * u - half + (0.172 + 2 * half) * v]
  },
  5: (u, v) => [0.069 + 0.264 * u + 0.119 * v * (1 - 0.47 * u), -2.002 + 0.389 * v + 0.133 * u * u - 0.061 * u * v],
  7: (u, v) => [0.225 + 0.129 * u + 0.134 * v, -1.883 + 0.353 * v + 0.033 * u],
}

// The GT scoop faces forward, the S9 cowl opens at the back. The
// unbroken edges of both stampings use the same samples as the bonnet.
const ramAir: Partial<Record<number, Opening>> = {
  2: (u, v) => [u * (0.254 + 0.073 * v), mix(-1.723 + 0.041 * u * u, -0.976 - 0.034 * u * u, v)],
  4: (u, v) => [u * (0.214 + 0.096 * v), mix(-2.091 + 0.118 * u ** 4, -1.086 - 0.029 * u * u, v)],
}

// Stations on the door skin in (longitudinal position, elevation). Leave
// room for the rolled edge and the return into the rear wheel house.
const airScoops: Partial<Record<number, Opening>> = {
  1: (u, v) => [
    mix(0.07 + 0.292 * v - 0.036 * Math.sin(v * Math.PI), 0.8 + 0.166 * v ** 1.29, u),
    mix(0.234 + 0.037 * u, 0.658 + 0.127 * u - 0.061 * (1 - u) ** 3, v),
  ],
  5: (u, v) => [
    mix(0.053 + 0.209 * v * v, 0.838 + 0.159 * v ** 1.28, u),
    mix(0.26 + 0.01 * u, 0.655 + 0.139 * u - 0.032 * (1 - u) ** 3, v),
  ],
  7: (u, v) => [
    mix(0.052 + 0.196 * v * v, 0.808 + 0.151 * v ** 1.36, u),
    mix(0.267 + 0.012 * u, 0.621 + 0.139 * u - 0.037 * (1 - u) ** 4, v),
  ],
}

// Front brake discharge ports share a cut edge with the liners in
// carTrim. In the GT a pair of body-coloured bridges divides the port.
const extractors: Partial<Record<number, Opening>> = {
  0: (u, v) => [mix(-0.892 - 0.085 * v, -0.76 + 0.007 * v, u), 0.391 + 0.022 * u + v * (0.291 + 0.05 * u)],
  2: (u, v) => [-0.841 + 0.159 * u - 0.033 * v, 0.502 + 0.012 * u + 0.143 * v],
  4: (u, v) => [mix(-0.943 - 0.044 * v, -0.596 - 0.022 * v, u), mix(0.452 + 0.078 * u, 0.747 - 0.023 * u, v)],
}

// Engine-bay apertures. On the VX the glazing crosses the centreline
// and has a separate cooling gallery outboard of its frame.
const deckOpenings: Partial<Record<number, Opening>> = {
  1: (u, v) => [u * (0.407 + 0.018 * v), mix(1.235 - 0.064 * u * u, 1.937 - 0.091 * u ** 6, v)],
  5: (u, v) => [0.079 + u * (0.369 + 0.042 * v), mix(1.327 - 0.061 * u * u, 1.981 - 0.121 * u * u, v)],
  7: (u, v) => [0.017 + (0.083 + (0.177 + 0.11 * v) * v * v) * u, 1.013 + 0.935 * v],
}
const rearSlot: Opening = (u, v) => [0.492 * u * (1 - 0.025 * (2 * v - 1) ** 6), 2.014 - 0.009 * u * u + 0.056 * v]
const sideGallery: Opening = (u, v) => [0.522 + 0.103 * u + 0.014 * v, 1.265 + 0.612 * v - 0.069 * u]

function rounded(shape?: Opening): Opening | undefined {
  if (!shape) return
  return (u, v) => {
    const x = 2 * u - 1,
      y = 2 * v - 1
    const bevel = (x * y) ** 6
    return shape(u - 0.045 * x * bevel, v - 0.019 * y * bevel)
  }
}

// The rounded prow of the SP carries the shoulder farther down its flank.
const prowRoll = (m: number, u: number) => (m === 6 ? 0.013 * u * u + 0.098 * u ** 8.78 : roll(u))

// The bumper and the bonnet share this cross-section. A round lamp needs
// more height above its bezel. On the three wedge noses the leading edge
// of the outboard wing sits higher than the centre of the bonnet.
export function frontSection(m: number) {
  const section = endSection(m, -1)
  const brow = profiles[m].brow + [0.058, 0.057, 0.071, 0.049, 0.044, 0.098, 0.09, 0.078][m]
  const { flare } = section
  // Deeper sweeps give the low cars longer lamp nacelles, while the
  // centre of the splitter stays at the same physical overhang.
  const sweep = [0, 0.069, 0, 0.01, 0.047, 0.044, 0.029, 0.063][m]
  const z = section.z + sweep
  const height = section.height + [0.016, 0.007, 0.045, 0.012, 0.023, 0.018, 0.037, 0.009][m]
  const width = section.width + [0.019, 0.028, 0.017, 0.009, 0.012, 0.021, 0.008, 0.027][m]
  const top = (u: number): V => [span(u) * width, mix(height, brow, flare(span(u))) - prowRoll(m, u), z]
  const side = (v: number): V => [width - sideTuck(v), mix(sillHeight, brow - prowRoll(m, 1), v), z]
  return { ...section, z, sweep, width, height, brow, top, side }
}

export function shell(m: number) {
  const datum = profiles[m]
  const p = m === 1 ? { ...datum, roof: [-1.376, -0.365, 0.169, 1.22] as const } : datum
  const { frontAxle: f, rearAxle: r } = p
  const { z: start, width: nose, height: hood, brow, flare } = frontSection(m),
    finish = endSection(m, 1).z
  const mould = moulds[m]
  const { spine, shoulder: rail, plan, opening } = mould
  const wedge = m === 1 || m === 5 || m === 7
  // Independent centre, shoulder and plan lines let the nose drop between
  // the front wheels and the rear quarters stand proud of the trunk.
  const [drop, exponent, cheek, lip, begin, end] = sections[m]
  const flat = [0.317, 0.406, 0.377, 0.299, 0.379, 0.418, 0.234, 0.415][m]
  const middle = fair(
    spine[0],
    spine[5],
    [start, hood],
    [f, spine[1]],
    [-0.69, spine[2]],
    [0.65, spine[3]],
    [r + 0.15, spine[4]],
    [finish, p.deck + [0, 0, 0.009, 0, 0.012, 0.03, 0.012, 0][m]]
  )
  const shoulder = fair(
    rail[0],
    rail[5],
    [start, brow],
    [f, rail[1]],
    [wedge ? -0.614 : -0.474, rail[2]],
    [0.494, rail[3]],
    [r, rail[4]],
    [finish, p.deck + [0.014, 0.025, 0.059, 0.066, 0.059, 0.037, 0.034, 0.042][m]]
  )
  // Broad crowns, rather than a circular bulge laid over each axle.
  // Keep the sill, waist and shoulder in the same family of sections.
  const clearance = p.trackHalf + p.tireHalfWidth + (m === 3 ? 0.009 : 0.011)
  const frontWidth = Math.max(plan[0], clearance)
  const backWidth = Math.max(plan[2], clearance + 0.003)
  const onset = [0.219, 0.229, 0.248, 0.2, 0.182, 0.246, 0.34, 0.234][m]
  const tail = [0.192, 0.151, 0.183, 0.192, 0.19, 0.123, 0.265, 0.135][m]
  const planWidth = fair(
    onset,
    -tail,
    [start, nose],
    [f - 0.323, frontWidth - 0.012],
    [f, frontWidth],
    [f + 0.348, frontWidth - 0.012],
    [wedge ? -0.244 : -0.053, plan[1]],
    [r - 0.36, backWidth - 0.012],
    [r, backWidth],
    [r + 0.34, backWidth - 0.011],
    [finish, p.rearWidth]
  )
  const swell = (z: number) => {
    const bow = clamp((z - start) / (f - start)),
      aft = clamp((finish - z) / (finish - r))
    return (1 - (1 - bow) ** 3 * (1 + 1.68 * bow)) * (1 - (1 - aft) ** 3)
  }
  // Height of maximum beam, lower and upper returns, shoulder radius
  // control and additional draw-in at the foot of the door. The front
  // and rear wings use the same uninterrupted convex section as the door.
  const [peak, tuck, returnDepth, corner, inset] = [
    [0.598, 0.074, 0.055, 0.228, 0.023],
    [0.63, 0.079, 0.052, 0.21, 0.037],
    [0.586, 0.071, 0.063, 0.225, 0.018],
    [0.59, 0.068, 0.062, 0.264, 0.017],
    [0.596, 0.079, 0.064, 0.136, 0.027],
    [0.617, 0.087, 0.071, 0.15, 0.035],
    [0.572, 0.086, 0.064, 0.045, 0.024],
    [0.63, 0.083, 0.056, 0.195, 0.037],
  ][m]
  // Keep the barrel right through both bumper joints. The sill and the
  // shoulder each have their own width at the end of the quarter panel.
  const brim = [0.014, 0.011, 0.016, 0.015, 0.017, 0.013, 0.026, 0.012][m]
  const rim = [0.018, 0.025, 0.017, 0.018, 0.021, 0.026, 0.029, 0.024][m]
  const rollSlope = 0.022 + (drop - 0.011) * exponent
  const seam = (z: number) => {
    if (z > 0) return mix(0.715, wedge ? 0.685 : 0.668, clamp((finish - z) / (finish - p.roof[3] + 0.168)))
    const t = clamp((z - start) / (p.roof[0] + (wedge ? 0.15 : 0.119) - start))
    return mix(p.shutLine, mould.seam, t * (1.18 - 0.18 * t))
  }
  const form = (z: number) => blend5(start, f, z) * blend5(finish, r, z)
  const endRoll = (z: number, u: number) => (m === 6 && z < f ? prowRoll(m, u) : roll(u))
  // All heights through a door, the wheel lips and the rolled shoulders
  // share one cross-section. Only this shell holds the sampled stations.
  const makeSection = (z: number) => {
    const k = form(z)
    const arch = swell(z)
    const edge = shoulder(z)
    const h = edge - mix(endRoll(z, 1), drop, k)
    const beam = planWidth(z) + mix(brim, cheek, arch)
    const door = blend5(f + 0.117, wedge ? -0.18 : 0, z) * blend5(r - 0.123, wedge ? 0.23 : 0, z)
    // Match the slope of the rounded end to the side while the two
    // sections are blending, including the deeper shoulder on the SP.
    const endSlope = m === 6 && z < f ? 0.026 + 0.098 * 8.78 : 0.7
    const belt = peak + 0.061 * arch - door * (wedge ? 0.123 : m === 6 ? 0.104 : 0.139)
    const power = (2 + 2 * corner) / (1 - belt)
    const rise = mix(endSlope, rollSlope, k)
    const turn = (rise * power) / (h - sillHeight)
    // Keep enough width on the central pressing for the cooling ports.
    // The raised shoulders begin farther out on the long bonnets.
    const startOfRoll = mix(flat, begin, blend5(f - 0.1, -0.34, z))
    const fall = mix(brim + rim, returnDepth, arch)
    // Match curvature as well as slope at the shoulder. In the top
    // parameter u, the side requires x'' = x_yy (y')² + x_y y''.
    // The span contributes -9 times the width, the rolled edge 12
    // times its tangent. Add the residual with zero value and slope
    // on the rim and a short falloff towards the bonnet.
    const dropRate = mix(
      m === 6 && z < f ? 0.026 + 0.098 * 8.78 * 7.78 : 0.028 + 0.048 * 14 * 13,
      0.022 + (drop - 0.011) * exponent * (exponent - 1),
      k
    )
    const slope = (turn * fall) / rise
    const rate = (2 * fall * (1 + 5 * corner)) / ((1 - belt) * (h - sillHeight)) ** 2
    const bend = 0.5 * (9 * (beam - fall) - 12 * turn * fall + slope * dropRate - rate * rise * rise)
    return { k, belt, arch, edge, h, beam, door, turn, startOfRoll, centre: middle(z), fall, bend }
  }
  const sampled = new Map<number, ReturnType<typeof makeSection>>()
  const section = (z: number) => {
    let sample = sampled.get(z)
    if (!sample) {
      sample = makeSection(z)
      sampled.set(z, sample)
    }
    return sample
  }
  const sideHeight = (z: number) => section(z).h
  const width = (z: number) => section(z).beam
  const top = (z: number, u: number, lift = 0): V => {
    const { k, edge, beam, turn, startOfRoll, centre, fall, bend } = section(z)
    const at = Math.abs(u)
    const x = span(at)
    const arch = mix(flare(x), blend5(startOfRoll, end, x), k)
    const profile = mix(centre, edge, arch)
    const crown = 0.011 * u * u + (drop - 0.011) * Math.abs(u) ** exponent
    // Stamp the LM's central rib into the same panel as the two banks
    // of cooling shutters. Both the crest and the feet are tangent.
    if (m === 5 && z > 1.281 && z < 2.006) {
      const t = (z - 1.281) / 0.725
      const q = clamp(Math.abs(u) / (0.066 - 0.024 * t))
      lift += 0.031 * (1 - q * q) ** 3 * Math.sin(Math.PI * t) ** 2
    }
    return [
      Math.sign(u) * (x * (beam - fall) - turn * fall * (1 - at) * at ** 6 + bend * (1 - at) ** 2 * at ** 21),
      profile - mix(endRoll(z, at), crown, k) + lift,
      z,
    ]
  }
  const side = (z: number, y: number, lift = 0): V => {
    const { h, belt, arch, door, beam, fall } = section(z)
    const v = clamp((y - sillHeight) / (h - sillHeight))
    // The vertex at maximum beam has a vertical tangent. Roll in more
    // progressively below it and reduce the radius towards the crown.
    const away = v - belt
    const lower = Math.min(0, away) / belt
    const upper = Math.max(0, away) / (1 - belt)
    const draw = (mix(0.056 + brim, tuck, arch) + inset * door) * lower ** 2 * (0.8 + 0.2 * lower ** 2)
    const roll = fall * upper ** 2 * (1 - corner + corner * upper ** 2)
    const outer = beam - draw - roll
    return [outer + lift, y, z]
  }
  const wheelFoot = opening * Math.sin(angle) + toe
  const [hinge, latch, lower, rear, bottom] = mould.door
  const door = ([, y, z]: V): [number, number] => {
    const lip = bottom + (wedge ? 0.024 : 0.008) * clamp((z - lower) / (rear - lower))
    const v = clamp((y - lip - 0.052) / (sideHeight(z) - lip - 0.052))
    const t = v * (0.59 + 0.41 * v)
    // One continuous rake either side of the door. The aft edge
    // inclines into the B-pillar without bending back around the handle.
    const nose = mix(lower, hinge, t)
    const tail = mix(rear, latch, v)
    return [Math.min(z - nose, tail - z), y - lip]
  }
  return {
    m,
    p,
    start,
    finish,
    top,
    side,
    width,
    sideHeight,
    opening,
    lip,
    wheelFoot,
    seam,
    hinge,
    latch,
    door,
    outlet: m === 3 || m === 6 ? heatOutlets[m] : rounded(heatOutlets[m]),
    scoop: ramAir[m],
    longOutlet: m === 2 || m === 4 || m === 5 || m === 6,
    deckOpening: m === 1 ? deckOpenings[m] : rounded(deckOpenings[m]),
    rearSlot: m === 1 ? rearSlot : undefined,
    sideGallery: m === 1 ? rounded(sideGallery) : undefined,
    intake: rounded(airScoops[m]),
    extractor: rounded(extractors[m]),
  }
}
export type Shell = ReturnType<typeof shell>

export function mirror(sign: number, p: V): V {
  return [sign * p[0], p[1], p[2]]
}

export const crown = 0.371
export const outer = 0.421
const toe = 0.033
const angle = 1.514
const runout = outer * Math.sin(angle) + toe

// Between the wheel wells only the tops of the doors remain. Close both
// ends on exact deck columns, including at the lower level of detail.
export function roadsterTub(s: Shell) {
  const front = s.p.frontAxle + runout,
    back = s.p.rearAxle - runout
  const edge = (z: number) =>
    (12 + (s.m === 6 ? 1.81 : 1.39) * smooth(front, front + 0.24, z) * smooth(back, back - 0.24, z)) / topSteps
  const rim = (z: number) => s.top(z, edge(z))
  return { front, back, edge, rim }
}

// The closed cars have a real aperture under the greenhouse. Its four
// edges coincide with the station lines of the surrounding skin. Leave
// the scuttle in place on cars with a long bonnet and a short windscreen.
export function passengerCell(s: Shell) {
  const first = s.m === 0 ? -0.698 : s.p.frontAxle + runout
  const back = s.p.rearAxle - runout
  const glass = s.p.roof[0] + (s.m === 4 ? 0.1 : 0.18)
  const cover = glass <= first ? 0 : Math.max(4, Math.ceil((32 * (glass - first)) / (back - first)))
  const front = mix(first, back, cover / 32)
  const edge = () => outletColumns / topSteps
  const rim = (z: number) => s.top(z, edge())
  return { first, front, back, cover, edge, rim }
}

export type Vent = (u: number, v: number, lift: number) => V

// The two sides of each aperture have the same samples as the wing. Build
// the surrounding paint from the four edges inwards so the cooling vanes
// and the mesh can actually sit below the bonnet, including on distant cars.
const leadingSteps = 6,
  toeSteps = 6,
  archSteps = 32
export const outletColumns = 12,
  outletRows = leadingSteps + toeSteps + archSteps / 2
export const longRows = outletRows + archSteps / 2
type Station = (u: number) => number
export const rearRows = archSteps + 8 + 6
export const slotRows = 4
// Press one four-sided ring between an opening and the crown stations.
// Arches are nonlinear in z. Using their own evaluation at the outboard
// edge keeps every sample, even intermediate subdivisions, coincident.
function deckRing(
  b: Batch,
  s: Shell,
  outline: Opening,
  wing: Station[],
  left: number,
  right: number,
  center: boolean
) {
  wing.sort((a, b) => a(0) - b(0))
  const rows = wing.length,
    start = wing[0](0),
    end = wing[rows - 1](1)
  const width = outletColumns / topSteps
  for (const along of [true, false]) {
    for (const edge of [0, 1]) {
      if (along && !edge && center) continue
      const patch: Opening = (t, v) => {
        const u = along ? edge : t,
          w = along ? t : edge
        const [x, z] = outline(u, w)
        const i = Math.min(Math.floor(w * rows), rows - 1)
        const linearZ = mix(start, end, w)
        const outerZ = right === width ? wing[i](w * rows - i) : linearZ
        return [mix(mix(left, right, u), x, v), mix(mix(linearZ, outerZ, u), z, v)]
      }
      b.grid(
        along ? rows : Math.round((right - left) * topSteps),
        8,
        (u, v) => {
          const [x, z] = patch(u, v)
          return s.top(z, x)
        },
        deckPaint,
        ([, , z], u, v) => [s.seam(z), patch(u, v)[0]]
      )
    }
  }
}

// Share the outer rows with the door, roof and wheel well, and the four
// inner rows with the intake liner. The grille is visible through a real
// aperture from either side, including on a distant opponent.
export const ductColumns = 16
export const ductRows = (m: number) => (m === 0 ? 7 : sideSteps)

// Sweep the R7's extractor forward over the top of the wheel house.
// Redistribute the existing columns between the opening and the arch.
// The roll, upper crown and exact sill stations stay fixed.
function archReturn(s: Shell, z: number, y: number) {
  const radial = Math.hypot(z - s.p.frontAxle, y - crown) - outer
  const free = s.sideHeight(z) - y
  const fraction = clamp(radial / (Math.hypot(runout, y - crown) - outer))
  return (
    z -
    0.291 *
      (y - 0.389) *
      fraction *
      smooth(0, 0.16, z - s.p.frontAxle) *
      smooth(0.389, 0.433, y) *
      smooth(0, 0.148, free)
  )
}

// Move the shared boundary aft as the wheel house turns away from
// the inlet. Hold every wheel lip, crown and toe station fixed. This
// makes space for the long rear edge of the scoop without stretching
// the cells of its grille or overlapping the wheel-well liner.
function rearHaunch(s: Shell, z: number, y: number) {
  const radial = Math.hypot(z - s.p.rearAxle, y - crown) - outer
  const fraction = clamp(radial / (Math.hypot(runout, y - crown) - outer))
  const reach = 0.087 * smooth(0.485, 0.744, y)
  return z + reach * fraction * smooth(0, 0.132, s.sideHeight(z) - y) * smooth(0, 0.21, s.p.rearAxle - z)
}

function sidePanel(b: Batch, s: Shell, aperture: Opening | undefined, front: number, rear: number) {
  const flankAt = (z: number, v: number) => s.side(z, mix(sillHeight, s.sideHeight(z), v))
  if (!aperture) {
    b.grid(ductColumns, sideSteps, (u, v) => flankAt(mix(front, rear, u), v), flank, s.door)
    return
  }
  const sport = s.m === 0
  const from = sport ? 4 / sideSteps : 0,
    to = sport ? 11 / sideSteps : 1
  const edgeAt = (v: number) => (sport ? archReturn(s, front, mix(sillHeight, s.sideHeight(front), v)) : front)
  const farEdge = (v: number) => (s.intake ? rearHaunch(s, rear, mix(sillHeight, s.sideHeight(rear), v)) : rear)
  if (sport) {
    for (const [a, z, n] of [
      [0, from, 4],
      [to, 1, 2],
    ]) {
      b.grid(
        ductColumns,
        n,
        (u, t) => {
          const v = mix(a, z, t)
          return flankAt(mix(edgeAt(v), rear, u), v)
        },
        flank,
        s.door
      )
    }
  }
  for (const edge of [0, 1]) {
    for (const upright of [true, false]) {
      b.grid(
        upright ? ductRows(s.m) : ductColumns,
        sport ? 3 : 6,
        (t, k) => {
          const u = upright ? edge : t,
            v = upright ? t : edge
          const [z, y] = aperture(u, v)
          const height = (y - sillHeight) / (s.sideHeight(z) - sillHeight)
          const row = mix(from, to, v)
          const level = mix(row, height, k)
          const a = edgeAt(level),
            b = farEdge(level)
          const end = (z - edgeAt(height)) / (farEdge(height) - edgeAt(height))
          return flankAt(mix(a, b, mix(u, end, k)), level)
        },
        flank,
        s.door
      )
    }
  }
}

export function bodyShell(b: Batch, s: Shell) {
  const { p, start, finish, side, sideHeight, top } = s
  const { frontAxle: f, rearAxle: r } = p
  const inner = s.opening
  const inset = p.trackHalf - p.tireHalfWidth - 0.067
  const open = isRoadster(s.m)
  const floor = 0.04
  b.box(0, 0.13 + floor / 2, 0, inset * 2, floor, finish - start, gap)
  const section = b.count
  type Boundary = (u: number, radius: number) => [number, number]
  const wing: Station[] = [],
    tail: Station[] = []
  const strip = (steps: number, edge: Boundary, well = false, tub?: ReturnType<typeof roadsterTub>) => {
    // UV.x is the lid boundary in this section. UV.y spans the bonnet.
    // These coordinates locate the folded edges of the lid.
    const first = edge(0, outer)[0],
      last = edge(1, outer)[0]
    const aft = s.deckOpening && Math.min(first, last) >= r - runout - 0.0001
    const split = aft
      ? 1
      : (s.outlet || s.scoop) && Math.min(first, last) < f
        ? last > f && !s.longOutlet
          ? 0.5
          : 1
        : 0
    if (split) {
      // Straight, runout and the required half or full arch. The
      // runout is traversed backwards. Record each shared end only once.
      for (let i = 0; i < steps * split; i++)
        (aft ? tail : wing).push(t => edge(first < last ? (i + t) / steps : 1 - (i + t) / steps, outer)[0])
      const from = outletColumns / topSteps
      b.grid(
        steps * split,
        topSteps - outletColumns,
        (u, v) => top(edge(u * split, outer)[0], mix(from, 1, v)),
        deckPaint,
        ([, , z], _, v) => [s.seam(z), mix(from, 1, v)]
      )
    }
    if (split < 1)
      b.grid(
        steps * (1 - split),
        tub ? topSteps - 12 : topSteps,
        (u, v) => {
          const z = edge(mix(split, 1, u), outer)[0]
          const p = top(z, tub ? mix(tub.edge(z), 1, v) : v)
          return p
        },
        deckPaint,
        ([, , z], _, v) => [s.seam(z), tub ? mix(tub.edge(z), 1, v) : v]
      )
    if (s.m === 0 && first === f + runout && !well) sidePanel(b, s, s.extractor, first, last)
    else if ((s.extractor || s.intake) && steps === ductColumns * 2 && !well && s.m !== 0) {
      const join = (first + last) / 2
      sidePanel(b, s, s.extractor, first, join)
      sidePanel(b, s, s.intake, join, last)
    } else
      b.grid(
        steps,
        sideSteps,
        (u, v) => {
          const [z, y] = edge(u, outer)
          let at = z
          if (well && s.m === 0 && z >= f && z <= f + runout) at = archReturn(s, z, mix(y, sideHeight(z), v))
          let bottom = y
          if (well && s.intake && z <= r && z >= r - runout) {
            // Keep the rows above the near-vertical foot of the arch level
            // as the cutline sweeps back over the wheel.
            const foot = crown + outer * Math.cos(angle)
            bottom -= (y - foot) * smooth(sillHeight, foot, y) * smooth(0.583, foot, y) * smooth(0, 0.395, v)
            at = rearHaunch(s, z, mix(bottom, sideHeight(z), v))
          }
          return side(at, mix(bottom, sideHeight(at), v))
        },
        flank,
        s.door
      )
    const lip = (u: number, v: number): V => {
      const [z, y] = edge(u, mix(outer, inner, v))
      const rolled = s.lip * blend5(0, 0.627, v) - (s.lip + 0.0055) * v ** 6
      return side(z, y, rolled)
    }
    if (well) {
      b.grid(steps, 4, lip, s.m === 3 ? rubber : paint)
      b.grid(
        steps,
        1,
        (u, v) => {
          const [x, y, z] = lip(u, 1)
          return [mix(x, inset, v), y, z]
        },
        rubber
      )
      b.grid(
        steps,
        1,
        (u, v) => {
          const [, y, z] = lip(u, 1)
          return [inset, mix(y, 0.125, v), z]
        },
        gap
      )
    } else {
      b.grid(
        steps,
        1,
        (u, v) => {
          const [x, y, z] = lip(u, 0)
          return [mix(x, inset, v), y - 0.015 * v, z]
        },
        carbon
      )
    }
  }
  const straight = (a: number, z: number, n: number) => strip(n, u => [mix(a, z, u), sillHeight])
  straight(start, f - runout, leadingSteps)
  if (open) {
    const tub = roadsterTub(s)
    strip(32, u => [mix(tub.front, tub.back, u), sillHeight], false, tub)
  } else {
    const cell = passengerCell(s)
    const { first, front, back, cover, edge } = cell
    // Terminate the narrow R7 wing vent before the A pillar.
    if (s.m === 0) straight(f + runout, first, ductColumns)
    strip(32, u => [mix(first, back, u), sillHeight], false, cell)
    if (cover)
      b.grid(
        cover,
        outletColumns,
        (u, v) => top(mix(first, front, u), v * edge()),
        deckPaint,
        ([, , z], _, v) => [s.seam(z), v * edge()]
      )
    // Side returns and firewalls form a structural tub connected to
    // the pan and the shoulder, without a metal membrane over the seats.
    for (const rear of [false, true]) {
      b.grid(
        outletColumns,
        3,
        (u, v) => {
          const [x, y, z] = top(rear ? back : front, u * edge())
          return [mix(x, (inset - 0.012) * u, v), mix(y, 0.15, v), z]
        },
        rubber
      )
    }
    b.grid(
      32 - cover,
      3,
      (u, v) => {
        const [x, y, z] = cell.rim(mix(front, back, u))
        return [mix(x, inset - 0.012, v), mix(y, 0.15, v), z]
      },
      rubber
    )
  }
  straight(r + runout, finish, 6 + (s.rearSlot ? slotRows : 0))
  for (const axle of [f, r]) {
    strip(
      archSteps,
      (u, rad) => {
        const a = mix(-angle, angle, u)
        return [axle + rad * Math.sin(a), crown + rad * Math.cos(a)]
      },
      true
    )
    for (const sign of [-1, 1]) {
      strip(
        (s.outlet || s.scoop) && axle === f && sign < 0 ? toeSteps : 4,
        (u, rad) => [
          axle + sign * (rad * Math.sin(angle) + toe * (s.m === 0 && axle === f && sign > 0 ? u : u ** 1.57)),
          mix(crown + rad * Math.cos(angle), sillHeight, u),
        ],
        true
      )
    }
  }
  const border = outletColumns / topSteps
  const split = s.scoop && s.outlet ? border / 2 : 0
  if (s.scoop) deckRing(b, s, s.scoop, wing, 0, split || border, true)
  if (s.outlet) deckRing(b, s, s.outlet, wing, split, border, s.m === 3)
  if (s.deckOpening) {
    if (s.rearSlot) {
      // Cut the cross-car vent between the powertrain glazing and
      // the wing. Keep the transverse rows shared with both galleries.
      tail.sort((a, b) => a(0) - b(0))
      const end = tail.splice(rearRows)
      deckRing(b, s, s.rearSlot, end, 0, border, true)
    }
    deckRing(b, s, s.deckOpening, tail, 0, s.sideGallery ? 8 / topSteps : border, s.m === 1)
    if (s.sideGallery) deckRing(b, s, s.sideGallery, tail, 8 / topSteps, border, false)
  }
  b.mirrorX(section)
}
