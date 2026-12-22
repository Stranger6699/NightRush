import type { EventSetup } from './catalog'
import {
  competitive,
  dreamSetup,
  grids,
  isDanger,
  isHoverBike,
  medalFor,
  opponents,
  riftSetup,
  supportsMode,
} from './catalog'
import { hazardAhead, slopeHazards, type HazardWarning } from './auroraDanger'
import {
  type DreamGap,
  type DreamResult,
  DreamState,
  dreamGapAt,
  dreamMetres,
  dreamRescueOffset,
  dreamRescueSeconds,
  dreamRoll,
  sweepDreamGap,
} from './dream'
import { angleDiff, clamp, damp, mix, mod, smooth } from './math'
import { RiftRoute, riftStart } from './rift'
import { trackFor, type Track, type Turn } from './track'
import { DriftExit, Miss } from './techniques'
import { wakeStrength } from './strategy'
import { type Emit, type Input, Rival, Vehicle } from './vehicle'

export const STEP = 1 / 120
export const cutTimes = [30, 50, 70, 90, 110] as const
export const lastCut = cutTimes[cutTimes.length - 1]
/** Live race log. Time is in seconds since green, distance is the player's
 * cumulative route position in metres. Driver is a stable roster id (0 for
 * the player), independent of grid position. A draft event accumulates actual
 * charge until the tow ends. A drift records metres when the chain closes.
 * Sector values count gates from 1 across laps, elimination values are ranks.
 * Dream routes use signed gap numbers (negative left, positive right).
 * A negative dreamFall indicates manual rescue. dreamReset marks the cut.
 * Read the finished race for rewards, never the seekable replay view. */
export type RaceEvent = {
  type:
    | 'launch'
    | 'exit'
    | 'miss'
    | 'pad'
    | 'draft'
    | 'drift'
    | 'pass'
    | 'lostLead'
    | 'sector'
    | 'elimination'
    | 'impact'
    | 'turn'
    | 'rift'
    | HazardWarning['kind']
    | 'dreamWall'
    | 'dreamGap'
    | 'dreamRoute'
    | 'dreamFall'
    | 'dreamReset'
    | 'dreamRadio'
    | 'dreamWake'
  time: number
  distance: number
  driver: number
  value: number
}
export const SAMPLE_RATE = 15
export const FIELDS = 5
export const ghostsLimit = 6 * 60 * SAMPLE_RATE * FIELDS
export interface GhostData {
  model: number
  time: number
  samples: number[]
  splits?: number[]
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
  distance: number
  driftDistance: number
  peakChain: number
  hits: number
  pads: number
  overtakes: number
  value: number
  ghost?: GhostData
  dream?: DreamResult
}

export const raceFields = [
  'frame',
  'elapsed',
  'lap',
  'lapStart',
  'timeInLap',
  'bestLap',
  'maxSpeed',
  'driftDistance',
  'chainDistance',
  'score',
  'chain',
  'combo',
  'driftTimer',
  'peakChain',
  'driftTime',
  'hits',
  'pads',
  'wallTimer',
  'sectorDelta',
  'lastDriftDir',
  'maxProgress',
  'progressSinceRescue',
  'resetCount',
] as const

export class Race {
  readonly online: boolean
  onlineWeak = false
  resetCount = 0
  readonly setup: EventSetup
  readonly dream?: DreamState
  readonly rift?: RiftRoute
  readonly storm: boolean
  readonly powerSeed: number
  readonly player: Vehicle
  readonly all: Vehicle[]
  readonly active: Vehicle[]
  readonly duel: boolean
  duelGap = 0
  readonly elimination: boolean
  keyPass?: RaceEvent
  readonly rivals: Rival[] = []
  readonly laps: number
  get track(): Track {
    return this.player.track
  }
  // s and length are always in the same coordinate system. Their ratio
  // stays constant when a gate changes the length of the current track.
  get length() {
    return this.elimination ? Infinity : this.laps * this.track.length
  }
  distance(car = this.player) {
    return this.rift ? this.rift.distance(car.s, car.riftStage) : car.s
  }
  readonly ghost?: Vehicle
  readonly history: number[] = []
  get sectors() {
    return this.player.splits
  }
  readonly previous?: GhostData
  readonly events: RaceEvent[] = []
  readonly driftExit = new DriftExit()
  private started = false

  position = 1
  elapsed = 0
  timeInLap = 0
  lap = 1
  bestLap = 0
  lapStart = 0
  maxSpeed = 0
  driftDistance = 0
  private chainDistance = 0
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
  wake = 0
  draftTarget = 0
  lastDraft?: RaceEvent
  lastPass?: RaceEvent
  private chargedAt = -Infinity
  private practiceDone = -Infinity
  get practice() {
    if (!this.rivals.length || this.wrongWay || this.player.rescueRemaining || this.elapsed < 1.5) return
    if (this.practiceDone > 0) return this.elapsed - this.practiceDone < 1.8 ? 'passed' : undefined
    if (this.elapsed > 25) return
    if (this.lastDraft && this.elapsed - this.chargedAt < 3 && this.lastDraft.value >= 2) {
      if (this.wake > 0) return 'pull'
      return this.player.powered ? 'pass' : 'boost'
    }
    if (this.draft) return 'hold'
    if (
      !this.player.powered &&
      this.player.nitro < 100 &&
      this.active.some(
        d =>
          d.track === this.track &&
          !d.finish &&
          !d.rescueRemaining &&
          d.s > this.player.s + 5 &&
          d.s < this.player.s + 68
      )
    )
      return 'follow'
  }
  turn?: Turn & { distance: number }
  private called = -Infinity
  // A presentation cue, retained across prediction corrections so the
  // same rock doesn't sound again when a driver brakes or reconnects.
  private announcedHazard = -Infinity
  result?: RaceResult
  onEvent: Emit = () => {}
  private frame = 0
  private overtakeLock = 0
  private duelLeaderEstablished = false
  private readonly passArmed: boolean[] = []
  private readonly before: number[] = []
  private readonly ghostProgress: number[] = []
  private lastDriftDir = 0
  private maxProgress = 0
  private progressSinceRescue = 0
  private readonly recoveries: ({ gap: DreamGap; until: number } | undefined)[] = []
  private readonly beforeOffset: number[] = []
  private readonly beforeNitro: number[] = []

  constructor(
    setup: EventSetup,
    model: number,
    ghost?: GhostData,
    {
      grid,
      showGhost = true,
      online = false,
      powerSeed = 0,
    }: { grid?: readonly number[]; showGhost?: boolean; online?: boolean; powerSeed?: number } = {}
  ) {
    this.online = online
    if (setup.mode === 'dream') setup = dreamSetup(setup.difficulty, setup.course)
    else if (setup.mode === 'rift') setup = riftSetup(setup.difficulty, riftStart(powerSeed), setup.laps)
    else if (!supportsMode(setup.course, setup.mode)) setup = { ...setup, course: 0 }
    this.setup = setup
    this.storm = isDanger(setup)
    this.powerSeed = this.storm || setup.mode === 'rift' ? powerSeed : 0
    const t = trackFor(setup.course, setup.mode === 'dream')
    this.player = new Vehicle(t, model, 0, '你', this.storm)
    if (t.dream) this.dream = new DreamState(t.dream, this.player)
    if (setup.mode === 'rift') this.rift = new RiftRoute(setup.laps, this.powerSeed)
    this.duel = setup.mode === 'duel'
    this.elimination = setup.mode === 'elimination'
    this.laps = this.duel
      ? clamp(setup.laps, 1, 2)
      : setup.mode === 'race' || this.dream || this.rift
        ? setup.laps
        : 1
    this.player.place(0, this.duel ? -3.15 : 0)
    this.all = [this.player]
    if (!online && competitive(setup.mode)) {
      grid ??= grids[setup.course]
      const chosen = setup.rival && opponents[setup.rival - 1] ? setup.rival : 3
      for (let i = 1; i <= opponents.length; i++) {
        if (this.duel && chosen !== i) continue
        const { model, name } = opponents[i - 1]
        const ai = new Rival(t, model, i, name, this.storm)
        const slot = this.duel ? 0 : grid.indexOf(i)
        ai.gridSlot = slot
        ai.place(this.duel ? 0 : 9 + (4 - slot) * 6.3, slot % 2 ? -3.15 : 3.15)
        this.rivals.push(ai)
        this.passArmed[i] = !this.duel
        this.all.push(ai)
      }
      this.player.gridSlot = this.duel ? 0 : opponents.length
      this.position = this.duel ? 1 : this.all.length
    } else if (setup.mode === 'time' && ghost && ghost.samples.length > FIELDS) {
      this.previous = ghost
      if (showGhost) {
        this.ghost = new Vehicle(t, ghost.model, -1, '个人最佳')
        this.ghost.place(0)
        this.ghostActive = true
      }
      // Keep an index of the first time the ghost reached each distance.
      // This remains monotonic even if it stopped or reversed during a run.
      let furthest = -Infinity
      for (let i = 0; i < ghost.samples.length; i += FIELDS) {
        if (ghost.samples[i] <= furthest) continue
        furthest = ghost.samples[i]
        this.ghostProgress.push(i)
      }
    }
    if (this.rift) for (const car of this.all) this.rift.restore(car, 0)
    this.active = this.all.slice()
  }

  // One car is authoritative per simulation. Remote cars in all/active are
  // presentation only. No AI, contacts, wake, or lane choice depend on them.
  captureDrive() {
    const state = {} as Record<(typeof raceFields)[number], number>
    for (const key of raceFields) state[key] = this[key]
    const recovery = this.recoveries[0]
    return {
      ...state,
      started: this.started,
      wrongWay: this.wrongWay,
      called: Number.isFinite(this.called) ? this.called : null,
      car: this.player.captureDrive(),
      driftExit: this.driftExit.capture(),
      dream: this.dream && {
        ...this.dream.result(),
        lastRescueAt: Number.isFinite(this.dream.lastRescueAt) ? this.dream.lastRescueAt : null,
        recovery: recovery ? { gap: recovery.gap.id, until: recovery.until } : null,
      },
    }
  }

  restoreDrive(state: ReturnType<Race['captureDrive']>) {
    for (const key of raceFields) this[key] = state[key]
    this.started = state.started
    this.wrongWay = state.wrongWay
    this.called = state.called ?? -Infinity
    this.rift?.restore(this.player, state.car.riftStage!)
    this.player.restoreDrive(state.car)
    this.driftExit.restore(state.driftExit)
    if (this.dream && state.dream) {
      const { recovery, lastRescueAt } = state.dream
      this.dream.restore({ ...state.dream, lastRescueAt: lastRescueAt ?? -Infinity })
      this.dream.awake = this.player.finish > 0
      this.recoveries[0] = recovery
        ? { gap: this.dream.layout.gaps[recovery.gap - 1], until: recovery.until }
        : undefined
    }
    this.result = undefined
    this.turn = undefined
    this.events.length = 0
  }

  private mark(type: RaceEvent['type'], value = 0, driver = 0, time = this.elapsed) {
    const event = { type, value, driver, time, distance: this.distance() }
    this.events.push(event)
    return event
  }

  greenLight(miss: Miss) {
    if (this.started || this.frame) return
    this.started = true
    if (miss) this.emit('miss', miss)
    else {
      this.player.skillBoost = 0.6
      this.emit('launch')
    }
  }

  interruptSkills() {
    this.driftExit.interrupt()
  }

  private emit: Emit = (name, value) => {
    if (name === 'launch' || name === 'exit' || name === 'miss' || name === 'pad' || name === 'impact')
      this.mark(name, value)
    if (name === 'impact' && (value || 0) > 0.28) {
      this.hits++
      this.endChain(true)
    }
    if (name === 'pad') this.pads++
    this.onEvent(name, value)
  }

  private endChain(lost: boolean) {
    if (this.chainDistance > 0) this.mark('drift', this.chainDistance)
    this.chainDistance = 0
    if (this.chain > 30) {
      const value = Math.round(this.chain * this.combo * (lost ? 0.3 : 1))
      this.peakChain = Math.max(this.peakChain, value)
      this.score += value
      this.emit('bank', lost ? -value : value)
    }
    this.chain = this.driftTimer = this.driftTime = this.lastDriftDir = 0
    this.combo = 1
  }

  private callTurn() {
    const p = this.player
    if (this.wrongWay || p.speed < 14) {
      this.turn = undefined
      return
    }
    if (this.turn && p.s <= this.turn.s && this.turn.s - p.s < 220) {
      this.turn.distance = this.turn.s - p.s
      return
    }
    this.turn = undefined
    const t = this.track,
      local = p.s % t.length
    const bend = t.turns.find(b => b.s >= local) ?? t.turns[0]
    if (!bend) return
    const distance = bend.s - local + (bend.s < local ? t.length : 0)
    const at = p.s + distance
    const gate = this.rift?.gates[p.riftStage]
    if (distance > clamp(p.speed * 2.42, 65, 187) || at > (gate?.s ?? this.length)) return
    this.turn = { ...bend, s: at, distance }
    if (at > this.called + 0.5) {
      this.called = at
      const direction = Math.sign(bend.k) * bend.grade
      this.mark('turn', direction)
      this.emit('turn', direction)
    }
  }

  private callHazard() {
    const p = this.player
    if (this.wrongWay || p.s <= this.maxProgress || p.speed < 4) return
    const warning = this.hazard
    if (!warning || !warning.distance) return
    const at = p.s + warning.distance
    if (at <= this.announcedHazard + 0.5) return
    this.announcedHazard = at
    this.emit('hazard')
    // Jump to the approach. Keep routine half-lane ice out of the
    // highlights so the moving hazards are easy to find on longer tapes.
    if (!this.online && (warning.kind !== 'ice' || !warning.side)) this.mark(warning.kind, warning.side)
  }

  private driftScore(input: Input) {
    const p = this.player
    const factor = smooth(0.06, 0.4, Math.abs(p.slip))
    // Award each stretch of road once. A reset or driving back through a
    // corner cannot be used to farm additional chains on the same section.
    const distance = Math.min(p.speed * STEP, p.s - this.maxProgress)
    const valid =
      distance > 0 && factor > 0.14 && p.drift > 0.2 && p.speed > 11 && p.collision < 0.18 && !this.wrongWay
    const exit = this.driftExit.step(p, input, valid, this.wrongWay, STEP)
    if (exit === 'exit') {
      p.skillBoost = Math.max(p.skillBoost, 0.45)
      this.emit('exit')
    } else if (exit) this.emit('miss', exit)
    if (valid) {
      if (this.driftTimer <= 0) this.emit('drift')
      if (this.lastDriftDir && Math.sign(p.slip) !== this.lastDriftDir) this.combo = Math.min(5, this.combo + 0.35)
      this.lastDriftDir = Math.sign(p.slip)
      this.driftTimer = 1.35
      this.driftTime += STEP
      this.driftDistance += distance
      this.chainDistance += distance
      this.combo = clamp(this.combo + STEP * 0.29, 1, 5)
      this.chain += distance * factor * 13.5
    } else if (this.driftTimer > 0) {
      this.driftTimer -= STEP
      if (this.driftTimer <= 0) this.endChain(false)
    }
  }

  // Audio and replay cues are one-shot crossings, even when a rescue
  // moves the player back behind the sign on the final lap.
  private dreamCues(previousS: number) {
    const from = dreamMetres(this, Math.max(previousS, this.maxProgress))
    const to = dreamMetres(this)
    const { wall, gaps, radio } = this.dream!.layout
    if (this.lap === 2 && from < wall.start && to >= wall.start) this.mark('dreamWall')
    if (this.lap === 3)
      for (const gap of gaps) {
        if (from < gap.warning && to >= gap.warning) this.mark('dreamGap', gap.id)
      }
    if (from < radio && to >= radio) {
      this.mark('dreamRadio', this.lap)
      this.emit('dreamRadio', this.lap)
    }
  }

  private checkDreamRoad(
    car: Vehicle,
    previousS: number,
    previousOffset: number,
    previousNitro: number,
    allowPads: boolean
  ) {
    // Only called for a car on its own broken lap. Sweep after contacts
    // so a nudge across the edge is subject to the same rule as steering.
    const s0 = dreamMetres(this, previousS, 3)
    const s1 = dreamMetres(this, car.s, 3)
    for (const gap of this.dream!.layout.gaps) {
      const side = sweepDreamGap(gap, s0, previousOffset, s1, car.offset)
      if (!side) continue
      if (side === 'fall') {
        // Undo even passive recharge or boost expenditure on the failed
        // tick. No pad may be claimed before this sweep succeeds.
        car.nitro = previousNitro
        this.beginRescue(car, gap)
        return
      }
      if (gap.id === 1) allowPads = false
      const routes = this.dream!.routes
      if (car === this.player && s0 < gap.end && s1 >= gap.end && routes[gap.id - 1] !== side) {
        routes[gap.id - 1] = side
        this.mark('dreamRoute', side === 'left' ? -gap.id : gap.id)
      }
    }
    if (allowPads) car.boostPads(car === this.player ? this.emit : silent)
  }

  private interruptDriving() {
    this.interruptSkills()
    this.endChain(true)
    this.wallTimer = 0
    this.wrongWay = false
    this.draft = this.wake = this.draftTarget = 0
    this.lastDraft = undefined
    this.turn = undefined
  }

  private beginRescue(car: Vehicle, gap: DreamGap, manual = false) {
    car.speed = car.throttle = car.brake = car.padBoost = car.skillBoost = car.drift = car.collision = 0
    car.boosting = false
    car.rpm = 0.16
    car.rescueRemaining = dreamRescueSeconds
    this.recoveries[car.id] = { gap, until: this.frame + Math.round(dreamRescueSeconds / STEP) }
    if (car !== this.player) return
    const dream = this.dream!
    this.resetCount++
    this.interruptDriving()
    this.maxProgress = Math.max(car.s, this.maxProgress)
    dream.rescues++
    dream.resets++
    const value = manual ? -gap.id : gap.id
    this.mark('dreamFall', value)
    this.emit('dreamFall', value)
  }

  private advanceRescue(car: Vehicle) {
    const { gap, until } = this.recoveries[car.id]!
    car.rescueRemaining = (until - this.frame) * STEP
    if (this.frame < until) return
    this.recoveries[car.id] = undefined
    this.returnToRight(car, 2 * this.track.length + gap.respawn)
    car.speed = 60 / 3.6
    car.gear = 1
    car.shiftTimer = 0
    car.immunity = 1.8
    if (car !== this.player) return
    this.dream!.lastRescueAt = this.elapsed
    // Keep credited distance and the last claimed pad, but allow a new
    // approach without tripping the anti-reverse reset on the next tick.
    this.progressSinceRescue = car.s
    this.mark('dreamReset', gap.id)
    this.emit('reset', gap.id)
  }

  // The marked landing stays at +4 m when empty. A second car may return
  // beside it. If traffic fills both lanes, queue behind the occupied row.
  private returnToRight(car: Vehicle, s: number) {
    for (; ; s -= 8) {
      const lane = this.openLane(car, s, [dreamRescueOffset, dreamRescueOffset + 3])
      if (lane !== undefined) return car.place(s, lane)
    }
  }

  private openLane(car: Vehicle, s: number, lanes: number[]) {
    if (this.online) return lanes[0]
    return lanes.find(x =>
      this.active.every(other => {
        if (other === car || other.track !== car.track || other.rescueRemaining || (this.dream && other.finish))
          return true
        const gap = this.track.trafficDelta(s, other.s)
        return Math.abs(gap) > 6 || Math.abs(other.offset - x) > 2.8
      })
    )
  }

  resetCar(automatic = false) {
    if (this.result || this.player.rescueRemaining) return
    const p = this.player
    const broken = this.lap === 3 && this.dream?.layout
    const gap = broken && dreamGapAt(dreamMetres(this), broken)
    if (gap) {
      this.beginRescue(p, gap, !automatic)
      return
    }
    this.resetCount++
    this.interruptDriving()
    const s = clamp(Math.max(p.s, this.progressSinceRescue - 100), 0, this.length - 0.5)
    // A reset just before a cut must not aim down the missing centre lane.
    const metres = broken ? dreamMetres(this, s) : 0
    if (broken && broken.gaps.some(g => metres >= g.respawn && metres <= g.end)) this.returnToRight(p, s)
    else p.place(s, this.openLane(p, s, [0, -3.4, 3.4, -6.8, 6.8]) ?? 0)
    p.speed = clamp(p.speed * 0.25, 0, 13)
    p.immunity = 1.8
    if (this.dream) {
      this.dream.resets++
      // RaceClock reads the manual button just before the next tick.
      // Put its replay marker on the first pose after the cut.
      this.mark('dreamReset', 0, 0, automatic ? this.elapsed : (this.frame + 1) * STEP)
    }
    this.emit('reset')
  }

  private contacts() {
    if (this.rift) for (const car of this.active) car.riftClearance = Math.max(0, car.riftClearance - STEP)
    // Repeat only for cars touching a barrier or multiple opponents.
    for (let pass = 0; pass < 8; pass++) {
      let moved = false
      for (let i = 0; i < this.active.length - 1; i++) {
        for (let j = i + 1; j < this.active.length; j++) {
          const a = this.active[i],
            b = this.active[j]
          if (a.track !== b.track || a.riftClearance || b.riftClearance) continue
          // Lapped cars can occupy the same XZ position on two different
          // surfaces. Neighbours across the start line still share a road.
          if (
            this.dream &&
            (a.rescueRemaining ||
              b.rescueRemaining ||
              a.finish ||
              b.finish ||
              Math.abs(a.s - b.s) > this.track.length / 2)
          )
            continue
          if (resolvePair(a, b, this.emit)) moved = true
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
      Number(p.powered)
    )
  }

  private referenceTime(distance: number, prev: GhostData) {
    const samples = prev.samples
    const target = distance * 100
    let lo = 0,
      hi = this.ghostProgress.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (samples[this.ghostProgress[mid]] < target) lo = mid + 1
      else hi = mid
    }
    const next = this.ghostProgress[lo]
    if (next === 0) return 0
    if (next === undefined) return prev.time
    const start = next - FIELDS
    const fraction = clamp((target - samples[start]) / (samples[next] - samples[start]))
    return mix(start / FIELDS / SAMPLE_RATE, Math.min(prev.time, next / FIELDS / SAMPLE_RATE), fraction)
  }

  get sectorReport() {
    const g = this.previous
    const prior =
      g &&
      (g.splits ?? [this.referenceTime(this.length / 3, g), this.referenceTime((this.length * 2) / 3, g), g.time])
    const rows = this.sectors.map((time, i) => {
      const start = this.sectors[i - 1] ?? 0
      const duration = time - start
      const delta = prior ? duration - (prior[i] - (prior[i - 1] ?? 0)) : undefined
      return { start, duration, delta, worst: false }
    })
    if (prior && rows.length) {
      const loss = rows.reduce((a, b) => (a.delta! >= b.delta! ? a : b))
      loss.worst = loss.delta! >= 0.0005
    }
    return rows
  }

  private updateGhost() {
    if (this.frame % (120 / SAMPLE_RATE) === 0) this.sampleCar()
    const g = this.ghost,
      prev = this.previous
    if (!g || !prev) return
    const samples = prev.samples
    this.ghostDelta = this.elapsed - this.referenceTime(this.player.s, prev)
    const time = this.elapsed * SAMPLE_RATE
    const index = Math.floor(time) * FIELDS
    this.ghostActive = index + FIELDS < samples.length && this.elapsed < prev.time
    if (!this.ghostActive) return
    const k = clamp((time % 1) / Math.max(0.0001, Math.min(1, prev.time * SAMPLE_RATE - Math.floor(time))))
    const blend = (i: number) => mix(samples[index + i], samples[index + FIELDS + i], k)
    const previousLean = g.lean
    g.place(blend(0) / 100, blend(1) / 100)
    const heading = samples[index + 2] / 1000
    g.heading = heading + angleDiff(heading, samples[index + FIELDS + 2] / 1000) * k
    g.speed = blend(3) / 10
    if (isHoverBike(g.model)) {
      // Reconstruct the bank from adjacent headings without expanding the
      // five-field ghost format. A wrapped yaw must not flip the rider.
      const turn = angleDiff(heading, samples[index + FIELDS + 2] / 1000) * SAMPLE_RATE
      // Match the rider's 120 Hz response between the 15 Hz samples.
      g.lean = damp(previousLean, clamp(turn, -1.6, 1.6) * Math.abs(g.speed) * 0.0009, 8, STEP)
    } else g.spin += (g.speed * STEP) / 0.352
    g.boosting = samples[index + 4] === 1
  }

  private crossing(start: number, end: number, line: number) {
    return this.elapsed - STEP + STEP * clamp((line - start) / Math.max(0.00001, end - start))
  }

  private standings(previousS: number) {
    const p = this.player
    const passes = this.overtakes
    const finish = p.s >= this.length ? this.crossing(previousS, p.s, this.length) : Infinity
    let position = 1,
      wake = 0,
      target = 0
    for (const r of this.rivals) {
      if (r.eliminatedAt) continue
      const split = ((r.splits.length + 1) * r.track.length) / 3
      if (!r.finish && r.s >= split) r.splits.push(this.crossing(this.before[r.id], r.s, split))
      const nextLap = (r.lapTimes.length + 1) * r.track.length
      if (!r.finish && r.s >= nextLap) {
        const time = this.crossing(this.before[r.id], r.s, nextLap)
        r.lapTimes.push(time - r.lapTimes.reduce((a, b) => a + b, 0))
        if (!this.elimination && r.s >= this.laps * r.track.length) r.finish = time
      }
      const gap = this.distance(r) - this.distance(p)
      const ahead = r.finish ? r.finish < finish : gap === 0 ? compareDrivers(r, p) < 0 : gap > 0
      if (this.duel) {
        const winningTime = Math.min(finish, r.finish || Infinity)
        if (Number.isFinite(winningTime)) {
          const fraction = clamp(1 - (this.elapsed - winningTime) / STEP)
          const lead = mix(this.before[r.id] - previousS, gap, fraction)
          this.duelGap = Math.abs(lead)
        }
        // The two grid lanes project onto the centre line with a few mm of
        // error. Wait for a visible lead before counting changes, then keep
        // full precision for every pass, including a photo finish.
        const wasAhead = this.before[r.id] - previousS
        if (Math.abs(wasAhead) >= 0.5 || Number.isFinite(winningTime)) this.duelLeaderEstablished = true
        if (this.duelLeaderEstablished) {
          if (wasAhead < 0 && ahead) this.keyPass = this.mark('lostLead', 0, r.id)
          if (wasAhead > 0 && !ahead && !this.wrongWay) this.passArmed[r.id] = true
        }
      }
      if (p.rescueRemaining || r.rescueRemaining) {
        // A recovery can cost positions but isn't a pass or a tow.
        this.passArmed[r.id] = false
        if (ahead) position++
        continue
      }
      if (ahead) {
        position++
        if (gap > 7) this.passArmed[r.id] = true
      } else if (this.passArmed[r.id] && !this.wrongWay) {
        this.passArmed[r.id] = false
        this.overtakes++
        this.lastPass = this.mark('pass', 0, r.id)
        if (this.lastDraft?.driver === r.id && this.lastDraft.value >= 2 && this.elapsed - this.chargedAt < 3)
          this.practiceDone = this.elapsed
        if (this.duel) this.keyPass = this.lastPass
      }
      const strength = this.wrongWay ? 0 : wakeStrength(p, r)
      if (strength > wake) {
        wake = strength
        target = r.id
      }
    }
    this.wake = wake
    this.draftTarget = target
    // A physical wake can still throw spray with a full tank. The lamp,
    // chime and mission event require fuel actually transferred this tick.
    if (wake && !p.powered && p.nitro < 100 && p.s > this.maxProgress) {
      if (!this.draft) this.emit('draft', target)
      // A wheel crossing the edge of the wake may interrupt charging for a
      // few ticks. Keep the meter exact but record a single drafting manoeuvre.
      if (this.lastDraft?.driver !== target || this.elapsed - this.chargedAt > 0.25) {
        this.lastDraft = this.mark('draft', 0, target)
      }
      this.draft = damp(this.draft, wake, 7, STEP)
      const amount = Math.min(100 - p.nitro, 13 * this.draft * STEP)
      p.nitro += amount
      this.lastDraft.value += amount
      this.chargedAt = this.elapsed
      if (p.nitro >= 100) this.draft = 0
    } else this.draft = 0
    this.overtakeLock -= STEP
    if (
      position < this.position &&
      this.overtakeLock < 0 &&
      (!this.duel || this.duelLeaderEstablished) &&
      (!this.dream || this.overtakes > passes)
    ) {
      this.emit('pass', position)
      this.overtakeLock = 0.7
    }
    this.position = position
  }

  // Fixed-tick integration also drives scoring and replay sampling. The host is
  // free to draw more or fewer frames without changing any of these decisions.
  step(input: Input, assist = 1) {
    if (this.result) return
    const p = this.player
    let previousS = p.s
    if (this.setup.mode === 'time') this.updateGhost()
    this.frame++
    this.elapsed = this.frame * STEP
    this.timeInLap = this.elapsed - this.lapStart
    const recovering = p.rescueRemaining > 0
    const previousOffset = p.offset
    const previousNitro = p.nitro
    const broken = !!this.dream && this.lap === 3
    const allowPads = !recovering && p.step(STEP, input, assist, this.emit, broken)
    for (const driver of this.rivals) {
      if (driver.eliminatedAt) continue
      this.before[driver.id] = driver.s
      if (driver.rescueRemaining) continue
      if (this.storm || (this.dream && driver.s >= 2 * this.track.length && !driver.finish)) {
        this.beforeOffset[driver.id] = driver.offset
        if (this.dream) this.beforeNitro[driver.id] = driver.nitro
      }
      driver.drive(STEP, this.elapsed, this.active, this.setup.difficulty, this.duel)
    }
    if (this.rivals.length) this.contacts()
    // Sweep after contacts. Convert the previous sample and the anti-reverse
    // markers too, so changing scale cannot create a split, reset or drift.
    if (this.rift) {
      const gate = this.rift.cross(p, this.online ? undefined : this.active)
      if (gate) {
        const scale = gate.to.length / gate.from.length
        previousS *= scale
        this.maxProgress *= scale
        this.progressSinceRescue *= scale
        this.turn = undefined
        this.called = -Infinity
        this.mark('rift', gate.to.index)
        this.emit('rift', gate.to.index)
      }
      for (const rival of this.rivals) {
        const crossing = this.rift.cross(rival, this.active)
        if (crossing) this.before[rival.id] *= crossing.to.length / crossing.from.length
      }
    }
    const t = this.track
    if (this.storm) {
      // Online opponents are interpolated poses. Their own simulations
      // apply the very same hazards, never the local driver's clock.
      slopeHazards(p, previousS, previousOffset, this.elapsed, STEP, this.emit)
      for (const r of this.rivals)
        if (!r.finish) slopeHazards(r, this.before[r.id], this.beforeOffset[r.id], this.elapsed, STEP, silent)
    }
    if (this.dream) {
      if (recovering) this.advanceRescue(p)
      else {
        this.dreamCues(previousS)
        if (broken) this.checkDreamRoad(p, previousS, previousOffset, previousNitro, allowPads)
      }
      for (const driver of this.rivals) {
        const id = driver.id
        if (driver.rescueRemaining) this.advanceRescue(driver)
        else if (!driver.finish && this.before[id] >= 2 * t.length)
          this.checkDreamRoad(driver, this.before[id], this.beforeOffset[id], this.beforeNitro[id], true)
      }
      if (recovering || p.rescueRemaining) {
        if (!this.online) this.standings(previousS)
        return
      }
    }
    this.maxSpeed = Math.max(p.kmh, this.maxSpeed)
    const facing = Math.cos(p.heading - t.node(p.s).yaw)
    this.wrongWay = (p.speed > 1 && facing < -0.15) || (p.speed < -2 && facing > 0.15) || p.s < -14
    if (Math.abs(p.offset) > t.half - 2.6 && p.speed < 6 && input.gas > 0) this.wallTimer += STEP
    else this.wallTimer = 0
    if (this.wallTimer > 2 || p.s < -90 || p.s < this.progressSinceRescue - 185) this.resetCar(true)
    if (this.rivals.length) this.standings(previousS)
    if (p.rescueRemaining) return
    this.callTurn()
    if (this.storm) this.callHazard()
    this.driftScore(input)
    this.maxProgress = Math.max(p.s, this.maxProgress)
    this.progressSinceRescue = Math.max(p.s, this.progressSinceRescue)
    if (this.duel && this.rivals[0].finish && this.position === 2) {
      this.complete(this.rivals[0].finish)
      return
    }
    const nextSplit = ((this.sectors.length + 1) / 3) * t.length
    if (p.s >= nextSplit && ((!this.dream && !this.online) || previousS < nextSplit)) {
      const time = this.crossing(previousS, p.s, nextSplit)
      this.sectors.push(time)
      this.mark('sector', this.sectors.length, 0, time)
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
    if (
      p.s >= this.lap * t.length &&
      ((!this.dream && !this.online) || previousS < this.lap * t.length) &&
      (!this.online || this.sectors.length === this.lap * 3)
    ) {
      const time = this.sectors[this.lap * 3 - 1] ?? this.crossing(previousS, p.s, this.lap * t.length)
      const lapTime = time - this.lapStart
      p.lapTimes.push(lapTime)
      this.bestLap = Math.min(this.bestLap || Infinity, lapTime)
      this.lapStart = time
      this.timeInLap = this.elapsed - time
      if (this.elimination || this.lap < this.laps) {
        this.lap++
        this.emit('lap', lapTime)
      } else {
        p.finish = time
        this.timeInLap = lapTime
        this.complete(time)
      }
    }
    if (this.elimination) this.eliminate()
  }

  get order() {
    if (this.online)
      return this.active.slice().sort((a, b) => {
        const x = a.online!,
          y = b.online!
        return Number(x.dnf) - Number(y.dnf) || x.rank - y.rank || x.seat - y.seat
      })
    return this.active.slice().sort(compareDrivers)
  }

  // Lapped drivers can meet on the flat straights but not across a missing
  // deck. Use the actual laps to compare both roads at the same station.
  surfaceVisibility(other: Vehicle) {
    if (other.track !== this.track) return 0
    if (!other.online) return 1
    if (other.online.dnf || other.finish) return 0
    if (!this.dream || this.lap === other.online.lap) return 1
    const remoteLap = other.online.lap
    const { layout } = this.dream
    const s = mod(other.s, this.track.length)
    const angle = dreamRoll(this.lap, s, layout) - dreamRoll(remoteLap, s, layout)
    let visibility = 1 - smooth(0, 0.16, Math.abs(angle))
    if (this.lap === 3 || remoteLap === 3) {
      for (const gap of layout.gaps) {
        visibility *= smooth(0, 18, Math.max(gap.start - s, s - gap.end))
      }
    }
    return visibility
  }

  get nextCut() {
    return cutTimes[this.all.length - this.active.length] ?? lastCut
  }

  get hazard() {
    if (this.storm && !this.result) return hazardAhead(this.player, this.elapsed)
  }

  get finalStage() {
    if (this.elimination) return this.active.length <= 2
    return this.laps > 1 ? this.lap === this.laps : this.sectors.length >= 2
  }

  get danger() {
    if (!this.elimination || this.result || this.active.length < 2) return
    const order = this.order
    const driver = order.at(-1)!
    return {
      driver,
      gap: order.at(-2)!.s - driver.s,
      seconds: Math.ceil(this.nextCut - this.elapsed),
      final: order.length === 2,
    }
  }

  private eliminate() {
    const left = this.nextCut / STEP - this.frame
    if (left > 0) {
      if (left <= 5 / STEP && left % (1 / STEP) === 0) this.emit('warning', left * STEP)
      return
    }
    const order = this.order
    const out = order.at(-1)!
    out.eliminatedAt = this.elapsed
    this.active.splice(this.active.indexOf(out), 1)
    this.mark('elimination', order.length, out.id)
    this.emit('elimination', out.id)
    this.position = order.indexOf(this.player) + 1
    if (out.id === this.draftTarget) this.draft = this.wake = this.draftTarget = 0
    if (out === this.player || this.active.length === 1) this.complete(this.elapsed)
  }

  private complete(time: number) {
    const p = this.player,
      mode = this.setup.mode
    this.elapsed = time
    // The final sample may be a fraction of a physics step. Keep its events
    // on the playable timeline, including an overtake just before the line.
    for (let i = this.events.length - 1; i >= 0 && this.events[i].time >= time - STEP; i--)
      this.events[i].time = Math.min(this.events[i].time, time)
    if (this.previous) this.ghostDelta = time - this.previous.time
    this.ghostActive = false
    this.endChain(false)
    if (mode === 'time') this.sampleCar()
    if (this.dream) {
      this.dream.awake = true
      this.mark('dreamWake')
      this.mark('dreamRadio', 4)
      this.emit('dreamRadio', 4)
    }
    const value = competitive(mode) ? this.position : mode === 'drift' ? this.score : time
    this.result = {
      setup: { ...this.setup, ...(this.duel ? { laps: this.laps, rival: this.rivals[0].id } : {}) },
      ...(this.dream && { dream: this.dream.result() }),
      model: p.model,
      lapTimes: [...p.lapTimes],
      total: time,
      position: this.position,
      score: this.score,
      medal: medalFor(this.setup, value),
      maxSpeed: this.maxSpeed,
      distance: this.rift
        ? this.rift.length
        : this.duel
          ? Math.max(0, this.length - (this.position === 1 ? 0 : this.duelGap))
          : clamp(p.s, 0, this.length),
      driftDistance: Math.round(this.driftDistance),
      peakChain: this.peakChain,
      value,
      hits: this.hits,
      pads: this.pads,
      overtakes: this.overtakes,
      ghost:
        mode === 'time' && this.history.length < ghostsLimit
          ? { time, samples: this.history, model: p.model, splits: [...this.sectors] }
          : undefined,
    }
    this.emit('finish', this.position)
  }
}

// Use the same order for the leaderboard and elimination. At a dead heat,
// compare the first crossing of the common sector, then the actual grid.
function compareDrivers(a: Vehicle, b: Vehicle) {
  if (a.finish || b.finish) return (a.finish || Infinity) - (b.finish || Infinity)
  const gap = a.track === b.track ? b.s - a.s : b.s / b.track.length - a.s / a.track.length
  if (gap) return gap
  const split = Math.floor((a.s * 3) / a.track.length) - 1
  return (a.splits[split] ?? 0) - (b.splits[split] ?? 0) || a.gridSlot - b.gridSlot
}

// The separating axes are the lateral and forward vectors of both chassis.
// Use the actual slip angle so a sliding tail can contact a rival independently
// of where that vehicle's centre projects onto the road.
const silent: Emit = () => {}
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
    const force = clamp(closing / 30 + 0.025)
    if (!a.immunity) a.impact(force, ar > 0 ? 1 : -1, a.id === 0 ? emit : silent)
    if (!b.immunity) b.impact(force, br > 0 ? -1 : 1, silent)
  }
  const push = depth + 0.003
  a.separate(-nx * push * massFraction, -nz * push * massFraction)
  b.separate(nx * push * (1 - massFraction), nz * push * (1 - massFraction))
  return true
}
