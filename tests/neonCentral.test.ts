import assert from 'node:assert/strict'
import test from 'node:test'
import type { BufferGeometry } from 'three'
import { trackFor } from '../src/game/track'
import { Batch } from '../src/graphics/mesh'
import { isMetroCrossing, metroBridge, metroTrain } from '../src/graphics/metro'
import { shopProps } from '../src/graphics/shopProps'
import { streetArt } from '../src/graphics/streetArt'
import { streetLot } from '../src/graphics/streetLots'
import { sidewalk, transitBay } from '../src/graphics/streetlife'
import { overpassFractions } from '../src/graphics/trackside'

function assertNormals(g: BufferGeometry) {
  const { normal } = g.attributes
  for (let i = 0; i < normal.count; i++)
    assert.ok(Math.abs(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)) - 1) < 1e-5)
}

test('all three elevated lines clear the race and its lamp heads, even after a lap', () => {
  const t = trackFor(0)
  const sites = overpassFractions.map(f => f * t.length).filter(s => isMetroCrossing(t, s))
  assert.equal(sites.length, 3)
  for (const at of sites) {
    assert.ok(isMetroCrossing(t, at + t.length))
    for (const wide of [false, true]) {
      const b = new Batch()
      metroBridge(b, t, at, wide)
      const g = b.geometry()
      const { position } = g.attributes
      assertNormals(g)
      for (let i = 0; i < position.count; i++) {
        const { offset, p } = t.project(position.getX(i), position.getZ(i), at)
        if (Math.abs(offset) < t.half + 1.45) assert.ok(position.getY(i) - p.y > 8.5)
      }
      g.dispose()
    }
  }
})

test('coaches are trimmed only beyond station walls and seeking the clock restores the same draw', () => {
  const t = trackFor(0)
  for (const [f, direction] of [
    [0.044, 1],
    [0.425, -1],
  ]) {
    const { batch, pose } = metroTrain(f * t.length, direction)
    const g = batch.geometry()
    const indices = g.index!.array
    const positions = g.getAttribute('position')
    assertNormals(g)
    for (let i = 0; i < positions.count; i++) assert.ok(positions.getY(i) > 0.23 && positions.getY(i) < 5.03)
    const x = Array.from(indices, i => positions.getX(i))
    const original = { ...pose(7.96) }
    let absent = false
    for (let i = 0; i <= 128; i++) {
      const { start, count, x: offset } = pose(i / 16)
      assert.ok(start >= 0 && start + count <= indices.length)
      assert.equal(start % 3, 0)
      assert.equal(count % 3, 0)
      if (!count) absent = true
      for (let k = 0; k < x.length; k++)
        if (k < start || k >= start + count) assert.ok(Math.abs(x[k] + offset) > 21.3)
    }
    assert.ok(absent)
    assert.deepEqual(pose(7.96), original)
    assert.ok((pose(5.1).x - pose(5).x) * direction > 0)
    g.dispose()
  }
})

test('the night bus stops keep the pedestrian strip clear and sit in front of their offices', () => {
  const t = trackFor(0)
  let centralStation = false
  for (let i = 0; i < t.count; i += 14)
    for (const side of [-1, 1]) {
      const s = i * t.step + (side === 1 ? 8 : 0)
      const lot = streetLot(t, s, side, i + Number(side === 1))
      if (!lot?.depot) continue
      if (side === 1 && Math.abs(t.delta(0.425 * t.length, s)) < 20) centralStation = true
      const b = new Batch()
      transitBay(b, t, s, side)
      const g = b.geometry()
      assertNormals(g)
      const pos = g.getAttribute('position')
      for (let j = 0; j < pos.count; j++) {
        const x = pos.getX(j),
          z = pos.getZ(j)
        const pedestrian = side * t.project(x, z, s).offset - t.half
        const towardsStreet = (z - lot.center[2]) * Math.cos(lot.yaw) - (x - lot.center[0]) * Math.sin(lot.yaw)
        assert.ok(pedestrian > 4.05)
        assert.ok(towardsStreet > lot.depth / 2 + 3.4)
      }
      g.dispose()
    }
  assert.ok(centralStation)
})

test('window props have separate UVs in the strip between the fascias and office tiles', () => {
  const p = shopProps
  const tiles = [...p.covers, ...p.stock, ...p.plants, ...p.staff, p.oak, p.hours, p.menu, p.notices]
  for (const [i, [x, y, r, t]] of tiles.entries()) {
    assert.ok(0 < x && x < r && r < 1 && 0.125 < y && y < t && t < 0.3)
    for (const [x1, y1, r1, t1] of tiles.slice(i + 1)) assert.ok(r < x1 || r1 < x || t < y1 || t1 < y)
  }
})

test('wet shelter panes and timetable share the metro bend, with separate padded artwork', () => {
  const t = trackFor(0)
  const b = new Batch()
  const i = Math.round((0.425 * t.length - 15) / t.step)
  sidewalk(b, t, i, -1)
  sidewalk(b, t, Math.round(1951 / t.step), -1)
  const g = b.geometry()
  assertNormals(g)
  const { surface } = g.attributes
  const kinds = new Set(Array.from({ length: surface.count }, (_, j) => surface.getW(j)))
  assert.ok(kinds.has(55) && kinds.has(24) && kinds.has(34))
  g.dispose()
  const a = streetArt
  const tiles = [...a.leaves, ...a.carriage, a.girder, a.timetable, a.flash, a.books]
  for (const [i, [x, y, r, top]] of tiles.entries()) {
    assert.ok(x > 0 && y > 0 && x < r && y < top && r < 1 && top < 1)
    for (const [x1, y1, r1, top1] of tiles.slice(i + 1)) assert.ok(r < x1 || top < y1 || r1 < x || top1 < y)
  }
})
