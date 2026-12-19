import { Matrix4, Mesh, type ShaderMaterial, type Texture, TextureLoader, Uniform, Vector2, Vector4 } from 'three'
import { glows } from '../game/catalog'
import { dreamGaps, dreamRoll } from '../game/dream'
import { type Track } from '../game/track'
import { Batch } from './mesh'
import { profiles } from './carProfile'
import { emitters } from './body'
import { CarModel, createMaterial, srgb, type World } from './world'
import { buildDreamRoad, dreamColumns, dreamSignPose } from './dreamRoad'
import dreamSign from './dreamSign.svg'
import dreamFrag from './shaders/dreamRoad.frag?raw'
import dreamSurface from './shaders/dreamSurface.glsl?raw'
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

// Build the broken deck and all its lights once, including when restarting
// on the same circuit. Ordinary races pay neither the draw nor shader cost.
async function dreamScene(world: World, track: Track, surface: ShaderMaterial, intact: Mesh) {
  const image = new TextureLoader().loadAsync(dreamSign)
  const { pieces, deck } = buildDreamRoad(track)
  const art = await image
  if (!intact.parent) {
    // A cancelled loading screen may already have switched to the garage.
    deck.dispose()
    art.dispose()
    return
  }
  intact.geometry.dispose()
  intact.geometry = roadGeometry(track, undefined, dreamColumns)
  const broken = new Mesh(deck, surface)
  broken.onBeforeRender = intact.onBeforeRender
  broken.renderOrder = intact.renderOrder
  broken.frustumCulled = false
  world.road.add(broken)
  art.anisotropy = 4
  const { centre, height, road } = dreamSignPose(track)
  const state = new Vector4()
  const shared = { uDreamDeck: new Uniform(state), uDreamArt: new Uniform(art) }
  Object.assign(surface.uniforms, shared, {
    uDreamSign: new Uniform(new Vector4(centre[0], centre[2], road.rx, road.rz)),
    uDreamSize: new Uniform(new Vector2(centre[1], height)),
    uDreamGaps: new Uniform(dreamGaps.map(g => new Vector4(g.start, g.end, g.left ?? -track.half, g.right))),
    uDreamWarning: new Uniform(new Vector2(dreamGaps[0].warning, dreamGaps[1].warning)),
  })
  surface.defines.DREAM_ROAD = 1
  surface.needsUpdate = true
  const material = createMaterial(world, dreamFrag, shared)
  const parts = pieces.map(({ batch, underground, ...part }) => {
    const mesh = batch.mesh(material)
    // Only objects above the deck belong in the planar reflection pass.
    const parent = underground ? world.road : world.city
    parent.add(mesh)
    return { ...part, mesh }
  })
  return { broken, state, material, parts, art }
}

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
  private dream?: Awaited<ReturnType<typeof dreamScene>>
  private preparing?: Promise<void>
  constructor(
    private readonly world: World,
    private readonly track?: Track
  ) {
    const lamp = roadLamps[track?.index ?? 0]
    const tint = srgb(lamp.color)
    const step = track?.step ?? 1
    this.mat = createMaterial(world, dreamSurface + roadFrag, {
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
  prepareDream(): Promise<void> {
    if (this.track?.index !== 0) return Promise.resolve()
    return (this.preparing ??= dreamScene(this.world, this.track, this.mat, this.mesh).then(scene => {
      this.dream = scene
      this.setDream(1, 0, false, false, 0)
    }))
  }
  setDream(lap: number, metres: number, reduce: boolean, low: boolean, elapsed: number) {
    const scene = this.dream
    if (!scene) return
    const angle = reduce ? 0 : dreamRoll(lap, metres)
    scene.state.set(lap, -Math.sin(angle), -Math.cos(angle), reduce ? 0 : elapsed)
    this.mesh.visible = lap !== 3
    scene.broken.visible = lap === 3
    const distance = low ? 170 : 270
    for (const part of scene.parts) {
      part.mesh.visible =
        lap >= part.lap &&
        lap <= (part.lastLap ?? 3) &&
        metres >= part.from - distance &&
        metres <= part.to + distance
      if (part.lowCount) part.mesh.geometry.setDrawRange(0, low ? part.lowCount : Infinity)
    }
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
    if (this.dream) {
      this.dream.broken.removeFromParent()
      this.dream.broken.geometry.dispose()
      this.dream.art.dispose()
      this.dream.material.dispose()
      for (const part of this.dream.parts) {
        part.mesh.removeFromParent()
        part.mesh.geometry.dispose()
      }
    }
    this.mat.dispose()
  }
}
