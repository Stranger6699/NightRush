import { HalfFloatType, PerspectiveCamera, type Texture, UnsignedByteType, WebGLRenderTarget } from 'three'
import { courses, type PaintJob } from '../game/catalog'
import { angleDiff } from '../game/math'
import type { Settings } from '../game/profile'
import type { Race } from '../game/race'
import type { RiftRoute } from '../game/rift'
import { trackFor, type Track } from '../game/track'
import { City } from './architecture'
import { Circuit } from './circuit'
import { Cockpit } from './cockpit'
import { EffectsSystem } from './effects'
import { positionMirror } from './mirrors'
import type { Pipeline } from './pipeline'
import { RiftPortals } from './riftPortals'
import { loadRiftVistas } from './riftVistas'
import { riftCracks, riftWindows } from './riftWindows'
import { Road } from './road'
import { portalLight } from './weather'
import { CarModel, World } from './world'

export type RiftLayer = {
  world: World
  city: City
  circuit: Circuit
  road: Road
  effects: EffectsSystem
  cars: CarModel[]
  cockpit: Cockpit
}

// These stations frame the neon avenue, cable bridge, tunnel, suspended
// rings and alpine village. Capture from this race's actual loaded worlds.
const vistas = [
  [27, 143, 88, 82, 56],
  [1129, 2015, 673, 3153, 7595],
]

export class RiftScene {
  private readonly layers = new Map<Track, RiftLayer>()
  private readonly portals = new Map<Track, RiftPortals>()
  private readonly images: WebGLRenderTarget[] = []
  private readonly landmarks: Texture[] = []
  private disposed = false
  private readonly camera = new PerspectiveCamera(58, 4 / 3, 0.08, 1650)
  private readonly view
  private readonly distant
  private readonly renderer

  constructor(
    readonly first: RiftLayer,
    private readonly route: RiftRoute,
    output: Pipeline
  ) {
    this.layers.set(first.circuit.track, first)
    const low = output.detail === 'low'
    this.renderer = output.renderer
    const type = this.renderer.extensions.has('EXT_color_buffer_float') ? HalfFloatType : UnsignedByteType
    this.view = new WebGLRenderTarget(low ? 800 : 1184, low ? 448 : 672, { type })
    this.distant = new WebGLRenderTarget(low ? 224 : 352, low ? 128 : 200, { type })
  }

  private create(track: Track, low: boolean) {
    const world = new World(this.first.world.textures, this.first.world)
    world.setWeather(track.index)
    const city = new City(world, this.first.city)
    const circuit = new Circuit(city, track, low)
    const road = new Road(world, track)
    const effects = new EffectsSystem(world)
    // Chassis geometry is already cached. Only the materials and instruments
    // bind to a new environment. Keep one continuous local boost envelope.
    const cars = this.first.cars.map(
      (car, i) => new CarModel(world, car.model, car.paintJob, i ? undefined : 'player', i ? undefined : car.boost)
    )
    const cockpit = new Cockpit(world, cars[0], track, this.first.cockpit)
    const layer = { world, city, circuit, road, effects, cars, cockpit }
    this.layers.set(track, layer)
    return layer
  }

  async load(seed: number, low: boolean, report: (value: number) => Promise<void>) {
    const images = new Map<Track, Texture[]>()
    const pool = courses.map((_, index) => trackFor(index))
    const missing = pool.filter(track => !this.route.tracks.includes(track))
    const landmarks = loadRiftVistas(missing).then(views => {
      for (const [track, photos] of views) {
        if (this.disposed) for (const photo of photos) photo.dispose()
        else {
          this.landmarks.push(...photos)
          images.set(track, photos)
        }
      }
    })
    // A cancelled room can stop yielding load progress in the middle of
    // a parallel compile. Finish polling those programs before freeing them.
    const pending: Promise<unknown>[] = []
    const progress = async (value: number) => {
      try {
        await report(value)
        if (this.disposed) throw new Error('Rift loading interrupted')
      } catch (error) {
        await Promise.allSettled(pending)
        throw error
      }
    }
    const weight = 0.78 / this.route.tracks.length
    const renderer = this.renderer
    const previous = renderer.getRenderTarget()
    const layers = this.route.tracks.map((track, index) => (index ? this.create(track, low) : this.first))
    // Start each district and asphalt program while the CPU generates
    // the other worlds. A probe must wait for its own district to be ready.
    try {
      renderer.setRenderTarget(this.distant)
      for (const { city, world } of layers)
        pending.push(
          Promise.all([city.prepare(renderer, this.camera), renderer.compileAsync(world.road, this.camera)])
        )
    } finally {
      renderer.setRenderTarget(previous)
    }
    for (const [index, track] of this.route.tracks.entries()) {
      const layer = layers[index]
      if (index) {
        await layer.circuit.build(v => progress(0.03 + weight * (index + v)))
      }
      await pending[index]
      if (index) layer.circuit.capture(this.renderer, low)
      const locations = []
      // On a two-world itinerary, alternate landmarks on the same road.
      for (let i = 0; i < (layers.length === 2 ? 2 : 1); i++) {
        const image = new WebGLRenderTarget(low ? 384 : 576, low ? 288 : 432)
        this.images.push(image)
        locations.push(image.texture)
        this.capture(layer, image, vistas[i][track.index])
      }
      images.set(track, locations)
      await progress(0.03 + weight * (index + 1))
    }

    await landmarks
    if (this.disposed) return
    for (const photo of this.landmarks) renderer.initTexture(photo)
    const windows = riftWindows(
      this.route,
      seed,
      pool.filter(track => images.has(track))
    )
    const cracks = riftCracks(this.route, seed, windows)
    try {
      renderer.initRenderTarget(this.view)
      renderer.setRenderTarget(this.distant)
      for (const [track, layer] of this.layers) {
        const portals = new RiftPortals(layer.city, track, this.route, windows, cracks, images, seed)
        portals.low.value = Number(low)
        this.portals.set(track, portals)
        // The local car is the last opaque group in a live opening.
        layer.cars[0].root.renderOrder = layer.cars[0].frame.renderOrder = 1
        layer.cockpit.prepare(renderer)
        pending.push(renderer.compileAsync(layer.world.scene, this.camera))
      }
      renderer.setRenderTarget(previous)
      await progress(0.88)
      await Promise.all(pending)
    } finally {
      renderer.setRenderTarget(previous)
    }
    await progress(0.97)
  }

  private capture(layer: RiftLayer, image: WebGLRenderTarget, s: number) {
    const { world, circuit, road } = layer
    const { track } = circuit
    const origin = track.at(s)
    const aim = track.at(s + 43)
    this.camera.position.set(origin.x, origin.y + 3.1, origin.z)
    this.camera.lookAt(aim.x, aim.y + 2.3, aim.z)
    world.uniforms.uTunnel.value = Number(track.inTunnel(s))
    world.fleet.visible = false
    road.update([])
    circuit.update(this.camera.position, s, false)
    try {
      this.render(world, road, image)
    } finally {
      world.fleet.visible = true
      world.uniforms.uTunnel.value = 0
    }
  }

  private render(world: World, road: Road, target: WebGLRenderTarget, surfaceOnly = false) {
    const renderer = this.renderer
    const previous = renderer.getRenderTarget()
    const alpha = renderer.getClearAlpha()
    // Never recurse into a rift, mirrors, rain, or the cockpit. The
    // non-reflective asphalt still receives lighting from approaching cars.
    const effects = world.fx.visible
    world.fx.visible = false
    road.reflected.value = 0
    try {
      renderer.setRenderTarget(target)
      if (surfaceOnly) {
        renderer.setClearAlpha(0)
        road.renderSurface(renderer, this.camera)
      } else world.render(renderer, this.camera)
    } finally {
      if (surfaceOnly) renderer.setClearAlpha(alpha)
      world.fx.visible = effects
      renderer.setRenderTarget(previous)
    }
  }

  layer(track: Track) {
    return this.layers.get(track)!
  }

  restart(job: PaintJob) {
    for (const { world, cars, effects } of this.layers.values()) {
      effects.reset()
      world.uniforms.uTunnel.value = 0
      world.lens.wipers.setScalar(0)
      for (const car of cars) car.boost.reset()
      cars[0].setPaint(job)
    }
  }

  resize(low: boolean) {
    for (const [track, layer] of this.layers) {
      const portal = this.portals.get(track)
      if (portal) {
        portal.low.value = Number(low)
        portal.scenery.visible = false
      }
      try {
        layer.circuit.capture(this.renderer, low)
      } finally {
        if (portal) portal.scenery.visible = true
      }
    }
    this.view.setSize(low ? 800 : 1184, low ? 448 : 672)
    this.distant.setSize(low ? 224 : 352, low ? 128 : 200)
  }

  draw(race: Race, camera: PerspectiveCamera, settings: Settings, mirrors: boolean) {
    const { minimalMotion: reduced, rain } = settings
    const p = race.player
    const gate = this.route.gates[p.riftStage]
    const last = this.route.gates[p.riftStage - 1]
    const near = (gate && gate.s - p.s < 40) || (last && p.s - last.targetS < 36)
    let target = near ? this.view : this.distant
    const portals = this.portals.get(p.track)!
    let frame = portals.update(p, camera, this.camera, target.texture)
    if (!frame && mirrors && last && p.s >= last.targetS && p.s - last.targetS < 74) {
      // Once the opening is behind the driver's eye, the small centre
      // mirror becomes the only viewer. Reuse its real camera and the
      // distant target so we never render two extra worlds in one frame.
      const layer = this.layer(p.track)
      const rear = positionMirror(layer.cockpit.mirrors[0], layer.cars[0])
      target = this.distant
      frame = portals.update(p, rear, this.camera, target.texture)
    }
    if (!frame) return
    const { track, s } = frame.exit
    const { city, world, circuit, cars, road } = this.layer(track)
    world.uniforms.uTime.value = race.elapsed
    city.clock.value = world.uniforms.uWeatherTime.value = reduced ? 0 : race.elapsed
    world.uniforms.uReduced.value = Number(reduced)
    world.uniforms.uTunnel.value = portalLight(track, s, reduced).cover
    world.lens.drops = rain && track.index === 0 && !reduced ? 1 - world.uniforms.uTunnel.value : 0
    world.water.uSeaActive.value = 0
    world.uniforms.uHeadlights.value.set(0, 0, 0, 0)
    circuit.lighting.mouth(s, world.uniforms.uMouth.value)
    // Carry the headlights, underglow and shadow across both road surfaces
    // while the body is straddling the seam. Never duplicate the chassis.
    const localLights = Math.abs(p.s - frame.entrance.s) < 43
    if (localLights) {
      const at = track.at(s + p.s - frame.entrance.s, (p.offset * track.half) / p.track.half)
      const yaw = at.yaw + angleDiff(p.track.node(p.s).yaw, p.yaw)
      const car = cars[0]
      car.root.position.set(at.x, at.y, at.z)
      car.root.rotation.set(at.pitch, -yaw, 0, 'YXZ')
      car.material.uniforms.uBrake.value = p.brake
      world.uniforms.uHeadlights.value.set(at.x, at.z, Math.sin(yaw), -Math.cos(yaw))
      const slope = Math.sin(at.pitch)
      const plane = world.uniforms.uPlane.value.set(-at.rz * slope, Math.cos(at.pitch), at.rx * slope, 0)
      plane.w = plane.x * at.x + plane.y * at.y + plane.z * at.z
    }
    if (frame.trailing) {
      for (let i = 1; i < cars.length; i++) cars[i].root.visible = false
      road.update(cars)
      this.render(world, road, target, true)
      return
    }
    circuit.update(this.camera.position, s, true)
    this.portals.get(track)!.placeDriver(s, frame.exitStage)
    // Cars that have already crossed are visible through the opening. A
    // driver on the source road is still drawn there by the main camera.
    for (let i = 0; i < cars.length; i++) {
      const driver = race.all[i]
      const car = cars[i]
      car.root.visible =
        !!driver &&
        driver.track === track &&
        !(driver.online && (driver.online.dnf || driver.finish)) &&
        Math.abs(driver.s - s) < 185
      if (!car.root.visible) continue
      car.boost.update(driver, 0, reduced)
      car.update(driver, race.elapsed)
      car.selectDetail(this.camera.position, 12)
    }
    road.update(cars, localLights)
    this.render(world, road, target)
  }

  dispose() {
    this.disposed = true
    for (const portals of this.portals.values()) portals.dispose()
    for (const image of this.images) image.dispose()
    for (const photo of this.landmarks) photo.dispose()
    this.view.dispose()
    this.distant.dispose()
    // GameRenderer owns the first scene and reuses its atlases in the garage.
    for (const layer of this.layers.values()) {
      if (layer === this.first) continue
      layer.cockpit.dispose()
      for (const car of layer.cars) car.dispose()
      layer.effects.dispose()
      layer.circuit.dispose()
      layer.road.dispose()
      layer.city.dispose()
      layer.world.free()
    }
  }
}
