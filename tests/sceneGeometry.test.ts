import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3, Mesh, BoxGeometry } from 'three'
import { courses } from '../src/game/catalog'
import { trackFor } from '../src/game/track'
import { Batch } from '../src/graphics/mesh'
import { tubeSection, tubeFixtures } from '../src/graphics/tunnel'
import { fence } from '../src/graphics/trackside'
import { sidewalk } from '../src/graphics/streetlife'
import { hiddenExterior } from '../src/graphics/visibility'
import { waterline } from '../src/graphics/waterline'

test('tunnel lining, fans, signs and light fixtures leave a clear driving corridor', () => {
  const vector = new Vector3()
  for (const index of courses.keys()) {
    const track = trackFor(index)
    for (let i = 0; i < track.count; i++) {
      const s = i * track.step
      if (!track.inTunnel(s + track.step * 0.5)) continue
      const batch = new Batch()
      tubeSection(batch, track, i, 0xff2222, 0x00ffff)
      tubeFixtures(batch, track, i)
      const geo = batch.geometry()
      const { position, normal } = geo.attributes
      for (let j = 0; j < position.count; j++) {
        const x = position.getX(j),
          y = position.getY(j),
          z = position.getZ(j)
        assert.ok(Number.isFinite(x + y + z))
        assert.ok(Math.abs(vector.fromBufferAttribute(normal, j).lengthSq() - 1) < 1e-5)
        const { p, offset } = track.project(x, z, s)
        if (Math.abs(offset) < track.half - 0.92) {
          assert.ok(y - p.y > 6.08, `course ${index} at ${s}, clearance ${y - p.y}`)
        }
      }
      geo.dispose()
    }
  }
})

test('guardrail cross sections meet through the last sample and street furniture stays beyond the kerb', () => {
  for (const index of courses.keys()) {
    const t = trackFor(index)
    for (const side of [-1, 1]) {
      const b = new Batch()
      fence(b, t, t.count - 1, side, false)
      const k = b.count
      fence(b, t, 0, side, false)
      const g = b.geometry()
      const v = g.getAttribute('position')
      const a = new Vector3(),
        c = new Vector3()
      // The alpine cross section has six steel strips, three ploughed
      // faces and three snow-covered surfaces closing the top of the rail.
      const panels = t.course.id === 'aurora' ? 12 : 7
      for (let j = 0; j < 4 * panels; j += 4) {
        assert.ok(a.fromBufferAttribute(v, j + 1).equals(c.fromBufferAttribute(v, k + j)))
        assert.ok(a.fromBufferAttribute(v, j + 2).equals(c.fromBufferAttribute(v, k + j + 3)))
      }
      g.dispose()
    }
  }
  const t = trackFor(0)
  for (let i = 0; i < t.count; i++) {
    const b = new Batch()
    for (const d of [-1, 1]) sidewalk(b, t, i, d)
    if (!b.count) continue
    const geo = b.geometry()
    const { position, surface } = geo.attributes
    for (let j = 0; j < position.count; j++) {
      if (surface.getW(j) === 23) continue
      const p = t.project(position.getX(j), position.getZ(j), i * t.step)
      assert.ok(Math.abs(p.offset) > t.half + 1.1)
      assert.ok(position.getY(j) >= 0.14)
    }
    geo.dispose()
  }
})

test('a clear line to either portal always keeps exterior geometry enabled', () => {
  const eye = new Vector3()
  let rejected = 0
  for (const index of courses.keys()) {
    const t = trackFor(index)
    for (let i = 0; i < t.count; i += 2) {
      const p = t.nodes[i],
        s = i * t.step
      eye.set(p.x, p.y + 2.4, p.z)
      if (!hiddenExterior(t, eye, s)) continue
      rejected++
      assert.ok(t.inTunnel(s - 60) && t.inTunnel(s + 60))
      const [a, b] = t.course.tunnels.find(([a, b]) => i > a * t.count && i < b * t.count)!
      for (const end of [a, b]) {
        for (const side of [-1, 0, 1]) {
          const target = t.at(end * t.length, side * t.half)
          let outside = false
          // A visible horizontal ray has to remain within every cross
          // section when traced from the camera to the opening.
          const direction = Math.sign(end * t.count - i)
          for (let n = i + direction; direction * (end * t.count - n) > 0; n += direction) {
            const q = t.nodes[n]
            const dx = target.x - eye.x,
              dz = target.z - eye.z
            const distance = Math.abs((q.x - eye.x) * dz - (q.z - eye.z) * dx) / Math.hypot(dx, dz)
            if (distance > t.half + 1.53) {
              outside = true
              break
            }
          }
          assert.ok(outside)
        }
      }
    }
  }
  assert.ok(rejected > 0)
})

test('water foam is confined to the cut through visible supports', () => {
  const mesh = new Mesh(new BoxGeometry(6, 9, 6))
  const overpass = new Mesh(new BoxGeometry(18, 4, 24).translate(15, 8, 0))
  const hidden = new Mesh(new BoxGeometry(8, 9, 4).translate(-16, 0, 0))
  hidden.visible = false
  const map = waterline([mesh, overpass, hidden], 0, 0, 0, 64)
  const pixel = (x: number, z: number) => map.texture.image.data![(z + 32) * 64 + x + 32]
  assert.ok(pixel(3, 0) > 225)
  assert.ok(pixel(3, 0) > pixel(6, 0))
  assert.equal(pixel(3, 0), pixel(-4, 0))
  assert.equal(pixel(20, 0), 0)
  assert.equal(pixel(-12, 0), 0)
  assert.equal(pixel(11, 0), 0)
  map.texture.dispose()
  for (const m of [mesh, overpass, hidden]) {
    m.geometry.dispose()
    if (!Array.isArray(m.material)) m.material.dispose()
  }
})
