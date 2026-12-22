import assert from 'node:assert/strict'
import test from 'node:test'
import {
  cars,
  courses,
  grids,
  modeCategory,
  modes,
  rankedModes,
  riftSetup,
  type ModeCategory,
} from '../src/game/catalog'
import { angleDiff } from '../src/game/math'
import { Race, STEP } from '../src/game/race'
import { RiftRoute, riftGatesPerLap, riftStart } from '../src/game/rift'
import { draftLine, wakeStrength } from '../src/game/strategy'
import { trackFor } from '../src/game/track'
import { idleInput, Vehicle } from '../src/game/vehicle'

function near(a: number, b: number, tolerance = 1e-8) {
  assert.ok(Math.abs(a - b) < tolerance, a + ' differs from ' + b)
}

test('event pages preserve the catalogue order within each group and keep record slots stable', () => {
  const page = (category: ModeCategory) => modes.filter(m => modeCategory(m.id) === category).map(m => m.id)
  assert.deepEqual(page('arcade'), ['race', 'dream', 'rift'])
  assert.deepEqual(page('training'), ['time', 'drift', 'elimination', 'duel'])
  assert.deepEqual(
    rankedModes.map(m => m.id),
    ['race', 'time', 'drift', 'elimination', 'duel']
  )
})

test('a shared seed draws the start and each clear crossing from the whole pool, allowing return visits', () => {
  const pairs = new Set<string>()
  const starts = new Set<number>()
  const layouts = new Set<string>()
  // Include the shortest run-ups to a gate and to the finish, shortest and
  // longest three-lap itineraries and the upper bound of the network seed.
  for (const seed of [...Array(128).keys(), 1949, 375, 62592, 1347, 65535]) {
    const start = trackFor(riftStart(seed))
    starts.add(start.index)
    const route = new RiftRoute(3, seed)
    const copy = new RiftRoute(3, seed)
    assert.deepEqual(route.tracks, [...new Set([start, ...route.gates.map(g => g.to)])])
    assert.equal(route.trackAt(0), start)
    assert.deepEqual(route.gates, copy.gates)
    assert.equal(route.gates.length, 3 * riftGatesPerLap)
    layouts.add(route.gates.map(g => g.progress).join('/'))
    const stations = new Set<string>()
    let length = 0
    let previous = 0
    for (const [i, gate] of route.gates.entries()) {
      const { from, to, progress, s, targetS } = gate
      stations.add([from.index, (progress % 1).toFixed(5)].join('/'))
      pairs.add([i % 2, from.index, to.index].join('/'))
      assert.equal(gate.index, i)
      assert.equal(route.trackAt(i), from)
      assert.equal(route.trackAt(i + 1), to)
      assert.notEqual(from, to)
      assert.equal(Math.floor(progress), Math.floor(i / 2))
      assert.ok((progress - previous) * from.length > 250)
      near(s / from.length, progress)
      near(targetS / to.length, progress)
      length += (progress - previous) * from.length
      near(route.distance(s, i), length)
      near(route.distance(targetS, i + 1), length)
      near(route.distance(targetS - to.length / 100, i + 1), length - from.length / 100)
      previous = progress
      for (const track of [from, to]) {
        const at = (progress % 1) * track.length
        for (const d of [-25, 0, 25]) assert.ok(!track.inTunnel(at + d))
        for (const pad of track.pads) assert.ok(Math.abs(at - pad.s) >= 17 - 1e-8)
        for (const n of [1, 2]) assert.ok(Math.abs(at - (track.length * n) / 3) >= 25)
      }
      for (let d = 0; d <= 75; d += 3) assert.ok(Math.abs(to.node(targetS + d).curvature) <= 0.0065)
    }
    near(route.length, length + (3 - previous) * route.trackAt(6).length)
    assert.equal(stations.size, route.gates.length)
    assert.ok(route.length - length > 230)
  }
  assert.ok(layouts.size > 120)
  assert.equal(starts.size, courses.length)
  assert.equal(new RiftRoute(1, 0).tracks.length, 2)
  assert.equal(new RiftRoute(3, 4).tracks.length, courses.length)
  // Exercise every ordered pair of tracks in both windows.
  assert.equal(pairs.size, 2 * courses.length * (courses.length - 1))
})

test('each gate excludes only the current map, including all 80 legal one-lap itineraries', () => {
  const expected = new Set<string>()
  for (const start of courses.keys())
    for (const first of courses.keys())
      for (const second of courses.keys())
        if (first !== start && second !== first) expected.add([start, first, second].join('/'))
  assert.equal(expected.size, 5 * 4 * 4)
  const actual = new Set<string>()
  for (let seed = 0; seed < 1024; seed++) {
    const [a, b] = new RiftRoute(1, seed).gates
    assert.equal(a.to, b.from)
    actual.add([a.from.index, a.to.index, b.to.index].join('/'))
  }
  // A → B → A is valid for every ordered pair, just like A → B → C.
  assert.deepEqual(actual, expected)
})

test('even a boosted car brushing the rail clears a narrower landing and has time to steer', () => {
  const input = { ...idleInput(), gas: 1 }
  for (let seed = 0; seed < 64; seed++) {
    const route = new RiftRoute(3, seed)
    for (const gate of route.gates) {
      for (const side of [-1, 1]) {
        const car = new Vehicle(gate.from, 1, 0, 'Racer')
        route.restore(car, gate.index)
        const s = gate.s + 0.1
        const edge = car.roadLimit(gate.from.at(s).yaw)
        car.place(s, side * (edge - 0.015))
        car.speed = (car.spec.top / 3.6) * 1.23
        car.skillBoost = 1
        route.cross(car)
        assert.equal(car.track, gate.to)
        assert.equal(Math.sign(car.offset), side)
        assert.ok(Math.abs(car.offset) <= car.roadLimit(car.heading) - 0.29)
        for (let tick = 0; tick < 24; tick++) car.step(STEP, input, 1, () => {})
        assert.equal(car.collision, 0)
      }
    }
  }
})

test('a blocked landing uses the nearest slot or clears a solid row without affecting online prediction', () => {
  let blocked = 0
  for (const powerSeed of [4, 8, 10, 19, 56]) {
    for (const [gap, lanes] of [
      [2, [0]],
      [14, [0]],
      [2, [-3, 0, 3]],
      [14, [-3, 0, 3]],
      [2, [-8, -4, 0, 4, 8]],
      [14, [-8, -4, 0, 4, 8]],
    ] as const) {
      const setup = riftSetup(1, 0, 1)
      const race = new Race(setup, 0, undefined, { powerSeed })
      const online = new Race(setup, 0, undefined, { online: true, powerSeed })
      const gate = race.rift!.gates[0]
      for (const p of [race.player, online.player]) {
        p.place(gate.s - 0.2)
        p.speed = 88
        p.skillBoost = 1
      }
      for (const [i, lane] of lanes.entries()) {
        const blocker = race.rivals[i]
        race.rift!.restore(blocker, 1)
        blocker.place(gate.targetS + gap, lane)
      }
      const input = { ...idleInput(), gas: 1 }
      race.step(input)
      online.step(input)
      assert.equal(race.player.riftStage, 1)
      assert.equal(race.player.s, online.player.s)
      assert.equal(race.player.speed, online.player.speed)
      assert.ok(Math.abs(online.player.offset) < 0.01)
      assert.equal(online.player.riftClearance, 0)
      if (race.player.riftClearance) {
        blocked++
        assert.equal(lanes.length, 5)
        assert.equal(race.player.riftClearance, 0.25)
        assert.equal(race.player.offset, online.player.offset)
      } else assert.ok(Math.abs(race.player.offset) >= 1.9)
      if (lanes.length === 1) assert.ok(Math.abs(race.player.offset) < 2.7)
      for (let j = 0; j < 24; j++) race.step(input)
      assert.ok(race.player.speed >= 88)
      assert.equal(race.hits, 0)
      for (let j = 0; j < 7; j++) race.step(input)
      assert.equal(race.player.riftClearance, 0)
    }
  }
  assert.ok(blocked > 0)
})

test('the grid and ordinary packets are unchanged, stale settings cannot start a storm or add extra laps', () => {
  for (const powerSeed of [7, 0, 6, 1, 4]) {
    const course = riftStart(powerSeed)
    const placeholder = (course + 1) % courses.length
    const race = new Race({ ...riftSetup(2, placeholder), danger: true, rival: 1, laps: 99 }, 1, undefined, {
      powerSeed,
    })
    assert.deepEqual(race.setup, riftSetup(2, course, 3))
    assert.ok(!race.storm && !race.dream && !race.ghost)
    assert.deepEqual(
      race.order.map(d => d.id),
      [...grids[course], 0]
    )
    assert.ok(race.all.every(d => d.capturePose().riftStage === 0))
    assert.equal(race.captureDrive().car.riftStage, 0)
    const circuit = new Race({ ...race.setup, mode: 'race' }, 1)
    assert.equal(circuit.rift, undefined)
    assert.ok(!('riftStage' in circuit.captureDrive().car))
  }
  assert.deepEqual(riftSetup(-1, 99, 0), { mode: 'rift', course: 0, laps: 1, difficulty: 1 })
})

test('the transfer preserves the live car and fractional tick past the gate at any speed or width', () => {
  const input = { ...idleInput(), gas: 1, handbrake: true, steer: 0.64, nitro: true }
  for (const model of cars.keys()) {
    const setup = riftSetup(1, model % courses.length, 1)
    const options = { online: true, powerSeed: model * 71 }
    const race = new Race(setup, model, undefined, options)
    const control = new Race({ ...race.setup, mode: 'race' }, model, undefined, options)
    const { s, from, to } = race.rift!.gates[0]
    for (const r of [race, control]) {
      const car = r.player
      car.place(s - 0.11, model % 2 ? -3.62 : 4.12)
      car.heading += 0.13
      car.speed = 57 + model * 3
      car.yawRate = 0.3
      car.slip = 0.24
      car.drift = 0.62
      car.steering = 0.51
      car.nitro = 56
      car.gear = 4
      car.lastPad = car.s - 21
      car.damageLeft = 0.6
      if (model % 3 === 1) car.padBoost = 0.8
      if (model % 3 === 2) car.skillBoost = 0.4
      r.step(input)
    }
    const a = control.player,
      b = race.player
    assert.equal(race.track, to)
    assert.equal(b.riftStage, 1)
    assert.ok(a.s > s)
    near(b.s / to.length, a.s / from.length)
    near(b.offset / to.half, a.offset / from.half)
    near(angleDiff(to.at(b.s).yaw, b.heading), angleDiff(from.at(a.s).yaw, a.heading))
    const road = to.at(b.s, b.offset)
    for (const key of ['x', 'y', 'z', 'pitch'] as const) near(b[key], road[key])
    for (const key of [
      'speed',
      'slip',
      'spin',
      'steering',
      'drift',
      'nitro',
      'rpm',
      'gear',
      'yawRate',
      'padBoost',
      'skillBoost',
      'damageLeft',
      'immunity',
      'suspension',
      'lean',
      'shiftTimer',
      'throttle',
      'brake',
    ] as const)
      near(b[key], a[key])
    near(a.s - a.lastPad, b.s - b.lastPad)
    assert.equal(b.boosting, a.boosting)
    assert.equal(race.hits, 0)
    assert.equal(race.resetCount, 0)
    assert.equal(race.events.find(e => e.type === 'rift')?.value, to.index)
  }
})

test('snapshots restore the exact stage, reversing or resetting cannot reopen a gate', () => {
  const race = new Race(riftSetup(1, 4, 2), 0, undefined, { online: true, powerSeed: 41 })
  const { from, to, s, targetS } = race.rift!.gates[0]
  const car = race.player
  car.place(s - 0.9)
  car.speed = 62
  const input = { ...idleInput(), gas: 1 }
  race.step(input)
  const before = race.captureDrive()
  assert.equal(race.track, from)
  race.step(input)
  const after = race.captureDrive()
  assert.equal(race.track, to)
  assert.equal(after.car.riftStage, 1)
  near(after.maxProgress, car.s)
  near(after.progressSinceRescue, car.s)
  race.restoreDrive(before)
  assert.equal(race.track, from)
  race.step(input)
  assert.deepEqual(race.captureDrive(), after)
  race.restoreDrive(after)
  assert.equal(race.track, to)
  car.speed = -9
  for (let i = 0; i < 20; i++) race.step(idleInput())
  assert.ok(car.s < targetS)
  race.resetCar()
  for (let i = 0; i < 150; i++) race.step(input)
  assert.ok(car.s > targetS)
  assert.equal(race.track, to)
  assert.equal(car.riftStage, 1)
  assert.equal(race.resetCount, 1)
  assert.equal(race.events.filter(e => e.type === 'rift').length, 0)
  near(race.elapsed, 172 * STEP)
})

test('a rival crosses independently and stays ahead on a shorter circuit without cross-map contact or tow', () => {
  const race = new Race(riftSetup(1, 4, 1), 0, undefined, { powerSeed: 4 })
  const { s, from, to } = race.rift!.gates[0]
  const leader = race.rivals[0],
    p = race.player
  p.place(s - 15)
  leader.place(s - 0.1)
  leader.speed = p.speed = 65
  race.step(idleInput())
  assert.equal(race.track, from)
  assert.equal(leader.track, to)
  assert.ok(leader.s < p.s && race.distance(leader) > race.distance())
  assert.equal(race.position, 2)
  assert.equal(race.order[0], leader)
  assert.equal(race.wake, 0)
  assert.equal(race.surfaceVisibility(leader), 0)
  assert.equal(race.events.filter(e => e.type === 'rift').length, 0)
  leader.place(p.s + 18, p.offset)
  assert.equal(wakeStrength(p, leader), 0)
  assert.equal(draftLine(p, [leader]), undefined)

  // Every circuit has a grid at the world origin. A parked car on another
  // map cannot push this one off the centre line.
  const grid = new Race(riftSetup(1, 0, 1), 0)
  const other = grid.rivals[0]
  grid.rift!.restore(other, 1)
  other.place(0)
  grid.step(idleInput())
  near(other.offset, 0)
  near(grid.player.offset, 0)
})
