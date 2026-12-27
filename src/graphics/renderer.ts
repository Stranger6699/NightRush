import { PerspectiveCamera, Vector3 } from 'three'
import { angleDiff, clamp, damp, mix, mod, smooth } from '../game/math'
import { dreamMetres, dreamRoll } from '../game/dream'
import { type PaintJob } from '../game/catalog'
import { drivingCamera, type Profile, type Settings } from '../game/profile'
import type { Race } from '../game/race'
import { City } from './architecture'
import type { AuroraStorm } from './auroraStorm'
import { disposeModels } from './body'
import { poseBike } from './bikePose'
import { garageCamera, orbitElevation, showroomFov, type GarageArea } from './garageCamera'
import { bonnetMounts, cabinMounts } from './carProfile'
import { Circuit } from './circuit'
import { fallProgress, rollDrivingCamera } from './dreamFrame'
import { projectDriverTags } from './driverTags'
import { Cockpit } from './cockpit'
import { prepareCabinGrain } from './cabinGrain'
import { CabinViewer, type CabinView } from './cabinViewer'
import { EffectsSystem } from './effects'
import { cockpitOffset, cockpitSeats, cockpitZoom, shoulderCheck } from './interior'
import { RearMirrors } from './mirrors'
import { Pipeline } from './pipeline'
import { aboveTraffic, positionReplayCamera } from './replayCamera'
import type { RiftLayer, RiftScene } from './riftScene'
import { riftBurst } from './riftBurst'
import { Road } from './road'
import { RoomStage, roomCarCover } from './roomStage'
import { buildShowroom } from './showroom'
import { clearDecals, loadWorldTextures } from './textures'
import { travelVector } from './vehicleAir'
import { VehiclePreloader } from './vehiclePreloader'
import { CarModel, World } from './world'

export interface View {
  mode: 'home' | 'garage' | 'play' | 'photo' | 'result' | 'replay'
  countdown: number
  lookBack: boolean
  frozen: boolean
  homeYaw?: number
  homeLift?: number
  cabin?: CabinView | null
  replay?: { camera: number; time: number; rate: number }
}
export type Orbit = { azimuth: number; elevation: number; zoom: number }
export const defaultHomeLift = 1
export const orbitDefaults = (): Orbit => ({ azimuth: -0.745, elevation: orbitElevation, zoom: 1 })

const rivalFinishes: PaintJob[] = [
  { paint: 2, glow: 3, decals: 1, wheels: 1 },
  { paint: 1, glow: 4, decals: 2, wheels: 3 },
  { paint: 4, glow: 2, decals: 2, wheels: 1 },
  { paint: 6, glow: 1, decals: 0, wheels: 2 },
  { paint: 5, glow: 3, decals: 1, wheels: 3 },
]
const lensAxis = new Vector3(0, 0, 1)

/** The renderer owns all GPU resources. The race stays independent of the
 * draw loop, so pausing, taking a photo or changing graphics can't move a car. */
export class GameRenderer {
  readonly camera = new PerspectiveCamera(33, 1, 0.074, 1650)
  readonly output: Pipeline
  private city: City
  private circuit?: Circuit
  private rift?: RiftScene
  private storm?: AuroraStorm
  private cockpit?: Cockpit
  private inspection?: CabinViewer
  private readonly studioCars = new Map<number, CarModel>()
  private vehicles?: VehiclePreloader
  private selection?: { model: number; job: PaintJob; area?: GarageArea }
  private waiting: number | null = null
  private mirrors?: RearMirrors
  private apex = 0
  private effects: EffectsSystem
  private road!: Road
  private cars: CarModel[] = []
  private ghost?: CarModel
  private anchor = new Vector3()
  private readonly goal = new Vector3()
  private readonly gravity = new Vector3()
  private normal = new Vector3(0, 1, 0)
  private time = 0
  private followYaw = 0
  private followPitch = 0
  private garageBlend = 0
  private garageView?: ReturnType<typeof garageCamera>
  private roomStage?: RoomStage
  private roomCover?: { key: string; url: string }
  private rotation = orbitDefaults()
  private orbit = orbitDefaults()
  private lens = 0
  private lean = 0
  private lastCamera = -1
  private lastView: View['mode'] = 'home'
  private cameraReady = false
  private width = 1
  private height = 1
  private race: Race | null = null
  private cinematic = 0
  private studioIdle = 0
  private lowPower = false

  static async create(canvas: HTMLCanvasElement, profile: Profile, preloadCars = false) {
    // Interactive sessions can build the other models while shaders link.
    // One-shot exporters still have a synchronous showCar/draw pair.
    const vehicles = preloadCars ? new VehiclePreloader() : undefined
    vehicles?.focus(profile.car, false, true)
    try {
      const textures = await loadWorldTextures()
      const renderer = new GameRenderer(canvas, new World(textures))
      renderer.resize(profile.settings)
      renderer.buildStudio(profile)
      renderer.vehicles = vehicles
      const studio = renderer.output.prepareStudio(renderer.world, renderer.camera)
      // Generate the shared leather tile while the studio shaders link.
      // Its GPU texture remains local to each cockpit.
      if (vehicles) prepareCabinGrain()
      await studio
      renderer.world.captureCity(renderer.output.renderer)
      if (vehicles && renderer.output.renderer.extensions.has('KHR_parallel_shader_compile'))
        void renderer.output.prepareCabin(renderer.camera)
      return renderer
    } catch (e) {
      vehicles?.clear()
      throw e
    }
  }

  private constructor(
    private canvas: HTMLCanvasElement,
    private world: World
  ) {
    this.output = new Pipeline(canvas)
    this.city = new City(world)
    this.effects = new EffectsSystem(world)
  }

  resize(s: Settings) {
    this.width = this.canvas.clientWidth || innerWidth
    this.height = this.canvas.clientHeight || innerHeight
    this.camera.aspect = this.width / this.height
    this.output.resize(this.width, this.height, s.quality)
    const low = this.output.detail === 'low'
    if (low !== this.lowPower) {
      this.lowPower = low
      if (this.rift) this.rift.resize(low)
      else if (this.world.lighting && this.circuit) {
        if (this.circuit.dream) this.road.setDream(0, 0, false, low, 0)
        this.circuit.capture(this.output.renderer, low)
      }
    }
  }

  private clear() {
    this.closeInspection()
    this.vehicles?.clear()
    this.selection = undefined
    this.waiting = null
    this.closeRoomStage()
    if (this.world.theme === 1 || this.rift) this.output.releaseSea()
    if (this.rift) {
      this.activateLayer(this.rift.first)
      this.rift.dispose()
      this.rift = undefined
    }
    this.mirrors?.dispose()
    this.mirrors = undefined
    this.cockpit?.dispose()
    this.cockpit = undefined
    this.storm?.dispose()
    this.storm = undefined
    this.effects.setRibbon()
    this.circuit?.dispose()
    this.circuit = undefined
    this.world.clearLighting()
    this.city.clear()
    this.city.compact = false
    this.road?.dispose()
    for (const car of this.studioCars.size ? this.studioCars.values() : this.cars) car.dispose()
    this.studioCars.clear()
    this.cars = []
    this.ghost?.dispose()
    this.ghost = undefined
    this.effects.reset()
    this.lean = this.lens = this.cinematic = this.studioIdle = 0
    this.cameraReady = false
    this.output.resetMeter()
  }

  showStudio(profile: Profile) {
    this.buildStudio(profile)
    this.world.captureCity(this.output.renderer)
  }

  private buildStudio(profile: Profile) {
    this.clear()
    this.race = null
    this.garageBlend = 0
    this.world.setWeather(0, true)
    this.anchor.set(0, 0, 0)
    this.normal.set(0, 1, 0)
    buildShowroom(this.city)
    this.road = new Road(this.world)
    this.setStudioCar(profile.car, profile.garage[profile.car])
  }

  showCar(profile: Profile) {
    if (this.race) return
    this.selectCar(profile.car, profile.garage[profile.car])
  }

  private selectCar(model: number, job: PaintJob) {
    // A paint edit during loading must preserve the viewport already
    // measured for this selection, even if we haven't attached its mesh.
    if (this.selection?.model === model) {
      this.selection.job = job
      return
    }
    const inspecting = !!this.inspection
    // Unbind before focus can evict a parked mesh on a small device.
    if (this.cars[0]?.model !== model) this.closeInspection()
    this.selection = undefined
    this.waiting = null
    this.vehicles?.focus(model, this.lastView === 'garage' && !this.roomStage)
    // Bind a new model only when a frame can present it. Multiple selections
    // between refreshes never allocate materials or upload obsolete meshes.
    if (this.vehicles && (!this.studioCars.has(model) || !this.vehicles.ready(model, inspecting))) {
      this.selection = { model, job }
      return
    }
    this.setStudioCar(model, job)
  }

  get loadingCar() {
    return this.selection?.model ?? this.waiting
  }

  private setStudioCar(model: number, job: PaintJob) {
    if (this.cars[0]?.model !== model) {
      this.closeInspection()
      // Only one root belongs to the scene. Keeping its peers detached until
      // the race starts avoids deleting and re-linking both shared programs.
      this.cars[0]?.root.removeFromParent()
      let car = this.studioCars.get(model)
      if (car) this.world.fleet.add(car.root)
      else {
        car = new CarModel(this.world, model, job)
        this.studioCars.set(model, car)
      }
      this.cars[0] = car
    }
    this.cars[0].setPaint(job)
    this.road.update(this.cars)
  }

  private closeInspection() {
    this.inspection?.dispose()
    this.inspection = undefined
  }

  private studioReady(view: View) {
    if (!this.vehicles) return true
    const next = this.selection
    const model = next?.model ?? this.cars[0].model
    const garage = view.mode === 'garage' && !this.roomStage
    this.vehicles.focus(model, garage)
    if (garage && !this.output.cabinReady) void this.output.prepareCabin(this.camera)
    // If no worker is available, give the UI a frame to show the load
    // status before falling back to the same synchronous builder.
    const needsCabin = garage && !!view.cabin && !this.inspection
    if (
      (needsCabin && !this.output.cabinReady) ||
      (!this.vehicles.ready(model, needsCabin) && (this.vehicles.working || this.waiting !== model))
    ) {
      this.waiting = model
      return false
    }
    this.waiting = null
    if (next) {
      this.selection = undefined
      this.setStudioCar(model, next.job)
      this.roomStage?.fit(this.cars[0])
      if (next.area) this.frameGarage(next.area)
    }
    return true
  }

  roomCarCover(model: number, job: PaintJob, profile: Profile) {
    const key = [model, job.paint, job.glow, job.wheels, job.decals].join()
    if (this.roomCover?.key === key) return this.roomCover.url
    if (this.race) return
    this.setStudioCar(model, job)
    const car = this.cars[0]
    const yaw = car.root.rotation.y
    try {
      car.root.rotation.y = 0
      const url = roomCarCover(this.output.renderer, car)
      this.roomCover = { key, url }
      return url
    } finally {
      car.root.rotation.y = yaw
      this.showCar(profile)
    }
  }

  // Share the gameplay car and renderer, with the paint used on race day.
  showRoomCar(model: number, job: PaintJob, entering: boolean) {
    if (this.race) return
    this.roomStage ??= new RoomStage(this.world)
    this.selectCar(model, job)
    if (!this.selection) this.roomStage.fit(this.cars[0])
    if (entering) {
      this.resetOrbit('front')
      this.rotation = { ...this.orbit }
      this.garageBlend = 1
    }
    this.frameGarage({ left: 0, top: 0, width: this.width, height: this.height })
  }

  // Parked previews and frozen shots can keep their last frame until a
  // selection, gesture or resize makes the camera move again.
  previewMoving(settings: Settings) {
    if (this.loadingCar !== null) return true
    if (settings.minimalMotion) return false
    if (this.inspection) return this.inspection.moving
    return (
      (this.roomStage && this.cars[0].hovering) ||
      Math.abs(angleDiff(this.rotation.azimuth, this.orbit.azimuth)) > 0.0001 ||
      Math.abs(this.rotation.elevation - this.orbit.elevation) > 0.0001 ||
      Math.abs(this.rotation.zoom - this.orbit.zoom) > 0.0001
    )
  }

  private closeRoomStage() {
    this.roomStage?.dispose()
    this.roomStage = undefined
    this.garageBlend = 0
    this.garageView = undefined
  }

  restoreStudio(profile: Profile) {
    this.closeRoomStage()
    this.showCar(profile)
  }

  async loadRace(race: Race, job: PaintJob, report: (n: number) => Promise<void>) {
    // A retry from pause keeps the seed, roster and route. A rematch or
    // another room must never inherit stale gates or remote paint jobs.
    if (
      this.rift &&
      race.rift &&
      this.race &&
      !race.online &&
      !this.race.online &&
      this.race.powerSeed === race.powerSeed &&
      this.race.laps === race.laps &&
      this.race.player.model === race.player.model
    ) {
      this.rift.restart(job)
      this.activateLayer(this.rift.first)
      this.race = race
      this.lean = this.lens = this.cinematic = this.followYaw = this.followPitch = 0
      this.cameraReady = false
      this.mirrors?.reset()
      this.output.resetMeter()
      return
    }
    const restart =
      !race.rift &&
      !this.rift &&
      this.race?.track === race.track &&
      !!this.race.dream === !!race.dream &&
      this.race.storm === race.storm
    if (!restart) {
      const deck = race.dream ? await import('./dreamDeck') : undefined
      const weather = race.storm ? await import('./auroraStorm') : undefined
      this.clear()
      this.world.setWeather(race.track.index, false, race.storm)
      this.city.compact = !!race.rift
      this.world.uniforms.uPowerSeed.value = race.powerSeed
      this.road = new Road(this.world, race.track, deck)
      this.circuit = new Circuit(this.city, race.track, this.lowPower, !!race.dream)
      const weight = race.rift ? 0.78 / race.rift.tracks.length : 0
      await Promise.all([
        this.output.prepareTrack(this.city, this.camera, !!race.rift),
        this.circuit.build(weight ? v => report(0.03 + weight * v) : report),
      ])
      this.circuit.capture(this.output.renderer, this.lowPower)
      if (weather) this.storm = new weather.AuroraStorm(this.world, race.track)
      if (this.circuit.dream) {
        await this.road.prepareDream()
        this.circuit.dream.bindRoad()
        this.effects.setRibbon(this.circuit.dream.bindRibbon)
      }
    } else {
      this.effects.reset()
      for (const car of this.cars) car.dispose()
      this.cars.length = 0
      this.ghost?.dispose()
      this.ghost = undefined
      this.world.uniforms.uTunnel.value = 0
      this.lean = this.lens = this.cinematic = 0
    }
    if (this.cockpit && this.race?.player.model !== race.player.model) {
      this.cockpit.dispose()
      this.cockpit = undefined
    }
    // Water, street haze and weather attach during the build. Link their
    // programs while the starting grid and instruments are assembled.
    const ready = !restart && this.output.prepareSurfaces(this.camera, this.world.road, this.world.fx)
    this.race = race
    this.cameraReady = false
    for (const [i, d] of race.all.entries()) {
      const finish = i === 0 ? job : (d.online?.paintJob ?? rivalFinishes[d.id - 1])
      const role = i === 0 ? 'player' : race.dream ? 'dreamRival' : undefined
      this.cars.push(new CarModel(this.world, d.model, finish, role))
    }
    this.cockpit ??= new Cockpit(this.world, this.cars[0], race.track)
    if (ready) await ready
    if (race.rift) {
      const { RiftScene } = await import('./riftScene')
      this.rift = new RiftScene(
        {
          world: this.world,
          city: this.city,
          circuit: this.circuit!,
          road: this.road,
          effects: this.effects,
          cars: this.cars,
          cockpit: this.cockpit,
        },
        race.rift,
        this.output
      )
      const scene = this.rift
      try {
        await scene.load(race.powerSeed, this.lowPower, report)
      } catch (error) {
        if (scene === this.rift) {
          this.clear()
          this.race = null
        }
        throw error
      }
    }
    this.mirrors?.reset()
    if (race.ghost)
      this.ghost = new CarModel(this.world, race.ghost.model, { paint: 0, glow: 0, decals: 0, wheels: 1 }, 'ghost')
    this.road.update(this.cars)
  }

  private activateLayer(layer: RiftLayer) {
    this.world = layer.world
    this.city = layer.city
    this.circuit = layer.circuit
    this.road = layer.road
    this.effects = layer.effects
    this.cars = layer.cars
    this.cockpit = layer.cockpit
  }

  private crossRift(race: Race) {
    const gate = race.rift!.gates[race.player.riftStage - 1]
    let mist = 0
    if (gate && gate.from === this.circuit?.track && gate.to === race.track) {
      // Transport the existing chase spring into the new tangent frame.
      // Neither a drifting car nor a held boost should kick the lens.
      const a = gate.from.at(gate.s),
        b = gate.to.at(gate.targetS)
      this.followYaw += angleDiff(a.yaw, b.yaw)
      this.followPitch += b.pitch - a.pitch
      mist = this.world.lens.mist
    } else this.cameraReady = false
    this.activateLayer(this.rift!.layer(race.track))
    this.mirrors?.reset()
    this.effects.reset()
    this.world.lens.mist = mist
    for (let i = 1; i < this.cars.length; i++) this.cars[i].boost.reset()
  }

  impact(k: number) {
    this.effects.impact(k)
  }
  get driverTags() {
    return this.race?.online ? projectDriverTags(this.race, this.cars, this.camera, this.width, this.height) : []
  }
  resetCamera() {
    this.cameraReady = false
    for (const car of this.cars) car.boost.reset()
    this.mirrors?.reset()
    this.effects.reset()
  }

  // The tape and the live race share one circuit and the same car models.
  // Reset temporal effects on discontinuities without rebuilding the city.
  setRaceView(race: Race) {
    this.race = race
    this.resetCamera()
    if (this.ghost) this.ghost.root.visible = false
    this.world.uniforms.uTunnel.value = Number(race.track.inTunnel(race.player.s))
  }

  orbitBy(dx: number, dy: number, zoom = 0) {
    if (this.inspection) return this.inspection.pan(dx, dy, zoom)
    this.orbit.azimuth += dx
    this.orbit.elevation = clamp(
      this.orbit.elevation + dy,
      0.053,
      this.race?.track.inTunnel(this.race.player.s) ? 0.59 : 1.23
    )
    this.orbit.zoom = clamp(this.orbit.zoom + zoom, 0.69, 1.5)
    this.studioIdle = 0
  }
  frameGarage(area: GarageArea) {
    if (this.selection) {
      this.selection.area = area
      return
    }
    this.garageView = garageCamera(this.cars[0].model, area, this.width, this.height, this.roomStage?.bounds)
  }
  resetOrbit(view?: 'front' | 'side' | 'rear') {
    if (this.inspection && !view) return this.inspection.reset()
    this.orbit = orbitDefaults()
    if (!this.race && view) {
      this.orbit.azimuth = { front: -Math.PI * 0.83, side: -Math.PI / 2, rear: 0 }[view]
    }
    this.studioIdle = 0
    if (this.race) {
      this.orbit.azimuth = -0.58
      this.orbit.elevation = 0.24
    }
  }

  private driveOrbit(dt: number, settings: Settings) {
    const k = settings.minimalMotion ? 1 : 1 - Math.exp(-15 * dt)
    this.rotation.azimuth += angleDiff(this.rotation.azimuth, this.orbit.azimuth) * k
    this.rotation.elevation = mix(this.rotation.elevation, this.orbit.elevation, k)
    this.rotation.zoom = mix(this.rotation.zoom, this.orbit.zoom, k)
  }

  private studio(view: View, s: Settings, dt: number) {
    const c = this.camera,
      aspect = c.aspect
    const garage = view.mode === 'garage'
    const car = this.cars[0]
    // Turn the model in place. A camera orbit at the portrait viewing distance
    // would pass through the buildings around the showroom.
    const yaw = garage ? 0 : (view.homeYaw ?? 0)
    if (car.root.rotation.y !== yaw) {
      car.root.rotation.y = yaw
      this.road.update(this.cars)
    }
    if (garage && view.cabin && !this.roomStage) {
      if (car.hovering) poseBike(car.frame, 0, true)
      this.inspection ??= new CabinViewer(this.world, car, this.vehicles?.cabin(car.model))
      this.inspection.draw(view.cabin, c, this.output, this.road, dt, s.minimalMotion)
      return
    }
    if (this.inspection) this.closeInspection()
    if (car.hovering) poseBike(car.frame, this.time, s.minimalMotion)
    const vertical = aspect <= 1.08
    this.studioIdle += dt
    const motion = s.minimalMotion ? 0 : 1
    const g = (this.garageBlend = motion ? damp(this.garageBlend, garage ? 1 : 0, 7.5, dt) : garage ? 1 : 0)
    const homeAngle = -0.74 + Math.sin(this.time * 0.161) * 0.031 * motion
    const a = homeAngle + angleDiff(homeAngle, this.rotation.azimuth) * g
    const compact = this.height <= 565 && !vertical
    const frame = this.garageView
    // Allow for the full length broadside and the near bumper head-on.
    const homeDistance =
      (car.hovering ? 0.739 : 1) *
      (vertical ? clamp(10.1 / aspect, 13.5, 30) : Math.max(8, (compact ? 17.8 : 15.6) / aspect))
    const rad = mix(homeDistance, (frame?.distance ?? homeDistance) * this.rotation.zoom, g)
    const aim = frame?.aim ?? 0.76
    const lift = view.homeLift ?? defaultHomeLift
    // Aim lower as the camera rises to keep the near bumper above the car selector.
    const homeAim = 1.137 - Math.max(0, lift) * 0.25
    const y = mix(
      1.47 + lift + 0.11 * Math.sin(this.time * 0.22) * motion,
      aim + Math.sin(this.rotation.elevation) * rad,
      g
    )
    const radius = rad * mix(1, Math.cos(this.rotation.elevation), g)
    c.position.set(Math.sin(a) * radius, y, Math.cos(a) * radius)
    c.lookAt(0, mix(homeAim, aim, g), 0)
    c.fov = showroomFov
    const homeX = vertical ? 0 : compact ? 0.215 : 0.165
    const homeY = vertical ? 0.156 + 0.014 * smooth(0.49, 0.7, aspect) : 0.064 + smooth(1.78, 2.18, aspect) * 0.036
    const shiftX = mix(homeX, frame?.shiftX ?? homeX, g)
    const shiftY = mix(homeY, frame?.shiftY ?? homeY, g)
    c.setViewOffset(this.width, this.height, -this.width * shiftX, this.height * shiftY, this.width, this.height)
  }
  private prepareCars(race: Race, resultTime: number, dt: number, reduced: boolean) {
    const p = race.player,
      t = race.track
    const road = t.at(p.s)
    this.anchor.set(p.x, p.y, p.z)
    this.normal.set(-road.rz * Math.sin(road.pitch), Math.cos(road.pitch), road.rx * Math.sin(road.pitch))
    this.world.uniforms.uHeadlights.value.set(p.x, p.z, Math.sin(p.yaw), -Math.cos(p.yaw))
    this.world.lighting?.mouth(p.s, this.world.uniforms.uMouth.value)
    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i],
        d = race.all[i]
      // The online finish shot follows just the local car. Other drivers
      // may still be racing and must not be simulated in this presentation.
      if (!d || d.track !== t) {
        car.root.visible = false
        car.boost.reset()
        continue
      }
      const online = i !== 0 && d.online
      const longitudinal = online ? t.delta(p.s, d.s) : t.trafficDelta(p.s, d.s)
      const visible = i === 0 || Math.abs(longitudinal) < (this.lowPower ? 185 : 356)
      car.root.visible = visible
      let opacity = 1
      if (online && visible) {
        // The cars can pass through each other. Leave enough room for the
        // chase camera behind the driver as well as the length of the car.
        const side = smooth(0.8, 2.5, Math.abs(p.offset - d.offset))
        const gap = longitudinal < 0 ? smooth(8, 12, -longitudinal) : smooth(2.6, 5.4, longitudinal)
        opacity = Math.max(side, gap) * race.surfaceVisibility(d)
      }
      // The last elimination ends simulation immediately. Let the opponent
      // fade in presentation time and keep the player's car in the shot.
      if (!visible || d.rescueRemaining || d.online?.dnf) car.boost.reset()
      else car.boost.update(d, dt, reduced, !!(race.result || d.finish || d.eliminatedAt))
      car.update(d, race.elapsed + (i === 0 ? 0 : resultTime), opacity)
    }
    if (this.ghost && race.ghost) {
      const delta = (p.x - race.ghost.x) ** 2 + (p.z - race.ghost.z) ** 2
      this.ghost.root.visible = race.ghostActive && delta > 3.4 && delta < 240 * 240
      if (this.ghost.root.visible) this.ghost.update(race.ghost, race.elapsed)
    }
  }

  private follow(race: Race, view: View, s: Settings, dt: number, cam: number) {
    const p = race.player,
      t = race.track,
      c = this.camera
    const road = t.at(p.s)
    c.clearViewOffset()
    const v = clamp(p.speed / 89)
    const active = view.lookBack ? -cam - 1 : cam
    const instant = !this.cameraReady || active !== this.lastCamera || this.lastView !== 'play'
    this.lastCamera = active
    this.cameraReady = true
    const response = instant ? 1 : 1 - Math.exp(-dt * 9.8)
    const slope = t.node(p.s + v * 13).pitch
    const heading = p.heading + angleDiff(p.heading, road.yaw) * 0.18
    this.followYaw += angleDiff(this.followYaw, heading) * response
    this.followPitch = mix(this.followPitch, mix(road.pitch, slope, 0.31), response)
    const { power, ignition } = this.cars[0].boost
    this.lean = damp(this.lean, p.lean, 5.8, dt)
    const zoom = s.minimalMotion ? 0 : power + 0.38 * ignition
    const force = s.shake && !s.minimalMotion ? 1 : 0
    const intro = s.minimalMotion || cam >= 2 || view.lookBack ? 0 : smooth(1.13, 3.29, view.countdown)
    const close = cam >= 2 && !view.lookBack
    const kick = (p.collision * 0.118 + ignition * 0.019 + power * 0.007 + v * v * 0.006) * force
    if (cam === 3) {
      // The eye, steering column and windscreen ride the same suspension.
      // Only the head moves relative to the frame, never the bodywork.
      const car = this.cars[0]
      car.root.visible = view.lookBack
      car.frame.updateWorldMatrix(true, false)
      const [x, y, z] = cabinMounts[p.model].eye
      const seat = cockpitSeats[s.seat]
      const lean = s.minimalMotion ? 0 : clamp(p.lean * 14, -1, 1)
      const pitch = s.minimalMotion ? 0 : p.suspension
      c.position.set(
        x - 0.016 * lean,
        y + seat.y + kick * 0.065 * Math.sin(this.time * 93),
        z + seat.z + 0.32 * pitch
      )
      if (view.lookBack) {
        if (!car.hovering) c.position.x += shoulderCheck.x
        c.position.y += shoulderCheck.y[p.model]
        c.position.z += shoulderCheck.z
      }
      c.position.applyMatrix4(car.frame.matrixWorld)
      c.quaternion.setFromRotationMatrix(car.frame.matrixWorld)
      // A rider keeps their head closer to the horizon than the fairing.
      if (car.hovering) c.rotateZ(-car.frame.rotation.z * (s.minimalMotion ? 1 : 0.69))
      c.fov = seat.fov
      if (view.lookBack) {
        c.rotateY(car.hovering ? -Math.PI : shoulderCheck.yaw)
        c.rotateX(-0.035)
        c.updateProjectionMatrix()
        return
      }
      // Glance into the bend without panning the instruments to follow.
      const path = angleDiff(road.yaw, t.node(p.s + v * 24).yaw)
      const glance =
        s.minimalMotion || p.speed < 8 || Math.cos(road.yaw - p.heading) < 0.68
          ? 0
          : clamp(path * 0.19 + angleDiff(p.yaw, p.heading) * 0.2, -0.06, 0.06)
      this.apex = instant || s.minimalMotion ? glance : damp(this.apex, glance, 8, dt)
      c.rotateY(-this.apex)
      c.rotateX(-0.048)
      const offset = cockpitOffset(p.model, s.seat)
      c.setViewOffset(this.width, this.height, 0, this.height * offset * c.zoom, this.width, this.height)
      return
    }
    const far = cam === 1
    const bike = this.cars[0].hovering
    // Leave the high view, narrow screens and the stationary grid orbit
    // unchanged. A lower chase eye includes more of the road ahead at speed.
    const chase = cam === 0 && !bike && !view.lookBack ? smooth(0.96, 1.28, c.aspect) * (1 - intro) : 0
    const back = view.lookBack ? (bike ? -5.5 : -6.68) : far ? 9.16 : (bike ? 6.12 : 7.22 - 0.18 * chase) - v * 0.24
    const height = view.lookBack ? 2.33 : far ? 4.31 : (bike ? 2.71 : 2.91 - 0.32 * chase) - v * 0.28
    const pan = this.followYaw - 0.69 * intro
    const turnBias = close ? angleDiff(this.followYaw, p.yaw) * 0.63 : angleDiff(this.followYaw, p.heading) * 0.37
    const targetYaw = this.followYaw + turnBias + (view.lookBack ? Math.PI : 0)
    const trn = angleDiff(road.yaw, pan)
    // Clamp the orbit to the inside of the guardrail when recovering from a hit.
    const lateral = clamp(p.offset - Math.sin(trn) * back, -t.half + 0.63, t.half - 0.63)
    const along = -Math.cos(trn) * back
    c.position.set(
      road.x + road.rx * lateral + road.rz * along + kick * Math.sin(this.time * 132),
      road.y + height + along * Math.sin(road.pitch) - intro * 1.434 + kick * Math.cos(this.time * 106),
      road.z + road.rz * lateral - road.rx * along
    )
    if (close) {
      const [y, z] = bonnetMounts[p.model]
      c.position.set(0, y, z)
      this.cars[0].frame.localToWorld(c.position)
      c.position.y += kick * 0.31 * Math.sin(this.time * 93)
    }
    const aim = close ? 27 : far ? 14 : 12.3
    const h = close ? 0.27 : far ? 0.12 : -0.234 + 0.21 * v + (0.28 - 0.08 * v) * chase
    const goal = this.goal.set(
      p.x + Math.sin(targetYaw) * aim,
      p.y + h + aim * Math.sin(this.followPitch) * (view.lookBack ? -1 : 1),
      p.z - Math.cos(targetYaw) * aim
    )
    goal.lerp(this.anchor, intro * 0.988)
    goal.y += 0.73 * intro * 0.988
    c.lookAt(goal)
    c.rotateZ((-0.64 * this.lean + kick * Math.sin(this.time * 124) * 0.088) * force)
    const targetFov =
      (close ? 67 : far ? 57 : 59.5 - 1.5 * chase) + (s.minimalMotion ? 0 : v * 4.4 + zoom * 5.9) - intro * 12
    this.lens = instant ? targetFov : damp(this.lens, targetFov, 10, dt)
    c.fov = this.lens + clamp(1 - c.aspect) * 20
    if (c.aspect < 0.96)
      c.setViewOffset(
        this.width,
        this.height,
        0,
        this.height * 0.092 * (1 - smooth(0.55, 0.96, c.aspect)),
        this.width,
        this.height
      )
  }

  private photo(race: Race, view: View, s: Settings, dt: number) {
    const ending = view.mode === 'result',
      p = race.player
    const cam = this.camera
    cam.clearViewOffset()
    if (ending) this.cinematic += dt
    const rot = ending
      ? -0.68 + Math.sin(this.cinematic * 0.28) * (s.minimalMotion ? 0 : 0.38)
      : this.rotation.azimuth
    const rise = ending ? 0.23 : this.rotation.elevation
    const bike = this.cars[0].hovering
    const dist = (ending ? 7.61 : 7.14 * this.rotation.zoom) * (bike ? 0.8 : 1) * clamp(1.27 / cam.aspect, 1, 3.6)
    const ang = rot - p.yaw
    const radial = Math.cos(rise) * dist
    const dx = Math.sin(ang) * radial,
      dz = Math.cos(ang) * radial
    const tangent = race.track.node(p.s)
    const hint = p.s + dx * tangent.rz - dz * tangent.rx
    const pt = race.track.project(p.x + dx, p.z + dz, hint)
    const road = race.track.at(pt.s, clamp(pt.offset, -race.track.half + 0.71, race.track.half - 0.71))
    const nearGate =
      Math.abs(race.track.delta(pt.s, (Math.round((3 * pt.s) / race.track.length) * race.track.length) / 3)) < 1.91
    let ceiling = nearGate ? 5.82 : race.track.inTunnel(pt.s) ? 6.16 : 18
    if (race.dream && !race.dream.awake) ceiling = Math.min(ceiling, this.road.cameraCeiling(race.lap, pt.s))
    const clearance = Math.hypot(road.x - p.x, road.z - p.z)
    const lift = Math.sqrt(Math.max(0, Math.min(dist, 5.2) ** 2 - clearance ** 2))
    const height = 0.52 + Math.max(lift, Math.sin(rise) * dist)
    const safe = race.dream ? aboveTraffic(race, road, height) : height
    cam.position.set(road.x, road.y + clamp(safe, 0.49, ceiling), road.z)
    cam.lookAt(p.x, p.y + (bike ? 0.91 : 0.68), p.z)
    cam.fov = ending ? 42 : 38
    if (ending) {
      const portrait = 1 - smooth(0.9, 1.32, cam.aspect)
      cam.setViewOffset(
        this.width,
        this.height,
        -this.width * 0.194 * (1 - portrait),
        this.height * 0.235 * portrait,
        this.width,
        this.height
      )
    }
  }

  draw(view: View, settings: Settings, dt: number) {
    if (!this.race && !this.studioReady(view)) return
    this.output.renderer.info.reset()
    const race = this.race
    if (this.rift && race && race.track !== this.circuit?.track) this.crossRift(race)
    const step = view.frozen ? 0 : dt * (view.replay?.rate ?? 1)
    this.driveOrbit(dt, settings)
    this.time += step
    const dream = race?.dream
    const lap = race && dream && !dream.awake ? race.lap : 0
    const metres = race && dream ? (lap ? dreamMetres(race) : mod(race.player.s, race.track.length)) : 0
    const remaining = dream?.rescueRemaining ?? 0
    const fall = fallProgress(remaining)
    const drop = settings.minimalMotion ? 0 : fall * fall
    this.world.uniforms.uBlackout.value = Number(remaining > 0)
    this.world.uniforms.uReduced.value = Number(settings.minimalMotion)
    this.world.uniforms.uPowerSeed.value = race?.powerSeed ?? 0
    // Use the race timeline for short circuits, falling snow and debris.
    // A seek or a photo must show the exact same hazards as the live frame.
    this.world.uniforms.uTime.value = race?.storm
      ? race.elapsed - view.countdown
      : race && (dream || race.rift)
        ? race.elapsed
        : this.time
    this.city.clock.value = settings.minimalMotion ? 0 : (race?.elapsed ?? this.time)
    this.world.uniforms.uWeatherTime.value = this.city.clock.value
    // A portrait window temporarily falls back to chase without overwriting
    // the saved cockpit preference. Turning back to landscape restores it.
    const cam = drivingCamera(settings.camera, this.camera.aspect > 1)
    const inside = view.mode === 'play' && cam === 3
    const roll = view.mode === 'play' && dream && !settings.minimalMotion ? dreamRoll(lap, metres, dream.layout) : 0
    this.camera.zoom = inside ? cockpitZoom(this.camera.aspect) : 1
    if (race) {
      if (dream) this.road.setDream(lap, metres, settings.minimalMotion, this.lowPower, race.elapsed)
      if (race.storm) this.circuit?.updatePower()
      this.prepareCars(race, view.mode === 'result' ? this.cinematic : 0, step, settings.minimalMotion)
      // Only displace the rendered chassis. Recordings and the on-road
      // physics pose stay at the exact edge until the rescue cut.
      if (drop) this.cars[0].drop(drop)
      if (view.replay && view.replay.camera !== 4)
        positionReplayCamera(this.camera, race, view.replay.camera, view.replay.time, settings.minimalMotion)
      else if (view.mode === 'result' || view.mode === 'photo' || view.replay) this.photo(race, view, settings, dt)
      else this.follow(race, view, settings, step, cam)
      if (drop && !inside && (view.mode !== 'play' || cam < 2 || view.lookBack)) {
        this.camera.position.y -= 0.91 * drop
        this.camera.rotateX(-0.13 * drop)
      }
      if (roll) rollDrivingCamera(this.camera, roll, view.lookBack, cam < 2)
      this.cockpit?.update(inside, race, this.cars[0], this.camera, settings.minimalMotion, view.lookBack)
    } else this.studio(view, settings, dt)
    this.lastView = view.mode
    // From the highest switchback the opposite ridgeline is nearly 4 km away.
    this.camera.far = this.world.theme === 4 && !race?.storm ? 4800 : 1650
    this.camera.updateProjectionMatrix()
    if (this.roomStage) {
      this.output.drawStage(this.world, this.roomStage.scene, this.camera, settings.bloom)
      return
    }
    if (race) {
      this.circuit?.update(this.camera.position, race.player.s, this.lowPower, lap, metres, settings.minimalMotion)
      this.rift?.draw(race, this.camera, settings, inside && !view.lookBack)
      this.storm?.update(race, this.camera, this.lowPower, settings.minimalMotion)
      // Directional shadows need the same rotated sun as the current frame.
      this.road.update(this.cars)
      if (dream) {
        // Ground lights and shadows use flat track space. Pose the cars
        // afterwards so mirrors, spray, exhaust and photos all see the bank.
        for (let i = 1; i < this.cars.length; i++)
          if (this.cars[i].root.visible) this.cars[i].poseDreamRival(race.all[i], settings.minimalMotion)
        // Project actual gravity, including for rear-view and orbit cameras.
        this.camera.updateMatrixWorld()
        this.gravity.copy(this.world.uniforms.uGravity.value).transformDirection(this.camera.matrixWorldInverse)
        // Cockpit drops slide in glass coordinates before the rolled projection.
        if (inside && roll) this.gravity.applyAxisAngle(lensAxis, view.lookBack ? roll : -roll)
        if (settings.minimalMotion) this.world.lens.rainAxis.set(0, 0)
        else this.world.lens.rainAxis.set(this.gravity.x, this.gravity.y)
      }
      // Keep full detail for close-ups, including a rival framed in a replay.
      // The same level is used by the main pass and the wet road reflection.
      const range = Math.max(10, (this.output.heightPx * this.camera.projectionMatrix.elements[5]) / 112)
      for (const car of this.cars) if (car.root.visible) car.selectDetail(this.camera.position, range)
      if (this.ghost?.root.visible) this.ghost.selectDetail(this.camera.position, range)
    }
    const isMoving = race && view.mode === 'play' && !settings.minimalMotion && !remaining
    this.effects.update(
      this.cars,
      race,
      this.output.heightPx,
      settings.rain,
      step,
      this.lowPower ? 0.44 : 1,
      settings.minimalMotion,
      inside
    )
    if (inside && race) this.cockpit?.weather(race.elapsed, settings.minimalMotion)
    // Mirror passes need the same tunnel exposure and rain as the main view.
    if (race && inside && !view.lookBack && this.cockpit) {
      this.world.uniforms.uPlane.value.set(
        this.normal.x,
        this.normal.y,
        this.normal.z,
        this.anchor.dot(this.normal)
      )
      this.mirrors ??= new RearMirrors()
      this.cars[0].selectDetail(this.camera.position, 10)
      this.mirrors.draw(
        this.output.renderer,
        this.world,
        this.road,
        this.cars[0],
        this.output.detail,
        step,
        this.cockpit.rightVisible,
        this.cockpit.mirrors
      )
      this.cockpit.setMirrors(this.mirrors.left.texture, this.mirrors.rear.texture, this.mirrors.right.texture)
    } else this.mirrors?.reset()
    // Project the direction of travel, including grade and cockpit offsets.
    // During a drift the nose points across this axis, not along it.
    const forward = isMoving && !view.lookBack && race.player.speed > 0
    if (forward) {
      this.camera.updateMatrixWorld()
      travelVector(this.goal, race.player, this.cars[0].root.quaternion)
        .add(this.camera.position)
        .project(this.camera)
    }
    const lookingAhead = !view.lookBack && (view.mode === 'play' || (view.replay && view.replay.camera <= 1))
    this.output.draw(this.world, this.road, this.camera, this.anchor, this.normal, {
      burst:
        race?.rift && lookingAhead && !settings.minimalMotion
          ? riftBurst(race.rift, race.player.riftStage, race.player.s, race.player.speed)
          : undefined,
      focus: forward ? this.goal : undefined,
      travel: forward ? this.cars[0].boost.travel : 0,
      ignition: forward ? this.cars[0].boost.ignition : 0,
      speed: isMoving ? clamp(race.player.speed / 89) : 0,
      // The peripheral light lingers with the air as the jets cut out.
      boost: isMoving ? mix(this.cars[0].boost.power, this.cars[0].boost.barrier.y, 0.56) : 0,
      boostTint: this.cars[0]?.boostTint,
      hit: isMoving ? race.player.collision : 0,
      blur: settings.blur ? 0.79 : 0,
      bloom: settings.bloom ? 1 : 0,
      fade:
        dream && race
          ? (settings.minimalMotion ? 0.56 : 1) *
            Math.max(smooth(0, 0.81, fall), 1 - smooth(0, 0.15, race.elapsed - dream.lastRescueAt))
          : 0,
    })
    if (view.mode === 'play' && view.countdown === 0 && step > 0) this.output.meter(step, settings.frameLimit)
  }

  snapshot(settings: Settings, view?: View['replay'], countdown = 0) {
    this.draw(
      { mode: view ? 'replay' : 'photo', frozen: true, countdown, lookBack: false, replay: view },
      settings,
      0
    )
    return this.canvas.toDataURL('image/png')
  }

  dispose() {
    this.clear()
    this.city.dispose()
    this.effects.dispose()
    this.world.free()
    this.output.dispose()
    clearDecals()
    disposeModels()
  }
}
