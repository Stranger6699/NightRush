import { STEP } from '../src/game/race'
import { idleInput } from '../src/game/vehicle'
import type { Command, ErrorCode, Frame, Member, Setup, Standing } from '../src/net/protocol'
import { raceLimits, raceSeed, Simulation } from '../src/net/simulation'

const tickMs = STEP * 1000
const bufferMs = 100
const silence = 0.25 / STEP

class Driver {
  private readonly queue: Command[] = []
  private releaseAt = Infinity
  readonly sim: Simulation
  ack = 0
  rank = 1
  dnf = false

  constructor(
    readonly member: Member,
    setup: Setup,
    seed: number
  ) {
    this.sim = new Simulation(setup, member.car, seed)
  }

  get total() {
    return this.dnf ? 0 : this.sim.race.player.finish
  }

  get done() {
    return this.dnf || this.total > 0
  }

  queueInput(batch: Command[], tick: number): ErrorCode | undefined {
    if (this.done) return 'phase'
    if (this.queue.length + batch.length > 128) return 'rate'
    let seq = this.queue.at(-1)?.seq ?? this.ack
    for (const cmd of batch) {
      if (cmd.seq <= seq) return 'stale'
      if (cmd.step > tick + silence) return 'invalid'
      seq = cmd.seq
    }
    // A delayed edge acts on the next unexecuted step. Never reorder edges,
    // even if a clock correction changed the client's target step.
    for (const cmd of batch) {
      cmd.step = Math.max(cmd.step, tick + 1, this.queue.at(-1)?.step ?? -Infinity)
      this.queue.push(cmd)
    }
  }

  release() {
    this.ack = this.queue.at(-1)?.seq ?? this.ack
    this.queue.length = 0
    this.releaseAt = Infinity
    this.sim.input(idleInput(), 1)
  }

  advance(tick: number) {
    while (this.queue.length && this.queue[0].step <= tick) {
      const cmd = this.queue.shift()!
      this.ack = cmd.seq
      this.sim.input(cmd.input, cmd.assist)
      if (cmd.reset && tick > 0) this.sim.reset()
      this.releaseAt = tick + silence
    }
    if (tick >= this.releaseAt) {
      this.sim.input(idleInput(), 1)
      this.releaseAt = Infinity
    }
    this.sim.step(tick)
  }
}

function order(a: Driver, b: Driver) {
  if (a.dnf !== b.dnf) return Number(a.dnf) - Number(b.dnf)
  if (a.total || b.total) return (a.total || Infinity) - (b.total || Infinity)
  // Drivers may be on circuits of very different lengths. Compare the
  // travelled route at the same race tick, not the local map odometers.
  return b.sim.race.distance() - a.sim.race.distance()
}

// Physics and deadlines share one fixed-step timeline. Only outgoing visual
// samples may be skipped when the event loop has to catch up.
export class Heat {
  private readonly drivers: Driver[]
  private deadline: number
  private tick = -3 / STEP
  private lastSnapshot = this.tick

  constructor(
    readonly id: string,
    readonly greenAt: number,
    setup: Setup,
    members: Member[]
  ) {
    this.deadline = raceLimits(setup).seconds
    const seed = raceSeed(id)
    this.drivers = members.map(member => new Driver(member, setup, seed))
  }

  private driver(id: string) {
    return this.drivers.find(d => d.member.playerId === id)!
  }

  input(id: string, batch: Command[]) {
    return this.driver(id).queueInput(batch, this.tick)
  }

  release(id: string, exited: boolean) {
    const d = this.driver(id)
    d.release()
    if (exited && !d.done) d.dnf = true
  }

  get done() {
    return this.drivers.every(d => d.done)
  }

  advance(now: number) {
    const target = Math.floor((now - this.greenAt - bufferMs) / tickMs + 1e-8)
    let changed = false
    while (this.tick < target && !this.done) {
      this.tick++
      for (const driver of this.drivers) {
        if (driver.done) continue
        driver.advance(this.tick)
        if (driver.total && driver.total <= this.deadline) {
          this.deadline = Math.min(this.deadline, driver.total + 90)
          changed = true
        } else if (this.tick * STEP >= this.deadline) {
          driver.dnf = true
          changed = true
        }
      }
    }
    const snapshot = Math.floor(this.tick / 6) > Math.floor(this.lastSnapshot / 6)
    if (snapshot) this.lastSnapshot = this.tick
    return { changed, snapshot }
  }

  private ranked() {
    const sorted = [...this.drivers].sort(order)
    sorted.forEach((d, i) => {
      d.rank = i && !order(d, sorted[i - 1]) ? sorted[i - 1].rank : i + 1
    })
    return sorted
  }

  standings(): Standing[] {
    return this.ranked().map(d => {
      const { playerId, name, car, seat } = d.member
      const race = d.sim.race
      return {
        playerId,
        name,
        car,
        seat,
        rank: d.rank,
        dnf: d.dnf,
        total: d.total,
        lapTimes: race.player.lapTimes.slice(0, d.total ? race.laps : race.laps - 1),
        rescues: race.dream?.rescues ?? 0,
      }
    })
  }

  snapshots(send: (id: string, frame: Frame) => void, only?: string) {
    this.ranked()
    const cars = this.drivers.map(d => ({
      ...d.sim.pose(),
      playerId: d.member.playerId,
      rank: d.rank,
      dnf: d.dnf,
    }))
    for (const d of this.drivers) {
      const id = d.member.playerId
      if (d.member.online && (!only || only === id))
        send(id, { type: 'snapshot', raceId: this.id, step: this.tick, ack: d.ack, cars, self: d.sim.snapshot() })
    }
  }
}
