import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, standardCourses, dreamSetup, grids, opponents, rankedModes } from '../src/game/catalog'
import { RaceClock } from '../src/game/clock'
import {
  dreamLayout,
  dreamMetres,
  dreamRescueSeconds,
  dreamRoll,
  dreamSide,
  dreamTurn,
  sweepDreamGap,
} from '../src/game/dream'
import { FinishDrive } from '../src/game/finish'
import { bestFor, defaultProfile, finishEvent, loadProfile, profileKey, saveProfile } from '../src/game/profile'
import { Race, STEP } from '../src/game/race'
import { RaceTape } from '../src/game/replay'
import { trackFor } from '../src/game/track'
import { idleInput } from '../src/game/vehicle'
import { dreamDriver, testDriver } from './driver'

const central = dreamLayout(trackFor(0, true))
const dreamGaps = central.gaps

function near(a: number, b: number, tolerance = 1e-8) {
  assert.ok(Math.abs(a - b) <= tolerance, `${a} differs from ${b}`)
}

function place(lap: number, metres: number, offset = 0, speed = 0, course = 0) {
  const r = new Race(dreamSetup(1, course), 0)
  r.lap = lap
  r.player.place((lap - 1) * r.track.length + metres, offset)
  r.player.speed = speed
  return r
}

// Full runs steer and press buttons only, including both rescue approaches.
function drive(r: Race, left: boolean, fall: boolean, tape?: RaceTape) {
  const input = dreamDriver({ left, falls: fall })
  while (!r.result && r.elapsed < r.length / 40) {
    r.step(input(r))
    tape?.capture(r)
  }
  assert.ok(r.result)
  return r.result
}

test('dream uses the Circuit grid for three laps and leaves ordinary tracks untouched', () => {
  for (const course of standardCourses.keys()) {
    const normal = trackFor(course)
    const original = structuredClone(normal.pads)
    const setup = { ...dreamSetup(2), course, laps: 1, rival: 2 }
    const r = new Race(setup, 1, { model: 2, time: 1, samples: Array(10).fill(0) })
    assert.deepEqual(r.setup, { mode: 'dream', course, difficulty: 2, laps: 3 })
    assert.equal(setup.course, course)
    assert.equal(setup.laps, 1)
    assert.equal(r.track.index, course)
    assert.equal(r.laps, 3)
    near(r.length, normal.length * 3)
    assert.equal(r.all.length, 6)
    assert.equal(r.position, 6)
    assert.deepEqual(
      r.order.map(v => v.id),
      [...grids[course], 0]
    )
    assert.deepEqual(
      r.rivals.map(({ name, model }) => ({ name, model })),
      opponents.map(({ name, model }) => ({ name, model }))
    )
    const circuit = new Race({ ...r.setup, mode: 'race' }, 1)
    const grid = (race: Race) => race.all.map(v => [v.id, v.gridSlot, v.s, v.offset])
    assert.deepEqual(grid(r), grid(circuit))
    assert.deepEqual(
      grid(new RaceTape(r).view),
      grid(circuit).map(([id, slot, s, x]) => [id, slot, Math.fround(s), Math.fround(x)])
    )
    assert.equal(r.player.model, 1)
    assert.equal(r.ghost, undefined)
    assert.equal(r.previous, undefined)
    assert.equal(r.dream?.awake, false)
    assert.equal(new RaceTape(r).view.track, r.track)
    assert.equal(new FinishDrive(r).view.track, r.track)
    assert.deepEqual(trackFor(course).pads, original)
    assert.deepEqual(
      normal.pads,
      standardCourses[course].pads.map(([s, o]) => ({ s: s * normal.length, offset: o * normal.half }))
    )
  }
  near(new Race(dreamSetup(), 0).length, 8270.13, 0.01)
  assert.equal(dreamSetup(1, 99).course, 0)
  const invalid = new Race({ ...dreamSetup(), course: 99, difficulty: 4 }, 0)
  invalid.step(idleInput())
  assert.deepEqual(invalid.setup, dreamSetup())
  assert.equal(invalid.rivals.length, 5)
  assert.deepEqual(
    rankedModes.map(m => m.id),
    ['race', 'time', 'drift', 'elimination', 'duel']
  )
})

test('all Dream tracks and difficulties keep the home car and force three laps even in stale saves', () => {
  for (const course of standardCourses.keys()) {
    for (const difficulty of [0, 1, 2]) {
      for (const laps of [0, 1, 2, 4, 99]) {
        const car = (course + difficulty) % cars.length
        const event = { ...dreamSetup(difficulty, course), laps }
        const data = JSON.stringify({ car, event })
        const profile = loadProfile(false, {
          getItem: key => (key === profileKey ? data : null),
          setItem: () => assert.fail('loading must not write back'),
        })
        assert.equal(profile.car, car)
        assert.deepEqual(profile.event, { mode: 'dream', course, difficulty, laps: 3 })
        const race = new Race(event, profile.car)
        assert.equal(race.laps, 3)
        assert.equal(race.setup.laps, 3)
        assert.equal(race.player.model, car)
        assert.equal(race.length, 3 * race.track.length)
      }
    }
  }
})

test('the original Neon Central rolls still follow its six authored transitions', () => {
  const degrees = (lap: number, s: number) => (dreamRoll(lap, s, central) * 180) / Math.PI
  for (const [lap, start, end, from, to] of [
    [2, 450, 650, 0, 90],
    [2, 1950, 2160, 90, 0],
    [3, 450, 650, 0, 90],
    [3, 1370, 1640, 90, 180],
    [3, 1950, 2160, 180, 90],
    [3, 2510, 2720, 90, 0],
  ]) {
    assert.deepEqual(dreamTurn(lap, start - 220, central), { start, end, from, to })
    assert.deepEqual(dreamTurn(lap, end - 1, central), { start, end, from, to })
    near(degrees(lap, start), from)
    near(degrees(lap, end), to)
    near(degrees(lap, (start + end) / 2), (from + to) / 2)
    near(degrees(lap, start + 0.1), from, 0.001)
    near(degrees(lap, end - 0.1), to, 0.001)
  }
  for (let s = 0; s <= 2757; s++) {
    assert.equal(degrees(1, s), 0)
    assert.equal(dreamTurn(1, s, central), undefined)
    if (s >= 2720) assert.equal(degrees(3, s), 0)
  }
  const stopped = place(3, 1505)
  for (let i = 0; i < 300; i++) stopped.step(idleInput())
  near(degrees(3, dreamMetres(stopped)), 135)
})

test('all routes leave room for warnings, the two left pads and a safe rescue approach', () => {
  for (const course of standardCourses.keys()) {
    const track = trackFor(course, true)
    const layout = dreamLayout(track)
    const { wall, ceiling, descent, home, signPad, splitPad, gaps, radio } = layout
    assert.ok(home.end < track.length - 30)
    assert.ok(wall.end < gaps[0].start && gaps[0].end < ceiling.start)
    assert.ok(descent.end < gaps[1].start && gaps[1].end < home.start)
    assert.ok(gaps[0].warning < radio && radio < gaps[0].start)
    for (const lap of [2, 3]) {
      for (const turn of layout.surfaces[lap - 1]) {
        assert.equal(dreamTurn(lap, turn.start - 220, layout), turn)
        assert.ok(turn.end - turn.start >= 200)
        near(dreamRoll(lap, turn.start, layout), (turn.from * Math.PI) / 180)
        near(dreamRoll(lap, turn.end, layout), (turn.to * Math.PI) / 180)
      }
      near(dreamRoll(lap, track.length, layout), 0)
    }
    for (const gap of gaps) {
      const pad = track.pads[gap.id === 1 ? signPad : splitPad]
      assert.ok(gap.start - gap.warning >= 330)
      assert.ok(gap.start - gap.respawn >= 100 && gap.respawn > gap.warning)
      assert.ok(pad.s - 5.6 > gap.start && pad.s + 5.6 < gap.end)
      assert.ok(pad.offset <= -3 && pad.offset > -track.half + 1.1)
      assert.equal(track.inTunnel(pad.s), false)
      for (const lap of [1, 2, 3]) {
        const race = place(lap, pad.s, pad.offset, 30, course)
        race.player.nitro = 20
        race.step(idleInput())
        const falls = lap === 3 && gap.id === 1
        assert.equal(race.pads, falls ? 0 : 1)
        assert.equal(race.dream!.rescues, falls ? 1 : 0)
      }
      const r = place(3, pad.s, 0, 30, course)
      r.step(idleInput())
      assert.equal(r.dream!.rescues, 1)
      for (let i = 0; i < 72; i++) r.step(idleInput())
      near(dreamMetres(r), gap.respawn)
      assert.equal(dreamSide(gap, r.player.offset), 'right')
      assert.equal(r.player.kmh, 60)
    }
  }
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

test('the field can pass and finish during a player rescue without moving or charging the player', () => {
  const r = place(3, 700, -4, 55)
  const p = r.player
  const [chaser, leader] = r.rivals
  chaser.place(p.s - 15, 5)
  leader.place(r.length - 10, 4)
  leader.lapTimes.push(0, 0)
  chaser.speed = leader.speed = 60
  const chaseStart = chaser.s
  const initialFuel = p.nitro
  r.step(idleInput())
  assert.equal(r.position, 2)
  assert.ok(chaser.s > chaseStart)
  const held = p.s
  for (let i = 0; i < 60; i++) r.step(idleInput())
  assert.ok(chaser.s > p.s)
  assert.equal(r.position, 3)
  assert.equal(r.order[2], p)
  assert.ok(leader.finish > 0 && leader.finish < r.elapsed)
  assert.equal(p.s, held)
  assert.equal(p.nitro, initialFuel)
  assert.equal(r.draft, 0)
  assert.equal(r.result, undefined)
  assert.equal(
    r.events.some(e => e.type === 'pass'),
    false
  )
})

test('a shove over the edge can drop either car, but a car one lap away cannot cause a contact', () => {
  for (const inside of [0, 1]) {
    const r = place(3, 700, inside ? 2.6 : 1.7)
    const rival = r.rivals[0]
    rival.place(r.player.s, inside ? 1.7 : 2.6)
    r.step(idleInput())
    assert.equal(r.all[inside].rescueRemaining, dreamRescueSeconds)
    assert.equal(r.all[1 - inside].rescueRemaining, 0)
    assert.equal(r.dream!.rescues, inside ? 0 : 1)
  }
  const r = place(3, 700, 1.7)
  r.rivals[0].place(r.player.s - r.track.length, 2.6)
  r.step(idleInput())
  near(r.player.offset, 1.7)
  assert.equal(r.dream!.rescues, 0)
  assert.equal(r.wake, 0)
})

test('dream drivers can draft across the lap line, charge nitro and race for a photo finish', () => {
  const r = place(2, -7, 0, 35)
  const p = r.player,
    rival = r.rivals[0]
  p.nitro = 35
  rival.place(p.s + 13)
  rival.speed = p.speed
  for (let i = 0; i < 48; i++) r.step({ ...idleInput(), gas: 1 })
  assert.equal(r.draftTarget, rival.id)
  assert.ok(r.draft > 0.8 && r.lastDraft!.value > 3 && p.nitro > 38)
  for (const win of [false, true]) {
    const race = place(3, r.track.length - (win ? 0.06 : 0.44), -3, 72)
    const other = race.rivals[0]
    other.lapTimes.push(0, 0)
    other.place(race.length - (win ? 0.44 : 0.06), 3)
    other.speed = 72
    const tape = new RaceTape(race)
    race.step(idleInput())
    tape.capture(race)
    assert.equal(race.result?.position, win ? 1 : 2)
    assert.equal(race.player.finish < other.finish, win)
    assert.equal(tape.seek(tape.end).position, race.result!.position)
    assert.equal(race.order[0].id, win ? 0 : other.id)
  }
})

test('a six-car dream win persists the setup but cannot award XP, records or a ghost', () => {
  const r = place(3, trackFor(0).length - 0.2, 0, 50)
  r.step(idleInput())
  assert.equal(r.result?.position, 1)
  const data = new Map<string, string>()
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
  }
  const profile = defaultProfile()
  profile.event = dreamSetup(2, 3)
  profile.records['0-race-1-3'] = { time: 118, value: 2, car: 1, medal: 2, date: 100 }
  assert.ok(saveProfile(profile, storage))
  const before = structuredClone(profile)
  const keys = new Map(data)
  const rewards = finishEvent(profile, r.result!, r.length, storage, 100)
  assert.equal(rewards.xp, 0)
  assert.equal(rewards.record, false)
  assert.deepEqual(profile, before)
  assert.deepEqual(data, keys)
  assert.equal(bestFor(profile, 0, 'dream'), undefined)
  assert.deepEqual(loadProfile(false, storage), before)
})

test('a rival falls on its own last lap, keeps fuel and rejoins without affecting player rescue stats', () => {
  for (const course of standardCourses.keys()) {
    const r = new Race(dreamSetup(1, course), 0)
    const { signPad, gaps } = r.dream!.layout
    const pad = r.track.pads[signPad]
    const lost = r.rivals[0]
    lost.place(2 * r.track.length + pad.s, pad.offset)
    lost.speed = 50
    lost.nitro = 35
    const p = r.player
    p.place(pad.s, pad.offset)
    p.speed = 42
    p.nitro = 35
    r.step(idleInput())
    assert.equal(r.lap, 1)
    assert.equal(r.pads, 1)
    assert.equal(lost.rescueRemaining, dreamRescueSeconds)
    assert.equal(lost.nitro, 35)
    assert.equal(lost.powered, false)
    const at = lost.s
    for (let i = 0; i < 71; i++) r.step(idleInput())
    assert.equal(lost.s, at)
    assert.ok(p.s > pad.s + 15)
    r.step(idleInput())
    near(lost.s, 2 * r.track.length + gaps[0].respawn)
    assert.equal(lost.rescueRemaining, 0)
    assert.equal(lost.kmh, 60)
    assert.equal(lost.nitro, 35)
    assert.equal(lost.offset, 4)
    r.step(idleInput())
    assert.ok(lost.s > 2 * r.track.length + gaps[0].respawn)
    assert.deepEqual(r.dream!.result(), { rescues: 0, resets: 0, routes: [null, null] })
    assert.ok(r.events.every(e => !['dreamFall', 'dreamReset', 'dreamRoute'].includes(e.type)))
  }
})

test('the right-hand rescue area staggers simultaneous arrivals instead of stacking cars', () => {
  const r = place(3, 690, -4)
  const cars = r.all.slice(0, 4)
  const origin = 2 * r.track.length
  cars.forEach((car, i) => car.place(origin + 690 + 12 * i, -4))
  for (let tick = 0; tick <= 72; tick++) r.step(idleInput())
  assert.equal(r.dream!.rescues, 1)
  near(dreamMetres(r), dreamGaps[0].respawn)
  for (const [i, v] of cars.entries()) {
    assert.equal(v.rescueRemaining, 0)
    assert.equal(v.kmh, 60)
    assert.equal(dreamSide(dreamGaps[0], v.offset), 'right')
    for (const other of cars.slice(0, i))
      assert.ok(Math.abs(other.s - v.s) > 5 || Math.abs(other.offset - v.offset) > 2.1)
  }
})

test('replay seeks across staggered rescues without moving other drivers or changing the live order', () => {
  const r = place(3, dreamGaps[0].start - 3, -4, 48)
  const [lost, racing] = r.rivals
  const start = 2 * r.track.length
  lost.place(start + 700, -4)
  lost.speed = 56
  racing.place(start + 658, 6)
  racing.speed = 65
  const tape = new RaceTape(r)
  for (let tick = 0; tick < 100; tick++) {
    r.step(idleInput())
    tape.capture(r)
  }
  const live = r.all.map(v => v.s)
  const fall = r.events.find(e => e.type === 'dreamFall')!
  const landing = STEP + dreamRescueSeconds
  assert.ok(fall.time > STEP)
  for (const at of [landing, STEP, fall.time, 0, landing - STEP / 2, landing + 0.1]) {
    const view = tape.seek(at)
    near(view.rivals[0].rescueRemaining, at < STEP ? 0 : Math.max(0, landing - at))
    near(view.player.rescueRemaining, at < fall.time ? 0 : Math.max(0, fall.time + dreamRescueSeconds - at))
    assert.equal(view.dream!.rescues, at < fall.time ? 0 : 1)
    if (at < landing) assert.ok(view.rivals[0].s >= start + 699.99)
    else if (at === landing) near(view.rivals[0].s, start + dreamGaps[0].respawn, 0.001)
    if (at >= landing) assert.ok(view.rivals[1].s > start + 690)
    assert.equal(view.position, view.order.indexOf(view.player) + 1)
  }
  assert.deepEqual(
    r.all.map(v => v.s),
    live
  )
  assert.equal(r.dream!.rescues, 1)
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

test('a reset on the last few metres before a gap finds an open approach instead of aiming at the hole', () => {
  for (const gap of dreamGaps) {
    const r = place(3, gap.start - 0.35, -1, 70)
    r.rivals[0].place(r.player.s, 4)
    r.resetCar()
    assert.equal(r.player.offset, 7)
    for (let i = 0; i < 9; i++) r.step({ ...idleInput(), gas: 1 })
    assert.ok(dreamMetres(r) > gap.start)
    assert.equal(r.dream!.rescues, 0)
    assert.equal(r.dream!.resets, 1)
  }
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

for (const [course, map] of standardCourses.entries())
  test(map.en + ' · all cars can finish clean or with two rescues and one radio ending', () => {
    for (const model of cars.keys()) {
      for (const fall of [false, true]) {
        const r = new Race(dreamSetup(1, course), model)
        const audio: number[] = []
        let finished = 0
        r.onEvent = (name, value) => {
          if (name === 'dreamRadio') audio.push(value!)
          if (name === 'finish') finished++
        }
        const result = drive(r, fall, fall)
        assert.equal(result.setup.course, course)
        assert.equal(result.model, model)
        assert.equal(result.medal, 0)
        assert.equal(result.position, r.order.indexOf(r.player) + 1)
        assert.equal(result.value, result.position)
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

for (const [course, map] of standardCourses.entries())
  test(map.en + ' · seeking cuts both rescues and restores the route without touching the live race', () => {
    const r = new Race(dreamSetup(1, course), 0)
    const tape = new RaceTape(r)
    drive(r, true, true, tape)
    const result = structuredClone(r.result!)
    const events = structuredClone(r.events)
    const driveOut = new FinishDrive(r)
    for (const g of r.dream!.layout.gaps) {
      const fall = events.find(e => e.type === 'dreamFall' && e.value === g.id)!
      const reset = events.find(e => e.type === 'dreamReset' && e.value === g.id)!
      const route = events.find(e => e.type === 'dreamRoute' && Math.abs(e.value) === g.id)!
      near(reset.time - fall.time, 0.6)
      assert.equal(tape.seek(fall.time - STEP).dream!.rescues, g.id - 1)
      near(tape.seek(fall.time + 0.25).dream!.rescueRemaining, 0.35)
      const before = tape.seek(reset.time - STEP / 2)
      assert.equal(before.lap, 3)
      assert.equal(before.player.s, fall.distance)
      assert.equal(before.dream!.routes[g.id - 1], null)
      const landed = tape.seek(reset.time)
      assert.equal(dreamMetres(landed), g.respawn)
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
