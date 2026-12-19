import assert from 'node:assert/strict'
import test from 'node:test'
import { courses } from '../src/game/catalog'
import { FinishDrive } from '../src/game/finish'
import { angleDiff } from '../src/game/math'
import { Race, STEP } from '../src/game/race'
import { RaceTape } from '../src/game/replay'
import { idleInput } from '../src/game/vehicle'
import { testDriver } from './driver'

test('results keep rolling without extending the race, ghost or replay', () => {
  const race = new Race({ mode: 'time', course: 0, difficulty: 1, laps: 1 }, 1)
  const tape = new RaceTape(race)
  while (!race.result && race.elapsed < 90) {
    race.step(testDriver(race))
    tape.capture(race)
  }
  assert.ok(race.result?.ghost)
  const result = structuredClone(race.result)
  const events = structuredClone(race.events)
  const { s, speed, spin } = race.player
  const drive = new FinishDrive(race)
  const car = drive.view.player
  assert.equal(car.s, s)
  assert.equal(car.speed, speed)
  assert.equal(car.spin, spin)
  drive.advance(STEP)
  assert.ok(car.s > s && car.spin > spin)
  for (let i = 0; i < 600; i++) drive.advance(1 / 60)
  assert.ok(car.speed > 0 && car.speed < speed)
  assert.ok(car.s > s + 200)

  const progress = car.s
  tape.seek(0)
  assert.ok(Math.abs(tape.seek(tape.end).player.s - s) < 0.001)
  assert.equal(car.s, progress)
  drive.advance(STEP)
  assert.ok(car.s > progress)
  assert.equal(tape.end, result.total)
  assert.equal(race.elapsed, result.total)
  assert.equal(race.player.s, s)
  assert.deepEqual(race.result, result)
  assert.deepEqual(race.events, events)
})

test('the field follows bends after the finish at the same pace across frame rates', () => {
  for (const course of courses.keys()) {
    const race = new Race({ mode: 'duel', course, difficulty: 1, laps: 1 }, 2)
    for (const car of race.all) {
      car.place(race.length - (car.id ? 0.35 : 0.1), car.offset)
      car.speed = 73
    }
    race.step(idleInput())
    assert.equal(race.result?.position, 1)
    const slow = new FinishDrive(race)
    const fast = new FinishDrive(race)
    for (let i = 0; i < 30 * 30; i++) {
      slow.advance(1 / 30)
      for (let j = 0; j < 4; j++) fast.advance(STEP)
      for (const car of slow.view.all) {
        const road = race.track.at(car.s, car.offset)
        assert.ok(Math.abs(car.offset) < car.roadLimit(road.yaw))
        assert.ok(Math.abs(angleDiff(car.yaw, road.yaw)) < 0.2)
        assert.equal(car.x, road.x)
        assert.equal(car.y, road.y)
        assert.equal(car.z, road.z)
      }
      const [a, b] = slow.view.all
      assert.ok(Math.abs(a.s - b.s) > 5 || Math.abs(a.offset - b.offset) > 2.1)
    }
    for (const [i, car] of slow.view.all.entries()) {
      assert.ok(car.s > race.length + 600)
      assert.equal(car.s, fast.view.all[i].s)
      assert.equal(car.spin, fast.view.all[i].spin)
    }
  }
})

test('a close follower leaves room when its inside line shortens through the first bend', () => {
  const race = new Race({ mode: 'duel', course: 0, difficulty: 1, laps: 1 }, 0)
  race.player.place(race.length - 0.15, -1)
  race.rivals[0].place(race.length - 5.45, 0.8)
  for (const car of race.all) car.speed = 73
  race.step(idleInput())
  assert.equal(race.result?.position, 1)
  const drive = new FinishDrive(race)
  const [leader, follower] = drive.view.all
  for (let i = 0; i < 30 * 30; i++) {
    drive.advance(1 / 30)
    assert.ok(leader.s - follower.s > leader.halfLength + follower.halfLength)
  }
  assert.ok(follower.s > race.length + 600)
})
