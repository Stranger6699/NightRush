import assert from 'node:assert/strict'
import test from 'node:test'
import { Quaternion, Vector3, Vector4 } from 'three'
import { standardCourses, dreamSetup } from '../src/game/catalog'
import { dreamLayout, dreamRoll } from '../src/game/dream'
import { mod, smooth } from '../src/game/math'
import { Race } from '../src/game/race'
import type { Track } from '../src/game/track'
import { ribbonAngle, rivalBank } from '../src/graphics/dreamFrame'
import { aboveTraffic } from '../src/graphics/replayCamera'

// Sample an actual lane in the same coordinates as dreamRibbon.glsl. This
// is independent of the chassis rotation, including on graded bridge spans.
function deck(track: Track, frame: Vector4, s: number, lane: number) {
  const p = track.at(s)
  const local = mod(s, track.length)
  const distance = Math.abs(local - frame.y)
  const blend = smooth(4, 17, Math.min(distance, track.length - distance))
  const angle = (dreamRoll(frame.x, local, dreamLayout(track)) - frame.z) * blend
  const side = new Vector3(p.rx, 0, p.rz)
  const up = new Vector3(-p.rz, 0, p.rx).normalize().multiplyScalar(Math.sin(p.pitch))
  up.y = Math.cos(p.pitch)
  return new Vector3(p.x, p.y, p.z)
    .addScaledVector(side, lane * Math.cos(angle))
    .addScaledVector(up, lane * side.length() * Math.sin(angle))
}

for (const [course, map] of standardCourses.entries())
  test(map.en + ' · all five rivals follow their own part of the twisting road ahead and behind', () => {
    const race = new Race(dreamSetup(1, course), 0)
    const track = race.track
    const layout = race.dream!.layout
    const rotation = new Quaternion()
    const shift = new Vector3()
    for (const lap of [2, 3]) {
      for (const { start, end } of layout.surfaces[lap - 1]) {
        const player = (start + end) / 2
        const frame = new Vector4(lap, player, dreamRoll(lap, player, layout), track.length)
        for (const [i, car] of race.rivals.entries()) {
          const offset = [-5.8, 4, 2, -3.5, 6][i]
          car.place((lap - 1) * track.length + player + [-70, -12, 3, 14, 52][i], offset)
          const centre = new Vector3(car.x, car.y, car.z)
          const tilted = rivalBank(rotation, shift, car, frame)
          const actual = centre.applyQuaternion(rotation).add(shift)
          assert.ok(actual.distanceTo(deck(track, frame, car.s, offset)) < 1e-7)
          assert.equal(tilted, i !== 2)
          // The axle direction follows the transverse line of the deck.
          const p = track.at(car.s)
          const axle = new Vector3(p.rx, 0, p.rz).applyQuaternion(rotation)
          assert.ok(
            actual
              .clone()
              .add(axle)
              .distanceTo(deck(track, frame, car.s, offset + 1)) < 1e-7
          )
          // Farther out on a bank the front and rear wheels sit at different
          // heights. A body that only rolls around the road would float.
          const forward = new Vector3(p.rz, Math.tan(p.pitch), -p.rx).normalize().applyQuaternion(rotation)
          const road = deck(track, frame, car.s + 1.4, offset).sub(deck(track, frame, car.s - 1.4, offset))
          assert.ok(Math.abs(road.dot(axle.cross(forward))) < 0.04)
          const reduced = frame.clone().setX(0)
          assert.equal(rivalBank(rotation, shift, car, reduced), false)
          assert.equal(shift.length(), 0)
          assert.equal(rotation.w, 1)
          assert.equal(ribbonAngle(track, reduced, car.s), 0)
        }
      }
    }
  })

test('a camera crossing the line clears a neighbour but ignores lapped and falling cars', () => {
  const race = new Race(dreamSetup(), 0)
  const { track, player, rivals } = race
  const r = rivals[0]
  player.place(track.length - 6)
  const lens = track.at(track.length + 2, 4)
  r.place(track.length + 2, 4)
  assert.equal(aboveTraffic(race, lens, 1.1), 2.9)
  r.rescueRemaining = 0.3
  assert.equal(aboveTraffic(race, lens, 1.1), 1.1)
  r.rescueRemaining = 0
  r.place(2, 4)
  assert.equal(aboveTraffic(race, lens, 1.1), 1.1)
})
