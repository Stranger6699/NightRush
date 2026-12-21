import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Mesh, Triangle, Vector3 } from 'three'
import { courses } from '../src/game/catalog'
import { trackFor, type RoadPoint } from '../src/game/track'
import { auroraBlocks } from '../src/graphics/aurora'
import { gondola, moveGondola } from '../src/graphics/auroraStations'
import { AuroraTerrain } from '../src/graphics/auroraTerrain'

const track = trackFor(courses.findIndex(c => c.id === 'aurora'))

// A terrain triangle can cross the road without any of its vertices falling
// within the barriers. Check the actual triangles in short, pitched road boxes.
function clearanceTest() {
  const cell = (x: number) => Math.floor(x / 32)
  const nearby = new Map<number, RoadPoint[]>()
  const margin = track.half + 3
  for (const p of track.nodes) {
    for (let i = cell(p.x - margin); i <= cell(p.x + margin); i++)
      for (let j = cell(p.z - margin); j <= cell(p.z + margin); j++) {
        const key = i * 1024 + j
        if (!nearby.has(key)) nearby.set(key, [])
        nearby.get(key)!.push(p)
      }
  }
  const road = new Box3(new Vector3(-track.half, -0.22, -1.3), new Vector3(track.half, 6.25, 1.3))
  const local = new Triangle()
  const project = (origin: RoadPoint, v: Vector3, out: Vector3) => {
    const x = v.x - origin.x
    const z = v.z - origin.z
    const s = x * origin.rz - z * origin.rx
    out.set(x * origin.rx + z * origin.rz, v.y - origin.y - s * Math.tan(origin.pitch), s)
  }
  const bounds = new Box3()
  return (a: Vector3, b: Vector3, c: Vector3) => {
    const { min, max } = bounds.makeEmpty().expandByPoint(a).expandByPoint(b).expandByPoint(c)
    for (let i = cell(min.x); i <= cell(max.x); i++)
      for (let j = cell(min.z); j <= cell(max.z); j++) {
        const samples = nearby.get(i * 1024 + j)
        if (!samples) continue
        for (const p of samples) {
          if (min.y > p.y + 7 || max.y < p.y - 1) continue
          project(p, a, local.a)
          project(p, b, local.b)
          project(p, c, local.c)
          if (road.intersectsTriangle(local))
            assert.fail('Scenery obstructs the road at ' + track.nodes.indexOf(p) * track.step)
        }
      }
  }
}

for (const low of [true, false]) {
  test('Aurora Pass keeps the full road and chase camera clear at ' + (low ? 'low' : 'full') + ' detail', () => {
    const clear = clearanceTest()
    const a = new Vector3(),
      b = new Vector3(),
      c = new Vector3()
    const lifts = auroraBlocks(track, low, batch => {
      const g = batch.geometry()
      const { position, normal } = g.attributes
      const indices = g.index!
      assert.ok(Number.isFinite(g.boundingSphere!.radius))
      for (let i = 0; i < position.count; i++)
        assert.ok(Math.abs(a.fromBufferAttribute(normal, i).lengthSq() - 1) < 0.00001)
      for (let i = 0; i < indices.count; i += 3)
        clear(
          a.fromBufferAttribute(position, indices.getX(i)),
          b.fromBufferAttribute(position, indices.getX(i + 1)),
          c.fromBufferAttribute(position, indices.getX(i + 2))
        )
      g.dispose()
    })
    const terrain = new AuroraTerrain(track, low)
    for (const p of track.nodes) {
      const floor = terrain.height(p.x, p.z)
      assert.ok(floor < p.y - 1.8 && floor >= -15, 'Each pier stands in the terrain beneath its girder')
    }
    // Scrub both ways through a full cycle. Neither cable car can jump at
    // the terminals, sink into the hill or drift away from its track.
    const car = new Mesh(gondola().geometry())
    car.geometry.computeBoundingBox()
    assert.equal(lifts.length, 2)
    for (const lift of lifts)
      for (const lane of [-1, 1]) {
        const { p, low, high } = lift
        moveGondola(car, lift, lane, 0)
        const start = car.position.clone()
        let left = Infinity
        let right = -Infinity
        for (let i = 0; i <= 1600; i++) {
          a.copy(car.position)
          moveGondola(car, lift, lane, i / 20)
          assert.ok(a.distanceTo(car.position) < 0.31)
          const { x, y, z } = car.position
          const t = 0.5 + ((x - p.x) * p.rx + (z - p.z) * p.rz) / 156
          left = Math.min(left, t)
          right = Math.max(right, t)
          const cable = p.y + low + (high - low) * t - 14 * t * (1 - t)
          assert.ok(Math.abs(y - cable) < 0.007)
          assert.ok(Math.abs((z - p.z) * p.rx - (x - p.x) * p.rz - lane * 2.9) < 1e-6)
          const bottom = y + car.geometry.boundingBox!.min.y
          assert.ok(bottom > terrain.height(x, z))
          if (Math.abs(t - 0.5) < 0.16) assert.ok(bottom > p.y + 11)
        }
        assert.ok(left < 0.07 && right > 0.93, 'Each cabin reaches both terminals')
        moveGondola(car, lift, lane, 0)
        assert.ok(car.position.equals(start))
      }
    car.geometry.dispose()
    if (!Array.isArray(car.material)) car.material.dispose()
  })
}
