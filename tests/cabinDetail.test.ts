import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { Batch } from '../src/graphics/mesh'
import { steering } from '../src/graphics/steering'
import { outlet } from '../src/graphics/dashboard'
import { finish } from '../src/graphics/interior'
import { cockpitInstruments, r7ClusterY } from '../src/graphics/cockpitInstruments'
import { instrumentScale } from '../src/graphics/carProfile'

test('the R7 badge is convex and the LCD lies directly behind all eight live glyphs', () => {
  const wheel = new Batch()
  steering(wheel, 0)
  const mesh = wheel.geometry()
  const { position, surface, uv, normal } = mesh.attributes
  let centre = -Infinity
  let edge = -Infinity
  for (let i = 0; i < position.count; i++) {
    if (surface.getW(i) !== finish.badge) continue
    const r = Math.hypot(uv.getX(i), uv.getY(i))
    assert.ok(r <= 1.00001 && normal.getZ(i) > 0.94)
    if (r < 0.001) centre = position.getZ(i)
    if (r > 0.999) edge = Math.max(edge, position.getZ(i))
  }
  assert.ok(Number.isFinite(centre - edge) && centre > edge)
  mesh.dispose()

  const dash = new Batch()
  cockpitInstruments(dash, 0)
  const panel = dash.geometry()
  const a = panel.attributes
  const height = r7ClusterY * instrumentScale(0)
  const glyphs = new Set<number>()
  let backing = -Infinity
  let nearest = Infinity
  for (let i = 0; i < a.position.count; i++) {
    const kind = a.surface.getW(i)
    if (kind === finish.cluster) backing = Math.max(backing, a.position.getZ(i))
    if (kind < 5 || kind > 12) continue
    glyphs.add(kind)
    assert.ok(Math.abs(a.position.getY(i) - height) < 0.033 * instrumentScale(0))
    nearest = Math.min(nearest, a.position.getZ(i))
  }
  assert.equal(glyphs.size, 8)
  assert.ok(Number.isFinite(backing) && backing < nearest)
  panel.dispose()
})

test('R7 pressure lights keep three independent pedal thresholds on the two moving thumb pads', () => {
  const batch = new Batch()
  steering(batch, 0)
  const geometry = batch.geometry()
  const { position, surface, uv } = geometry.attributes
  for (const type of [21, 22]) {
    const levels = new Set<number>()
    for (let i = 0; i < position.count; i++) {
      if (surface.getW(i) !== type) continue
      const x = position.getX(i)
      assert.ok(type === 21 ? x < 0 : x > 0)
      levels.add(uv.getX(i))
    }
    assert.deepEqual([...levels].sort(), [1 / 6, 0.5, 5 / 6].map(Math.fround))
  }
  geometry.dispose()
})

test('the R7 side and centre vents have valid normals and a slider in front of the surround', () => {
  const n = new Vector3()
  for (const [w, h] of [
    [0.136, 0.056],
    [0.12, 0.044],
  ]) {
    const batch = new Batch()
    outlet(batch, 0, w, h, (x, y, z) => [x, y, z])
    const geometry = batch.geometry()
    const { position, normal, surface } = geometry.attributes
    let lip = -Infinity
    let tab = Infinity
    for (let i = 0; i < position.count; i++) {
      assert.ok(Math.abs(n.fromBufferAttribute(normal, i).lengthSq() - 1) < 1e-5)
      if (Math.abs(position.getX(i)) > w * 0.4) lip = Math.max(lip, position.getZ(i))
      if (surface.getW(i) % 32 === 3) tab = Math.min(tab, position.getZ(i))
    }
    assert.ok(Number.isFinite(tab - lip) && tab > lip)
    geometry.dispose()
  }
})
