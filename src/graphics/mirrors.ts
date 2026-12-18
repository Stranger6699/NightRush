import { PerspectiveCamera, Vector3, WebGLRenderTarget, type Object3D, type WebGLRenderer } from 'three'
import type { RenderGrade } from './pipeline'
import type { Road } from './road'
import type { World } from './world'

/** Independent rear views in vehicle space. The glass reverses U in the
 * cockpit shader, so the left mirror sees the actual left-hand blind spot.
 * Alternate the two small targets between frames, without rendering particles,
 * the cabin itself or recursive road reflections. */
export class RearMirrors {
  readonly left = new WebGLRenderTarget(2, 1)
  readonly rear = new WebGLRenderTarget(3, 1)
  private readonly sideCam = new PerspectiveCamera(31, 2, 0.13, 360)
  private readonly rearCam = new PerspectiveCamera(24, 3.35, 0.13, 360)
  private readonly target = new Vector3()
  private nextLeft = false
  private remaining = 0
  private fresh = true

  reset() {
    this.fresh = true
  }

  draw(renderer: WebGLRenderer, world: World, road: Road, mount: Object3D, grade: RenderGrade, dt: number) {
    const low = grade === 'low'
    const height = low ? 60 : grade === 'ultra' ? 192 : grade === 'high' ? 128 : 96
    if (height !== this.left.height) {
      this.left.setSize(2 * height, height)
      this.rear.setSize(Math.round(3.35 * height), height)
      this.reset()
    }
    // Each mirror gets 30 updates/s at high settings, 15 on low. Refresh
    // both immediately after a reset, a camera switch or a change of car.
    const rate = low ? 30 : grade === 'ultra' ? 90 : 60
    this.remaining += rate * dt
    const count = this.fresh ? 2 : Math.min(2, Math.floor(this.remaining + 1e-7))
    if (!count) return
    this.remaining = this.fresh ? 0 : Math.max(0, this.remaining - Math.floor(this.remaining + 1e-7))
    this.fresh = false
    const old = renderer.getRenderTarget()
    const reflected = road.reflected.value
    const effects = world.fx.visible
    world.fx.visible = false
    road.reflected.value = 0
    try {
      for (let i = 0; i < count; i++) {
        const left = this.nextLeft
        this.nextLeft = !left
        const view = left ? this.sideCam : this.rearCam
        const matrix = mount.matrixWorld
        view.position.set(left ? -1.06 : 0, left ? 1.02 : 1.23, left ? -0.43 : -0.61).applyMatrix4(matrix)
        view.up.set(0, 1, 0).transformDirection(matrix)
        this.target
          .set(left ? -0.365 : 0, left ? -0.088 : -0.057, 1)
          .transformDirection(matrix)
          .add(view.position)
        view.lookAt(this.target)
        renderer.setRenderTarget(left ? this.left : this.rear)
        renderer.render(world.scene, view)
      }
    } finally {
      world.fx.visible = effects
      road.reflected.value = reflected
      renderer.setRenderTarget(old)
    }
  }

  dispose() {
    this.left.dispose()
    this.rear.dispose()
  }
}
