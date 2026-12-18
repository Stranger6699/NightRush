import test from 'node:test'
import assert from 'node:assert/strict'
import { opponents } from '../src/game/catalog'
import { RaceClock } from '../src/game/clock'
import { Race, STEP } from '../src/game/race'
import { RaceTape } from '../src/game/replay'
import { Miss } from '../src/game/techniques'
import { trackFor } from '../src/game/track'
import { idleInput, type Input, Rival } from '../src/game/vehicle'
import { centralPursuitDriver, expertDriver } from './driver'

type Name = (typeof opponents)[number]['name']
function driver(name: Name, course: number) {
  const index = opponents.findIndex(o => o.name === name)
  const r = new Rival(trackFor(course), opponents[index].model, index + 1, name)
  r.place(0)
  return r
}

// In clean air, measure the actual location of each nitro ignition.
function bursts(car: Rival, laps = 1, difficulty = 1, duel = false) {
  const shots: number[] = []
  const solo = [car]
  for (let frame = 1; frame < (120 * laps) / STEP && car.s < laps * car.track.length; frame++) {
    const before = car.boosting
    car.drive(STEP, frame * STEP, solo, difficulty, duel)
    if (car.boosting && !before) shots.push(car.s / car.track.length)
  }
  assert.ok(car.s >= laps * car.track.length)
  return shots
}

test('SORA saves a charge and fires under the last Ember Bay bridge on successive laps', () => {
  for (const duel of [false, true])
    for (const difficulty of [0, 1, 2]) {
      const shots = bursts(driver('SORA', 1), 2, difficulty, duel)
      for (const lap of [0, 1]) {
        assert.ok(!shots.some(s => s > lap + 0.71 && s < lap + 0.88), String(shots))
        assert.ok(
          shots.some(s => s >= lap + 0.88 && s < lap + 0.91),
          String(shots)
        )
      }
    }
})

test('KIRA holds a steady line while 零介 switches sides and 阿焰 runs wide on exit', () => {
  // The first Sector Zero tunnel has a left apex at 224 m, then a right at 350 m.
  const line = (name: Name) => {
    const car = driver(name, 2)
    const solo = [car]
    let i = 0
    return [220, 300, 360].map(s => {
      while (car.s < s && i < 20 / STEP) car.drive(STEP, ++i * STEP, solo, 1)
      assert.ok(car.s >= s)
      return car.offset
    })
  }
  const kira = line('KIRA'),
    rei = line('零介'),
    yan = line('阿焰')
  assert.ok(Math.max(...kira) - Math.min(...kira) < 3)
  assert.ok(rei[0] < -2 && rei[2] > 2)
  assert.ok(yan[0] < -4 && yan[1] - yan[0] > 4 && yan[2] > 4)
})

test('零介 spends short bursts accelerating out of tight Sector Zero bends', () => {
  const car = driver('零介', 2)
  const exits = bursts(car).filter(p => {
    const s = p * car.track.length
    return Math.abs(car.track.node(s - 25).curvature) > 0.008 && Math.abs(car.track.node(s + 30).curvature) < 0.008
  })
  assert.ok(exits.length >= 3)
})

test('VEX moves into a wake and banks charge only while following a moving car', () => {
  function trail(gap: number, moving: boolean, oncoming = false) {
    const car = driver('VEX', 0)
    const lead = driver('KIRA', 0)
    car.place(0, 2.8)
    car.speed = 40
    for (let frame = 1; frame <= 192; frame++) {
      lead.place(car.s + gap, -2.8)
      lead.speed = moving ? car.speed : 0
      if (oncoming) lead.heading += Math.PI
      car.drive(STEP, frame * STEP, [lead, car], 1)
    }
    return car
  }
  const close = trail(16, true)
  assert.ok(close.offset < -2)
  assert.ok(close.nitro > trail(62, true).nitro + 7)
  assert.ok(close.nitro > trail(16, false).nitro + 7)
  assert.ok(close.nitro > trail(16, true, true).nitro + 7)
})

test('VEX saves a late counterattack on each circuit', () => {
  for (const course of [0, 1, 2, 3]) {
    const shots = bursts(driver('VEX', course))
    assert.ok(
      shots.some(p => p > 0.83 && p < 0.96),
      String(shots)
    )
    assert.ok(!shots.some(p => p > 0.66 && p < 0.83), String(shots))
  }
})

test('every opponent pushes harder head-to-head while keeping the vehicle speed limit', () => {
  for (const { name } of opponents) {
    function stint(duel: boolean) {
      const car = driver(name, 0)
      for (let i = 1; i <= 12 / STEP; i++) {
        car.drive(STEP, i * STEP, [car], 1, duel)
        assert.ok(car.speed <= (car.spec.top / 3.6) * 1.23)
      }
      return car.s
    }
    assert.ok(stint(true) > stint(false), name)
  }
})

test('the GT can beat both VX rivals in a one or two lap expert duel at Ember Bay', () => {
  for (const name of ['SORA', 'VEX'] as const)
    for (const laps of [1, 2]) {
      const rival = driver(name, 1).id
      const race = new Race({ mode: 'duel', course: 1, difficulty: 2, laps, rival }, 2)
      const drive = expertDriver()
      while (!race.result && race.elapsed < 120) race.step(drive(race))
      assert.equal(race.result?.position, 1, name + ' × ' + laps)
    }
})

test('Neon Central R7 pursuit from last to first replays identically at 30, 60 and 120 Hz', () => {
  const start = () => new Race({ mode: 'race', course: 0, difficulty: 1, laps: 2 }, 0)
  const reference = start()
  const tape = new RaceTape(reference)
  const samples: { at: number; input: Input }[] = [{ at: 2900, input: { ...idleInput(), gas: 1, manualGas: true } }]
  const positions: number[] = []
  const practice = new Set<string>()
  assert.equal(reference.position, 6)
  reference.greenLight(Miss.None)
  while (!reference.result && reference.elapsed < 100) {
    // Timestamp each control change halfway through its first physics tick.
    const input = centralPursuitDriver(reference)
    samples.push({ at: 3000 + (reference.elapsed + STEP / 2) * 1000, input })
    reference.step(input)
    positions.push(reference.position)
    if (reference.practice) practice.add(reference.practice)
    tape.capture(reference)
  }
  assert.equal(reference.result?.position, 1)
  assert.equal(reference.hits, 0)
  assert.deepEqual(practice, new Set(['follow', 'hold', 'pull', 'boost', 'pass', 'passed']))
  const launch = reference.events.find(e => e.type === 'launch')
  const draft = reference.events.find(e => e.type === 'draft' && e.value >= 2)
  const exit = reference.events.find(e => e.type === 'exit')
  const pass = reference.lastPass
  assert.ok(launch && draft && exit && pass)
  assert.ok(launch.time < draft.time && draft.time < exit.time && exit.time < reference.player.lapTimes[0])
  assert.ok(pass.distance > reference.track.length && pass.driver > 0)
  assert.ok(!reference.events.some(e => e.type === 'miss'))
  assert.ok(tape.seek(launch.time + 0.1).player.skillBoost > 0)
  const following = tape.seek(draft.time + 0.1)
  assert.ok(following.draft > 0 && following.draftTarget === draft.driver)
  assert.ok(
    reference.events.some(e => e.type === 'turn' && e.time < exit.time && tape.seek(e.time).player.drift > 0.5)
  )
  assert.ok(tape.seek(exit.time + 0.1).player.skillBoost > 0)
  assert.equal(tape.seek(pass.time - 0.1).position, 2)
  assert.equal(tape.seek(pass.time + 0.1).position, 1)

  // Replay fixed inputs, without consulting the driver or the state of the car again.
  for (const hz of [30, 60, 120]) {
    const race = start()
    let next = 0,
      tick = 0
    const clock = new RaceClock(race, r => assert.equal(r.position, positions[tick++]))
    clock.resume(0)
    for (let frame = 1; !race.result && frame <= 103 * hz; frame++) {
      const now = (frame * 1000) / hz
      while (next < samples.length && samples[next].at <= now) {
        const { at, input } = samples[next++]
        clock.input(at, input)
      }
      clock.advance(now, 1)
    }
    assert.equal(tick, positions.length)
    assert.deepEqual(race.events, reference.events)
    assert.deepEqual(race.result, reference.result)
    assert.deepEqual(
      race.order.map(car => car.id),
      reference.order.map(car => car.id)
    )
  }
})
