import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { Group, PerspectiveCamera } from 'three'
import { Heat } from '../server/race'
import { cars, stockPaint } from '../src/game/catalog'
import { STEP } from '../src/game/race'
import { riftGatesPerLap } from '../src/game/rift'
import { idleInput } from '../src/game/vehicle'
import { projectDriverTags } from '../src/graphics/driverTags'
import { Prediction } from '../src/net/prediction'
import {
  carIds,
  courseIds,
  defaultSetup,
  isSetup,
  parseClient,
  parseServer,
  type Command,
  type Frame,
  type Member,
  type Setup,
} from '../src/net/protocol'
import { isPose, isSimulationState, raceLimits, raceSeed, Simulation } from '../src/net/simulation'
import { dreamDriver, testDriver } from './driver'

const roster: Member[] = ['a', 'b', 'c', 'd', 'e'].map((playerId, i) => ({
  playerId,
  name: '同名',
  seat: i + 1,
  car: 'R7',
  online: true,
  ready: true,
  ping: 6,
  loaded: true,
}))
const down = { ...idleInput(), manualGas: true, gas: 1 }
const wire = <T>(value: T): T => JSON.parse(JSON.stringify(value))

function frame(sim: Simulation, ack = 0): Frame {
  return {
    type: 'snapshot',
    raceId: 'race',
    step: sim.tick,
    ack,
    cars: roster.map((m, i) => ({ ...sim.pose(), playerId: m.playerId, rank: 5 - i, dnf: false })),
    self: sim.snapshot(),
  }
}

test('every garage slot can be selected online and drives the same car on both peers', () => {
  assert.deepEqual(
    carIds,
    cars.map(c => c.code)
  )
  for (const [model, car] of carIds.entries()) {
    const message = { type: 'selectCar', car, requestId: 'test' }
    assert.deepEqual(parseClient(JSON.stringify(message)), message)
    const members = [{ ...roster[0], car }, roster[1]]
    const view = new Prediction(defaultSetup, members, members[0].playerId)
    const server = new Simulation(defaultSetup, car)
    assert.equal(server.race.player.model, model)
    assert.equal(view.race.player.model, model)
    assert.equal(new Prediction(defaultSetup, members, members[1].playerId).race.all[1].model, model)
  }
})

test('manual launch window, ordered edges and coasting do not move the grid before green', () => {
  for (const presses of [[-25], [-24], [-24, -12, -6], []]) {
    const sim = new Simulation(defaultSetup, 'R7')
    for (let tick = -359; tick <= 0; tick++) {
      if (presses.includes(tick - 1)) sim.input(presses.indexOf(tick - 1) === 1 ? idleInput() : down, 1)
      else if (!presses.length) sim.input({ ...down, manualGas: false }, 1)
      sim.step(tick)
      assert.equal(sim.race.player.s, 0)
    }
    assert.equal(sim.race.player.skillBoost, presses.length === 1 && presses[0] === -24 ? 0.6 : 0)
  }
})

test('each route, lap count and dream course runs on the stock car without AI', () => {
  for (const courseId of courseIds) {
    for (const laps of [1, 2, 3, 0] as const) {
      const setup: Setup = { courseId, mode: laps ? 'race' : 'dream', laps: laps || 3 }
      if (courseId === 'aurora' && !laps) {
        assert.equal(isSetup(setup), false)
        continue
      }
      assert.ok(isSetup(setup))
      const limit = raceLimits(setup)
      const sim = new Simulation(setup, 'R7')
      const { race } = sim
      assert.equal(race.all.length, 1)
      assert.equal(race.rivals.length, 0)
      sim.step(0)
      const drive = laps ? testDriver : dreamDriver({ falls: true, left: true })
      for (let tick = 1; tick <= limit.ticks && !race.player.finish; tick++) {
        sim.input(drive(race), 1)
        sim.step(tick)
        if (tick % 240 === 0) {
          assert.ok(isPose(wire(sim.pose()), limit))
          assert.ok(isSimulationState(wire(sim.snapshot()), limit))
        }
      }
      assert.equal(race.sectors.length, 3 * setup.laps, JSON.stringify(setup))
      assert.equal(race.player.lapTimes.length, setup.laps)
      assert.equal(race.player.finish, race.sectors.at(-1))
      assert.equal(race.draft, 0)
      if (!laps) {
        assert.equal(race.dream?.rescues, 2)
        assert.deepEqual(race.dream?.routes, ['right', 'left'])
      }
    }
  }
})

test('an Aurora storm stays in sync after recovery across ice, rockfall and the summit', () => {
  const setup: Setup = { courseId: 'aurora', mode: 'race', laps: 1, danger: true }
  const host = new Simulation(setup, 'R7')
  const peer = new Simulation(setup, 'R7', 0xbeef)
  assert.ok(host.race.storm && peer.race.storm)
  assert.ok(!isSetup(setup, true, false))
  assert.ok(isSetup(setup, true, true))
  host.step(0)
  const calls = new Set<string>()
  for (let tick = 1; tick < 36000 && !host.race.player.finish; tick++) {
    if (tick === 1 || tick % 421 === 0) peer.restore(wire(host.snapshot()))
    const input = testDriver(host.race)
    host.input(input, 1)
    peer.input(input, 1)
    host.step(tick)
    peer.step(tick)
    if (tick % 60) continue
    assert.deepEqual(peer.snapshot(), host.snapshot())
    assert.deepEqual(peer.race.hazard, host.race.hazard)
    assert.ok(isSimulationState(wire(host.snapshot())))
    if (host.race.hazard) calls.add(host.race.hazard.kind)
  }
  assert.ok(calls.has('ice') && calls.has('rock'))
  assert.ok(host.race.player.finish > 0)
  assert.equal(peer.race.player.finish, host.race.player.finish)
})

test('multi-lap Aurora and rift races accept inputs and recovery frames past the original limits', () => {
  const long: Setup = { courseId: 'aurora', mode: 'race', laps: 3 }
  const sim = new Simulation(long, 'R7')
  sim.step(120 * 650)
  sim.race.player.place(30_000)
  const snapshot = JSON.stringify(frame(sim))
  const input = JSON.stringify({
    type: 'input',
    raceId: 'race',
    commands: [{ seq: 1, step: sim.tick, input: down, assist: 1 }],
  })
  assert.equal(parseClient(input, long)?.type, 'input')
  assert.equal(parseServer(snapshot, long)?.type, 'snapshot')
  assert.equal(parseServer(snapshot, { ...long, laps: 2 }), undefined)
  const rift: Setup = { mode: 'rift', courseId: 'night', laps: 3 }
  const route = new Simulation(rift, 'R7', 0xaffe)
  route.step(120 * 650)
  const late = JSON.stringify(frame(route))
  assert.equal(parseClient(input, rift)?.type, 'input')
  assert.equal(parseServer(late, rift)?.type, 'snapshot')
  assert.equal(parseServer(late, { ...rift, laps: 1 }), undefined)
  assert.equal(parseServer(late, long), undefined)
  for (const setup of [undefined, defaultSetup, { ...long, laps: 1 } as const]) {
    assert.equal(parseClient(input, setup), undefined)
    assert.equal(parseServer(snapshot, setup), undefined)
  }
})

test('rift stages are mandatory, bounded to the current lap and absent from legacy packets', () => {
  const setup: Setup = { mode: 'rift', courseId: 'night', laps: 3 }
  const sim = new Simulation(setup, 'R7')
  const sample = frame(sim)
  const limit = raceLimits(setup)
  assert.equal(parseServer(JSON.stringify(sample), setup)?.type, 'snapshot')
  assert.equal(parseServer(JSON.stringify(sample), defaultSetup), undefined)
  const standard = new Simulation(defaultSetup, 'R7')
  assert.ok(!('riftStage' in standard.pose()))
  assert.ok(!('riftStage' in standard.snapshot().drive.car))
  for (const lap of [1, 2, 3]) {
    const riftStage = lap * riftGatesPerLap
    assert.ok(isPose({ ...sim.pose(), lap, riftStage }, limit))
    assert.ok(!isPose({ ...sim.pose(), lap, riftStage: riftStage + 1 }, limit))
  }
  for (const riftStage of [undefined, -1, 0.5, 3, 7, '0', null, true]) {
    const pose = { ...sim.pose(), riftStage }
    const drive = { ...sample.self.drive, car: { ...sample.self.drive.car, riftStage } }
    assert.ok(!isPose(pose, limit))
    assert.ok(!isSimulationState({ ...sample.self, drive }, limit))
  }
  assert.ok(!isPose({ ...sim.pose(), finish: 1 }, limit))
  assert.ok(!isPose({ ...sim.pose(), lap: 2 }, limit))
  assert.ok(!isPose({ ...sim.pose(), rescueRemaining: 0.5 }, limit))
  assert.ok(!isSimulationState(standard.snapshot(), limit))
})

test('remote rift crossings switch maps on the buffered frame without interpolating across space', () => {
  const setup: Setup = { ...defaultSetup, mode: 'rift', laps: 1 }
  const view = new Prediction(setup, roster, 'a', 0x2468)
  const own = new Simulation(setup, 'R7', 0x2468)
  const peer = new Simulation(setup, 'R7', 0x2468)
  const remote = view.race.all[1]
  const [gate] = own.race.rift!.gates
  const feed = (tick: number) => {
    own.step(tick)
    const sample = frame(own)
    Object.assign(sample.cars[1], peer.pose())
    const parsed = parseServer(JSON.stringify(sample), setup)
    assert.ok(parsed?.type === 'snapshot')
    view.receive(parsed, tick * STEP * 1000)
  }
  peer.step(0)
  peer.race.player.place(gate.s - 2.5, 2)
  peer.race.player.speed = 75
  const before = peer.pose()
  feed(0)
  for (let tick = 1; tick <= 6; tick++) peer.step(tick)
  assert.equal(peer.race.player.riftStage, 1)
  feed(6)
  view.advance(12, 100)
  view.advance(13, 108)
  assert.equal(remote.track.index, gate.from.index)
  assert.ok(remote.s > before.s && remote.s < gate.s)
  const entry = gate.from.at(remote.s, remote.offset)
  assert.ok(Math.hypot(remote.x - entry.x, remote.z - entry.z) < 0.1)
  assert.equal(remote.online!.distance, peer.race.distance())
  view.advance(17, 142)
  assert.equal(remote.track.index, gate.to.index)
  assert.equal(remote.riftStage, 1)
  assert.ok(remote.s > gate.targetS && remote.s < peer.race.player.s)
  const exit = gate.to.at(remote.s, remote.offset)
  assert.ok(Math.hypot(remote.x - exit.x, remote.z - exit.z) < 0.1)
  view.advance(18, 150)
  assert.equal(remote.s, peer.race.player.s)
  assert.equal(remote.x, peer.race.player.x)
  assert.equal(remote.z, peer.race.player.z)
  assert.equal(view.race.surfaceVisibility(remote), 0)
  view.resetConnection()
  own.race.player.place(gate.s - 0.1)
  own.race.player.speed = 75
  feed(20)
  view.advance(20, 166)
  assert.equal(view.race.track.index, gate.to.index)
  assert.equal(view.race.surfaceVisibility(remote), 1)
})

test('a late packet cannot leave an opponent beyond the rift on the old track', () => {
  const setup: Setup = { ...defaultSetup, mode: 'rift', laps: 1 }
  const view = new Prediction(setup, roster, 'a')
  const host = new Simulation(setup, 'R7')
  const remote = view.race.all[1]
  const [gate] = host.race.rift!.gates
  host.step(0)
  host.race.player.place(gate.s - 5)
  host.race.player.speed = 70
  view.receive(frame(host), 0)
  for (let tick = 1; tick <= 6; tick++) host.step(tick)
  assert.ok(host.race.player.s < gate.s)
  view.receive(frame(host), 50)
  view.advance(36, 300)
  assert.equal(remote.track.index, gate.from.index)
  assert.equal(remote.s, gate.s)
  for (let tick = 7; tick <= 36; tick++) host.step(tick)
  view.receive(frame(host), 300)
  view.advance(36, 300)
  assert.equal(remote.track.index, gate.to.index)
  assert.equal(remote.s, host.race.player.s)
})

test('the server keeps a rift leader ahead after the transfer to a much shorter circuit', () => {
  const setup: Setup = { ...defaultSetup, mode: 'rift', laps: 1 }
  const members = roster.slice(0, 2)
  // The first two bytes select Aurora Pass as the starting track.
  const heat = new Heat('0004-test', 0, setup, members)
  const clients = members.map(m => new Simulation(setup, m.car, raceSeed(heat.id)))
  assert.equal(clients[0].race.track.course.id, 'aurora')
  heat.advance(100)
  for (const sim of clients) sim.step(0)
  for (let tick = 0; tick < 24000; tick += 4) {
    for (const [i, sim] of clients.entries()) {
      const input = i && tick < 120 ? idleInput() : testDriver(sim.race)
      const cmd = { step: tick + 1, seq: tick / 4 + 1, input, assist: 1 }
      assert.equal(heat.input(members[i].playerId, [cmd]), undefined)
      sim.input(input, 1)
      for (let k = 1; k <= 4; k++) sim.step(tick + k)
    }
    heat.advance(100 + (tick + 4) * STEP * 1000)
    if (!clients[0].race.player.riftStage) continue
    assert.equal(clients[1].race.player.riftStage, 0)
    assert.ok(clients[0].race.player.s < clients[1].race.player.s)
    heat.snapshots((id, sample) => {
      const [leader, chaser] = sample.cars
      assert.equal(leader.riftStage, 1)
      assert.equal(chaser.riftStage, 0)
      assert.ok(leader.s < chaser.s)
      assert.deepEqual([leader.rank, chaser.rank], [1, 2])
      const view = new Prediction(setup, members, id, raceSeed(heat.id))
      view.receive(sample, 0)
      const [first, second] = view.race.order
      assert.equal(first.online!.playerId, leader.playerId)
      const gap = first.online!.distance - second.online!.distance
      assert.ok(gap > 0 && gap < 110)
    })
    return
  }
  assert.fail('No rift encountered')
})

test('recovery restores the exact rescue deadline and preserves the failed tick’s fuel', () => {
  const setup: Setup = { courseId: 'night', mode: 'dream', laps: 3 }
  const sim = new Simulation(setup, 'VX')
  const peer = new Simulation(setup, 'VX')
  sim.step(0)
  const r = sim.race
  r.lap = 3
  r.player.place(r.track.length * 2 + r.dream!.layout.gaps[0].start - 0.15)
  r.player.speed = 85
  sim.input({ ...down, nitro: true }, 1)
  sim.step(1)
  assert.equal(r.player.rescueRemaining, 0.6)
  assert.equal(r.player.nitro, 65)
  for (let step = 2; step <= 31; step++) sim.step(step)
  const state = wire(sim.snapshot())
  assert.ok(isSimulationState(state))
  assert.equal(state.drive.dream?.recovery?.until, 73)
  peer.restore(state)
  for (let step = 32; step <= 73; step++) {
    sim.step(step)
    peer.step(step)
    assert.deepEqual(wire(peer.snapshot()), wire(sim.snapshot()))
  }
  assert.equal(r.dream?.rescues, 1)
  assert.equal(r.player.speed, 60 / 3.6)
  assert.equal(r.player.rescueRemaining, 0)
})

test('a reset does not invent a split or repeat a completed lap', () => {
  const sim = new Simulation(defaultSetup, 'R7')
  sim.step(0)
  const { race } = sim
  const { player, track } = race
  function cross(metres: number) {
    player.place(metres - 0.1)
    player.speed = 45
    sim.step(sim.tick + 1)
  }
  cross(track.length)
  assert.equal(race.lap, 1)
  assert.equal(race.sectors.length, 0)
  sim.reset()
  for (let i = 1; i <= 3; i++) cross((track.length * i) / 3)
  assert.equal(race.lap, 2)
  assert.equal(race.sectors.length, 3)
  player.place(track.length + 0.03)
  player.speed = -10
  sim.step(sim.tick + 1)
  assert.ok(player.s < track.length)
  sim.reset()
  cross(track.length)
  assert.equal(race.lap, 2)
  assert.equal(player.lapTimes.length, 1)
  assert.equal(race.sectors.length, 3)
})

test('different dream laps share intact straights, never a gap or an inverted surface', () => {
  const { race } = new Prediction({ ...defaultSetup, mode: 'dream', laps: 3 }, roster, 'b')
  const other = race.all[1]
  const { layout } = race.dream!
  race.lap = 2
  other.online!.lap = 3
  const setStation = (metres: number) => other.place(2 * race.track.length + metres)
  setStation(100)
  assert.equal(race.surfaceVisibility(other), 1)
  setStation(layout.gaps[0].start + 10)
  assert.equal(race.surfaceVisibility(other), 0)
  setStation(layout.ceiling.end)
  assert.equal(race.surfaceVisibility(other), 0)
  race.lap = 3
  assert.equal(race.surfaceVisibility(other), 1)
  other.online!.dnf = true
  assert.equal(race.surfaceVisibility(other), 0)
})

test('online cars keep individual garage trim even with matching models, colors and names', () => {
  const a = { paint: 9, glow: 5, wheels: 0, decals: 0 }
  const b = { paint: 9, glow: 0, wheels: 3, decals: 2 }
  const members = [{ ...roster[0], paintJob: a }, { ...roster[1], paintJob: b }, roster[2]]
  const { race } = new Prediction(defaultSetup, members, 'b')
  assert.deepEqual(
    race.all.map(car => car.online?.paintJob),
    [b, a, stockPaint(cars[0])]
  )
})

test('opponent tags can overlap and exclude the local car even when all five names match', () => {
  const { race } = new Prediction(defaultSetup, roster, 'c')
  const camera = new PerspectiveCamera(60, 2, 0.1, 500)
  const models = race.all.map(() => ({ root: new Group(), visibility: 1 }))
  for (const car of models) car.root.matrixWorld.makeTranslation(0, 0, -20)
  const tags = () => projectDriverTags(race, models, camera, 1000, 500).filter(tag => tag.opacity)
  const group = tags()
  assert.deepEqual(group.map(tag => tag.playerId).sort(), ['a', 'b', 'd', 'e'])
  assert.ok(group.every(tag => tag.name === '同名' && tag.x === 500 && tag.y < 250))
  assert.ok(group.every(tag => tag.y === group[0].y))
  camera.rotateZ(Math.PI)
  camera.updateMatrixWorld()
  assert.ok(tags().every(tag => tag.y > 250))
  camera.rotation.set(0, 0, 0)
  camera.updateMatrixWorld()
  models[1].root.visible = false
  models[2].root.matrixWorld.makeTranslation(0, 0, 10)
  models[3].root.matrixWorld.makeTranslation(50, 0, -10)
  models[4].visibility = 0.5
  assert.equal(tags().length, 1)
  assert.equal(tags()[0].opacity, 0.5)
  race.all[4].rescueRemaining = 0.4
  assert.deepEqual(tags(), [])
  camera.rotateY(Math.PI)
  camera.updateMatrixWorld()
  assert.deepEqual(
    tags().map(tag => tag.playerId),
    ['b']
  )
})

test('prediction restores every driving field and replays only unacknowledged controls silently', () => {
  for (const rtt of [30, 100, 200]) {
    const sim = new Simulation(defaultSetup, 'R7')
    const view = new Prediction(defaultSetup, roster, 'd')
    assert.deepEqual(
      view.race.all.map(car => car.online?.playerId),
      ['d', 'a', 'b', 'c', 'e']
    )
    let resets = 0,
      seq = 0
    view.race.onEvent = event => {
      if (event === 'reset') resets++
    }
    const delay = Math.round((100 + rtt / 2) / (STEP * 1000))
    const frames: Frame[] = []
    for (let tick = -359; tick <= 1600; tick++) {
      if (tick % 4 === 0) {
        const input = tick < -20 ? idleInput() : tick < 240 ? down : testDriver(sim.race, tick < 750)
        const reset = tick === 1120
        view.queue({ seq: ++seq, step: tick, input, assist: 1, reset })
        sim.input(input, 1)
        if (reset) sim.reset()
      }
      sim.step(tick)
      if (tick % 6 === 0) frames.push(frame(sim, seq))
      const now = (tick + 360) * STEP * 1000
      if (frames[0]?.step === tick - delay) {
        const sample = parseServer(JSON.stringify(frames.shift()))
        assert.ok(sample?.type === 'snapshot')
        view.receive(sample, now)
      }
      view.advance(tick, now)
      if (tick % 12 === 0) assert.deepEqual(view.race.captureDrive(), sim.race.captureDrive())
    }
    assert.equal(resets, 1)
    assert.equal(view.race.position, 2)
    assert.equal(view.race.order[1], view.race.player)
  }
})

test('remote cars interpolate, coast at most 100 ms, then stop until a new pose', () => {
  const sim = new Simulation(defaultSetup, 'R7')
  const view = new Prediction(defaultSetup, roster, 'a')
  const remote = view.race.all[1]
  const feed = (tick: number, s: number, resets = 0) => {
    sim.step(tick)
    const sample = frame(sim)
    Object.assign(sample.cars[1], { s, resets })
    view.receive(sample, tick * STEP * 1000)
  }
  feed(0, 0)
  feed(6, 6)
  feed(12, 12)
  view.advance(12, 100)
  view.advance(15, 125)
  assert.ok(Math.abs(remote.s - 3) < 1e-6)
  view.advance(60, 500)
  assert.equal(remote.s, 24)
  assert.ok(view.weak)
  feed(66, 100, 1)
  view.advance(66, 550)
  assert.equal(remote.s, 100)
  assert.ok(!view.weak)
  view.resetConnection()
  feed(72, 14)
  view.advance(72, 600)
  assert.equal(remote.s, 14)
})

test('malformed restoration and missing recovery data never reach vehicle integration', () => {
  const sim = new Simulation({ ...defaultSetup, mode: 'dream', laps: 3 }, 'GT')
  const original = sim.snapshot()
  assert.ok(isSimulationState(wire(original)))
  for (const value of [
    null,
    {},
    { ...original, assist: 100 },
    { ...original, tick: 0.5 },
    { ...original, drive: null },
  ])
    assert.equal(isSimulationState(value), false)
  const payload = frame(sim)
  payload.self.drive.car.rescueRemaining = 0.5
  assert.equal(parseServer(JSON.stringify(payload)), undefined)
  payload.self.drive.car.rescueRemaining = 0
  payload.cars[0].heading = Infinity
  assert.equal(parseServer(JSON.stringify(payload)), undefined)
})

test('five live clients finish with identical standings after a downlink stall', t => checkStandings(t, 1))
test('the mixed S9, LM, SP, XR and H1 field also agrees after a downlink stall', t => checkStandings(t, 4))
test('five rift clients keep the same stage and finish after delayed snapshots', t =>
  checkStandings(t, 4, { ...defaultSetup, mode: 'rift', laps: 1 }))

function checkStandings(t: TestContext, first: number, setup: Setup = { ...defaultSetup, laps: 1 }) {
  const members = roster.map((m, i) => ({ ...m, car: carIds[i + first] }))
  for (const rtt of [30, 100, 200]) {
    const heat = new Heat('a3f7-multi', 3000, setup, members)
    const clients = members.map(m => ({
      id: m.playerId,
      view: new Prediction(setup, members, m.playerId, raceSeed(heat.id)),
      up: [] as { at: number; cmd: Command }[],
      down: [] as { at: number; raw: string }[],
    }))
    let bytes = 0,
      cpu = 0,
      maxError = 0,
      ticks = 0,
      stalled = false
    for (let tick = -360; tick < 18000; tick++) {
      const now = (tick + 360) * STEP * 1000
      if (heat.done && clients.every(c => !c.down.length)) break
      for (const c of clients) {
        const { view, up, down } = c
        const car = view.race.player
        // All five links stop delivering snapshots for 300 ms mid-race.
        while (down.length && down[0].at <= now && (tick < 1400 || tick >= 1436)) {
          const sample = parseServer(down.shift()!.raw, setup)
          assert.ok(sample?.type === 'snapshot')
          const { x, z } = car
          view.receive(sample, now)
          maxError = Math.max(maxError, Math.hypot(car.x - x, car.z - z))
        }
        if (tick % 2 === 0) view.advance(tick, now)
        if (view.weak) stalled = true
        if (tick % 4 === 0 && !car.finish) {
          const cmd = {
            seq: (tick + 360) / 4 + 1,
            step: tick + 1,
            input: tick < -16 ? idleInput() : testDriver(view.race),
            assist: 1,
          }
          view.queue(cmd)
          up.push({ at: now + rtt / 2, cmd: wire(cmd) })
        }
        if (up.length && up[0].at <= now) {
          const error = heat.input(c.id, [up.shift()!.cmd])
          assert.ok(!error || (error === 'phase' && car.finish))
        }
      }
      if (!heat.done) {
        ticks++
        const start = performance.now()
        const { snapshot, changed } = heat.advance(now)
        cpu += performance.now() - start
        if (snapshot || changed)
          heat.snapshots((id, sample) => {
            const raw = JSON.stringify(sample)
            bytes += Buffer.byteLength(raw)
            clients.find(c => c.id === id)!.down.push({ at: now + rtt / 2, raw })
          })
      }
    }
    assert.ok(heat.done && stalled)
    const rows = heat.standings()
    for (const { view, id } of clients) {
      const me = rows.find(r => r.playerId === id)!
      assert.ok(me.total > 0)
      assert.equal(me.total, view.race.player.finish)
      assert.equal(me.rank, view.race.position)
      if (setup.mode === 'rift') assert.equal(view.race.player.riftStage, view.race.rift!.gates.length)
      assert.deepEqual(
        view.race.order.map(car => car.online!.playerId),
        rows.map(r => r.playerId)
      )
    }
    t.diagnostic(
      JSON.stringify({
        rtt,
        simulatedHz: 60,
        meanStepUs: Math.round((cpu * 1000) / ticks),
        KiBPerClientSecond: Math.round(bytes / (ticks * STEP * 1024 * clients.length)),
        maxCorrectionM: +maxError.toFixed(4),
        rank: rows.map(r => [r.playerId, r.rank, Math.round(r.total * 1000)]),
      })
    )
  }
}
