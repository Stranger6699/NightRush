import assert from 'node:assert/strict'
import test from 'node:test'
import { BufferGeometry, Float32BufferAttribute, Matrix3, PerspectiveCamera, Vector3 } from 'three'
import { dreamPhrase } from '../src/audio/cues'
import { dreamSetup } from '../src/game/catalog'
import { newSeason } from '../src/game/championship'
import { dreamRoll } from '../src/game/dream'
import {
  bestFor,
  defaultProfile,
  finishEvent,
  ghostKey,
  legacyKey,
  loadProfile,
  medals,
  profileKey,
  saveProfile,
} from '../src/game/profile'
import { Race } from '../src/game/race'
import { trackFor } from '../src/game/track'
import { cityAngle, fallProgress, orientCity, ribbonCoordinates } from '../src/graphics/dreamFrame'
import { positionReplayCamera } from '../src/graphics/replayCamera'
import { testDriver } from './driver'

function near(a: number, b: number, tolerance = 1e-8) {
  assert.ok(Math.abs(a - b) <= tolerance, String(a) + ' vs ' + b)
}

test('city and gravity stay orthonormal about the road tangent through both rolls', () => {
  const track = trackFor(0)
  const frame = new Matrix3()
  const gravity = new Vector3()
  for (const lap of [1, 2, 3]) {
    let previous = 0
    for (let s = 0; s < track.length; s += 2) {
      const p = track.at(s)
      const angle = cityAngle(lap, s, false)
      const tangent = new Vector3(p.rz, 0, -p.rx)
      orientCity(frame, gravity, p, angle)
      near(frame.determinant(), 1)
      near(gravity.length(), 1)
      near(gravity.dot(tangent), 0)
      near(tangent.clone().applyMatrix3(frame).distanceTo(tangent), 0)
      near(new Vector3(0, -1, 0).applyMatrix3(frame).distanceTo(gravity), 0)
      assert.ok(Math.abs(angle - previous) < 0.025)
      previous = angle
      assert.equal(cityAngle(lap, s, true), 0)
    }
  }
  const p = track.at(697)
  orientCity(frame, gravity, p, cityAngle(2, 697, false))
  near((gravity.x * p.rx + gravity.z * p.rz) / Math.hypot(p.rx, p.rz), -1)
  near(gravity.y, 0)
  near(dreamRoll(3, 2720), 0)
  for (const s of [1789, 2720, track.length]) {
    orientCity(frame, gravity, track.at(s), cityAngle(3, s, false))
    near(gravity.y, 1)
  }
  orientCity(frame, gravity, track.at(0), cityAngle(0, 0, false))
  near(gravity.y, -1)
  near(fallProgress(0.6), 0)
  near(fallProgress(0.3), 0.5)
  near(fallProgress(0), 0)
})

test('road and rail vertices share the same contact frame across the start seam and every turn', () => {
  const track = trackFor(0)
  const samples = [0.1, 220, 480, 620, 691, 1174, 1490, 1750, 2010, 2330, 2640, track.length - 0.1]
  const xyz = []
  for (const s of samples) {
    for (const side of [-1, 1]) {
      const p = track.at(s, side * track.half)
      xyz.push(p.x, p.y, p.z, p.x, p.y + 4, p.z)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(xyz, 3))
  const bind = ribbonCoordinates(track)
  bind(geometry)
  const basis = geometry.getAttribute('aRibbon')
  const turns = geometry.getAttribute('aTurns')
  for (let i = 0; i < basis.count; i += 2) {
    const s = samples[Math.floor(i / 4)]
    near(track.delta(basis.getZ(i), s), 0, 0.0003)
    near(Math.abs(basis.getW(i)), track.half, 0.002)
    near(basis.getZ(i), basis.getZ(i + 1))
    near(turns.getX(i), dreamRoll(2, s), 0.001)
    near(turns.getY(i), dreamRoll(3, s), 0.001)
  }
  bind(geometry)
  assert.equal(geometry.getAttribute('aRibbon'), basis)
  geometry.dispose()
})

test('only automatic dream replay can roll the camera, and both gap views stay driver-relative', () => {
  const race = new Race(dreamSetup(), 1)
  const camera = new PerspectiveCamera(55, 16 / 9)
  const shoot = (lap: number, s: number, mode = 0, reduced = false) => {
    race.lap = lap
    race.player.place((lap - 1) * race.track.length + s, 4.5)
    positionReplayCamera(camera, race, mode, 17.3, reduced)
    return new Vector3(0, 1, 0).applyQuaternion(camera.quaternion).y
  }
  near(shoot(2, 697), 0)
  assert.ok(shoot(3, 1789) < -0.98)
  for (const s of [697, 2357]) assert.ok(shoot(3, s) > 0.7)
  for (const [lap, s] of [
    [2, 697],
    [3, 1789],
  ]) {
    assert.ok(shoot(lap, s, 0, true) > 0.95)
    for (const mode of [1, 2, 3]) assert.ok(shoot(lap, s, mode) > 0.7)
  }
})

test('the blue sign resolves one missing note in the key of each soundtrack', () => {
  for (const song of [0, 1, 2]) {
    const full = dreamPhrase(1, song)
    const glass = dreamPhrase(2, song)
    const partial = dreamPhrase(3, song)
    const last = dreamPhrase(4, song)
    assert.deepEqual(
      full.map(n => n.after),
      [0, 0.18, 0.36]
    )
    assert.ok(full[0].hz < full[1].hz && full[1].hz < full[2].hz)
    assert.deepEqual(
      glass.map(n => n.hz),
      full.map(n => n.hz)
    )
    assert.deepEqual(
      glass.map(n => n.behindGlass),
      [false, false, true]
    )
    assert.deepEqual(partial, full.slice(0, 2))
    assert.equal(last.length, 1)
    assert.equal(last[0].hz, full[2].hz)
    assert.equal(last[0].after, 0)
    assert.ok(last[0].length > full[2].length)
  }
})

test('dream runs cannot alter XP, cup, medals, garage or a personal ghost even through finishEvent', () => {
  const p = defaultProfile()
  p.xp = 2999
  p.cup = newSeason(2, 1)
  p.garage[2].paint = 3
  const record = { value: 49, time: 49, car: 2, medal: 3, date: 10 }
  p.records['0-time'] = record
  p.archive['1-time'] = record
  const data = new Map([
    [ghostKey(0), 'personal best'],
    [legacyKey, 'preserve'],
  ])
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
  }
  assert.ok(saveProfile(p, storage))
  const before = structuredClone({ p, data })
  const race = new Race(dreamSetup(), 0)
  while (!race.result && race.elapsed < 180) race.step(testDriver(race, false, true, 5))
  assert.ok(race.result)
  const reward = finishEvent(p, race.result, race.length, storage, 5000)
  assert.deepEqual(reward, { record: false, xp: 0, bonus: 0, prev: undefined, levelUp: false, saved: true })
  assert.deepEqual({ p, data }, before)
  assert.deepEqual(medals(p), [19, 0, 0, 1])
  assert.deepEqual(medals(p, true), [11, 0, 0, 1])
  assert.equal(bestFor(p, 0, 'dream'), undefined)
  const malformed = {
    ...p,
    event: { ...dreamSetup(2), laps: 1, course: 2 },
    records: { ...p.records, '0-dream': record },
  }
  data.set(profileKey, JSON.stringify(malformed))
  assert.deepEqual(loadProfile(false, storage), { ...p, event: dreamSetup(2) })
})
