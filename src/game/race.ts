import type { EventSetup } from './catalog'
import { medalFor, opponents } from './catalog'
import { angleDiff, clamp, damp, mix, smooth } from './math'
import { trackFor, type Track } from './track'
import { type Emit, type Input, Rival, Vehicle } from './vehicle'

export const STEP = 1 / 120
const SAMPLE_RATE = 15
const FIELDS = 5
export const ghostsLimit = 6 * 60 * SAMPLE_RATE * FIELDS
export interface GhostData {
  model: number
  time: number
  samples: number[]
}

export type RaceResult = {
  setup: EventSetup
  model: number
  lapTimes: number[]
  total: number
  position: number
  score: number
  medal: number
  maxSpeed: number
  driftDistance: number
  peakChain: number
  hits: number
  pads: number
  overtakes: number
  value: number
  ghost?: GhostData
}

export class Race {
  readonly track: Track
  readonly player: Vehicle
  readonly all: Vehicle[]
  readonly rivals: Rival[] = []
  readonly length: number
  readonly laps: number
  readonly ghost?: Vehicle
  readonly history: number[] = []
  readonly sectors: number[] = []
  readonly previous?: GhostData

  position = 1
  elapsed = 0
  timeInLap = 0
  lap = 1
  bestLap = 0
  lapStart = 0
  maxSpeed = 0
  driftDistance = 0
  score = 0
  chain = 0
  combo = 1
  driftTimer = 0
  peakChain = 0
  driftTime = 0
  hits = 0
  pads = 0
  overtakes = 0
  wallTimer = 0
  wrongWay = false
  sectorDelta = 0
  ghostActive = false
  ghostDelta = 0
  draft = 0
  result?: RaceResult
  onEvent: Emit = () => {}
  private frame = 0
  private overtakeLock = 0
  private readonly passArmed: boolean[] = []
  private readonly before: number[] = []
  private readonly ghostProgress: number[] = []
  private lastDriftDir = 0
  private maxProgress = 0

  constructor(
    readonly setup: EventSetup,
    model: number,
    ghost?: GhostData
  ) {
    const t = (this.track = trackFor(setup.course))
    this.laps = setup.mode === 'race' ? setup.laps : 1
    this.length = this.laps * t.length
    this.player = new Vehicle(t, model, 0, '你')
    this.player.place(0)
    this.all = [this.player]
    if (setup.mode === 'race') {
      for (let i = 1; i <= opponents.length; i++) {
        const { model, name } = opponents[i - 1]
        const ai = new Rival(t, model, i, name)
        ai.place(9 + (5 - i) * 6.3, i % 2 === 0 ? -3.15 : 3.15)
        ai.targetLane = ai.offset
        this.rivals.push(ai)
        this.passArmed[i] = true
        this.all.push(ai)
      }
      this.position = this.all.length
    } else if (setup.mode === 'time' && ghost && ghost.samples.length > FIELDS) {
      this.previous = ghost
      this.ghost = new Vehicle(t, ghost.model, -1, '个人最佳')
      this.ghost.place(0)
      this.ghostActive = true
      // Keep an index of the first time the ghost reached each distance.
      // This remains monotonic even if it stopped or reversed during a run.
      let furthest = -Infinity
      for (let i = 0; i < ghost.samples.length; i += FIELDS) {
        if (ghost.samples[i] <= furthest) continue
        furthest = ghost.samples[i]
        this.ghostProgress.push(i)
      }
    }
  }

  private emit: Emit = (name, value) => {
    if (name === 'impact' && (value || 0) > 0.28) {
      this.hits++
      this.endChain(true)
    }
    if (name === 'pad') this.pads++
    this.onEvent(name, value)
  }

  private endChain(lost: boolean) {
    if (this.chain > 30) {
      const value = Math.round(this.chain * this.combo * (lost ? 0.3 : 1))
      this.peakChain = Math.max(this.peakChain, value)
      this.score += value
      this.emit('bank', lost ? -value : value)
    }
    this.chain = this.driftTimer = this.driftTime = this.lastDriftDir = 0
    this.combo = 1
  }

  private driftScore() {
    const p = this.player
    const factor = smooth(0.06, 0.4, Math.abs(p.slip))
    // Award each stretch of road once. A reset or driving back through a
    // corner cannot be used to farm additional chains on the same section.
    const distance = Math.min(p.speed * STEP, p.s - this.maxProgress)
    if (distance > 0 && factor > 0.14 && p.drift > 0.2 && p.speed > 11 && p.collision < 0.18 && !this.wrongWay) {
      if (this.driftTimer <= 0) this.emit('drift')
      if (this.lastDriftDir && Math.sign(p.slip) !== this.lastDriftDir) this.combo = Math.min(5, this.combo + 0.35)
      this.lastDriftDir = Math.sign(p.slip)
      this.driftTimer = 1.35
      this.driftTime += STEP
      this.driftDistance += distance
      this.combo = clamp(this.combo + STEP * 0.29, 1, 5)
      this.chain += distance * factor * 13.5
    } else if (this.driftTimer > 0) {
      this.driftTimer -= STEP
      if (this.driftTimer <= 0) this.endChain(false)
    }
  }

  resetCar() {
    if (this.result) return
    const p = this.player
    this.endChain(true)
    const s = clamp(Math.max(p.s, this.maxProgress - 100), 0, this.length - 0.5)
    const lane = [0, -3.4, 3.4, -6.8, 6.8].find(x =>
      this.rivals.every(r => Math.abs(this.track.delta(s, r.s)) > 6 || Math.abs(r.offset - x) > 2.8)
    )
    p.place(s, lane ?? 0)
    p.speed = clamp(p.speed * 0.25, 0, 13)
    p.immunity = 1.8
    this.wallTimer = 0
    this.wrongWay = false
    this.draft = 0
    this.emit('reset')
  }

  private contacts() {
    // Repeat only for cars touching a barrier or multiple opponents.
    for (let pass = 0; pass < 8; pass++) {
      let moved = false
      for (let i = 0; i < this.all.length - 1; i++) {
        for (let j = i + 1; j < this.all.length; j++) {
          if (resolvePair(this.all[i], this.all[j], this.emit)) moved = true
        }
      }
      if (!moved) return
    }
  }

  private sampleCar() {
    const p = this.player
    if (this.history.length >= ghostsLimit) return
    this.history.push(
      Math.round(Math.min(p.s, this.length) * 100) | 0,
      Math.round(p.offset * 100) | 0,
      Math.round(p.yaw * 1000) | 0,
      Math.round(p.speed * 10) | 0,
      Number(p.boosting || p.padBoost > 0)
    )
  }

  private updateGhost() {
    if (this.frame % (120 / SAMPLE_RATE) === 0) this.sampleCar()
    const g = this.ghost,
      prev = this.previous
    if (!g || !prev) return
    const samples = prev.samples
    const target = this.player.s * 100
    let lo = 0,
      hi = this.ghostProgress.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (samples[this.ghostProgress[mid]] < target) lo = mid + 1
      else hi = mid
    }
    const next = this.ghostProgress[lo]
    let reference = prev.time
    if (next === 0) reference = 0
    else if (next !== undefined) {
      const start = next - FIELDS
      const fraction = clamp((target - samples[start]) / (samples[next] - samples[start]))
      reference = mix(start / FIELDS / SAMPLE_RATE, Math.min(prev.time, next / FIELDS / SAMPLE_RATE), fraction)
    }
    this.ghostDelta = this.elapsed - reference
    const time = this.elapsed * SAMPLE_RATE
    const index = Math.floor(time) * FIELDS
    this.ghostActive = index + FIELDS < samples.length && this.elapsed < prev.time
    if (!this.ghostActive) return
    const k = clamp((time % 1) / Math.max(0.0001, Math.min(1, prev.time * SAMPLE_RATE - Math.floor(time))))
    const blend = (i: number) => mix(samples[index + i], samples[index + FIELDS + i], k)
    g.place(blend(0) / 100, blend(1) / 100)
    const heading = samples[index + 2] / 1000
    g.heading = heading + angleDiff(heading, samples[index + FIELDS + 2] / 1000) * k
    g.speed = blend(3) / 10
    g.spin += (g.speed * STEP) / 0.352
    g.boosting = samples[index + 4] === 1
  }

  private crossing(start: number, end: number, line: number) {
    return this.elapsed - STEP + STEP * clamp((line - start) / Math.max(0.00001, end - start))
  }

  private standings(previousS: number) {
    const p = this.player
    const finish = p.s >= this.length ? this.crossing(previousS, p.s, this.length) : Infinity
    let position = 1,
      wake = 0
    for (const r of this.rivals) {
      const nextLap = (r.lapTimes.length + 1) * this.track.length
      if (!r.finish && r.s >= nextLap) {
        const time = this.crossing(this.before[r.id], r.s, nextLap)
        r.lapTimes.push(time - r.lapTimes.reduce((a, b) => a + b, 0))
        if (r.s >= this.length) r.finish = time
      }
      const gap = r.s - p.s
      if (r.finish ? r.finish < finish : gap > 0) {
        position++
        if (gap > 7) this.passArmed[r.id] = true
      } else if (this.passArmed[r.id] && !this.wrongWay) {
        this.passArmed[r.id] = false
        this.overtakes++
      }
      if (gap > 4 && gap < 42 && Math.min(r.speed, p.speed) > 20 && !this.wrongWay) {
        const sameLane = 1 - smooth(0.95, 3.15, Math.abs(r.offset - p.offset))
        wake = Math.max(wake, sameLane * (1 - smooth(14, 42, gap)))
      }
    }
    this.draft = damp(this.draft, wake, 7, STEP)
    if (!p.boosting && !p.padBoost && p.s > this.maxProgress) {
      p.nitro = Math.min(100, p.nitro + 13 * this.draft * STEP)
    }
    this.overtakeLock -= STEP
    if (position < this.position && this.overtakeLock < 0) {
      this.emit('pass', position)
      this.overtakeLock = 0.7
    }
    this.position = position
  }

  // Fixed-tick integration also drives scoring and replay sampling. The host is
  // free to draw more or fewer frames without changing any of these decisions.
  step(input: Input, assist = 1) {
    if (this.result) return
    const p = this.player,
      t = this.track
    const previousS = p.s
    if (this.setup.mode === 'time') this.updateGhost()
    this.frame++
    this.elapsed = this.frame * STEP
    this.timeInLap = this.elapsed - this.lapStart
    p.step(STEP, input, assist, this.emit)
    for (const driver of this.rivals) {
      this.before[driver.id] = driver.s
      driver.drive(STEP, this.elapsed, this.all, this.setup.difficulty)
    }
    if (this.rivals.length) this.contacts()
    this.maxSpeed = Math.max(p.kmh, this.maxSpeed)
    const facing = Math.cos(p.heading - t.node(p.s).yaw)
    this.wrongWay = (p.speed > 1 && facing < -0.15) || (p.speed < -2 && facing > 0.15) || p.s < -14
    if (Math.abs(p.offset) > t.half - 2.6 && p.speed < 6 && input.gas > 0) this.wallTimer += STEP
    else this.wallTimer = 0
    if (this.wallTimer > 2 || p.s < -90 || p.s < this.maxProgress - 185) this.resetCar()
    if (this.rivals.length) this.standings(previousS)
    this.driftScore()
    this.maxProgress = Math.max(p.s, this.maxProgress)
    const nextSplit = ((this.sectors.length + 1) / 3) * t.length
    if (p.s >= nextSplit) {
      const time = this.crossing(previousS, p.s, nextSplit)
      this.sectors.push(time)
      if (this.sectors.length % 3 !== 0) {
        this.sectorDelta =
          this.lap > 1
            ? time -
              this.lapStart -
              (this.sectors[this.sectors.length - 4] - (this.sectors[3 * (this.lap - 2) - 1] ?? 0))
            : 0
        this.emit('sector', this.sectors.length)
      }
    }
    if (p.s >= this.lap * t.length) {
      const time = this.sectors[this.lap * 3 - 1] ?? this.crossing(previousS, p.s, this.lap * t.length)
      const lapTime = time - this.lapStart
      p.lapTimes.push(lapTime)
      this.bestLap = Math.min(this.bestLap || Infinity, lapTime)
      this.lapStart = time
      this.timeInLap = this.elapsed - time
      if (this.lap < this.laps) {
        this.lap++
        this.emit('lap', lapTime)
      } else {
        p.finish = time
        this.elapsed = time
        this.timeInLap = lapTime
        if (this.previous) this.ghostDelta = time - this.previous.time
        this.ghostActive = false
        this.endChain(false)
        const mode = this.setup.mode
        if (mode === 'time') this.sampleCar()
        const value = mode === 'race' ? this.position : mode === 'time' ? time : this.score
        this.result = {
          setup: { ...this.setup },
          model: p.model,
          lapTimes: [...p.lapTimes],
          total: time,
          position: this.position,
          score: this.score,
          medal: medalFor(this.setup, value),
          maxSpeed: this.maxSpeed,
          driftDistance: Math.round(this.driftDistance),
          peakChain: this.peakChain,
          value,
          hits: this.hits,
          pads: this.pads,
          overtakes: this.overtakes,
          ghost:
            mode === 'time' && this.history.length < ghostsLimit
              ? { time, samples: this.history, model: p.model }
              : undefined,
        }
        this.emit('finish', this.position)
      }
    }
  }
}

// The separating axes are the lateral and forward vectors of both chassis.
// Use the actual slip angle so a sliding tail can contact a rival independently
// of where that vehicle's centre projects onto the road.
function resolvePair(a: Vehicle, b: Vehicle, emit: Emit) {
  const dx = b.x - a.x,
    dz = b.z - a.z
  if (dx * dx + dz * dz > 28) return false
  const ax = Math.cos(a.yaw),
    az = Math.sin(a.yaw)
  const bx = Math.cos(b.yaw),
    bz = Math.sin(b.yaw)
  const crossed = Math.abs(ax * bz - az * bx),
    parallel = Math.abs(ax * bx + az * bz)
  const ar = ax * dx + az * dz,
    af = az * dx - ax * dz
  const br = bx * dx + bz * dz,
    bf = bz * dx - bx * dz
  const sideA = a.halfWidth + b.halfWidth * parallel + b.halfLength * crossed - Math.abs(ar)
  const sideB = b.halfWidth + a.halfWidth * parallel + a.halfLength * crossed - Math.abs(br)
  const endA = a.halfLength + b.halfLength * parallel + b.halfWidth * crossed - Math.abs(af)
  const endB = b.halfLength + a.halfLength * parallel + a.halfWidth * crossed - Math.abs(bf)
  const depth = Math.min(sideA, sideB, endA, endB)
  if (depth <= 0.0001) return false
  let nx: number, nz: number
  if (depth === sideA) {
    nx = ax
    nz = az
  } else if (depth === sideB) {
    nx = bx
    nz = bz
  } else if (depth === endA) {
    nx = az
    nz = -ax
  } else {
    nx = bz
    nz = -bx
  }
  if (dx * nx + dz * nz < 0) {
    nx = -nx
    nz = -nz
  }

  const closeA = a.speed * (Math.sin(a.heading) * nx - Math.cos(a.heading) * nz)
  const closeB = b.speed * (Math.sin(b.heading) * nx - Math.cos(b.heading) * nz)
  const massFraction = b.spec.mass / (a.spec.mass + b.spec.mass)
  const closing = closeA - closeB
  if (closing > 0.3) {
    const impulse = Math.min(50, 1.12 * closing)
    a.bump(-nx * impulse * massFraction, -nz * impulse * massFraction)
    b.bump(nx * impulse * (1 - massFraction), nz * impulse * (1 - massFraction))
    if (a.id === 0 && !a.immunity) a.impact(clamp(closing / 30 + 0.025), ar > 0 ? 1 : -1, emit)
  }
  const push = depth + 0.003
  a.separate(-nx * push * massFraction, -nz * push * massFraction)
  b.separate(nx * push * (1 - massFraction), nz * push * (1 - massFraction))
  return true
}
