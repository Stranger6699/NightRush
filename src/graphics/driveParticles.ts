import { type DataTexture, Vector3 } from 'three'
import { iceAt } from '../game/auroraDanger'
import { clamp, mod, randomSource, smooth } from '../game/math'
import type { Vehicle } from '../game/vehicle'
import { emitters } from './body'
import { profiles } from '../showroom/models/chassis'
import type { V } from './mesh'
import { jetAxis, travelVector } from './vehicleAir'
import { tireWater } from './weather'
import type { CarModel } from './world'

type Model = Pick<CarModel, 'root' | 'frame' | 'footprint' | 'model' | 'hovering' | 'visibility' | 'boostTint'>

const ember: V = [2.3, 1.28, 0.43]
const ionKind = 2.125
const droplet: V = [0.76, 0.85, 0.97]
const crystal: V = [0.61, 0.87, 1.1]
const spray: V = [0.676, 0.734, 0.805]
const snow: V = [0.52, 0.66, 0.81]
const smoke: V = [0.65, 0.69, 0.82]
const sunlit: V = [0.77, 0.76, 0.79]

// The point shader stretches droplets (2), ions (2.125) and hot metal
// (2.25) along their velocity. Smoke, spray and snow use 3, 4 and 5 plus
// a fractional seed for each cloud's turbulence.
class Puff {
  readonly p = new Vector3()
  readonly v = new Vector3()
  readonly up = new Vector3()
  tint = smoke
  age = 0
  life = 0
  radius = 0
  expand = 0
  alpha = 0
  kind = 0
  gravity = 0
  // Negative for brake light, positive for a one-based jet colour slot.
  light = 0
}

// Four tyre contacts and one exhaust stream per vehicle. A fractional
// remainder and a sub-frame birth time keep a fan continuous at low FPS.
const streams = 5

export class DriveParticles {
  private rng = randomSource(7117)
  private readonly pool: Puff[] = []
  private readonly phase = new Float64Array(6 * streams)
  private readonly layer = new Uint8Array(6 * streams)
  private readonly ionTints = Array.from({ length: 6 }, (): V => [0, 0, 0])
  private readonly travel = new Vector3()
  private readonly up = new Vector3()
  private readonly point = new Vector3()
  private live = 0

  constructor(
    private readonly noise: DataTexture,
    private readonly capacity: number
  ) {
    this.reset()
  }

  get count() {
    return this.live
  }

  at(index: number) {
    return this.pool[index]
  }

  reset() {
    this.live = 0
    this.rng = randomSource(7117)
    this.layer.fill(0)
    for (let i = 0; i < this.phase.length; i++) this.phase[i] = this.rng()
  }

  private particle() {
    return (this.pool[this.live++] ??= new Puff())
  }

  private retire(index: number) {
    const f = this.pool[index]
    this.pool[index] = this.pool[--this.live]
    this.pool[this.live] = f
  }

  private emissions(stream: number, dt: number, rate: number) {
    const total = this.phase[stream] + dt * rate
    const count = Math.floor(total)
    this.phase[stream] = total - count
    // At 2x replay speed a whole generation can expire between draws.
    // Reclaim those slots before dropping the last rival's fresh wake.
    if (this.live + count > this.capacity) {
      for (let i = this.live - 1; i >= 0; i--) {
        const f = this.pool[i]
        if (f.age + dt >= f.life) this.retire(i)
      }
    }
    return Math.min(count, this.capacity - this.live)
  }

  emit(
    car: Model,
    driver: Vehicle,
    slot: number,
    dt: number,
    level: number,
    rain: boolean,
    reduced: boolean,
    skid: number,
    storm: boolean
  ) {
    const { track, powered } = driver
    const alpine = track.course.id === 'aurora' && !track.inTunnel(driver.s)
    const tyres = skid || alpine || (rain && track.course.id === 'night')
    const jets = powered && car.root.visible && !reduced
    if (!tyres && !jets) return
    travelVector(this.travel, driver, car.root.quaternion)
    const base = slot * streams
    const speed = smooth(10, 78, driver.speed)
    // Keep the player's contact patches connected on low quality by
    // shortening the trail as well as lowering the emission rate.
    const detail = slot ? level : Math.sqrt(level)
    const amount = detail * car.visibility * (slot ? 0.56 : 1) * (reduced ? 0.32 : 1)
    if (jets) {
      const rate = amount * (slot ? 0.33 : 1) * (15 + 46 * speed)
      const count = this.emissions(base + 4, dt, rate)
      const { outlets } = emitters[car.model]
      // Each car owns one colour shared by its sparks. A cool white base
      // catches the bright centre of the streak without washing out its tail.
      const tint = this.ionTints[slot]
      tint[0] = 0.3 + 1.7 * car.boostTint.r
      tint[1] = 0.35 + 1.7 * car.boostTint.g
      tint[2] = 0.4 + 1.7 * car.boostTint.b
      for (let k = 0; k < count; k++) {
        const f = this.particle()
        const lag = (k + this.phase[base + 4]) / rate
        const side = this.rng() < 0.5 ? -1 : 1
        const [x, y, z] = outlets[Math.floor(this.rng() * outlets.length)]
        // Start on the deflected flame, then let drag carry each fleck
        // away from the nozzle along the relative wind.
        const axis = jetAxis(f.v, driver, side)
        f.p
          .set(side * x, y, z)
          .addScaledVector(axis, 0.41 + this.rng() * 0.4)
          .applyMatrix4(car.frame.matrixWorld)
        f.p.addScaledVector(this.travel, -lag)
        f.v.set(side * (this.rng() * 10 - 2.8), this.rng() * 6 - 1.8, 12 + 13 * this.rng())
        f.v.applyQuaternion(car.root.quaternion).addScaledVector(this.travel, 0.79)
        f.age = lag - dt
        f.life = 0.079 + this.rng() * 0.064
        f.tint = tint
        f.kind = ionKind
        f.radius = 0.018 + this.rng() * 0.018
        f.expand = -0.085
        f.alpha = 1.38 * car.visibility
        f.light = 0
        f.gravity = 2
      }
    }

    if (!tyres) return
    this.up.set(0, 1, 0).applyQuaternion(car.root.quaternion)
    const road = alpine ? track.node(driver.s) : null
    const front = rain && !reduced && level === 1 && track.course.id === 'night' && driver.speed > 16
    // A rolling tread lifts a thin sheet even at launch. Scale with the
    // distance swept, reserving peak throughput for the fastest straights.
    const flow = clamp((driver.speed - 4) / 67)
    const profile = profiles[car.model]
    const day = (track.index === 1 || track.index === 3) && !track.inTunnel(driver.s)
    // Smoked rubber follows distance scrubbed. A fixed rate per second
    // would bury slow hairpins under several times as much smoke.
    const friction = car.hovering ? 0 : skid * clamp(driver.speed / 56, 0, 1.23)
    for (let wheel = 0; wheel < (front ? 4 : 2); wheel++) {
      const side = wheel % 2 ? 1 : -1
      const z = wheel < 2 ? profile.rearAxle : profile.frontAxle
      const x = profile.trackHalf * side
      const at = this.point.set(x, 0.074, z).applyMatrix4(car.footprint)
      const water = tireWater(track, driver.s - z, at.x, at.z, this.noise)
      // Keep the visible front sheet on the player's car. Distant rivals
      // need the extra pair of streams only when crossing deeper puddles.
      if ((water && !rain) || (wheel >= 2 && (!water || (slot !== 0 && water < 0.47)))) continue
      // Snow collects on the shoulder. On an icy bend only the tyres over
      // the actual frozen patch throw crystals, leaving the dry lane clear.
      let frost = 0
      if (road) {
        const offset = driver.offset + (at.x - driver.x) * road.rx + (at.z - driver.z) * road.rz
        const ice = storm ? iceAt(mod(driver.s - z, track.length), offset) : 0
        frost = Math.max(ice, smooth(1.35, 0.36, track.half - Math.abs(offset)))
      }
      // Lift fans scatter water and loose snow but never burn rubber.
      if (car.hovering && !water && !frost) continue
      const rate =
        amount *
        (wheel >= 2 ? 0.4 : 1) *
        (car.hovering ? 0.69 : 1) *
        (water ? flow * (121 + 122 * water) + 94 * friction : 124 * friction + 99 * frost * speed)
      const stream = base + wheel
      const count = this.emissions(stream, dt, rate)
      if (!count) continue
      // Sample the puddle under the tyre, then release the sheet from the
      // trailing outer shoulder. Keep the fan off the rim in a side view.
      if (water && !car.hovering) {
        const shoulder = side * profile.tireHalfWidth * 0.625
        at.set(x + shoulder, 0.046, z + profile.radius * 0.5).applyMatrix4(car.root.matrixWorld)
      } else if (car.footprint !== car.root.matrixWorld) at.set(x, 0.074, z).applyMatrix4(car.root.matrixWorld)
      for (let k = 0; k < count; k++) {
        const f = this.particle()
        const lag = (k + this.phase[stream]) / rate
        const powder = frost > 0 && (!friction || frost > this.rng())
        // Interleave ballistic flecks with a low, dense sheet. A random
        // choice here can leave entire wheel lengths without any mist.
        const layer = (this.layer[stream] = (this.layer[stream] + 1) % 3)
        const loose = !!water || powder
        const fine = !reduced && loose && layer < (powder ? 2 : 1)
        const spread = fine
          ? 3.1 + this.rng() * (3.9 + 4.7 * speed)
          : loose
            ? 1.6 + 2.15 * speed + 2.9 * this.rng()
            : 0.8 + (layer ? 2.19 : 4.62) * this.rng()
        let height = fine ? 1.2 + this.rng() * 5.4 : loose ? 1.2 + this.rng() * 2.2 : 1.52 + this.rng() * 2.93
        if (water) height *= (fine ? 0.73 : 0.48) * (0.67 + 0.33 * flow)
        f.p.copy(at).addScaledVector(this.travel, -lag)
        if (!fine) f.p.addScaledVector(this.up, water ? 0.054 : powder ? 0.098 : 0.128)
        f.v.set(side * spread, height, 0.67 + this.rng() * 1.7).applyQuaternion(car.root.quaternion)
        f.v.addScaledVector(this.travel, water ? 0.66 : powder ? 0.7 : 0.56)
        f.up.copy(this.up)
        f.age = lag - dt
        f.life = ((fine ? 0.14 : loose ? 0.22 : 0.43) + this.rng() * 0.17) * (level < 1 ? 0.68 : 1)
        f.tint = water ? (fine ? droplet : spray) : powder ? (fine ? crystal : snow) : day ? sunlit : smoke
        f.radius = fine ? (0.014 + this.rng() * 0.024) * (water ? 0.53 : 1) : water ? 0.81 : powder ? 0.62 : 0.63
        f.expand = fine ? 0 : loose ? 5.24 : layer ? 4.95 : 6.67
        f.alpha =
          (fine ? 1.39 : water ? 0.27 + 0.052 * water : powder ? 0.28 : 0.26 + 0.13 * speed) * car.visibility
        f.kind = fine ? 2 : (water ? 4 : powder ? 5 : 3) + this.rng()
        f.gravity = fine ? 13 : loose ? 2 : 0
        f.light = wheel < 2 ? (powered ? slot + 1 : -0.57 * driver.brake) : 0
      }
    }
  }

  sparks(car: Model, driver: Vehicle, force: number, level: number) {
    const side = driver.impactSide
    const angle = driver.yaw - driver.track.node(driver.s).yaw
    const corner = -(car.hovering ? 1.03 : 1.5) * clamp(side * Math.sin(angle) * 4, -1, 1)
    const count = Math.min(this.capacity - this.live, Math.ceil((6 + 30 * force) * level))
    for (let k = 0; k < count; k++) {
      const f = this.particle()
      f.p
        .set(
          side * (driver.halfWidth + 0.045),
          (car.hovering ? 0.39 : 0.17) + this.rng() * 0.46,
          corner + this.rng() - 0.5
        )
        .applyMatrix4(car.root.matrixWorld)
      const flare = this.rng()
      f.v.set(-side * this.rng() * 6, 0.8 + this.rng() * 5.8, 2 + this.rng() * 17)
      f.v.applyQuaternion(car.root.quaternion)
      f.tint = ember
      f.age = 0
      f.life = 0.14 + flare * 0.32
      f.radius = 0.019 + flare * 0.029
      f.expand = -0.052
      f.alpha = (1.1 + 0.89 * flare) * car.visibility
      f.kind = 2.25
      f.gravity = 17
      f.light = 0
    }
  }

  advance(dt: number, gravity: Vector3, rain: boolean, reduced: boolean) {
    if (!this.live) return
    // Every surviving cloud spans the same step. Only this frame's new
    // particles need their own partial-step drag coefficient.
    const frameDecay = Math.exp(-3 * dt)
    for (let j = this.live - 1; j >= 0; j--) {
      const f = this.pool[j]
      f.age += dt
      if (
        f.age >= f.life ||
        (!rain && (f.tint === spray || f.tint === droplet)) ||
        (reduced && f.kind === ionKind)
      ) {
        this.retire(j)
        continue
      }
      // Exact integration of linear drag and gravity. Only advance a newly
      // emitted particle by its fraction of this frame, including at 2x.
      const step = Math.min(dt, f.age)
      if (!step) continue
      const cloud = f.kind > 2.5
      const decay = cloud ? (step === dt ? frameDecay : Math.exp(-3 * step)) : 1
      const travel = cloud ? (1 - decay) / 3 : step
      const fall = cloud ? (step - travel) / 3 : 0.5 * step * step
      f.p.addScaledVector(f.v, travel).addScaledVector(gravity, f.gravity * fall)
      f.v.multiplyScalar(decay).addScaledVector(gravity, f.gravity * travel)
    }
  }
}
