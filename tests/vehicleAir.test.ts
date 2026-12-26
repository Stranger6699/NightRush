import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Quaternion, Vector3, Vector4 } from 'three'
import { cars } from '../src/game/catalog'
import { Race } from '../src/game/race'
import { poseBike } from '../src/graphics/bikePose'
import { airProfile, carGeometry, emitters } from '../src/graphics/body'
import { profiles } from '../src/showroom/models/chassis'
import { airGlow, jetAxis, jetMount, travelVector, windSlope } from '../src/graphics/vehicleAir'

test('the airflow clears the mirrors, cockpit and rear wing of each detailed model', () => {
  for (const model of cars.keys()) {
    const bounds = airProfile(model)
    assert.equal(airProfile(model), bounds)
    const { body, glass } = carGeometry(model)
    const p = profiles[model]
    for (const part of [body, glass]) {
      const pos = part.getAttribute('position')
      for (let i = 0; i < pos.count; i++) {
        const z = pos.getZ(i)
        assert.ok(Math.abs(pos.getX(i)) <= bounds.width && Math.abs(z) <= bounds.length)
        assert.ok(pos.getY(i) <= (z > p.rearAxle ? bounds.exit : bounds.crown))
      }
    }
    assert.ok(bounds.width >= p.trackHalf + p.tireHalfWidth)
  }
  assert.ok(airProfile(5).exit > airProfile(5).crown)
  assert.ok(airProfile(8).width < airProfile(0).width)
})

test('the wake follows relative wind on both sides of a drift and across a bank', () => {
  const { player } = new Race({ course: 0, mode: 'time', laps: 1, difficulty: 1 }, 0)
  player.speed = 76
  player.heading = 0.73
  const bank = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 1.1)
  const vector = new Vector3()
  const expected = new Vector3(Math.sin(player.heading), 0, -Math.cos(player.heading)).applyQuaternion(bank)
  for (const slip of [-0.64, -0.29, 0, 0.29, 0.64]) {
    player.slip = slip
    const root = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -player.yaw).premultiply(bank)
    travelVector(vector, player, root)
    assert.ok(Math.abs(vector.length() - player.speed) < 1e-10)
    assert.ok(vector.normalize().distanceTo(expected) < 1e-10)
    const wind = new Vector3(windSlope(slip), 0, 1).normalize().applyQuaternion(root)
    assert.ok(wind.add(expected).length() < 1e-10)
    const port = jetAxis(vector, player, -1).x
    const starboard = jetAxis(vector, player, 1).x
    const drift = (port + starboard) * 0.5
    assert.ok(port < starboard && Math.sign(drift) === Math.sign(slip))
    if (slip) assert.ok(Math.abs(drift) < Math.abs(windSlope(slip)))
  }
})

test('leaning the H1 projects each exhaust bank from its own height and angle', () => {
  const { player } = new Race({ course: 0, mode: 'time', laps: 1, difficulty: 1 }, 8)
  const frame = new Group()
  const { exhaustX, exhaustY, exhaustZ } = emitters[8]
  const mount = new Vector4(exhaustX, exhaustY, exhaustZ, 1)
  const scratch = new Vector3()
  const left = new Vector4(),
    right = new Vector4()
  for (const sign of [-1, 1]) {
    Object.assign(player, { speed: 70, lean: sign * 0.08, slip: sign * 0.39, suspension: 0.02 })
    poseBike(frame, 2, false, player)
    frame.updateMatrixWorld()
    for (const side of [-1, 1]) {
      const bank = side < 0 ? left : right
      jetMount(bank, scratch, frame, mount, player, side)
      const nozzle = new Vector3(side * exhaustX, exhaustY, exhaustZ).applyMatrix4(frame.matrixWorld)
      const axis = jetAxis(new Vector3(), player, side).transformDirection(frame.matrixWorld)
      assert.ok(nozzle.distanceTo(new Vector3(bank.x, bank.y, bank.z)) < 1e-8)
      assert.ok(Math.abs(bank.w - axis.x / axis.z) < 1e-8)
    }
    assert.ok((left.y - right.y) * sign > 0.3)
    assert.deepEqual(mount.toArray(), [exhaustX, exhaustY, exhaustZ, 1])
  }
})

test('the air glow builds with forward speed and saturates at racing speed', () => {
  assert.equal(airGlow(-10), 0)
  assert.equal(airGlow(0), 0)
  assert.ok(airGlow(5) < airGlow(18) && airGlow(18) < airGlow(32))
  assert.ok(airGlow(32) < airGlow(66) && airGlow(66) < airGlow(82))
  assert.equal(airGlow(120), 1)
})
