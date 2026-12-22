import { cars, courses } from '../game/catalog'
import { Race, raceFields, STEP } from '../game/race'
import { riftGatesPerLap } from '../game/rift'
import { Miss } from '../game/techniques'
import { idleInput, type Input, physicsFields, poseFields } from '../game/vehicle'
import type { CarId, Setup } from './protocol'

// The race UUID survives reconnects. Host physics, prediction and presentation
// derive a shared set of portals and lamp failures without trusting client RNG.
export const raceSeed = (id: string) => parseInt(id.slice(0, 4), 16) || 0

const limits = [1, 2, 3].map(laps => ({
  seconds: 600 * laps,
  ticks: (600 * laps) / STEP,
  metres: Math.max(16_000, 13_000 * laps),
  riftLaps: 0,
}))
// A rift may reach the 12 km pass even when the grid is on a short circuit.
const riftLimits = limits.map((limit, index) => ({ ...limit, riftLaps: index + 1 }))
export const raceLimits = (setup?: Setup) =>
  setup?.mode === 'rift'
    ? riftLimits[setup.laps - 1]
    : limits[setup?.courseId === 'aurora' && setup.mode === 'race' ? setup.laps - 1 : 0]

/** Countdown and driving share one timeline. Feed every edge in receive order
 * before stepping the tick that consumes it, including edges at green. */
export class Simulation {
  readonly race: Race
  tick = -3 / STEP
  private current = idleInput()
  private assist = 1
  private pressed = false
  private miss = Miss.None

  constructor(setup: Setup, carId: CarId, powerSeed = 0) {
    const course = courses.findIndex(track => track.id === setup.courseId)
    const model = cars.findIndex(car => car.code === carId)
    this.race = new Race(
      { course, mode: setup.mode, laps: setup.laps, difficulty: 1, ...(setup.danger && { danger: true }) },
      model,
      undefined,
      { online: true, powerSeed }
    )
  }

  get signal(): 'wait' | 'press' | 'held' | 'normal' {
    if (this.miss) return 'normal'
    if (this.pressed) return 'held'
    return this.tick >= -0.2 / STEP ? 'press' : 'wait'
  }

  input(input: Input, assist: number) {
    this.current = input
    this.assist = assist
    if (this.tick >= 0 || this.miss) return
    const down = input.manualGas ?? input.gas > 0.1
    if (!this.pressed && down) {
      this.pressed = true
      if (this.tick < -0.2 / STEP) this.miss = Miss.Early
    }
    if (this.pressed && (!down || input.brake > 0.02 || input.handbrake)) this.miss = Miss.Released
  }

  reset() {
    if (this.tick >= 0 && !this.race.player.finish) this.race.resetCar()
  }

  step(tick: number) {
    this.tick = tick
    if (tick === 0) this.race.greenLight(this.miss || (this.pressed ? Miss.None : Miss.Late))
    if (tick > 0 && !this.race.player.finish) this.race.step(this.current, this.assist)
  }

  pose() {
    const race = this.race
    return {
      ...race.player.capturePose(),
      lap: race.lap,
      resets: race.resetCount,
      rescues: race.dream?.rescues ?? 0,
    }
  }

  snapshot() {
    return {
      tick: this.tick,
      input: { ...this.current },
      assist: this.assist,
      pressed: this.pressed,
      miss: this.miss,
      drive: this.race.captureDrive(),
    }
  }

  restore(state: SimulationState) {
    this.tick = state.tick
    this.current = state.input
    this.assist = state.assist
    this.pressed = state.pressed
    this.miss = state.miss
    this.race.restoreDrive(state.drive)
  }
}

export type Pose = ReturnType<Simulation['pose']>
export type SimulationState = ReturnType<Simulation['snapshot']>

const between = (n: number, min: number, max: number) => Number.isFinite(n) && n >= min && n <= max
const integer = (n: number, lo: number, hi: number) => Number.isInteger(n) && between(n, lo, hi)
const bounded = (n: number) => between(n, -1e7, 1e7)
const bit = (flag: unknown) => typeof flag === 'boolean'
const times = (list: number[], max: number, seconds: number) =>
  Array.isArray(list) && list.length <= max && list.every(time => between(time, 0, seconds + 1))

function validPose(
  pose: ReturnType<Race['player']['capturePose']>,
  lap: number,
  limit: ReturnType<typeof raceLimits>
) {
  if (!pose || !integer(lap, 1, limit.riftLaps || 3)) return false
  // Stage is discrete. Only the local route can translate it into a Track.
  if (limit.riftLaps) {
    const stage = pose.riftStage
    if (
      stage === undefined ||
      !integer(stage, (lap - 1) * riftGatesPerLap, lap * riftGatesPerLap) ||
      (pose.finish && stage !== limit.riftLaps * riftGatesPerLap) ||
      pose.rescueRemaining !== 0
    )
      return false
  } else if (pose.riftStage !== undefined) return false
  return (
    poseFields.every(key => bounded(pose[key])) &&
    bit(pose.boosting) &&
    between(pose.s, -200, limit.metres) &&
    between(pose.offset, -26, 26) &&
    between(pose.x, -5000, 5000) &&
    between(pose.y, -500, 500) &&
    between(pose.z, -5000, 5000) &&
    between(pose.heading, -7, 7) &&
    between(pose.steering, -1, 1) &&
    between(pose.brake, 0, 1) &&
    between(pose.throttle, 0, 1) &&
    between(pose.drift, 0, 1) &&
    between(pose.rpm, 0, 1) &&
    between(pose.speed, -14, 115) &&
    between(pose.rescueRemaining, 0, 0.6) &&
    between(pose.finish, 0, limit.seconds + 1)
  )
}

export function isPose(x: unknown, limit = raceLimits()): x is Pose {
  const p = x as Pose
  return (
    validPose(p, p?.lap, limit) &&
    integer(p.resets, 0, 100000) &&
    integer(p.rescues, 0, limit.riftLaps ? 0 : p.resets)
  )
}

export function isSimulationState(x: unknown, limit = raceLimits()): x is SimulationState {
  const s = x as SimulationState
  if (
    !s ||
    !s.input ||
    !s.drive ||
    !integer(s.tick, -360, limit.ticks) ||
    !bit(s.pressed) ||
    !integer(s.miss, Miss.None, Miss.Released) ||
    !integer(s.assist, 0, 2)
  )
    return false
  const { input: i, drive: d } = s
  const { driftExit: e, car, dream } = d
  if (
    !between(i.gas, 0, 1) ||
    !between(i.brake, 0, 1) ||
    !between(i.steer, -1, 1) ||
    !bit(i.handbrake) ||
    !bit(i.nitro) ||
    (i.manualGas !== undefined && !bit(i.manualGas)) ||
    (i.steerRate !== undefined && !between(i.steerRate, 0.6, 1.4))
  )
    return false
  if (
    !raceFields.every(key => bounded(d[key])) ||
    !integer(d.frame, 0, limit.ticks) ||
    !between(d.elapsed, 0, limit.seconds + 1) ||
    !between(d.progressSinceRescue, 0, limit.metres) ||
    !between(d.maxProgress, 0, limit.metres) ||
    !bit(d.started) ||
    !bit(d.wrongWay) ||
    (d.called !== null && !bounded(d.called)) ||
    !e ||
    !bit(e.spent) ||
    !bounded(e.duration) ||
    !bounded(e.remaining)
  )
    return false
  if (
    !validPose(car, d.lap, limit) ||
    !physicsFields.every(key => bounded(car[key])) ||
    !bit(car.depleted) ||
    !integer(car.gear, -1, 6) ||
    !between(car.nitro, 0, 100) ||
    !times(car.splits, 9, limit.seconds) ||
    !times(car.lapTimes, 3, limit.seconds)
  )
    return false
  if (dream === undefined) return car.rescueRemaining === 0
  if (
    limit.riftLaps ||
    !dream ||
    !integer(dream.rescues, 0, 100000) ||
    !integer(dream.resets, dream.rescues, 100000) ||
    (dream.lastRescueAt !== null && !bounded(dream.lastRescueAt)) ||
    !Array.isArray(dream.routes) ||
    dream.routes.length !== 2 ||
    !dream.routes.every(route => route === null || route === 'left' || route === 'right')
  )
    return false
  const recovery = dream.recovery
  if (car.rescueRemaining === 0) return recovery === null
  return !!recovery && integer(recovery.gap, 1, 2) && integer(recovery.until, d.frame + 1, d.frame + 72)
}
