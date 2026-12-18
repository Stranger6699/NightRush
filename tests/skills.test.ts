import test from 'node:test'
import assert from 'node:assert/strict'
import { steeringInput } from '../src/game/controls'
import { Race } from '../src/game/race'
import { RaceClock } from '../src/game/clock'
import { idleInput } from '../src/game/vehicle'

const trial = () => new Race({ mode: 'time', course: 1, difficulty: 1, laps: 1 }, 0)
const gas = { ...idleInput(), gas: 1 }

test('digital sensitivity changes a 100 ms tap, never full lock, release or the independent stick curve', () => {
  const angles = [60, 100, 140].map(steering => {
    const settings = { steering, stick: 100 }
    const r = trial()
    r.player.speed = 34
    const hold = (dir: number, ticks: number) => {
      for (let i = 0; i < ticks; i++) r.step({ ...gas, ...steeringInput(dir, 0, settings) })
      return r.player.steering
    }
    const angle = hold(1, 12)
    // Measure lock without running into a barrier.
    r.player.speed = 0
    for (let i = 0; i < 180; i++) r.step({ ...idleInput(), ...steeringInput(1, 0, settings) })
    assert.ok(r.player.steering > 0.999)
    assert.ok(hold(-1, 12) < 0)
    assert.ok(Math.abs(hold(0, 60)) < 0.001)
    assert.ok(Math.abs(steeringInput(0, 0.54, settings).steer - 0.5) < 1e-8)
    return angle
  })
  assert.ok(angles[0] < angles[1] && angles[1] < angles[2])
  assert.ok(Math.abs(angles[1] - (1 - Math.exp(-0.84))) < 1e-8)
  for (const stick of [60, 100, 140]) {
    const read = (axis: number) => steeringInput(0, axis, { steering: 60, stick }).steer
    assert.equal(read(1), 1)
    assert.equal(read(-1), -1)
    assert.equal(read(0.08), 0)
    assert.ok(Math.abs(read(0.54) - 0.5 ** (100 / stick)) < 1e-8)
  }
})

test('only the first manual press held through green earns one 0.60s launch at any draw rate', () => {
  function start(hz: number, presses: [number, boolean][], pause = false) {
    const r = trial()
    const clock = new RaceClock(r)
    clock.resume(0)
    clock.input(0, { ...gas, manualGas: false })
    for (const [ms, down] of presses) clock.input(ms, { ...gas, manualGas: down })
    for (let i = 1; i <= 3 * hz; i++) {
      if (pause && i === hz * 2) {
        clock.pause()
        clock.resume(((i - 1) * 1000) / hz)
        clock.input(2940, { ...gas, manualGas: true })
      }
      clock.advance((i * 1000) / hz, 1)
    }
    assert.equal(clock.countdown, 0)
    assert.equal(r.elapsed, 0)
    assert.ok(r.player.skillBoost === 0 || r.player.skillBoost === 0.6)
    const wins = r.events.filter(e => e.type === 'launch').length
    for (let i = 3 * hz + 1; i <= 4 * hz; i++) clock.advance((i * 1000) / hz, 1)
    assert.equal(r.elapsed, 1)
    assert.equal(r.player.skillBoost, 0)
    return { wins, speed: r.player.speed, nitro: r.player.nitro }
  }
  const regular = start(60, [])
  assert.equal(regular.wins, 0)
  for (const hz of [30, 60, 120]) {
    const clean = start(hz, [
      [2800, true],
      [2990, true],
    ])
    assert.equal(clean.wins, 1)
    assert.ok(clean.speed > regular.speed + 4)
    assert.ok(clean.nitro >= 65)
    assert.deepEqual(clean, start(60, [[2999, true]]))
    assert.deepEqual(
      regular,
      start(hz, [
        [2799, true],
        [2910, false],
        [2920, true],
      ])
    )
    assert.deepEqual(
      regular,
      start(hz, [
        [2850, true],
        [2861, false],
        [2865, true],
      ])
    )
    assert.deepEqual(regular, start(hz, [[100, true]], true))
    assert.deepEqual(regular, start(hz, [[3001, true]]))
  }
})

test('the last countdown tone and prompt coincide with the opening of the launch window', () => {
  const lights: number[] = []
  const c = new RaceClock(trial(), undefined, n => lights.push(n))
  c.resume(0)
  for (let i = 1; i <= 27; i++) c.advance(i * 100, 1)
  assert.equal(c.signal, 'wait')
  c.advance(2800, 1)
  assert.equal(c.signal, 'press')
  c.input(2810, gas)
  c.advance(2850, 1)
  assert.equal(c.signal, 'held')
  c.input(2870, idleInput())
  c.advance(2900, 1)
  assert.equal(c.signal, 'normal')
  c.advance(3000, 1)
  assert.deepEqual(lights, [2, 1, 0.2, 0])
  assert.equal(c.race.player.skillBoost, 0)
})

function slide(ticks = 124) {
  const r = trial()
  r.player.place(0, -6)
  r.player.speed = 24
  for (let i = 0; i < ticks; i++) r.step({ ...gas, steer: 0.42, handbrake: true })
  return r
}
test('one clean countersteered release earns a free boost, taps, late corrections and interruptions do not', () => {
  const valid = slide()
  assert.ok(valid.driftTime >= 0.6)
  const release = (r: Race, steer = -1) => {
    for (let i = 0; i < 49; i++) r.step({ ...gas, steer })
    return r.events.filter(e => e.type === 'exit').length
  }
  assert.equal(release(valid), 1)
  assert.ok(valid.player.skillBoost > 0 && valid.player.powered)
  const nitro = valid.player.nitro
  const speed = valid.player.speed
  valid.step({ ...gas, nitro: true })
  assert.ok(valid.player.nitro >= nitro && valid.player.speed > speed)
  valid.step({ ...gas, brake: 0.4, nitro: true })
  assert.ok(!valid.player.powered)
  assert.equal(release(valid), 1)
  assert.equal(release(slide(119)), 0)
  assert.equal(release(slide(11)), 0)
  assert.equal(release(slide(), 0), 0)
  for (const cancel of ['pause', 'reset', 'impact', 'reverse', 'brake']) {
    const r = slide()
    if (cancel === 'pause') r.interruptSkills()
    if (cancel === 'reset') r.resetCar()
    if (cancel === 'impact') r.player.impact(0.8, -1, () => {})
    if (cancel === 'reverse') r.player.heading += Math.PI
    if (cancel === 'brake') r.step({ ...gas, brake: 1 })
    assert.equal(release(r), 0, cancel)
  }
})

test('wake, actual charge and the entry chime have separate lifetimes and the pad reports net fuel', () => {
  const race = new Race({ mode: 'race', course: 0, laps: 2, difficulty: 1 }, 0)
  const p = race.player
  race.rivals.forEach((v, i) => v.place(150 + i * 10))
  const lead = race.rivals[0]
  let chimes = 0,
    gained = 0
  race.onEvent = (name, value) => {
    if (name === 'draft') chimes++
    if (name === 'pad') gained = value!
  }
  function lineUp(gap = 13) {
    lead.place(p.s + gap, gap > 4 ? 0 : 4)
    lead.speed = p.speed = 35
  }
  lineUp()
  p.nitro = 100
  race.step(gas)
  assert.ok(race.wake > 0 && !race.draft && !chimes)
  p.nitro = 40
  race.step({ ...gas, nitro: true })
  assert.ok(!race.draft && !chimes)
  p.padBoost = 0.6
  race.step(gas)
  assert.ok(!race.draft && !chimes)
  p.padBoost = 0
  for (let i = 0; i < 24; i++) race.step(gas)
  assert.ok(race.draft > 0)
  assert.equal(chimes, 1)
  const charge = race.events.find(e => e.type === 'draft')!
  assert.equal(charge.driver, lead.id)
  assert.ok(charge.value > 0)
  lineUp(0)
  race.step(gas)
  assert.equal(race.draft, 0)
  assert.equal(race.wake, 0)
  lineUp()
  race.step(gas)
  assert.equal(chimes, 2)
  assert.equal(race.events.filter(e => e.type === 'draft').length, 1)
  // A car rolling away beyond the finish still has a pose for playback,
  // but no longer displays a wake and must not transfer charge.
  lead.finish = race.elapsed
  race.step(gas)
  assert.equal(race.wake, 0)
  assert.equal(race.draft, 0)
  assert.equal(race.draftTarget, 0)
  p.nitro = 92
  p.place(race.track.pads[0].s)
  p.boostPads((name, value) => race.onEvent(name, value))
  assert.equal(gained, 8)
  assert.equal(p.nitro, 100)
})

test('a corner keeps one direction and severity on approach even during a drift, but never calls beyond the finish', () => {
  const r = new Race({ mode: 'drift', course: 2, difficulty: 1, laps: 1 }, 2)
  let calls = 0
  r.onEvent = name => {
    if (name === 'turn') calls++
  }
  r.player.speed = 54
  r.step(gas)
  const first = r.turn!
  const initialDistance = first.distance
  assert.ok(first && first.k < 0)
  r.player.drift = 1
  r.player.slip = 0.31
  for (let i = 0; i < 36; i++) r.step(gas)
  assert.equal(r.turn?.k, first.k)
  assert.ok(r.turn!.distance < initialDistance)
  assert.equal(calls, 1)
  assert.ok(r.track.turns.some(t => t.grade === 3))
  r.player.place(r.track.length - 0.9)
  r.step(gas)
  assert.equal(r.turn, undefined)
})

test('time trials report per-sector losses to the pre-race ghost and point to the start of the worst split', () => {
  const first = trial()
  for (const s of [0.334, 0.667, 1.001]) {
    for (let i = 0; i < 60; i++) first.step(idleInput())
    first.player.place(s * first.track.length)
    first.step(idleInput())
  }
  assert.ok(first.result?.ghost)
  assert.ok(first.sectorReport.every(s => s.delta === undefined))
  const second = new Race(first.setup, 0, first.result.ghost)
  for (const [i, s] of [0.334, 0.667, 1.001].entries()) {
    for (let j = 0; j < [30, 100, 75][i]; j++) second.step(idleInput())
    second.player.place(s * second.track.length)
    second.step(idleInput())
  }
  const times = second.sectorReport
  assert.equal(times.length, 3)
  assert.ok(Math.abs(times[0].delta! + 0.25) < 1e-6)
  assert.ok(Math.abs(times[1].delta! - 1 / 3) < 1e-6)
  assert.ok(Math.abs(times[2].delta! - 0.125) < 1e-6)
  assert.ok(times[1].worst && !times[2].worst)
  assert.equal(times[1].start, second.sectors[0])
  const hidden = new Race(first.setup, 0, first.result.ghost, { showGhost: false })
  hidden.step(idleInput())
  assert.equal(hidden.ghostActive, false)
  assert.equal(hidden.ghost, undefined)
  hidden.sectors.push(...second.sectors)
  assert.deepEqual(hidden.sectorReport, times)
})
