import { PerspectiveCamera, Vector3 } from 'three'
import { angleDiff, clamp, damp, mix, smooth } from '../game/math'
import { type PaintJob } from '../game/catalog'
import type { Profile, Settings } from '../game/profile'
import type { Race } from '../game/race'
import { City } from './architecture'
import { disposeModels } from './body'
import { Circuit } from './circuit'
import { EffectsSystem } from './effects'
import { Pipeline } from './pipeline'
import { positionReplayCamera } from './replayCamera'
import { Road } from './road'
import { buildShowroom } from './showroom'
import { clearDecals, loadBillboards } from './textures'
import { CarModel, World } from './world'

export interface View {
  mode: 'home' | 'garage' | 'play' | 'photo' | 'result' | 'replay'
  countdown: number
  lookBack: boolean
  frozen: boolean
  replay?: { camera: number; time: number; rate: number }
}
export type Orbit = { azimuth: number; elevation: number; zoom: number }
export const orbitDefaults = (): Orbit => ({ azimuth: -0.745, elevation: 0.18, zoom: 1 })

const rivalFinishes: PaintJob[] = [
  { paint: 2, glow: 3, decals: 1, wheels: 1 },
  { paint: 1, glow: 4, decals: 2, wheels: 3 },
  { paint: 4, glow: 2, decals: 2, wheels: 1 },
  { paint: 6, glow: 1, decals: 0, wheels: 2 },
  { paint: 5, glow: 3, decals: 1, wheels: 3 },
]

/** The renderer owns all GPU resources. The race stays independent of the
 * draw loop, so pausing, taking a photo or changing graphics can't move a car. */
export class GameRenderer {
  readonly camera = new PerspectiveCamera(33, 1, 0.074, 1650)
  readonly output: Pipeline
  private city: City
  private circuit?: Circuit
  private effects: EffectsSystem
  private road!: Road
  private cars: CarModel[] = []
  private ghost?: CarModel
  private anchor = new Vector3()
  private normal = new Vector3(0, 1, 0)
  private time = 0
  private boost = 0
  private followYaw = 0
  private followPitch = 0
  private garageBlend = 0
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

  static async create(canvas: HTMLCanvasElement, profile: Profile) {
    const ads = await loadBillboards()
    const renderer = new GameRenderer(canvas, new World(ads))
    renderer.resize(profile.settings)
    renderer.showStudio(profile)
    return renderer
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
    this.lowPower = s.quality === 'low'
  }

  private clear() {
    this.circuit?.dispose()
    this.circuit = undefined
    this.city.clear()
    this.road?.dispose()
    for (const car of this.cars) car.dispose()
    this.cars = []
    this.ghost?.dispose()
    this.ghost = undefined
    this.effects.reset()
    this.boost = this.lean = this.lens = this.cinematic = this.studioIdle = 0
    this.cameraReady = false
    this.output.resetMeter()
  }

  showStudio(profile: Profile) {
    this.clear()
    this.race = null
    this.garageBlend = 0
    this.world.setWeather(0, true)
    this.anchor.set(0, 0, 0)
    this.normal.set(0, 1, 0)
    this.world.uniforms.uStreet.value = 0
    buildShowroom(this.city)
    this.road = new Road(this.world)
    this.showCar(profile)
    this.world.captureCity(this.output.renderer, new Vector3(0, 1, 0))
  }

  showCar(profile: Profile) {
    if (this.race) return
    const model = profile.car,
      job = profile.garage[model]
    if (this.cars[0]?.model !== model) {
      this.cars[0]?.dispose()
      this.cars[0] = new CarModel(this.world, model, job)
    }
    this.cars[0].setPaint(job)
    this.road.update(this.cars, [])
  }

  async loadRace(race: Race, job: PaintJob, report: (n: number) => Promise<void>) {
    const restart = this.race?.track === race.track
    if (!restart) {
      this.clear()
      this.world.setWeather(race.track.index)
      this.road = new Road(this.world, race.track)
      this.circuit = new Circuit(this.city, race.track)
      await this.circuit.build(report)
      this.world.captureCity(this.output.renderer, new Vector3(0, 1, 0))
    } else {
      this.effects.reset()
      for (const car of this.cars) car.dispose()
      this.cars.length = 0
      this.ghost?.dispose()
      this.ghost = undefined
      this.world.uniforms.uTunnel.value = 0
      this.boost = this.lean = this.lens = this.cinematic = 0
    }
    this.race = race
    this.cameraReady = false
    for (const [i, d] of race.all.entries()) {
      const finish = i === 0 ? job : rivalFinishes[i - 1]
      this.cars.push(new CarModel(this.world, d.model, finish))
    }
    if (race.ghost)
      this.ghost = new CarModel(this.world, race.ghost.model, { paint: 0, glow: 0, decals: 0, wheels: 1 }, true)
    this.road.update(this.cars, [])
  }

  impact(k: number) {
    this.effects.impact(k)
  }
  resetCamera() {
    this.cameraReady = false
  }

  // The tape and the live race share one circuit and the same car models.
  // Reset temporal effects on discontinuities without rebuilding the city.
  setRaceView(race: Race) {
    this.race = race
    this.effects.reset()
    this.cameraReady = false
    if (this.ghost) this.ghost.root.visible = false
    this.world.uniforms.uTunnel.value = Number(race.track.inTunnel(race.player.s))
  }

  orbitBy(dx: number, dy: number, zoom = 0) {
    this.orbit.azimuth += dx
    this.orbit.elevation = clamp(
      this.orbit.elevation + dy,
      0.053,
      this.race?.track.inTunnel(this.race.player.s) ? 0.59 : 1.23
    )
    this.orbit.zoom = clamp(this.orbit.zoom + zoom, 0.69, 1.5)
    this.studioIdle = 0
  }
  resetOrbit() {
    this.orbit = orbitDefaults()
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
    const vertical = aspect <= 1.08
    this.studioIdle += dt
    const motion = s.minimalMotion ? 0 : 1
    const g = (this.garageBlend = motion ? damp(this.garageBlend, garage ? 1 : 0, 7.5, dt) : garage ? 1 : 0)
    const homeAngle = -0.74 + Math.sin(this.time * 0.161) * 0.031 * motion
    const a = homeAngle + angleDiff(homeAngle, this.rotation.azimuth) * g
    const fov = 33
    const distance = clamp(14.05 / aspect, 7.2, 14.4)
    const t = vertical ? 1 : 0
    const garageDistance = vertical ? Math.min(30, 11.4 / aspect) : clamp(14.9 / aspect, 7.56, 14.4)
    const rad = mix(vertical ? Math.min(30, 11.24 / aspect) : distance, garageDistance * this.rotation.zoom, g)
    const y = mix(
      1.47 + 0.11 * Math.sin(this.time * 0.22) * motion,
      0.71 + Math.sin(this.rotation.elevation) * rad,
      g
    )
    const radius = rad * mix(1, Math.cos(this.rotation.elevation), g)
    c.position.set(Math.sin(a) * radius, y, Math.cos(a) * radius)
    c.lookAt(0, mix(1.137, 0.76, g), 0)
    c.fov = fov
    const shiftX = mix(0.124, 0.139, g) * (1 - t)
    const shiftY = vertical ? mix(0.151, 0.252, g) : smooth(1.82, 2.18, aspect) * mix(0.044, 0.025, g)
    c.setViewOffset(this.width, this.height, -this.width * shiftX, this.height * shiftY, this.width, this.height)
  }
  private prepareCars(race: Race) {
    const p = race.player,
      t = race.track
    const road = t.at(p.s)
    this.anchor.set(p.x, p.y, p.z)
    this.normal.set(-road.rz * Math.sin(road.pitch), Math.cos(road.pitch), road.rx * Math.sin(road.pitch))
    this.world.uniforms.uStreet.value = p.s
    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i],
        d = race.all[i]
      const visible = i === 0 || Math.abs(t.delta(p.s, d.s)) < (this.lowPower ? 185 : 356)
      car.root.visible = visible
      car.update(d)
    }
    if (this.ghost && race.ghost) {
      const delta = (p.x - race.ghost.x) ** 2 + (p.z - race.ghost.z) ** 2
      this.ghost.root.visible = race.ghostActive && delta > 3.4 && delta < 240 * 240
      if (this.ghost.root.visible) this.ghost.update(race.ghost)
    }
    this.road.update(
      this.cars,
      race.all.map(d => (d.boosting || d.padBoost > 0 ? 1 : 0))
    )
  }

  private follow(race: Race, view: View, s: Settings, dt: number) {
    const p = race.player,
      t = race.track,
      c = this.camera
    const road = t.at(p.s),
      cam = s.camera
    c.clearViewOffset()
    const v = clamp(p.speed / 89)
    const instant = !this.cameraReady || cam !== this.lastCamera || this.lastView !== 'play'
    const response = instant ? 1 : 1 - Math.exp(-dt * 9.8)
    const slope = t.node(p.s + v * 13).pitch
    const heading = p.heading + angleDiff(p.heading, road.yaw) * 0.18
    this.followYaw += angleDiff(this.followYaw, heading) * response
    this.followPitch = mix(this.followPitch, mix(road.pitch, slope, 0.31), response)
    this.boost = damp(this.boost, p.boosting ? 1 : clamp(p.padBoost * 1.39) * 0.79, 7, dt)
    this.lean = damp(this.lean, p.lean, 5.8, dt)
    const zoom = s.minimalMotion ? 0 : this.boost
    const force = s.shake && !s.minimalMotion ? 1 : 0
    const intro = s.minimalMotion || cam === 2 || view.lookBack ? 0 : smooth(1.13, 3.29, view.countdown)
    const close = cam === 2 && !view.lookBack
    const far = cam === 1
    const back = view.lookBack ? -6.68 : far ? 9.16 : 7.22 - v * 0.24
    const height = view.lookBack ? 2.33 : far ? 4.31 : 2.91 - v * 0.28
    const pan = this.followYaw - 0.69 * intro
    const turnBias = close ? angleDiff(this.followYaw, p.yaw) * 0.63 : angleDiff(this.followYaw, p.heading) * 0.37
    const targetYaw = this.followYaw + turnBias + (view.lookBack ? Math.PI : 0)
    const trn = angleDiff(road.yaw, pan)
    // Clamp the orbit to the inside of the guardrail when recovering from a hit.
    const lateral = clamp(p.offset - Math.sin(trn) * back, -t.half + 0.63, t.half - 0.63)
    const along = -Math.cos(trn) * back
    const kick = (p.collision * 0.118 + this.boost * 0.019 + v * v * 0.008) * force
    c.position.set(
      road.x + road.rx * lateral + road.rz * along + kick * Math.sin(this.time * 132),
      road.y + height + along * Math.sin(road.pitch) - intro * 1.434 + kick * Math.cos(this.time * 106),
      road.z + road.rz * lateral - road.rx * along
    )
    if (close) {
      // Mount the lens at the base of the windshield. Body roll, bonnet
      // reflections and vinyl are shared with the exterior cameras.
      const mount = this.cars[0].frame
      c.position.set(0, p.model === 1 ? 1.191 : 1.31, p.model === 1 ? -1.01 : -0.811)
      mount.localToWorld(c.position)
      c.position.y += kick * 0.31 * Math.sin(this.time * 93)
    }
    const aim = close ? 27 : far ? 14 : 12.3
    const h = close ? 0.27 : far ? 0.12 : -0.234 + 0.21 * v
    const goal = new Vector3(
      p.x + Math.sin(targetYaw) * aim,
      p.y + h + aim * Math.sin(this.followPitch) * (view.lookBack ? -1 : 1),
      p.z - Math.cos(targetYaw) * aim
    )
    goal.lerp(new Vector3(p.x, p.y + 0.73, p.z), intro * 0.988)
    c.lookAt(goal)
    c.rotateZ((-0.64 * this.lean + kick * Math.sin(this.time * 124) * 0.088) * force)
    const targetFov = (close ? 67 : far ? 57 : 59.5) + (s.minimalMotion ? 0 : v * 4.4 + zoom * 5.9) - intro * 12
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
    this.lastCamera = cam
    this.cameraReady = true
    this.cars[0].root.visible = true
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
    const dist = (ending ? 7.61 : 7.14 * this.rotation.zoom) * clamp(1.27 / cam.aspect, 1, 3.6)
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
    const ceiling = nearGate ? 5.82 : race.track.inTunnel(pt.s) ? 6.16 : 18
    const clearance = Math.hypot(road.x - p.x, road.z - p.z)
    const lift = Math.sqrt(Math.max(0, Math.min(dist, 5.2) ** 2 - clearance ** 2))
    cam.position.set(road.x, road.y + clamp(0.52 + Math.max(lift, Math.sin(rise) * dist), 0.49, ceiling), road.z)
    cam.lookAt(p.x, p.y + 0.68, p.z)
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
    const race = this.race
    const step = view.frozen ? 0 : dt * (view.replay?.rate ?? 1)
    this.driveOrbit(dt, settings)
    this.time += step
    this.world.uniforms.uTime.value = this.time
    if (race) {
      this.prepareCars(race)
      const t = race.track.inTunnel(race.player.s) ? 1 : 0
      const a = this.world.uniforms.uTunnel
      a.value = damp(a.value, t, 7.74, step)
      if (view.replay && view.replay.camera !== 4)
        positionReplayCamera(this.camera, race, view.replay.camera, view.replay.time)
      else if (view.mode === 'result' || view.mode === 'photo' || view.replay) this.photo(race, view, settings, dt)
      else this.follow(race, view, settings, step)
    } else this.studio(view, settings, dt)
    this.lastView = view.mode
    this.camera.updateProjectionMatrix()
    const isMoving = race && view.mode === 'play' && !settings.minimalMotion
    this.effects.update(
      this.cars,
      race,
      this.output.heightPx,
      settings.rain && !settings.minimalMotion,
      step,
      this.lowPower ? 0.44 : 1
    )
    this.output.draw(this.world, this.road, this.camera, this.anchor, this.normal, {
      speed: isMoving ? clamp(race.player.speed / 89) : 0,
      boost: isMoving ? this.boost : 0,
      hit: isMoving ? race.player.collision : 0,
      blur: settings.blur ? 0.79 : 0,
      bloom: settings.bloom ? 1 : 0,
    })
    if (view.mode === 'play' && view.countdown === 0 && step > 0 && !view.frozen) this.output.meter(step)
  }

  snapshot(settings: Settings, view?: View['replay']) {
    this.draw(
      { mode: view ? 'replay' : 'photo', frozen: true, countdown: 0, lookBack: false, replay: view },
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
