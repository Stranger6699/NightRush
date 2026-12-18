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
    [key]: JSON.stringify({ ...p, rules: undefined, archive: undefined, unrelated: true }),
    [key + '.ghost.0']: JSON.stringify(lap),
    [key + '.ghost.1']: JSON.stringify({ ...lap, time: 50 }),
    [key + '.ghost.2']: JSON.stringify({ ...lap, samples: [0] }),
    [key + '.ghost.3']: JSON.stringify(lap),
    other: 'unexpected',
  }))
  p.settings.volume = 100
  p.archive = p.records
  p.records = {}
  assert.deepEqual(loadProfile(false, target), p)
  assert.equal(target.getItem(key), null)
  assert.equal(target.getItem(key + '.r12')?.includes('unrelated'), false)
  assert.equal(target.getItem('other'), null)
  for (const i of [0, 3]) {
    assert.deepEqual(personalGhost(p, i, target, true), lap)
    assert.equal(personalGhost(p, i, target), undefined)
  }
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

test('a current save on its own also prevents re-import from an older desktop build', async () => {
  const target = memory()
  const progress = JSON.stringify({ name: 'RC', xp: 8001, rules: '1.2' })
  target.setItem(key + '.r12', progress)
  let reads = 0
  await importLegacy(target, async () => {
    reads++
    return { [key]: JSON.stringify({ name: 'Stable', xp: 1 }) }
  })
  assert.equal(reads, 0)
  assert.equal(loadProfile(false, target).xp, 8001)
  assert.equal(target.getItem(key), null)
})

test('use the first valid source, falling back to Electron for a broken WebView profile', async () => {
  const valid = JSON.stringify({ name: 'WebView', xp: 4217 })
  for (const raw of [valid, null, '{', '{}', '{"name":"invalid","xp":"105"}', new Error('unavailable')]) {
    const target = memory(),
      calls: boolean[] = []
    await importLegacy(target, async stable => {
      calls.push(stable)
      if (!stable) return { [key]: JSON.stringify({ name: 'Electron', xp: 3301 }) }
      if (raw instanceof Error) throw raw
      return raw === null ? null : { [key]: raw }
    })
    assert.deepEqual(calls, raw === valid ? [true] : [true, false])
    assert.equal(loadProfile(false, target).xp, raw === valid ? 4217 : 3301)
  }
})

test('a candidate save created during either read prevents any further import', async () => {
  for (const during of [true, false]) {
    const target = memory(),
      calls: boolean[] = []
    await importLegacy(target, async stable => {
      calls.push(stable)
      if (stable === during) target.setItem(key, 'newer')
      return stable ? null : { [key]: JSON.stringify(defaultProfile()) }
    })
    assert.deepEqual(calls, during ? [true] : [true, false])
    assert.equal(target.getItem(key), 'newer')
  }
})

test('both sources share one four-second timeout and a late response cannot write', async t => {
  const timer = t.mock.method(globalThis, 'setTimeout')
  const target = memory()
  const calls: boolean[] = []
  await importLegacy(target, async stable => {
    calls.push(stable)
    if (stable) return null
    const [expire] = timer.mock.calls[0].arguments
    if (typeof expire === 'function') expire()
    return { [key]: JSON.stringify(defaultProfile()) }
  })
  assert.deepEqual(calls, [true, false])
  assert.equal(timer.mock.callCount(), 1)
  assert.equal(timer.mock.calls[0].arguments[1], 4000)
  assert.equal(target.getItem(key + '.r12'), null)
  assert.equal(target.getItem(key), null)
})

test('a ghost write failure leaves the profile and other courses available', async () => {
  const target = memory()
  const best = { value: 42, time: 42, car: 1, medal: 2, date: 123 }
  const lap = { time: 42, model: 1, samples: [0, 0, 0, 0, 0, 10, 20, 30, 40, 1] }
  const records = { '0-time': best, '1-time': best, '2-time': best }
  const blocked = key + '.ghost.0',
    preserved = key + '.ghost.2'
  target.setItem(preserved, 'existing')
  await importLegacy(
    {
      getItem: target.getItem,
      setItem(id, value) {
        if (id === blocked) throw Error('quota')
        target.setItem(id, value)
      },
    },
    async () => ({
      [key]: JSON.stringify({ name: 'Driver', xp: 1234, records }),
      [blocked]: JSON.stringify(lap),
      [key + '.ghost.1']: JSON.stringify(lap),
      [preserved]: JSON.stringify(lap),
    })
  )
  const imported = loadProfile(false, target)
  assert.equal(imported.xp, 1234)
  assert.deepEqual(imported.archive, records)
  assert.equal(target.getItem(blocked), null)
  assert.deepEqual(personalGhost(imported, 1, target, true), lap)
  assert.equal(target.getItem(preserved), 'existing')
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
  assert.equal(target.getItem(key + '.r12'), null)
})
