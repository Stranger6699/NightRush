import { Color, CylinderGeometry, Mesh, Scene, ShaderMaterial, Uniform, Vector4 } from 'three'
import { profiles } from './carProfile'
import type { CarModel, World } from './world'
import surface from './shaders/roomStage.frag?raw'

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
