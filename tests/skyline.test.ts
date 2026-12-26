import assert from 'node:assert/strict'
import test from 'node:test'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { trackFor } from '../src/game/track'
import { ribbonCoordinates } from '../src/graphics/dreamFrame'
import { Batch } from '../src/graphics/mesh'
import { pierStride } from '../src/graphics/roadSurface'
import {
  feeder,
  ringSpan,
  skylineDistricts,
  skyTower,
  skywalk,
  towerLots,
  type ClearLot,
} from '../src/graphics/skyline'
import { skyPier } from '../src/graphics/skyPier'
import { courseLight } from '../src/graphics/sunlight'
import { suspensionRings } from '../src/graphics/trackside'

function checkedGeometry(b: Batch) {
  const g = b.geometry(true)
  const { position, normal, surface, uv } = g.attributes
  const vector = new Vector3()
  assert.ok(position.count > 0 && position.count < 65536)
  for (let i = 0; i < position.count; i++) {
    assert.ok(Number.isFinite(vector.fromBufferAttribute(position, i).lengthSq()))
    assert.ok(Number.isFinite(uv.getX(i) + uv.getY(i) + surface.getW(i)))
    assert.ok(Math.abs(vector.fromBufferAttribute(normal, i).lengthSq() - 1) < 0.002)
  }
  return g
}

test('Skyline suspension hoops close beneath the road and keep the same clear lane on each Dream surface', () => {
  const track = trackFor(3, true)
  const bind = ribbonCoordinates(track)
  for (const [start, count, spacing] of suspensionRings) {
    const b = new Batch()
    ringSpan(b, track, start, count, spacing)
    const g = checkedGeometry(b)
    bind(g)
    const { position, surface, uv, aRibbon, aTurns } = g.attributes
    const tops = new Set<number>(),
      bottoms = new Set<number>()
    for (let i = 0; i < position.count; i++) {
      const x = Math.abs(aRibbon.getW(i))
      const y = position.getY(i) - aTurns.getZ(i)
      if (x < track.half) assert.ok(y < -0.38 || y > 6.08)
      if (surface.getW(i) !== 46 || uv.getY(i) < 2 || uv.getY(i) > 3 || x > 1) continue
      const hoop = Math.round(track.delta(start, aRibbon.getZ(i)) / spacing)
      if (y > 13) tops.add(hoop)
      if (y < -11) bottoms.add(hoop)
    }
    assert.equal(tops.size, count)
    assert.deepEqual(bottoms, tops)
    g.dispose()
  }
})

test('the two gallery approaches stay clear of the crest and their truss meets both office cores', () => {
  const track = trackFor(3)
  const lots = towerLots(track, () => true)
  for (const site of lots)
    assert.ok(track.nodes.every(p => Math.hypot(site.x - p.x, site.z - p.z) > track.half + 20))
  const crest = Math.max(...track.nodes.map(p => p.y))
  for (const [from, to] of [
    [12, 10],
    [66, 67],
  ]) {
    const a = lots.find(p => p.id === from)!
    const c = lots.find(p => p.id === to)!
    const b = new Batch()
    skywalk(b, a, c)
    const g = checkedGeometry(b)
    const { position, surface } = g.attributes
    for (const site of [a, c]) {
      let nearest = Infinity
      for (let i = 0; i < position.count; i++) {
        assert.ok(position.getY(i) > crest + 17 && position.getY(i) < site.y)
        if (surface.getW(i) === 45)
          nearest = Math.min(nearest, Math.hypot(site.x - position.getX(i), site.z - position.getZ(i)))
      }
      assert.ok(nearest < site.width / 2)
    }
    g.dispose()
  }
})

test('the sun reaches the glazed gallery tower as seen from the first crest', () => {
  const track = trackFor(3)
  const clear: ClearLot = (t, x, z, radius) =>
    t.nodes.every((p, i) => i % 4 !== 0 || (p.x - x) ** 2 + (p.z - z) ** 2 > (radius + t.half + 1.5) ** 2)
  const sites = towerLots(track, clear)
  const glass = sites.find(p => p.id === 10)!
  const material = new MeshBasicMaterial({ side: DoubleSide })
  const blocks = Array.from(skylineDistricts(track, sites, clear), b => new Mesh(checkedGeometry(b), material))
  for (const site of sites) {
    const b = new Batch()
    skyTower(b, site)
    blocks.push(new Mesh(checkedGeometry(b), material))
  }
  const p = track.at(390, -4)
  const eye = new Vector3(p.x, p.y + 1.8, p.z)
  const normal = new Vector3(-glass.rz, 0, glass.rx)
  const sun = courseLight(track.index)
  // Trace a reflected ray from the crest through the pane to the sun.
  // A taller building in either direction would hide this highlight.
  const view = new Raycaster(eye, sun.clone().reflect(normal))
  const hit = view.intersectObjects(blocks, false)[0]
  assert.ok(hit?.face)
  assert.ok(hit.object instanceof Mesh)
  assert.ok(Math.hypot(hit.point.x - glass.x, hit.point.z - glass.z) < glass.width)
  assert.equal(hit.object.geometry.attributes.surface.getW(hit.face.a), 44)
  const light = new Raycaster(hit.point, sun, 0.03)
  assert.equal(light.intersectObjects(blocks, false).length, 0)
  for (const block of blocks) block.geometry.dispose()
  material.dispose()
})

test('the feeder lanes form a closed loop below the viaduct and the pier heads stay under the deck', () => {
  const track = trackFor(3)
  const b = new Batch()
  for (let i = 0; i < 12; i++) feeder(b, track, i)
  const g = checkedGeometry(b)
  const { position, surface, uv } = g.attributes
  const lowest = Math.min(...track.nodes.map(p => p.y))
  const first: Vector3[] = []
  let previous: Vector3[] = []
  let along = 0
  for (let i = 0; i < position.count; i++) {
    assert.ok(position.getY(i) < lowest - 7)
    if (surface.getW(i) !== 44) continue
    assert.equal(uv.getX(i), along)
    assert.ok(uv.getY(i) < 0)
    const vertex = (j: number) => new Vector3().fromBufferAttribute(position, i + j)
    const edge = [vertex(0), vertex(3)]
    if (previous.length) assert.deepEqual(edge, previous)
    else first.push(...edge)
    previous = [vertex(1), vertex(2)]
    along = uv.getX(i + 1)
    i += 3
  }
  assert.ok(along > 0 && along % 48 === 0)
  assert.deepEqual(previous, first)
  g.dispose()
  const supports = new Batch()
  for (let i = 0; i < track.count; i += pierStride) skyPier(supports, track.nodes[i], track.half + 1.24)
  const piers = checkedGeometry(supports)
  ribbonCoordinates(track)(piers)
  const { position: points, aTurns } = piers.attributes
  for (let i = 0; i < points.count; i++) assert.ok(points.getY(i) < aTurns.getZ(i) - 0.72)
  piers.dispose()
})
