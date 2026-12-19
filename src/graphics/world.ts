import {
  BackSide,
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
import { courses, cars, paints, type PaintJob } from '../game/catalog'
import type { Vehicle } from '../game/vehicle'
import { smooth } from '../game/math'
import { carGeometry } from './body'
import { profiles } from './carProfile'
import type { RouteLighting } from './routeLighting'
import { roadLamps } from './roadSurface'
import { Sunlight } from './sunlight'
import { asphaltMap, carDecals, lightMap } from './textures'
import vert from './shaders/mesh.vert?raw'
import atmosphere from './shaders/atmosphere.glsl?raw'
import carFrag from './shaders/car.frag?raw'
import skyFrag from './shaders/sky.frag?raw'

export const srgb = (color: string | number) => new Color(color).convertLinearToSRGB()
const u = <T>(value: T) => new Uniform(value)
export const wheelColors = ['#56576b', '#c9d1db', '#bd8853', '#272737']

function shared() {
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
    uGravity: u(new Vector3(0, -1, 0)),
    uDreamRoad: u(new Vector4()),
    uDreamRoof: u(0),
    uBlackout: u(0),
    uLampColor: u(new Color()),
    uHeadlights: u(new Vector4()),
    uGlassCity: u<CubeTexture | null>(null),
    uCurb: u<Texture | null>(null),
    uPlane: u(new Vector4(0, 1, 0, 0)),
    uSky: u(new Color()),
    uHorizon: u(new Color()),
    uFog: u(new Color()),
    uPrimary: u(new Color()),
    uSecondary: u(new Color()),
    uSun: u(new Vector3()),
    uNoise: u(asphaltMap()),
  }
}

export class World {
  scene = new Scene()
  city = new Group()
  road = new Group()
  fleet = new Group()
  fx = new Group()
  readonly sunlight = new Sunlight()
  uniforms = { ...shared(), ...this.sunlight.uniforms }
  readonly water = {
    uSea: u<Texture | null>(null),
    uSeaVP: u(new Matrix4()),
    uSeaActive: u(0),
    uFoam: u<DataTexture | null>(null),
    uFoamBounds: u(new Vector4()),
  }
  readonly lens = {
    drops: 0,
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
  private sky = new Mesh(
    new SphereGeometry(1, 32, 16),
    new ShaderMaterial({
      uniforms: this.uniforms,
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
  private strips = lightMap()
  private capture = new WebGLCubeRenderTarget(256, {
    type: HalfFloatType,
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
  })
  private probe = new CubeCamera(0.3, 1600, this.capture)
  readonly probes = [this.capture]
  lighting?: RouteLighting
  carLights = { uCity: u<CubeTexture>(this.capture.texture), uSoftbox: u<Texture>(this.strips) }
  theme = 0
  constructor(readonly ads: Texture) {
    this.strips.wrapS = RepeatWrapping
    this.sky.frustumCulled = false
    // Only shade open sky after the opaque streets and bridge deck fill depth.
    this.sky.renderOrder = 4
    this.scene.add(this.sky, this.city, this.road, this.fleet, this.fx)
    this.setWeather(0, true)
  }
  setWeather(id: number, studio = false) {
    const t = courses[id]
    this.theme = id
    const a = this.uniforms
    a.uTheme.value = id
    a.uStudio.value = studio ? 1 : 0
    a.uTunnel.value = 0
    a.uMouth.value.set(0, 0, 0, 0)
    a.uWeatherTime.value = 0
    a.uCityFrame.value.identity()
    a.uGravity.value.set(0, -1, 0)
    a.uDreamRoad.value.set(0, 0, 0, 0)
    a.uDreamRoof.value = a.uBlackout.value = 0
    this.lens.rainAxis.set(0, 0)
    a.uHeadlights.value.set(0, 0, 0, 0)
    a.uLampColor.value = srgb(roadLamps[id].color)
    a.uPlane.value.set(0, 1, 0, 0)
    a.uSky.value = srgb(t.sky)
    a.uHorizon.value = srgb(t.horizon)
    a.uFog.value = srgb(t.fog)
    a.uPrimary.value = srgb(t.accent)
    a.uSecondary.value = srgb(t.secondary)
    a.uSun.value
      .set(id === 1 ? 0.317 : id === 3 ? 0.39 : 0.13, id === 1 ? 0.19 : id === 3 ? 0.28 : 0.34, -1)
      .normalize()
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
    this.strips.dispose()
    this.uniforms.uNoise.value.dispose()
    this.ads.dispose()
  }
}
export function createMaterial(world: World, frag: string, uniforms: Record<string, Uniform> = {}) {
  return new ShaderMaterial({
    vertexShader: vert,
    fragmentShader: atmosphere + frag,
    side: DoubleSide,
    uniforms: { ...world.uniforms, ...uniforms },
  })
}

export class CarModel {
  root = new Group()
  frame = new Group()
  wheels: Mesh[] = []
  paintJob: PaintJob
  material: ShaderMaterial
  private glazing: ShaderMaterial
  private glass: Mesh
  private distant = false
  private readonly blend = new Vector4()
  private readonly lamps = Array.from({ length: 4 }, () => new Vector4())
  body: Mesh
  constructor(
    public world: World,
    readonly model: number,
    job?: PaintJob,
    ghost = false
  ) {
    const spec = cars[model],
      profile = profiles[model]
    const g = carGeometry(model)
    this.paintJob = job || { paint: spec.paint, glow: spec.glow, decals: 1, wheels: 0 }
    this.material = createMaterial(world, carFrag, {
      uDesign: u(carDecals(model)),
      uModel: u(model),
      uBrake: u(0),
      uGhost: u(ghost ? 1 : 0),
      uBodyFade: u(1),
      uDriverView: u(0),
      uWheelPhase: u(new Vector2(1, 0)),
      uDamage: u(new Vector2()),
      uDecals: u(0),
      uPaint: u(new Color()),
      uWheels: u(new Color()),
      uSoftbox: world.carLights.uSoftbox,
      uCity: u(world.carLights.uCity.value),
      uCityNext: u(world.carLights.uCity.value),
      uLocalLight: u(this.blend),
      uFixtures: u(this.lamps),
      uPlane: u(new Vector4(0, 1, 0, 0)),
    })
    this.material.defines.CAR = 1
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
    for (const z of [profile.frontAxle, profile.rearAxle])
      for (const d of [-1, 1]) {
        const wheel = new Mesh(g.wheel, this.material)
        wheel.position.set(d * profile.trackHalf, profile.tireRadius + 0.001, z)
        wheel.scale.x = d
        wheel.rotation.order = 'YXZ'
        this.wheels.push(wheel)
        this.root.add(wheel)
      }
    world.fleet.add(this.root)
  }
  setDriverView(active: boolean, rear: boolean) {
    this.material.uniforms.uDriverView.value = active ? (rear ? 2 : 1) : 0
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
    this.body.geometry = g.body
    this.glass.geometry = g.glass
    for (const wheel of this.wheels) wheel.geometry = g.wheel
  }
  setPaint(job: PaintJob) {
    this.paintJob = job
    const mat = this.material.uniforms
    mat.uPaint.value = srgb(paints[job.paint].hex)
    mat.uWheels.value = srgb(wheelColors[job.wheels])
    mat.uDecals.value = job.decals
  }
  get visibility() {
    return this.material.uniforms.uBodyFade.value as number
  }
  update(driver: Vehicle, elapsed = 0) {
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
    this.frame.rotation.z = 0.041 * Math.tanh(driver.lean / 0.053)
    this.frame.rotation.x = 0.6 * driver.suspension
    this.material.uniforms.uBrake.value = driver.brake
    this.material.uniforms.uWheelPhase.value.set(Math.cos(driver.spin), Math.sin(driver.spin))
    this.material.uniforms.uDamage.value.set(driver.damageLeft, driver.damageRight)
    const visibility = driver.eliminatedAt ? 1 - smooth(0, 0.72, elapsed - driver.eliminatedAt) : 1
    this.material.uniforms.uBodyFade.value = visibility
    if (!visibility) this.root.visible = false
    this.wheels.forEach((w, i) => {
      w.rotation.x = -driver.spin
      w.rotation.y = i < 2 ? -driver.steering * 0.31 + driver.slip * 0.77 : 0
    })
  }
  dispose() {
    this.root.removeFromParent()
    this.glazing.dispose()
    this.material.dispose()
  }
}
