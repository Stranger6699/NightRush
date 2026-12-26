import { type BufferGeometry, PerspectiveCamera } from 'three'
import type { Geometry } from './model'
import { isHoverBike } from '../game/catalog'
import { headlight } from './models/carFront'
import { profiles } from './models/chassis'

// The order matches the two columns on each design sheet. At the zenith,
// keeping the side-view azimuth puts the nose at the left of the drawing.
export const views = [
  { label: '前斜', yaw: 46.43, elevation: 11.18, long: false },
  { label: '后斜', yaw: 132.85, elevation: 10.75, long: false },
  { label: '侧面', yaw: 90, elevation: 1.78, long: true },
  { label: '俯视', yaw: 90, elevation: 90, long: true },
  { label: '正面', yaw: 0, elevation: 1.64, long: true },
  { label: '背面', yaw: 180, elevation: 1.18, long: true },
]

export type Orbit = {
  yaw: number
  elevation: number
  long: boolean
  zoom: number
  x: number
  y: number
  design?: number
  study?: number
}

// The close-ups orbit real points in the car's local coordinates. Keep
// that point centred when inspecting the opposite side or changing zoom.
type Study = [
  label: string,
  yaw: number,
  elevation: number,
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
]
const special: Study[] = [
  ['轮毂与风口', 67, 9, -0.962, 0.488, -1.119, 1.74, 1.056],
  ['发动机舱', 143, 36, -0.045, 0.893, 1.58, 2.39, 1.4],
  ['后窗百叶', 142, 26, -0.104, 1.181, 1.129, 2.43, 1.427],
  ['雾灯与拖钩', 17, 6, -0.433, 0.372, -2.128, 1.39, 0.771],
  ['直瀑格栅', 23, 8, -0.217, 0.505, -2.418, 1.756, 0.949],
  ['侧进气口', 66, 12, -0.936, 0.549, 0.6, 1.913, 1.023],
  ['双座座舱', 126, 31, -0.174, 0.916, 0.151, 2.104, 1.2],
  ['双峰后盖', 142, 31, -0.1, 0.893, 1.13, 2.484, 1.524],
  ['悬浮推进器', 117, 4, -0.456, 0.626, 0.693, 1.869, 1.089],
]
// Sight across the lamp tip and the raised shoulder at the repeater.
// A low grazing angle exposes the return of the wedge noses. On the
// taller cars the camera looks down just enough to see the upper roll.
const corners: Study[] = [
  ['转角', 49, 10.2, -0.939, 0.697, -1.944, 1.015, 0.537],
  ['转角', 34, 1.95, -0.969, 0.625, -2.007, 1.021, 0.517],
  ['转角', 45, 8, -0.9, 0.661, -2.069, 1.012, 0.562],
  ['转角', 45, 8, -0.904, 0.702, -1.95, 0.986, 0.548],
  ['转角', 47, 10, -0.953, 0.685, -2.233, 1.037, 0.552],
  ['转角', 32, 4, -0.971, 0.666, -2.074, 1.064, 0.543],
  ['转角', 51, 8, -0.84, 0.626, -1.868, 0.957, 0.542],
  ['转角', 33, 3, -0.99, 0.646, -1.977, 1.033, 0.538],
  ['转角', 48, 12, -0.474, 0.694, -1.342, 0.957, 0.545],
]

// Keep the close-up pivot on the assembly as the camera orbits. The
// framing pass runs every frame, so resolve each model's anchors once.
const studyCache = new Map<number, Study[]>()
export function studies(m: number): Study[] {
  const cached = studyCache.get(m)
  if (cached) return cached
  const bike = isHoverBike(m)
  const [x, y, z] = bike ? [0.33, 0.722, -1.449] : headlight(m)
  const { trackHalf, tireHalfWidth, frontAxle, hubHeight } = profiles[m]
  const shots: Study[] = [
    [
      '车头',
      bike ? 34 : 32,
      bike ? 13 : 11.3,
      bike ? -0.19 : -0.322,
      bike ? 0.824 : 0.535,
      -profiles[m].length + (bike ? 0.38 : 0.27),
      bike ? 1.96 : 2.81,
      bike ? 1.192 : 1.387,
    ],
    [
      '车侧',
      bike ? 106 : 103,
      bike ? 9 : 7,
      bike ? -0.43 : -0.885,
      bike ? 0.756 : 0.619,
      0.017,
      bike ? 2.92 : 3.58,
      bike ? 1.477 : 1.708,
    ],
    special[m],
    ['灯组', bike ? 25 : 15, bike ? 12 : 7, -x, y, z, bike ? 1.04 : 0.94, bike ? 0.59 : 0.514],
    bike
      ? ['前舱', 68, 9, -0.374, 0.644, -1.059, 1.927, 1.019]
      : ['前轮', 70, 6.2, -trackHalf - tireHalfWidth * 0.65, hubHeight + 0.061, frontAxle, 1.728, 1.051],
    corners[m],
  ]
  studyCache.set(m, shots)
  return shots
}
export function closeup(m: number, index: number): Orbit {
  const [, yaw, elevation] = studies(m)[index]
  return { ...preset(0), yaw, elevation, study: index }
}

// Each source drawing has its own print margins. Match its centre and
// subject size in the contact sheet and comparison pane. The live hero
// stays centred for orbiting. Values are fractions of the whole frame,
// measured on the silhouettes, independent of the camera resolution.
type Registration = [x: number, y: number, scale: number]
const centered: Registration = [0, 0, 1]
const designFrames: Registration[][] = [
  // R7, VX, GT, RS, S9, LM, SP, XR and H1 in catalogue order
  [
    [-0.018, 0.049, 0.991],
    [-0.019, 0.041, 0.967],
    [-0.014, 0.048, 0.985],
    [-0.018, 0.027, 0.991],
    [-0.019, 0.052, 0.971],
    [-0.002, 0.022, 1.004],
    [-0.017, 0.067, 0.966],
    [-0.015, 0.061, 0.974],
    [-0.012, 0.105, 0.988],
  ],
  [
    [0.028, 0.066, 0.996],
    [0.029, 0.072, 0.969],
    [0.028, 0.076, 0.983],
    [0.029, 0.067, 0.986],
    [0.031, 0.076, 0.97],
    [0.021, 0.063, 1.005],
    [0.029, 0.065, 0.952],
    [0.034, 0.067, 0.985],
    [0.017, 0.085, 0.99],
  ],
  [
    [0, 0, 1],
    [0, 0, 1],
    [0.005, 0.017, 1],
    [0.005, 0.003, 1],
    [0.004, 0.009, 1],
    [0, -0.017, 1.01],
    [0.006, 0.009, 0.991],
    [0.006, 0.009, 0.996],
    [0, 0.027, 0.976],
  ],
  [
    [0, 0, 0.991],
    [0.004, 0, 1],
    [0, 0, 1],
    [0.004, 0.009, 1],
    [0, 0, 1],
    [0, -0.007, 1.01],
    [0, 0, 0.996],
    [0, 0, 1],
    [-0.017, -0.008, 0.987],
  ],
  [
    [0, -0.01, 0.963],
    [0, 0, 0.974],
    [0, 0.007, 0.937],
    [0, -0.008, 0.935],
    [0, 0, 0.978],
    [0, -0.035, 0.967],
    [0, -0.005, 0.901],
    [0, 0.006, 0.997],
    [0, -0.009, 0.876],
  ],
  [
    [0, -0.01, 0.966],
    [0, 0, 0.953],
    [-0.006, 0.01, 0.953],
    [0, 0, 0.962],
    [0, 0.01, 0.977],
    [-0.004, -0.028, 1],
    [0, 0, 0.901],
    [0, 0.01, 0.99],
    [-0.022, -0.009, 0.891],
  ],
]

export function designView(i: number): Orbit {
  return { ...preset(i), design: i }
}
export function preset(index: number): Orbit {
  return { ...views[index], zoom: 1, x: 0, y: 0 }
}

const radians = Math.PI / 180
// Project actual visible vertices instead of a nominal length. The LM
// spoiler, mirrors and the rims all extend beyond the body dimensions.
// A single packed point list is reused across zoom, pan and rotation.
export class Framing {
  readonly rideHeight: number
  private readonly points: Float32Array
  private readonly length: number
  private readonly bike: boolean

  constructor(
    private readonly model: number,
    g: Geometry
  ) {
    // The stationary H1 can idle closer to the floor. Leave the racing
    // hover height and the clearance at maximum banking untouched.
    this.rideHeight = isHoverBike(model) ? -0.182 : 0
    this.bike = isHoverBike(model)
    const p = profiles[model]
    this.length = p.length * 2
    const points: number[] = []
    const add = (part: BufferGeometry, d = 1, x = 0, y = 0, z = 0) => {
      const { position, surface } = part.attributes
      for (let i = 0; i < position.count; i++) {
        const tag = surface.getW(i)
        if (tag === 24 || tag === 25) continue
        points.push(x + d * position.getX(i), y + position.getY(i) - 0.68 + this.rideHeight, z + position.getZ(i))
      }
    }
    add(g.body)
    add(g.glass)
    if (isHoverBike(model))
      for (const d of [-1, 1])
        for (const axle of [p.frontAxle, p.rearAxle]) points.push(d * p.trackHalf, -0.68, axle)
    if (g.wheel)
      for (const z of [p.frontAxle, p.rearAxle])
        for (const d of [-1, 1])
          add(z > 0 && g.rearWheel ? g.rearWheel : g.wheel, d, d * p.trackHalf, p.hubHeight, z)
    this.points = new Float32Array(points)
  }

  frame(view: Orbit, aspect: number, camera: PerspectiveCamera, reflection: PerspectiveCamera) {
    const bias = this.bike ? 5.01 : this.model === 5 ? 2.487 : 0
    const yaw = (view.yaw + (view.long ? 0 : bias * Math.sin(2 * view.yaw * radians))) * radians,
      elevation = Math.min(89.9999, view.elevation + (this.bike && !view.long ? 2.18 : 0)) * radians
    const s = Math.sin(yaw),
      c = Math.cos(yaw),
      tilt = Math.sin(elevation),
      flat = Math.cos(elevation)
    const range = (view.long ? 13 : this.bike ? 2.31 : 2.086) * this.length
    let left = Infinity,
      right = -Infinity,
      top = -Infinity,
      bottom = Infinity
    const detail = view.study === undefined ? undefined : studies(this.model)[view.study]
    const pts = this.points
    if (detail) {
      const [, , , x, y0, z, w, h] = detail
      const y = y0 - 0.68 + this.rideHeight
      const depth = s * x + c * z
      const zoom = range / (range + flat * depth - tilt * y)
      const u = (s * z - c * x) * zoom
      const v = (tilt * depth + flat * y) * zoom
      left = u - (w * zoom) / 2
      right = u + (w * zoom) / 2
      bottom = v - (h * zoom) / 2
      top = v + (h * zoom) / 2
    } else
      for (let i = 0; i < pts.length; i += 3) {
        const x = pts[i],
          y = pts[i + 1],
          z = pts[i + 2]
        const across = s * x + c * z
        const scale = range / (range + flat * across - tilt * y)
        const u = (s * z - c * x) * scale,
          v = (tilt * across + flat * y) * scale
        left = Math.min(left, u)
        right = Math.max(right, u)
        bottom = Math.min(bottom, v)
        top = Math.max(top, v)
      }
    const margin = detail ? 1 : view.long ? 1.095 + 0.235 * Math.abs(c) * flat : this.bike ? 1.236 : 1.197
    const [x, y, scale] =
      view.design === undefined ? centered : (designFrames[view.design]?.[this.model] ?? centered)
    const frustum =
      Math.max((margin * (right - left)) / aspect, (top - bottom) * (detail ? 1 : 1.22)) / (view.zoom * scale)
    const dx = (right + left + 2 * view.x) / (frustum * aspect) - 2 * x
    const dy = (top + bottom + 2 * view.y) / frustum + 2 * y
    for (const sign of [1, -1]) {
      const cam = sign === 1 ? camera : reflection
      cam.position.set(-s * flat * range, sign * (0.68 + tilt * range), -c * flat * range)
      cam.lookAt(0, sign * 0.68, 0)
      cam.aspect = aspect
      cam.fov = (2 * Math.atan(frustum / (2 * range))) / radians
      cam.near = Math.max(0.04, range - 3.22)
      cam.far = range + 3.22
      cam.updateProjectionMatrix()
      // A lens shift maintains parallel lines at every magnification.
      cam.projectionMatrix.elements[8] = dx
      cam.projectionMatrix.elements[9] = sign * dy
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
      cam.updateMatrixWorld()
    }
    return frustum
  }
}
