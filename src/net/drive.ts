import { STEP } from '../game/race'
import { idleInput, type Input } from '../game/vehicle'
import type { OnlineClient } from './client'
import { Prediction } from './prediction'
import type { Frame, Room } from './protocol'
import { raceLimits } from './simulation'

const period = 1000 * STEP
export class OnlineDrive {
  readonly prediction: Prediction
  readonly id: string
  private readonly tickLimit: number
  private sequence = 0
  private sent = -Infinity
  private last?: Input
  private lastStep = -360
  private light = 4
  private syncing = false
  constructor(
    private net: OnlineClient,
    room: Room
  ) {
    this.id = room.raceId!
    this.tickLimit = raceLimits(room.setup).ticks
    // Use the server's race UUID to give every driver the same failing lamps, even after reconnecting.
    const powerSeed = parseInt(this.id.slice(0, 4), 16) || 0
    this.prediction = new Prediction(room.setup, room.members, net.state.playerId, powerSeed)
  }
  get race() {
    return this.prediction.race
  }
  private tick() {
    const green = this.net.state.room?.greenAt
    if (green === undefined) return -360
    return Math.max(-360, Math.min(this.tickLimit, Math.floor((this.net.now - green) / period)))
  }
  sample(input: Input, assist: number, reset = false) {
    const room = this.net.state.room
    if (this.syncing || room?.raceId !== this.id || room.greenAt === undefined || room.phase === 'results') return
    const now = performance.now(),
      prev = this.last
    // Send digital edges immediately. Continuous analog changes share the 30 Hz samples.
    if (
      !reset &&
      prev &&
      now - this.sent < 1000 / 30 - 0.5 &&
      !!prev.manualGas === !!input.manualGas &&
      prev.handbrake === input.handbrake &&
      prev.nitro === input.nitro &&
      !!prev.gas === !!input.gas &&
      !!prev.brake === !!input.brake &&
      Math.sign(prev.steer) === Math.sign(input.steer)
    )
      return
    this.sent = now
    this.last = input
    this.lastStep = Math.max(this.lastStep, this.tick() + 1)
    const command = { seq: ++this.sequence, step: this.lastStep, input, assist, reset }
    this.prediction.queue(command)
    this.net.drive({ type: reset ? 'reset' : 'input', raceId: this.id, commands: [command] })
  }
  release() {
    this.last = undefined
    this.sample(idleInput(), 1)
  }
  interrupt() {
    if (this.syncing) return
    this.syncing = true
    this.prediction.resetConnection()
    this.last = undefined
  }
  receive(frame: Frame) {
    if (frame.raceId !== this.id || frame.cars.length !== this.race.all.length) return
    if (this.syncing) this.lastStep = frame.step
    this.sequence = Math.max(this.sequence, frame.ack)
    this.syncing = false
    this.prediction.receive(frame, performance.now())
  }
  advance(beep: (n: number) => void) {
    const tick = this.tick()
    if (!this.syncing) this.prediction.advance(tick, performance.now())
    const remaining = Math.max(0, -tick * STEP)
    const next = remaining <= 0.2 ? (remaining ? 0.2 : 0) : Math.ceil(remaining)
    if (next < this.light) {
      this.light = next
      beep(next)
    }
    return remaining
  }
}
