import {
  DynamicDrawUsage,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  Uniform,
  Vector3,
} from 'three'
import { clamp, smooth } from '../game/math'
import type { Vehicle } from '../game/vehicle'
import { emitters } from './body'
import { backfire } from './boost'
import { jetAxis } from './vehicleAir'
import type { CarModel, World } from './world'
import vertexShader from './shaders/exhaust.vert?raw'
import fragmentShader from './shaders/exhaust.frag?raw'

const capacity = 6 * 2 * Math.max(...emitters.map(m => m.outlets.length))
const stream = () => new InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(DynamicDrawUsage)

// Each instance encloses one jet. The last four vertices are the soft glow
// on its lip, so even a grid of six quad-exhaust cars uses a single draw.
export class Exhaust {
  private readonly source = stream()
  private readonly flow = stream()
  private readonly flame = stream()
  private readonly tint = stream()
  private readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>
  private readonly origin = new Vector3()
  private readonly axis = new Vector3()
  private readonly clock = new Uniform(0)
  private readonly low = new Uniform(0)
  private reduced = false
  private count = 0

  constructor(world: World) {
    const geometry = new InstancedBufferGeometry()
    const positions = []
    for (const z of [0, 1, 2]) positions.push(-1, -1, z, 1, -1, z, 1, 1, z, -1, 1, z)
    const index = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 8, 9, 10, 8, 10, 11]
    for (let a = 0; a < 4; a++) {
      const b = (a + 1) % 4
      index.push(a, b, b + 4, a, b + 4, a + 4)
    }
    geometry.setIndex(index)
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
    geometry.setAttribute('aSource', this.source)
    geometry.setAttribute('aFlow', this.flow)
    geometry.setAttribute('aFlame', this.flame)
    geometry.setAttribute('aTint', this.tint)
    this.mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        uniforms: { uClock: this.clock, uLow: this.low, uNoise: world.uniforms.uNoise },
        vertexShader,
        fragmentShader,
        transparent: true,
        premultipliedAlpha: true,
        depthWrite: false,
      })
    )
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 4
    world.fx.add(this.mesh)
    this.reset()
  }

  begin(time: number, reduced: boolean, low: boolean) {
    this.clock.value = reduced ? 0 : time
    this.low.value = Number(low)
    this.reduced = reduced
    this.count = 0
  }

  emit(car: CarModel, driver: Vehicle, power: number, ignition: number) {
    const bike = car.hovering
    const shift = !this.reduced && !bike && !power ? backfire(driver) : 0
    // The electric bike has no gear cut. A pair of small plumes track
    // throttle between full-power bursts, even with its underglow off.
    const motor = bike ? 0.24 * driver.throttle : 0
    const energy = Math.max(power, shift, motor) * car.visibility
    if (energy < 0.005) return
    // Only nitro colours the gas. Blend back to the bike's cold idle
    // plume as its electric motor takes over from the fading thrust.
    const tint = car.boostTint
    const dye = bike ? smooth(0, 0.72, power) : shift ? 0 : 1
    const kick = this.reduced ? 0 : ignition
    const { outlets } = emitters[car.model]
    const width = bike ? 0.154 : outlets.length > 1 ? 0.081 : 0.109
    const radius = width * (0.75 + 0.25 * Math.max(power, shift) + 0.16 * kick)
    const reach = shift
      ? 0.18 + 0.36 * shift
      : 0.14 + motor + power * (1.18 + 0.18 * clamp(driver.speed / 89)) + kick * 0.26
    const frame = car.frame.matrixWorld
    for (let side = -1; side <= 1; side += 2) {
      const axis = jetAxis(this.axis, driver, side).transformDirection(frame)
      for (const [x, y, z] of outlets) {
        const phase = driver.id * 5.73 + x * 19.1 + side * 1.31
        const time = this.clock.value
        const pulse = this.reduced
          ? 0.71
          : 1 + 0.056 * Math.sin(21 * time + phase) + 0.033 * Math.sin(37 * time + 3 * phase)
        const origin = this.origin.set(side * x, y, z - 0.006).applyMatrix4(frame)
        this.source.setXYZW(this.count, origin.x, origin.y, origin.z, radius)
        this.flow.setXYZW(this.count, axis.x, axis.y, axis.z, reach * pulse)
        this.flame.setXYZW(this.count, energy, phase, shift ? -1 : Number(bike), kick)
        this.tint.setXYZW(this.count, tint.r, tint.g, tint.b, dye)
        this.count++
      }
    }
  }

  end() {
    this.mesh.visible = this.count > 0
    this.mesh.geometry.instanceCount = this.count
    if (this.count)
      this.source.needsUpdate = this.flow.needsUpdate = this.flame.needsUpdate = this.tint.needsUpdate = true
  }

  reset() {
    this.count = 0
    this.end()
  }

  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
