import assert from 'node:assert/strict'
import test from 'node:test'
import { standardCourses, difficultyNames, dreamSetup, opponents } from '../src/game/catalog'
import { dreamSide, type DreamRoute } from '../src/game/dream'
import { Race, STEP } from '../src/game/race'
import { idleInput } from '../src/game/vehicle'

// Park on the grid so that even the last rival runs all three laps. The
// player's world still has an intact road when they reach the broken sign.
for (const [course, map] of standardCourses.entries())
  test(map.en + ' · all five dream rivals finish cleanly, take both routes and respect difficulty', () => {
    let previous = Infinity
    for (const difficulty of difficultyNames.keys()) {
      const race = new Race(dreamSetup(difficulty, course), 0)
      const origin = 2 * race.track.length
      const { gaps } = race.dream!.layout
      const routes = [new Map<number, DreamRoute>(), new Map<number, DreamRoute>()]
      const input = idleInput()
      let tookSplitPad = false
      while (race.elapsed < race.length / 40 && race.rivals.some(car => !car.finish)) {
        race.step(input)
        for (const car of race.rivals) {
          const metres = car.s - origin
          if (metres < gaps[0].start) continue
          assert.equal(car.rescueRemaining, 0, car.name)
          for (const gap of gaps) {
            if (metres < gap.start || metres > gap.end) continue
            const side = dreamSide(gap, car.offset)
            const seen = routes[gap.id - 1]
            assert.ok(side, car.name)
            if (seen.has(car.id)) assert.equal(side, seen.get(car.id))
            else seen.set(car.id, side)
            if (car.lastPad >= origin + gap.start) {
              assert.equal(gap.id, 2)
              assert.equal(side, 'left')
              tookSplitPad = true
            }
          }
        }
      }
      assert.equal(routes[0].size, opponents.length)
      assert.equal(routes[1].size, opponents.length)
      assert.deepEqual(new Set(routes[0].values()), new Set(['right']))
      assert.deepEqual(new Set(routes[1].values()), new Set(['left', 'right']))
      assert.ok(tookSplitPad)
      for (const car of race.rivals) {
        assert.ok(car.finish > 0 && car.lapTimes.length === 3 && car.splits.length === 9)
      }
      const winner = Math.min(...race.rivals.map(car => car.finish))
      assert.ok(winner < previous)
      previous = winner
      assert.equal(race.lap, 1)
      assert.equal(race.player.s, 0)
      assert.equal(race.result, undefined)
      assert.deepEqual(race.dream!.routes, [null, null])
    }
  })

test('a rival can pass on the same side even when pinned behind a parked car in an opening', () => {
  for (const course of standardCourses.keys())
    for (const index of [0, 1])
      for (const pinned of [false, true]) {
        const race = new Race(dreamSetup(1, course), 0)
        const gap = race.dream!.layout.gaps[index]
        const origin = 2 * race.track.length
        const lane = index ? -4.5 : 3.1
        const car = race.rivals[1]
        race.lap = 3
        race.player.place(origin + gap.start + 25, lane)
        car.place(pinned ? race.player.s - 5 : origin + gap.start - 120, lane)
        car.speed = pinned ? 0 : 85
        const input = { ...idleInput(), handbrake: true }
        let reversed = false
        while (car.s <= origin + gap.end && race.elapsed < 6) {
          race.step(input)
          assert.equal(car.rescueRemaining, 0)
          if (car.speed < 0) {
            assert.equal(car.gear, -1)
            assert.ok(car.speed >= -6)
            reversed = true
          }
          if (car.s >= origin + gap.start) assert.equal(dreamSide(gap, car.offset), index ? 'left' : 'right')
        }
        assert.equal(reversed, pinned)
        assert.ok(car.s > origin + gap.end)
        assert.equal(race.hits, 0)
        assert.equal(race.dream!.rescues, 0)
      }
})

test('a five-wide pack can merge past a stationary car blocking the middle of a surviving lane', () => {
  for (const course of standardCourses.keys())
    for (const index of [0, 1]) {
      const race = new Race(dreamSetup(1, course), 0)
      const gap = race.dream!.layout.gaps[index]
      const origin = 2 * race.track.length
      race.lap = 3
      race.player.place(origin + gap.start + 25, index ? -5.75 : 5)
      for (const [i, car] of race.rivals.entries()) {
        car.place(origin + gap.warning - 40, (i - 2) * 3.2)
        car.speed = 82
      }
      const input = { ...idleInput(), handbrake: true }
      const clear = () => race.rivals.every(car => car.s > origin + gap.end + 15)
      while (!clear() && race.elapsed < 15) race.step(input)
      assert.ok(clear())
      assert.equal(race.dream!.rescues, 0)
    }
})

test('VEX ignores a rescued driver when choosing a tow', () => {
  const follow = (rescued: boolean) => {
    const race = new Race(dreamSetup(), 0)
    const car = race.rivals.find(r => r.name === 'VEX')!
    const lead = race.player
    car.place(0, 2.8)
    car.speed = 40
    for (let i = 1; i <= 192; i++) {
      lead.place(car.s + 16, -2.8)
      lead.rescueRemaining = rescued ? 0.5 : 0
      lead.speed = car.speed
      car.drive(STEP, i * STEP, [lead, car], 1)
    }
    return car
  }
  const active = follow(false)
  const falling = follow(true)
  assert.ok(active.offset < -2 && falling.offset > 0)
  assert.ok(active.nitro > falling.nitro + 7)
})

test('only a stopped car sharing the same dream road makes a rival brake', () => {
  const brake = (laps: number, rescue = 0) => {
    const race = new Race(dreamSetup(), 0)
    const car = race.rivals[0]
    car.place(2 * race.track.length)
    car.speed = 40
    race.player.place(car.s + 6 - laps * race.track.length)
    race.player.rescueRemaining = rescue
    car.drive(STEP, STEP, race.all, 1)
    return car.brake
  }
  assert.equal(brake(0), 1)
  assert.equal(brake(0, 0.5), 0)
  assert.equal(brake(1), 0)
})
