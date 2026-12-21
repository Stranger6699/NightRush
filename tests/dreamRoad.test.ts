import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { standardCourses } from '../src/game/catalog'
import { dreamLayout, dreamRoll } from '../src/game/dream'
import { trackFor } from '../src/game/track'
import { Vehicle } from '../src/game/vehicle'
import { ribbonCoordinates } from '../src/graphics/dreamFrame'
import { buildDreamRoad, dreamCameraCeiling, dreamColumns, dreamSignPose } from '../src/graphics/dreamRoad'
import { roadGeometry } from '../src/graphics/roadSurface'

for (const [course, map] of standardCourses.entries())
  test(map.en + ' · both openings have tyre room at the legal boundaries', () => {
    const track = trackFor(course, true)
    const { gaps, signPad } = dreamLayout(track)
    const plain = roadGeometry(track)
    const { deck } = buildDreamRoad(track)
    const material = new MeshBasicMaterial()
    const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 4)
    const cracked = new Mesh(deck, material),
      intact = new Mesh(plain, material)
    const hit = (s: number, x: number, mesh = cracked) => {
      const p = track.at(s, x)
      ray.ray.origin.set(p.x, p.y + 2, p.z)
      return ray.intersectObject(mesh).length > 0
    }
    const car = new Vehicle(track, 0, 0, 'R7')
    for (const gap of gaps) {
      const hole = gap.left === null ? track.pads[signPad].offset : (gap.left + gap.right) / 2
      assert.ok(hit(gap.start - 0.01, hole))
      assert.ok(hit(gap.end + 0.01, hole))
      for (let s = gap.start + 0.01; s < gap.end; s += 1.1) {
        assert.ok(hit(s, hole, intact))
        assert.ok(!hit(s, hole), 'an index must never span the void at ' + s)
        assert.ok(hit(s, gap.right - car.halfWidth))
        assert.ok(hit(s, track.half - car.halfWidth))
        if (gap.left !== null) {
          assert.ok(hit(s, gap.left + car.halfWidth))
          assert.ok(hit(s, -track.half + car.halfWidth))
        }
      }
      assert.ok(!hit(gap.end - 0.01, hole))
    }
    for (const [i, pad] of track.pads.entries()) assert.equal(hit(pad.s, pad.offset), i !== signPad)
    plain.dispose()
    deck.dispose()
    material.dispose()
  })

for (const [course, map] of standardCourses.entries())
  test(map.en + ' · fixtures clear driving cameras and shards stay below the deck', () => {
    const track = trackFor(course, true)
    const { gaps, signPad } = dreamLayout(track)
    const { pieces, deck } = buildDreamRoad(track)
    const attach = ribbonCoordinates(track)
    const n = new Vector3()
    const billboard = dreamSignPose(track)
    const pad = track.pads[signPad]
    const actual = track.at(pad.s, pad.offset)
    assert.ok(Math.abs(actual.x - billboard.centre[0]) < 0.0001)
    assert.ok(Math.abs(actual.z - billboard.centre[2]) < 0.0001)
    const clearance = billboard.centre[1] - billboard.height / 2 - actual.y
    assert.ok(clearance > 6.08)
    assert.ok(dreamCameraCeiling(track, 2, track.length + pad.s) < clearance)
    assert.equal(pieces.filter(p => p.underground).length, gaps.length)
    let art = 0
    for (const piece of pieces) {
      const g = piece.batch.geometry()
      attach(g)
      const { position, normal, surface, aRibbon, aTurns } = g.attributes
      for (let i = 0; i < position.count; i++) {
        const y = position.getY(i) - track.at(aRibbon.getZ(i)).y,
          offset = aRibbon.getW(i)
        assert.ok(Number.isFinite(y + offset + aTurns.getX(i) + aTurns.getY(i)))
        assert.ok(Math.abs(n.fromBufferAttribute(normal, i).lengthSq() - 1) < 1e-5)
        if (surface.getW(i) === 2) {
          assert.equal(piece.lap, 1)
          assert.ok(Math.abs(offset - pad.offset) <= 2 * billboard.height + 0.02)
          art++
        }
        if (piece.underground) {
          // Track station and mesh positions are stored in Float32 buffers.
          assert.ok(y < 0.001)
          if (surface.getW(i) === 6) assert.ok(y < -0.47)
        } else if (Math.abs(offset) < track.half - 0.92) {
          assert.ok(y > 6.08, 'clearance at ' + aRibbon.getZ(i) + ' is only ' + y + ' m')
        }
      }
      if (piece.underground) {
        assert.equal(piece.lap, 3)
        // Low quality removes the free shards only. All structural triangles
        // remain, including the cross-sections facing a reversing driver.
        const index = g.index!
        assert.ok(piece.lowCount && piece.lowCount < index.count)
        for (let i = 0; i < index.count; i++) assert.equal(surface.getW(index.getX(i)) === 6, i >= piece.lowCount)
      }
      g.dispose()
    }
    assert.equal(art, 8)
    deck.dispose()
  })

for (const [course, map] of standardCourses.entries())
  test(map.en + ' · arrows point right at the first warning and outwards at the second', () => {
    const track = trackFor(course, true)
    const { pieces, deck } = buildDreamRoad(track)
    const attach = ribbonCoordinates(track)
    for (const gap of dreamLayout(track).gaps) {
      const sign = pieces.find(part => part.from === gap.warning)!
      const geometry = sign.batch.geometry()
      attach(geometry)
      const { position, surface, aRibbon } = geometry.attributes
      const directions: number[] = []
      // Each luminous arrowhead is one triangle with its tip in the middle.
      const index = geometry.index!
      for (let i = 0; i < index.count; i += 3) {
        const a = index.getX(i),
          tip = index.getX(i + 1),
          b = index.getX(i + 2)
        if (surface.getY(a) < 1.5 || Math.abs(position.getY(a) - position.getY(b)) < 1.5) continue
        directions.push(Math.sign(aRibbon.getW(tip) - aRibbon.getW(a)))
      }
      assert.deepEqual(directions, gap.left === null ? [1, 1, 1, 1, 1, 1] : [1, -1, 1, -1, 1, -1])
      geometry.dispose()
    }
    deck.dispose()
  })

test('painted lines stay smooth across the diagonals of the rolling deck', () => {
  const track = trackFor(0, true)
  const layout = dreamLayout(track)
  const { deck } = buildDreamRoad(track)
  const intact = roadGeometry(track, undefined, dreamColumns)
  for (const [lap, surface] of [
    [2, intact],
    [3, deck],
  ] as const) {
    const uv = surface.attributes.uv
    const index = surface.index!
    // Project a triangle edge's midpoint both ways. A full-width diagonal
    // missed by ~17 cm at the steepest turn, wider than the safety stripe.
    let error = 0
    for (let i = 0; i < index.count; i += 3) {
      for (let j = 0; j < 3; j++) {
        const a = index.getX(i + j),
          b = index.getX(i + ((j + 1) % 3))
        const s = uv.getY(a),
          t = uv.getY(b)
        const x = uv.getX(a),
          y = uv.getX(b)
        const mid = dreamRoll(lap, (s + t) * 0.5, layout)
        const h1 = x * Math.sin(dreamRoll(lap, s, layout) - mid)
        const h2 = y * Math.sin(dreamRoll(lap, t, layout) - mid)
        error = Math.max(error, Math.abs(h1 + h2) * 0.5)
      }
    }
    assert.ok(error < 0.05, 'paint deviates by ' + error + ' m')
    surface.dispose()
  }
})
