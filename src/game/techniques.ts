import { angleDiff } from './math'
import type { Input, Vehicle } from './vehicle'

export enum Miss {
  None,
  Early,
  Released,
  Late,
  Paused,
  ShortDrift,
  WideExit,
  Impact,
  Reverse,
  Brake,
}

/** A release spends the attempt, even when the driver is still sliding.
 * Reversing the wheel with the handbrake down can continue the same chain.
 * Only time spent earning new drift distance counts towards the 0.6 s. */
export class DriftExit {
  private duration = 0
  private remaining = 0
  private spent = false

  capture() {
    return { duration: this.duration, remaining: this.remaining, spent: this.spent }
  }

  restore(state: ReturnType<DriftExit['capture']>) {
    this.duration = state.duration
    this.remaining = state.remaining
    this.spent = state.spent
  }

  get ready() {
    return this.duration >= 0.6 - 1e-9
  }
  get correcting() {
    return this.remaining > 0
  }

  interrupt() {
    this.duration = this.remaining = 0
    this.spent = true
  }

  step(car: Vehicle, input: Input, valid: boolean, wrong: boolean, dt: number): 'exit' | Miss {
    if (this.spent) {
      if (car.drift < 0.2 && !input.handbrake) this.spent = false
      return Miss.None
    }
    if (car.collision > 0.28 || wrong || input.brake > 0.02) {
      const active = this.duration > 0 || this.correcting
      this.interrupt()
      if (!active) return Miss.None
      return wrong ? Miss.Reverse : input.brake > 0.02 ? Miss.Brake : Miss.Impact
    }
    if (input.handbrake) {
      if (this.correcting) {
        this.interrupt()
        return Miss.WideExit
      }
      if (valid) this.duration += dt
      else if (car.drift < 0.2) this.duration = 0
      return Miss.None
    }
    if (this.duration) {
      if (!this.ready) {
        this.interrupt()
        return Miss.ShortDrift
      }
      this.remaining = 0.4
      this.duration = 0
    } else if (this.correcting) this.remaining -= dt
    else return Miss.None
    const error = Math.abs(angleDiff(car.track.at(car.s).yaw, car.yaw))
    if (car.speed > 11 && error <= (Math.PI * 8) / 180) {
      this.interrupt()
      return 'exit'
    }
    if (this.remaining <= 1e-9) {
      this.interrupt()
      return Miss.WideExit
    }
    return Miss.None
  }
}
