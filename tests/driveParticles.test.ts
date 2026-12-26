import assert from 'node:assert/strict'
import test from 'node:test'
import { Color, DataTexture, Group, Vector3 } from 'three'
import { isHoverBike } from '../src/game/catalog'
import { trackFor } from '../src/game/track'
import { Vehicle } from '../src/game/vehicle'
import { emitters } from '../src/graphics/body'
import { DriveParticles } from '../src/graphics/driveParticles'
import { jetAxis } from '../src/graphics/vehicleAir'
import { profiles } from '../src/showroom/models/chassis'

// A uniform puddle keeps the emission rate constant across frame cadences.
const noise = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
const down = new Vector3(0, -1, 0)

function fixture(course: number, model = 0) {
  const driver = new Vehicle(trackFor(course), model, 0, 'Test')
  driver.speed = 80
  const root = new Group()
  const frame = new Group()
  root.add(frame)
  const car = {
    model,
    root,
    frame,
    footprint: root.matrixWorld,
    hovering: isHoverBike(model),
    visibility: 1,
    boostTint: new Color(0, 0.42, 1),
  }
  return { driver, car }
}

const live = (p: DriveParticles) => Array.from({ length: p.count }, (_, i) => p.at(i))

test('boost flecks reuse each car’s paint tint independently and clear on reduced motion', () => {
  const p = new DriveParticles(noise, 64)
  const { car, driver } = fixture(1)
  driver.boosting = true
  car.boostTint.setRGB(1, 0, 0)
  p.emit(car, driver, 0, 0.1, 1, false, false, 0, false)
  const red = p.at(0).tint
  assert.ok(live(p).every(f => f.tint === red))
  car.boostTint.setRGB(0, 1, 0)
  p.emit(car, driver, 1, 0.1, 1, false, false, 0, false)
  const green = p.at(p.count - 1).tint
  assert.ok(red[0] > 1 && red[1] > 0 && red[2] > red[1])
  assert.ok(green[1] > 1 && green[0] > 0 && green[2] > green[0])
  p.advance(0.1, down, false, true)
  assert.equal(p.count, 0)
  car.boostTint.setRGB(0, 0, 1)
  p.emit(car, driver, 0, 0.1, 1, false, false, 0, false)
  const blue = p.at(0).tint
  assert.equal(blue, red)
  assert.ok(blue[2] > 1 && blue[0] < blue[1])
})

test('rain, tunnel and reduced motion switches cut the right layers without advancing a frozen frame', () => {
  const p = new DriveParticles(noise, 300)
  const { car, driver } = fixture(0)
  driver.boosting = true
  p.emit(car, driver, 0, 0.1, 1, true, false, 0, false)
  p.advance(0.1, down, true, false)
  const all = live(p)
  assert.ok(all.some(f => f.kind === 2 && f.light > 0))
  assert.ok(all.some(f => f.kind >= 4 && f.kind < 5 && f.light > 0))
  const ions = all.filter(f => f.kind === 2.125)
  assert.ok(ions.length > 0 && ions.length < all.length / 4)
  const frozen = ions.map(f => f.p.clone())
  p.advance(0, down, false, false)
  assert.equal(p.count, ions.length)
  assert.deepEqual(
    ions.map(f => f.p),
    frozen
  )
  p.advance(0, down, false, true)
  assert.equal(p.count, 0)
  p.emit(car, driver, 0, 0.1, 1, true, true, 0, false)
  assert.ok(p.count > 0 && p.count < all.length / 2)
  assert.ok(live(p).every(f => f.kind >= 4 && f.kind < 5))
  p.reset()
  driver.boosting = false
  const [start, end] = driver.track.course.tunnels[0]
  driver.place(0.5 * (start + end) * driver.track.length)
  p.emit(car, driver, 0, 0.1, 1, true, false, 0, false)
  assert.equal(p.count, 0)
})

test('the thin wet film lifts from each moving shoulder, with no stationary fan', () => {
  const shallow = new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1)
  const p = new DriveParticles(shallow, 192)
  const dt = 0.19
  for (let model = 0; model < profiles.length; model++) {
    const { car, driver } = fixture(0, model)
    if (car.hovering) continue
    const { frontAxle, rearAxle, radius, trackHalf, tireHalfWidth } = profiles[model]
    const contacts = (speed: number) => {
      p.reset()
      driver.speed = speed
      p.emit(car, driver, 0, dt, 1, true, false, 0, false)
      return new Set(
        live(p)
          .filter(f => f.kind >= 4 && f.kind < 5)
          .map(f => {
            const x = Math.abs(f.p.x) - trackHalf
            const z = f.p.z - (dt + f.age) * speed
            const axle = z < 0 ? frontAxle : rearAxle
            assert.ok(x > tireHalfWidth / 2 && x < tireHalfWidth)
            assert.ok(z > axle && z < axle + radius)
            assert.ok(f.p.y > 0 && f.p.y < radius / 2)
            return Math.sign(f.p.x) * (z < 0 ? 2 : 1)
          })
      )
    }
    assert.equal(contacts(0).size, 0)
    assert.deepEqual(contacts(12), new Set([-1, 1]))
    assert.deepEqual(contacts(45), new Set([-1, 1, -2, 2]))
  }
})

test('only rear spray picks up the emitting car’s own jet light', () => {
  const p = new DriveParticles(noise, 300)
  const { car, driver } = fixture(0)
  driver.boosting = true
  for (const slot of [0, 5]) {
    const start = p.count
    p.emit(car, driver, slot, 0.1, 1, true, false, 0, false)
    const water = live(p)
      .slice(start)
      .filter(f => f.kind === 2 || f.kind >= 4)
    assert.ok(water.some(f => f.light === slot + 1))
    assert.ok(water.some(f => f.light === 0))
    assert.ok(water.every(f => f.light === 0 || f.light === slot + 1))
  }
})

test('the H1 scatters water but never burns rubber, and frozen lanes throw powder on later laps', () => {
  const p = new DriveParticles(noise, 300)
  const count = (course: number, model: number, offset = 0, storm = false, skid = 0) => {
    p.reset()
    const { car, driver } = fixture(course, model)
    driver.place(driver.track.length + 410, offset)
    driver.brake = skid
    car.root.position.set(driver.x, driver.y, driver.z)
    car.root.rotation.y = -driver.yaw
    car.root.updateMatrixWorld()
    p.emit(car, driver, 0, 0.1, 1, true, false, skid, storm)
    return p.count
  }
  assert.equal(count(1, 0), 0)
  assert.ok(count(1, 0, 0, false, 1) > 0)
  assert.ok(live(p).every(f => f.kind >= 3 && f.kind < 4 && f.light < 0))
  assert.equal(count(1, 8, 0, false, 1), 0)
  assert.ok(count(0, 8) > 0)
  assert.equal(count(4, 0, 4, false), 0)
  assert.equal(count(4, 0, -4, true), 0)
  assert.ok(count(4, 0, 4, true) > 0)
  assert.ok(live(p).some(f => f.kind >= 5))
  assert.ok(count(4, 0, -1.5, true) > 0)
  assert.ok(live(p).every(f => f.kind === 2 || f.kind >= 5))
})

test('all exhaust banks release particles at their moving mounts, with a bounded reusable pool', () => {
  const p = new DriveParticles(noise, 4)
  for (const [model, { outlets }] of emitters.entries()) {
    p.reset()
    const { car, driver } = fixture(1, model)
    driver.boosting = true
    driver.slip = model % 2 ? -0.5 : 0.5
    car.root.rotation.y = -driver.slip
    car.frame.position.set(0, 0.14, -0.02)
    car.frame.rotation.z = 0.18
    car.root.updateMatrixWorld()
    const step = 0.1
    p.emit(car, driver, 0, step, 1, false, false, 0, false)
    assert.equal(p.count, 4)
    for (const f of live(p)) {
      const born = f.p.clone()
      born.z -= (f.age + step) * driver.speed
      car.frame.worldToLocal(born)
      const side = Math.sign(born.x)
      const axis = jetAxis(new Vector3(), driver, side)
      assert.ok(
        outlets.some(([x, y, z]) => {
          const d = born.z - z
          return (
            d > 0.4 &&
            d < 0.82 &&
            Math.abs(born.x - side * x - axis.x * d) < 1e-8 &&
            Math.abs(born.y - y - axis.y * d) < 1e-8
          )
        })
      )
    }
    const pool = new Set(live(p))
    p.advance(1, down, false, false)
    assert.equal(p.count, 0)
    driver.slip = car.root.rotation.y = 0
    car.root.updateMatrixWorld()
    driver.impactSide = 1
    p.sparks(car, driver, 1, 1)
    assert.equal(p.count, 4)
    assert.ok(live(p).every(f => pool.has(f) && f.kind === 2.25 && f.p.x > 0 && f.v.x <= 0))
  }
})

test('sub-frame emission ages, drag and gravity agree across drawing cadences on a bank', () => {
  const { car, driver } = fixture(0)
  car.root.rotation.z = Math.PI / 2
  car.root.updateMatrixWorld()
  const gravity = new Vector3(1, 0, 0)
  const ages = (frames: number) => {
    const p = new DriveParticles(noise, 300)
    for (let i = 0; i < frames; i++) {
      const step = 0.1 / frames
      p.emit(car, driver, 0, step, 1, true, false, 0, false)
      p.advance(step, gravity, true, false)
    }
    return live(p)
      .map(f => Math.round(f.age * 1e8))
      .sort((a, b) => a - b)
  }
  assert.deepEqual(ages(12), ages(3))
  const sample = (steps: number) => {
    const p = new DriveParticles(noise, 300)
    p.emit(car, driver, 0, 0.06, 1, true, false, 0, false)
    p.advance(0.06, gravity, true, false)
    for (let i = 0; i < steps; i++) p.advance(0.05 / steps, gravity, true, false)
    return live(p)
  }
  const single = sample(1)
  assert.ok(single.some(f => f.kind >= 4 && f.up.x < -0.99))
  for (const [i, f] of sample(6).entries()) {
    assert.ok(f.p.distanceTo(single[i].p) < 1e-9)
    assert.ok(f.v.distanceTo(single[i].v) < 1e-9)
  }
})

test('a slow frame at double replay speed keeps the sixth car spraying through a full puddle', () => {
  const { car, driver } = fixture(0)
  const p = new DriveParticles(noise, 1536)
  const step = 0.12 * 2
  driver.speed = 94
  driver.boosting = true
  for (let frame = 0; frame < 6; frame++) {
    for (let slot = 0; slot < 6; slot++) {
      car.root.position.x = slot * 64
      car.root.updateMatrixWorld()
      p.emit(car, driver, slot, step, 1, true, false, 1, false)
    }
    assert.ok(p.count <= 1536)
    p.advance(step, down, true, false)
    const fresh = live(p).filter(f => f.age < step)
    assert.equal(new Set(fresh.map(f => Math.round(f.p.x / 64))).size, 6)
  }
})
