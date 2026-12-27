import { Vector3, type PerspectiveCamera } from 'three'
import { clamp, damp, smooth } from '../game/math'
import { cabinMounts } from './carProfile'
import type { CabinGeometry } from './cabinGeometry'
import { Cockpit } from './cockpit'
import { aimParkedMirrors, RearMirrors } from './mirrors'
import type { V } from './mesh'
import type { Pipeline } from './pipeline'
import type { Road } from './road'
import type { CarModel, World } from './world'

export const cabinViews = ['overview', 'driver', 'console', 'door', 'seats'] as const
export type CabinView = (typeof cabinViews)[number]

// Offsets from the nominal eye, in metres. Pan the lens from a point in
// the empty cabin, keeping the operator clear of the seat and glass.
type Pose = { eye: V; aim: V; fov: number }
const coupe: Record<CabinView, Pose> = {
  overview: { eye: [1.039, 0.076, -0.064], aim: [0.23, -0.356, -0.326], fov: 62 },
  driver: { eye: [0.014, 0, 0.036], aim: [0.121, -0.272, -0.72], fov: 57 },
  console: { eye: [0.09, -0.118, 0.024], aim: [0.349, -0.472, -0.428], fov: 51 },
  door: { eye: [0.176, -0.137, -0.019], aim: [-0.398, -0.406, -0.346], fov: 44 },
  seats: { eye: [0.345, -0.118, -0.523], aim: [0.345, -0.204, 0.25], fov: 55 },
}
const bike: Record<CabinView, Pose> = {
  overview: { eye: [0.534, 0.125, 1.208], aim: [0, -0.455, -0.293], fov: 32 },
  driver: { eye: [0, 0.01, 0.063], aim: [0, -0.268, -0.65], fov: 53 },
  console: { eye: [0.043, -0.04, 0.035], aim: [0, -0.298, -0.62], fov: 35 },
  door: { eye: [-0.091, 0.021, 0.057], aim: [-0.265, -0.319, -0.496], fov: 25 },
  seats: { eye: [0.58, 0.29, -0.17], aim: [0, -0.43, 0.3], fov: 52 },
}

// Use the same instrument atlas, lighting and geometry as a race, on
// demand. A separate set of pan/zoom values preserves the exterior orbit.
export class CabinViewer {
  private readonly cockpit: Cockpit
  private readonly mirrors = new RearMirrors()
  private readonly offset = new Vector3()
  private readonly target = new Vector3()
  private preset?: CabinView

  constructor(
    private world: World,
    private car: CarModel,
    prepared?: CabinGeometry
  ) {
    this.cockpit = new Cockpit(world, car, undefined, undefined, prepared)
  }

  pan(dx: number, dy: number, zoom: number) {
    const bike = this.car.hovering
    const z = clamp(this.target.z + zoom, -1.04, 0.16)
    // A close lens can travel further across the stitching without losing
    // the subject. Slow the drag as the effective focal length increases.
    const close = Math.max(0, -z)
    const step = 0.54 * Math.exp(z)
    const reach = this.preset === 'overview' ? 0.32 : this.preset === 'driver' && !bike ? 0.82 : 0.46
    const yaw = reach + close * 0.36
    const down = (bike ? 0.205 : 0.38) + close * 0.27
    this.target.set(
      clamp(this.target.x + dx * step, -yaw, yaw),
      clamp(this.target.y + dy * step, -down, 0.34 + close * 0.22),
      z
    )
  }

  reset() {
    this.target.set(0, 0, 0)
  }

  get moving() {
    return this.offset.distanceToSquared(this.target) > 1e-8
  }

  draw(view: CabinView, camera: PerspectiveCamera, output: Pipeline, road: Road, dt: number, reduced: boolean) {
    const { car, cockpit, offset, target, mirrors } = this
    const { eye, aim, fov } = (car.hovering ? bike : coupe)[view]
    if (this.preset !== view) {
      this.preset = view
      this.reset()
      offset.copy(target)
      aimParkedMirrors(cockpit.mirrors, eye)
      mirrors.reset()
    }
    if (reduced) offset.copy(target)
    else {
      offset.x = damp(offset.x, target.x, 19, dt)
      offset.y = damp(offset.y, target.y, 19, dt)
      offset.z = damp(offset.z, target.z, 19, dt)
    }
    const origin = cabinMounts[car.model].eye
    car.frame.updateWorldMatrix(true, false)
    camera.position
      .set(origin[0] + eye[0], origin[1] + eye[1], origin[2] + eye[2])
      .applyMatrix4(car.frame.matrixWorld)
    const x = aim[0] - eye[0],
      z = aim[2] - eye[2]
    let yaw = Math.atan2(x, -z)
    let pitch = Math.atan2(aim[1] - eye[1], Math.hypot(x, z))
    const narrow = smooth(1.22, 0.67, camera.aspect)
    // A phone cannot frame both buckets at this distance without a
    // severely distorted wide lens. Centre one full seat and leave room
    // for the two rows of tools above the console. The bike's four small
    // displays should still fit as a single group.
    let zoom = clamp(camera.aspect / 1.54, 0.58, 1)
    if (car.hovering) {
      if (view === 'console' || view === 'driver') zoom = clamp(camera.aspect / 1.54, 0.31, 1)
      if (view === 'overview') zoom = clamp(camera.aspect / 1.4, 0.36, 1)
    } else {
      if (view === 'seats') {
        yaw += 0.39 * narrow
        pitch -= 0.071 * narrow
      }
      if (view === 'console') pitch += 0.157 * narrow
      if (view === 'driver') yaw -= 0.142 * narrow
      if (view === 'overview') zoom = clamp(camera.aspect / 1.54, 0.52, 1)
    }
    camera.quaternion.setFromRotationMatrix(car.frame.matrixWorld)
    camera.rotateY(-yaw - offset.x)
    camera.rotateX(clamp(pitch + offset.y, -1.37, 0.34))
    camera.clearViewOffset()
    camera.fov = fov
    camera.zoom = Math.exp(-offset.z) * zoom
    camera.updateProjectionMatrix()
    const rear = view === 'seats'
    cockpit.park(car, camera, rear, output.detail === 'low', view === 'overview')
    if (!rear) {
      // The showroom and the car are stationary, so each mirror only needs
      // a new capture when its render target changes or first comes in view.
      mirrors.draw(output.renderer, this.world, road, car, output.detail, 0, cockpit.rightVisible, cockpit.mirrors)
      cockpit.setMirrors(mirrors.left.texture, mirrors.rear.texture, mirrors.right.texture)
    }
  }

  dispose() {
    this.car.root.visible = true
    this.car.setDriverView(false, false)
    this.cockpit.dispose()
    this.mirrors.dispose()
  }
}
