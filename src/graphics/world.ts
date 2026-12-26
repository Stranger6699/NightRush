import {
  BackSide,
  type Camera,
  Color,
  CubeCamera,
  type CubeTexture,
  type DataTexture,
  DoubleSide,
  Group,
  HalfFloatType,
  LinearMipmapLinearFilter,
  Matrix3,
  Matrix4,
  Mesh,
  Quaternion,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Texture,
  Uniform,
  Vector2,
  Vector3,
  Vector4,
  WebGLCubeRenderTarget,
  UnsignedByteType,
  type WebGLRenderer,
} from 'three'
import { courses, cars, glows, isHoverBike, paints, stockPaint, type PaintJob } from '../game/catalog'
import type { Vehicle } from '../game/vehicle'
import { smooth } from '../game/math'
import { airProfile, carGeometry, emitters, rearViewGeometry } from './body'
import { poseBike } from './bikePose'
import { BoostEnvelope, boostTints } from './boost'
import { jetMount, windSlope } from './vehicleAir'
import { profiles } from '../showroom/models/chassis'
import { fallProgress, rivalBank } from './dreamFrame'
import type { RouteLighting } from './routeLighting'
import { roadLamps } from './roadSurface'
import { courseLight, Sunlight } from './sunlight'
import { asphaltMap, carDecals, lightMap, type WorldTextures } from './textures'
import meshVert from './shaders/mesh.vert?raw'
import dreamRibbon from './shaders/dreamRibbon.glsl?raw'
import atmosphere from './shaders/atmosphere.glsl?raw'
import auroraBeam from './shaders/auroraBeam.glsl?raw'
import carFinish from '../showroom/carFinish.glsl?raw'
import carFrag from './shaders/car.frag?raw'
import skyFrag from './shaders/sky.frag?raw'

const vert = dreamRibbon + '\n' + meshVert
const carSurface = carFinish + '\n' + carFrag
export const srgb = (color: string | number) => new Color(color).convertLinearToSRGB()
const u = <T>(value: T) => new Uniform(value)
export const wheelColors = ['#56576b', '#c9d1db', '#bd8853', '#272737']

function shared(noise = asphaltMap()) {
  // A rival's own tyre contact plane can differ from the player's beam
  // plane as the two vehicles cross a summit or approach a steep bend.
  const roadPlane = u(new Vector4(0, 1, 0, 0))
  return {
    uTime: u(0),
    uWeatherTime: u(0),
    uStudio: u(1),
    uTheme: u(0),
    uReflection: u(0),
    uTunnel: u(0),
    uMouth: u(new Vector4()),
    uReduced: u(0),
    uCityFrame: u(new Matrix3()),
    uCityShift: u(new Vector3()),
    uGravity: u(new Vector3(0, -1, 0)),
    uDreamRoad: u(new Vector4()),
    uDreamRoof: u(0),
    uBlackout: u(0),
    uDanger: u(0),
    uPowerSeed: u(0),
    uVoltage: u<DataTexture | null>(null),
    uStorm: u(0),
    uIcePatch: u(new Vector3()),
    uLampColor: u(new Color()),
    uHeadlights: u(new Vector4()),
    uBeamMount: u(new Vector3()),
    uBeamPlane: roadPlane,
    uGlassCity: u<CubeTexture | null>(null),
    uCurb: u<Texture | null>(null),
    uPlane: roadPlane,
    uSky: u(new Color()),
    uHorizon: u(new Color()),
    uFog: u(new Color()),
    uPrimary: u(new Color()),
    uSecondary: u(new Color()),
    uSun: u(new Vector3()),
    uSceneSun: u(new Vector3()),
    uNoise: u(noise),
  }
}

export class World {
  scene = new Scene()
  private readonly horizon = new Scene()
  private backdrop?: Group
  private backdropWater?: Mesh
  city = new Group()
  road = new Group()
  fleet = new Group()
  fx = new Group()
  readonly sunlight = new Sunlight()
  readonly uniforms: ReturnType<typeof shared> & Sunlight['uniforms']
  readonly water = {
    uSea: u<Texture | null>(null),
    uSeaVP: u(new Matrix4()),
    uSeaActive: u(0),
    uFoam: u<DataTexture | null>(null),
    uFoamBounds: u(new Vector4()),
  }
  readonly lens = {
    drops: 0,
    riftGlow: 0,
    travel: 0,
    mist: 0,
    exposure: 1,
    cockpit: false,
    rainAxis: new Vector2(),
    wipers: new Vector3(),
    glassToClip: new Matrix4(),
    pane: null as DataTexture | null,
    glass: new Vector4(),
    spindles: [new Vector4(), new Vector4()],
  }
  private readonly sky
  private readonly strips: Texture
  private capture = new WebGLCubeRenderTarget(256, {
    type: HalfFloatType,
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
  })
  private probe = new CubeCamera(0.3, 1600, this.capture)
  readonly probes = [this.capture]
  lighting?: RouteLighting
  readonly carLights
  theme = 0
  // Sibling circuits share the static atlases. Lighting, weather, probes and
  // their uniforms belong to each scene, including when seen through a rift.
  constructor(
    readonly textures: WorldTextures,
    private readonly source?: World
  ) {
    this.uniforms = { ...shared(source?.uniforms.uNoise.value), ...this.sunlight.uniforms }
    this.sky = new Mesh(
      new SphereGeometry(1, 32, 16),
      new ShaderMaterial({
        uniforms: { ...this.uniforms, uClouds: u(textures.clouds) },
        side: BackSide,
        depthWrite: false,
        vertexShader: `varying vec3 vDirection;
        void main(){
          vDirection=position;
          gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;
        }`,
        fragmentShader: atmosphere + skyFrag,
      })
    )
    this.strips = source?.strips ?? lightMap()
    this.strips.wrapS = RepeatWrapping
    this.carLights = { uCity: u<CubeTexture>(this.capture.texture), uSoftbox: u(this.strips) }
    this.sky.frustumCulled = false
    // Only shade open sky after the opaque streets and bridge deck fill depth.
    this.sky.renderOrder = 4
    this.scene.add(this.sky, this.city, this.road, this.fleet, this.fx)
    this.setWeather(0, true)
  }
  // In the rotating city the ocean and buildings share one rigid horizon.
  // Keep them in their own depth buffer so the inside of a hairpin cannot
  // vanish behind a vertical sea. The static circuit uses one pass as usual.
  setBackdrop(group?: Group, water?: Mesh) {
    if (this.backdrop === group) return
    if (this.backdrop) this.city.add(this.backdrop)
    if (this.backdropWater) this.road.add(this.backdropWater)
    this.backdrop = group
    this.backdropWater = group ? water : undefined
    if (group) {
      this.horizon.add(this.sky, group)
      if (water) group.add(water)
    } else this.scene.add(this.sky)
  }
  render(renderer: WebGLRenderer, camera: Camera) {
    if (!this.backdrop) return renderer.render(this.scene, camera)
    const autoClear = renderer.autoClear
    const water = this.backdropWater
    const visible = water?.visible
    // Planar reflection passes must never sample their own water target.
    if (water && !this.road.visible) water.visible = false
    try {
      renderer.render(this.horizon, camera)
      renderer.clearDepth()
      renderer.autoClear = false
      renderer.render(this.scene, camera)
    } finally {
      renderer.autoClear = autoClear
      if (water) water.visible = !!visible
    }
  }
  setWeather(id: number, studio = false, danger = false) {
    const t = courses[id]
    const storm = danger && !studio && t.id === 'aurora'
    this.theme = id
    const a = this.uniforms
    a.uTheme.value = id
    a.uStudio.value = studio ? 1 : 0
    a.uTunnel.value = 0
    a.uMouth.value.set(0, 0, 0, 0)
    a.uWeatherTime.value = 0
    a.uCityFrame.value.identity()
    a.uCityShift.value.set(0, 0, 0)
    a.uGravity.value.set(0, -1, 0)
    a.uDreamRoad.value.set(0, 0, 0, 0)
    a.uDreamRoof.value = a.uBlackout.value = 0
    a.uDanger.value = Number(storm)
    a.uPowerSeed.value = a.uStorm.value = 0
    a.uIcePatch.value.set(0, 0, 0)
    this.lens.rainAxis.set(0, 0)
    a.uHeadlights.value.set(0, 0, 0, 0)
    a.uBeamMount.value.fromArray(emitters[0].front)
    a.uLampColor.value = srgb(roadLamps[id].color)
    a.uPlane.value.set(0, 1, 0, 0)
    a.uSky.value = srgb(storm ? '#020719' : studio ? '#090e34' : t.sky)
    a.uHorizon.value = srgb(storm ? '#102137' : studio ? '#634480' : t.horizon)
    a.uFog.value = srgb(storm ? '#0a182a' : studio ? '#413565' : t.fog)
    a.uPrimary.value = srgb(t.accent)
    a.uSecondary.value = srgb(t.secondary)
    courseLight(id, a.uSun.value)
    a.uSceneSun.value.copy(a.uSun.value)
  }
  captureCity(renderer: WebGLRenderer, route?: RouteLighting) {
    for (const target of this.probes.splice(1)) target.dispose()
    if (!renderer.extensions.has('EXT_color_buffer_float')) this.capture.texture.type = UnsignedByteType
    const track = route?.track
    this.lighting = route
    const sources = route?.layout.sources ?? [0]
    const { uTunnel, uGlassCity } = this.uniforms
    const previousCover = uTunnel.value
    const visible = [this.road.visible, this.fleet.visible, this.fx.visible]
    this.road.visible = this.fleet.visible = this.fx.visible = false
    uGlassCity.value = null
    try {
      for (const s of sources) {
        const p = track?.at(s)
        uTunnel.value = Number(track?.inTunnel(s) ?? false)
        let probe = this.probe
        if (s !== 0) {
          const target = new WebGLCubeRenderTarget(route?.low ? 64 : 96, {
            type: this.capture.texture.type,
            generateMipmaps: true,
            minFilter: LinearMipmapLinearFilter,
          })
          this.probes.push(target)
          probe = new CubeCamera(0.3, uTunnel.value ? 180 : 650, target)
        }
        if (p) probe.position.set(p.x, p.y + 1, p.z)
        else probe.position.set(0, 1, 0)
        probe.update(renderer, this.scene)
      }
    } finally {
      uGlassCity.value = this.capture.texture
      uTunnel.value = previousCover
      this.road.visible = visible[0]
      this.fleet.visible = visible[1]
      this.fx.visible = visible[2]
    }
  }
  clearLighting() {
    this.water.uSea.value = null
    this.water.uSeaActive.value = 0
    this.water.uFoam.value?.dispose()
    this.water.uFoam.value = null
    this.sunlight.clear()
    this.lighting = undefined
    for (const target of this.probes.splice(1)) target.dispose()
  }
  free() {
    this.clearLighting()
    this.capture.dispose()
    this.sky.geometry.dispose()
    this.sky.material.dispose()
    if (this.source) return
    this.strips.dispose()
    this.uniforms.uNoise.value.dispose()
    for (const texture of Object.values(this.textures)) texture.dispose()
  }
}
export function createMaterial(world: World, frag: string, uniforms: Record<string, Uniform> = {}) {
  return new ShaderMaterial({
    vertexShader: vert,
    fragmentShader: atmosphere + auroraBeam + frag,
    side: DoubleSide,
    uniforms: { ...world.uniforms, ...uniforms },
  })
}

const bank = new Quaternion()
const shift = new Vector3()
const point = new Vector3()

export class CarModel {
  root = new Group()
  frame = new Group()
  wheels: Mesh[] = []
  paintJob: PaintJob
  material: ShaderMaterial
  private glazing: ShaderMaterial
  private glass: Mesh
  private distant = false
  readonly hovering: boolean
  readonly air: ReturnType<typeof airProfile>
  readonly wind: Vector4
  readonly exhaust: Vector4
  readonly leftJet = new Vector4()
  readonly rightJet = new Vector4()
  private readonly blend = new Vector4()
  private readonly lamps = Array.from({ length: 4 }, () => new Vector4())
  private readonly flatPose?: Matrix4
  body: Mesh
  constructor(
    public world: World,
    readonly model: number,
    job?: PaintJob,
    role?: 'player' | 'ghost' | 'dreamRival',
    readonly boost = new BoostEnvelope()
  ) {
    const ghost = role === 'ghost'
    this.hovering = isHoverBike(model)
    const { exhaustX, exhaustY, exhaustZ } = emitters[model]
    this.exhaust = new Vector4(exhaustX, exhaustY, exhaustZ, 0)
    const profile = profiles[model]
    const g = carGeometry(model)
    this.air = airProfile(model)
    this.wind = new Vector4(this.air.length, this.air.width, 0, 0)
    this.paintJob = job ?? stockPaint(cars[model])
    this.material = createMaterial(world, carSurface, {
      uDesign: u(carDecals(model)),
      uModel: u(model),
      uBrake: u(0),
      uReverse: u(0),
      uGhost: u(ghost ? 1 : 0),
      uPlayer: u(Number(role === 'player')),
      uBodyFade: u(1),
      uBlackout: u(0),
      uDriverView: u(0),
      uWheelPhase: u(new Vector4(1, 0, profile.radius, profile.radius - profile.hubHeight)),
      uDamage: u(new Vector2()),
      uDecals: u(0),
      uPaint: u(new Color()),
      uWheels: u(new Color()),
      uFrontLamp: u(new Vector3().fromArray(emitters[model].front)),
      uRearLamp: u(new Vector3().fromArray(emitters[model].rear)),
      uGlow: u(new Color()),
      uThrust: u(0),
      uBoostTint: u(this.boostTint),
      uBarrier: u(this.boost.barrier),
      uExhaust: u(this.exhaust),
      uSweep: u(this.boost.front),
      uSoftbox: world.carLights.uSoftbox,
      uCity: u(world.carLights.uCity.value),
      uCityNext: u(world.carLights.uCity.value),
      uLocalLight: u(this.blend),
      uFixtures: u(this.lamps),
      uPlane: u(new Vector4(0, 1, 0, 0)),
    })
    this.material.defines.CAR = 1
    if (role === 'dreamRival') {
      this.flatPose = new Matrix4()
      this.material.defines.DREAM_RIVAL = 1
      this.material.uniforms.uToRoad = u(new Matrix4())
    }
    this.setPaint(this.paintJob)
    if (ghost) {
      this.material.transparent = true
      this.material.depthWrite = false
      this.material.forceSinglePass = true
    }
    this.body = new Mesh(g.body, this.material)
    this.glazing = new ShaderMaterial({
      vertexShader: this.material.vertexShader,
      fragmentShader: this.material.fragmentShader,
      defines: this.material.defines,
      uniforms: this.material.uniforms,
      side: DoubleSide,
      transparent: true,
      depthWrite: !ghost,
      forceSinglePass: true,
    })
    this.glass = new Mesh(g.glass, this.glazing)
    this.frame.add(this.body, this.glass)
    this.root.add(this.frame)
    if (g.wheel)
      for (const z of [profile.frontAxle, profile.rearAxle])
        for (const d of [-1, 1]) {
          const wheel = new Mesh(z > 0 && g.rearWheel ? g.rearWheel : g.wheel, this.material)
          wheel.position.set(d * profile.trackHalf, profile.hubHeight, z)
          wheel.scale.x = d
          wheel.rotation.order = 'YXZ'
          this.wheels.push(wheel)
          this.root.add(wheel)
        }
    world.fleet.add(this.root)
  }
  setDriverView(active: boolean, rear: boolean) {
    const driverView = this.material.uniforms.uDriverView
    const shoulder = active && rear
    if ((driverView.value === 2) !== shoulder)
      this.body.geometry = shoulder ? rearViewGeometry(this.model) : carGeometry(this.model, this.distant).body
    driverView.value = active ? (rear ? 2 : 1) : 0
    // Transparent rear glass must let rain and spray beyond the hatch
    // render. Restore the car's usual depth policy on all other cameras.
    this.glazing.depthWrite = !(active && rear) && this.material.depthWrite
  }
  // Hysteresis avoids flicker when opponents are travelling side by side.
  selectDetail(eye: Vector3, range: number) {
    const limit = range * (this.distant ? 0.92 : 1.08)
    const distant = this.root.position.distanceToSquared(eye) > limit * limit
    if (distant === this.distant) return
    this.distant = distant
    const g = carGeometry(this.model, distant)
    this.body.geometry = this.material.uniforms.uDriverView.value === 2 ? rearViewGeometry(this.model) : g.body
    this.glass.geometry = g.glass
    if (g.wheel)
      for (const wheel of this.wheels) wheel.geometry = wheel.position.z > 0 && g.rearWheel ? g.rearWheel : g.wheel
  }
  setPaint(job: PaintJob) {
    this.paintJob = job
    const mat = this.material.uniforms
    mat.uPaint.value = srgb(paints[job.paint].hex)
    mat.uBoostTint.value = this.boostTint
    mat.uWheels.value = srgb(wheelColors[job.wheels])
    mat.uGlow.value = srgb(job.glow ? glows[job.glow].hex : '#185c78')
    mat.uDecals.value = job.decals
  }
  get boostTint() {
    return boostTints[this.paintJob.paint]
  }
  get visibility() {
    return this.material.uniforms.uBodyFade.value as number
  }
  // Puddles and tyre marks live in the road's unfolded coordinates. Marks
  // are then twisted once, by the same vertex shader as the road.
  get footprint() {
    return this.flatPose ?? this.root.matrixWorld
  }
  update(driver: Vehicle, elapsed = 0, opacity = 1) {
    this.exhaust.w = this.boost.light
    this.wind.z = windSlope(driver.slip)
    this.wind.w = this.boost.light
    this.material.uniforms.uSweep.value = this.boost.front
    this.root.position.set(driver.x, driver.y + 0.003, driver.z)
    this.root.rotation.set(driver.pitch, -driver.yaw, 0, 'YXZ')
    if (this.root.visible && this.world.lighting) {
      const mat = this.material.uniforms
      const mix = this.world.lighting.sample(driver.s, this.lamps, this.blend)
      mat.uCity.value = this.world.probes[mix.x].texture
      mat.uCityNext.value = this.world.probes[mix.y].texture
      // Opponents on a crest have their own ground plane for tyre contact.
      const grade = Math.sin(driver.pitch)
      const nx = -Math.sin(driver.yaw) * grade,
        ny = Math.cos(driver.pitch),
        nz = Math.cos(driver.yaw) * grade
      mat.uPlane.value.set(nx, ny, nz, nx * driver.x + ny * driver.y + nz * driver.z)
    }
    // Limit the visual suspension travel of the lowered bodies. Wheel
    // contact points, handling and the recorded physics remain unchanged.
    if (this.hovering) {
      poseBike(this.frame, elapsed, !!this.world.uniforms.uReduced.value, driver)
      this.material.uniforms.uThrust.value = driver.powered ? 1 : 0.31 * driver.throttle
    } else {
      this.frame.rotation.z = 0.041 * Math.tanh(driver.lean / 0.053)
      this.frame.rotation.x = 0.6 * driver.suspension
    }
    if (this.boost.light) {
      jetMount(this.leftJet, point, this.frame, this.exhaust, driver, -1)
      jetMount(this.rightJet, point, this.frame, this.exhaust, driver, 1)
    }
    this.material.uniforms.uBrake.value = driver.brake
    // Remote poses carry signed speed, but only the local car owns a gearbox.
    this.material.uniforms.uReverse.value = Number(driver.speed < -0.4)
    this.material.uniforms.uBlackout.value = Number(driver.rescueRemaining > 0)
    // Replays and network snapshots store rotation at the original tooling
    // radius. Recover distance travelled before turning the installed tyre.
    const { radius, tireRadius } = profiles[this.model]
    const spin = radius ? driver.spin * (tireRadius / radius) : 0
    const phase = this.material.uniforms.uWheelPhase.value
    phase.x = Math.cos(spin)
    phase.y = Math.sin(spin)
    this.material.uniforms.uDamage.value.set(driver.damageLeft, driver.damageRight)
    const visibility = driver.eliminatedAt ? 1 - smooth(0, 0.72, elapsed - driver.eliminatedAt) : opacity
    this.material.uniforms.uBodyFade.value = visibility
    if (!visibility) this.root.visible = false
    this.wheels.forEach((w, i) => {
      w.rotation.x = -spin
      w.rotation.y = i < 2 ? -driver.steering * 0.31 + driver.slip * 0.77 : 0
    })
  }
  drop(progress: number) {
    this.root.position.y -= 4.2 * progress
    this.root.rotateX(-0.32 * progress)
  }
  poseDreamRival(driver: Vehicle, reduced: boolean) {
    if (!this.flatPose) return
    const root = this.root
    this.flatPose.compose(root.position, root.quaternion, root.scale)
    if (driver.rescueRemaining) {
      const fall = fallProgress(driver.rescueRemaining)
      if (!reduced) this.drop(fall * fall)
      this.material.uniforms.uBodyFade.value *= 1 - smooth(reduced ? 0 : 0.6, 1, fall)
    }
    const toRoad = this.material.uniforms.uToRoad.value
    if (!rivalBank(bank, shift, driver, this.world.uniforms.uDreamRoad.value)) {
      toRoad.identity()
      return
    }
    toRoad.makeRotationFromQuaternion(bank).setPosition(shift).invert()
    root.position.applyQuaternion(bank).add(shift)
    root.quaternion.premultiply(bank)
    // Move the contact plane and the local light probes with the model.
    const plane = this.material.uniforms.uPlane.value
    point.set(plane.x, plane.y, plane.z).applyQuaternion(bank)
    plane.set(point.x, point.y, point.z, plane.w + point.dot(shift))
    for (const lamp of this.lamps) {
      point.set(lamp.x, lamp.y, lamp.z).applyQuaternion(bank).add(shift)
      lamp.set(point.x, point.y, point.z, lamp.w)
    }
  }
  dispose() {
    this.root.removeFromParent()
    this.glazing.dispose()
    this.material.dispose()
  }
}
