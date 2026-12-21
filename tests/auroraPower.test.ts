import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3, Vector4 } from 'three'
import { buildingKey, fixtureKey, lampPower, nearbyArc } from '../src/game/auroraPower'
import { courses } from '../src/game/catalog'
import { lampStride } from '../src/game/roadLighting'
import { trackFor } from '../src/game/track'
import { AuroraGrid } from '../src/graphics/auroraGrid'
import { gondola, mountainStations } from '../src/graphics/auroraStations'
import { AuroraTerrain } from '../src/graphics/auroraTerrain'
import { emitters } from '../src/graphics/body'
import { Batch } from '../src/graphics/mesh'
import { mountCarLights } from '../src/graphics/roadSurface'
import { RouteLighting } from '../src/graphics/routeLighting'
import { fence, lightPole } from '../src/graphics/trackside'
import { tubeSection } from '../src/graphics/tunnel'

const track = trackFor(courses.findIndex(t => t.id === 'aurora'))
const first = fixtureKey(lampStride / 2, -1, false)
const second = fixtureKey(lampStride, 1, false)

test('each circuit retries in short independent bursts with long blackouts', () => {
  for (const key of [first, second, fixtureKey(1150, -1, true), buildingKey(track, 250)]) {
    for (const seed of [0, 237, 65535]) {
      const flashes: number[] = []
      let on = false,
        lit = 0
      for (let tick = -360; tick < 120 * 60; tick++) {
        const voltage = lampPower(key, tick / 120, seed)
        assert.ok(voltage >= 0 && voltage <= 1)
        if (voltage > 0.1 && !on) flashes.push(tick)
        on = voltage > 0.1
        if (on) lit++
      }
      assert.ok(lit > 120 && lit < 120 * 10)
      assert.ok(flashes.length > 16)
      for (let i = 3; i < flashes.length; i++) assert.ok(flashes[i] - flashes[i - 3] > 120)
    }
  }
  const levels = (key: number, seed: number) =>
    Array.from({ length: 240 }, (_, i) => lampPower(key, 25 + i / 30, seed))
  assert.notDeepEqual(levels(first, 12), levels(second, 12))
  assert.notDeepEqual(levels(first, 12), levels(first, 13))
})

test('the glow, car reflection, household feeder and road sample the same seekable breaker state', () => {
  const route = new RouteLighting(track, false)
  const grid = new AuroraGrid(route)
  const data = grid.texture.image.data!
  const fixtures = Array.from({ length: 4 }, () => new Vector4())
  const lamps = route.lamps.flat()
  assert.equal(new Set(lamps.map(l => l.key)).size, lamps.length)
  assert.ok(lamps.every(l => l.power === 1))
  grid.update(0, 167, false)
  const atStart = data.slice()
  assert.equal(data[first], 255)
  assert.ok(data[buildingKey(track, (track.step * lampStride) / 2)] >= 149)
  const blend = new Vector4()
  for (const [bank, lights] of route.lamps.entries()) {
    for (const lamp of lights) {
      assert.equal(data[lamp.key], Math.round(255 * lampPower(lamp.key, 0, 167)))
      route.sample(lamp.s, fixtures, blend)
      const magnitude = Math.abs(fixtures[bank * 2].w) + Math.abs(fixtures[bank * 2 + 1].w)
      assert.ok(Math.abs(magnitude - lamp.power) < 1e-6)
    }
  }
  const version = grid.texture.version
  grid.update(0, 167, false)
  assert.equal(grid.texture.version, version)
  grid.update(31.5, 167, false)
  assert.notDeepEqual(data, atStart)
  route.setQuality(true)
  grid.update(31.5, 167, true)
  assert.ok(data.every(x => x === 0) && lamps.every(l => !l.power))
  grid.update(0, 167, false)
  assert.deepEqual(data, atStart)
  grid.update(0, 5, false)
  assert.notDeepEqual(data, atStart)
  grid.dispose()
})

test('arc sound follows the right and left poles through countdown, lap wrap and reverse travel', () => {
  const left = (track.step * lampStride) / 2
  for (const lap of [-1, 0, 1, 2]) {
    const s = lap * track.length
    assert.equal(nearbyArc(track, s + left, 0, 0), -1)
    assert.equal(nearbyArc(track, s + 2 * left, -2.4, 0), 1)
    assert.equal(nearbyArc(track, s + track.length * 0.24, 0), 0)
  }
  assert.equal(nearbyArc(trackFor(0), left, 0), 0)
})

test('street and tunnel fittings carry their own channels while the amber markers stay independent', () => {
  const batch = new Batch()
  const post = lampStride / 2
  lightPole(batch, track.nodes[post], track, -1, post)
  const tunnel = 1150
  tubeSection(batch, track, tunnel, 0xabcc01, 0x246975, true)
  const start = batch.count
  fence(batch, track, post, -1, false, true, true)
  const geo = batch.geometry()
  const { surface, uv } = geo.attributes
  const keys = new Set<number>()
  let markers = 0
  for (let i = 0; i < surface.count; i++) {
    if (surface.getW(i) === 2 && uv.getY(i) < 0) keys.add(uv.getX(i))
    if (i >= start && surface.getW(i) === 20) {
      assert.ok(uv.getY(i) >= 0)
      markers++
    }
  }
  assert.deepEqual(keys, new Set([first, fixtureKey(tunnel, -1, true), fixtureKey(tunnel, 1, true)]))
  assert.ok(markers > 0)
  geo.dispose()
})

test('only failing lamps get circuit addresses and the pass keeps its normal textures and geometry', () => {
  const terrain = new AuroraTerrain(track, true)
  function blocks(danger: boolean) {
    const batches: Batch[] = []
    const { lifts } = mountainStations(track, terrain, b => batches.push(b), danger)
    for (const lift of lifts) batches.push(gondola(lift.key))
    return batches
  }
  const standard = blocks(false)
  const broken = blocks(true)
  assert.equal(broken.length, standard.length)
  const keys = new Set<number>()
  for (const [j, batch] of standard.entries()) {
    const a = batch.geometry()
    const b = broken[j].geometry()
    for (const name of ['position', 'normal', 'surface']) {
      assert.deepEqual(a.attributes[name].array, b.attributes[name].array)
    }
    const u = a.attributes.uv
    const v = b.attributes.uv
    for (let i = 0; i < u.count; i++) {
      assert.ok(u.getY(i) >= 0)
      if (v.getY(i) < 0) {
        assert.equal(b.attributes.surface.getW(i), 2)
        assert.equal(v.getX(i) % 4, 3)
        keys.add(v.getX(i))
      } else {
        assert.equal(u.getX(i), v.getX(i))
        assert.equal(u.getY(i), v.getY(i))
      }
    }
    a.dispose()
    b.dispose()
  }
  for (const s of [122, 250, 6270, 7720, 7870, 8020]) assert.ok(keys.has(buildingKey(track, s)))
  assert.ok(keys.size > 30)
})

test('each model casts both beams from its lamp housings and rivals preserve the player mount', () => {
  const mount = new Vector3()
  const offsets = new Vector4()
  for (const { front, rear } of emitters) {
    mountCarLights(offsets, front, rear, mount)
    assert.deepEqual(mount.toArray(), front)
    assert.ok(mount.x > 0 && mount.y > 0 && mount.z < 0)
    assert.deepEqual(offsets.toArray(), [mount.x, mount.z, rear[0], rear[2]])
    mountCarLights(offsets, emitters[0].front, emitters[0].rear)
    assert.deepEqual(mount.toArray(), front)
  }
})
