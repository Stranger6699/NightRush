import assert from 'node:assert/strict'
import test, { after } from 'node:test'
import { BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial, Raycaster } from 'three'
import { cars, isHoverBike } from '../src/game/catalog'
import { TAU } from '../src/game/math'
import { profiles } from '../src/showroom/models/chassis'
import { displayGeometry, displayWheel, radii } from '../src/showroom/model'

const material = new MeshBasicMaterial({ side: DoubleSide })
after(() => material.dispose())

test('showroom: tyres, rims and brake components have no open or overlapping edges', () => {
  for (const m of cars.keys()) {
    if (isHoverBike(m)) continue
    const label = cars[m].code
    const wheel = displayWheel(m)
    const { position, surface } = wheel.attributes
    const indices = wheel.index!.array
    wheel.computeBoundingBox()
    const { min, max } = wheel.boundingBox!
    assert.ok(Math.abs(min.y + radii[m]) < 1e-6 && Math.abs(max.y - radii[m]) < 1e-6, label + ' ground contact')
    assert.ok(Math.abs(max.x - profiles[m].tireHalfWidth) < 1e-6, label + ' tyre width')

    // UV seams and changes of finish duplicate vertices. Weld positions to
    // the nearest micron before counting the triangles sharing each edge.
    const weld = new Map<string, number>()
    const vertices = Array.from({ length: position.count }, (_, i) => {
      const key = [position.getX(i), position.getY(i), position.getZ(i)].map(x => Math.round(x * 1e6)).join(',')
      if (!weld.has(key)) weld.set(key, i)
      return weld.get(key)!
    })
    const shared = new Map<number, number>()
    for (let i = 0; i < indices.length; i += 3) {
      for (let j = 0; j < 3; j++) {
        const a = vertices[indices[i + j]],
          b = vertices[indices[i + ((j + 1) % 3)]]
        const edge = Math.min(a, b) * position.count + Math.max(a, b)
        shared.set(edge, (shared.get(edge) ?? 0) + 1)
      }
    }
    assert.ok(
      vertices.some(i => surface.getW(i) === 14),
      label + ' missing tyre'
    )
    for (const [edge, count] of shared) assert.equal(count, 2, label + ' open or overlapping wheel edge ' + edge)
    wheel.dispose()
  }
})

test('showroom: both shoulders of the RS have 38 staggered tread cuts in the rubber', () => {
  const m = cars.findIndex(car => car.code === 'RS')
  const wheel = displayWheel(m)
  const mesh = new Mesh(wheel, material)
  const ray = new Raycaster()
  const samples = 38 * 4
  // Aim diagonally into the shoulder so the test reads the actual cuts
  // irrespective of texture detail, camera angle or the inspection mode.
  const shoulders = [-1, 1].map(sign => {
    const depths = Array.from({ length: samples }, (_, i) => {
      const angle = (TAU * i) / samples
      const y = Math.cos(angle),
        z = Math.sin(angle)
      const radius = radii[m] + 0.036
      ray.ray.origin.set(sign * (profiles[m].tireHalfWidth + 0.03), y * radius, z * radius)
      ray.ray.direction.set(-sign, -y, -z).normalize()
      const [hit] = ray.intersectObject(mesh, false)
      assert.ok(hit && wheel.attributes.surface.getW(hit.face!.a) === 14)
      return hit.distance
    })
    const low = Math.min(...depths),
      high = Math.max(...depths)
    assert.ok(high - low > 0.003 && high - low < 0.007)
    const cuts = depths.map(d => d > (low + high) / 2)
    assert.equal(cuts.filter((cut, i) => cut && !cuts[(i + samples - 1) % samples]).length, 38)
    return cuts
  })
  assert.deepEqual(shoulders[0], shoulders[1].slice(2).concat(shoulders[1].slice(0, 2)))
  wheel.dispose()
})

test('showroom: each rim keeps its tyre profile and open spokes with room for the fixed caliper', () => {
  const percent = [79, 79, 76, 68, 78, 77, 70, 80]
  const blades = [10, 10, 5, 10, 10, 12, 8, 10]
  const ray = new Raycaster()
  ray.ray.direction.set(-1, 0, 0)
  for (const m of cars.keys()) {
    if (isHoverBike(m)) continue
    const wheel = displayWheel(m)
    const mesh = new Mesh(wheel, material)
    const { position, surface } = wheel.attributes
    const label = cars[m].code
    let rim = Infinity,
      rotor = 0,
      barrel = 0,
      bridge = 0,
      caliper = -Infinity
    for (const i of wheel.index!.array) {
      const kind = surface.getW(i)
      const r = Math.hypot(position.getY(i), position.getZ(i))
      if (kind === 0) barrel = Math.max(barrel, r)
      if (kind === 3) rim = Math.min(rim, r)
      if (kind === 18) rotor = Math.max(rotor, r)
      if (kind >= 32) {
        bridge = Math.max(bridge, r)
        caliper = Math.max(caliper, position.getX(i))
      }
    }
    assert.equal(Math.round((100 * rim) / radii[m]), percent[m], label)
    assert.ok(bridge > rotor && barrel - bridge > 0.008, label + ' barrel clearance')
    if (label === 'GT') {
      // Between two rim bolts, probe the polished outer step and the
      // recessed seating face on the inside of the three-piece rim.
      const a = (TAU * 0.41) / 5
      const depth = (r: number) => {
        ray.ray.origin.set(0.5, r * Math.cos(a), r * Math.sin(a))
        const [hit] = ray.intersectObject(mesh, false)
        assert.ok(hit && surface.getW(hit.face!.a) === 5, label + ' missing lip')
        return hit.point.x
      }
      assert.ok(depth(rim - 0.017) - depth(rim - 0.027) > 0.04, label + ' shallow dish')
    }

    // Scan a ring across the swept face of the brake disc. Even the back
    // of each spoke has to clear the caliper as it turns through this arc.
    const samples = 240
    const visible = Array.from({ length: samples }, (_, i) => {
      const a = (TAU * i) / samples
      const r = rotor - 0.026
      ray.ray.origin.set(0.5, r * Math.cos(a), r * Math.sin(a))
      const hits = ray.intersectObject(mesh, false)
      assert.ok(hits.length, label + ' missing brake surface')
      for (const hit of hits) {
        const kind = surface.getW(hit.face!.a)
        if (kind === 5 || kind === 11) assert.ok(hit.point.x > caliper, label + ' brake interference')
      }
      return surface.getW(hits[0].face!.a)
    })
    assert.ok(visible.includes(18) && visible.some(kind => kind >= 32), label + ' covered brake')
    const count = visible.filter((kind, i) => kind === 11 && visible[(i + samples - 1) % samples] !== 11).length
    assert.equal(count, blades[m], label + ' spoke count')
    wheel.dispose()
  }
})

test('showroom: every wheel arch covers the tyre width with clearance for the tread', () => {
  const ray = new Raycaster()
  for (const m of cars.keys()) {
    if (isHoverBike(m)) continue
    const { body, glass, wheel, rearWheel } = displayGeometry(m)
    const { position, surface } = body.attributes
    const indices = body.index!.array
    const { trackHalf, tireHalfWidth, frontAxle, rearAxle } = profiles[m]
    const radius = radii[m]
    for (const sign of [-1, 1])
      for (const fraction of [-0.9, 0, 0.9]) {
        const x = sign * (trackHalf + fraction * tireHalfWidth)
        // Cull only by the plane being tested. Include every material, so
        // trim or a body panel intruding in front of the liner also fails.
        const slice: number[] = []
        for (let i = 0; i < indices.length; i += 3) {
          const a = position.getX(indices[i]),
            b = position.getX(indices[i + 1]),
            c = position.getX(indices[i + 2])
          if (Math.min(a, b, c) <= x && x <= Math.max(a, b, c))
            slice.push(indices[i], indices[i + 1], indices[i + 2])
        }
        const section = new BufferGeometry().setAttribute('position', position).setIndex(slice)
        const mesh = new Mesh(section, material)
        for (const axle of [frontAxle, rearAxle]) {
          ray.ray.origin.set(x, profiles[m].hubHeight, axle)
          for (let i = 0; i <= 32; i++) {
            const angle = Math.PI * (i / 32 - 0.5)
            ray.ray.direction.set(0, Math.cos(angle), Math.sin(angle))
            const [hit] = ray.intersectObject(mesh, false)
            const label = cars[m].code + ' arch at ' + [x, axle, angle]
            assert.ok(hit && surface.getW(hit.face!.a) === 3, label + ' missing liner')
            const gap = hit.distance - radius
            assert.ok(gap > 0.008 && gap < 0.05, label + ' clearance ' + gap)
          }
        }
        section.dispose()
      }
    body.dispose()
    glass.dispose()
    wheel!.dispose()
    rearWheel?.dispose()
  }
})
