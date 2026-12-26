import {
  CustomBlending,
  DoubleSide,
  DstAlphaFactor,
  DynamicDrawUsage,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
} from 'three'
import { clamp, smooth } from '../game/math'
import type { Race } from '../game/race'
import { vehicleRange } from './boost'
import { profiles } from '../showroom/models/chassis'
import { airGlow } from './vehicleAir'
import type { CarModel, World } from './world'
import vertexShader from './shaders/boostWake.vert?raw'
import vehicleAir from './shaders/vehicleAir.glsl?raw'
import fragmentShader from './shaders/boostWake.frag?raw'

const segments = 32
const ribs = 12
const stream = (size: number) =>
  new InstancedBufferAttribute(new Float32Array(6 * size), size).setUsage(DynamicDrawUsage)

// Place more of the existing vertices on the rounded leading edge. The
// long, nearly straight tail can span more distance between samples.
const along = (t: number) => t * t * (2 - t)

// One open shell from the nose over the canopy and down to both sills.
// Build a second, coarser index range over the same surface for low power.
// The narrow filaments and ignition crescents belong to the same batch.
function barrier() {
  const geometry = new InstancedBufferGeometry()
  const positions: number[] = [],
    indices: number[] = []
  for (let j = -ribs; j <= ribs; j++) {
    for (let i = 0; i <= segments; i++) positions.push(along(i / segments), j / ribs, 0)
  }
  const surface = (step: number) => {
    for (let j = 0; j < 2 * ribs; j += step)
      for (let i = 0; i < segments; i += step) {
        const a = j * (segments + 1) + i,
          b = a + step * (segments + 1)
        indices.push(a, b, a + step, b, b + step, a + step)
      }
  }
  const pair = (band: number, steps = segments) => {
    for (const side of [-1, 1])
      for (let i = 0; i <= steps; i++) {
        const j = positions.length / 3
        const u = band < 3 ? along(i / steps) : i / steps
        positions.push(u, -1, side * band, u, 1, side * band)
        if (i < steps) indices.push(j, j + 1, j + 2, j + 2, j + 1, j + 3)
      }
  }
  surface(2)
  const start = indices.length
  surface(1)
  pair(1)
  pair(2)
  pair(5)
  for (let i = 0; i < 12; i++) pair(6 + i, 1)
  const steady = indices.length - start
  pair(3)
  pair(4)
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  return { geometry, start, steady, full: indices.length - start }
}

export class BoostWake {
  private readonly shell = barrier()
  private readonly frames = stream(16)
  private readonly shape = stream(4)
  private readonly guide = stream(4)
  private readonly pressure = stream(3)
  private readonly thrust = stream(4)
  private readonly pulse = stream(4)
  private readonly tint = stream(3)
  private readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>

  constructor(world: World) {
    const { geometry } = this.shell
    geometry.setAttribute('aFrame', this.frames)
    geometry.setAttribute('aShape', this.shape)
    geometry.setAttribute('aGuide', this.guide)
    geometry.setAttribute('aPressure', this.pressure)
    geometry.setAttribute('aThrust', this.thrust)
    geometry.setAttribute('aPulse', this.pulse)
    geometry.setAttribute('aTint', this.tint)
    this.mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        vertexShader: vehicleAir + vertexShader,
        fragmentShader,
        uniforms: { uNoise: world.uniforms.uNoise },
        transparent: true,
        premultipliedAlpha: true,
        // Carry the pressure in the spare HDR alpha range above 1.
        // The 0 / .5 cockpit and body tags remain below that range.
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
        blendSrcAlpha: DstAlphaFactor,
        blendDstAlpha: OneFactor,
        depthWrite: false,
        side: DoubleSide,
        forceSinglePass: true,
      })
    )
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 4
    this.reset()
    world.fx.add(this.mesh)
  }

  reset() {
    this.mesh.visible = false
    this.mesh.geometry.instanceCount = 0
  }

  update(cars: CarModel[], race: Race | null, reduced: boolean, low: boolean) {
    this.reset()
    if (!race || reduced) return
    let count = 0
    let burst = false
    for (let i = 0; i < cars.length; i++) {
      const car = cars[i],
        driver = race.all[i]
      const { barrier, front, airspeed, travel } = car.boost
      if (!car.root.visible || !driver || Math.max(barrier.x, barrier.y, barrier.z) <= 0.012) continue
      const range = vehicleRange(race, driver)
      const fade = (i ? 0.57 : 1) * car.visibility * airGlow(airspeed) * (1 - smooth(14, low ? 26 : 48, range))
      if (fade <= 0) continue
      const p = profiles[car.model]
      const { length, width, exit, crown } = car.air
      // Free air follows the grade, but doesn't roll with the suspension
      // or the rider. Only the flow next to the canopy follows the lean.
      car.root.matrixWorld.toArray(this.frames.array, count * 16)
      this.shape.setXYZW(count, length, width, exit, crown)
      this.guide.setXYZW(count, p.hood * 0.64, p.roof[1], p.roof[2], Math.sin(car.frame.rotation.z))
      barrier.toArray(this.pressure.array, count * 3)
      const surge = smooth(0, 0.45, barrier.x - barrier.z)
      this.thrust.setXYZW(count, fade, surge, clamp(airspeed / 89), car.wind.z)
      // Distance keeps the flowing segments continuous as speed changes.
      const release = smooth(0, 0.45, barrier.z - barrier.x)
      this.pulse.setXYZW(count, front, travel * 0.024, release, Number(low))
      car.boostTint.toArray(this.tint.array, count * 3)
      if (front < 3.6) burst = true
      count++
    }
    if (!count) return
    const { geometry, start, steady, full } = this.shell
    this.mesh.visible = true
    geometry.instanceCount = count
    geometry.setDrawRange(low ? 0 : start, low ? start : burst ? full : steady)
    this.frames.needsUpdate = this.shape.needsUpdate = this.pressure.needsUpdate = true
    this.guide.needsUpdate = true
    this.thrust.needsUpdate = this.pulse.needsUpdate = this.tint.needsUpdate = true
  }

  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
