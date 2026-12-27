import {
  type BufferGeometry,
  type Camera,
  Matrix4,
  Mesh,
  ShaderMaterial,
  type Texture,
  Uniform,
  Vector2,
  Vector4,
  type WebGLRenderer,
} from 'three'
import { glows } from '../game/catalog'
import { type Track } from '../game/track'
import { Batch } from './mesh'
import { profiles } from '../showroom/models/chassis'
import { emitters } from './body'
import { boostTints } from './boost'
import { airGlow } from './vehicleAir'
import { CarModel, createMaterial, srgb, type World } from './world'
import roadFrag from './shaders/road.frag?raw'
import barrierLights from './shaders/barrierLights.glsl?raw'
import vehicleAir from './shaders/vehicleAir.glsl?raw'
import auroraIce from './shaders/auroraIce.glsl?raw'
import {
  lampOffset,
  lampStride,
  mountCarLights,
  pierStride,
  projectCarShadow,
  roadGeometry,
  roadLamps,
  tunnelStride,
} from './roadSurface'

type DreamDeck = typeof import('./dreamDeck')
const colors = glows.map(g => srgb(g.hex))

export class Road {
  private cars = Array.from({ length: 6 }, () => new Vector4())
  private glow = Array.from({ length: 6 }, () => new Vector4())
  private leftJet = Array.from({ length: 6 }, () => new Vector4())
  private rightJet = Array.from({ length: 6 }, () => new Vector4())
  private body = Array.from({ length: 6 }, () => new Vector4())
  private wind = Array.from({ length: 6 }, () => new Vector4())
  private tint = Array.from({ length: 6 }, () => boostTints[0])
  private axles = Array.from({ length: 6 }, () => new Vector4())
  private lamps = Array.from({ length: 6 }, () => new Vector4())
  private shadows = Array.from({ length: 6 }, () => new Vector4())
  readonly mirror = new Uniform<Texture | null>(null)
  readonly wetLights = new Uniform<Texture | null>(null)
  readonly matrix = new Uniform(new Matrix4())
  readonly reflected = new Uniform(1)
  readonly planarReflection: boolean
  private mat
  private mesh: Mesh
  private readonly depth?: Mesh<BufferGeometry, ShaderMaterial>
  private dream?: Awaited<ReturnType<DreamDeck['buildDeck']>>
  private preparing?: Promise<void>
  constructor(
    private readonly world: World,
    private readonly track?: Track,
    private readonly deck?: DreamDeck
  ) {
    const lamp = roadLamps[track?.index ?? 0]
    this.planarReflection = !track || track.index === 0 || !!deck || !!world.uniforms.uDanger.value
    const tint = srgb(lamp.color)
    const step = track?.step ?? 1
    const surface = world.uniforms.uDanger.value ? auroraIce : (deck?.dreamSurface ?? '')
    this.mat = createMaterial(world, surface + vehicleAir + barrierLights + '\n' + roadFrag, {
      uCars: new Uniform(this.cars),
      uGlow: new Uniform(this.glow),
      uLeftJet: new Uniform(this.leftJet),
      uRightJet: new Uniform(this.rightJet),
      uBody: new Uniform(this.body),
      uWind: new Uniform(this.wind),
      uBoostTint: new Uniform(this.tint),
      uAxles: new Uniform(this.axles),
      uLamps: new Uniform(this.lamps),
      uShadows: new Uniform(this.shadows),
      uPole: new Uniform(new Vector4(tint.r, tint.g, tint.b, lamp.height)),
      uStreetLayout: new Uniform(
        new Vector4(lampStride * step, tunnelStride * step, (track?.half ?? 10) - lampOffset, pierStride * step)
      ),
      uMarkerSpacing: new Uniform(2 * step),
      uAsphalt: new Uniform(world.textures.asphalt),
      uRoadRain: new Uniform(0),
      uCity: world.carLights.uCity,
      uMirror: this.mirror,
      uWetLights: this.wetLights,
      uMirrorVP: this.matrix,
      uReflected: this.reflected,
      uWidth: new Uniform(track?.half || 10),
      uLength: new Uniform(track?.length || 0),
      uCount: new Uniform(0),
      uPads: new Uniform(track?.pads.map(p => new Vector2(p.s, p.offset)) ?? [new Vector2(-100, 0)]),
    })
    this.mat.defines.PAD_COUNT = this.mat.uniforms.uPads.value.length
    if (world.uniforms.uDanger.value) this.mat.defines.POWER_FAILURE = 1
    if (track) {
      this.mesh = new Mesh(roadGeometry(track, undefined, deck?.dreamColumns), this.mat)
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
    // Reject the city hidden behind the asphalt before shading its windows
    // and lights. Keep the colour pass in its original order at road seams.
    // A fractured dream deck can expose the space below the original mesh.
    if (!deck) {
      const depth = new ShaderMaterial({
        vertexShader: this.mat.vertexShader,
        fragmentShader: 'void main() { gl_FragColor = vec4(0.); }',
        side: this.mat.side,
        colorWrite: false,
        // Bias away from the camera so the colour pass always wins depth ties.
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
      })
      this.depth = new Mesh(this.mesh.geometry, depth)
      this.depth.renderOrder = -1
      this.depth.frustumCulled = false
      world.road.add(this.depth)
    }
  }
  prepareDream(): Promise<void> {
    if (!this.track || !this.deck) return Promise.resolve()
    return (this.preparing ??= this.deck.buildDeck(this.world, this.track, this.mat, this.mesh).then(scene => {
      this.dream = scene
      this.setDream(1, 0, false, false, 0)
    }))
  }
  setDream(lap: number, metres: number, reduce: boolean, low: boolean, elapsed: number) {
    this.dream?.pose(lap, metres, reduce, low, elapsed)
  }
  cameraCeiling(lap: number, s: number) {
    return this.track && this.deck ? this.deck.dreamCameraCeiling(this.track, lap, s) : 18
  }
  update(models: CarModel[], playerPresent = true) {
    const limit = Math.min(6, models.length)
    let count = 0
    const sun = this.world.uniforms.uSceneSun.value
    for (let driver = 0; driver < limit; driver++) {
      const car = models[driver],
        root = car.root
      // Compact inactive rivals out of the per-pixel lighting loop. Slot
      // zero keeps the player's longer beam, even with a hidden exterior.
      const lit = ((!driver && playerPresent) || root.visible) && !car.material.uniforms.uBlackout.value
      const opacity = lit ? car.visibility : 0
      if (driver && opacity <= 0) continue
      const i = count++
      const yaw = -root.rotation.y
      const p = profiles[car.model]
      const { front, rear } = emitters[car.model]
      const beam = i === 0 ? this.world.uniforms.uBeamMount.value : undefined
      this.axles[i].set(p.trackHalf, p.tireHalfWidth, p.frontAxle, p.rearAxle)
      mountCarLights(this.lamps[i], front, rear, beam)
      this.cars[i].set(root.position.x, root.position.z, Math.cos(yaw), Math.sin(yaw))
      if (this.world.theme === 1 || this.world.theme === 3) {
        const { z: cos, w: sin } = this.cars[i]
        projectCarShadow(this.shadows[i], sun, cos, sin, root.rotation.x, p.length, p.height)
      }
      const glow = colors[car.paintJob.glow]
      this.glow[i].set(glow.r, glow.g, glow.b, car.material.uniforms.uBrake.value)
      const { front: sweep, barrier } = car.boost
      const glowStrength = airGlow(car.boost.airspeed)
      this.body[i].set(opacity, sweep, barrier.x * glowStrength, barrier.z * glowStrength)
      this.wind[i] = car.wind
      this.tint[i] = car.boostTint
      this.leftJet[i] = car.leftJet
      this.rightJet[i] = car.rightJet
    }
    this.mat.uniforms.uCount.value = count
  }
  renderSurface(renderer: WebGLRenderer, camera: Camera) {
    renderer.render(this.mesh, camera)
  }
  dispose() {
    this.depth?.removeFromParent()
    this.depth?.material.dispose()
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.dream?.dispose()
    this.mat.dispose()
  }
}
