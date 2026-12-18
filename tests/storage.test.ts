import test from 'node:test'
import assert from 'node:assert/strict'
import {
  defaultProfile,
  finishEvent,
  getGhost,
  loadProfile,
  personalGhost,
  saveProfile,
  type LocalData,
} from '../src/game/profile'
import { Race } from '../src/game/race'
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
test('records and ghost survive a cold start, a slower run does not overwrite the ghost', () => {
  const storage = memory(),
    p = defaultProfile()
  const r = new Race({ ...p.event, mode: 'time' }, 1)
  while (!r.result && r.elapsed < 80) r.step(testDriver(r))
  assert.ok(r.result)
  const award = finishEvent(p, r.result, r.length, storage)
  assert.equal(award.record, true)
  assert.deepEqual(getGhost(0, storage), r.result.ghost)
  assert.deepEqual(loadProfile(false, storage), p)
  const slower = { ...r.result, total: r.result.total + 1, value: r.result.value + 1, ghost: undefined }
  assert.equal(finishEvent(p, slower, r.length, storage).record, false)
  assert.deepEqual(getGhost(0, storage), r.result.ghost)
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

  const partial: LocalData = {
    getItem: disk.getItem,
    setItem(key, data) {
      if (key.endsWith('.ghost.0')) throw new Error('quota')
      disk.setItem(key, data)
    },
  }
  const time = first.total - 0.15
  const faster = { ...first, total: time, value: time, ghost: { ...first.ghost, time } }
  assert.equal(finishEvent(p, faster, race.length, partial).saved, false)
  const reloaded = loadProfile(false, disk)
  assert.equal(reloaded.records['0-time'].time, time)
  assert.equal(personalGhost(reloaded, 0, disk), undefined)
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
test('invalid car, map, paint and volume settings cannot break a launch', () => {
  const data = {
    getItem: () =>
      JSON.stringify({
        car: 999,
        event: { course: -1 },
        garage: [{ paint: -1 }],
        settings: { volume: 130, quality: 'impossible' },
      }),
    setItem: () => {},
  }
  const p = loadProfile(false, data)
  assert.equal(p.car, 2)
  assert.equal(p.event.course, 0)
  assert.equal(p.garage[0].paint, 0)
  assert.equal(p.settings.volume, 100)
  assert.equal(p.settings.quality, 'auto')
})
