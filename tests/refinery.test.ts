import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { DoubleSide, Mesh, Raycaster, ShaderMaterial, Vector3 } from 'three'
import { trackFor } from '../src/game/track'
import { buildPlants, type PlantDetail, setPlantDetail } from '../src/graphics/refinery'
import { serviceArches } from '../src/graphics/trackside'

function refinery(t: TestContext, dream: boolean) {
  const track = trackFor(2)
  const material = new ShaderMaterial({ side: DoubleSide })
  const buildings: Mesh[] = []
  const deck: Mesh[] = []
  const detail: PlantDetail[] = []
  t.after(() => {
    for (const mesh of buildings) mesh.geometry.dispose()
    material.dispose()
  })
  const lights = buildPlants(
    {
      batch(batch) {
        if (!batch.count) return
        const mesh = batch.mesh(material)
        buildings.push(mesh)
        return mesh
      },
    },
    track,
    (road, x, z, radius) => {
      const limit = (radius + road.half + 1.5) ** 2
      return road.nodes.every((p, i) => i % 4 !== 0 || (x - p.x) ** 2 + (z - p.z) ** 2 >= limit)
    },
    dream
      ? mesh => {
          if (mesh) deck.push(mesh)
        }
      : undefined,
    detail
  )
  return { track, lights, buildings, deck, detail }
}

test('distant fittings drop from the local draw without losing beacons, tanks or structural spans', t => {
  const { detail } = refinery(t, false)
  assert.ok(detail.length)
  setPlantDetail(detail, new Vector3(0, 2100, 0))
  for (const { mesh, farCount } of detail) {
    const geo = mesh.geometry
    const { surface } = geo.attributes
    const index = geo.index!
    assert.ok(farCount > 0 && farCount < index.count)
    assert.equal(geo.drawRange.count, farCount)
    for (let i = farCount; i < index.count; i++) {
      const type = surface.getW(index.getX(i))
      assert.ok(type === 64 || type === 68, `material ${type} culled`)
    }
  }
  const first = detail[0]
  const geo = first.mesh.geometry
  const sphere = geo.boundingSphere!
  const eye = sphere.center.clone()
  eye.y += sphere.radius + 230
  setPlantDetail(detail, eye)
  assert.equal(geo.drawRange.count, Infinity)
  setPlantDetail(detail, eye, true)
  assert.equal(geo.drawRange.count, first.farCount)
  setPlantDetail(detail, sphere.center, true)
  assert.equal(geo.drawRange.count, Infinity)
  setPlantDetail(detail)
  for (const { mesh } of detail) assert.equal(mesh.geometry.drawRange.count, Infinity)
})

test('refinery plumes and halos stay with their fixtures while the Dream gantries roll with the road', t => {
  const { track, lights, buildings, deck, detail } = refinery(t, true)
  assert.equal(detail.length, 0)
  const bulbs: Vector3[] = []
  const tips: Vector3[] = []
  for (const mesh of buildings) {
    const { position, surface } = mesh.geometry.attributes
    const moving = deck.includes(mesh)
    for (let i = 0; i < position.count; i++) {
      const type = surface.getW(i)
      if (type === 66) assert.ok(moving, 'gantry left behind')
      if (type === 65) assert.ok(!moving, 'storage tank rolled with road')
      if (moving) continue
      if (type === 9) tips.push(new Vector3().fromBufferAttribute(position, i))
      if (type === 2 && surface.getX(i) > surface.getY(i))
        bulbs.push(new Vector3().fromBufferAttribute(position, i))
    }
  }
  assert.ok(lights.lamps.length && lights.vents.length)
  const point = new Vector3()
  for (const lamp of lights.lamps) {
    point.fromArray(lamp)
    assert.ok(
      bulbs.some(p => p.distanceToSquared(point) < 1),
      'halo detached from work light'
    )
  }
  for (const beacon of lights.beacons) {
    point.fromArray(beacon)
    assert.ok(
      tips.some(p => p.distanceToSquared(point) < 0.25),
      'missing aviation light'
    )
  }
  for (const vent of lights.vents) {
    const rim = lights.beacons.filter(([x, , z]) => Math.hypot(x - vent[0], z - vent[2]) < 2)
    assert.equal(rim.length, 2)
    point.fromArray(rim[0]).lerp(new Vector3().fromArray(rim[1]), 0.5)
    assert.ok(point.distanceTo(new Vector3().fromArray(vent)) < 0.25, 'plume offset from flue')
  }

  const ray = new Raycaster()
  ray.ray.direction.set(0, 1, 0)
  for (const [start, count, spacing] of serviceArches) {
    for (let i = 0; i < count; i++) {
      const s = start + i * spacing
      const p = track.at(s)
      ray.ray.origin.set(p.x, p.y, p.z)
      const first = ray.intersectObjects(deck)[0]
      assert.ok(first && first.distance > 9 && first.distance < 15, `missing or low overhead pipes at ${s}`)
    }
  }
})
