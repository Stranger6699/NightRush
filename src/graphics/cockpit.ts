import {
  type BufferGeometry,
  DoubleSide,
  Group,
  Matrix3,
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
import { trackFor, type Track } from '../game/track'
import { hex } from './mesh'
import { canvasMap } from './textures'
import type { CarModel, World } from './world'
import { bonnetGeometry, carGeometry } from './body'
import { buildCabin, type CabinGeometry } from './cabinGeometry'
import { cabinGrain } from './cabinGrain'
import { canopy } from '../showroom/models/carCabin'
import { cabinMounts, instrumentScale, wheelMount } from './carProfile'
import { shell } from '../showroom/models/carShell'
import { embroideryColor } from './cockpitSeats'
import { clusters } from './cockpitInstruments'
import { displays } from './hoverControls'
import { accent as interiorAccent } from './interior'
import { disposeMirrorViews, mirrorViews } from './mirrors'
import { bikeWindscreen, paneTexture, rearWindow, windscreen } from './windscreen'
import { wiperMotion } from './weather'
import glazingVert from './shaders/glazing.vert?raw'
import glazingFrag from './shaders/glazing.frag?raw'
import screenShader from './shaders/windscreen.glsl?raw'
import vertexShader from './shaders/cockpit.vert?raw'
import cabinMaterials from './shaders/cockpitTrim.glsl?raw'
import fragmentShader from './shaders/cockpit.frag?raw'

const interior = {
  vertexShader: screenShader + vertexShader,
  fragmentShader: cabinMaterials + '\n' + fragmentShader,
  side: DoubleSide,
} as const
const glass = {
  vertexShader: glazingVert,
  fragmentShader: glazingFrag,
  transparent: true,
  side: DoubleSide,
  forceSinglePass: true,
  depthWrite: false,
} as const

// Hold just the two programs between cars, independent of their textures,
// geometry and instruments. Both parked and racing cabins share this code.
export function cabinPrograms() {
  return [new ShaderMaterial(interior), new ShaderMaterial(glass)]
}

// The upper half holds the instrument glyphs. The lower half is a fixed map.
// Only the car markers, progress bar and gauges need to change between frames.
// The route permanently occupies the driver's half of the centre display.
// Leave the passenger half for the caption, clear of the driver's sightline.
const mapX = 288,
  mapY = 258,
  zoom = 2.25
function atlas(model: number, track: Track, parked: boolean) {
  const spec = cars[model]
  return canvasMap(1152, 1024, c => {
    c.fillStyle = '#fff'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    // Keep the tabular digits within the UV crop of each live readout.
    c.save()
    c.font = '700 117px "Barlow Condensed", sans-serif'
    c.scale(1.16, 1)
    const glyphs = parked ? '0123456789PD' : '0123456789RD'
    for (const [i, ch] of [...glyphs].entries()) c.fillText(ch, (48 + i * 96) / 1.16, 64, 57)
    c.restore()
    c.font = '700 83px "Barlow Condensed", sans-serif'
    for (const [i, label] of ['GEAR', 'KM/H', 'NITRO', '%'].entries()) c.fillText(label, i * 288 + 144, 192, 218)
    // A single plaque keeps the racing number centred across the lower spoke.
    c.font = '700 109px "Barlow Condensed", sans-serif'
    c.fillText(spec.number, 161, 320, 194)
    c.save()
    c.translate(576, 446)
    if (isHoverBike(model)) c.font = 'italic 700 96px "Exo 2", sans-serif'
    else c.transform(1.11, 0, -0.16, 1, 0, 0)
    c.fillText(spec.code, 0, 0, 162)
    c.restore()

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
    const glass = c.createLinearGradient(650, 0, 756, 512)
    glass.addColorStop(0, '#0b1018')
    glass.addColorStop(0.42, '#070c13')
    glass.addColorStop(1, '#030508')
    c.fillStyle = glass
    c.fillRect(0, 0, 1152, 512)
    // Etch a plotting grid behind the route, clipped to the driver's side.
    // Its origin and the live positions use the same metres-to-pixels scale.
    c.save()
    const split = isHoverBike(model)
    const inset = new Path2D(split ? 'M0 0 H576 V512 H0 Z' : 'M0 0 H566 L528 512 H0 Z')
    const panel = c.createRadialGradient(mapX, mapY, 30, mapX, mapY, 360)
    panel.addColorStop(0, model === 0 ? '#05202a' : split ? '#121126' : '#141c27')
    panel.addColorStop(1, '#050912')
    c.fillStyle = panel
    c.fill(inset)
    c.strokeStyle = accent + '55'
    c.lineWidth = 3
    c.stroke(inset)
    c.clip(inset)
    c.translate(mapX, mapY)
    const grid = 100 * track.mapScale * zoom
    c.strokeStyle = model === 0 || model === 6 ? '#72b3cd0a' : '#95b5d43c'
    c.lineWidth = 2.2
    c.beginPath()
    for (let i = -Math.ceil(300 / grid); i <= 300 / grid; i++) {
      const d = i * grid
      c.moveTo(d, -270)
      c.lineTo(d, 270)
      c.moveTo(-300, d)
      c.lineTo(300, d)
    }
    c.stroke()
    c.restore()
    c.textAlign = 'left'
    c.fillStyle = accent
    c.font = 'italic 700 46px "Exo 2", sans-serif'
    c.fillText(spec.make + '   /   ' + spec.code, 612, 93, 365)
    if (model === 0 || model >= 6) {
      c.textAlign = 'right'
      c.fillText('#' + spec.number, 1075, 93, 91)
      c.textAlign = 'left'
    } else
      for (let i = 0; i < 3; i++) {
        c.fillStyle = accent + ['53', '99', 'ff'][i]
        const x = 1010 + i * 26
        c.fill(new Path2D(`M${x} 112 l12 -40 h16 l-12 40 Z`))
      }
    c.fillStyle = '#f2f6ff'
    c.font = '700 97px "Barlow Condensed", sans-serif'
    c.fillText(track.course.en, 608, 211, 481)
    c.fillStyle = '#d6dfed'
    c.font = '700 55px "Barlow Condensed", sans-serif'
    c.fillText((track.length / 1000).toFixed(2) + ' KM    /    ' + spec.drive, 612, 310, 462)
    c.fillStyle = '#303946'
    c.fillRect(612, 399, 456, 15)
    c.fillStyle = '#677f94'
    for (let i = 0; i <= 8; i++) c.fillRect(612 + 57 * i, 421, 4, i % 2 ? 6 : 13)
    c.translate(mapX - 100 * zoom, mapY - 100 * zoom)
    c.scale(zoom, zoom)
    const route = new Path2D(track.path)
    c.lineJoin = 'round'
    c.strokeStyle = '#020408'
    c.lineWidth = 10
    c.stroke(route)
    c.strokeStyle = accent
    c.shadowColor = accent + '65'
    c.shadowBlur = model === 0 || split ? 11 : 6
    c.lineWidth = model === 0 || split ? 6.3 : 5.5
    c.stroke(route)
    c.shadowBlur = 0
    c.strokeStyle = '#f1fcff91'
    c.lineWidth = 1.7
    c.stroke(route)
    for (const pad of track.pads) {
      const p = track.map(track.at(pad.s))
      c.fillStyle = '#091626'
      c.fillRect(p.x - 4, p.y - 4, 8, 8)
      c.fillStyle = accent
      c.fillRect(p.x - 2.5, p.y - 2.5, 5, 5)
    }
    const start = track.map(track.nodes[0])
    for (let i = 0; i < 8; i++) {
      const x = i % 4
      const y = Math.floor(i / 4)
      c.fillStyle = (x + y) % 2 ? '#081222' : '#f7fcff'
      c.fillRect(start.x + (x - 2) * 5, start.y + (y - 1) * 5, 5, 5)
    }
  })
}

type Glass = { size: Vector4; pane: ReturnType<typeof paneTexture> }

/** A rigid assembly in the player's vehicle frame. Keep it in the effects
 * group so neither the mirrors nor the road reflection see the driver rig. */
export class Cockpit {
  readonly mirrors: ReturnType<typeof mirrorViews>
  private readonly frontGlass: Glass | null
  private readonly backGlass: Glass | null
  private readonly bike
  private readonly inverse = new Matrix4()
  private readonly root = new Group()
  private readonly bonnet
  private readonly glazing
  private readonly material
  private readonly dash: Mesh<BufferGeometry, ShaderMaterial>
  private readonly rear: Mesh<BufferGeometry, ShaderMaterial>
  private readonly wheel: Mesh<BufferGeometry, ShaderMaterial>
  private readonly geometry: CabinGeometry
  private readonly ownsResources: boolean
  private readonly ownsGeometry: boolean
  private readonly grain: ReturnType<typeof cabinGrain>
  private readonly atlas
  private readonly point = new Vector3()

  constructor(
    private world: World,
    car: CarModel,
    track?: Track,
    source?: Cockpit,
    prepared?: CabinGeometry
  ) {
    const { model } = car
    const { eye } = cabinMounts[model]
    // The garage re-aims the cameras. Only racing mirrors have a fixed
    // view of the car, shared by all worlds on the same rift route.
    this.mirrors = source?.mirrors ?? mirrorViews(model, track ? car.body.geometry : undefined)
    this.bike = isHoverBike(model)
    const shape = this.bike ? null : canopy(shell(model))
    const windshield = shape && windscreen(model, shape)
    const screen = windshield ?? bikeWindscreen()
    // The parked blades stay on their actual mesh. Only moving blades
    // and lens droplets sample the position fields, shared across rifts.
    const back = track && shape && !isRoadster(model) ? rearWindow(shape) : null
    this.frontGlass = source?.frontGlass ?? (track ? { size: screen.glass, pane: paneTexture(screen, eye) } : null)
    this.backGlass = source ? source.backGlass : back && { size: back.glass, pane: paneTexture(back, eye) }
    world.lens.spindles = screen.spindles
    this.bonnet = new Mesh(bonnetGeometry(model, !track), car.material)
    // The garage overlooks Neon Central. Its parked car has a route but
    // no race, live throttle, opponents or driver in the seat.
    const map = track ?? trackFor(0)
    this.atlas = atlas(model, map, !track)
    this.grain = source?.grain ?? cabinGrain()
    const cluster = clusters[model]
    // Share the measured aperture with the optical finish on the interior.
    // In particular, the low roofs and the hatch have very different glass.
    const sill = new Vector4()
    const header = new Vector4()
    if (shape) {
      const { front, rear, pane } = shape
      const [width, belt] = shape.base(shape.station(eye[2]), 1)
      const [, top, visor] = pane(front.end, front.edge)
      sill.set(-width - eye[0], width - eye[0], belt - eye[1], top - eye[1])
      header.set(
        pane(front.start, 0)[2] - eye[2],
        visor - eye[2],
        pane(rear.start, rear.edge)[2] - eye[2],
        pane(rear.end, 0)[2] - eye[2]
      )
    }
    this.material = new ShaderMaterial({
      ...interior,
      uniforms: {
        ...world.uniforms,
        uLeft: new Uniform<Texture | null>(null),
        uRear: new Uniform<Texture | null>(null),
        uRight: new Uniform<Texture | null>(null),
        uEye: new Uniform(new Vector3()),
        uViewToCabin: new Uniform(new Matrix3()),
        uCabinLights: new Uniform(Array.from({ length: 4 }, () => new Vector4())),
        uSill: new Uniform(sill),
        uHeader: new Uniform(header),
        uThread: new Uniform(new Vector3(...hex(embroideryColor(model), model === 4 ? 1 : 0.71))),
        uGrain: new Uniform(this.grain),
        uCity: new Uniform(car.material.uniforms.uCity.value),
        uCityNext: new Uniform(car.material.uniforms.uCityNext.value),
        uCityMix: new Uniform(0),
        uCabinLow: new Uniform(0),
        uMirrorCenter: new Uniform(this.mirrors.map(m => m.center)),
        uMirrorNormal: new Uniform(this.mirrors.map(m => m.normal)),
        uMirrorProject: new Uniform(this.mirrors.map(m => m.project)),
        uGlyphs: new Uniform(this.atlas),
        uPaint: new Uniform(car.material.uniforms.uPaint.value),
        uRain: new Uniform(0),
        uDigitScale: new Uniform(instrumentScale(model)),
        uWipe: new Uniform(track ? world.lens.wipers : new Vector3()),
        uPane: new Uniform(this.frontGlass?.pane ?? null),
        uGlass: new Uniform(screen.glass),
        uSpindles: new Uniform(screen.spindles),
        uWash: new Uniform(new Vector4()),
        uCabinAccent: new Uniform(new Vector3(...hex(interiorAccent[model]))),
        uModel: new Uniform(model),
        uCluster: new Uniform(
          this.bike
            ? new Vector4(displays.speed.y, -0.08, 0.08, 0)
            : new Vector4(cluster.y, cluster.left, cluster.right, cluster.drop ?? 0)
        ),
        uDraft: new Uniform(0),
        uPedals: new Uniform(new Vector2()),
        uNav: new Uniform(new Vector4()),
        uRivals: new Uniform(new Float32Array(10).fill(-1)),
        uGhost: new Uniform(new Vector2(-1, -1)),
        uDash: new Uniform(new Vector4()),
      },
    })
    if (!track) {
      const start = map.map(map.nodes[0])
      this.material.uniforms.uNav.value.set(
        (mapX + (start.x - 100) * zoom) / 1152,
        1 - (mapY + (start.y - 100) * zoom) / 512,
        0,
        map.nodes[0].yaw
      )
      this.material.uniforms.uDash.value.set(0, 10, 100, 0)
    }
    // Reuse the full-size exterior glazing. At grazing angles a small
    // amount of light from the scuttle reflects into the driver's eye.
    this.glazing = new Mesh(
      carGeometry(model).glass,
      new ShaderMaterial({
        ...glass,
        uniforms: {
          uEye: this.material.uniforms.uEye,
          uSeat: new Uniform(new Vector3(...eye)),
          uGlass: this.material.uniforms.uGlass,
          uPrimary: world.uniforms.uPrimary,
          uSecondary: world.uniforms.uSecondary,
          uRain: this.material.uniforms.uRain,
          uTravel: new Uniform(0),
          uRainAxis: new Uniform(world.lens.rainAxis),
        },
      })
    )
    // The first rift layer owns all shared assets. In the garage the cache
    // can own the meshes while this inspection owns its glass and textures.
    this.ownsResources = !source
    this.ownsGeometry = !source && !prepared
    this.geometry = source?.geometry ?? prepared ?? buildCabin(model, !track, windshield)
    this.dash = new Mesh(this.geometry.dash, this.material)
    this.rear = new Mesh(this.geometry.rear, this.material)
    this.wheel = new Mesh(this.geometry.wheel, this.material)
    const mount = wheelMount(model)
    this.dash.position.set(...eye)
    this.rear.position.set(...eye)
    // Only the steering wheel moves relative to the rig. Reuse the other
    // local transforms across the main, reflection and mirror passes.
    for (const part of [this.dash, this.rear, this.bonnet, this.glazing]) {
      part.updateMatrix()
      part.matrixAutoUpdate = false
    }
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
    for (const i of this.geometry.rightGlass)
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
    renderer.initTexture(this.grain)
    if (this.frontGlass) renderer.initTexture(this.frontGlass.pane)
    if (this.backGlass) renderer.initTexture(this.backGlass.pane)
  }

  private align(car: CarModel, camera: PerspectiveCamera) {
    this.root.matrix.copy(car.frame.matrixWorld)
    this.bonnet.material = car.material
    this.root.updateMatrixWorld(true)
    camera.updateMatrixWorld()
    this.inverse.copy(this.dash.matrixWorld).invert().multiply(camera.matrixWorld)
    const u = this.material.uniforms
    u.uEye.value.setFromMatrixPosition(this.inverse)
    u.uViewToCabin.value.setFromMatrix4(this.inverse)
    u.uPaint.value = car.material.uniforms.uPaint.value
    this.world.lens.glassToClip
      .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      .multiply(this.dash.matrixWorld)
  }

  park(car: CarModel, camera: PerspectiveCamera, rear: boolean, low: boolean, overview: boolean) {
    // The parked cut of the exterior includes both decks and
    // the complete bike frame, without seats or controls.
    car.setDriverView(true, rear || this.bike)
    car.root.visible = false
    this.root.visible = true
    if (this.bike) this.wheel.geometry.setDrawRange(0, overview ? this.geometry.bareBars : Infinity)
    this.dash.visible = this.wheel.visible = !rear || !this.bike
    this.bonnet.visible = this.glazing.visible = true
    this.rear.visible = true
    this.material.uniforms.uCabinLow.value = Number(low)
    this.align(car, camera)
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
    if (this.bike) this.wheel.rotation.y = -0.1 * p.steering
    else this.wheel.rotation.z = -0.57 * p.steering
    this.align(car, camera)
    // Use the very same pair of course captures as the paintwork. A restart
    // can keep the cabin but replace the car that owns this lighting state.
    const exterior = car.material.uniforms
    u.uCity.value = exterior.uCity.value
    u.uCityNext.value = exterior.uCityNext.value
    u.uCityMix.value = exterior.uLocalLight.value.z
    u.uCabinLow.value = Number(this.world.lighting?.low ?? false)
    const lamps: Vector4[] = exterior.uFixtures.value
    for (let i = 0; i < lamps.length; i++) {
      const lamp = lamps[i]
      const light: Vector4 = u.uCabinLights.value[i]
      this.point.set(lamp.x, lamp.y, lamp.z).applyMatrix4(camera.matrixWorldInverse)
      const distanceSq = this.point.lengthSq()
      this.point.normalize()
      light.set(this.point.x, this.point.y, this.point.z, reduced ? 0 : (lamp.w * 126) / (44 + distanceSq))
    }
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
    if (this.frontGlass) this.world.lens.pane = null
    this.atlas.dispose()
    this.material.dispose()
    this.glazing.material.dispose()
    this.root.removeFromParent()
    if (this.ownsResources) {
      disposeMirrorViews(this.mirrors)
      this.frontGlass?.pane.dispose()
      this.backGlass?.pane.dispose()
      this.grain.dispose()
    }
    if (this.ownsGeometry) {
      this.dash.geometry.dispose()
      this.rear.geometry.dispose()
      this.wheel.geometry.dispose()
    }
  }
}
