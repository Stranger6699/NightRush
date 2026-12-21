import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, InstancedBufferGeometry, Mesh, Uniform, Vector3 } from 'three'
import { isHoverBike } from '../src/game/catalog'
import { Race } from '../src/game/race'
import { emitters } from '../src/graphics/body'
import { BoostEnvelope } from '../src/graphics/boost'
import { LightTrails } from '../src/graphics/lightTrails'
import { Prediction } from '../src/net/prediction'

function scene(model = 0) {
  return setup(new Race({ course: 0, mode: 'time', laps: 1, difficulty: 1 }, model))
}

function setup(race: Race) {
  const world = { fx: new Group(), theme: 0, uniforms: { uTunnel: new Uniform(0) } }
  const trails = new LightTrails(world)
  const models = race.all.map(d => {
    const root = new Group(),
      frame = new Group()
    root.add(frame)
    d.speed = 80
    d.boosting = true
    return {
      root,
      frame,
      model: d.model,
      hovering: isHoverBike(d.model),
      visibility: 1,
      boost: new BoostEnvelope(),
    }
  })
  const mesh = world.fx.children[0]
  assert.ok(mesh instanceof Mesh)
  const g = mesh.geometry
  assert.ok(g instanceof InstancedBufferGeometry)
  const draw = (dt: number, reduced = false, low = false) => {
    race.elapsed += dt
    for (const [i, car] of models.entries()) {
      car.boost.update(race.all[i], dt, reduced)
      car.root.position.z -= race.all[i].speed * dt
      car.root.updateMatrixWorld()
    }
    trails.update(models, race, dt, reduced, low)
  }
  return { race, models, trails, draw, g, world }
}

test('the trail starts on each banked lamp and covers the same distance at different replay rates', () => {
  for (const model of emitters.keys()) {
    let length = 0
    for (const hz of [20, 60, 120, 480]) {
      const { race, models, trails, draw, g } = scene(model)
      const frame = models[0].frame
      frame.rotation.set(0.03, 0.125, -0.31)
      const state = race.player.captureDrive()
      for (let i = 0; i < hz / 2; i++) draw(1 / hz)
      assert.deepEqual(race.player.captureDrive(), state)
      assert.equal(g.instanceCount, 2)
      const [x, y, z] = emitters[model].rear
      for (let k = 0; k < 2; k++) {
        const lamp = new Vector3(k ? x : -x, y, z).applyMatrix4(frame.matrixWorld)
        const start = new Vector3().fromBufferAttribute(g.getAttribute('aHead'), k)
        const end = new Vector3().fromBufferAttribute(g.getAttribute('aTail'), k)
        assert.ok(lamp.distanceTo(start) < 0.00001)
        assert.ok(end.z > start.z + 1 && end.z < start.z + 2.3)
        if (!length) length = end.distanceTo(start)
        assert.ok(Math.abs(length - end.distanceTo(start)) < 0.00001)
      }
      trails.dispose()
    }
  }
})

test('a frozen bend preserves the lamp path, cuts and reduced motion leave no stale line', () => {
  const { race, models, draw, g, trails } = scene()
  const car = models[0]
  race.player.brake = 1
  race.player.boosting = false
  for (let i = 0; i < 18; i++) {
    car.root.position.x = 0.003 * i * i
    draw(1 / 120)
  }
  const head = g.getAttribute('aHead'),
    curve = g.getAttribute('aControl'),
    end = g.getAttribute('aTail')
  assert.ok(curve.getX(0) < (head.getX(0) + end.getX(0)) / 2 - 0.002)
  const saved = curve.array.slice()
  draw(0)
  assert.equal(g.instanceCount, 2)
  assert.deepEqual(curve.array, saved)
  car.root.position.x -= 6
  draw(1 / 60)
  assert.equal(g.instanceCount, 0)
  draw(1 / 60)
  assert.equal(g.instanceCount, 2)
  // A backwards correction smaller than a teleport still breaks history.
  car.root.position.z += race.player.speed / 60 + 0.17
  draw(1 / 60)
  assert.equal(g.instanceCount, 0)
  draw(1 / 60)
  assert.equal(g.instanceCount, 2)
  race.elapsed -= 0.2
  draw(1 / 60)
  assert.equal(g.instanceCount, 0)
  draw(1 / 60)
  assert.equal(g.instanceCount, 2)
  draw(0, true)
  draw(1 / 60)
  assert.equal(g.instanceCount, 0)
  draw(1 / 60)
  assert.equal(g.instanceCount, 2)
  trails.reset()
  assert.equal(g.instanceCount, 0)
  trails.dispose()
})

test('a photo taken from the cockpit reveals the same frozen lamp paths as a chase shot', () => {
  const cockpit = scene()
  const chase = scene()
  cockpit.models[0].root.visible = false
  for (let i = 0; i < 8; i++) {
    cockpit.draw(1 / 120)
    chase.draw(1 / 120)
    assert.equal(cockpit.g.instanceCount, 0)
  }
  cockpit.models[0].root.visible = true
  cockpit.draw(0)
  assert.equal(cockpit.g.instanceCount, 2)
  for (const name of ['aHead', 'aControl', 'aTail'])
    assert.deepEqual(cockpit.g.getAttribute(name).array, chase.g.getAttribute(name).array)
  cockpit.trails.dispose()
  chase.trails.dispose()
})

test('lapped online cars share lamp trails only on a common Dream road surface', () => {
  const { race } = new Prediction(
    { courseId: 'sunset', mode: 'dream', laps: 3 },
    [
      { playerId: 'a', name: 'A', seat: 1, car: 'R7', ready: true, loaded: true, online: true, ping: 8 },
      { playerId: 'b', name: 'B', seat: 2, car: 'H1', ready: true, loaded: true, online: true, ping: 8 },
    ],
    'a'
  )
  const { models, draw, g, trails } = setup(race)
  const other = race.all[1]
  race.lap = 2
  other.online!.lap = 3
  const station = (s: number) => {
    race.player.s = race.track.length + s - 8
    other.s = 2 * race.track.length + s
    models[1].visibility = race.surfaceVisibility(other)
    models[1].root.visible = !!models[1].visibility
  }
  station(100)
  draw(1 / 60)
  draw(1 / 60)
  assert.equal(g.instanceCount, 4)
  station(race.dream!.layout.ceiling.end)
  draw(1 / 60)
  assert.equal(g.instanceCount, 2)
  station(100)
  draw(1 / 60)
  assert.equal(g.instanceCount, 2)
  draw(1 / 60)
  assert.equal(g.instanceCount, 4)
  trails.dispose()
})

test('one reusable draw respects opponent visibility, retirements, quality and disposal', () => {
  const { race, models, draw, g, trails, world } = setup(
    new Race({ course: 0, mode: 'race', laps: 1, difficulty: 1 }, 0)
  )
  race.all.forEach((d, i) => {
    d.s = [0, 6, 14, 22, 45, 59][i]
  })
  models[1].visibility = 0.5
  draw(1 / 60)
  draw(1 / 60)
  assert.equal(world.fx.children.length, 1)
  assert.equal(g.instanceCount, 12)
  const head = g.getAttribute('aHead')
  assert.equal(head.getW(2), head.getW(0) * 0.5)
  const full = g.drawRange.count
  draw(1 / 60, false, true)
  assert.equal(g.instanceCount, 8)
  assert.equal(g.drawRange.count, full / 2)
  models[0].root.visible = false
  race.all[1].eliminatedAt = race.elapsed
  race.all[2].rescueRemaining = 0.4
  race.all[3].speed = -5
  draw(1 / 60, false, true)
  assert.equal(g.instanceCount, 0)
  let freed = false
  g.addEventListener('dispose', () => {
    freed = true
  })
  trails.dispose()
  assert.equal(world.fx.children.length, 0)
  assert.ok(freed)
})
