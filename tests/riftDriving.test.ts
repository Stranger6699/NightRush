import assert from 'node:assert/strict'
import test from 'node:test'
import { courses, riftSetup } from '../src/game/catalog'
import { completeRound, newSeason } from '../src/game/championship'
import { FinishDrive } from '../src/game/finish'
import { defaultProfile, finishEvent, medals } from '../src/game/profile'
import { Race, STEP } from '../src/game/race'
import { RaceTape } from '../src/game/replay'
import { idleInput, Vehicle } from '../src/game/vehicle'
import { keyboardDriver, testDriver } from './driver'

test('normal driving from each random start keeps splits, turns and the finish on the correct road', () => {
  const starts = new Set<number>()
  for (const [model, powerSeed] of [7, 0, 6, 1, 4].entries()) {
    const race = new Race(riftSetup(1, 0, 1), model * 2, undefined, { powerSeed })
    const route = race.rift!
    starts.add(race.track.index)
    const changes: number[] = []
    race.onEvent = (name, value) => {
      if (name === 'rift') changes.push(value!)
    }
    let previous = 0
    while (!race.result && race.elapsed < route.length / 35) {
      race.step(testDriver(race))
      const distance = race.distance()
      assert.ok(Math.abs(previous - distance) < 5)
      previous = distance
      const next = route.gates[race.player.riftStage]
      if (next && race.turn) assert.ok(race.turn.s <= next.s)
      assert.equal(race.track, route.trackAt(race.player.riftStage))
      assert.equal(race.position, race.order.indexOf(race.player) + 1)
    }
    assert.ok(race.result)
    assert.deepEqual(
      changes,
      route.gates.map(g => g.to.index)
    )
    assert.equal(race.resetCount, 0)
    assert.equal(race.result.lapTimes.length, 1)
    assert.equal(race.sectors.length, 3)
    assert.equal(race.sectors[2], race.result.total)
    assert.equal(race.result.distance, route.length)
    assert.equal(race.result.medal, 0)
    assert.equal(race.result.ghost, undefined)
    assert.equal(race.result.value, race.position)
  }
  assert.equal(starts.size, courses.length)
})

test('all five AI drivers can finish on the far side of the rifts while the player stays on the grid', () => {
  const race = new Race(riftSetup(), 0, undefined, { powerSeed: 12 })
  const route = race.rift!
  const input = idleInput()
  while (race.elapsed < route.length / 35 && race.rivals.some(car => !car.finish)) race.step(input)
  for (const rival of race.rivals) {
    assert.ok(rival.finish > 0)
    assert.equal(rival.riftStage, route.gates.length)
    assert.equal(rival.track, route.gates.at(-1)!.to)
    assert.equal(rival.lapTimes.length, 2)
    assert.equal(rival.splits.length, 6)
    assert.equal(rival.splits.at(-1), rival.finish)
  }
  assert.equal(race.track, route.tracks[0])
  assert.equal(race.position, 6)
  assert.equal(race.player.riftStage, 0)
  assert.equal(race.player.s, 0)
  assert.equal(race.result, undefined)
})

test('repeated side contact on Aurora cannot pin two fast cars to a bend on the third lap', () => {
  const race = new Race(riftSetup(2, 0, 3), 6, undefined, { powerSeed: 440 })
  const road = race.rift!.trackAt(5)
  assert.equal(road.index, 4)
  // The eight solver passes used to turn millimetres of lateral separation
  // into a loss of over half a metre of forward motion on this inside line.
  const car = new Vehicle(road, 6, 0, 'Racer')
  race.rift!.restore(car, 5)
  car.place(28528.475, -5.967)
  const { x, z } = car
  for (let pass = 0; pass < 8; pass++) car.separate(-0.003, 0.008)
  assert.ok(Math.abs(car.x - x + 0.024) < 1e-8)
  assert.ok(Math.abs(car.z - z - 0.064) < 1e-8)
  const drive = keyboardDriver(32415 + 217 * 6)
  while (!race.result && race.elapsed < 300) race.step(drive(race))
  assert.equal(race.result?.lapTimes.length, 3)
  assert.equal(race.player.riftStage, 6)
  assert.equal(race.resetCount, 0)
})

test('a three-lap replay cuts each car at the right tick and the finish drive leaves the race and profile untouched', () => {
  const race = new Race(riftSetup(1, 0, 3), 8, undefined, { powerSeed: 4 })
  const route = race.rift!
  const tape = new RaceTape(race)
  const crossings: { id: number; stage: number; time: number; x: number; z: number }[] = []
  const stages = race.all.map(() => 0)
  while (!race.result && race.elapsed < route.length / 35) {
    race.step(testDriver(race))
    tape.capture(race)
    for (const car of race.all) {
      if (car.riftStage === stages[car.id]) continue
      stages[car.id] = car.riftStage
      crossings.push({ id: car.id, stage: car.riftStage, time: race.elapsed, x: car.x, z: car.z })
    }
  }
  assert.ok(race.result)
  assert.equal(race.sectors.length, 9)
  assert.equal(race.player.riftStage, 6)
  assert.equal(race.lap, 3)
  assert.equal(race.result.lapTimes.length, 3)
  const events = race.events.filter(e => e.type === 'rift')
  assert.equal(events.length, route.gates.length)
  for (const [i, event] of events.entries()) {
    assert.equal(event.value, route.gates[i].to.index)
    assert.ok(Math.abs(event.distance - route.gates[i].distance) < 5)
  }
  const saved = race.captureDrive()
  const finish = new FinishDrive(race)
  assert.equal(finish.view.track, race.track)
  assert.equal(finish.view.lap, 3)
  for (const car of finish.view.all) {
    assert.equal(car.track, race.all[car.id].track)
    assert.equal(car.riftStage, stages[car.id])
  }
  finish.advance(3)
  assert.ok(finish.view.player.s > race.player.s)
  for (const { id, stage, time, x, z } of crossings.reverse()) {
    const after = tape.seek(time).all[id]
    assert.equal(after.riftStage, stage)
    assert.equal(after.track, route.trackAt(stage))
    assert.ok(Math.abs(after.x - x) < 0.001)
    assert.ok(Math.abs(after.z - z) < 0.001)
    const before = tape.seek(time - STEP / 2).all[id]
    assert.equal(before.riftStage, stage - 1)
    assert.equal(before.track, route.trackAt(stage - 1))
    const road = before.track.at(before.s, before.offset)
    assert.ok(Math.hypot(road.x - before.x, road.z - before.z) < 0.06)
  }
  assert.equal(tape.seek(0).track, route.tracks[0])
  assert.equal(tape.seek(tape.end).track, race.track)
  assert.deepEqual(tape.view.player.lapTimes, race.player.lapTimes)
  assert.equal(tape.view.position, race.position)
  assert.equal(tape.view.events.length, 0)
  assert.deepEqual(race.captureDrive(), saved)

  const p = defaultProfile()
  p.xp = 920
  p.cup = newSeason(1, 8)
  const prior = structuredClone(p)
  const disk = { getItem: () => null, setItem: () => assert.fail('must not write a record or a ghost') }
  assert.equal(completeRound(p, race), 0)
  assert.equal(finishEvent(p, race.result, route.length, disk).xp, 0)
  assert.deepEqual(medals(p), medals(prior))
  assert.deepEqual(p, prior)
})
