import { cars, isHoverBike, type PaintJob } from './catalog'
import { hazardAhead, iceAt } from './auroraDanger'
import { angleDiff, clamp, damp, mix, mod, smooth, wrap, TAU } from './math'
import type { Track } from './track'
import { burstDuration, draftLine, dreamLines, racingLine, strategies, wakeStrength } from './strategy'

export type Input = {
  gas: number
  manualGas?: boolean
  brake: number
  steer: number
  steerRate?: number
  handbrake: boolean
  nitro: boolean
}
export const idleInput = (): Input => ({ gas: 0, brake: 0, steer: 0, handbrake: false, nitro: false })

// Only the local driver needs the non-visual integrator state. Keep the two
// allowlists explicit so restoring a packet cannot replace methods or track.
export const poseFields = [
  's',
  'offset',
  'x',
  'y',
  'z',
  'heading',
  'slip',
  'speed',
  'steering',
  'pitch',
  'lean',
  'suspension',
  'spin',
  'drift',
  'brake',
  'throttle',
  'rpm',
  'padBoost',
  'skillBoost',
  'damageLeft',
  'damageRight',
  'rescueRemaining',
  'finish',
] as const
export const physicsFields = [
  'yawRate',
  'nitro',
  'gear',
  'shiftTimer',
  'immunity',
  'collision',
  'impactSide',
  'impactDelay',
  'lastPad',
  'railDelay',
  'reverseHold',
  'recovery',
] as const

// Stable seat markers on the leaderboards, independent of the driver's car.
export const seatPaint = [2, 1, 4, 6, 5] as const
export type OnlineDriver = {
  playerId: string
  seat: number
  rank: number
  distance: number
  lap: number
  dnf: boolean
  paintJob: PaintJob
}

export type Trigger =
  | 'launch'
  | 'exit'
  | 'miss'
  | 'draft'
  | 'turn'
  | 'hazard'
  | 'warning'
  | 'elimination'
  | 'pad'
  | 'boost'
  | 'impact'
  | 'shift'
  | 'drift'
  | 'bank'
  | 'lap'
  | 'finish'
  | 'sector'
  | 'pass'
  | 'reset'
  | 'rift'
  | 'dreamRadio'
  | 'dreamFall'
export type Emit = (name: Trigger, value?: number) => void
const ratios = [0.21, 0.35, 0.5, 0.66, 0.83, 1.1]
// The assisted player and the route-following AI share traction limits.
const iceDrive = (ice: number) => 1 - 0.22 * ice
const iceBraking = (ice: number) => 1 - 0.46 * ice
const iceGrip = (ice: number) => 1 - 0.43 * ice
const iceResponse = (ice: number) => 1 - 0.56 * ice
const riftLookAhead = 0.2
const paceLevels = [
  { pace: 0.828, duel: 0.89, corner: 58, launch: 1.91, duration: 1.2 },
  { pace: 0.928, duel: 1.02, corner: 60.5, launch: 1.27, duration: 1.72 },
  { pace: 1.023, duel: 1.043, corner: 68, launch: 0.71, duration: 1.9 },
]

/** SI units, with yaw zero looking down -Z. Angles increase clockwise on the map.
 * Movement follows the velocity vector, independently of the chassis slip angle.
 * The centre line is used for progress, barrier contacts and optional steering help.
 */
export class Vehicle {
  online?: OnlineDriver
  // -1 keeps ordinary poses (including packets for older peers) unchanged.
  riftStage = -1
  // Solo contact fallback for an exit with no car-width opening.
  riftClearance = 0
  s = 0
  offset = 0
  x = 0
  y = 0
  z = 0
  speed = 0
  steering = 0
  heading = 0
  slip = 0
  pitch = 0
  lean = 0
  suspension = 0
  spin = 0
  yawRate = 0
  drift = 0
  nitro = 65
  boosting = false
  brake = 0
  throttle = 0
  gear = 1
  rpm = 0.15
  shiftTimer = 0
  padBoost = 0
  skillBoost = 0
  damageLeft = 0
  damageRight = 0
  eliminatedAt = 0
  rescueRemaining = 0
  immunity = 0
  collision = 0
  impactSide = 0
  impactDelay = 0
  lastPad = -1000
  private railDelay = 0
  private reverseHold = 0
  private recovery = 0
  private depleted = false
  finish = 0
  gridSlot = 0
  readonly splits: number[] = []
  lapTimes: number[] = []
  get powered() {
    return this.boosting || this.padBoost > 0 || this.skillBoost > 0
  }
  get yaw() {
    return this.heading + this.slip
  }
  get spec() {
    return cars[this.model]
  }
  get kmh() {
    return Math.round(Math.abs(this.speed) * 3.6)
  }
  // The garage quotes total grip at rated speed. The wing's contribution
  // grows with airspeed squared and is capped during a nitro burst.
  get grip() {
    const spec = this.spec
    if (!('aeroGrip' in spec)) return spec.grip
    return spec.grip - spec.aeroGrip * (1 - clamp(((this.speed * 3.6) / spec.top) ** 2))
  }
  get halfLength() {
    return this.spec.halfLength
  }
  get halfWidth() {
    const spec = this.spec
    return 'halfWidth' in spec ? spec.halfWidth : 1.03
  }
  // Retain low-speed control when restarting on a frozen bend.
  protected get ice() {
    return this.storm ? iceAt(mod(this.s, this.track.length), this.offset) * smooth(4, 24, Math.abs(this.speed)) : 0
  }
  constructor(
    public track: Track,
    public model: number,
    readonly id: number,
    public name: string,
    protected readonly storm = false
  ) {}

  capturePose() {
    const pose = {} as Record<(typeof poseFields)[number], number>
    for (const key of poseFields) pose[key] = this[key]
    return { ...pose, boosting: this.boosting, ...(this.riftStage >= 0 && { riftStage: this.riftStage }) }
  }

  captureDrive() {
    const state = {} as Record<(typeof physicsFields)[number], number>
    for (const key of physicsFields) state[key] = this[key]
    return {
      ...this.capturePose(),
      ...state,
      depleted: this.depleted,
      splits: [...this.splits],
      lapTimes: [...this.lapTimes],
    }
  }

  restoreDrive(state: ReturnType<Vehicle['captureDrive']>) {
    for (const key of poseFields) this[key] = state[key]
    for (const key of physicsFields) this[key] = state[key]
    this.boosting = state.boosting
    this.depleted = state.depleted
    this.splits.splice(0, this.splits.length, ...state.splits)
    this.lapTimes.splice(0, this.lapTimes.length, ...state.lapTimes)
  }

  place(s: number, offset = 0) {
    const p = this.track.at(s, offset)
    this.riftClearance = 0
    this.s = s
    this.offset = offset
    this.x = p.x
    this.y = p.y
    this.z = p.z
    this.heading = p.yaw
    this.pitch = p.pitch
    this.slip = this.drift = this.steering = this.yawRate = 0
    this.lean = this.suspension = this.padBoost = this.skillBoost = this.collision = 0
    this.boosting = false
    this.recovery = this.reverseHold = this.railDelay = this.impactDelay = 0
  }

  // Transform the live pose into the destination road frame. Unlike a
  // reset this preserves slip, wheel rotation, gear, boosts and steering.
  crossRift(to: Track, traffic?: readonly Vehicle[]) {
    const from = this.track
    const angle = angleDiff(from.at(this.s).yaw, this.heading)
    const s = (this.s / from.length) * to.length
    const road = to.at(s)
    if (this.lastPad >= 0) this.lastPad += s - this.s
    this.track = to
    this.riftStage++
    this.s = s
    this.heading = wrap(road.yaw + angle, TAU)
    // Reserve space near the rails for the initial turn on the new road.
    // Estimate lateral travel at the midpoint of the first 0.2 s, without
    // taking control of the wheel or shifting drivers in the open lane.
    const edge = this.roadLimit(road.yaw) - 0.3
    const travel = this.speed * riftLookAhead
    const bend = angleDiff(road.yaw, to.at(s + travel / 2).yaw)
    const push = clamp(travel * Math.sin(angle + (this.yawRate * riftLookAhead) / 2 - bend), -2.5, 2.5)
    this.offset = landingLane(this, (this.offset * to.half) / from.half, edge, push, traffic)
    this.x = road.x + this.offset * road.rx
    this.y = road.y
    this.z = road.z + this.offset * road.rz
    this.pitch = road.pitch
  }

  boostPads(emit: Emit) {
    if (this.speed < 4 || this.s - this.lastPad < 18 || Math.cos(this.heading - this.track.node(this.s).yaw) < 0.5)
      return
    for (const pad of this.track.pads) {
      if (Math.abs(this.track.delta(pad.s, this.s)) > 5.6 || Math.abs(this.offset - pad.offset) > 2.9) continue
      this.padBoost = 1.2
      const before = this.nitro
      this.nitro = Math.min(100, before + 24)
      this.lastPad = this.s
      emit('pad', this.nitro - before)
      break
    }
  }

  impact(force: number, side: number, emit: Emit) {
    this.collision = Math.max(this.collision, clamp(force))
    this.impactSide = side
    // Cosmetic only. Sixteen levels per side fit in one replay byte.
    if (force > 0.09 && side) {
      const panel = side < 0 ? 'damageLeft' : 'damageRight'
      const depth = force > 0.28 ? Math.max(9, Math.round(force * 15)) : 3
      this[panel] = Math.max(this[panel], depth / 15)
    }
    if (this.impactDelay <= 0 && force > 0.09) {
      emit('impact', force)
      this.impactDelay = 0.34
    }
  }

  step(dt: number, input: Input, assist: number, emit: Emit, partialRoad = false) {
    const road = this.track.at(this.s)
    const spec = this.spec
    const hovering = isHoverBike(this.model)
    const top = spec.top / 3.6
    const v = Math.abs(this.speed)
    const prev = this.speed
    const ice = this.ice
    const braking = iceBraking(ice)
    const pedal = clamp(input.brake) > 0.02 ? clamp(input.brake) : 0
    this.throttle = pedal ? 0 : clamp(input.gas)
    this.brake = Math.max(pedal, input.handbrake ? 0.8 : 0)
    this.immunity = Math.max(0, this.immunity - dt)
    this.padBoost = Math.max(0, this.padBoost - dt)
    this.collision = Math.max(0, this.collision - 2.8 * dt)
    this.impactDelay -= dt
    this.railDelay -= dt
    this.shiftTimer -= dt
    const targetSteer = clamp(input.steer, -1, 1)
    const centering = !targetSteer || targetSteer * this.steering < 0
    const response = hovering ? 10.3 : 8.4
    this.steering = damp(this.steering, targetSteer, centering ? 14 : response * (input.steerRate ?? 1), dt)
    this.recovery = Math.max(this.recovery * Math.exp(-dt * 1.92), clamp(Math.abs(targetSteer) * 1.5))
    const angle = angleDiff(road.yaw, this.heading)
    const hand = input.handbrake && this.speed > 9
    const drifting = hand && (Math.abs(this.steering) > 0.15 || Math.abs(this.slip) > 0.14)
    this.drift = damp(this.drift, drifting ? smooth(8, 21, v) : 0, drifting ? 5.6 : 3.5, dt)

    // Brakes take precedence over automatic acceleration and road boosts.
    // Riding a pad with the boost button held does not waste a second charge.
    const stopping = input.handbrake && !drifting
    if (pedal || stopping) this.padBoost = this.skillBoost = 0
    if (!input.nitro || this.nitro >= 18) this.depleted = false
    const boost =
      input.nitro &&
      !this.depleted &&
      this.nitro > (this.boosting ? 0 : 4) &&
      this.speed > 3 &&
      !pedal &&
      !stopping &&
      !this.padBoost &&
      !this.skillBoost
    if (boost && !this.boosting) emit('boost')
    this.boosting = boost
    // The three sources share one thrust limit. Free power takes priority
    // over draining the tank while the button is held.
    const power = this.powered
    this.skillBoost = this.skillBoost <= dt + 1e-9 ? 0 : this.skillBoost - dt
    if (boost) {
      this.nitro = Math.max(0, this.nitro - 29 * dt)
      this.depleted = !this.nitro
    } else if (this.speed > 0 && Math.cos(angle) > 0) {
      const slide = this.drift * smooth(0.07, 0.28, Math.abs(this.slip))
      this.nitro = Math.min(100, this.nitro + (1.5 + slide * 27) * smooth(4, 24, v) * dt)
    }

    // Wheel torque, aerodynamic drag, grade and braking. A press of the brake
    // comes to a stop first; holding it while stationary engages reverse.
    const gas = power ? 1 : this.throttle
    const drive = this.speed < 0 ? 26 : spec.thrust * (1 - 0.44 * (v / top) ** 1.55)
    // The lift jets leave less rolling resistance on a trailing throttle.
    const coast = gas || pedal ? 0 : hovering ? 3.2 : 4.8
    const drag = spec.thrust * 0.54 * (v / top) ** 2 + coast
    const grade = v > 1 ? 7.5 * Math.sin(road.pitch) * Math.cos(angle) : 0
    this.reverseHold = pedal && !input.gas && this.speed <= 0 ? this.reverseHold + dt : 0
    if (stopping) this.speed = Math.sign(prev) * Math.max(0, v - (27 * braking + drag) * dt)
    else if (pedal && this.speed >= 0 && this.reverseHold < 0.28) {
      this.speed = Math.max(0, v - (pedal * 31 * braking + drag + grade) * dt)
    } else {
      const traction = drifting ? 7.5 : this.drift * 4
      const acceleration =
        gas * drive * iceDrive(ice) -
        pedal * 8 -
        Math.sign(prev) * (drag + traction) +
        (power ? spec.thrust * 1.35 : 0) -
        grade
      this.speed = clamp(prev + acceleration * dt, -13, top * 1.23)
      if (!power && this.speed > top) this.speed = Math.max(top, this.speed - 11 * dt)
      if (!gas && !pedal && Math.abs(this.speed) < 0.12) this.speed = 0
    }

    // Lateral acceleration falls with speed. Countersteering changes the path
    // before it straightens the body, making a held drift controllable.
    const turnLimit = Math.min(v * 0.104, 1.39, (58 + 0.13 * v) / Math.max(v, 1)) * this.grip * iceGrip(ice)
    let yawRate = this.steering * turnLimit * (1 + this.drift * 0.34) * Math.sign(this.speed)
    const moving = smooth(2, 15, this.speed)
    const forward = Math.max(0, Math.cos(angle))
    if (assist > 0 && moving > 0 && forward > 0) {
      const guidance = this.track.node(this.s + v * 0.19)
      const follow = clamp(guidance.curvature * v, -turnLimit, turnLimit)
      const steering = Math.abs(this.steering)
      // Strong assistance steadies short keyboard taps. Curve anticipation
      // falls away as input stops, leaving the driver responsible for bends.
      const help = clamp(assist - 1)
      const align = -angle * (1.83 + this.recovery * (1.61 + help * 1.6)) - this.offset * (0.009 + 0.003 * help)
      const anticipation = 0.21 + 0.17 * this.recovery + 0.06 * help
      const urge = follow * anticipation * (1 - 0.66 * steering) + align * (1 - steering * 0.72)
      yawRate += clamp(urge, -0.9, 0.9) * moving * forward * clamp(assist) * (1 - this.drift * 0.55)
    }
    const limit = turnLimit * (1.04 + this.drift * 0.38)
    this.yawRate = this.speed
      ? damp(this.yawRate, clamp(yawRate, -limit, limit), (this.drift > 0.45 ? 9 : 16) * iceResponse(ice), dt)
      : 0
    this.heading = wrap(this.heading + this.yawRate * dt, TAU)
    const slip = this.steering * (0.046 + 0.16 * ice + this.drift * 0.51 * spec.slide) * moving
    this.slip = damp(this.slip, slip, (hovering ? 8.25 : 6.5) * (1 - 0.4 * ice), dt)
    this.lean = damp(this.lean, this.yawRate * v * 0.0009, 8, dt)
    this.suspension = damp(this.suspension, clamp((this.speed - prev) / dt, -25, 20) * 0.0013, 6, dt)
    this.x += Math.sin(this.heading) * this.speed * dt
    this.z -= Math.cos(this.heading) * this.speed * dt
    if (!hovering) this.spin += (this.speed * dt) / 0.352
    // Reprojecting a parked car onto the sampled spline introduces a small
    // offset error. Keep a stopped car exactly on a legal gap boundary.
    const { s, offset, p } =
      partialRoad && !this.speed
        ? { s: this.s, offset: this.offset, p: road }
        : this.track.project(this.x, this.z, this.s)
    this.s = s
    this.offset = offset
    this.y = p.y
    this.pitch = p.pitch

    const rel = angleDiff(p.yaw, this.heading)
    const side = Math.sign(offset)
    const edge = this.roadLimit(p.yaw)
    if (Math.abs(offset) > edge) {
      this.offset = side * edge
      this.x = p.x + p.rx * this.offset
      this.z = p.z + p.rz * this.offset
      const pushSpeed = Math.sin(rel) * side * this.speed
      if (pushSpeed > 0) {
        const force = clamp(pushSpeed / 18 + v / 410)
        if (this.railDelay <= 0) {
          this.speed *= 1 - 0.51 * force
          this.railDelay = 0.34
        }
        this.speed *= Math.exp(-dt * 1.4)
        const contactSide = Math.cos(this.yaw - p.yaw) < 0 ? -side : side
        this.impact(force, contactSide, emit)
        const travel = Math.cos(rel) >= 0 ? 0 : Math.PI
        this.heading = p.yaw + travel - side * Math.sign(this.speed) * (travel ? -1 : 1) * (0.025 + 0.12 * force)
        this.yawRate *= 0.3
        this.slip *= 0.48
      }
    }
    const allowPads = !pedal && !stopping
    if (allowPads && !partialRoad) this.boostPads(emit)
    if (hovering) {
      // Direct drive. The tachometer shows continuous motor load and never
      // cuts thrust for a gear change. Keep direction for reverse lights.
      this.gear = this.speed < -0.4 ? -1 : 1
      this.shiftTimer = 0
      this.rpm = damp(this.rpm, clamp(0.15 + 0.68 * (v / top) + 0.095 * gas + 0.12 * Number(power)), 10, dt)
      return allowPads
    }
    let gear = this.speed < -0.4 ? -1 : Math.max(1, this.gear)
    if (gear > 0) {
      while (gear < 6 && this.speed / top > ratios[gear - 1]) gear++
      while (gear > 1 && this.speed / top < ratios[gear - 2] - 0.032) gear--
    }
    if (gear !== this.gear && this.shiftTimer <= 0) {
      if (gear > this.gear && gear > 1) emit('shift', gear)
      this.gear = gear
      this.shiftTimer = 0.2
    }
    const ratio = v / (top * ratios[Math.max(0, this.gear - 1)])
    const rpm = clamp(0.16 + ratio * 0.78 + gas * 0.07 + this.drift * 0.18 - (this.shiftTimer > 0.12 ? 0.13 : 0))
    this.rpm = damp(this.rpm, rpm, 14, dt)
    return allowPads
  }

  roadLimit(roadYaw: number) {
    const rel = this.yaw - roadYaw
    return (
      this.track.half - 0.09 - this.halfWidth * Math.abs(Math.cos(rel)) - this.halfLength * Math.abs(Math.sin(rel))
    )
  }

  separate(dx: number, dz: number) {
    const { s, offset, p } = this.track.project(this.x + dx, this.z + dz, this.s)
    const edge = this.roadLimit(p.yaw)
    this.s = s
    this.offset = clamp(offset, -edge, edge)
    if (this.riftStage >= 0) {
      // On a tight bend the closest sampled segment and interpolated
      // normal differ. Rebuilding the whole pose up to eight times in one
      // contact can undo a tick of forward motion. Only trim rail overlap.
      this.x += dx + p.rx * (this.offset - offset)
      this.z += dz + p.rz * (this.offset - offset)
    } else {
      this.x = p.x + p.rx * this.offset
      this.z = p.z + p.rz * this.offset
    }
    this.y = p.y
    this.pitch = p.pitch
  }

  bump(dx: number, dz: number, slipRetention = 0.78) {
    const c = Math.cos(this.heading),
      s = Math.sin(this.heading)
    const yawKick = (dx * c + dz * s) / Math.max(20, Math.abs(this.speed))
    this.speed = clamp(this.speed + dx * s - dz * c, -13, (this.spec.top / 3.6) * 1.23)
    this.heading += clamp(yawKick, -0.097, 0.097)
    this.slip *= slipRetention
  }
}

// A stopped car can block the other side of a gate. Project nearby
// chassis onto the destination road and take the closest clear position
// at the exact same percentage. Online cars are non-contact throughout.
function landingLane(car: Vehicle, offset: number, edge: number, push: number, traffic?: readonly Vehicle[]) {
  const left = -edge - Math.min(0, push)
  const right = edge - Math.max(0, push)
  const lane = clamp(offset, left, right)
  if (!traffic) return lane
  const track = car.track
  const blocked: { left: number; right: number }[] = []
  for (const other of traffic) {
    if (other === car || other.track !== track) continue
    const gap = track.trafficDelta(car.s, other.s)
    const closing = Math.sign(gap) * (car.speed - other.speed) * riftLookAhead
    const length = car.halfLength + other.halfLength
    if (Math.abs(gap) > length + Math.max(0, closing)) continue
    // Only reserve the part of each car's path during which the chassis
    // overlap longitudinally. A stopped car can be 20 m past the gate.
    const start = closing > 0 ? clamp((Math.abs(gap) - length) / closing) : 0
    const end = closing ? clamp((Math.abs(gap) + Math.sign(closing) * length) / closing) : 1
    const road = track.at(other.s)
    const relative = other.speed * Math.sin(other.heading - road.yaw) * riftLookAhead - push
    const span = track.half - edge + (track.half - other.roadLimit(road.yaw))
    const a = other.offset + relative * start
    const b = other.offset + relative * end
    blocked.push({ left: Math.min(a, b) - span, right: Math.max(a, b) + span })
  }
  if (!blocked.some(b => lane > b.left && lane < b.right)) return lane
  let best: number | undefined
  for (const span of blocked) {
    for (const x of [span.left, span.right]) {
      if (x < left || x > right || blocked.some(b => x > b.left && x < b.right)) continue
      if (best === undefined || Math.abs(x - lane) < Math.abs(best - lane)) best = x
    }
  }
  if (best !== undefined) return best
  // A wall of cars can leave no safe opening. Keep the intended lane
  // and let the car clear the row without switching off rail impacts.
  car.riftClearance = 0.25
  return lane
}

// Opponents use a forward curvature scan and individual lines. The lane change
// is applied before contact, so cars can overtake each other as well as the player.
export class Rival extends Vehicle {
  private readonly style = strategies[this.id - 1]
  targetLane = 0
  passing = 0
  laneSpeed = 0
  private boostTime = 0
  private launched = false
  private backOut = 0

  override place(s: number, offset = 0) {
    super.place(s, offset)
    this.targetLane = offset
    this.passing = this.laneSpeed = this.boostTime = this.backOut = 0
  }

  override crossRift(to: Track, traffic?: readonly Vehicle[]) {
    this.targetLane *= to.half / this.track.half
    this.passing = 0
    super.crossRift(to, traffic)
  }

  // Re-evaluate a few candidate lines at 10 Hz. Own inertia, the next apex
  // and the predicted positions of other cars all affect the choice. Keeping
  // the current line when two options are close prevents lane-change chatter.
  private chooseLane(drivers: Vehicle[], time: number, curvature: number, difficulty: number) {
    const t = this.track
    const side = this.id % 2 ? 1 : -1
    const limit = t.half - 2.56
    const home = side * (3.19 + Math.sin(0.53 * time + this.id * 2) * 1.14)
    const wake = this.style.name === 'VEX' ? draftLine(this, drivers) : undefined
    const line = wake ?? racingLine(this.style.name, this, home, curvature, difficulty)
    const approach = t.dream && dreamLines(this.style.name, this, t.dream, line)
    const hazard = this.storm && hazardAhead(this, time)
    const apex = approach?.apex ?? line
    const lanes = approach?.lanes ?? [this.targetLane, apex, home, 0, -3.42, 3.42, -6.84, 6.84]
    const player = drivers[0]
    const lateralSpeed = player.speed * Math.sin(player.heading - t.node(player.s).yaw)
    let choice = this.targetLane,
      best = Infinity
    for (const lane of lanes) {
      let cost =
        Math.abs(lane - apex) + 0.31 * Math.abs(lane - this.offset) + 0.38 * Math.abs(lane - this.targetLane)
      // Favour the clear side without forcing a lane change into traffic.
      if (hazard && hazard.side) {
        const clearance = hazard.kind === 'avalanche' ? 5.3 : 3
        cost += Math.max(0, clearance + hazard.side * lane) * (hazard.kind === 'ice' ? 2.1 : 3.1)
      }
      for (const other of drivers) {
        if (other === this || other.track !== t || (t.dream && (other.rescueRemaining || other.finish))) continue
        const gap = t.trafficDelta(this.s, other.s)
        // A parked car can block an entire route after the fork. Check it
        // from the warning sign, while there's still time to change sides.
        const obstacle = approach && gap > 0 && other.speed < 14
        if (Math.abs(gap) > (obstacle ? 360 : 84)) continue
        const relative = this.speed - other.speed
        const when = relative ? clamp(gap / relative, 0, obstacle ? 5.5 : 1.27) : 0
        const closest = Math.abs(gap - relative * when)
        if (closest >= 13) continue
        const lateral = other.offset - this.offset
        const otherLane =
          other instanceof Rival
            ? mix(other.offset, other.targetLane, Math.min(1, when * 0.56))
            : other.offset + clamp(lateralSpeed * Math.min(0.45, when + 0.18), -3.2, 3.2)
        const spacing = Math.min(Math.abs(lane - otherLane), Math.abs(lane - other.offset))
        const risk = 1 - smooth(5, 13, closest)
        const cuttingAcross = (lane - other.offset) * lateral > 0 && Math.abs(lateral) > 1.4 && Math.abs(gap) < 11
        if (cuttingAcross) cost += 22
        const room = other.id === 0 ? 4.8 - 0.68 * difficulty : 3.44
        cost += risk * Math.max(0, room - spacing) ** 2 * (obstacle ? 40 : 5)
      }
      if (cost < best) {
        best = cost
        choice = lane
      }
    }
    this.targetLane = approach ? choice : clamp(choice, -limit, limit)
  }

  override bump(dx: number, dz: number) {
    const p = this.track.node(this.s)
    this.speed = clamp(this.speed + dx * p.rz - dz * p.rx, 0, (this.spec.top / 3.6) * 1.23)
    this.laneSpeed = clamp(this.laneSpeed + dx * p.rx + dz * p.rz, -7, 7)
  }

  drive(dt: number, time: number, drivers: Vehicle[], difficulty: number, duel = false) {
    const t = this.track
    const broken = t.dream && this.s >= 2 * t.length
    const level = paceLevels[difficulty]
    const v = this.speed
    const ice = this.ice
    const ahead = t.node(this.s + Math.max(v * 0.42, 8))
    const player = drivers[0]
    const gap = (player.track === t ? player.s : (player.s / player.track.length) * t.length) - this.s
    // In the standard pack, use more of the available grip when trailing.
    // Ease off before reaching the player. Duels run at sustained high pace.
    const chase = !duel && difficulty === 1 ? this.style.pursuit * smooth(9, 59, gap) : 0
    const skill = duel ? level.duel * this.style.duel : level.pace * this.style.pace * (1 + chase)
    const lead = clamp(gap / 90, -1, 1)
    const variation = this.style.name === 'KIRA' ? 0.004 : 0.018
    const pace = skill * (1 + lead * 0.043 + variation * Math.sin(time * 0.51 + 3 * this.id))
    const limit = this.spec.top / 3.6
    // A lone VX has clean air for the whole straight. Narrow the spread in
    // cruising speeds for a duel so a GT can contest it with well-timed boosts.
    const top = Math.min(limit, mix(82, limit, duel ? 0.2 : 0.65) * pace)
    let desired = top
    for (let i = 0; i < v * 1.9 + 30; i += 12) {
      const k = Math.abs(t.node(this.s + i).curvature)
      const sheet = this.storm ? iceAt(mod(this.s + i, t.length), this.targetLane) : 0
      const speed = Math.sqrt((level.corner * pace * pace * iceGrip(sheet)) / Math.max(k, 0.0001) + 2 * 18 * i)
      desired = Math.min(desired, speed)
    }
    this.passing -= dt
    this.boostTime -= dt
    this.impactDelay -= dt
    this.immunity = Math.max(0, this.immunity - dt)
    this.collision = Math.max(0, this.collision - 3 * dt)
    this.padBoost = Math.max(0, this.padBoost - dt)
    if (this.passing <= 0) {
      this.chooseLane(drivers, time, ahead.curvature, difficulty)
      this.passing = 0.099
    }
    if (!this.launched && time >= level.launch + (duel ? 0 : this.style.launchDelay)) {
      this.boostTime = level.duration
      this.launched = true
    } else if (this.boostTime < -this.style.cooldown && v > 29 && !this.padBoost && this.nitro > 27) {
      const burst = burstDuration(this.style.name, this, desired / top, -this.boostTime)
      if (burst > 0) this.boostTime = burst
    }
    this.boosting = this.boostTime > 0 && this.nitro > 0 && this.padBoost <= 0
    const power = this.boosting || this.padBoost > 0
    if (power) desired += 14
    if (this.boosting) this.nitro = Math.max(0, this.nitro - 29 * dt)
    else this.nitro = Math.min(100, this.nitro + (1.5 + this.drift * 24) * dt)
    let wake = 0
    for (const other of drivers) {
      if (other === this || other.track !== t || (t.dream && (other.rescueRemaining || other.finish))) continue
      if (this.style.name === 'VEX' && !power) wake = Math.max(wake, wakeStrength(this, other))
      const ds = t.trafficDelta(this.s, other.s),
        dl = other.offset - this.offset
      // A pile-up can pin a bumper to a stopped car. At zero speed there
      // is no lateral grip, so back up a car length to make a fresh pass.
      if (broken && ds > 0 && ds < 6 && Math.abs(dl) < 2.5 && v >= 0 && v < 1 && Math.abs(other.speed) < 1)
        this.backOut = 1.2
      if (ds > 0 && ds < 8 + 0.42 * Math.max(0, v - other.speed) && Math.abs(dl) < 2.6)
        desired = Math.min(desired, Math.max(8, other.speed - 1.8))
    }
    if (wake) this.nitro = Math.min(100, this.nitro + wake * 13 * dt)
    const reversing = this.backOut > 0
    if (reversing) {
      this.backOut -= dt
      this.padBoost = this.boostTime = 0
      this.boosting = false
      desired = -6
    }
    this.brake = v > desired + 1 ? 1 : 0
    this.throttle = v < desired ? 1 : 0
    this.speed += clamp(
      desired - v,
      (reversing ? -8 : -22) * dt * iceBraking(ice),
      dt * this.spec.thrust * ((1.02 - 0.69 * (v / top) ** 2) * skill * iceDrive(ice) + (power ? 1.35 : 0))
    )
    this.speed = clamp(this.speed, -6, limit * 1.23)
    this.laneSpeed = damp(
      this.laneSpeed,
      clamp((this.targetLane - this.offset) * 2.4, -6.1, 6.1) * iceGrip(ice),
      5 * iceResponse(ice),
      dt
    )
    const prevYaw = this.heading
    const direction = this.speed < 0 ? -1 : 1
    this.gear = direction
    const moving = smooth(0, 14, Math.abs(v))
    const lateral = this.laneSpeed * moving
    this.offset += lateral * dt
    const travel = direction * Math.sqrt(Math.max(0, this.speed * this.speed - lateral * lateral))
    this.s += (dt * travel) / (1 - t.node(this.s).curvature * this.offset)
    const p = t.at(this.s)
    this.heading = p.yaw + Math.atan2(direction * this.laneSpeed, Math.max(15, Math.abs(v))) * moving
    this.yawRate = angleDiff(prevYaw, this.heading) / dt
    const turn = clamp(p.curvature * v, -1, 1)
    const slide = smooth(0.52, 0.95, Math.abs(turn)) * 0.64 * this.spec.slide
    this.drift = damp(this.drift, slide, 5, dt)
    this.slip = damp(this.slip, turn * (0.083 + 0.36 * this.drift), 8, dt)
    const boundary = this.roadLimit(p.yaw)
    this.offset = clamp(this.offset, -boundary, boundary)
    this.x = p.x + p.rx * this.offset
    this.y = p.y
    this.z = p.z + p.rz * this.offset
    this.steering = clamp(this.yawRate, -1, 1)
    this.pitch = p.pitch
    this.lean = damp(this.lean, this.yawRate * v * 0.001, 6, dt)
    this.spin += (v * dt) / 0.352
    this.rpm = mix(0.27, 0.96, clamp(v / 80))
    // Race checks the entire final-lap movement, including contact, before
    // awarding any pad. An invalid approach cannot collect the broken pad.
    if (!broken) this.boostPads(() => {})
  }
}
