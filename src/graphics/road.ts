import { Matrix4, Mesh, type Texture, Uniform, Vector4 } from 'three'
import { glows } from '../game/catalog'
import { type Track } from '../game/track'
import { Batch, type V } from './mesh'
import { profiles } from './carProfile'
import { emitters } from './body'
import { CarModel, createMaterial, srgb, type World } from './world'
import roadFrag from './shaders/road.frag?raw'
import { wetRoad } from './weather'

const colors = glows.map(g => srgb(g.hex))
export class Road {
  private cars = Array.from({ length: 6 }, () => new Vector4())
  private glow = Array.from({ length: 6 }, () => new Vector4())
  private motion = Array.from({ length: 6 }, () => new Vector4())
  private axles = Array.from({ length: 6 }, () => new Vector4())
  private lamps = Array.from({ length: 6 }, () => new Vector4())
  readonly mirror = new Uniform<Texture | null>(null)
  readonly matrix = new Uniform(new Matrix4())
  readonly reflected = new Uniform(1)
  private mat
  private mesh: Mesh
  constructor(world: World, track?: Track) {
    this.mat = createMaterial(world, roadFrag, {
      uCars: new Uniform(this.cars),
      uGlow: new Uniform(this.glow),
      uMotion: new Uniform(this.motion),
      uAxles: new Uniform(this.axles),
      uLamps: new Uniform(this.lamps),
      uMirror: this.mirror,
      uMirrorVP: this.matrix,
      uReflected: this.reflected,
      uWidth: new Uniform(track?.half || 10),
      uLength: new Uniform(track?.length || 0),
      uCount: new Uniform(0),
      uPads: new Uniform(
        Array.from({ length: 7 }, (_, i) => {
          const pad = track?.pads[i]
          return new Vector4(pad?.s ?? -100, pad?.offset ?? 0, 0, 0)
        })
      ),
    })
    const b = new Batch()
    if (track) {
      const n = track.count
      for (let i = 0; i < n; i++) {
        const node = (j: number, side: number): V => {
          const p = track.nodes[j % n]
          return [p.x + p.rx * side * (track.half + 0.8), p.y, p.z + p.rz * side * (track.half + 0.8)]
        }
        b.quad(node(i, -1), node(i, 1), node(i + 1, 1), node(i + 1, -1), 0xffffff, [
          -track.half - 0.8,
          i * track.step,
          track.half + 0.8,
          (i + 1) * track.step,
        ])
      }
    } else {
      b.quad([-300, 0, 300], [300, 0, 300], [300, 0, -300], [-300, 0, -300], 0xffffff, [-300, -300, 300, 300])
    }
    this.mesh = b.mesh(this.mat)
    if (track) {
      // Store wetness, the road's right vector and the distance between lamp
      // posts. Low quality can reflect the rails without drawing a mirror.
      const material = this.mesh.geometry.getAttribute('surface')
      const uv = this.mesh.geometry.getAttribute('uv')
      for (let i = 0; i < material.count; i++) {
        const s = uv.getY(i)
        const node = track.node(s)
        material.setXYZW(i, Number(wetRoad(track, s)), node.rx, node.rz, track.step * 16)
      }
    }
    this.mesh.renderOrder = 1
    this.mesh.frustumCulled = false
    world.road.add(this.mesh)
  }
  update(models: CarModel[], boosts: number[]) {
    const count = Math.min(6, models.length)
    for (let i = 0; i < count; i++) {
      const car = models[i],
        root = car.root
      const yaw = -root.rotation.y
      const p = profiles[car.model]
      const { front, rear, exhaustX, exhaustZ } = emitters[car.model]
      this.axles[i].set(p.trackHalf, p.tireHalfWidth, p.frontAxle, p.rearAxle)
      this.lamps[i].set(front[0], front[2], rear[0], rear[2])
      this.cars[i].set(root.position.x, root.position.z, Math.cos(yaw), Math.sin(yaw))
      const glow = colors[car.paintJob.glow]
      this.glow[i].set(glow.r, glow.g, glow.b, car.material.uniforms.uBrake.value)
      this.motion[i].set(boosts[i] || 0, car.visibility, exhaustX, exhaustZ)
    }
    this.mat.uniforms.uCount.value = count
  }
  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.mat.dispose()
  }
}
