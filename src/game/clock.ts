import { type Race, STEP } from './race'
import { Miss } from './techniques'
import { idleInput, type Input } from './vehicle'

const tickMs = STEP * 1000
const lights = 3 / STEP
const launchWindow = 0.2

/** Input samples use DOM high resolution timestamps. Consume them in order
 * even if a press and release both arrived between two paints. Simulation
 * time (including the lights) advances only in whole 120 Hz ticks. */
export class RaceClock {
  private readonly queue: { at: number; input: Input | 'reset' }[] = []
  private current = idleInput()
  private remaining = lights
  private cursor = 0
  private stopped = true
  private firstPress = false
  private miss = Miss.None

  constructor(
    readonly race: Race,
    private readonly capture?: (r: Race) => void,
    private readonly beep?: (light: number) => void
  ) {}

  get countdown() {
    return this.remaining * STEP
  }
  get signal(): 'wait' | 'press' | 'held' | 'normal' {
    if (this.miss) return 'normal'
    if (this.firstPress) return 'held'
    return this.countdown <= launchWindow ? 'press' : 'wait'
  }

  pause() {
    this.stopped = true
    this.queue.length = 0
    this.current = idleInput()
    if (this.remaining) this.miss = Miss.Paused
    this.race.interruptSkills()
  }

  resume(now: number) {
    this.stopped = false
    this.cursor = now
  }

  input(at: number, input: Input | 'reset') {
    if (this.stopped || this.race.result) return
    // A requestAnimationFrame timestamp may predate a DOM event handled
    // just before its callback. Do not put the sampled state before that edge.
    this.queue.push({ at: Math.max(at, this.queue.at(-1)?.at ?? this.cursor), input })
  }

  private read(until: number) {
    while (this.queue.length && this.queue[0].at <= until + 1e-6) {
      const { at, input } = this.queue.shift()!
      // A reset affects progress, scoring and the tape. Apply it just once,
      // at the same tick as the other inputs, without changing held pedals.
      if (input === 'reset') {
        if (!this.remaining) this.race.resetCar()
        continue
      }
      this.current = input
      if (!this.remaining || this.miss) continue
      const pressed = input.manualGas ?? input.gas > 0.1
      if (!this.firstPress && pressed) {
        this.firstPress = true
        const leftMs = this.remaining * tickMs - (at - this.cursor)
        if (leftMs > launchWindow * 1000 + 1e-6) this.miss = Miss.Early
        if (leftMs < 1e-6) this.miss = Miss.Late
      }
      if (this.firstPress && (!pressed || input.brake > 0.02 || input.handbrake)) this.miss = Miss.Released
    }
  }

  advance(now: number, assist: number) {
    if (this.stopped) return
    // Retain the existing catch-up limit after a long render stall.
    this.cursor = Math.max(this.cursor, now - 120)
    while (this.cursor + tickMs <= now + 1e-6 && !this.race.result) {
      this.read(this.cursor + tickMs)
      this.cursor += tickMs
      if (this.remaining) {
        this.remaining--
        if (this.remaining % (1 / STEP) === 0 || this.remaining === launchWindow / STEP) this.beep?.(this.countdown)
        if (!this.remaining) this.race.greenLight(this.miss || (this.firstPress ? Miss.None : Miss.Late))
      } else {
        this.race.step(this.current, assist)
        this.capture?.(this.race)
      }
    }
  }
}
