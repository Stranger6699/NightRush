import assert from 'node:assert/strict'
import test from 'node:test'
import { courses } from '../src/game/catalog'
import { RiftRoute } from '../src/game/rift'
import { trackFor } from '../src/game/track'
import { burstGeometry, riftBurst } from '../src/graphics/riftBurst'
import { riftShards } from '../src/graphics/riftShards'
import { skylineGeometry, skylineSites } from '../src/graphics/riftSkyline'
import { riftCracks, riftWindows } from '../src/graphics/riftWindows'

test('each skyline has fixed openings over the landscape, well beyond the barriers', () => {
  for (const [index] of courses.entries()) {
    const track = trackFor(index)
    for (let seed = 0; seed < 12; seed++) {
      const sites = skylineSites(track, seed)
      assert.deepEqual(sites, skylineSites(track, seed))
      assert.notDeepEqual(sites, skylineSites(track, seed + 1))
      assert.ok(sites.some(p => p.distance < 270))
      assert.ok(sites.some(p => p.far && p.distance > 310))
      assert.ok(sites.some(site => track.nodes.every(p => (site.x - p.x) ** 2 + (site.z - p.z) ** 2 > 90 ** 2)))
      assert.ok(sites.some(p => p.tilt < 0) && sites.some(p => p.tilt > 0))
      for (const site of sites) {
        assert.ok(site.phase >= 0 && site.phase < 1)
        assert.ok(site.span > 20 && site.span < 310)
        assert.ok(site.vista >= 0 && site.vista < 4)
      }
    }
    // Missing optional landmark textures still leave the other live track.
    for (const count of [1, 2, 3, 4]) {
      const mesh = skylineGeometry(track, 12, count)
      const data = mesh.getAttribute('aSite')
      assert.equal(mesh.instanceCount, data.count)
      for (let i = 0; i < data.count; i++) assert.ok(data.getZ(i) >= 0 && data.getZ(i) < count)
      for (const attribute of Object.values(mesh.attributes)) assert.ok(attribute.array.every(Number.isFinite))
      mesh.dispose()
    }
  }
})

test('shards on a gate fly away from the racing line on both sides of a crossing', () => {
  const route = new RiftRoute(3, 4)
  assert.equal(route.tracks.length, courses.length)
  const windows = riftWindows(route, 4)
  const cracks = riftCracks(route, 4, windows)
  for (const track of route.tracks) {
    const mesh = riftShards(
      track,
      route,
      windows.filter(w => route.trackAt(w.stage) === track),
      cracks.filter(w => route.trackAt(w.stage) === track)
    )
    const origin = mesh.getAttribute('aOrigin')
    const chip = mesh.getAttribute('aChip')
    const flight = mesh.getAttribute('aFlight')
    assert.equal(flight.count, mesh.instanceCount)
    assert.ok(flight.array.every(Number.isFinite))
    for (let i = 0; i < chip.count; i++) {
      assert.equal(route.trackAt(chip.getZ(i)), track)
      if (chip.getW(i) < 2) continue
      const { p, offset } = track.project(origin.getX(i), origin.getZ(i), chip.getY(i))
      const lateral = p.rx * flight.getX(i) + p.rz * flight.getZ(i)
      assert.ok(offset * lateral >= -0.001)
      assert.ok(flight.getY(i) >= 0)
    }
    mesh.dispose()
  }
})

test('shatter phase is continuous over all six seams, including returns, and quiet at a standstill', () => {
  for (const seed of [0, 4, 7, 12, 51]) {
    const route = new RiftRoute(3, seed)
    for (const gate of route.gates) {
      const before = (d: number, speed = 77) => riftBurst(route, gate.index, gate.s - d, speed)
      const after = (d: number, speed = 77) => riftBurst(route, gate.index + 1, gate.targetS + d, speed)
      assert.deepEqual(before(0), after(0))
      assert.equal(after(0)?.strength, 1)
      assert.equal(before(24), undefined)
      assert.equal(after(34), undefined)
      assert.equal(before(2, 0), undefined)
      assert.equal(after(0, -10), undefined)
      assert.equal(after(-1), undefined)
      const samples = [before(19), before(6), before(0), after(5), after(20), after(32)]
      for (let i = 1; i < samples.length; i++) {
        const a = samples[i - 1]!
        const b = samples[i]!
        assert.equal(a.seed, b.seed)
        assert.ok(b.phase > a.phase && b.phase < 1)
        assert.ok(b.strength >= 0 && b.strength <= 1)
      }
    }
  }
})

test('lens fragments leave the sight line open and rotate around their own centroids', () => {
  const mesh = burstGeometry()
  const vertices = mesh.getAttribute('position')
  const facets = mesh.getAttribute('aFacet')
  assert.equal(vertices.count, facets.count)
  for (let i = 0; i < vertices.count; i += 3) {
    const x = (n: number) => vertices.getX(i + n)
    const y = (n: number) => vertices.getY(i + n)
    const area = (x(1) - x(0)) * (y(2) - y(0)) - (x(2) - x(0)) * (y(1) - y(0))
    assert.ok(Math.abs(area) > 1e-6)
    assert.ok(Math.abs(facets.getX(i) - (x(0) + x(1) + x(2)) / 3) < 1e-6)
    assert.ok(Math.abs(facets.getY(i) - (y(0) + y(1) + y(2)) / 3) < 1e-6)
    for (const n of [0, 1, 2]) {
      assert.ok(Math.max(Math.abs(x(n)), Math.abs(y(n))) >= 0.17)
      assert.equal(facets.getZ(i + n), facets.getZ(i))
    }
  }
  mesh.dispose()
})
