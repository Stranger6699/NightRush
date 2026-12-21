import {
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  Vector3,
} from 'three'
import { lampPower } from '../game/auroraPower'
import { randomSource, smooth } from '../game/math'
import type { RouteLighting } from './routeLighting'
import type { World } from './world'
import vertexShader from './shaders/auroraArcs.vert?raw'
import fragmentShader from './shaders/auroraArcs.frag?raw'

type Lamp = RouteLighting['lamps'][number][number]
const limit = 512
const endpoints = () => new InstancedBufferAttribute(new Float32Array(limit * 4), 4).setUsage(DynamicDrawUsage)

// One bounded draw for the entire visible pass. World-space endpoints mean
// a discharge remains attached to its housing in a photo or rear mirror.
export class AuroraArcs {
  private readonly start = endpoints()
  private readonly end = endpoints()
  private readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>
  private readonly points = Array.from({ length: 11 }, () => new Vector3())
  private readonly spark = new Vector3()
  private readonly tail = new Vector3()
  private count = 0

  constructor(
    private readonly world: World,
    private readonly route: RouteLighting
  ) {
    const geometry = new InstancedBufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute([0, -1, 0, 0, 1, 0, 1, 1, 0, 1, -1, 0], 3))
    geometry.setIndex([0, 1, 2, 0, 2, 3])
    geometry.setAttribute('aStart', this.start)
    geometry.setAttribute('aEnd', this.end)
    geometry.instanceCount = 0
    this.mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        vertexShader,
        fragmentShader,
        side: DoubleSide,
        transparent: true,
        depthWrite: false,
        premultipliedAlpha: true,
        forceSinglePass: true,
      })
    )
    this.mesh.frustumCulled = this.mesh.visible = false
    // The fleet pass is included in mirrors and reflected ice, but not in
    // the permanent cubemaps baked at the start of the race.
    world.fleet.add(this.mesh)
  }

  private line(a: Vector3, b: Vector3, width: number, glow: number) {
    if (this.count >= limit) return
    this.start.setXYZW(this.count, a.x, a.y, a.z, width)
    this.end.setXYZW(this.count, b.x, b.y, b.z, glow)
    this.count++
  }

  private flash(lamp: Lamp, side: number, time: number, seed: number, low: boolean, fade: number) {
    const pole = this.route.track.node(lamp.s)
    const dx = side * pole.rx,
      dz = side * pole.rz
    const span = lamp.s ? 2.27 : 1.57
    const power = lamp.power * fade
    const random = randomSource(Math.floor(time * 21.7) ^ seed ^ (lamp.key * 104729))
    // The arc bridges the live terminal and the grounded upright. Both
    // ends stay fixed while the ionised channel buckles in the crosswind.
    for (let i = 0; i <= 10; i++) {
      const t = i / 10
      const bow = Math.sin(t * Math.PI)
      const x = span * t + (random() - 0.5) * 0.85 * bow
      const z = (random() - 0.5) * 0.76 * bow
      const drop = 0.06 + t * 1.57 + bow * (1.19 + random() * 0.97)
      const v = this.points[i].set(lamp.x + dx * x - dz * z, lamp.y - drop, lamp.z + dz * x + dx * z)
      if (i) this.line(this.points[i - 1], v, 0.118, power)
    }
    for (let branch = 0; branch < (low ? 1 : 2); branch++) {
      this.tail.copy(this.points[branch ? 6 : 3])
      for (let i = 0; i < 4; i++) {
        const x = (0.04 + random() * 0.39) * (branch ? 1 : -1)
        const z = random() * 0.56 - 0.28
        this.spark.set(
          this.tail.x + dx * x - dz * z,
          this.tail.y - 0.08 - random() * 0.46,
          this.tail.z + dz * x + dx * z
        )
        this.line(this.tail, this.spark, 0.073 - 0.009 * i, power * (0.76 - i * 0.13))
        this.tail.copy(this.spark)
      }
    }
  }

  private embers(lamp: Lamp, time: number, seed: number, low: boolean, fade: number) {
    // Reconstruct only the last half-second of emissions. A paused or
    // rewound frame reproduces the parabolic trails without any history.
    const rate = low ? 15 : 32
    const tick = Math.floor(time * rate)
    for (let i = 0; i < 0.53 * rate; i++) {
      const birth = (tick - i) / rate
      const glow = lampPower(lamp.key, birth, seed)
      if (glow < 0.09) continue
      const random = randomSource(((tick - i) * 1919) ^ seed ^ (lamp.key * 7267))
      const age = time - birth
      const vx = (random() - 0.39) * 6.5,
        vz = (random() - 0.56) * 5.8,
        vy = -0.75 - random() * 3.35
      const x = lamp.x + (random() - 0.5) * 0.75
      const y = lamp.y - 0.11
      const z = lamp.z + (random() - 0.5) * 0.18
      const tail = Math.max(0, age - 0.041)
      this.spark.set(x + vx * age, y + age * (vy - 4.905 * age), z + vz * age)
      this.tail.set(x + vx * tail, y + tail * (vy - 4.905 * tail), z + vz * tail)
      this.line(this.tail, this.spark, 0.053, -glow * fade * (1 - smooth(0.08, 0.53, age)))
    }
  }

  update(eye: Vector3, low: boolean, reduced: boolean) {
    this.mesh.visible = false
    this.mesh.geometry.instanceCount = 0
    if (reduced) return
    const { uTime, uPowerSeed } = this.world.uniforms
    const time = uTime.value,
      seed = uPowerSeed.value
    this.count = 0
    const range = low ? 86 : 137
    for (let k = 0; k < 2; k++) {
      for (const lamp of this.route.lamps[k]) {
        if (lamp.sign < 0) continue
        const d2 = (lamp.x - eye.x) ** 2 + (lamp.y - eye.y) ** 2 + (lamp.z - eye.z) ** 2
        if (d2 > range * range) continue
        const fade = 1 - smooth(0.34, 1, Math.sqrt(d2) / range)
        if (lamp.power > 0.008) this.flash(lamp, k ? 1 : -1, time, seed, low, fade)
        if (d2 < 64 ** 2) this.embers(lamp, time, seed, low, fade)
      }
    }
    if (!this.count) return
    this.mesh.visible = true
    this.mesh.geometry.instanceCount = this.count
    this.start.needsUpdate = this.end.needsUpdate = true
  }

  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
