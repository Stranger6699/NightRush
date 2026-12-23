import {
  type BufferGeometry,
  DoubleSide,
  Group,
  Matrix4,
  Mesh,
  type PerspectiveCamera,
  ShaderMaterial,
  type Texture,
  type WebGLRenderer,
  Uniform,
  Vector2,
  Vector3,
  Vector4,
} from 'three'
import { cars, isHoverBike, isRoadster } from '../game/catalog'
import { mod } from '../game/math'
import type { Race } from '../game/race'
import type { Track } from '../game/track'
import { Batch } from './mesh'
import { canvasMap } from './textures'
import type { CarModel, World } from './world'
import { bonnetGeometry, carGeometry } from './body'
import { shadeCabin } from './cabinOcclusion'
import { canopy } from './carCabin'
import { cabinMounts, instrumentScale, wheelMount } from './carProfile'
import { shell } from './carShell'
import { cockpitShell } from './cockpitShell'
import { cockpitRear } from './cockpitRear'
import { bucketSeats } from './cockpitSeats'
import { cockpitInstruments } from './cockpitInstruments'
import { hoverCockpit } from './hoverCockpit'
import { leftMirror } from './interior'
import { mirrorViews } from './mirrors'
import { steering } from './steering'
import { bikeWindscreen, paneTexture, rearWindow, windscreen, wiperBlades } from './windscreen'
import { wiperMotion } from './weather'
import glazingVert from './shaders/glazing.vert?raw'
import glazingFrag from './shaders/glazing.frag?raw'
import screenShader from './shaders/windscreen.glsl?raw'
import vertexShader from './shaders/cockpit.vert?raw'
import fragmentShader from './shaders/cockpit.frag?raw'

// The upper half holds the instrument glyphs. The lower half is a fixed map.
// Only the car markers, progress bar and gauges need to change between frames.
// The route permanently occupies the driver's half of the centre display.
// Leave the passenger half for the caption, clear of the driver's sightline.
const mapX = 288,
  mapY = 258,
  zoom = 2.25
function atlas(model: number, track: Track) {
  const spec = cars[model]
  return canvasMap(1152, 1024, c => {
    c.fillStyle = '#fff'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = '900 126px "Barlow Condensed", sans-serif'
    for (const [i, ch] of [...'0123456789RD'].entries()) c.fillText(ch, 48 + i * 96, 65, 92)
    c.font = '700 75px "Exo 2", sans-serif'
    for (const [i, label] of ['GEAR', 'KM/H', 'NITRO', '%'].entries()) c.fillText(label, i * 288 + 144, 192, 258)
    c.font = 'italic 900 112px "Exo 2", sans-serif'
    c.fillText(spec.code, 576, 446, 300)

    const accent = [
      '#30dfff',
      '#ff6747',
      '#ffb247',
      '#40f9bf',
      '#ff8341',
      '#c396ff',
      '#5be9e3',
      '#e0ff08',
      '#ec68ef',
    ][model]
    c.translate(0, 512)
    const glow = c.createRadialGradient(mapX, mapY, 45, mapX, mapY, 550)
    glow.addColorStop(0, '#182738')
    glow.addColorStop(1, '#060813')
    c.fillStyle = glow
    c.fillRect(0, 0, 1152, 512)
    c.fillStyle = '#849eb01f'
    for (let i = 0; i < 28; i++) for (let j = 0; j < 12; j++) c.fillRect(10 + 42 * i, 9 + 42 * j, 4, 4)
    c.textAlign = 'left'
    c.fillStyle = accent
    c.font = '700 44px "Exo 2", sans-serif'
    c.fillText(spec.make + '   /   ' + spec.code, 612, 91)
    c.fillStyle = '#ecf4ff'
    c.font = '900 104px "Barlow Condensed", sans-serif'
    c.fillText(track.course.en, 608, 209, 485)
    c.fillStyle = '#98b2c2'
    c.font = '700 48px "Exo 2", sans-serif'
    c.fillText((track.length / 1000).toFixed(2) + ' KM    /    ' + spec.drive, 612, 306)
    c.fillStyle = '#3a4357'
    c.fillRect(612, 399, 456, 15)
    c.translate(mapX - 100 * zoom, mapY - 100 * zoom)
    c.scale(zoom, zoom)
    const route = new Path2D(track.path)
    c.lineJoin = 'round'
    c.strokeStyle = accent + '38'
    c.lineWidth = 13
    c.stroke(route)
    c.strokeStyle = accent
    c.lineWidth = 4
    c.stroke(route)
    c.fillStyle = '#fff'
    const start = track.map(track.nodes[0])
    c.fillRect(start.x - 3, start.y - 3, 6, 6)
  })
}

/** A rigid assembly in the player's vehicle frame. Keep it in the effects
 * group so neither the mirrors nor the road reflection see the driver rig. */
export class Cockpit {
  readonly mirrors
  private readonly frontGlass
  private readonly backGlass
  private readonly bike
  private readonly inverse = new Matrix4()
  private readonly root = new Group()
  private readonly bonnet
  private readonly glazing
  private readonly material
  private readonly dash: Mesh<BufferGeometry, ShaderMaterial>
  private readonly rear: Mesh<BufferGeometry, ShaderMaterial>
  private readonly wheel: Mesh<BufferGeometry, ShaderMaterial>
  private readonly ownsGeometry: boolean
  private readonly atlas
  private readonly rightGlass: number[] = []
  private readonly point = new Vector3()

  constructor(
    private world: World,
    car: CarModel,
    track: Track,
    source?: Cockpit
  ) {
    const { model } = car
    const { eye } = cabinMounts[model]
    this.mirrors = mirrorViews(model)
    this.bike = isHoverBike(model)
    const shape = this.bike ? null : canopy(shell(model))
    const windshield = shape && windscreen(model, shape)
    const screen = windshield ?? bikeWindscreen()
    const back = shape && !isRoadster(model) ? rearWindow(shape) : null
    this.frontGlass = { size: screen.glass, pane: paneTexture(screen, eye) }
    this.backGlass = back && { size: back.glass, pane: paneTexture(back, eye) }
    world.lens.spindles = screen.spindles
    this.bonnet = new Mesh(bonnetGeometry(model), car.material)
    this.atlas = atlas(model, track)
    this.material = new ShaderMaterial({
      vertexShader: screenShader + vertexShader,
      fragmentShader,
      side: DoubleSide,
      uniforms: {
        ...world.uniforms,
        uLeft: new Uniform<Texture | null>(null),
        uRear: new Uniform<Texture | null>(null),
        uRight: new Uniform<Texture | null>(null),
        uEye: new Uniform(new Vector3()),
        uMirrorCenter: new Uniform(this.mirrors.map(m => m.center)),
        uMirrorNormal: new Uniform(this.mirrors.map(m => m.normal)),
        uMirrorProject: new Uniform(this.mirrors.map(m => m.project)),
        uGlyphs: new Uniform(this.atlas),
        uPaint: new Uniform(car.material.uniforms.uPaint.value),
        uDigitScale: new Uniform(instrumentScale(model)),
        uWipe: new Uniform(world.lens.wipers),
        uPane: new Uniform(this.frontGlass.pane),
        uGlass: new Uniform(screen.glass),
        uSpindles: new Uniform(screen.spindles),
        uWash: new Uniform(new Vector4()),
        uDraft: new Uniform(0),
        uPedals: new Uniform(new Vector2()),
        uNav: new Uniform(new Vector4()),
        uRivals: new Uniform(new Float32Array(10)),
        uGhost: new Uniform(new Vector2(-1, -1)),
        uDash: new Uniform(new Vector4()),
      },
    })
    // Reuse the full-size exterior glazing. At grazing angles a small
    // amount of light from the scuttle reflects into the driver's eye.
    this.glazing = new Mesh(
      carGeometry(model).glass,
      new ShaderMaterial({
        vertexShader: glazingVert,
        fragmentShader: glazingFrag,
        transparent: true,
        side: DoubleSide,
        forceSinglePass: true,
        depthWrite: false,
        uniforms: {
          uEye: this.material.uniforms.uEye,
          uSeat: new Uniform(new Vector3(...eye)),
          uGlass: this.material.uniforms.uGlass,
          uPrimary: world.uniforms.uPrimary,
          uSecondary: world.uniforms.uSecondary,
          uRain: new Uniform(0),
          uTravel: new Uniform(0),
          uRainAxis: new Uniform(world.lens.rainAxis),
        },
      })
    )
    // Rift layers share one car. The first layer owns the static geometry
    // and outlives the others. Each road still has its own map and uniforms.
    this.ownsGeometry = !source
    if (source) {
      this.dash = new Mesh(source.dash.geometry, this.material)
      this.rear = new Mesh(source.rear.geometry, this.material)
      this.wheel = new Mesh(source.wheel.geometry, this.material)
    } else {
      const cabin = new Batch(),
        backSeat = new Batch(),
        rim = new Batch()
      if (windshield) {
        cockpitShell(cabin, model)
        wiperBlades(cabin, windshield, eye)
        cockpitInstruments(cabin, model)
        cockpitRear(backSeat, model)
        bucketSeats(backSeat, model)
        steering(rim, model)
      } else hoverCockpit(cabin, backSeat, rim)
      this.dash = cabin.mesh(this.material)
      if (windshield) shadeCabin(this.dash.geometry)
      this.rear = backSeat.mesh(this.material)
      this.wheel = rim.mesh(this.material)
    }
    this.dash.position.set(...eye)
    this.rear.position.set(...eye)
    const surfaces = this.dash.geometry.attributes.surface
    for (let i = 0; i < surfaces.count; i++) if (surfaces.getW(i) === leftMirror + 23) this.rightGlass.push(i)
    const mount = wheelMount(model)
    this.wheel.position.set(eye[0], eye[1] + mount.y, eye[2] + mount.z)
    this.wheel.rotation.x = mount.tilt
    this.root.matrixAutoUpdate = false
    this.root.visible = false
    this.root.renderOrder = -2
    this.root.add(this.dash, this.wheel, this.bonnet, this.glazing, this.rear)
    world.fx.add(this.root)
  }

  // Test the actual inboard edge, including parallax. A sliver of the glass
  // appearing during a turn must already have a freshly rendered reflection.
  get rightVisible() {
    const positions = this.dash.geometry.attributes.position
    for (const i of this.rightGlass)
      if (this.point.fromBufferAttribute(positions, i).applyMatrix4(this.world.lens.glassToClip).x <= 1) return true
    return false
  }

  setMirrors(left: Texture, rear: Texture, right: Texture) {
    this.material.uniforms.uLeft.value = left
    this.material.uniforms.uRear.value = rear
    this.material.uniforms.uRight.value = right
  }

  prepare(renderer: WebGLRenderer) {
    renderer.initTexture(this.atlas)
    renderer.initTexture(this.frontGlass.pane)
    if (this.backGlass) renderer.initTexture(this.backGlass.pane)
  }

  update(visible: boolean, race: Race, car: CarModel, camera: PerspectiveCamera, reduced: boolean, rear: boolean) {
    car.setDriverView(visible, rear)
    this.root.visible = visible
    if (!visible) return
    const glass = rear ? this.backGlass : this.frontGlass
    this.world.lens.pane = glass?.pane ?? null
    if (glass) this.world.lens.glass = glass.size
    this.dash.visible = this.bonnet.visible = this.wheel.visible = this.glazing.visible = !rear
    this.rear.visible = rear
    const p = race.player,
      track = race.track
    const u = this.material.uniforms
    this.root.matrix.copy(car.frame.matrixWorld)
    this.bonnet.material = car.material
    u.uPaint.value = car.material.uniforms.uPaint.value
    if (this.bike) this.wheel.rotation.y = -0.1 * p.steering
    else this.wheel.rotation.z = -0.57 * p.steering
    this.root.updateMatrixWorld(true)
    camera.updateMatrixWorld()
    u.uEye.value.copy(camera.position).applyMatrix4(this.inverse.copy(this.dash.matrixWorld).invert())
    this.world.lens.glassToClip
      .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      .multiply(this.dash.matrixWorld)
    const spill = car.boost.barrier.y
    const { r, g, b } = car.boostTint
    u.uWash.value.set(
      r * spill,
      g * spill,
      b * spill,
      reduced ? 0 : Math.cos(car.boost.travel * 0.127) * 0.4 + spill
    )
    if (rear) return
    // Glyph 11 is D for the H1's direct drive. Negative gears map to R.
    u.uDash.value.set(p.kmh, this.bike && p.gear >= 0 ? 11 : p.gear, Math.round(p.nitro), p.rpm)
    u.uDraft.value = Number(race.draft > 0)
    u.uPedals.value.set(p.brake, p.throttle)
    const scale = track.mapScale * zoom
    u.uNav.value.set(
      (mapX + (p.x - track.mapX) * scale) / 1152,
      1 - (mapY + (p.z - track.mapZ) * scale) / 512,
      mod(p.s, track.length) / track.length,
      p.heading
    )
    const rivals = u.uRivals.value
    let i = 0
    for (const car of race.active) {
      if (
        car === p ||
        car.track !== track ||
        car.eliminatedAt ||
        car.online?.dnf ||
        (race.dream && !race.online && (car.finish || car.rescueRemaining))
      )
        continue
      rivals[i++] = (mapX + (car.x - track.mapX) * scale) / 1152
      rivals[i++] = 1 - (mapY + (car.z - track.mapZ) * scale) / 512
    }
    rivals.fill(-1, i)
    if (race.ghost && race.ghostActive) {
      u.uGhost.value.set(
        (mapX + (race.ghost.x - track.mapX) * scale) / 1152,
        1 - (mapY + (race.ghost.z - track.mapZ) * scale) / 512
      )
    } else u.uGhost.value.set(-1, -1)
  }

  weather(elapsed: number, reduced: boolean) {
    // Looking over an open deck leaves the weather in the world, with
    // no glass on which the post-processing pass could place droplets.
    if (!this.world.lens.pane) this.world.lens.drops = 0
    const { wipers, drops, travel } = this.world.lens
    this.glazing.material.uniforms.uRain.value = drops
    this.glazing.material.uniforms.uTravel.value = travel
    wiperMotion(wipers, elapsed, drops, reduced || this.rear.visible || this.bike)
  }

  dispose() {
    this.frontGlass.pane.dispose()
    this.backGlass?.pane.dispose()
    this.world.lens.pane = null
    this.atlas.dispose()
    this.material.dispose()
    this.glazing.material.dispose()
    this.root.removeFromParent()
    if (this.ownsGeometry) {
      this.dash.geometry.dispose()
      this.rear.geometry.dispose()
      this.wheel.geometry.dispose()
    }
  }
}
