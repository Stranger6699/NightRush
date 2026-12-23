import { clamp, mix, smooth } from '../game/math'
import { isHoverBike } from '../game/catalog'
import { cross, sub, unit, type V } from './mesh'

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
    driverZ: 0.185,
    rearMirror: [-0.082, 1.23, -0.293],
    wingMirror: [1.012, 0.966, -0.663],
    frontWidth: 0.931,
    rearWidth: 0.939,
    hood: 0.75,
    brow: 0.79,
    deck: 0.925,
    shutLine: 0.524,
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
    driverZ: 0.033,
    rearMirror: [-0.04, 1.065, -0.483],
    wingMirror: [1.037, 0.888, -0.94],
    frontWidth: 0.963,
    rearWidth: 0.98,
    hood: 0.652,
    brow: 0.73,
    deck: 0.875,
    shutLine: 0.454,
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
    driverZ: 0.219,
    rearMirror: [-0.136, 1.215, -0.172],
    wingMirror: [1.012, 0.983, -0.502],
    frontWidth: 0.89,
    rearWidth: 0.917,
    hood: 0.768,
    brow: 0.782,
    deck: 0.95,
    shutLine: 0.625,
  },
  // RS: wheels at the corners, upright glass and a short hatch overhang.
  {
    frontAxle: -1.29,
    rearAxle: 1.295,
    length: 2.115,
    trackHalf: 0.812,
    tireHalfWidth: 0.126,
    tireRadius: 0.352,
    height: 1.455,
    roof: [-1.125, -0.265, 1.287, 1.77],
    driverZ: 0.163,
    rearMirror: [-0.08, 1.319, -0.343],
    wingMirror: [1.006, 1.046, -0.696],
    frontWidth: 0.905,
    rearWidth: 0.916,
    hood: 0.797,
    brow: 0.815,
    deck: 0.962,
    shutLine: 0.545,
  },
  // S9: set the cabin back between the long bonnet and broad rear arches.
  {
    frontAxle: -1.45,
    rearAxle: 1.452,
    length: 2.405,
    trackHalf: 0.85,
    tireHalfWidth: 0.149,
    tireRadius: 0.352,
    height: 1.326,
    roof: [-0.81, -0.015, 0.56, 1.69],
    driverZ: 0.255,
    rearMirror: [-0.123, 1.187, -0.183],
    wingMirror: [1.03, 0.932, -0.62],
    frontWidth: 0.956,
    rearWidth: 0.965,
    hood: 0.776,
    brow: 0.802,
    deck: 0.91,
    shutLine: 0.598,
  },
  // LM: a low bubble canopy leaves room for a mid-mounted engine.
  {
    frontAxle: -1.406,
    rearAxle: 1.39,
    length: 2.365,
    trackHalf: 0.856,
    tireHalfWidth: 0.155,
    tireRadius: 0.352,
    height: 1.192,
    roof: [-1.385, -0.46, 0.145, 1.28],
    driverZ: 0.077,
    rearMirror: [-0.043, 1.096, -0.483],
    wingMirror: [1.051, 0.889, -0.877],
    frontWidth: 0.969,
    rearWidth: 0.996,
    hood: 0.637,
    brow: 0.729,
    deck: 0.853,
    shutLine: 0.43,
  },
  // The roadsters keep the windscreen stations but leave the seats exposed.
  {
    frontAxle: -1.243,
    rearAxle: 1.235,
    length: 2.042,
    trackHalf: 0.772,
    tireHalfWidth: 0.124,
    tireRadius: 0.352,
    height: 1.298,
    roof: [-0.895, -0.097, 0.465, 1.218],
    driverZ: 0.202,
    rearMirror: [-0.105, 1.166, -0.231],
    wingMirror: [0.974, 0.93, -0.588],
    frontWidth: 0.855,
    rearWidth: 0.882,
    hood: 0.714,
    brow: 0.742,
    deck: 0.825,
    shutLine: 0.537,
  },
  {
    frontAxle: -1.374,
    rearAxle: 1.353,
    length: 2.288,
    trackHalf: 0.863,
    tireHalfWidth: 0.157,
    tireRadius: 0.352,
    height: 1.195,
    roof: [-1.296, -0.415, 0.165, 1.322],
    driverZ: 0.067,
    rearMirror: [-0.054, 1.095, -0.486],
    wingMirror: [1.063, 0.9, -0.849],
    frontWidth: 0.981,
    rearWidth: 0.997,
    hood: 0.642,
    brow: 0.727,
    deck: 0.842,
    shutLine: 0.467,
  },
  // H1: the two axle stations locate the lift pods and their wake.
  {
    frontAxle: -1.055,
    rearAxle: 1.005,
    length: 1.58,
    trackHalf: 0.405,
    tireHalfWidth: 0,
    tireRadius: 0,
    height: 1.63,
    roof: [-1.19, -0.9, 0.55, 1.34],
    driverZ: -0.06,
    rearMirror: [0, 1.171, -0.885],
    wingMirror: [0.458, 1.231, -0.796],
    frontWidth: 0.482,
    rearWidth: 0.575,
    hood: 0.89,
    brow: 0.89,
    deck: 1.03,
    shutLine: 0.24,
  },
] as const

// Shared by the exterior model and the driver's cameras, in vehicle space.
export const helmetRadii: V = [0.127, 0.143, 0.147]
export const cabinMounts = profiles.map((p, model) => {
  const helmet: V = [isHoverBike(model) ? 0 : -0.345, p.height - 0.215, p.driverZ]
  const eye: V = [helmet[0], helmet[1] + 0.017, helmet[2] - 0.106]
  const rearMirror: V = [...p.rearMirror]
  return { helmet, eye, rearMirror }
})

// Keep the camera in front of the windscreen even on the high-roof hatch.
export const bonnetMounts = [
  [1.31, -0.811],
  [1.191, -1.01],
  [1.31, -0.811],
  [1.39, -0.925],
  [1.285, -0.8],
  [1.176, -0.995],
  [1.267, -0.775],
  [1.171, -0.968],
  [1.065, -1.16],
] as const

export const sillHeight = 0.145
// Position of the centre of the silvered glass above its housing.
export const mirrorPlane = { wing: 0.023, rear: 0.015 }

// Bisect the ray towards the driver and the reflected ray towards the lane.
// Both housings and the optical calculation use this orthonormal frame.
// A shallow paraboloid gives the convex glass the same slope as the shader.
export function mirrorMount(model: number, side: number) {
  const { eye, rearMirror } = cabinMounts[model]
  const [x, y, z] = side ? profiles[model].wingMirror : rearMirror
  const height = side ? mirrorPlane.wing : mirrorPlane.rear
  const position: V = [side ? side * x : x, y, z + height]
  const offset = sub(position, eye)
  const axis = unit([side ? side * 0.218 : -x / (profiles[model].roof[3] - z), side ? -0.084 : -0.008, 1])
  const normal = unit(sub(axis, unit(offset)))
  const right = unit([normal[2], 0, -normal[0]])
  const up = cross(normal, right)
  const curvature = side ? 1.13 : 0.29
  const surface = (u: number, v: number) => height - 0.5 * curvature * (u * u + v * v)
  const point = (u: number, v: number, depth: number): V => {
    const d = depth - height
    return [
      position[0] + u * right[0] + v * up[0] + d * normal[0],
      position[1] + u * right[1] + v * up[1] + d * normal[1],
      position[2] + u * right[2] + v * up[2] + d * normal[2],
    ]
  }
  return { position, offset, axis, normal, right, up, curvature, surface, point }
}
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

// Carry the fender crowns forward over the lamps. Use the same transverse
// section on the bumper and shell so the bonnet never flattens at the join.
export function endSection(model: number, end: -1 | 1) {
  const p = profiles[model]
  const width = end === -1 ? p.frontWidth : p.rearWidth
  const height = end === -1 ? p.hood : p.deck
  const shoulder = end === -1 ? p.brow : p.deck
  const low = model === 1 || model === 5 || model === 7
  const flare = (x: number) => smooth(low ? 0.38 : 0.21, 0.96, x)
  // Sweep the lamp housings back towards the wheel openings. Move the
  // mould joint independently of the actual overhang and collision length.
  const inset = end === 1 ? 0.2 : model === 0 ? 0.36 : low ? 0.3 : 0.2
  const z = end * (p.length - inset)
  const top = (u: number): V => [span(u) * width, mix(height, shoulder, flare(span(u))) - roll(u), z]
  const side = (v: number): V => [width - sideTuck(v), mix(sillHeight, shoulder - roll(1), v), z]
  return { width, height, z, side, top, flare }
}

// Physical fixtures, relative to the nominal eye, shared by the cabin and
// the driver seen through the glass. The shorter GT scuttle leaves less
// room behind the windshield. Scale the instrument mouldings once at build.
const drivingPositions = [
  { scale: 0.93, wheel: { y: -0.337, z: -0.591, tilt: -0.154, radius: 0.17 } },
  { scale: 0.92, wheel: { y: -0.321, z: -0.6, tilt: -0.126, radius: 0.167 } },
  { scale: 0.85, wheel: { y: -0.32, z: -0.558, tilt: -0.194, radius: 0.161 } },
  { scale: 0.94, wheel: { y: -0.337, z: -0.596, tilt: -0.165, radius: 0.169 } },
  { scale: 0.86, wheel: { y: -0.33, z: -0.572, tilt: -0.179, radius: 0.164 } },
  { scale: 0.92, wheel: { y: -0.324, z: -0.603, tilt: -0.107, radius: 0.164 } },
  { scale: 0.85, wheel: { y: -0.32, z: -0.558, tilt: -0.194, radius: 0.161 } },
  { scale: 0.92, wheel: { y: -0.324, z: -0.603, tilt: -0.107, radius: 0.164 } },
  { scale: 0.84, wheel: { y: -0.407, z: -0.519, tilt: 0, radius: 0.287 } },
] as const
export const instrumentScale = (model: number) => drivingPositions[model].scale
export const wheelMount = (model: number) => drivingPositions[model].wheel
export const floorHeight = sillHeight + 0.025

// Both the detailed steering wheel and its low-poly exterior counterpart
// use the same sweep. Dimensions are in the mould's local coordinates.
// Apply scale once, before tilting the assembly about the steering column.
export function wheelProfile(model: number) {
  const scale = instrumentScale(model)
  const radius = wheelMount(model).radius / scale
  const flat = model === 1 || model === 5 || model === 7
  const round = model === 2 || model === 4 || model === 6
  const bottom = [-0.153, -0.131, -radius, -0.17, -radius, -0.125, -radius, -0.125][model]
  const point = (a: number, t: number, bias = 0): V => {
    const c = Math.cos(a),
      s = Math.sin(a),
      radial = Math.cos(t)
    const grip = c ** 8
    // An inward pad above each spoke locates the thumbs. The VX has flatter
    // sides and a short flat top, the GT has a thinner, circular rim.
    const rest = (round ? 0.006 : 0.008) * Math.exp(-((s - 0.327) ** 2) / 0.013) * Math.max(0, -radial) ** 2
    const w = (round ? 0.015 : 0.0175) + (model === 0 ? 0.0023 : 0.0045) * grip + bias
    const inset = flat ? 0.005 * grip : 0
    // Ease into the flat sections, then sweep a round cross-section along
    // the local normal. A radial offset alone pinches the VX's lower corners.
    const height = flat ? 0.204 : radius
    const y = height * s
    const limit = s < 0 ? -bottom : model === 5 || model === 7 ? 0.152 : flat ? 0.175 : radius
    const ease = flat ? 0.037 : 0.018
    const blend = limit === radius ? 0 : clamp((Math.abs(y) - limit + ease) / (2 * ease))
    const arc = blend === 1 ? limit : Math.abs(y) - ease * blend * blend
    const nx = height * c * (1 - blend),
      ny = (radius - 9 * inset) * s
    const offset = (radial * w) / Math.hypot(nx, ny)
    return [
      (radius - inset - rest) * c + nx * offset,
      Math.sign(s) * arc + ny * offset,
      w * Math.sin(t) * (1 + 0.085 * grip),
    ]
  }
  return { scale, radius, bottom, point }
}
