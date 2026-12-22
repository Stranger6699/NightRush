import { Euler, type PerspectiveCamera, Quaternion, Vector3, Vector4 } from 'three'
import { smooth } from '../game/math'
import type { RiftGate } from '../game/rift'
import type { Track } from '../game/track'

export const portalWidth = 1.56
export const portalBottom = -0.36
export const portalTop = 17.4

function frame(track: Track, s: number, reverse: boolean) {
  const p = track.at(s)
  const rotation = new Quaternion().setFromEuler(new Euler(p.pitch, -p.yaw, 0, 'YXZ'))
  if (reverse) rotation.multiply(new Quaternion().setFromEuler(new Euler(0, Math.PI, 0)))
  return { center: new Vector3(p.x, p.y, p.z), rotation, track, s }
}

/** The near plane of the remote camera is the opening in the destination
 * road. An off-axis frustum preserves parallax even looking obliquely through
 * a corner, and clips any walls that would sit between the eye and the exit.
 * Match the vehicle's width ratio. A change in lap length never scales the
 * driver's eye height or the viewing distance in metres. */
export class PortalFrame {
  readonly entrance
  readonly exit
  readonly exitStage
  readonly center = new Vector3()
  readonly crop = new Vector4()
  trailing = 0
  screenView = false
  private readonly inverse
  private readonly eye = new Vector3()
  private readonly ray = new Vector3()

  constructor(gate: RiftGate, reverse = false) {
    const a = frame(gate.from, gate.s, reverse)
    const b = frame(gate.to, gate.targetS, reverse)
    this.entrance = reverse ? b : a
    this.exit = reverse ? a : b
    this.exitStage = gate.index + Number(!reverse)
    this.inverse = this.entrance.rotation.clone().invert()
  }

  // The car's centre has crossed, but a chase camera is still six to nine
  // metres behind the opening. Keep the source asphalt under that camera
  // until the seam itself runs off the bottom of the screen.
  trailingRoad(camera: PerspectiveCamera, viewer: PerspectiveCamera) {
    this.trailing = 0
    const eye = this.eye.copy(viewer.position).sub(this.entrance.center).applyQuaternion(this.inverse)
    if (eye.z >= -0.12 || viewer.getWorldDirection(this.ray).applyQuaternion(this.inverse).z < 0.15) return 0
    this.trailing = smooth(0.12, 3, -eye.z)
    this.copyView(camera, viewer)
    return this.trailing
  }

  private copyView(camera: PerspectiveCamera, viewer: PerspectiveCamera) {
    const eye = this.eye
    eye.x *= this.exit.track.half / this.entrance.track.half
    camera.position.copy(eye).applyQuaternion(this.exit.rotation).add(this.exit.center)
    camera.quaternion.copy(viewer.quaternion).premultiply(this.inverse).premultiply(this.exit.rotation)
    camera.near = viewer.near
    camera.projectionMatrix.copy(viewer.projectionMatrix)
    camera.projectionMatrixInverse.copy(viewer.projectionMatrixInverse)
    camera.updateMatrixWorld()
  }

  aim(camera: PerspectiveCamera, viewer: PerspectiveCamera, approach = 0) {
    this.trailing = 0
    this.screenView = false
    const { center, rotation, track } = this.exit
    const eye = this.eye.copy(viewer.position).sub(this.entrance.center).applyQuaternion(this.inverse)
    // The hood and cockpit eyes cross before the rear axle. Keep the display
    // plane ahead of those eyes until the simulation advances to the exit.
    if (eye.z < -3) return false
    const facing = -viewer.getWorldDirection(this.ray).applyQuaternion(this.inverse).z
    if (eye.z < 0.08 && facing < 0.15) return false
    // An orbiting photographer may look nearly edge-on at the car going
    // through. With the eye already at the entrance the normal projection
    // would collapse a whole side of the photo into just a few texels.
    if (facing < 0.59 && eye.z < 8.5 && eye.z > 0.08) {
      if (facing < -0.62) return false
      this.center.copy(this.entrance.center)
      this.copyView(camera, viewer)
      this.screenView = true
      return true
    }
    const push = Math.max(0, 1.1 * smooth(0.09, 0.55, facing) - eye.z)
    const distance = eye.z + push
    this.center.set(0, 0, -push).applyQuaternion(this.entrance.rotation).add(this.entrance.center)

    // Spend the render target on the visible portion. At a metre from the
    // slit the bonnet camera may see only a few percent of its full area.
    const w = portalWidth * this.entrance.track.half
    const h = portalTop - portalBottom
    let left = w,
      right = -w,
      bottom = portalTop,
      top = portalBottom
    let forward = false
    for (let i = 0; i < 4; i++) {
      const ray = this.ray
        .set(i & 1 ? 1 : -1, i & 2 ? 1 : -1, 0)
        .applyMatrix4(viewer.projectionMatrixInverse)
        .applyQuaternion(viewer.quaternion)
        .applyQuaternion(this.inverse)
      if (ray.z >= -1e-6) {
        left = -w
        right = w
        bottom = portalBottom
        top = portalTop
        continue
      }
      forward = true
      const x = eye.x - (ray.x * distance) / ray.z
      const y = eye.y - (ray.y * distance) / ray.z
      left = Math.min(left, x)
      right = Math.max(right, x)
      bottom = Math.min(bottom, y)
      top = Math.max(top, y)
    }
    left = Math.max(-w, left - 0.1)
    right = Math.min(w, right + 0.1)
    bottom = Math.max(portalBottom, bottom - 0.1)
    top = Math.min(portalTop, top + 0.1)
    if (!forward || left >= right || bottom >= top) return false
    this.crop.set((left + w) / (2 * w), (bottom - portalBottom) / h, (2 * w) / (right - left), h / (top - bottom))

    const ratio = track.half / this.entrance.track.half
    // Match both road edges from a distance. As the opening fills the
    // screen, resolve the destination at its true angular size so even the
    // narrowest road has no horizontal zoom step at the moment of crossing.
    const scale = ratio + (1 - ratio) * approach
    const x = eye.x
    eye.x *= ratio
    // The road between a distant bend and the rift can crest above the
    // camera. Never look up through the underside of the remote tarmac.
    eye.y = Math.max(0.42, eye.y)
    camera.position.copy(eye).applyQuaternion(rotation).add(center)
    camera.quaternion.copy(rotation)
    camera.near = Math.max(0.04, eye.z - 0.12)
    const k = camera.near / distance
    camera.projectionMatrix.makePerspective(
      (left - x) * scale * k,
      (right - x) * scale * k,
      (top - eye.y) * k,
      (bottom - eye.y) * k,
      camera.near,
      camera.far
    )
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    camera.updateMatrixWorld()
    return true
  }
}
