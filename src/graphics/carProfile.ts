import { clamp, mix } from '../game/math'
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
    driverZ: 0.033,
    rearMirror: [-0.04, 1.065, -0.483],
    wingMirror: [1.037, 0.888, -0.94],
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
    driverZ: 0.219,
    rearMirror: [-0.136, 1.215, -0.172],
    wingMirror: [1.012, 0.983, -0.502],
    frontWidth: 0.89,
    rearWidth: 0.917,
    hood: 0.75,
    deck: 0.95,
    shutLine: 0.625,
  },
] as const

// Shared by the exterior model and the driver's cameras, in vehicle space.
export const helmetRadii: V = [0.127, 0.143, 0.147]
export const cabinMounts = profiles.map(p => {
  const helmet: V = [-0.345, p.height - 0.215, p.driverZ]
  const eye: V = [helmet[0], helmet[1] + 0.017, helmet[2] - 0.106]
  const rearMirror: V = [...p.rearMirror]
  return { helmet, eye, rearMirror }
})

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

// Physical fixtures, relative to the nominal eye, shared by the cabin and
// the driver seen through the glass. The shorter GT scuttle leaves less
// room behind the windshield. Scale the instrument mouldings once at build.
const drivingPositions = [
  { scale: 0.93, wheel: { y: -0.337, z: -0.591, tilt: -0.154, radius: 0.17 } },
  { scale: 0.92, wheel: { y: -0.321, z: -0.6, tilt: -0.126, radius: 0.167 } },
  { scale: 0.85, wheel: { y: -0.32, z: -0.558, tilt: -0.194, radius: 0.161 } },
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
  const bottom = model === 2 ? -radius : model === 1 ? -0.131 : -0.153
  const point = (a: number, t: number, bias = 0): V => {
    const c = Math.cos(a),
      s = Math.sin(a),
      radial = Math.cos(t)
    const grip = c ** 8
    // An inward pad above each spoke locates the thumbs. The VX has flatter
    // sides and a short flat top, the GT has a thinner, circular rim.
    const rest = (model === 2 ? 0.006 : 0.008) * Math.exp(-((s - 0.327) ** 2) / 0.013) * Math.max(0, -radial) ** 2
    const w = (model === 2 ? 0.015 : 0.0175) + (model === 0 ? 0.0023 : 0.0045) * grip + bias
    const inset = model === 1 ? 0.005 * grip : 0
    // Ease into the flat sections, then sweep a round cross-section along
    // the local normal. A radial offset alone pinches the VX's lower corners.
    const height = model === 1 ? 0.204 : radius
    const y = height * s
    const limit = s < 0 ? -bottom : model === 1 ? 0.175 : radius
    const ease = model === 1 ? 0.037 : 0.018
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
