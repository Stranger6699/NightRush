import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, opponents, standardCourses, difficultyNames } from '../src/game/catalog'
import { completeRound, newSeason } from '../src/game/championship'
import { RaceClock } from '../src/game/clock'
import { defaultProfile, finishEvent, loadProfile, recordKey } from '../src/game/profile'
import { Race, STEP } from '../src/game/race'
import { RaceTape } from '../src/game/replay'
import { Miss } from '../src/game/techniques'
import { idleInput, type Input } from '../src/game/vehicle'
import { expertDriver, keyboardDriver, testDriver } from './driver'

const duel = { mode: 'duel', course: 1, laps: 1, difficulty: 1 } as const
const elimination = { mode: 'elimination', course: 0, laps: 1, difficulty: 1 } as const

test('duels keep all five driver identities on a level grid and stop on the first fractional finish', () => {
  for (const [i, opponent] of opponents.entries()) {
    for (const winner of [0, 1]) {
      const r = new Race({ ...duel, rival: i + 1 }, 0)
      assert.equal(r.all.length, 2)
      const ai = r.rivals[0]
      assert.equal(ai.name, opponent.name)
      assert.equal(ai.id, i + 1)
      assert.equal(ai.s, r.player.s)
      assert.ok(Math.abs(ai.offset - r.player.offset) > 3)
      r.all.forEach((v, j) => {
        v.place(r.length - (winner === j ? 0.12 : 0.42), v.offset)
        v.speed = 79
      })
      r.step(idleInput())
      assert.equal(r.result?.position, 1 + winner)
      assert.equal(r.result?.medal, winner ? 0 : 3)
      assert.ok(r.elapsed < STEP * 0.5)
      assert.equal(r.result?.total, r.all[winner].finish)
      assert.ok(Math.abs(r.duelGap - 0.3) < 0.02, 'measure the lead at the crossing, even in a dead heat')
    }
  }
  const r = new Race({ ...duel, laps: 2, rival: 3 }, 1)
  r.rivals[0].place(r.track.length - 0.2)
  r.rivals[0].speed = 70
  r.step(idleInput())
  assert.ok(!r.rivals[0].finish && r.rivals[0].lapTimes.length === 1)
  r.rivals[0].place(r.length - 0.2)
  r.step(idleInput())
  assert.equal(r.result?.position, 2)
  assert.equal(r.player.lapTimes.length, 0)
})

test('leaving the side-by-side grid cannot produce a duel pass or a HUD cue', () => {
  for (const course of standardCourses.keys())
    for (const model of cars.keys())
      for (const i of opponents.keys())
        for (const start of ['idle', 'normal', 'perfect']) {
          const race = new Race({ ...duel, course, rival: i + 1 }, model)
          const input = { ...idleInput(), gas: start === 'idle' ? 0 : 1 }
          race.onEvent = kind => {
            if (kind === 'pass') assert.fail('Leaving the grid triggered an overtake cue')
          }
          race.greenLight(start === 'perfect' ? Miss.None : Miss.Early)
          while (race.elapsed < 0.5) race.step(input)
          assert.equal(race.keyPass, undefined)
          assert.equal(race.overtakes, 0)
          assert.equal(race.position, race.order.indexOf(race.player) + 1)
        }
})

test('SORA leads a stationary player from the start but a real change of leader survives on tape', () => {
  for (const accelerate of [false, true]) {
    const race = new Race({ ...duel, rival: 3 }, 0)
    const tape = new RaceTape(race)
    const input = { ...idleInput(), gas: Number(accelerate), nitro: accelerate }
    while (!race.result && race.elapsed < 90) {
      if (race.player.kmh > 140) input.gas = 0
      if (!input.gas) input.nitro = false
      race.step(input)
      tape.capture(race)
    }
    assert.equal(race.result?.position, 2)
    assert.equal(race.result?.overtakes, 0)
    const changes = race.events.filter(e => e.type === 'pass' || e.type === 'lostLead')
    assert.equal(changes.length, Number(accelerate))
    assert.equal(race.keyPass, changes[0])
    if (accelerate) {
      const pass = changes[0]
      assert.equal(pass.type, 'lostLead')
      assert.ok(pass.distance > 1)
      assert.equal(tape.seek(pass.time - 0.1).position, 1)
      assert.equal(tape.seek(pass.time + 0.1).position, 2)
    }
  }
})

test('a last-tick duel pass after the line cannot reverse the winner in playback', () => {
  // Both would reach the line in this tick. The slower driver crosses first,
  // even though the other car would be further ahead at the end of the tick.
  for (const winner of [0, 1]) {
    const race = new Race(duel, 0)
    for (let i = 0; i < 25 / STEP; i++) race.step(idleInput())
    race.all.forEach((car, i) => {
      car.place(race.length - (i === winner ? 0.06 : 0.23), car.offset)
      car.speed = i === winner ? 35 : 81
      car.splits.splice(0, car.splits.length, 11, 22)
    })
    const live = new RaceTape(race)
    race.step(idleInput())
    live.capture(race)
    assert.equal(race.position, winner + 1)
    assert.ok(race.all[winner].s < race.all[1 - winner].s)
    const end = live.seek(live.end)
    assert.equal(end.position, race.position)
    assert.equal(end.order[0].finish, race.elapsed)
    assert.equal(end.order[1].finish, 0)
    assert.ok(race.events.every(e => e.time <= live.end))
    assert.equal(live.seek(0).order[0].finish, 0)
    assert.equal(live.seek(live.end).position, winner + 1)
    assert.deepEqual(live.seek(live.start).rivals[0].splits, [11, 22])
    assert.deepEqual(live.view.sectors, [11, 22])
  }
})

test('the deciding pass in the last fractional tick is reachable on the tape', () => {
  for (const winner of [0, 1]) {
    const race = new Race(duel, 0)
    race.all.forEach((car, i) => {
      car.place(race.length - (i === winner ? 0.22 : 0.18), car.offset)
      car.speed = i === winner ? 79 : 37
    })
    const tape = new RaceTape(race)
    race.step(idleInput())
    tape.capture(race)
    assert.equal(race.position, winner + 1)
    assert.equal(race.keyPass?.type, winner ? 'lostLead' : 'pass')
    assert.ok(race.keyPass!.time <= tape.end)
  }
})

test('elimination warns at 25s and decides P6 exactly once at 30s for a stationary player', () => {
  const r = new Race(elimination, 0)
  const warnings: number[] = []
  r.onEvent = kind => {
    if (kind === 'warning') warnings.push(r.elapsed)
  }
  for (let i = 0; i < 25 / STEP; i++) r.step(idleInput())
  assert.equal(r.danger?.driver.id, 0)
  assert.ok(r.danger!.gap > 0)
  assert.equal(r.danger?.seconds, 5)
  for (let i = 0; i < 1200; i++) r.step(idleInput())
  assert.deepEqual(warnings, [25, 26, 27, 28, 29])
  assert.equal(r.result?.total, 30)
  assert.equal(r.result?.position, 6)
  assert.equal(r.active.length, 5)
  assert.equal(r.events.filter(e => e.type === 'elimination').length, 1)
  assert.equal(r.player.eliminatedAt, 30)
})

// Record binary key changes once, including a press 100 ms before green
// and one handbrake turn. The replay never asks the driver for new inputs.
function recordKnockout() {
  const race = new Race(elimination, 0)
  const drive = keyboardDriver(32415)
  const samples: { at: number; input: Input }[] = [{ at: 2900, input: { ...idleInput(), gas: 1 } }]
  const orders: number[][] = []
  const parked = new Map<number, number>()
  const keys = ['gas', 'brake', 'steer', 'nitro', 'handbrake'] as const
  race.greenLight(Miss.None)
  while (!race.result && race.elapsed < 111) {
    const input = { ...drive(race), handbrake: race.elapsed >= 14.5 && race.elapsed < 15.35 }
    if (race.elapsed < 0.25) input.gas = 1
    const previous = samples.at(-1)!.input
    if (keys.some(k => input[k] !== previous[k]))
      samples.push({ at: 3000 + (race.elapsed + STEP / 2) * 1000, input })
    race.step(input)
    orders.push(race.order.map(v => v.id))
    if (race.elapsed % 10 !== 0) continue
    for (const v of race.rivals) {
      if (!v.eliminatedAt) continue
      if (!parked.has(v.id)) parked.set(v.id, v.s)
      assert.equal(v.s, parked.get(v.id))
      assert.ok(!race.active.includes(v))
    }
  }
  return { race, samples, orders }
}

test('all five eliminations, skills and running order match at 30, 60 and 120 Hz, even after seeking', () => {
  const { race, samples, orders } = recordKnockout()
  const cuts = race.events.filter(e => e.type === 'elimination')
  assert.deepEqual(
    cuts.map(e => e.time),
    [30, 50, 70, 90, 110]
  )
  assert.deepEqual(
    cuts.map(e => e.value),
    [6, 5, 4, 3, 2]
  )
  assert.equal(new Set(cuts.map(e => e.driver)).size, 5)
  assert.equal(race.result?.position, 1)
  assert.equal(race.active.length, 1)
  assert.ok(race.lap > 2 && race.result!.distance > race.track.length * 2)
  assert.equal(race.result?.total, 110)
  assert.ok(race.events.some(e => e.type === 'draft' && e.value > 1))
  for (const skill of ['launch', 'exit']) assert.equal(race.events.filter(e => e.type === skill).length, 1)
  for (const hz of [30, 60, 120]) {
    const live = new Race(elimination, 0)
    const tape = new RaceTape(live)
    const warnings: number[] = []
    let finishes = 0,
      tick = 0
    live.onEvent = kind => {
      if (kind === 'finish') finishes++
      if (kind === 'warning') warnings.push(live.elapsed)
    }
    const clock = new RaceClock(live, r => {
      const order = orders[tick++]
      assert.deepEqual(
        r.order.map(v => v.id),
        order
      )
      assert.equal(r.position, order.indexOf(0) + 1)
      tape.capture(r)
    })
    clock.resume(0)
    for (const { at, input } of samples) clock.input(at, input)
    for (let frame = 1; frame <= 113 * hz; frame++) clock.advance((frame * 1000) / hz, 1)
    assert.equal(tick, orders.length)
    assert.deepEqual(
      warnings,
      cuts.flatMap(c => [5, 4, 3, 2, 1].map(s => c.time - s))
    )
    assert.deepEqual(live.events, race.events)
    assert.deepEqual(live.result, race.result)
    assert.equal(finishes, 1)

    // Seek across each cut in both directions, including the deciding one.
    tape.view.onEvent = () => assert.fail('A replay dispatched a live event')
    for (const cut of cuts.slice().reverse()) {
      for (const time of [cut.time, cut.time - STEP, cut.time]) {
        const view = tape.seek(time)
        const expected = orders[Math.round(time / STEP) - 1]
        assert.deepEqual(
          view.order.map(v => v.id),
          expected
        )
        assert.equal(view.position, expected.indexOf(0) + 1)
        assert.equal(view.all[cut.driver].eliminatedAt, time < cut.time ? 0 : cut.time)
        assert.equal(view.result, undefined)
        assert.equal(view.events.length, 0)
      }
    }
    clock.advance(114000, 1)
    assert.equal(finishes, 1)
    assert.deepEqual(live.events, race.events)
    assert.deepEqual(live.result, race.result)
  }
})

test('equal progress uses the previous timing gate before the course-specific grid', () => {
  const tables = new Set<string>()
  for (const course of standardCourses.keys()) {
    const r = new Race({ ...elimination, course }, 0)
    tables.add(r.order.map(d => d.id).join())
    const [front, second] = r.order
    front.place(r.track.length * 0.4, -3)
    second.place(front.s, 3)
    assert.equal(r.order[0].id, front.id)
    front.splits.push(17)
    second.splits.push(16)
    assert.equal(r.order[0].id, second.id)
    const fixed = new Race({ ...elimination, course }, 0, undefined, { grid: [1, 2, 3, 4, 5] })
    assert.deepEqual(
      fixed.order.map(d => d.id),
      [1, 2, 3, 4, 5, 0]
    )
  }
  assert.equal(tables.size, 4)
})

test('scrubbing restores side-specific damage and eliminated cars without changing the live result', () => {
  const r = new Race(elimination, 0)
  const tape = new RaceTape(r)
  const drive = expertDriver()
  let left = 0
  for (let i = 0; i < 32 / STEP; i++) {
    if (i === 9) r.player.impact(0.75, -1, () => {})
    r.step(drive(r))
    if (i === 9) left = r.player.damageLeft
    tape.capture(r)
  }
  assert.ok(left >= 0.55)
  const events = structuredClone(r.events)
  assert.equal(tape.seek(30).active.length, 5)
  assert.equal(tape.seek(29.999).active.length, 6)
  assert.equal(tape.seek(10 * STEP).player.damageLeft, left)
  assert.equal(tape.view.player.damageRight, 0)
  assert.equal(tape.seek(9 * STEP).player.damageLeft, 0)
  assert.equal(tape.seek(31).active.length, 5)
  assert.equal(tape.view.all.find(v => v.eliminatedAt)?.eliminatedAt, 30)
  assert.deepEqual(r.events, events)
  assert.equal(new Race(elimination, 0).player.damageLeft, 0)
})

// Circuit races and the four-round season run in race.test and championship.test.
test('every car records a timed lap and banks a drift score on every course', () => {
  for (const course of standardCourses.keys())
    for (const model of cars.keys()) {
      for (const mode of ['time', 'drift'] as const) {
        const r = new Race({ course, mode, laps: 1, difficulty: 1 }, model)
        while (!r.result && r.elapsed < 120) r.step(testDriver(r, mode === 'drift'))
        assert.ok(r.result, mode + ' ' + course + '/' + model)
        assert.equal(r.sectors.length, 3)
        assert.equal(r.sectors[2], r.result.total)
        assert.equal(r.active.length, 1)
        if (mode === 'time') {
          assert.equal(r.result.ghost?.time, r.result.total)
          assert.deepEqual(r.result.ghost?.splits, r.sectors)
        } else {
          assert.ok(r.result.score > 0 && r.result.driftDistance > 0)
          assert.equal(r.result.value, r.result.score)
        }
      }
    }
})

test('every car finishes both new formats on every course without changing the championship', () => {
  const profile = defaultProfile()
  profile.cup = newSeason(1, 1)
  const season = structuredClone(profile.cup)
  let saved = ''
  const storage = {
    getItem: () => saved,
    setItem: (_key: string, value: string) => {
      saved = value
    },
  }
  for (const course of standardCourses.keys())
    for (const model of cars.keys()) {
      // Each group of three cars contests the same records.
      const variant = model % difficultyNames.length
      const rival = 1 + ((course + Number(variant === 1)) % opponents.length)
      const races = [
        new Race({ ...elimination, course, difficulty: variant }, model),
        new Race({ ...duel, course, rival, laps: variant === 2 ? 2 : 1 }, model),
      ]
      for (const r of races) {
        const drive = expertDriver()
        while (!r.result && r.elapsed < 150) r.step(drive(r))
        assert.ok(r.result, r.setup.mode + ' ' + course + '/' + model)
        assert.equal(r.result.position, 1)
        assert.equal(r.result.value, r.position)
        assert.equal(r.result.ghost, undefined)
        if (r.elimination) {
          assert.equal(r.result.total, 110)
          assert.deepEqual(
            r.order.map(v => v.id),
            [0]
          )
        } else {
          assert.equal(r.result.lapTimes.length, r.setup.laps)
          assert.deepEqual(
            r.order.map(v => v.id),
            [0, rival]
          )
        }
        assert.equal(completeRound(profile, r), 0)
        const key = recordKey(r.setup)
        const previous = profile.records[key]
        const reward = finishEvent(profile, r.result, r.length, storage)
        assert.ok(reward.saved)
        assert.equal(reward.prev, previous)
        const better =
          !previous || (r.elimination ? r.result.distance > previous.distance! : r.result.total < previous.time)
        assert.equal(reward.record, better)
        const best = profile.records[key]
        if (!better) {
          assert.deepEqual(best, previous)
          continue
        }
        assert.equal(best.time, r.result.total)
        assert.equal(best.car, model)
        if (r.elimination) assert.equal(best.distance, r.result.distance)
      }
    }
  const reloaded = loadProfile(false, storage)
  assert.equal(reloaded.stats.starts, cars.length * standardCourses.length * 2)
  assert.equal(Object.keys(reloaded.records).length, difficultyNames.length * standardCourses.length * 2)
  assert.deepEqual(reloaded.records, profile.records)
  assert.deepEqual(reloaded.archive, {})
  assert.deepEqual(reloaded.cup, season)
  assert.deepEqual(reloaded.championships, [0, 0, 0])
  assert.deepEqual(reloaded.bestPoints, [0, 0, 0])
})
