import {
  Color,
  CylinderGeometry,
  Mesh,
  PerspectiveCamera,
  Scene,
  ShaderMaterial,
  Uniform,
  Vector4,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three'
import { profiles } from '../showroom/models/chassis'
import type { CarModel, World } from './world'
import surface from './shaders/roomStage.frag?raw'

// One small transparent still of the equipped car, using the showroom's
// lights and materials. The room can stay idle while the card is visible.
export function roomCarCover(renderer: WebGLRenderer, car: CarModel) {
  const canvas = document.createElement('canvas')
  const w = (canvas.width = Math.min(640, innerWidth))
  const h = (canvas.height = Math.round(w / 2))
  const ctx = canvas.getContext('2d')!
  const image = ctx.createImageData(w, h)
  const bytes = new Uint8Array(image.data.length)
  const camera = new PerspectiveCamera(car.hovering ? 11.4 : 17.5, w / h, 0.1, 20)
  camera.position.set(-7.7, 2.63, -5.42)
  camera.lookAt(0, 0.58, 0)
  const target = new WebGLRenderTarget(w, h, { samples: 4, resolveDepthBuffer: false })
  const previous = renderer.getRenderTarget()
  const alpha = renderer.getClearAlpha()
  try {
    renderer.setClearAlpha(0)
    renderer.setRenderTarget(target)
    renderer.render(car.root, camera)
    renderer.readRenderTargetPixels(target, 0, 0, w, h, bytes)
  } finally {
    renderer.setRenderTarget(previous)
    renderer.setClearAlpha(alpha)
    target.dispose()
  }
  // WebGL returns rows starting at the bottom.
  const stride = w * 4
  for (let y = 0; y < h; y++) image.data.set(bytes.subarray(y * stride, (y + 1) * stride), (h - 1 - y) * stride)
  ctx.putImageData(image, 0, 0)
  return canvas.toDataURL()
}

// Only the existing car and a single turntable enter the preview pass.
// Keeping the showroom intact makes returning home independent of model count.
export class RoomStage {
  readonly scene = new Scene()
  readonly bounds = { radius: 0, depth: 0.18 }
  private readonly axles = new Uniform(new Vector4())
  private readonly glow = new Uniform(new Color())
  private readonly base = new Mesh(
    new CylinderGeometry(1, 1.016, this.bounds.depth, 128).translate(0, -this.bounds.depth / 2, 0),
    new ShaderMaterial({
      uniforms: { uAxles: this.axles, uGlow: this.glow },
      vertexShader: `
        varying vec3 vLocal;
        varying vec2 vFloor;
        void main() {
          vLocal = position;
          vec4 world = modelMatrix * vec4(position, 1.);
          vFloor = world.xz;
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      fragmentShader: surface,
    })
  )

  constructor(private readonly world: World) {
    this.scene.background = new Color(0.095, 0.145, 0.236)
    this.scene.add(this.base, world.fleet)
  }

  fit(car: CarModel) {
    const p = profiles[car.model]
    const radius = p.length + 0.5
    this.bounds.radius = radius * this.base.geometry.parameters.radiusBottom
    this.base.scale.set(radius, 1, radius)
    this.axles.value.set(p.trackHalf, p.tireHalfWidth, p.frontAxle, p.rearAxle)
    this.glow.value.copy(car.material.uniforms.uGlow.value)
  }

  dispose() {
    this.world.scene.add(this.world.fleet)
    this.base.geometry.dispose()
    this.base.material.dispose()
  }
}
