import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector2 } from 'three'
import { trackFor } from '../src/game/track'
import { vertical } from '../src/graphics/signs'
import { shopUV } from '../src/graphics/storeAtlas'
import { serviceLot, streetLot } from '../src/graphics/streetLots'

test('the complete shopfront and its largest projecting sign leave the track clear', () => {
  const track = trackFor(0)
  for (const side of [-1, 1]) {
    for (let i = 0; i < track.count; i += 14) {
      const node = i + Number(side > 0)
      const s = i * track.step + (side > 0 ? 8 : 0)
      const lot = streetLot(track, s, side, node)
      if (!lot) continue
      assert.deepEqual(streetLot(track, s, side, node), lot)
      const { center, yaw, width, depth } = lot
      const origin = new Vector2(center[0], center[2])
      const x = new Vector2(Math.cos(yaw), Math.sin(yaw))
      const z = new Vector2(-x.y, x.x)
      // Include the projection of the largest hanging sign and its brackets.
      for (const end of [-1, 1]) {
        const corner = origin
          .clone()
          .addScaledVector(x, end * width * 0.5)
          .addScaledVector(z, depth / 2 + 3.4)
        assert.ok(track.nodes.every(p => (p.x - corner.x) ** 2 + (p.z - corner.y) ** 2 > (track.half + 2) ** 2))
      }
    }
  }
})

test('shop signage and rooms have separate padded rectangles above the office tiles', () => {
  const tiles = vertical.flatMap((_, id) => [shopUV(id), shopUV(id, true)])
  for (const [i, [x, y, r, t]] of tiles.entries()) {
    assert.ok(0 < x && x < r && r < 1 && 1 / 8 < y && y < t && t < 1)
    for (const [x1, y1, r1, t1] of tiles.slice(i + 1)) assert.ok(r < x1 || r1 < x || t < y1 || t1 < y)
  }
})

test('wide shopfronts stay on their plots and leave room for the service lane on tight bends', () => {
  const track = trackFor(0)
  for (const side of [-1, 1]) {
    const buildings = []
    let shops = 0
    for (let i = 0; i < track.count; i += 14) {
      const s = i * track.step + (side > 0 ? 8 : 0)
      const shop = streetLot(track, s, side, i + Number(side > 0))
      if (!shop) continue
      shops++
      for (const lot of [shop, serviceLot(track, s, side, shop.seed)]) {
        if (!lot) continue
        const { center, yaw, width, depth } = lot
        const x = new Vector2(Math.cos(yaw), Math.sin(yaw))
        const z = new Vector2(-x.y, x.x)
        const origin = new Vector2(center[0], center[2])
        const radius = (v: Vector2) => (width * Math.abs(x.dot(v)) + depth * Math.abs(z.dot(v))) / 2
        // Check across the finish too. The last partial plot used to
        // sit just one track sample from the first.
        for (const other of buildings) {
          const gap = origin.clone().sub(other.origin)
          const clearance = lot === shop && other.front ? 1 : 0.4
          assert.ok(
            [x, z, other.x, other.z].some(v => Math.abs(gap.dot(v)) > radius(v) + other.radius(v) + clearance),
            `blocks overlap on side ${side} at ${s} and ${other.s}`
          )
        }
        buildings.push({ x, z, radius, origin, s, front: lot === shop })
      }
    }
    assert.equal(shops, Math.round(track.count / 14))
    assert.ok(buildings.length > shops * 1.7)
  }
})
