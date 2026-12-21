import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, courses } from '../src/game/catalog'
import { angleDiff, mix } from '../src/game/math'
import { Race, STEP } from '../src/game/race'
import { RaceTape } from '../src/game/replay'
import { trackFor } from '../src/game/track'
import { idleInput, Vehicle } from '../src/game/vehicle'
import { expertDriver, testDriver } from './driver'

const course = courses.findIndex(c => c.id === 'aurora')
const track = trackFor(course)

test('Aurora Pass climbs and descends throughout a smooth 12 km loop', () => {
  const { length, nodes, count, step } = track
  assert.equal((length / 1000).toFixed(2), '12.00')
  const heights = nodes.map(p => p.y)
  assert.ok(Math.max(...heights) - Math.min(...heights) > 180)
  let climb = 0
  for (let i = 0; i < count; i++) {
    const p = nodes[i],
      next = nodes[(i + 1) % count]
    climb += Math.max(0, next.y - p.y)
    assert.ok(Math.abs(Math.tan(p.pitch)) < 0.16)
    assert.ok(Math.abs(next.pitch - p.pitch) / step < 0.0016)
    const heading = Math.atan2(next.x - p.x, p.z - next.z)
    assert.ok(Math.abs(angleDiff(p.yaw, heading)) < 0.05)
    if (i * step < 40) assert.ok(Math.abs(p.pitch) < 0.01 && Math.abs(p.yaw) < 0.04)
  }
  assert.ok(climb > 360)
  assert.equal(track.climb, Math.round(climb))
  for (let km = 0; km < 12; km++) {
    const section = heights.slice((km * count) / 12, ((km + 1) * count) / 12)
    assert.ok(Math.max(...section) - Math.min(...section) > 18, `flat kilometre ${km + 1}`)
  }
})

test('the grades affect acceleration for every model at the same speed and throttle', () => {
  const pitch = track.nodes.map(p => p.pitch)
  const climb = pitch.indexOf(Math.max(...pitch)) * track.step
  const descent = pitch.indexOf(Math.min(...pitch)) * track.step
  const drive = { ...idleInput(), gas: 0.5 }
  for (const [model, car] of cars.entries()) {
    const speed = (s: number) => {
      const vehicle = new Vehicle(track, model, 0, car.code)
      vehicle.place(s - 24)
      vehicle.speed = 50
      for (let i = 0; i < 1 / STEP; i++) vehicle.step(STEP, drive, 1, () => {})
      assert.equal(vehicle.collision, 0)
      return vehicle.speed
    }
    assert.ok(speed(descent) > speed(climb) + 1, car.code)
  }
})

test('Aurora switchbacks keep adjacent decks separated', () => {
  const { nodes, step, count } = track
  const skip = Math.ceil(200 / step)
  // Sample both runs every 12 metres, skipping adjacent road around each bend.
  for (let i = 0; i < count; i += 5) {
    const p = nodes[i]
    for (let j = i + skip; j < count && j - i <= count - skip; j += 5) {
      const q = nodes[j]
      assert.ok((p.x - q.x) ** 2 + (p.z - q.z) ** 2 > 120 ** 2)
    }
  }
})

test('Aurora boost strips are visible over crests from a low cockpit 100 m away', () => {
  const { step, half, pads } = track
  assert.ok(pads.length > 14)
  for (const [i, { s, offset }] of pads.entries()) {
    assert.ok(s - (pads[i - 1]?.s ?? 0) > 140)
    assert.ok(Math.abs(offset) + 2.9 < half)
    const eye = track.at(s - 100, -0.345)
    // Intersect each sight line with the intervening road cross sections.
    for (const dx of [-2.5, 0, 2.5]) {
      const target = track.at(s, offset + dx)
      for (let d = step; d < 100; d += step) {
        const p = track.at(s - d)
        const ahead = (target.x - p.x) * p.rz - (target.z - p.z) * p.rx
        const f = ahead / ((target.x - eye.x) * p.rz - (target.z - eye.z) * p.rx)
        const height = mix(target.y, eye.y + 0.95, f) - p.y
        const x = mix(target.x, eye.x, f) - p.x
        const z = mix(target.z, eye.z, f) - p.z
        assert.ok(height > 0 && Math.abs(x * p.rx + z * p.rz) < half, `hidden pad at ${s}`)
      }
    }
  }
})

test('every model can launch through the pack to the first Aurora pad without contact', () => {
  for (const [model, car] of cars.entries()) {
    const race = new Race({ mode: 'race', course, laps: 1, difficulty: 2 }, model)
    const drive = expertDriver()
    while (race.player.s < track.pads[0].s + 10 && race.elapsed < 8) race.step(drive(race), 1)
    assert.equal(race.pads, 1, car.code)
    assert.equal(race.hits, 0, car.code)
  }
})

test('all six drivers complete 36 km and the replay retains the start, summits and finish', () => {
  const race = new Race({ mode: 'race', course, laps: 3, difficulty: 2 }, 0)
  const tape = new RaceTape(race)
  // Skip manual nitro so even the last rival crosses before the player.
  while (!race.result && race.elapsed < 600) {
    race.step(testDriver(race, false, false))
    tape.capture(race)
  }
  assert.ok(race.result)
  assert.equal(race.result.distance, 3 * track.length)
  assert.equal(race.all.length, 6)
  for (const car of race.all) {
    assert.ok(car.finish > 0)
    assert.equal(car.splits.length, 9)
    assert.equal(car.lapTimes.length, 3)
  }
  assert.equal(tape.start, 0)
  assert.equal(tape.end, race.result.total)
  assert.equal(tape.seek(tape.end).player.finish, race.result.total)
  for (const i of [7, 4, 1]) {
    const view = tape.seek(race.sectors[i])
    assert.equal(view.lap, (i + 2) / 3)
    assert.ok(view.player.y > 190)
    for (const car of view.all) {
      const road = track.at(car.s)
      assert.ok(Math.abs(car.y - road.y) < 0.02)
      assert.ok(Math.abs(car.pitch - road.pitch) < 0.002)
    }
  }
  assert.equal(tape.seek(0).player.s, 0)
  assert.equal(race.elapsed, race.result.total)
})
