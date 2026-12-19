import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, dreamSetup, rankedModes } from '../src/game/catalog'
import { RaceClock } from '../src/game/clock'
import {
  dreamGaps,
  dreamMetres,
  dreamRescueSeconds,
  dreamRoll,
  dreamSide,
  dreamTurn,
  sweepDreamGap,
} from '../src/game/dream'
import { FinishDrive } from '../src/game/finish'
import { Race, STEP } from '../src/game/race'
import { RaceTape } from '../src/game/replay'
import { idleInput } from '../src/game/vehicle'
import { testDriver } from './driver'

function near(a: number, b: number, tolerance = 1e-8) {
  assert.ok(Math.abs(a - b) <= tolerance, `${a} differs from ${b}`)
}

function place(lap: number, metres: number, offset = 0, speed = 0) {
  const r = new Race(dreamSetup(), 0)
  r.lap = lap
  r.player.place((lap - 1) * r.track.length + metres, offset)
  r.player.speed = speed
  return r
}

// Full runs steer and press buttons only, including both rescue approaches.
function drive(r: Race, left: boolean, fall: boolean, tape?: RaceTape) {
  while (!r.result && r.elapsed < 180) {
    const s = dreamMetres(r)
    const gap = r.lap === 3 && dreamGaps.find(g => s >= g.warning && s < g.end + 30)
    let lane = 0
    if (gap) {
      if (fall && r.dream!.rescues < gap.id) lane = gap.id === 1 ? -6 : 0
      else lane = gap.id === 2 && left ? -5.5 : 6
    }
    r.step(testDriver(r, false, true, lane))
    tape?.capture(r)
  }
  assert.ok(r.result)
  return r.result
}

test('the dream fixes Neon Central, three laps and one car without changing the supplied setup', () => {
  const setup = { ...dreamSetup(2), course: 3, laps: 1, rival: 2 }
  const r = new Race(setup, 1, { model: 2, time: 1, samples: Array(10).fill(0) })
  assert.deepEqual(r.setup, dreamSetup(2))
  assert.equal(setup.course, 3)
  assert.equal(setup.laps, 1)
  assert.equal(r.track.index, 0)
  assert.equal(r.laps, 3)
  near(r.length, 8270.13, 0.01)
  assert.equal(r.all.length, 1)
  assert.equal(r.player.model, 1)
  assert.equal(r.ghost, undefined)
  assert.equal(r.previous, undefined)
  assert.equal(r.dream?.awake, false)
  assert.deepEqual(
    rankedModes.map(m => m.id),
    ['race', 'time', 'drift', 'elimination', 'duel']
  )
})

test('each surface change has at least 220 m of warning and depends only on local distance', () => {
  const degrees = (lap: number, s: number) => (dreamRoll(lap, s) * 180) / Math.PI
  for (const [lap, start, end, from, to] of [
    [2, 450, 650, 0, 90],
    [2, 1950, 2160, 90, 0],
    [3, 450, 650, 0, 90],
    [3, 1370, 1640, 90, 180],
    [3, 1950, 2160, 180, 90],
    [3, 2510, 2720, 90, 0],
  ]) {
    assert.deepEqual(dreamTurn(lap, start - 220), { start, end, from, to })
    assert.deepEqual(dreamTurn(lap, end - 1), { start, end, from, to })
    near(degrees(lap, start), from)
    near(degrees(lap, end), to)
    near(degrees(lap, (start + end) / 2), (from + to) / 2)
    near(degrees(lap, start + 0.1), from, 0.001)
    near(degrees(lap, end - 0.1), to, 0.001)
  }
  for (let s = 0; s <= 2757; s++) {
    assert.equal(degrees(1, s), 0)
    assert.equal(dreamTurn(1, s), undefined)
    if (s >= 2720) assert.equal(degrees(3, s), 0)
  }
  const stopped = place(3, 1505)
  for (let i = 0; i < 300; i++) stopped.step(idleInput())
  near(degrees(3, dreamMetres(stopped)), 135)
})

test('R7 repeats the exact 320–800 m line and boost-pad hit under wall rotation', () => {
  const a = place(1, 320, -4.9, 60)
  const b = place(2, 320, -4.9, 60)
  a.player.nitro = b.player.nitro = 20
  while (dreamMetres(a) < 800 && a.elapsed < 20) {
    const input = testDriver(a, false, true, -4.9)
    a.step(input)
    b.step(input)
    near(dreamMetres(a), dreamMetres(b))
    for (const key of ['offset', 'speed', 'heading', 'nitro', 'padBoost'] as const) {
      near(a.player[key], b.player[key])
    }
  }
  assert.ok(dreamMetres(a) >= 800)
  for (const r of [a, b]) {
    const pads = r.events.filter(e => e.type === 'pad')
    assert.equal(pads.length, 1)
    assert.equal(pads[0].value, 24)
    near(pads[0].distance % r.track.length, 697.45, 5.6)
  }
  assert.equal(a.events.filter(e => e.type === 'dreamWall').length, 0)
  assert.equal(b.events.filter(e => e.type === 'dreamWall').length, 1)
})

test('both ends of each gap include the exact safe boundary and reject a centimetre inside', () => {
  for (const g of dreamGaps) {
    for (const s of [g.start, (g.start + g.end) / 2, g.end]) {
      for (const x of [1.5, 1.49, -3, -2.99, -3.01]) {
        const expected = x >= 1.5 ? 'right' : g.id === 2 && x <= -3 ? 'left' : null
        assert.equal(dreamSide(g, x), expected)
        const r = place(3, s, x)
        r.step(idleInput())
        assert.equal(r.dream!.rescues, expected ? 0 : 1)
      }
    }
    assert.equal(sweepDreamGap(g, g.start - 0.6, 0, g.start - 0.01, 0), undefined)
    assert.equal(sweepDreamGap(g, g.start - 1, 1, g.start + 1, 2), 'right')
    assert.equal(sweepDreamGap(g, g.end - 1, 2, g.end + 1, 1), 'right')
    assert.equal(sweepDreamGap(g, g.end + 1, 0, g.end - 1, 2), 'fall')
    assert.equal(sweepDreamGap(g, g.start, 1, g.start + 0.4, 2), 'fall')
  }
  const centre = dreamGaps[1]
  assert.equal(sweepDreamGap(centre, 2357, -5, 2357, 5), 'fall')
  assert.equal(sweepDreamGap(centre, 2392, 5, 2319, -5), 'fall')
  assert.equal(sweepDreamGap(centre, 2392, -3, 2319, -3), 'left')
})

test('a fall dominates a pad, preserves fuel and freezes controls for exactly 72 timed ticks', () => {
  for (const [gap, pad, offset] of [
    [dreamGaps[0], 697.45, -4.945],
    [dreamGaps[1], 2357, -2.99],
  ] as const) {
    const r = place(3, pad, offset, 30)
    const p = r.player
    const input = { ...idleInput(), gas: 1, nitro: true, steer: 1 }
    p.nitro = 41
    p.drift = 0.75
    r.chain = 150
    r.combo = 2
    r.step(input)
    assert.equal(r.dream!.rescueRemaining, 0.6)
    assert.equal(r.chain, 0)
    assert.equal(r.combo, 1)
    assert.equal(r.pads, 0)
    assert.equal(p.powered, false)
    assert.equal(p.nitro, 41)
    const fall = r.elapsed
    const at = p.s
    for (let i = 1; i <= 71; i++) {
      r.resetCar()
      r.step(input)
      assert.equal(p.s, at)
      assert.equal(p.nitro, 41)
      assert.equal(p.throttle, 0)
      near(r.dream!.rescueRemaining, 0.6 - i * STEP)
    }
    r.step(input)
    near(r.elapsed - fall, dreamRescueSeconds)
    near(r.timeInLap, r.elapsed)
    assert.equal(r.lap, 3)
    assert.equal(r.dream!.rescueRemaining, 0)
    assert.equal(r.dream!.lastRescueAt, r.elapsed)
    assert.equal(r.dream!.rescues, 1)
    assert.equal(r.dream!.resets, 1)
    near(dreamMetres(r), gap.respawn)
    assert.equal(p.offset, 4)
    near(p.heading, r.track.at(p.s).yaw)
    assert.equal(p.kmh, 60)
    assert.equal(p.nitro, 41)
    assert.equal(p.powered, false)
    assert.equal(r.events.at(-1)?.type, 'dreamReset')
    assert.equal(r.events.at(-1)?.value, gap.id)
    r.step(input)
    assert.equal(p.throttle, 1)
    assert.ok(p.s > 2 * r.track.length + gap.respawn)
  }
})

test('a rescued driver cannot collect the left pad twice, even after manual reset', () => {
  const r = place(3, 2357, -4, 34)
  const p = r.player
  p.nitro = 15
  r.step(idleInput())
  assert.equal(r.pads, 1)
  assert.equal(p.padBoost, 1.2)
  const fuel = p.nitro
  const claimed = p.lastPad
  r.resetCar()
  assert.equal(r.events.at(-1)?.value, -2)
  for (let i = 0; i < 72; i++) r.step(idleInput())
  near(dreamMetres(r), 2220)
  assert.equal(p.nitro, fuel)
  assert.equal(p.padBoost, 0)
  while (dreamMetres(r) < 2395 && r.elapsed < 20) r.step(testDriver(r, false, true, -5.5))
  assert.equal(r.dream!.routes[1], 'left')
  assert.equal(r.pads, 1)
  assert.equal(p.lastPad, claimed)
  assert.equal(r.dream!.rescues, 1)
})

test('reversing back into a gap still falls, then the reverse guard restarts from the rescue point', () => {
  for (const g of dreamGaps) {
    const r = place(3, g.end + 50)
    const p = r.player
    r.step(idleInput())
    p.place(2 * r.track.length + g.end + 0.03)
    p.speed = -10
    r.step({ ...idleInput(), brake: 1 })
    assert.equal(r.dream!.rescues, 1)
    for (let i = 0; i < 73; i++) r.step(idleInput())
    near(dreamMetres(r), g.respawn, 0.3)
    assert.equal(r.dream!.resets, 1)
    const reset = place(3, g.end + 50)
    reset.step(idleInput())
    reset.player.place(2 * reset.track.length + g.start - 1)
    reset.resetCar()
    near(dreamMetres(reset), g.end - 50)
    assert.equal(reset.player.offset, 4)
    assert.equal(reset.dream!.resets, 1)
    assert.equal(reset.dream!.rescues, 0)
    reset.step(idleInput())
    assert.equal(reset.dream!.rescues, 0)
  }
})

test('backing over a completed lap never rewinds the stage, including after a reset', () => {
  const start = place(1, 0.03, 0, -9)
  start.step({ ...idleInput(), brake: 1 })
  assert.equal(start.lap, 1)
  assert.equal(dreamMetres(start), 0)
  for (const lap of [2, 3]) {
    const r = place(lap - 1, start.track.length - 0.05, 0, 40)
    r.step(idleInput())
    assert.equal(r.lap, lap)
    const lapTimes = [...r.player.lapTimes]
    const splits = [...r.sectors]
    r.player.speed = -12
    for (let i = 0; i < 10; i++) r.step({ ...idleInput(), brake: 1 })
    assert.equal(dreamMetres(r), 0)
    r.resetCar()
    for (let i = 0; i < 120; i++) r.step({ ...idleInput(), gas: 1 })
    assert.equal(r.lap, lap)
    assert.deepEqual(r.player.lapTimes, lapTimes)
    assert.deepEqual(r.sectors, splits)
  }
})

test('the race clock stops during pause and resumes the same rescue across render rates', () => {
  for (const fps of [30, 60, 120]) {
    const r = place(3, 700, -5, 42)
    const clock = new RaceClock(r)
    clock.resume(0)
    for (let i = 1; i <= 3 * fps; i++) clock.advance((1000 * i) / fps, 1)
    assert.equal(r.elapsed, 0)
    clock.advance(3100, 1)
    const remaining = r.dream!.rescueRemaining
    near(remaining, 0.5 + STEP)
    clock.pause()
    clock.advance(15000, 1)
    assert.equal(r.dream!.rescueRemaining, remaining)
    clock.resume(15000)
    for (let i = 1; i <= fps; i++) clock.advance(15000 + (1000 * i) / fps, 1)
    near(r.elapsed, 1.1)
    assert.equal(r.dream!.rescueRemaining, 0)
    assert.equal(r.dream!.rescues, 1)
    near(r.events.find(e => e.type === 'dreamReset')!.time, STEP + 0.6)
  }
})

test('a manual reset marker seeks to the first new pose and leaves the rescue fade untouched', () => {
  const r = place(1, 100, 4)
  const tape = new RaceTape(r)
  for (let i = 0; i < 7; i++) {
    r.step(idleInput())
    tape.capture(r)
  }
  r.resetCar()
  r.step(idleInput())
  tape.capture(r)
  const event = r.events.find(e => e.type === 'dreamReset')!
  near(tape.seek(event.time - STEP / 2).player.offset, 4, 0.001)
  const view = tape.seek(event.time)
  near(view.player.offset, 0, 0.001)
  assert.equal(view.dream!.resets, 1)
  assert.equal(view.dream!.rescues, 0)
  assert.equal(view.dream!.lastRescueAt, -Infinity)
})

test('all three cars finish clean and after both rescues with nine splits and a single radio ending', () => {
  for (const model of cars.keys()) {
    for (const fall of [false, true]) {
      const r = new Race(dreamSetup(), model)
      const audio: number[] = []
      let finished = 0
      r.onEvent = (name, value) => {
        if (name === 'dreamRadio') audio.push(value!)
        if (name === 'finish') finished++
      }
      const result = drive(r, fall, fall)
      assert.equal(result.model, model)
      assert.equal(result.medal, 0)
      assert.equal(result.total, result.value)
      assert.equal(result.ghost, undefined)
      assert.equal(result.lapTimes.length, 3)
      assert.equal(result.dream!.rescues, fall ? 2 : 0)
      assert.equal(result.dream!.resets, result.dream!.rescues)
      assert.deepEqual(result.dream!.routes, ['right', fall ? 'left' : 'right'])
      assert.deepEqual(audio, [1, 2, 3, 4])
      assert.equal(r.sectors.length, 9)
      assert.ok(r.sectors.every((s, i) => s > (r.sectors[i - 1] ?? 0)))
      for (let i = 0; i < 3; i++) near(result.lapTimes[i], r.sectors[i * 3 + 2] - (r.sectors[i * 3 - 1] ?? 0))
      near(result.total, r.sectors[8])
      const values = (type: string) => r.events.filter(e => e.type === type).map(e => e.value)
      assert.deepEqual(values('sector'), [1, 2, 3, 4, 5, 6, 7, 8, 9])
      assert.deepEqual(values('dreamGap'), [1, 2])
      assert.deepEqual(values('dreamRoute'), [1, fall ? -2 : 2])
      assert.deepEqual(values('dreamFall'), fall ? [1, 2] : [])
      assert.deepEqual(values('dreamReset'), fall ? [1, 2] : [])
      assert.equal(values('dreamWall').length, 1)
      assert.equal(r.events.find(e => e.type === 'dreamWake')!.time, result.total)
      assert.ok(r.events.every(e => e.time <= result.total))
      r.step(idleInput())
      r.resetCar()
      assert.equal(finished, 1)
      assert.equal(r.elapsed, result.total)
    }
  }
})

test('seeking cuts both rescue jumps and restores the stage and route without touching the live race', () => {
  const r = new Race(dreamSetup(), 0)
  const tape = new RaceTape(r)
  drive(r, true, true, tape)
  const result = structuredClone(r.result!)
  const events = structuredClone(r.events)
  const driveOut = new FinishDrive(r)
  for (const g of dreamGaps) {
    const fall = events.find(e => e.type === 'dreamFall' && e.value === g.id)!
    const reset = events.find(e => e.type === 'dreamReset' && e.value === g.id)!
    const route = events.find(e => e.type === 'dreamRoute' && Math.abs(e.value) === g.id)!
    near(reset.time - fall.time, 0.6)
    assert.equal(tape.seek(fall.time - STEP).dream!.rescues, g.id - 1)
    near(tape.seek(fall.time + 0.25).dream!.rescueRemaining, 0.35)
    const before = tape.seek(reset.time - STEP / 2)
    assert.equal(before.lap, 3)
    near(before.player.s, fall.distance, 0.001)
    assert.equal(before.dream!.routes[g.id - 1], null)
    const landed = tape.seek(reset.time)
    near(dreamMetres(landed), g.respawn, 0.001)
    assert.equal(landed.player.kmh, 60)
    assert.equal(landed.dream!.rescueRemaining, 0)
    assert.equal(landed.dream!.lastRescueAt, reset.time)
    near(tape.seek(reset.time + 0.1).dream!.lastRescueAt, reset.time)
    assert.equal(tape.seek(route.time).dream!.routes[g.id - 1], g.id === 1 ? 'right' : 'left')
  }
  for (const i of [1, 0, 1]) {
    const at = r.sectors[i * 3 + 2]
    assert.equal(tape.seek(at - 0.0001).lap, i + 1)
    assert.equal(tape.seek(at).lap, i + 2)
  }
  assert.equal(tape.seek(tape.end - 0.0001).dream!.awake, false)
  const end = tape.seek(tape.end)
  assert.equal(end.dream!.awake, true)
  assert.equal(end.result, undefined)
  assert.deepEqual(end.dream!.result(), result.dream)
  end.dream!.routes[0] = null
  assert.deepEqual(tape.seek(tape.end).dream!.result(), result.dream)
  const start = tape.seek(0)
  assert.equal(start.lap, 1)
  assert.deepEqual(start.dream!.routes, [null, null])
  assert.equal(start.dream!.rescues, 0)
  assert.equal(start.dream!.lastRescueAt, -Infinity)
  assert.equal(start.dream!.awake, false)
  assert.equal(start.events.length, 0)
  driveOut.advance(3)
  assert.equal(driveOut.view.dream!.awake, true)
  assert.deepEqual(driveOut.view.dream!.result(), result.dream)
  assert.ok(driveOut.view.player.s > r.length)
  assert.deepEqual(r.result, result)
  assert.deepEqual(r.events, events)
  assert.equal(tape.end, result.total)
})
