import type { DreamResult } from './dream'
import { angleDiff, clamp, mix } from './math'
import { Race, STEP } from './race'

// Five physics ticks per pose (24 Hz). Keep the controls at 120 Hz so a tap
// shorter than one pose can still light the brake lamps or fire the exhaust.
const TICKS = 5
const INTERVAL = TICKS * STEP
const PAGE = 96 // Allocate four seconds at a time.
const BOOST = 1,
  PAD = 2,
  SKILL = 128
const PACKET = 3 // Gear and switches, brake pressure, throttle opening.
const INPUTS = TICKS * PACKET

// Positions are sampled in world space, including collisions and lateral motion.
// Wheel spin is unwrapped. It can advance by several turns in one interval.
const linear = [
  'x',
  'y',
  'z',
  's',
  'offset',
  'pitch',
  'lean',
  'suspension',
  'speed',
  'steering',
  'slip',
  'spin',
  'yawRate',
  'drift',
  'rpm',
  'nitro',
  'throttle',
  'collision',
  'immunity',
  'brake',
] as const
const HEADING = linear.length
const SHIFT = HEADING + 1
const PAD_TIME = SHIFT + 1
const STRIDE = PAD_TIME + 1
const X = linear.indexOf('x'),
  Z = linear.indexOf('z')
const SPEED = linear.indexOf('speed'),
  HIT = linear.indexOf('collision'),
  RESET = linear.indexOf('immunity')

// Dream frames share one immutable snapshot between route changes and
// recoveries. Independent end times let overlapping falls play at any rate.
type DreamPose = DreamResult & { rescueEnds: number[]; lastRescueAt: number; distance: number }

// Each frame uses 34 + cars × (23 × 4 + 16) bytes outside Dream Race.
function page(cars: number, frames: number, dream: boolean) {
  return {
    time: new Float64Array(frames),
    ticks: new Uint8Array(frames),
    cuts: new Uint8Array(frames),
    speed: new Float32Array(frames * TICKS),
    poses: new Float32Array(frames * cars * STRIDE),
    controls: new Uint8Array(frames * cars * INPUTS),
    damage: new Uint8Array(frames * cars),
    wake: new Uint8Array(frames * 4),
    dream: dream ? new Array<DreamPose>(frames) : undefined,
  }
}

const gear = (switches: number) => ((switches >> 2) & 7) - 1
const pedal = (value: number, byte: number) => (Math.round(value * 255) === byte ? value : byte / 255)

function phase(elapsed: number, duration: number, ticks: number) {
  if (!duration) return 0
  // The finish time is interpolated, while its pose is the final physics
  // state. Only shorten that last tick, leaving preceding ticks in sync.
  const full = (ticks - 1) * STEP
  if (duration > full && duration < ticks * STEP - 1e-9) {
    return (elapsed <= full ? elapsed / STEP : ticks - 1 + (elapsed - full) / (duration - full)) / ticks
  }
  return elapsed / duration
}

/** A bounded, seekable recording. The view only shares immutable course
 * geometry with the race. No physics steps, scores or events run on seek. */
export class RaceTape {
  readonly view: Race
  private readonly pages: ReturnType<typeof page>[] = []
  private readonly controls: Uint8Array
  private readonly pending: Float32Array
  private readonly speed = new Float32Array(TICKS)
  private readonly damage: Uint8Array
  private readonly wake = new Uint8Array(4)
  private dreamPose?: DreamPose
  // Exact timing survives Float32 pose quantisation and the shortened
  // final tick. Even two cars crossing in the same tick have a stable order.
  private readonly timing: { splits: number[]; gates: number[]; finish: number; out: number }[] = []
  private readonly window: number
  private readonly capacity: number
  private first = 0
  private size = 0
  private ticks = 0
  private lastTick = -Infinity
  private latest = 0

  constructor(race: Race) {
    // At 40 m/s a 36 km race takes fifteen minutes. Allocate pages only
    // as needed, keeping the usual eight minutes for shorter events.
    const metres = race.rift?.length ?? race.length
    this.window = race.setup.mode === 'race' || race.rift ? clamp(Math.round(metres / 40), 8 * 60, 15 * 60) : 8 * 60
    this.capacity = Math.round(this.window / INTERVAL) + 1
    this.view = new Race({ ...race.setup }, race.player.model, undefined, { powerSeed: race.powerSeed })
    this.controls = new Uint8Array(race.all.length * INPUTS)
    this.pending = new Float32Array(race.all.length * STRIDE)
    this.damage = new Uint8Array(race.all.length)
    for (const [i, car] of race.all.entries()) {
      this.timing.push({ splits: [], gates: [], finish: 0, out: 0 })
      this.view.all[i].model = car.model
      this.view.all[i].name = car.name
      this.view.all[i].gridSlot = car.gridSlot
    }
    this.capture(race)
    this.seek(this.start)
  }

  get start() {
    return this.timeAt(0)
  }
  get end() {
    return this.latest
  }

  private timeAt(index: number) {
    const slot = (this.first + index) % this.capacity
    return this.pages[Math.floor(slot / PAGE)].time[slot % PAGE]
  }

  capture(race: Race) {
    const time = race.elapsed
    if (time <= this.lastTick || !Number.isFinite(time)) return
    const cars = race.all
    const dt = time - this.lastTick
    const maxMove = Math.max(9, dt * 140 + 1)
    const prior = this.dreamPose
    let rescueChange = false
    let cuts = 0,
      impact = false
    if (this.size)
      for (let i = 0; i < cars.length; i++) {
        const v = cars[i],
          j = i * STRIDE
        // Always cut on a gate, even if two courses happen to overlap in
        // world space. Each rival can cross on a different physics tick.
        if (v.riftStage > this.timing[i].gates.length) cuts |= 1 << i
        if (prior && !!prior.rescueEnds[i] !== !!v.rescueRemaining) {
          rescueChange = true
          if (!v.rescueRemaining) cuts |= 1 << i
        }
        if (
          Math.round(15 * v.damageLeft) !== (this.damage[i] & 15) ||
          Math.round(15 * v.damageRight) !== this.damage[i] >> 4 ||
          (v.eliminatedAt && !this.timing[i].out)
        )
          impact = true
        const dx = v.x - this.pending[j + X],
          dz = v.z - this.pending[j + Z]
        // Resets can move a car sideways only, or jump back to the track after
        // reversing. Cut just that vehicle and leave nearby cars in motion.
        if (v.immunity > this.pending[j + RESET] + 0.0001 || dx * dx + dz * dz > maxMove * maxMove) cuts |= 1 << i
        // A side swipe may displace the car without a large loss of speed.
        const touching = v.collision > 0 || this.pending[j + HIT] > 0
        const pushed = touching && Math.abs(Math.hypot(dx, dz) - Math.abs(v.speed) * dt) > 0.05
        const impulse = Math.abs(v.speed - this.pending[j + SPEED]) > Math.max(1, dt * 60)
        if (pushed || impulse || Math.abs(v.yawRate) > 5 || v.collision > this.pending[j + HIT] + 0.04)
          impact = true
      }
    const dream = race.dream
    const dreamChange =
      dream &&
      (!prior ||
        rescueChange ||
        prior.resets !== dream.resets ||
        prior.routes[0] !== dream.routes[0] ||
        prior.routes[1] !== dream.routes[1])
    if (dreamChange && prior) {
      // Consecutive manual resets may have identical immunity. Explicitly
      // cut on landing even when the old and new poses are very close.
      if (!dream.rescueRemaining && prior.resets !== dream.resets) cuts |= 1
      else impact = true
    }
    // Preserve both sides of a collision. Without the preceding pose the car
    // starts slowing and turning away before it actually reaches the wall.
    if ((impact || cuts) && this.ticks) this.commit(this.lastTick, 0)
    if (dreamChange) {
      this.dreamPose = {
        ...dream.result(),
        distance: race.player.s,
        rescueEnds: cars.map(car => (car.rescueRemaining ? time + car.rescueRemaining : 0)),
        lastRescueAt: dream.lastRescueAt,
      }
    }
    this.speed[this.ticks] = race.player.speed
    this.wake[0] = race.draftTarget
    this.wake[1] = Math.round(255 * race.wake)
    this.wake[2] = Math.round(255 * race.draft)
    this.wake[3] = Math.round(race.player.skillBoost / STEP)
    for (let i = 0; i < cars.length; i++) {
      const v = cars[i],
        base = i * STRIDE
      for (let j = 0; j < linear.length; j++) this.pending[base + j] = v[linear[j]]
      this.pending[base + HEADING] = v.heading
      this.pending[base + SHIFT] = v.shiftTimer
      this.pending[base + PAD_TIME] = v.padBoost
      this.damage[i] = Math.round(15 * v.damageLeft) | (Math.round(15 * v.damageRight) << 4)
      const timing = this.timing[i]
      timing.out = v.eliminatedAt
      timing.finish = v.finish
      while (timing.gates.length < v.riftStage) timing.gates.push(time)
      while (timing.splits.length < v.splits.length) timing.splits.push(v.splits[timing.splits.length])
      const input = i * INPUTS + this.ticks * PACKET
      // Three boost switches, three gear bits (-1 to 6), two impact-side bits.
      this.controls[input] =
        (v.boosting ? BOOST : 0) |
        (v.padBoost > 0 ? PAD : 0) |
        ((v.gear + 1) << 2) |
        ((v.impactSide + 1) << 5) |
        (v.skillBoost > 0 ? SKILL : 0)
      this.controls[input + 1] = Math.round(clamp(v.brake) * 255)
      this.controls[input + 2] = Math.round(clamp(v.throttle) * 255)
    }
    this.lastTick = time
    this.ticks++
    if (
      !this.size ||
      cuts ||
      impact ||
      race.result ||
      this.ticks === TICKS ||
      time - this.latest >= INTERVAL - 1e-8
    ) {
      this.commit(time, cuts)
    }
  }

  private commit(time: number, cuts: number) {
    while (this.size && (this.size === this.capacity || time - this.start > this.window + 1e-8)) {
      this.first = (this.first + 1) % this.capacity
      this.size--
    }
    const slot = (this.first + this.size) % this.capacity
    const block = Math.floor(slot / PAGE),
      frame = slot % PAGE
    const data = (this.pages[block] ??= page(
      this.view.all.length,
      Math.min(PAGE, this.capacity - block * PAGE),
      !!this.view.dream
    ))
    data.time[frame] = time
    data.ticks[frame] = this.ticks
    data.cuts[frame] = cuts
    data.speed.set(this.speed, frame * TICKS)
    data.controls.set(this.controls, frame * this.controls.length)
    data.poses.set(this.pending, frame * this.pending.length)
    data.damage.set(this.damage, frame * this.damage.length)
    data.wake.set(this.wake, frame * 4)
    if (data.dream && this.dreamPose) data.dream[frame] = this.dreamPose
    this.ticks = 0
    this.latest = time
    this.size++
  }

  /** Seek by absolute race time. Timestamps also cover the fractional finish
   * tick, resets between samples, and the seam of the rolling buffer. */
  seek(seconds: number): Race {
    const time = Number.isNaN(seconds) ? this.start : clamp(seconds, this.start, this.end)
    let lo = 0,
      hi = this.size - 1
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1
      if (this.timeAt(mid) <= time) lo = mid
      else hi = mid - 1
    }
    const left = (this.first + lo) % this.capacity
    const right = lo === this.size - 1 ? left : (left + 1) % this.capacity
    const a = this.pages[Math.floor(left / PAGE)],
      b = this.pages[Math.floor(right / PAGE)]
    const ia = left % PAGE,
      ib = right % PAGE
    const from = a.time[ia],
      to = b.time[ib]
    const fraction = phase(time - from, to - from, b.ticks[ib])
    const cars = this.view.all
    this.view.elapsed = time
    this.view.draftTarget = a.wake[ia * 4]
    this.view.wake = a.wake[ia * 4 + 1] / 255
    this.view.draft = a.wake[ia * 4 + 2] / 255
    this.view.active.length = 0
    for (let i = 0; i < cars.length; i++) {
      const car = cars[i],
        ca = ia * cars.length + i,
        cb = ib * cars.length + i
      if (a.dream) car.rescueRemaining = Math.max(0, a.dream[ia].rescueEnds[i] - time)
      const x = ca * STRIDE,
        y = cb * STRIDE
      const k = b.cuts[ib] & (1 << i) ? 0 : fraction
      for (let j = 0; j < linear.length; j++) {
        car[linear[j]] = mix(a.poses[x + j], b.poses[y + j], k)
      }
      const heading = a.poses[x + HEADING]
      car.heading = heading + angleDiff(heading, b.poses[y + HEADING]) * k
      const progress = k * b.ticks[ib]
      const tick = Math.floor(progress + 1e-8)
      if (i === 0) {
        const v0 = tick ? b.speed[ib * TICKS + tick - 1] : a.speed[ia * TICKS + a.ticks[ia] - 1]
        const v1 = tick < b.ticks[ib] ? b.speed[ib * TICKS + tick] : v0
        car.speed = mix(v0, v1, Math.max(0, progress - tick))
      }
      const previous = ca * INPUTS + (a.ticks[ia] - 1) * PACKET
      const next = cb * INPUTS + (b.ticks[ib] - 1) * PACKET
      const inputs = tick ? b.controls : a.controls
      const input = tick ? cb * INPUTS + (tick - 1) * PACKET : previous
      const state = inputs[input]
      car.brake = pedal(car.brake, inputs[input + 1])
      car.throttle = pedal(car.throttle, inputs[input + 2])
      car.gear = gear(state)
      car.impactSide = ((state >> 5) & 3) - 1
      car.skillBoost =
        state & SKILL
          ? Math.max(STEP, a.wake[ia * 4 + 3] * STEP - (time - from), b.wake[ib * 4 + 3] * STEP + (to - time))
          : 0
      car.damageLeft = (a.damage[ca] & 15) / 15
      car.damageRight = (a.damage[ca] >> 4) / 15
      const timing = this.timing[i]
      if (this.view.rift) {
        let stage = 0
        while (timing.gates[stage] <= time) stage++
        this.view.rift.restore(car, stage)
      }
      car.eliminatedAt = timing.out <= time ? timing.out : 0
      car.finish = timing.finish <= time ? timing.finish : 0
      // Reversing over a split does not undo it. Seeking backwards does.
      car.splits.length = car.lapTimes.length = 0
      for (const at of timing.splits) {
        if (at > time) break
        const n = car.splits.push(at)
        if (n % 3 === 0) car.lapTimes.push(at - (car.splits[n - 4] ?? 0))
      }
      if (!car.eliminatedAt) this.view.active.push(car)
      const oldGear = gear(a.controls[previous])
      if (oldGear === gear(b.controls[next])) car.shiftTimer = mix(a.poses[x + SHIFT], b.poses[y + SHIFT], k)
      else if (car.gear === oldGear) car.shiftTimer = a.poses[x + SHIFT] - (time - from)
      else car.shiftTimer = b.poses[y + SHIFT] + (to - time)
      car.boosting = !!(state & BOOST)
      const padA = a.poses[x + PAD_TIME],
        padB = b.poses[y + PAD_TIME]
      if (!(state & PAD)) car.padBoost = 0
      else if (padA && padB) car.padBoost = mix(padA, padB, k)
      else if (padA) car.padBoost = Math.max(0.0001, padA - (time - from))
      else car.padBoost = padB ? padB + (to - time) : 1.2
    }
    const player = this.view.player
    if (this.view.dream && a.dream) {
      const pose = a.dream[ia]
      this.view.dream.restore(pose)
      // A Float32 sample on a long lap can round an exact 110 m approach
      // up to the next 5 m HUD step. Keep the cut's full-precision distance
      // while the car is held and on the exact tick it returns to the road.
      if (player.rescueRemaining || time === pose.lastRescueAt) player.s = pose.distance
      this.view.dream.awake = !!player.finish
    }
    this.view.lap = 1 + player.lapTimes.length
    if (!this.view.elimination) this.view.lap = Math.min(this.view.lap, this.view.laps)
    this.view.lapStart = player.splits[3 * (this.view.lap - 1) - 1] ?? 0
    this.view.timeInLap = time - this.view.lapStart
    this.view.bestLap = player.lapTimes.length ? Math.min(...player.lapTimes) : 0
    this.view.position = player.eliminatedAt ? this.view.active.length + 1 : this.view.order.indexOf(player) + 1
    return this.view
  }
}
