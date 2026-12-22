import { cars, stockPaint } from '../game/catalog'
import { angleDiff, clamp, mix } from '../game/math'
import { type Race, STEP } from '../game/race'
import { poseFields, Vehicle } from '../game/vehicle'
import type { Command, Frame, Member, Setup } from './protocol'
import { type Pose, Simulation } from './simulation'

const tickMs = STEP * 1000
const delay = 0.1 / STEP
const maxPrediction = 0.5 / STEP
const silent = () => {}

class Remote {
  readonly samples: { tick: number; pose: Pose }[] = []

  constructor(readonly car: Vehicle) {}

  push(tick: number, pose: Pose) {
    const last = this.samples.at(-1)
    if (
      last &&
      (tick - last.tick > delay * 2 ||
        pose.resets !== last.pose.resets ||
        !!pose.rescueRemaining !== !!last.pose.rescueRemaining)
    )
      this.samples.length = 0
    this.samples.push({ tick, pose })
    if (this.samples.length > 8) this.samples.shift()
  }

  draw(at: number) {
    const samples = this.samples
    if (!samples.length) return
    while (samples.length > 2 && samples[1].tick <= at) samples.shift()
    const a = samples[0],
      b = samples[1] ?? a
    const fraction = a === b ? 1 : Math.max(0, (Math.min(at, b.tick + delay) - a.tick) / (b.tick - a.tick))
    const k = b.pose.finish || b.pose.rescueRemaining ? Math.min(1, fraction) : fraction
    const { car } = this
    for (const key of poseFields) {
      // Extrapolate displacement only. Never predict a remote driver's
      // finish, controls, rescue time, or wheel angle past the last sample.
      const spatial = key === 'x' || key === 'y' || key === 'z' || key === 's' || key === 'offset'
      car[key] = mix(a.pose[key], b.pose[key], spatial ? k : Math.min(k, 1))
    }
    car.heading = a.pose.heading + angleDiff(a.pose.heading, b.pose.heading) * Math.min(k, 1)
    const flags = k < 1 ? a.pose : b.pose
    car.boosting = flags.boosting
    car.finish = flags.finish
    car.online!.lap = flags.lap
  }
}

/** The local car always occupies renderer slot 0. The locked roster maps
 * player IDs to stable visual slots, even after a player retires or leaves. */
export class Prediction {
  readonly race: Race
  private readonly sim: Simulation
  private readonly others = new Map<string, Remote>()
  private pending: Command[] = []
  private next = 0
  private newest?: number
  private received = 0
  private displayTick?: number
  private lastDraw = 0

  constructor(
    setup: Setup,
    members: Member[],
    readonly playerId: string,
    powerSeed = 0
  ) {
    const self = members.find(m => m.playerId === playerId)!
    this.sim = new Simulation(setup, self.car, powerSeed)
    const race = (this.race = this.sim.race)
    for (const member of members) {
      const id = member.playerId
      const model = cars.findIndex(c => c.code === member.car)
      const car = member === self ? race.player : new Vehicle(race.track, model, race.all.length, member.name)
      car.name = member.name
      car.online = {
        playerId: id,
        seat: member.seat,
        paintJob: member.paintJob ?? stockPaint(cars[model]),
        lap: 1,
        rank: 1,
        distance: 0,
        dnf: false,
      }
      if (member === self) continue
      car.place(0)
      race.all.push(car)
      race.active.push(car)
      this.others.set(id, new Remote(car))
    }
  }

  get signal() {
    return this.sim.signal
  }

  get weak() {
    return this.race.onlineWeak
  }

  resetConnection() {
    this.pending.length = this.next = 0
    this.displayTick = this.newest = undefined
    for (const remote of this.others.values()) remote.samples.length = 0
    this.race.onlineWeak = true
  }

  queue(command: Command) {
    this.pending.push(command)
    if (this.pending.length > 256) {
      this.pending.shift()
      this.next = Math.max(0, this.next - 1)
    }
  }

  receive(frame: Frame, nowMs: number) {
    if (this.newest !== undefined && frame.step <= this.newest) return
    if (!!frame.self.drive.dream !== !!this.race.dream) return
    if (frame.self.drive.lap > this.race.laps || frame.cars.length !== this.race.all.length) return
    if (!this.race.all.every(car => frame.cars.some(pose => pose.playerId === car.online!.playerId))) return
    const self = frame.cars.find(c => c.playerId === this.playerId)
    if (!self || (!self.finish && !self.dnf && frame.self.tick !== frame.step)) return
    if (nowMs - this.received > 2 * delay * tickMs) {
      this.displayTick = undefined
      for (const remote of this.others.values()) remote.samples.length = 0
    }
    this.newest = frame.step
    this.received = nowMs
    this.race.onlineWeak = false
    for (const pose of frame.cars) {
      const remote = this.others.get(pose.playerId)
      if (!remote) continue
      remote.car.online!.rank = pose.rank
      remote.car.online!.dnf = pose.dnf
      remote.car.online!.distance = pose.s
      remote.push(frame.step, pose)
    }
    this.race.position = this.race.player.online!.rank = self.rank
    this.race.player.online!.dnf = self.dnf
    this.race.player.online!.distance = self.s
    const predicted = this.sim.tick
    this.sim.restore(frame.self)
    this.pending = this.pending.filter(cmd => cmd.seq > frame.ack)
    this.next = 0
    const listener = this.race.onEvent
    this.race.onEvent = silent
    try {
      this.run(Math.min(predicted, frame.step + maxPrediction))
    } finally {
      this.race.onEvent = listener
    }
  }

  private run(target: number) {
    if (this.race.player.online!.dnf) return
    for (let tick = this.sim.tick + 1; tick <= target && !this.race.player.finish; tick++) {
      while (this.next < this.pending.length && this.pending[this.next].step <= tick) {
        const cmd = this.pending[this.next++]
        this.sim.input(cmd.input, cmd.assist)
        if (cmd.reset && tick > 0) this.sim.reset()
      }
      this.sim.step(tick)
    }
    this.race.player.online!.lap = this.race.lap
  }

  advance(targetStep: number, nowMs: number) {
    // A resumed tab may be minutes behind. Wait for the full snapshot
    // instead of locally replaying a long stretch of unknown controls.
    const limit = (this.newest ?? -3 / STEP) + maxPrediction
    this.run(Math.min(targetStep, limit))
    if (this.newest === undefined) return
    const age = Math.max(0, nowMs - this.received) / tickMs
    this.race.onlineWeak = age > 2 * delay
    const ideal = this.newest + age - delay
    const next = (this.displayTick ?? ideal) + Math.max(0, nowMs - this.lastDraw) / tickMs
    this.lastDraw = nowMs
    // Follow server time with a bounded correction for arrival jitter.
    this.displayTick =
      this.displayTick === undefined
        ? ideal
        : Math.min(this.newest + delay, Math.max(this.displayTick, next + clamp(ideal - next, -0.5, 0.5)))
    for (const remote of this.others.values()) remote.draw(this.displayTick)
  }
}
