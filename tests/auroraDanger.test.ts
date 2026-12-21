import assert from 'node:assert/strict'
import test from 'node:test'
import {
  avalancheAt,
  iceAt,
  icePatches,
  rockAt,
  rockClearance,
  rockfalls,
  summitSlide,
} from '../src/game/auroraDanger'
import { cars, courses, type EventSetup } from '../src/game/catalog'
import { Race, STEP } from '../src/game/race'
import { RaceTape } from '../src/game/replay'
import { trackFor } from '../src/game/track'
import { idleInput } from '../src/game/vehicle'
import { testDriver } from './driver'

const course = courses.findIndex(c => c.id === 'aurora')
const track = trackFor(course)
const setup: EventSetup = { mode: 'race', course, laps: 2, difficulty: 1, danger: true }

// Use the same checkpoint/restore path as client prediction, with no AI
// contacts obscuring the difference between a wet and a frozen lane.
function approach(s: number, lane: number, time: number, danger = true, model = 0) {
  const race = new Race({ ...setup, danger }, model, undefined, { online: true })
  race.player.place(s, lane)
  race.player.speed = 70
  const frame = Math.round(time / STEP)
  race.restoreDrive({ ...race.captureDrive(), frame, elapsed: frame * STEP })
  return race
}

function drive(race: Race, lane: number, ticks: number) {
  for (let i = 0; i < ticks; i++) race.step(testDriver(race, false, false, lane))
  return race
}

test('storm effects are opt-in, restricted to Aurora races and isolated from the shared track', () => {
  const clear = approach(400, 4, 8, false)
  const storm = approach(400, 4, 8)
  assert.equal(clear.track, storm.track)
  assert.equal(clear.hazard, undefined)
  assert.equal(storm.hazard?.kind, 'ice')
  for (const other of [{ course: 0 }, { mode: 'time' as const }, { danger: undefined }, { danger: false }]) {
    const race = new Race({ ...setup, ...other }, 0, undefined, { powerSeed: 71 })
    assert.equal(race.storm, false)
    assert.equal(race.powerSeed, 0)
    assert.equal(race.hazard, undefined)
  }
})

test('slope hazards avoid tunnel interiors, boost strips and the starting grid', () => {
  const zones = [...icePatches, summitSlide, ...rockfalls.map(({ s }) => ({ start: s - 6, end: s + 6 }))]
  for (const { start, end } of zones) {
    assert.ok(start > 300 && end > start && end < track.length - 300)
    for (let s = start; s <= end; s++) assert.equal(track.inTunnel(s), false)
    assert.ok(track.pads.every(p => p.s < start - 6 || p.s > end + 6))
  }
  assert.ok(track.at(summitSlide.start).y > 175)
  for (const { start, end, side } of icePatches) {
    assert.equal(iceAt(start, side * 4), 0)
    assert.equal(iceAt(start + 7.5, side * 4), 0.5)
    assert.equal(iceAt(end - 20, side * 4), 1)
    assert.equal(iceAt(end, side * 4), 0)
    if (side) assert.equal(iceAt(start + 20, -side * 4), 0)
  }
})

test('ice lengthens braking and reduces turn-in for every car without affecting the clear side', () => {
  for (const [model, spec] of cars.entries()) {
    const run = (s: number, lane: number, danger: boolean) => {
      const race = approach(s, lane, 8, danger, model)
      const input = { ...idleInput(), steer: 0.65, brake: 1 }
      for (let i = 0; i < 48; i++) race.step(input, 0)
      return race.player
    }
    const ice = run(4228, 0, true)
    const dry = run(4228, 0, false)
    assert.ok(ice.speed > dry.speed + 4, spec.code)
    assert.ok(ice.yawRate < dry.yawRate * 0.7 && ice.slip > dry.slip + 0.04, spec.code)
    assert.deepEqual(run(365, -6, true).captureDrive(), run(365, -6, false).captureDrive(), spec.code)
  }
})

test('rocks fall from the high bank, bounce, break up and leave an open side', () => {
  for (const site of rockfalls) {
    const sample = site.phase + 3
    const release = sample - rockAt(site, sample)!.age
    const at = (age: number) => rockAt(site, release + age)!
    assert.equal(at(-0.1), undefined)
    assert.ok(at(0.1).height > 19 && Math.abs(at(0.1).offset) > 40)
    assert.ok(Math.abs(at(2).height - at(2).radius) < 1e-6)
    assert.ok(at(2.5).height > at(3.25).height && at(3.25).height > at(4).height)
    assert.ok(at(6.3).opacity < 0.3)
    assert.equal(at(6.6), undefined)
    for (let t = 0.1; t < 6.5; t += 0.1) assert.ok(at(t).offset * site.side > 0)
  }
})

test('a rock hits once, admits a clean pass and produces identical results after prediction rollback', () => {
  const race = approach(785, 2, 12)
  assert.equal(race.hazard?.kind, 'rock')
  assert.equal(race.hazard?.side, 1)
  const checkpoint = race.captureDrive()
  drive(race, 2, 90)
  assert.equal(race.hits, 1)
  assert.equal(race.events.filter(e => e.type === 'impact').length, 1)
  const hit = race.captureDrive()
  race.restoreDrive(checkpoint)
  assert.deepEqual(drive(race, 2, 90).captureDrive(), hit)
  const clear = drive(approach(785, 2, 12, false), 2, 90)
  assert.equal(clear.hits, 0)
  assert.ok(clear.player.speed - race.player.speed > 15)
  const passing = drive(approach(785, -5, 12), -5, 90)
  assert.equal(passing.hits, 0)
  assert.ok(passing.player.s > rockfalls[0].s)
  const parked = approach(812, 6, 9)
  parked.player.speed = 0
  for (let i = 0; i < 600; i++) parked.step(idleInput())
  assert.equal(parked.hits, 1)
})

test('rock breakup uses the collision box on grades, reversed headings and subsequent laps', () => {
  const rock = rockAt(rockfalls[0], 12.5)!
  const car = approach(rock.s, 0, 12.5).player
  const side = rockClearance(car, car.s, car.offset, rock)
  const q = track.at(rock.s, rock.offset)
  assert.ok(Math.abs(side.right - Math.hypot(q.x - car.x, q.z - car.z)) < 1e-6)
  assert.ok(Math.abs(side.forward - rock.height * Math.sin(car.pitch)) < 1e-6)
  assert.ok(Math.abs(side.height - rock.height * Math.cos(car.pitch)) < 1e-6)
  assert.ok(side.distance < rock.radius)
  car.heading += Math.PI
  const reversed = rockClearance(car, car.s + track.length, car.offset, rock)
  assert.ok(Math.abs(reversed.right + side.right) < 1e-6)
  assert.ok(Math.abs(reversed.distance - side.distance) < 1e-6)
  assert.ok(rockClearance(car, car.s, -5, rock).distance > rock.radius)
})

test('rock warnings exclude airborne misses and stones that will already have crumbled on a slow approach', () => {
  const site = rockfalls[0]
  const release = 12 - rockAt(site, 12)!.age
  const early = approach(site.s - 35, 5, release + 0.1)
  assert.equal(early.hazard, undefined)
  const late = approach(site.s - 192, 5, release + 4.2)
  late.player.speed = 20
  assert.equal(late.hazard?.kind, undefined)
  late.player.speed = 100
  assert.equal(late.hazard?.kind, 'rock')
  assert.equal(approach(site.s - 19, 4, release + 1.7).hazard?.kind, 'rock')
})

test('a distant release never interrupts the next ice warning, while a real slide hands off with braking room', () => {
  const ice = icePatches.find(p => p.start > summitSlide.end)!
  const summit = (s: number, time: number, speed: number) => {
    const race = new Race(setup, 0)
    race.restoreDrive(approach(s, 6, time).captureDrive())
    race.player.speed = speed
    const calls: string[] = []
    race.onEvent = type => {
      if (type === 'hazard') calls.push(race.hazard!.kind)
    }
    let firstIce = 0
    while (race.player.s < ice.start && race.elapsed < time + 9) {
      race.step(testDriver(race, false, true, 6))
      const hazard = race.hazard
      if (race.player.s > ice.start - 210) assert.ok(hazard)
      if (hazard?.kind === 'ice') {
        if (!firstIce) firstIce = hazard.distance
      } else assert.equal(firstIce, 0, 'the ice warning must stay visible')
    }
    assert.ok(firstIce >= 150)
    assert.deepEqual(
      race.events.filter(e => e.type === 'avalanche' || e.type === 'ice').map(e => e.type),
      calls
    )
    return calls
  }
  const release = 103 - avalancheAt(103)!.age
  assert.deepEqual(summit(7640, release - 0.15, 80), ['ice'])
  assert.deepEqual(summit(7390, release + 1.6, 100), ['avalanche', 'ice'])
  assert.equal(approach(7410, 0, release + 10.4).hazard, undefined)
})

test('the summit slide occasionally crosses the centre, slows the pack and clears without trapping cars', () => {
  assert.equal(avalancheAt(90), undefined)
  assert.ok(avalancheAt(103)!.front > 0)
  assert.equal(avalancheAt(111), undefined)
  const exposed = approach(summitSlide.start + 1, 0, 103)
  const clear = approach(summitSlide.start + 1, 6, 103)
  assert.equal(exposed.hazard?.kind, 'avalanche')
  assert.equal(exposed.hazard?.side, -1)
  drive(exposed, 0, 120)
  drive(clear, 6, 120)
  assert.ok(clear.player.speed - exposed.player.speed > 20)
  assert.equal(clear.hazard?.intensity, 0)
  assert.ok(exposed.hazard!.intensity > 0.95)
  assert.ok(exposed.player.offset > 0.25, 'snow should push the chassis towards the exit lane')
  drive(exposed, 0, 360)
  assert.ok(exposed.player.s > summitSlide.end && exposed.player.speed > 15)
  assert.equal(exposed.resetCount, 0)
})

test('rivals favour clear lanes and can still take a hit without charging it to the player', () => {
  const race = new Race(setup, 0)
  for (const rival of race.rivals) {
    rival.place(630)
    rival.speed = 70
    rival.drive(STEP, 10, [race.player, rival], 1)
    assert.ok(rival.targetLane < -2.5)
    rival.place(7460)
    rival.drive(STEP, 103, [race.player, rival], 1)
    assert.ok(rival.targetLane > 4.5)
  }
  const late = race.rivals[0]
  late.place(804, 2)
  late.speed = 85
  race.restoreDrive({ ...race.captureDrive(), frame: 12 / STEP, elapsed: 12 })
  for (let i = 0; i < 12; i++) race.step(idleInput())
  assert.ok(late.speed < 60 && late.collision > 0)
  assert.equal(race.hits, 0)
})

test('resetting next to a rolling rock protects the returning driver', () => {
  const recovery = approach(810, 5, 12)
  recovery.resetCar()
  drive(recovery, 0, 48)
  assert.equal(recovery.hits, 0)
  assert.ok(recovery.player.immunity > 0)
})

test('multi-lap storm replay seeks recover warnings, impacts and the original lighting seed', () => {
  const race = new Race(setup, 0, undefined, { powerSeed: 173 })
  const tape = new RaceTape(race)
  const frozen: number[] = []
  while (!race.result && race.elapsed < 430) {
    race.step(testDriver(race))
    tape.capture(race)
    if (frozen.length < race.lap && race.player.s > frozen.length * track.length + icePatches[0].start + 25)
      frozen.push(race.elapsed)
  }
  assert.ok(race.result)
  assert.equal(race.player.lapTimes.length, 2)
  assert.equal(race.resetCount, 0)
  assert.ok(race.rivals.every(r => r.finish || r.s > track.length * 1.6))
  const end = race.elapsed
  assert.equal(frozen.length, 2)
  for (const time of frozen.reverse()) {
    const view = tape.seek(time)
    assert.ok(view.storm)
    assert.equal(view.powerSeed, 173)
    assert.equal(view.hazard?.kind, 'ice')
  }
  const impact = race.events.find(e => e.type === 'impact' && Math.abs(e.distance - rockfalls[0].s) < 6)!
  assert.ok(impact)
  assert.ok(tape.seek(impact.time).player.collision > 0)
  assert.equal(tape.seek(impact.time - 0.1).hazard?.kind, 'rock')
  assert.equal(race.elapsed, end)
})
