import assert from 'node:assert/strict'
import test from 'node:test'
import { BufferGeometry, Float32BufferAttribute, Matrix3, PerspectiveCamera, Vector3 } from 'three'
import { dreamPhrase } from '../src/audio/cues'
import { standardCourses, dreamSetup } from '../src/game/catalog'
import { newSeason } from '../src/game/championship'
import { dreamLayout, dreamRoll } from '../src/game/dream'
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
import {
  cityAngle,
  fallProgress,
  orientCity,
  ribbonCoordinates,
  rollDrivingCamera,
} from '../src/graphics/dreamFrame'
import { positionReplayCamera } from '../src/graphics/replayCamera'
import { testDriver } from './driver'

function near(a: number, b: number, tolerance = 1e-8) {
  assert.ok(Math.abs(a - b) <= tolerance, String(a) + ' vs ' + b)
}

for (const [course, map] of standardCourses.entries())
  test(map.en + ' · city and gravity rotate around the graded road tangent', () => {
    const track = trackFor(course, true)
    const layout = dreamLayout(track)
    const frame = new Matrix3()
    const gravity = new Vector3()
    for (const lap of [1, 2, 3]) {
      let previous = 0
      for (let s = 0; s < track.length; s += 2) {
        const p = track.at(s)
        const angle = cityAngle(lap, s, false, layout)
        const tangent = new Vector3(p.rz, Math.tan(p.pitch) * Math.hypot(p.rx, p.rz), -p.rx).normalize()
        orientCity(frame, gravity, p, angle)
        near(frame.determinant(), 1)
        near(gravity.length(), 1)
        near(gravity.dot(tangent), -Math.sin(p.pitch))
        near(tangent.clone().applyMatrix3(frame).distanceTo(tangent), 0)
        near(new Vector3(0, -1, 0).applyMatrix3(frame).distanceTo(gravity), 0)
        assert.ok(Math.abs(angle - previous) < 0.025)
        previous = angle
        assert.equal(cityAngle(lap, s, true, layout), 0)
      }
    }
    const sign = track.pads[layout.signPad].s
    const p = track.at(sign)
    orientCity(frame, gravity, p, cityAngle(2, sign, false, layout))
    near((gravity.x * p.rx + gravity.z * p.rz) / Math.hypot(p.rx, p.rz), -Math.cos(p.pitch))
    near(gravity.y, -(Math.sin(p.pitch) ** 2))
    near(dreamRoll(3, layout.home.end, layout), 0)
    for (const s of [(layout.ceiling.end + layout.descent.start) / 2, layout.home.end, track.length]) {
      const point = track.at(s)
      orientCity(frame, gravity, point, cityAngle(3, s, false, layout))
      near(gravity.y, Math.cos(2 * point.pitch))
    }
    orientCity(frame, gravity, track.at(0), cityAngle(0, 0, false, layout))
    near(gravity.y, -1)
    near(fallProgress(0.6), 0)
    near(fallProgress(0.3), 0.5)
    near(fallProgress(0), 0)
  })

for (const [course, map] of standardCourses.entries())
  test(
    map.en + ' · deck, rail and tyre marks follow the same slope and bank across the start seam and every turn',
    () => {
      const track = trackFor(course, true)
      const layout = dreamLayout(track)
      const samples = [
        0.1,
        ...layout.surfaces[2].flatMap(({ start, end }) => [start, (start + end) / 2, end]),
        ...layout.gaps.flatMap(({ start, end }) => [start, end]),
        track.length - 0.1,
      ]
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
        near(turns.getX(i), dreamRoll(2, s, layout), 0.001)
        near(turns.getY(i), dreamRoll(3, s, layout), 0.001)
        near(turns.getZ(i), track.at(s).y, 0.0001)
        near(turns.getW(i), Math.sin(track.at(s).pitch), 0.0001)
      }
      bind(geometry)
      assert.equal(geometry.getAttribute('aRibbon'), basis)
      // Updating a tread segment must not move either neighbouring segment.
      const old = basis.getZ(5)
      const next = basis.getZ(12)
      const { start, end } = layout.ceiling
      const mid = (start + end) / 2
      const p = track.at(mid, -2.5)
      for (let i = 6; i < 12; i++) geometry.getAttribute('position').setXYZ(i, p.x, p.y + 0.023, p.z)
      bind(geometry, 6, 6)
      assert.equal(basis.getZ(5), old)
      assert.equal(basis.getZ(12), next)
      for (let i = 6; i < 12; i++) {
        near(basis.getZ(i), mid, 0.0003)
        near(basis.getW(i), -2.5, 0.0001)
        near(turns.getY(i), (3 * Math.PI) / 4, 0.0001)
      }
      geometry.dispose()
    }
  )

for (const [course, map] of standardCourses.entries())
  test(map.en + ' · live camera shows the car on the right wall, overhead and back on the ground', () => {
    const layout = dreamLayout(trackFor(course, true))
    const { wall, ceiling, descent, home } = layout
    for (const [lap, s, degrees] of [
      [1, wall.end, 0],
      [2, (wall.start + wall.end) / 2, 45],
      [2, wall.end, 90],
      [2, descent.end, 0],
      [3, (ceiling.start + ceiling.end) / 2, 135],
      [3, ceiling.end, 180],
      [3, descent.end, 90],
      [3, home.end, 0],
    ]) {
      for (const rear of [false, true]) {
        const camera = new PerspectiveCamera(60, 16 / 9)
        if (rear) camera.rotateY(Math.PI)
        rollDrivingCamera(camera, dreamRoll(lap, s, layout), rear, true)
        const bottom = new Vector3(0, -1, 0).applyQuaternion(camera.quaternion.clone().invert())
        const angle = ((rear ? -degrees : degrees) * Math.PI) / 180
        near(bottom.x, Math.sin(angle))
        near(bottom.y, -Math.cos(angle))
      }
    }
  })

test('the cockpit framing offset rotates with the seat without changing the aspect ratio', () => {
  const camera = new PerspectiveCamera(63, 16 / 9)
  for (const angle of [Math.PI / 2, Math.PI]) {
    camera.quaternion.identity()
    camera.setViewOffset(1280, 720, 0, 0.12 * 720, 1280, 720)
    rollDrivingCamera(camera, angle, false, false)
    camera.updateMatrixWorld()
    const centre = new Vector3(0, 0, -1).project(camera)
    near(camera.aspect, 16 / 9)
    near(centre.x * camera.aspect, -0.24 * Math.sin(angle))
    near(centre.y, 0.24 * Math.cos(angle))
  }
})

for (const [course, map] of standardCourses.entries())
  test(map.en + ' · automatic replay rolls at landmarks and keeps both gaps driver-relative', () => {
    const race = new Race(dreamSetup(1, course), 1)
    const { signPad, splitPad, ceiling, descent } = race.dream!.layout
    const first = race.track.pads[signPad].s
    const second = race.track.pads[splitPad].s
    const inverted = (ceiling.end + descent.start) / 2
    const camera = new PerspectiveCamera(55, 16 / 9)
    const shoot = (lap: number, s: number, mode = 0, reduced = false) => {
      race.lap = lap
      race.player.place((lap - 1) * race.track.length + s, 4.5)
      positionReplayCamera(camera, race, mode, 17.3, reduced)
      return new Vector3(0, 1, 0).applyQuaternion(camera.quaternion).y
    }
    near(shoot(2, first), 0)
    assert.ok(shoot(3, inverted) < -0.98)
    for (const s of [first, second]) assert.ok(shoot(3, s) > 0.7)
    for (const [lap, s] of [
      [2, first],
      [3, inverted],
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
  assert.deepEqual(medals(p), [20, 0, 0, 1])
  assert.deepEqual(medals(p, true), [11, 0, 0, 1])
  assert.equal(bestFor(p, 0, 'dream'), undefined)
  const malformed = {
    ...p,
    event: { ...dreamSetup(2), laps: 1, course: 2 },
    records: { ...p.records, '0-dream': record },
  }
  data.set(profileKey, JSON.stringify(malformed))
  assert.deepEqual(loadProfile(false, storage), { ...p, event: dreamSetup(2, 2) })
})
