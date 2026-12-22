import test from 'node:test'
import assert from 'node:assert/strict'
import { defaultProfile, legacyKey, loadProfile, profileKey, saveProfile } from '../src/game/profile'

test('co-driver volume upgrades older saves, validates input and retains a disabled voice across restarts', () => {
  const data = new Map<string, string>()
  const disk = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
  }
  assert.equal(defaultProfile().settings.voice, 85)
  const old = { xp: 3810, settings: { volume: 65, music: 12, sound: 0, muted: true } }
  disk.setItem(legacyKey, JSON.stringify(old))
  const upgraded = loadProfile(false, disk)
  assert.equal(upgraded.xp, old.xp)
  assert.deepEqual(upgraded.settings, { ...defaultProfile().settings, ...old.settings, voice: 85 })
  for (const [voice, expected] of [
    [undefined, 85],
    ['40', 85],
    [-1, 0],
    [120, 100],
    [42.6, 43],
  ] as const) {
    disk.setItem(profileKey, JSON.stringify({ settings: { voice } }))
    assert.equal(loadProfile(false, disk).settings.voice, expected)
  }
  for (const voice of [0, 63, 100]) {
    upgraded.settings.voice = voice
    assert.ok(saveProfile(upgraded, disk))
    assert.deepEqual(loadProfile(false, disk), upgraded)
  }
})
