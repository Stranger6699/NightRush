import test from 'node:test'
import assert from 'node:assert/strict'
import {
  cars,
  courses,
  coursesFor,
  dreamSetup,
  medalFor,
  modes,
  standardCourses,
  supportsMode,
} from '../src/game/catalog'
import {
  bestFor,
  bestEntry,
  defaultProfile,
  drivingCamera,
  finishEvent,
  frameLimits,
  getGhost,
  ghostKey,
  loadProfile,
  medals,
  personalGhost,
  profileKey,
  recordKey,
  saveProfile,
  type LocalData,
} from '../src/game/profile'
import { FIELDS, Race } from '../src/game/race'
import { riftStart } from '../src/game/rift'
import { trackFor } from '../src/game/track'
import { idleInput } from '../src/game/vehicle'
import { testDriver } from './driver'

function memory(): LocalData {
  const map = new Map<string, string>()
  return {
    getItem: key => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value)
    },
  }
}

test('Aurora settings survive in Circuit and Shattered Space, whose actual start comes from its seed', () => {
  assert.deepEqual(
    standardCourses.map(c => c.id),
    ['night', 'sunset', 'underground', 'sky']
  )
  assert.equal(courses[4].id, 'aurora')
  const disk = memory()
  for (const { id } of modes) {
    const available = id === 'race' || id === 'rift'
    assert.equal(coursesFor(id).length, available ? 5 : 4)
    assert.equal(supportsMode(4, id), available)
    const setup = { course: 4, mode: id, difficulty: 1, laps: 2 }
    const profile = defaultProfile()
    profile.event = setup
    assert.ok(saveProfile(profile, disk))
    const saved = loadProfile(false, disk)
    assert.equal(saved.event.mode, id)
    assert.equal(saved.event.course, available ? 4 : 0)
    const direct = new Race(setup, 0)
    const start = id === 'rift' ? riftStart(0) : saved.event.course
    assert.equal(direct.setup.course, start)
    assert.equal(direct.track.index, start)
    assert.equal(medalFor(setup, 1), id === 'race' ? 3 : 0)
  }
  assert.equal(dreamSetup(1, 4).course, 0)
  assert.equal(trackFor(4, true), trackFor(0, true))
})

test('Aurora results survive a restart without creating archive, ghost or extra medal slots', () => {
  const disk = memory()
  const p = defaultProfile()
  p.event = { course: 4, mode: 'race', difficulty: 1, laps: 1 }
  const race = new Race(p.event, p.car)
  while (!race.result && race.elapsed < 300) race.step(testDriver(race))
  assert.ok(race.result)
  assert.equal(race.result.ghost, undefined)
  const reward = finishEvent(p, race.result, race.length, disk)
  assert.ok(reward.saved && reward.record && reward.xp > 0)
  const record = p.records['4-race-1-1']
  assert.equal(record.time, race.result.total)
  assert.equal(disk.getItem(ghostKey(4)), null)
  const before = JSON.stringify(p)
  const setup = { ...p.event, mode: 'time' as const }
  assert.equal(finishEvent(p, { ...race.result, setup }, race.length, disk).xp, 0)
  assert.equal(JSON.stringify(p), before)
  for (const id of [
    '4-time',
    '4-drift',
    '4-duel-1-1-2',
    '4-elimination-0',
    '4-dream',
    '04-race-1-1',
    '5-race-1-1',
  ]) {
    p.records[id] = record
  }
  p.archive = { '3-race-1-1': record, '4-race-1-1': record }
  assert.ok(saveProfile(p, disk))
  const loaded = loadProfile(false, disk)
  assert.deepEqual(loaded.records, { '4-race-1-1': record })
  assert.deepEqual(loaded.archive, { '3-race-1-1': record })
  assert.deepEqual(bestFor(loaded, 4, 'race'), record)
  assert.equal(bestFor(loaded, 4, 'time'), undefined)
  assert.equal(medals(loaded)[0], 20)
  assert.equal(medals(loaded, true)[0], 11)
  assert.equal(loaded.stats.starts, 1)
})

test('danger has a separate Aurora PB but shares the course medal and never leaks onto other tracks', () => {
  const disk = memory()
  const profile = defaultProfile()
  const setup = { course: 4, mode: 'race', difficulty: 1, laps: 1 } as const
  const clear = { time: 152, value: 2, car: 1, medal: 2, date: 10 }
  profile.records[recordKey(setup)] = clear
  profile.event = { ...setup, danger: true }
  const race = new Race(profile.event, profile.car)
  while (!race.result && race.elapsed < 300) race.step(testDriver(race))
  assert.ok(race.result)
  const reward = finishEvent(profile, race.result, race.length, disk)
  assert.ok(reward.saved && reward.record && !reward.prev)
  const saved = loadProfile(false, disk)
  assert.deepEqual(saved.event, profile.event)
  assert.deepEqual(saved.records[recordKey(setup)], clear)
  assert.equal(saved.records['4-race-1-1-danger'].time, race.result.total)
  assert.deepEqual(bestEntry(saved, 4, 'race', { danger: false }), ['4-race-1-1', clear])
  assert.deepEqual(bestEntry(saved, 4, 'race', { danger: true }), [
    '4-race-1-1-danger',
    saved.records['4-race-1-1-danger'],
  ])
  assert.equal(
    medals(saved).reduce((a, b) => a + b),
    21
  )
  assert.equal(medals(saved)[0], 20)
  for (const key of ['0-race-1-1-danger', '4-time-danger', '4-race-1-1-danger-danger']) {
    saved.records[key] = clear
  }
  saved.event.course = 1
  assert.ok(saveProfile(saved, disk))
  const other = loadProfile(false, disk)
  assert.equal(other.event.danger, undefined)
  assert.deepEqual(other.records, profile.records)
  disk.setItem(profileKey, JSON.stringify({ ...saved, event: { ...setup, danger: 'true' } }))
  assert.equal(loadProfile(false, disk).event.danger, undefined)
})

test('upgrading a three-car garage preserves the old slots and saves each new car separately', () => {
  const disk = memory()
  const old = defaultProfile()
  old.garage = old.garage.slice(0, 3)
  old.garage[2] = { paint: 9, glow: 5, wheels: 2, decals: 0 }
  old.car = 2
  old.cup = { model: 1, difficulty: 1, rounds: [[2, 0, 3, 1, 4, 5]] }
  old.records['0-time'] = { time: 39, value: 39, car: 2, date: 123, medal: 3 }
  assert.ok(saveProfile(old, disk))
  const p = loadProfile(false, disk)
  assert.deepEqual(
    cars.map(c => c.code),
    ['R7', 'VX', 'GT', 'RS', 'S9', 'LM', 'SP', 'XR', 'H1']
  )
  assert.deepEqual({ ...p, garage: p.garage.slice(0, 3) }, old)
  assert.deepEqual(p.garage.slice(3), defaultProfile().garage.slice(3))
  for (const i of [3, 4, 5]) {
    p.car = i
    p.cup = { ...old.cup, model: i }
    p.garage[i] = { paint: i, glow: i - 1, decals: 2, wheels: i - 2 }
    assert.ok(saveProfile(p, disk))
    assert.deepEqual(loadProfile(false, disk), p)
  }
})

test('upgrading six saved slots keeps the LM season and independent roadster and thruster finishes', () => {
  const disk = memory()
  const old = defaultProfile()
  old.garage = old.garage.slice(0, 6)
  old.garage[5] = { paint: 9, glow: 0, decals: 2, wheels: 3 }
  old.car = 5
  old.cup = { model: 5, difficulty: 2, rounds: [[5, 1, 4, 3, 0, 2]] }
  old.records['0-time'] = { time: 34, value: 34, car: 4, date: 123, medal: 3 }
  assert.ok(saveProfile(old, disk))
  const p = loadProfile(false, disk)
  assert.deepEqual({ ...p, garage: p.garage.slice(0, 6) }, old)
  assert.deepEqual(p.garage.slice(6), [
    { paint: 7, glow: 1, wheels: 1, decals: 1 },
    { paint: 1, glow: 3, wheels: 2, decals: 1 },
    { paint: 4, glow: 5, wheels: 2, decals: 1 },
  ])
  for (const model of [6, 7, 8]) {
    p.car = model
    p.cup = { ...old.cup, model }
    p.garage[model] = { paint: model, glow: 0, decals: 2, wheels: model - 6 }
    assert.ok(saveProfile(p, disk))
    assert.deepEqual(loadProfile(false, disk), p)
  }
})

test('each model keeps its record and ghost through a cold start and a slower lap', () => {
  for (const model of cars.keys()) {
    const storage = memory(),
      p = defaultProfile()
    const r = new Race({ ...p.event, mode: 'time' }, model)
    while (!r.result && r.elapsed < 80) r.step(testDriver(r))
    assert.ok(r.result)
    const award = finishEvent(p, r.result, r.length, storage)
    assert.equal(award.record, true)
    const loaded = loadProfile(false, storage)
    assert.deepEqual(loaded, p)
    assert.equal(loaded.records['0-time'].car, model)
    assert.equal(r.result.ghost?.model, model)
    assert.deepEqual(personalGhost(loaded, 0, storage), r.result.ghost)
    const slower = { ...r.result, total: r.result.total + 1, value: r.result.value + 1, ghost: undefined }
    assert.equal(finishEvent(loaded, slower, r.length, storage).record, false)
    assert.deepEqual(getGhost(0, storage), r.result.ghost)
  }
})
test('quota failure cannot show a stale ghost as the personal best', () => {
  const disk = memory(),
    p = defaultProfile()
  const race = new Race({ ...p.event, mode: 'time' }, 0)
  while (!race.result && race.elapsed < 90) race.step(testDriver(race))
  const first = race.result!
  assert.ok(first?.ghost)
  assert.equal(finishEvent(p, first, race.length, disk).saved, true)
  assert.deepEqual(personalGhost(p, 0, disk), first.ghost)

  const time = first.total - 0.15
  const faster = { ...first, total: time, value: time, ghost: { ...first.ghost, time } }
  const writes: string[] = []
  const fullProfile: LocalData = {
    getItem: disk.getItem,
    setItem(key, data) {
      writes.push(key)
      if (key === 'nightrush.v1.r12') throw new Error('quota')
      disk.setItem(key, data)
    },
  }
  assert.equal(finishEvent(loadProfile(false, disk), faster, race.length, fullProfile).saved, false)
  assert.deepEqual(writes, ['nightrush.v1.r12'])
  const previous = loadProfile(false, disk)
  assert.deepEqual(previous, p)
  assert.deepEqual(personalGhost(previous, 0, disk), first.ghost)

  const partial: LocalData = {
    getItem: disk.getItem,
    setItem(key, data) {
      if (key.endsWith('.ghost.0')) throw new Error('quota')
      disk.setItem(key, data)
    },
  }
  assert.equal(finishEvent(p, faster, race.length, partial).saved, false)
  const reloaded = loadProfile(false, disk)
  assert.equal(reloaded.records['0-time'].time, time)
  assert.equal(personalGhost(reloaded, 0, disk), undefined)
})

test('a current ghost must cover the lap, allowing long stops, reverse and reset', () => {
  const disk = memory(),
    p = defaultProfile()
  const r = new Race({ ...p.event, mode: 'time' }, 2)
  const idle = idleInput(),
    reverse = { ...idle, brake: 1 }
  while (r.elapsed < 300) r.step(idle)
  while (r.elapsed < 302) r.step(reverse)
  assert.ok(r.player.s < 0)
  r.resetCar()
  while (!r.result && r.elapsed < 360) r.step(testDriver(r))
  assert.ok(r.result?.ghost)
  assert.ok(finishEvent(p, r.result, r.length, disk).saved)
  const lap = r.result.ghost
  const profile = loadProfile(false, disk)
  assert.deepEqual(personalGhost(profile, 0, disk), lap)
  const samples = lap.samples
  const altered = (index: number, value: number) => {
    const copy = samples.slice()
    copy[index] = value
    return copy
  }
  const corrupt = [
    new Array(FIELDS * 2).fill(0),
    samples.slice(0, -2 * FIELDS),
    altered(samples.length - FIELDS, 0),
    altered(0, 9000),
    altered(FIELDS, samples[samples.length - FIELDS]),
    altered(FIELDS + 1, 99999),
    altered(FIELDS + 4, 2),
  ]
  for (const damaged of corrupt) {
    disk.setItem(ghostKey(0), JSON.stringify({ ...lap, samples: damaged, splits: undefined }))
    const reloaded = loadProfile(false, disk)
    assert.deepEqual(reloaded, profile)
    assert.equal(personalGhost(reloaded, 0, disk), undefined)
  }
  disk.setItem(ghostKey(0), JSON.stringify({ ...lap, splits: [0, 0, 0] }))
  const usable = personalGhost(profile, 0, disk)
  assert.ok(usable)
  assert.equal(usable.splits, undefined)
  assert.deepEqual(usable.samples, lap.samples)
})

test('unavailable storage is recoverable and saves report failure', () => {
  const invalid = {
    getItem: () => '{',
    setItem: () => {
      throw Error()
    },
  }
  const p = loadProfile(true, invalid)
  assert.deepEqual(p, defaultProfile(true))
  assert.equal(saveProfile(p, invalid), false)
})
test('the saved cockpit position survives rotation and independent input adjustments', () => {
  const disk = memory(),
    p = defaultProfile()
  Object.assign(p.settings, { camera: 3, seat: 0, stick: 140, steering: 60 })
  saveProfile(p, disk)
  const s = loadProfile(false, disk).settings
  assert.deepEqual(s, p.settings)
  assert.equal(drivingCamera(s.camera, false), 0)
  assert.equal(drivingCamera(s.camera, true), 3)
  assert.equal(defaultProfile().settings.seat, 1)
})
test('new, older and damaged profiles default to a 60 FPS limit without changing display preferences', () => {
  const disk = memory()
  assert.equal(loadProfile(false, disk).settings.frameLimit, 60)
  assert.equal(defaultProfile(true).settings.frameLimit, 60)
  for (const frameLimit of [undefined, null, false, '120', [90], -1, 29.9, 61, 144, 1000]) {
    disk.setItem(profileKey, JSON.stringify({ xp: 841, settings: { frameLimit, quality: 'ultra', fps: true } }))
    const p = loadProfile(false, disk)
    assert.equal(p.settings.frameLimit, 60)
    assert.equal(p.settings.fps, true)
    assert.equal(p.settings.quality, 'ultra')
    assert.equal(p.xp, 841)
  }
})
test('every frame limit, including uncapped, survives a restart independently of the FPS counter', () => {
  const disk = memory()
  const p = defaultProfile()
  for (const frameLimit of frameLimits) {
    p.settings.frameLimit = frameLimit
    assert.ok(saveProfile(p, disk))
    assert.deepEqual(loadProfile(false, disk).settings, p.settings)
  }
})
test('new and incomplete profiles default to auto throttle and the virtual stick', () => {
  const disk = memory()
  const p = loadProfile(false, disk)
  assert.equal(p.settings.autoGas, true)
  assert.equal(p.settings.touchSteering, 'stick')
  Object.assign(p.settings, { steering: 75, stick: 130 })
  for (const [autoGas, touchSteering] of [
    [undefined, undefined],
    ['false', 'invalid'],
    [0, ['swipe']],
  ]) {
    disk.setItem(profileKey, JSON.stringify({ settings: { ...p.settings, autoGas, touchSteering } }))
    assert.deepEqual(loadProfile(false, disk).settings, p.settings)
  }
})
test('manual throttle and all touch steering choices survive a restart', () => {
  const disk = memory()
  const p = defaultProfile()
  p.settings.autoGas = false
  for (const mode of ['stick', 'swipe', 'arrows'] as const) {
    p.settings.touchSteering = mode
    assert.ok(saveProfile(p, disk))
    assert.deepEqual(loadProfile(false, disk).settings, p.settings)
  }
})
test('a faster rival finish cannot replace a closer duel, but a win always can', () => {
  const p = defaultProfile(),
    disk = memory()
  const run = (remaining: number, speed: number) => {
    const r = new Race({ ...p.event, mode: 'duel', laps: 1, rival: 3 }, 0)
    r.player.place(r.length - remaining, -3)
    r.player.speed = 50
    r.rivals[0].place(r.length - 1, 3)
    r.rivals[0].speed = speed
    while (!r.result && r.elapsed < 1) r.step({ gas: 1, steer: 0, brake: 0, handbrake: false, nitro: false })
    assert.ok(r.result)
    return finishEvent(p, r.result, r.length, disk).record
  }
  assert.ok(run(9, 40))
  assert.ok(!run(30, 70))
  assert.ok(run(4, 44))
  assert.ok(run(0.9, 20))
  assert.ok(!run(7, 60))
})
test('invalid car, map, paint and volume settings cannot break a launch', () => {
  const data = {
    getItem: () =>
      JSON.stringify({
        car: 999,
        event: { course: -1 },
        garage: [{ paint: -1 }],
        settings: { volume: 130, quality: 'impossible', seat: 4 },
      }),
    setItem: () => {},
  }
  const p = loadProfile(false, data)
  assert.equal(p.car, cars.length - 1)
  assert.equal(p.event.course, 0)
  assert.equal(p.garage[0].paint, 0)
  assert.equal(p.settings.volume, 100)
  assert.equal(p.settings.quality, 'auto')
  assert.equal(p.settings.seat, 2)
})

test('a V1.1 save keeps its season, paint, XP, records and ghosts separate across a slower V1.2 lap and reload', () => {
  const disk = memory()
  const key = 'nightrush.v1'
  const cup = { model: 2, difficulty: 2, rounds: [[2, 0, 3, 1, 4, 5]] }
  const lap = { time: 35, model: 2, samples: [0, 0, 0, 0, 0, 100, 20, 10, 40, 1] }
  const best = { time: 35, value: 35, car: 2, date: 123, medal: 3 }
  disk.setItem(
    key,
    JSON.stringify({
      name: '旧档车手',
      xp: 3220,
      car: 2,
      garage: [{ paint: 6, glow: 2, decals: 0, wheels: 2 }],
      settings: { camera: 2, steering: 80, muted: true },
      cup,
      records: { '0-time': best, 'bad-id': best },
    })
  )
  disk.setItem(key + '.ghost.0', JSON.stringify(lap))
  const original = disk.getItem(key)
  const p = loadProfile(false, disk)
  assert.deepEqual(p.records, {})
  assert.deepEqual(p.archive, { '0-time': best })
  assert.equal(p.xp, 3220)
  assert.equal(p.garage[0].paint, 6)
  assert.equal(p.settings.steering, 80)
  assert.equal(p.settings.frameLimit, 60)
  assert.equal(p.settings.autoGas, true)
  assert.equal(p.settings.touchSteering, 'stick')
  assert.equal(p.settings.camera, 2)
  assert.deepEqual(p.cup, cup)
  assert.equal(personalGhost(p, 0, disk), undefined)
  assert.deepEqual(personalGhost(p, 0, disk, true), lap)
  const r = new Race({ ...p.event, mode: 'time' }, 0)
  while (!r.result && r.elapsed < 100) r.step(testDriver(r))
  assert.ok(r.result && r.result.total > 35)
  const reward = finishEvent(p, r.result, r.length, disk)
  assert.ok(reward.record && !reward.prev)
  const reloaded = loadProfile(false, disk)
  assert.deepEqual(reloaded, p)
  assert.deepEqual(personalGhost(reloaded, 0, disk), r.result.ghost)
  assert.deepEqual(personalGhost(reloaded, 0, disk, true), lap)
  assert.deepEqual(reloaded.archive['0-time'], best)
  assert.equal(reloaded.xp, 3220 + reward.xp)
  assert.equal(disk.getItem(key), original, 'V1.1 must still be able to read its original records')
  // A second window with an older build saves its own data on pagehide.
  disk.setItem(key, JSON.stringify({ name: '老版本', xp: 500, records: {} }))
  assert.deepEqual(loadProfile(false, disk), p)
  assert.deepEqual(personalGhost(p, 0, disk), r.result.ghost)
})
