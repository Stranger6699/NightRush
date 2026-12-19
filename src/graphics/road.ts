import { Matrix4, Mesh, type Texture, Uniform, Vector4 } from 'three'
import { glows } from '../game/catalog'
import { type Track } from '../game/track'
import { Batch } from './mesh'
import { profiles } from './carProfile'
import { emitters } from './body'
import { CarModel, createMaterial, srgb, type World } from './world'
import roadFrag from './shaders/road.frag?raw'
import {
  lampOffset,
  lampStride,
  pierStride,
  projectCarShadow,
  roadGeometry,
  roadLamps,
  tunnelStride,
} from './roadSurface'

const colors = glows.map(g => srgb(g.hex))
export class Road {
  private cars = Array.from({ length: 6 }, () => new Vector4())
  private glow = Array.from({ length: 6 }, () => new Vector4())
  private motion = Array.from({ length: 6 }, () => new Vector4())
  private axles = Array.from({ length: 6 }, () => new Vector4())
  private lamps = Array.from({ length: 6 }, () => new Vector4())
  private shadows = Array.from({ length: 6 }, () => new Vector4())
  readonly mirror = new Uniform<Texture | null>(null)
  readonly matrix = new Uniform(new Matrix4())
  readonly reflected = new Uniform(1)
  private mat
  private mesh: Mesh
  constructor(
    private readonly world: World,
    track?: Track
  ) {
    const lamp = roadLamps[track?.index ?? 0]
    const tint = srgb(lamp.color)
    const step = track?.step ?? 1
    this.mat = createMaterial(world, roadFrag, {
      uCars: new Uniform(this.cars),
      uGlow: new Uniform(this.glow),
      uMotion: new Uniform(this.motion),
      uAxles: new Uniform(this.axles),
      uLamps: new Uniform(this.lamps),
      uShadows: new Uniform(this.shadows),
      uPole: new Uniform(new Vector4(tint.r, tint.g, tint.b, lamp.height)),
      uStreetLayout: new Uniform(
        new Vector4(lampStride * step, tunnelStride * step, (track?.half ?? 10) - lampOffset, pierStride * step)
      ),
      uMarkerSpacing: new Uniform(2 * step),
      uRoadRain: new Uniform(0),
      uCity: world.carLights.uCity,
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
    if (track) {
      this.mesh = new Mesh(roadGeometry(track), this.mat)
      if (track.course.id === 'night') {
        // The effects system sets the rain switch and tunnel exposure after
        // the cars update. Read it on draw so a pause or seek cannot lag.
        this.mesh.onBeforeRender = () => {
          this.mat.uniforms.uRoadRain.value = this.world.uniforms.uReduced.value ? 0 : this.world.lens.drops
        }
      }
    } else {
      const b = new Batch()
      b.quad([-300, 0, 300], [300, 0, 300], [300, 0, -300], [-300, 0, -300], 0xffffff, [-300, -300, 300, 300])
      this.mesh = b.mesh(this.mat)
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
      if (this.world.theme === 1 || this.world.theme === 3) {
        const { z: cos, w: sin } = this.cars[i]
        projectCarShadow(
          this.shadows[i],
          this.world.uniforms.uSun.value,
          cos,
          sin,
          root.rotation.x,
          p.length,
          p.height
        )
      }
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
