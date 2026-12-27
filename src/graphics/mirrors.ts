import {
  type BufferGeometry,
  Frustum,
  type Matrix4,
  PerspectiveCamera,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three'
import { isHoverBike } from '../game/catalog'
import { shell } from '../showroom/models/carShell'
import { wingMount } from '../showroom/models/carTrim'
import { mirrorMount } from './carProfile'
import { hoverRearCamera } from './hoverBike'
import type { RenderGrade } from './pipeline'
import type { Road } from './road'
import { indexed } from './vehicleBatch'
import type { CarModel, World } from './world'

// A driving mirror and the body ride the same rigid frame, even when the
// bike banks. Keep the full vertex data and discard only triangles wholly
// outside a common plane of the fixed capture. Wheels move independently.
function mirrorBody(body: BufferGeometry, eye: Vector3, project: Matrix4) {
  const { position, surface } = body.attributes
  const { planes } = new Frustum().setFromProjectionMatrix(project)
  const point = new Vector3()
  const outside = new Uint8Array(position.count)
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).sub(eye)
    // Leave room for world-space roundoff and the mesh shader's 71 mm dent.
    const margin = surface.getW(i) === 23 ? 0.1 : 0.02
    for (let j = 0; j < planes.length; j++) if (planes[j].distanceToPoint(point) < -margin) outside[i] |= 1 << j
  }
  const source = body.index!.array
  const visible: number[] = []
  for (let i = 0; i < source.length; i += 3) {
    const a = source[i],
      b = source[i + 1],
      c = source[i + 2]
    if (!(outside[a] & outside[b] & outside[c])) visible.push(a, b, c)
  }
  return indexed(body, visible)
}

// Aim the glass for the nominal eye. Each reflected ray samples the same
// world angle, even when a seat change moves the observer off that axis.
// The two convex side mirrors cover adjacent lanes and the car's own flank.
export function mirrorViews(model: number, racingBody?: BufferGeometry) {
  const mould = isHoverBike(model) ? null : shell(model)
  return ([0, -1, 1] as const).map(side => {
    const mount = mirrorMount(model, side)
    // The motorcycle's centre display is fed by a fixed tail camera.
    // Looking through a normal mirror here would only show the rider.
    const tail = !side && isHoverBike(model)
    const position = new Vector3(...(tail ? hoverRearCamera : mount.position))
    const center = new Vector4(...mount.offset, mount.curvature)
    const normal = new Vector3(...mount.normal)
    // The raised shoulders carry each convex mirror a little higher.
    // Reflect the actual eye ray about the glass at its installed height.
    if (mould && side) {
      position.fromArray(wingMount(mould, side).glass(0, 0))
      center.y += position.y - mount.position[1]
    }
    const camera = side
      ? new PerspectiveCamera(27, 2, 0.065, 360)
      : new PerspectiveCamera(model === 2 || model === 4 || model === 6 ? 25.5 : 21, tail ? 3 : 2.4, 0.06, 360)
    if (mould && side) camera.lookAt(new Vector3(center.x, center.y, center.z).normalize().reflect(normal))
    else camera.lookAt(...mount.axis)
    camera.updateMatrixWorld()
    const project = camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse)
    const rotation = camera.quaternion.clone()
    const body = racingBody && mirrorBody(racingBody, position, project)
    return { position, center, normal, project, camera, rotation, tail, body }
  })
}

export function disposeMirrorViews(views: ReturnType<typeof mirrorViews>) {
  for (const { body } of views) {
    if (!body) continue
    // Only the index belongs to this race. Three.js also frees attached
    // vertex buffers on dispose, so detach the fleet's shared attributes.
    for (const name in body.attributes) body.deleteAttribute(name)
    body.dispose()
  }
}

// In the showroom the viewer can sit a full metre from the driving eye.
// Re-centre the sampled cone on that reflected ray, keeping the installed
// mirror plane unchanged. The bike's tail camera is independent of the eye.
export function aimParkedMirrors(views: ReturnType<typeof mirrorViews>, eye: readonly number[]) {
  for (const { center, normal, camera, rotation, project, tail } of views) {
    if (tail) continue
    const ray = new Vector3(center.x - eye[0], center.y - eye[1], center.z - eye[2])
    camera.position.set(0, 0, 0)
    camera.lookAt(ray.normalize().reflect(normal))
    camera.updateMatrixWorld()
    rotation.copy(camera.quaternion)
    project.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  }
}

export function positionMirror(view: ReturnType<typeof mirrorViews>[number], car: CarModel) {
  const { camera, position, rotation } = view
  const matrix = car.frame.matrixWorld
  camera.position.copy(position).applyMatrix4(matrix)
  camera.quaternion.setFromRotationMatrix(matrix).multiply(rotation)
  return camera
}

/** Alternate the visible targets without rendering particles, the high
 * detail cockpit itself or recursive road reflections. */
export class RearMirrors {
  readonly left = new WebGLRenderTarget(2, 1)
  readonly rear = new WebGLRenderTarget(3, 1)
  readonly right = new WebGLRenderTarget(2, 1)
  private next = 0
  private views = 0
  private remaining = 0
  private fresh = true
  private stopped = true

  reset() {
    this.fresh = true
  }

  draw(
    renderer: WebGLRenderer,
    world: World,
    road: Road,
    car: CarModel,
    grade: RenderGrade,
    dt: number,
    right: boolean,
    layout: ReturnType<typeof mirrorViews>
  ) {
    const low = grade === 'low'
    // The convex projection only samples the inner part of the target.
    // Resolve the lane markings there without extra passes on mobile.
    const height = low ? 60 : grade === 'ultra' ? 256 : grade === 'high' ? 168 : 96
    const rearWidth = Math.round(layout[0].camera.aspect * 1.5 * height)
    if (height !== this.left.height || rearWidth !== this.rear.width) {
      this.left.setSize(2 * height, height)
      this.rear.setSize(rearWidth, Math.round(1.5 * height))
      this.reset()
    }
    // Share a fixed render budget across the visible mirrors. Refresh all
    // immediately when entering, revealing the far door or freezing a
    // frame. Pausing should leave three views of the same instant.
    const views = right ? 3 : 2
    if (views > this.views || (dt === 0 && !this.stopped)) this.reset()
    this.stopped = dt === 0
    this.views = views
    if (right && height !== this.right.height) this.right.setSize(2 * height, height)
    const rate = low ? 30 : grade === 'ultra' ? 90 : 60
    this.remaining += rate * dt
    const count = this.fresh ? views : Math.min(views, Math.floor(this.remaining + 1e-7))
    if (!count) return
    this.remaining = this.fresh ? 0 : Math.max(0, this.remaining - Math.floor(this.remaining + 1e-7))
    this.fresh = false
    const old = renderer.getRenderTarget()
    const reflected = road.reflected.value
    const effects = world.fx.visible
    const exterior = car.root.visible
    const body = car.body.geometry
    world.fx.visible = false
    car.root.visible = true
    road.reflected.value = 0
    try {
      for (let i = 0; i < count; i++) {
        const index = this.next % views
        this.next = (index + 1) % views
        const view = layout[index]
        const camera = positionMirror(view, car)
        car.body.geometry = view.body ?? body
        renderer.setRenderTarget(index === 0 ? this.rear : index === 1 ? this.left : this.right)
        world.render(renderer, camera)
      }
    } finally {
      car.body.geometry = body
      world.fx.visible = effects
      car.root.visible = exterior
      road.reflected.value = reflected
      renderer.setRenderTarget(old)
    }
  }

  dispose() {
    this.left.dispose()
    this.right.dispose()
    this.rear.dispose()
  }
}
