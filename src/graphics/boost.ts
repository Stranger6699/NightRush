import { Color, Vector3 } from 'three'
import { paints } from '../game/catalog'
import { damp, mix, smooth } from '../game/math'
import type { Race } from '../game/race'
import type { Vehicle } from '../game/vehicle'

// Online cars on different laps can share the same part of a Dream
// circuit. The model's visibility accounts for the local track bank.
export function vehicleRange({ track, player }: Race, driver: Vehicle) {
  if (driver === player) return 0
  return Math.abs(driver.online ? track.delta(player.s, driver.s) : track.trafficDelta(player.s, driver.s))
}

// Preserve each paint's hue in the emissive pass. Give pearl, titanium
// and black a cool specular edge of their own instead of adding grey.
export const boostTints = paints.map(({ hex }) => {
  const paint = new Color(hex).convertLinearToSRGB()
  const peak = Math.max(paint.r, paint.g, paint.b)
  const chroma = peak - Math.min(paint.r, paint.g, paint.b)
  const ice = new Color(0.112 + 0.48 * peak, 0.163 + 0.708 * peak, 0.29 + 0.75 * peak)
  const hue = paint.multiplyScalar(1 / Math.max(0.001, peak))
  return ice.lerp(hue.clone().multiply(hue).lerp(hue, 0.42), smooth(0.1, 0.45, chroma))
})

// Both the warm flame and its reflection follow the recorded gear cut.
export function backfire(driver: Vehicle) {
  if (driver.gear < 2 || driver.throttle <= 0.75 || driver.brake > 0) return 0
  return smooth(0.1, 0.17, driver.shiftTimer) * (1 - 0.35 * smooth(0.18, 0.2, driver.shiftTimer))
}

/** One response per car, shared by the jets, the road and the chase lens.
 * Keep the short ignition separate from sustained thrust. Changing from a
 * pad to held nitro without a gap must not kick the camera a second time. */
export class BoostEnvelope {
  power = 0
  ignition = 0
  light = 0
  // Distance through the air stays positive even across a lap boundary
  // or when driving forward against the direction of the course.
  travel = 0
  airspeed = 0
  // Pressure at the nose, canopy and trailing wake. The engine can cut
  // while the air already moving over the car is still visible.
  readonly barrier = new Vector3()
  private intake = 0
  private sweep = 1
  private active?: boolean
  private age = 0
  private impulse = 0

  // Both the light on the panels and the detached bow wave use this
  // plane, in metres along the chassis. At rest it is past the bumper.
  get front() {
    return mix(-3.5, 3.67, this.sweep)
  }

  reset() {
    this.active = undefined
    this.sweep = 1
    this.intake = 0
    this.barrier.setScalar(0)
    this.travel = this.airspeed = 0
    this.power = this.ignition = this.light = this.impulse = this.age = 0
  }

  private advanceAir(target: number, dt: number) {
    const air = this.barrier
    if (!target && !this.intake && !air.z) return
    // Exact integration of four consecutive dampers. The inlet smooths
    // the first frame. The other three stages pass that pressure aft,
    // even if the driver releases early or taps again during the fade.
    const t = dt * (target > this.intake ? 16.5 : 11.8)
    const k = Math.exp(-t)
    const inlet = this.intake - target
    const nose = air.x - target
    const roof = air.y - target
    const tail = air.z - target
    this.intake = target + k * inlet
    air.set(
      target + k * (nose + t * inlet),
      target + k * (roof + t * (nose + (t * inlet) / 2)),
      target + k * (tail + t * (roof + (t / 2) * (nose + (t * inlet) / 3)))
    )
    if (!target && Math.max(this.intake, air.x, air.y, air.z) < 0.001) {
      this.intake = 0
      air.setScalar(0)
    }
  }

  update(driver: Vehicle, dt: number, reduced: boolean, finished = false) {
    const active = driver.powered && !finished
    const target = !active ? 0 : driver.boosting ? 1 : driver.skillBoost ? 0.96 : 0.82
    if (this.active === undefined || reduced) {
      // A replay seek can land in the middle of a jet, even when paused.
      this.travel = driver.s
      this.airspeed = Math.max(0, driver.speed)
      this.power = target
      this.intake = reduced ? 0 : target
      this.barrier.setScalar(this.intake)
      this.sweep = 1
      this.impulse = this.ignition = 0
    } else {
      if (dt <= 0) return
      const speed = Math.max(0, driver.speed)
      this.travel += speed * dt
      this.airspeed = damp(this.airspeed, speed, 15, dt)
      if (active && !this.active && this.sweep === 1) {
        this.impulse = (1 - Math.max(this.power, this.barrier.y)) * target
        this.age = 0
        if (this.impulse > 0.45) this.sweep = 0
      }
      this.age += dt
      // A brief tap releases the engine, but the existing front keeps
      // travelling. A second tap cannot snap it back to the bumper.
      if (this.sweep < 1) this.sweep = Math.min(1, this.age / 0.36)
      if (this.age >= 0.32) this.impulse = 0
      else if (!active) this.impulse = damp(this.impulse, 0, 29, dt)
      this.ignition = this.impulse * smooth(0, 0.045, this.age) * (1 - smooth(0.065, 0.32, this.age))
      this.advanceAir(target, dt)
      this.power = damp(this.power, target, active ? 34 : driver.brake > 0 ? 41 : 20, dt)
      if (this.power < 0.015) this.power = 0
    }
    this.active = active
    // Negative values select amber spill on an unboosted shift.
    const flare = reduced || finished || this.power ? 0 : backfire(driver)
    this.light = flare ? -0.43 * flare : this.power * (1 + 0.24 * this.ignition)
  }
}
