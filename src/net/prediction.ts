import { cars, stockPaint } from '../game/catalog'
import { angleDiff, clamp, mix } from '../game/math'
import { type Race, STEP } from '../game/race'
import type { Track } from '../game/track'
import { poseFields, Vehicle } from '../game/vehicle'
import type { Command, Frame, Member, Setup } from './protocol'
import { type Pose, Simulation } from './simulation'

const tickMs = STEP * 1000
const delay = 0.1 / STEP
const maxPrediction = 0.5 / STEP
const silent = () => {}
type Sample = { tick: number; pose: Pose }

class Remote {
  readonly samples: Sample[] = []

  constructor(
    readonly car: Vehicle,
    private readonly rift: Race['rift']
  ) {
    rift?.restore(car, 0)
  }

  push(tick: number, pose: Pose) {
    const last = this.samples.at(-1)
    if (
      last &&
      (tick - last.tick > delay * 2 ||
        pose.resets !== last.pose.resets ||
        !!pose.rescueRemaining !== !!last.pose.rescueRemaining)
    )
      this.samples.length = 0
    else if (last && last.pose.riftStage !== pose.riftStage) this.crossing(last, tick, pose)
    this.samples.push({ tick, pose })
    while (this.samples.length > 8) this.samples.shift()
  }

  // A 20 Hz packet interval can cover several metres on either side of a
  // rift. Insert two poses at the same instant so the buffered car reaches
  // the opening and accelerates out of it without blending map coordinates.
  private crossing(last: Sample, tick: number, b: Pose) {
    const a = last.pose
    if (!this.rift || a.riftStage === undefined || b.riftStage !== a.riftStage + 1) return
    const gate = this.rift.gates[a.riftStage]
    const before = gate.s - a.s
    const after = b.s - gate.targetS
    if (before <= 0 || after <= 0) return
    const k = before / (before + after)
    const at = mix(last.tick, tick, k)
    if (at <= last.tick || at >= tick) return
    const lane = mix(a.offset / gate.from.half, b.offset / gate.to.half, k)
    const entry = angleDiff(gate.from.at(a.s).yaw, a.heading)
    const exit = angleDiff(gate.to.at(b.s).yaw, b.heading)
    const angle = entry + angleDiff(entry, exit) * k
    const spin = mix(a.spin, b.spin, k)
    const add = (pose: Pose, track: Track, s: number) => {
      const offset = lane * track.half
      const { x, y, z, pitch, yaw } = track.at(s, offset)
      this.samples.push({ tick: at, pose: { ...pose, x, y, z, s, offset, pitch, spin, heading: yaw + angle } })
    }
    add(a, gate.from, gate.s)
    add(b, gate.to, gate.targetS)
  }

  draw(at: number) {
    const samples = this.samples
    if (!samples.length) return
    while (samples.length > 2 && samples[1].tick <= at) samples.shift()
    let a = samples[0],
      b = samples[1] ?? a
    // A packet exactly on the threshold needs no intermediate samples.
    if (a.pose.riftStage !== b.pose.riftStage) {
      if (at < b.tick) b = a
      else a = b
    }
    const fraction = a === b ? 1 : Math.max(0, (Math.min(at, b.tick + delay) - a.tick) / (b.tick - a.tick))
    let k = b.pose.finish || b.pose.rescueRemaining ? Math.min(1, fraction) : fraction
    // On packet loss, coast up to the opening. Only a confirmed crossing
    // can move an opponent onto the next track.
    if (k > 1 && this.rift && b.pose.s > a.pose.s) {
      const gate = this.rift.gates[b.pose.riftStage!]
      if (gate) k = Math.min(k, Math.max(1, (gate.s - a.pose.s) / (b.pose.s - a.pose.s)))
    }
    const { car } = this
    if (this.rift && car.riftStage !== a.pose.riftStage) this.rift.restore(car, a.pose.riftStage!)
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
      this.others.set(id, new Remote(car, race.rift))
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
    if (self.riftStage !== frame.self.drive.car.riftStage) return
    if (nowMs - this.received > 2 * delay * tickMs) {
      this.displayTick = undefined
      for (const remote of this.others.values()) remote.samples.length = 0
    }
    this.newest = frame.step
    this.received = nowMs
    this.race.onlineWeak = false
    const route = this.race.rift
    for (const pose of frame.cars) {
      const remote = this.others.get(pose.playerId)
      const driver = (remote?.car ?? this.race.player).online!
      driver.rank = pose.rank
      driver.dnf = pose.dnf
      driver.distance = route ? route.distance(pose.s, pose.riftStage!) : pose.s
      remote?.push(frame.step, pose)
    }
    this.race.position = self.rank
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
