import test from 'node:test'
import assert from 'node:assert/strict'
import { importLegacy } from '../src/legacy'
import { defaultProfile, loadProfile, personalGhost, type LocalData } from '../src/game/profile'

const key = 'nightrush.v1'
function memory(): LocalData {
  const data = new Map<string, string>()
  return {
    getItem: name => data.get(name) ?? null,
    setItem: (name, value) => data.set(name, value),
  }
}

test('migration validates the driver, season, settings and only matching personal ghosts', async () => {
  const target = memory()
  const p = defaultProfile()
  p.name = '夜行者🌙'
  p.xp = 4217
  p.settings.volume = 999
  p.garage[2].paint = 4
  p.cup = { model: 1, difficulty: 2, rounds: [[0, 1, 2, 3, 4, 5]] }
  const lap = { time: 39.8, model: 1, samples: [0, 0, 0, 0, 0, 1, 2, 3, 4, 5] }
  for (const i of [0, 1, 2, 3]) {
    p.records[i + '-time'] = { time: lap.time, value: lap.time, car: 1, medal: 2, date: 123 }
  }
  await importLegacy(target, async () => ({
    [key]: JSON.stringify({ ...p, unrelated: true }),
    [key + '.ghost.0']: JSON.stringify(lap),
    [key + '.ghost.1']: JSON.stringify({ ...lap, time: 50 }),
    [key + '.ghost.2']: JSON.stringify({ ...lap, samples: [0] }),
    [key + '.ghost.3']: JSON.stringify(lap),
    other: 'unexpected',
  }))
  p.settings.volume = 100
  assert.deepEqual(loadProfile(false, target), p)
  assert.ok(!target.getItem(key)?.includes('unrelated'))
  assert.equal(target.getItem('other'), null)
  for (const i of [0, 3]) assert.deepEqual(personalGhost(p, i, target), lap)
  for (const i of [1, 2]) assert.equal(target.getItem(key + '.ghost.' + i), null)
})

test('existing and concurrently created WebView saves always take precedence', async () => {
  const target = memory()
  let calls = 0
  const read = async () => {
    calls++
    target.setItem(key, 'newer')
    return { [key]: JSON.stringify(defaultProfile()) }
  }
  await importLegacy(target, read)
  await importLegacy(target, read)
  assert.equal(calls, 1)
  assert.equal(target.getItem(key), 'newer')
})

test('absent, corrupt or inaccessible legacy data does not create a replacement profile', async () => {
  const target = memory()
  for (const raw of ['', '{', '{}', 'null', '[]', '42']) {
    await importLegacy(target, async () => ({ [key]: raw }))
  }
  await importLegacy(target, async () => null)
  await importLegacy(target, async () => {
    throw Error('unavailable')
  })
  await importLegacy(
    {
      ...target,
      setItem: () => {
        throw Error('quota')
      },
    },
    async () => ({
      [key]: JSON.stringify(defaultProfile()),
    })
  )
  assert.equal(target.getItem(key), null)
})
