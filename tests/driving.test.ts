import test from 'node:test'
import assert from 'node:assert/strict'
import { cars, courses, type Mode } from '../src/game/catalog'
import { Race, STEP } from '../src/game/race'
import { angleDiff } from '../src/game/math'
import { idleInput, type Vehicle } from '../src/game/vehicle'
import { expertDriver, keyboardDriver, testDriver } from './driver'

function start(mode: Mode, course = 0, model = 0, difficulty = 1) {
  return new Race({ mode, course, laps: 1, difficulty }, model)
}

const fullGas = { ...idleInput(), gas: 1 }
const boost = { ...fullGas, nitro: true }

test('the S9 launches quickest, the RS holds a tight line and the LM gains grip at speed', () => {
  const launch = (model: number) => {
    const race = start('time', 0, model)
    for (let i = 0; i < 2 / STEP; i++) race.step(fullGas, 0)
    return race.player.speed
  }
  const turn = (model: number, speed: number, handbrake = false) => {
    const race = start('time', 0, model)
    race.player.speed = speed
    for (let i = 0; i < 24; i++) race.step({ ...fullGas, steer: 1, handbrake }, 0)
    return race.player
  }
  const speeds = cars.map((_, model) => launch(model))
  assert.equal(speeds[4], Math.max(...speeds))
  assert.ok(turn(3, 35).yawRate > turn(0, 35).yawRate)
  assert.ok(turn(3, 35, true).slip < turn(2, 35, true).slip)
  assert.ok(turn(5, 35).yawRate < turn(0, 35).yawRate)
  assert.ok(turn(5, 82).yawRate > turn(0, 82).yawRate)
})

test('the roadsters have distinct wheelbases, high-speed grip and drift response', () => {
  const sp = start('time', 0, 6).player,
    xr = start('time', 0, 7).player
  assert.ok(sp.halfWidth < xr.halfWidth && sp.halfLength < xr.halfLength)
  assert.ok(sp.spec.top < xr.spec.top && sp.spec.thrust > xr.spec.thrust)
  const base = xr.grip
  xr.speed = xr.spec.top / 3.6
  assert.ok(xr.grip > base && xr.grip < sp.grip)
  const drift = { ...fullGas, steer: 1, handbrake: true }
  for (const car of [sp, xr]) {
    car.speed = 46
    for (let i = 0; i < 35; i++) car.step(STEP, drift, 0, () => {})
  }
  assert.ok(sp.slip > xr.slip)
})

test('the H1 coasts, banks, boosts and reverses without gear cuts or wheel rotation', () => {
  const r = start('time', 0, 8),
    bike = r.player
  const car = start('time').player
  let shifts = 0
  r.onEvent = type => {
    if (type === 'shift') shifts++
  }
  assert.ok(bike.roadLimit(bike.yaw) > car.roadLimit(car.yaw) + 0.3)
  bike.speed = car.speed = 18
  for (let i = 0; i < 30; i++) {
    r.step(idleInput(), 0)
    car.step(STEP, idleInput(), 0, () => {})
  }
  assert.ok(bike.speed > car.speed)
  for (let i = 0; i < 250; i++) r.step(boost, 0)
  assert.ok(bike.speed > 65 && bike.powered && bike.rpm > 0.72)
  for (let i = 0; i < 20; i++) r.step({ ...fullGas, steer: -0.7 }, 0)
  assert.ok(bike.lean < 0 && bike.yawRate < 0)
  for (let i = 0; i < 410; i++) r.step({ ...idleInput(), brake: 1 }, 0)
  assert.ok(bike.speed < 0)
  assert.equal(bike.gear, -1)
  assert.equal(bike.spin, 0)
  assert.equal(bike.shiftTimer, 0)
  assert.equal(shifts, 0)
})

test('steering taps change lanes, self-centre and accept a quick countersteer', () => {
  const offsets: number[] = []
  for (const assist of [1, 2]) {
    const r = start('time', 1),
      p = r.player
    p.speed = 80
    for (let frame = 0; frame < 144; frame++) {
      r.step({ ...fullGas, steer: frame < 42 ? 1 : 0 }, assist)
    }
    assert.ok(p.offset > 4 && p.offset < 10)
    assert.equal(r.hits, 0)
    assert.ok(Math.abs(p.steering) < 0.01)
    assert.ok(Math.abs(angleDiff(p.heading, r.track.at(p.s).yaw)) < 0.08)
    offsets.push(p.offset)
  }
  assert.ok(offsets[1] < offsets[0])
  const r = start('time', 1),
    p = r.player
  p.speed = 45
  for (let i = 0; i < 18; i++) r.step({ ...fullGas, steer: 0.5 })
  assert.ok(p.steering > 0.25 && p.steering < 0.5)
  for (let i = 0; i < 15; i++) r.step({ ...fullGas, steer: -1 })
  assert.ok(p.steering < -0.4)
})

test('brakes cancel throttle and boosts, the handbrake holds, reverse needs a deliberate hold', () => {
  const r = start('time'),
    p = r.player
  p.speed = 18
  p.padBoost = 1
  const fuel = p.nitro
  r.step({ ...boost, brake: 0.6 })
  assert.ok(!p.boosting && !p.padBoost && p.nitro >= fuel && p.speed < 18)
  for (let i = 0; i < 120; i++) r.step({ ...boost, handbrake: true })
  assert.equal(p.speed, 0)
  const brake = { ...idleInput(), brake: 1 }
  for (let i = 0; i < 24; i++) r.step(brake)
  assert.equal(p.speed, 0)
  for (let i = 0; i < 120; i++) r.step(brake)
  assert.ok(p.speed < -4 && r.wrongWay)
  assert.equal(p.gear, -1)
  for (let i = 0; i < 120; i++) r.step(fullGas)
  assert.ok(p.speed > 3 && p.gear > 0 && !r.wrongWay)
})

test('boost strips preserve fuel while boosting and cannot be collected again by resetting', () => {
  const r = start('time'),
    p = r.player
  const first = r.track.pads[0]
  p.place(first.s, first.offset)
  p.speed = 45
  r.step(fullGas)
  assert.equal(r.pads, 1)
  const fuel = p.nitro
  r.step(boost)
  assert.ok(p.nitro >= fuel && p.padBoost > 0 && !p.boosting)
  const before = p.s
  r.resetCar()
  assert.ok(p.s <= before && p.speed <= 13 && p.padBoost === 0)
  r.step(fullGas)
  assert.equal(r.pads, 1)
})

test('a depleted boost does not retrigger every time a little fuel returns', () => {
  const r = start('time', 1)
  let ignitions = 0
  r.onEvent = name => {
    if (name === 'boost') ignitions++
  }
  r.player.nitro = 8
  for (let i = 0; i < 420; i++) r.step(boost)
  assert.equal(ignitions, 1)
  assert.ok(!r.player.boosting)
})

test('only an aligned moving car ahead provides drafting charge', () => {
  function charge(lane: number, nitro = false) {
    const r = start('race')
    const p = r.player,
      lead = r.rivals[0]
    r.rivals.forEach((other, i) => other.place(120 + 12 * i))
    lead.place(13, lane)
    lead.targetLane = lane
    lead.speed = p.speed = 35
    p.nitro = 35
    for (let i = 0; i < 48; i++) r.step({ ...fullGas, nitro })
    return r
  }
  const aligned = charge(0),
    adjacent = charge(6)
  assert.ok(aligned.draft > 0.8 && adjacent.draft < 0.1)
  assert.ok(aligned.player.nitro > adjacent.player.nitro + 3)
  assert.equal(charge(0, true).player.nitro, charge(6, true).player.nitro)
  aligned.resetCar()
  assert.equal(aligned.draft, 0)
})

test('simultaneous passes count individually, brief position changes do not farm passes', () => {
  const r = start('race')
  let messages = 0
  r.onEvent = name => {
    if (name === 'pass') messages++
  }
  r.player.place(65)
  r.step(fullGas)
  assert.equal(r.position, 1)
  assert.equal(r.overtakes, 5)
  assert.equal(messages, 1)
  const other = r.rivals[0]
  other.place(68, 4)
  r.step(fullGas)
  other.place(63, 4)
  r.step(fullGas)
  assert.equal(r.overtakes, 5)
  other.place(65)
  r.resetCar()
  assert.ok(Math.abs(r.player.offset - other.offset) > 2.5)
})

test('photo finishes are ordered by the fraction of the physics step when each car crossed', () => {
  for (const playerWins of [true, false]) {
    const r = start('race'),
      p = r.player,
      rival = r.rivals[0]
    p.place(r.length - (playerWins ? 0.06 : 0.44), -3.5)
    rival.place(r.length - (playerWins ? 0.44 : 0.06), 3.5)
    p.speed = rival.speed = 72
    r.step(fullGas)
    assert.ok(r.result && rival.finish > 0)
    assert.equal(r.position, playerWins ? 1 : 2)
    assert.equal(rival.lapTimes[0], rival.finish)
    assert.equal(p.finish < rival.finish, playerWins)
    assert.ok(r.result.total > 0 && r.result.total < STEP)
    assert.equal(r.elapsed, p.finish)
  }
})

test('reversing to retry a drift cannot rescore a section already covered', () => {
  const r = start('drift', 1, 2),
    p = r.player
  p.place(105)
  r.step(idleInput())
  p.place(50)
  p.speed = 38
  for (let i = 0; i < 64; i++) r.step({ ...fullGas, handbrake: true, steer: 1 })
  assert.ok(p.s < 105 && p.drift > 0.7 && p.slip > 0.2)
  assert.equal(r.chain, 0)
  assert.equal(r.driftDistance, 0)
  assert.equal(r.score, 0)
})

test('a ghost time gap uses the first crossing, even if a previous run reversed', () => {
  const samples = [0, 100, 200, 150, 40, 270, 300].flatMap(s => [s, 0, 0, 0, 0])
  const r = new Race({ mode: 'time', course: 0, laps: 1, difficulty: 0 }, 0, { samples, time: 6 / 15, model: 0 })
  r.player.place(2.2)
  r.step(idleInput())
  const crossing = (4 + (220 - 40) / (270 - 40)) / 15
  assert.ok(Math.abs(r.ghostDelta + crossing) < 0.0001)
  r.player.place(1.5)
  r.step(idleInput())
  assert.ok(Math.abs(r.ghostDelta - (STEP - 1.5 / 15)) < 0.0001)
  for (let i = 0; i < 60; i++) r.step(idleInput())
  assert.ok(!r.ghostActive && r.ghostDelta > 0.35)
})

// Independent projection of both car bodies onto each of their four axes.
function overlap(a: Vehicle, b: Vehicle) {
  const dx = a.x - b.x,
    dz = a.z - b.z
  if (dx * dx + dz * dz > 36) return -1
  const extent = (car: Vehicle, axis: number) =>
    Math.abs(Math.cos(car.yaw - axis)) * car.halfWidth + Math.abs(Math.sin(car.yaw - axis)) * car.halfLength
  let depth = Infinity
  for (const axis of [a.yaw, b.yaw, a.yaw + Math.PI / 2, b.yaw + Math.PI / 2]) {
    const spacing = Math.abs(dx * Math.cos(axis) + dz * Math.sin(axis))
    depth = Math.min(depth, extent(a, axis) + extent(b, axis) - spacing)
  }
  return depth
}

test('the grid clears cleanly and rivals choose distinct lines at all three difficulties', () => {
  for (const difficulty of [0, 1, 2])
    for (const course of courses.keys()) {
      const r = start('race', course, course % cars.length, difficulty)
      for (let frame = 0; frame < 720; frame++) {
        r.step(testDriver(r))
        for (let i = 1; i < r.all.length; i++)
          for (let j = 0; j < i; j++) {
            assert.ok(overlap(r.all[i], r.all[j]) < 0.03)
          }
      }
      const lanes = r.rivals.map(v => v.offset)
      assert.ok(Math.max(...lanes) - Math.min(...lanes) > 3)
      assert.ok(r.rivals.every(v => v.speed > 25))
    }
})

test('rivals can pass a stopped or reversing player without locking bumpers', () => {
  for (const reverse of [false, true]) {
    const r = start('race', 0, 0, 2),
      p = r.player
    p.place(120)
    p.speed = reverse ? -10 : 0
    r.rivals.forEach((rival, i) => {
      rival.place(120 - 8 * (i + 1))
      rival.targetLane = 0
      rival.speed = 65
    })
    let lock = 0
    for (let frame = 0; frame < 720; frame++) {
      const blocked = { ...idleInput(), brake: reverse ? 1 : 0, handbrake: !reverse }
      r.step(frame < 240 ? blocked : testDriver(r))
      lock = r.rivals.some(a => overlap(p, a) > -0.15) ? lock + STEP : 0
      assert.ok(lock < 1)
    }
    assert.ok(p.speed > 20 && r.rivals.every(v => v.s > p.s + 25))
  }
})

test('even strong steering assistance plus constant nitro cannot win by riding the barriers', () => {
  for (const course of courses.keys())
    for (const model of cars.keys()) {
      const r = start('race', course, model, 0)
      while (!r.result && r.elapsed < Math.max(125, r.length / 35)) r.step(boost, 2)
      assert.ok(!r.result || r.position > 3, `unsteered course ${course}, car ${model}`)
    }
})

test('a delayed binary keyboard driver can podium on standard difficulty', () => {
  for (const course of courses.keys()) {
    const r = start('race', course)
    const drive = keyboardDriver(32415 + 93 * course)
    while (!r.result && r.elapsed < Math.max(120, r.length / 45)) r.step(drive(r))
    assert.ok(r.result && r.position <= 3, `keyboard course ${course} in position ${r.position}`)
  }
})

test('all cars can win an expert race on each course with analog inputs alone', () => {
  for (const course of courses.keys())
    for (const model of cars.keys()) {
      const r = start('race', course, model, 2)
      const drive = expertDriver()
      while (!r.result && r.elapsed < Math.max(120, r.length / 45)) r.step(drive(r))
      assert.ok(r.result && r.position === 1, `expert course ${course}, car ${model} in position ${r.position}`)
    }
})
