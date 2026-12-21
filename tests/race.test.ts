import test from 'node:test'
import assert from 'node:assert/strict'
import { trackFor } from '../src/game/track'
import { Race, SAMPLE_RATE, STEP } from '../src/game/race'
import { cars, courses, coursesFor, type Mode } from '../src/game/catalog'
import { idleInput } from '../src/game/vehicle'
import { testDriver } from './driver'
import { timeText } from '../src/game/math'

const setup = (mode: Mode, course = 0, laps = 1) => ({ mode, course, laps, difficulty: 1 })

test('course projection is continuous through the seam, in both directions', () => {
  for (let i = 0; i < courses.length; i++) {
    const t = trackFor(i)
    for (let s = -10; s <= 2 * t.length + 20; s += 3.37) {
      const side = 7 * Math.sin(s)
      const p = t.at(s, side)
      for (const dir of [-1, 1]) {
        const loc = t.project(p.x, p.z, s + dir * 1.4)
        assert.ok(Math.abs(loc.s - s) < 0.4)
        assert.ok(Math.abs(loc.offset - side) < 0.04)
        assert.ok(Number.isFinite(p.curvature))
      }
    }
  }
})

test('every car finishes every course using only input actions', () => {
  for (const i of courses.keys())
    for (const j of cars.keys()) {
      const r = new Race(setup('race', i, 2), j)
      while (!r.result && r.elapsed < Math.max(180, r.length / 50)) r.step(testDriver(r))
      assert.ok(r.result)
      assert.equal(r.sectors.length, 6)
      assert.equal(r.result.lapTimes.length, 2)
      assert.ok(Math.abs(r.result.total - r.result.lapTimes.reduce((a, b) => a + b, 0)) < 1e-6)
      assert.ok(r.result.maxSpeed > 240)
      assert.ok(r.result.position >= 1 && r.result.position <= 6)
      assert.ok(r.all.every(v => Number.isFinite(v.speed) && Math.abs(v.offset) < r.track.half))
    }
})

test('cannot earn a gold medal by just holding the throttle', () => {
  const input = { ...idleInput(), gas: 1 }
  for (const i of coursesFor('time').keys()) {
    const r = new Race(setup('time', i), 0)
    while (!r.result && r.elapsed < 120) r.step(input)
    assert.ok(!r.result || r.result.medal < 3)
  }
})

test('crossing the start in reverse cannot finish the race, reset leaves a driveable car', () => {
  const r = new Race(setup('race'), 0)
  const brake = { ...idleInput(), brake: 1 }
  for (let f = 0; f < 3 / STEP; f++) r.step(brake)
  assert.ok(r.player.s < 0 && r.wrongWay)
  assert.equal(r.result, undefined)
  r.resetCar()
  assert.equal(r.player.s, 0)
  assert.ok(r.player.immunity > 0)
  for (let f = 0; f < 3 / STEP; f++) r.step({ ...idleInput(), gas: 1 })
  assert.ok(r.player.s > 10 && r.lap === 1)
})

test('time trial ghost reproduces an identical run within sampling error', () => {
  const r = new Race(setup('time'), 1)
  while (!r.result && r.elapsed < 80) r.step(testDriver(r))
  assert.ok(r.result?.ghost)
  const replay = new Race(setup('time'), 1, r.result.ghost)
  while (!replay.result && replay.elapsed < 80) {
    const s = replay.player.s
    replay.step(testDriver(replay))
    if (replay.ghostActive) assert.ok(Math.abs(replay.ghost!.s - s) < 0.55)
  }
  assert.equal(replay.result?.total, r.result.total)
})

test('a five-field H1 ghost banks through yaw wrap in either direction without a full roll', () => {
  const model = cars.findIndex(car => car.code === 'H1')
  for (const direction of [-1, 1]) {
    const [a, b] = direction > 0 ? [6270, 17] : [17, 6270]
    const race = new Race(setup('time'), 0, {
      model,
      time: 2 / SAMPLE_RATE,
      samples: [0, 0, a, 500, 1, 333, 0, b, 500, 0, 666, 0, b, 500, 0],
    })
    race.step(idleInput())
    const bike = race.ghost!
    const bank = direction * bike.lean
    assert.ok(bank > 0 && bank < 0.002)
    assert.ok(bike.boosting)
    for (let i = 0; i < 7; i++) race.step(idleInput())
    const peak = direction * bike.lean
    assert.ok(peak > 0.007 && peak < 0.01)
    for (let i = 0; i < 3; i++) race.step(idleInput())
    assert.ok(direction * bike.lean > bank && direction * bike.lean < peak)
    assert.equal(bike.spin, 0)
    assert.equal(bike.boosting, false)
  }
})

test('drifting earns score, chains bank once, results cannot keep ticking', () => {
  const r = new Race(setup('drift'), 2)
  while (!r.result && r.elapsed < 90) r.step(testDriver(r, true))
  assert.ok(r.result && r.score > 5000 && r.peakChain > 0 && r.combo === 1)
  const time = r.elapsed
  r.step(idleInput())
  assert.equal(r.elapsed, time)
})

test('time display carries milliseconds across minute boundaries', () => {
  assert.equal(timeText(59.9999), '01:00.000')
  assert.equal(timeText(9.001), '00:09.001')
})
