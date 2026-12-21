import assert from 'node:assert/strict'
import test from 'node:test'
import { angleDiff } from '../src/game/math'
import { nearbyArc } from '../src/game/auroraPower'
import { FinishDrive } from '../src/game/finish'
import { Race, STEP } from '../src/game/race'
import { RaceTape } from '../src/game/replay'
import { idleInput } from '../src/game/vehicle'
import { testDriver } from './driver'

const start = () => new Race({ mode: 'race', course: 0, difficulty: 2, laps: 1 }, 0)
const near = (a: number, b: number, tolerance = 1e-4) =>
  assert.ok(Math.abs(a - b) <= tolerance, `${a} differs from ${b} by more than ${tolerance}`)

test('the first pose is usable immediately and independent of a live time trial and ghost', () => {
  const source = new Race({ mode: 'time', course: 1, difficulty: 0, laps: 1 }, 2, {
    samples: [0, 0, 0, 0, 0, 100, 0, 0, 0, 0],
    time: 1,
    model: 1,
  })
  source.player.name = 'NOVA'
  source.player.speed = 25
  source.player.nitro = 72
  const tape = new RaceTape(source),
    copy = tape.view
  assert.equal(tape.start, 0)
  assert.equal(tape.end, 0)
  assert.ok(copy !== source && copy.setup !== source.setup && copy.player !== source.player)
  assert.equal(copy.track, source.track)
  assert.equal(copy.player.name, 'NOVA')
  assert.equal(copy.player.model, 2)
  assert.equal(copy.player.kmh, 90)
  assert.equal(copy.all.length, 1)
  assert.ok(!copy.ghost && !copy.ghostActive && source.ghost)
  copy.player.nitro = 0
  copy.setup.difficulty = 2
  assert.equal(source.player.nitro, 72)
  assert.equal(source.setup.difficulty, 0)
  assert.equal(tape.seek(Infinity), copy)
  assert.equal(copy.player.nitro, 72)
  assert.equal(tape.seek(NaN).elapsed, 0)
  assert.equal(source.history.length, 0)
})

test('Aurora replay seeks restore the storm, road warnings and original lighting without touching the race', () => {
  const setup = { mode: 'race', course: 4, difficulty: 1, laps: 1, danger: true } as const
  const race = new Race(setup, 0, undefined, { powerSeed: 52734 })
  const tape = new RaceTape(race)
  const alerts: number[] = []
  race.onEvent = name => {
    if (name === 'hazard') alerts.push(race.player.s)
  }
  const sample = (r: Race) => ({
    warning: r.hazard?.kind,
    side: r.hazard?.side,
    arc: nearbyArc(r.track, r.player.s, r.elapsed, r.powerSeed),
  })
  const poses = new Map<number, ReturnType<typeof sample>>()
  // Finish the last partial recording packet before seeking to the 20 s mark.
  for (let tick = 0; tick < 20 * 120 + 5; tick++) {
    race.step(testDriver(race))
    tape.capture(race)
    if (tick % 30 === 29) poses.set(race.elapsed, sample(race))
  }
  assert.ok([...poses.values()].some(f => f.warning === 'ice'))
  assert.ok([...poses.values()].some(f => f.arc !== 0))
  assert.ok(alerts.some(s => s >= 140 && s < 141))
  assert.equal(alerts.filter(s => s < 478).length, 1)
  const rocks = race.events.filter(e => e.type === 'rock')
  assert.equal(rocks.length, 1)
  assert.equal(tape.seek(rocks[0].time + STEP).hazard?.kind, 'rock')
  assert.ok(tape.end >= 20)
  assert.ok(tape.view.storm)
  assert.equal(tape.view.powerSeed, race.powerSeed)
  assert.equal(new FinishDrive(race).view.powerSeed, race.powerSeed)
  const saved = race.captureDrive()
  const alertCount = alerts.length
  for (const [time, expected] of [...poses].reverse()) {
    const pose = sample(tape.seek(time))
    assert.equal(pose.warning, expected.warning)
    assert.equal(pose.side, expected.side)
    near(pose.arc, expected.arc, 0.005)
  }
  assert.deepEqual(race.captureDrive(), saved)
  assert.equal(alerts.length, alertCount)
})

test('interpolates all six cars across the lap and yaw seams without reversing the wheels', () => {
  const race = start()
  for (const [i, v] of race.all.entries()) {
    v.place(race.track.length - 0.5, i - 3)
    v.heading = Math.PI - 0.02
    v.spin = i + 300
    v.speed = 80
    v.rpm = 0.7
    v.slip = -0.18
  }
  const tape = new RaceTape(race)
  for (const [i, v] of race.all.entries()) {
    v.place(race.track.length + 0.5, i - 3)
    v.heading = -Math.PI + 0.02
    v.spin = i + 312
    v.speed = 84
    v.rpm = 0.9
    v.slip = 0.04
    v.pitch = 0.08
    v.lean = 0.1
    v.steering = 0.8
    v.suspension = 0.04
    v.drift = 0.6
    v.yawRate = 0.48
  }
  race.elapsed = 5 * STEP
  tape.capture(race)
  const view = tape.seek(race.elapsed / 2)
  for (const [i, v] of view.all.entries()) {
    assert.notEqual(v, race.all[i])
    if (i) assert.equal(v, view.rivals[i - 1])
    assert.equal(v.model, race.all[i].model)
    assert.equal(v.name, race.all[i].name)
    near(v.s, race.track.length, 0.001)
    near(v.offset, i - 3)
    near(Math.abs(v.heading), Math.PI)
    near(v.spin, i + 306)
    near(v.speed, 82)
    near(v.rpm, 0.8)
    near(v.slip, -0.07)
    near(v.pitch, 0.04)
    near(v.lean, 0.05)
    near(v.steering, 0.4)
    near(v.suspension, 0.02)
    near(v.drift, 0.3)
    near(v.yawRate, 0.24)
  }
})

test('single-tick brake, throttle, boost and gear events survive pose downsampling', () => {
  const race = start(),
    tape = new RaceTape(race)
  for (let f = 1; f <= 5; f++) {
    race.elapsed = f * STEP
    for (const [i, v] of race.all.entries()) {
      const press = f === (i % 5) + 1
      v.brake = press ? 0.83 : 0
      v.throttle = press ? 0 : 1
      v.boosting = f === 2
      v.padBoost = f === 4 ? 1.2 : 0
      v.impactSide = press ? (i % 2 ? 1 : -1) : 0
      if (f >= 3) {
        v.gear = 2
        v.shiftTimer = 0.2 - (f - 3) * STEP
      }
    }
    tape.capture(race)
    if (f < 5) assert.equal(tape.end, 0)
  }
  for (const f of [1, 4, 3, 2, 5, 0, 2]) {
    const view = tape.seek(f * STEP)
    for (const [i, v] of view.all.entries()) {
      const press = f === (i % 5) + 1
      near(v.brake, press ? 0.83 : 0, 0.002)
      assert.equal(v.throttle, press || !f ? 0 : 1)
      assert.equal(v.boosting, f === 2)
      assert.equal(v.padBoost > 0, f === 4)
      assert.equal(v.impactSide, press ? (i % 2 ? 1 : -1) : 0)
      assert.equal(v.gear, f >= 3 ? 2 : 1)
      if (f >= 3) near(v.shiftTimer, 0.2 - (f - 3) * STEP)
    }
  }
})

test('a reset cuts only the repositioned car and keeps competitors moving', () => {
  const race = start()
  race.player.place(130, 7)
  race.player.speed = 48
  race.rivals[0].speed = 40
  const tape = new RaceTape(race)
  const before = race.rivals[0].s
  for (let i = 0; i < 2; i++) {
    race.step(idleInput())
    tape.capture(race)
  }
  const beforeOffset = race.player.offset
  race.resetCar()
  race.step(idleInput())
  tape.capture(race)
  near(tape.end, 3 * STEP)
  const early = tape.seek(2.5 * STEP)
  near(early.player.offset, beforeOffset)
  assert.ok(early.rivals[0].s > before && early.rivals[0].s < race.rivals[0].s)
  const late = tape.seek(3 * STEP)
  near(late.player.offset, 0, 0.05)
  assert.ok(late.player.immunity > 1.7)
  near(tape.seek(0).player.offset, 7)
})

test('a hard wall strike retains the pose and speed immediately before and after contact', () => {
  const race = start(),
    p = race.player
  p.place(12, race.track.half - 2.6)
  p.speed = 83
  p.heading += 0.42
  const tape = new RaceTape(race)
  let before = { ...p }
  for (let i = 0; i < 10 && !p.collision; i++) {
    before = { ...p }
    race.step(idleInput(), 0)
    tape.capture(race)
  }
  assert.ok(p.collision > 0 && before.speed - p.speed > 15)
  const early = tape.seek(race.elapsed - STEP).player
  near(early.speed, before.speed)
  near(early.x, before.x)
  near(early.z, before.z)
  near(early.heading, before.heading)
  near(early.collision, 0)
  const late = tape.seek(race.elapsed).player
  near(late.speed, p.speed)
  near(late.heading, p.heading)
  near(late.collision, p.collision)
  assert.equal(late.impactSide, p.impactSide)
})

test('a fractional finish shorter than one recording interval still has its own final pose', () => {
  const race = start()
  race.player.place(race.length - 0.16)
  race.player.speed = 53
  const tape = new RaceTape(race)
  race.step(idleInput())
  assert.ok(race.result && race.result.total < STEP)
  tape.capture(race)
  tape.capture(race)
  assert.equal(tape.end, race.result.total)
  const end = tape.seek(900)
  assert.equal(end.elapsed, race.result.total)
  near(end.player.s, race.player.s, 0.001)
  near(end.player.z, race.player.z)
  assert.ok(!end.result)
  near(tape.seek(-1).player.s, race.length - 0.16, 0.001)
})

test('a full race replays positions and sound inputs without changing results or dispatching events', () => {
  const race = start(),
    tape = new RaceTape(race)
  const sample = () => ({
    time: race.elapsed,
    cars: race.all.map(v => ({
      x: v.x,
      y: v.y,
      z: v.z,
      heading: v.heading,
      speed: v.speed,
      spin: v.spin,
      gear: v.gear,
      boost: v.boosting,
      pad: v.padBoost > 0,
      throttle: v.throttle,
      brake: v.brake,
    })),
  })
  const snapshots = [sample()]
  let ticks = 0,
    events = 0
  race.onEvent = () => {
    events++
  }
  while (!race.result && race.elapsed < 90) {
    race.step(testDriver(race))
    tape.capture(race)
    if (++ticks % 13 === 0 || race.result) snapshots.push(sample())
  }
  assert.ok(race.result)
  const result = structuredClone(race.result),
    live = sample(),
    eventCount = events
  assert.equal(tape.end, result.total)
  for (const { time, cars } of snapshots.reverse()) {
    const view = tape.seek(time)
    assert.equal(view.elapsed, time)
    for (const [i, v] of view.all.entries()) {
      const s = cars[i]
      assert.ok(Math.hypot(v.x - s.x, v.y - s.y, v.z - s.z) < 0.09)
      near(angleDiff(v.heading, s.heading), 0, 0.012)
      near(v.speed, s.speed, i === 0 ? 0.00001 : 0.65)
      near(v.spin, s.spin, 0.12)
      assert.equal(v.gear, s.gear)
      assert.equal(v.boosting, s.boost)
      assert.equal(v.padBoost > 0, s.pad)
      near(v.throttle, s.throttle, 0.002)
      near(v.brake, s.brake, 0.002)
    }
  }
  assert.equal(events, eventCount)
  assert.deepEqual(sample(), live)
  assert.deepEqual(race.result, result)
})

// Count just the recording's typed-array storage, excluding the playback
// race and the shared course geometry. No production diagnostics are needed.
function recordingBytes(tape: RaceTape) {
  function bytes(value: unknown): number {
    if (!value || value === tape.view || typeof value !== 'object') return 0
    if (ArrayBuffer.isView(value)) return value.byteLength
    return Object.values(value).reduce<number>((sum, item) => sum + bytes(item), 0)
  }
  return bytes(tape)
}

test('the eight-minute ring allocates incrementally, wraps and respects the six-car memory budget', () => {
  const race = start()
  for (const [i, v] of race.all.entries()) {
    v.s = v.x = i
    v.z = 0
  }
  const tape = new RaceTape(race)
  assert.ok(recordingBytes(tape) < 100_000)
  for (let tick = 1; tick <= 500 * 120; tick++) {
    race.elapsed = tick * STEP
    for (const [i, v] of race.all.entries()) {
      v.s = 4 * race.elapsed + i
      v.x = 2 * race.elapsed + i
      v.z = 0
    }
    tape.capture(race)
  }
  near(tape.start, 20)
  near(tape.end, 500)
  assert.ok(recordingBytes(tape) < 8_000_000)
  for (const time of [20, 500, 480, 480 + 1 / 48, 20.01, 135.6, 490.02, 499.999]) {
    const view = tape.seek(time)
    for (const [i, v] of view.all.entries()) {
      near(v.s, 4 * time + i, 0.001)
      near(v.x, 2 * time + i, 0.001)
    }
  }
  assert.equal(tape.seek(1).elapsed, tape.start)
  assert.equal(tape.seek(999).elapsed, tape.end)
})

test('long Circuit recordings cover the intended distance and stay bounded when the driver waits', () => {
  for (const [laps, seconds] of [
    [1, 480],
    [2, 600],
    [3, 900],
  ]) {
    const race = new Race({ mode: 'race', course: 4, laps, difficulty: 1 }, 0)
    const tape = new RaceTape(race)
    assert.ok(recordingBytes(tape) < 100_000)
    for (let tick = 1; tick <= (seconds + 2) * 120; tick++) {
      race.elapsed = tick * STEP
      race.player.s = race.elapsed * 20
      tape.capture(race)
      if (tick === seconds * 120) assert.equal(tape.start, 0)
    }
    near(tape.start, 2)
    near(tape.end, seconds + 2)
    near(tape.seek(seconds + 1.25).player.s, (seconds + 1.25) * 20, 0.001)
    assert.ok(recordingBytes(tape) < 15_000_000)
  }
})
