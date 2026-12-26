import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3, Vector4 } from 'three'
import { courses } from '../src/game/catalog'
import { trackFor } from '../src/game/track'
import { projectCarShadow, roadGeometry, roadLamps } from '../src/graphics/roadSurface'
import { courseLight } from '../src/graphics/sunlight'
import { portalLight, wetRoad } from '../src/graphics/weather'

function close(actual: number, expected: number, tolerance = 1e-6) {
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} ≠ ${expected}`)
}

test('each road closes at the stripe with continuous distances, headings and slope normals', () => {
  assert.equal(roadLamps.length, courses.length)
  for (const course of courses.keys()) {
    const t = trackFor(course)
    const road = roadGeometry(t)
    const { position, normal, uv, surface } = road.attributes
    const columns = t.course.id === 'aurora' ? 4 : 1
    const stride = columns + 1
    assert.equal(position.count, (t.count + 1) * stride)
    assert.equal(road.index!.count, t.count * columns * 6)
    for (let i = 0; i <= t.count; i++) {
      const n = t.nodes[i % t.count]
      const j = stride * i
      const s = i * t.step
      for (let k = j; k < j + stride; k++) {
        const x = uv.getX(k)
        close(x, ((2 * (k - j)) / columns - 1) * (t.half + 0.8))
        // A 12 km route crosses 8192 m, where the Float32 ULP doubles.
        assert.equal(uv.getY(k), Math.fround(s))
        close(position.getX(k), n.x + n.rx * x, 0.0001)
        close(position.getY(k), n.y, 0.00001)
        close(position.getZ(k), n.z + n.rz * x, 0.0001)
        const heading = surface.getW(k)
        close(Math.cos(heading), n.rx)
        close(Math.sin(heading), n.rz)
        if (i) assert.ok(Math.abs(heading - surface.getW(k - stride)) < Math.PI)
        assert.equal(surface.getX(k), Number(wetRoad(t, s)))
        close(surface.getY(k), portalLight(t, s, false).cover)
        assert.ok(Math.abs(surface.getZ(k)) <= 1)
      }
      const up = new Vector3().fromBufferAttribute(normal, j)
      close(up.length(), 1)
      assert.ok(up.y > 0)
      close(up.x * n.rx + up.z * n.rz, 0)
      close(up.x * n.rz + up.y * Math.tan(n.pitch) - up.z * n.rx, 0)
    }
    road.dispose()
  }
})

test('the car casts a shadow away from the sun on the road plane at every heading', () => {
  const shadow = new Vector4()
  for (const sun of [courseLight(1), courseLight(3)])
    for (const yaw of [0, 2.4, Math.PI, -1.1])
      for (const pitch of [-0.075, 0, 0.075]) {
        const c = Math.cos(yaw),
          s = Math.sin(yaw)
        projectCarShadow(shadow, sun, c, s, pitch, 2.3, 1.28)
        // One metre above the road, follow the sunlight to the sloped deck.
        const ray = new Vector3(
          c * shadow.x - s * shadow.y,
          -1 - shadow.y * Math.tan(pitch),
          s * shadow.x + c * shadow.y
        )
        close(ray.normalize().dot(sun), -1)
        assert.equal(shadow.z, 2.3)
        assert.equal(shadow.w, 1.28)
      }
})
