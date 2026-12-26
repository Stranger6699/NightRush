import assert from 'node:assert/strict'
import test from 'node:test'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster } from 'three'
import { cars, isHoverBike } from '../src/game/catalog'
import { displayWheel, radii } from '../src/showroom/model'
import { profiles } from '../src/showroom/models/chassis'

test('showroom: the unloaded tread has paired drainage channels cut into its crown', () => {
  for (const m of cars.keys()) {
    if (isHoverBike(m)) continue
    const wheel = displayWheel(m)
    const { position, surface } = wheel.attributes
    const label = cars[m].code
    // Follow the top meridian from one shoulder to the other. Ignore the
    // rounded outer corners and read the depth of each groove in the mesh.
    const width = profiles[m].tireHalfWidth - 0.042
    const section: { x: number; depth: number }[] = []
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i),
        y = position.getY(i)
      if (surface.getW(i) !== 14 || y < 0 || Math.abs(x) > width || Math.abs(position.getZ(i)) > 1e-6) continue
      section.push({ x, depth: radii[m] - y })
    }
    section.sort((a, b) => a.x - b.x)
    const cuts = section.filter(({ depth }, i) => i > 0 && depth > 0.003 && section[i - 1].depth <= 0.003)
    assert.equal(cuts.length, ['GT', 'RS', 'SP'].includes(label) ? 2 : 4, label)
    for (const { depth } of cuts) assert.ok(depth > 0.0045 && depth < 0.009, label)
    wheel.dispose()
  }
})

test('showroom: each split spoke has one solid stem and an opening between the two arms', () => {
  const material = new MeshBasicMaterial({ side: DoubleSide })
  const ray = new Raycaster()
  ray.ray.direction.set(-1, 0, 0)
  for (const m of cars.keys()) {
    const label = cars[m].code
    if (!['VX', 'S9', 'LM', 'XR'].includes(label)) continue
    const wheel = displayWheel(m)
    const mesh = new Mesh(wheel, material)
    const hit = (fraction: number, angle: number) => {
      const r = fraction * radii[m]
      ray.ray.origin.set(0.5, r * Math.cos(angle), r * Math.sin(angle))
      const [face] = ray.intersectObject(mesh, false)
      assert.ok(face, label)
      return wheel.attributes.surface.getW(face.face!.a)
    }
    const stems = label === 'LM' ? 6 : 5
    for (let i = 0; i < stems; i++) {
      const a = (Math.PI * (i * 2 + (label === 'XR' ? 1 : 0))) / stems
      for (const offset of [-0.045, 0.002, 0.045]) assert.equal(hit(0.223, a + offset), 11, label + ' open stem')
      assert.notEqual(hit(0.46, a), 11, label + ' filled fork')
    }
    wheel.dispose()
  }
  material.dispose()
})

test('showroom: the brake track is an annulus with drilled holes or milled slots', () => {
  for (const m of cars.keys()) {
    if (isHoverBike(m)) continue
    const wheel = displayWheel(m)
    const { position, surface } = wheel.attributes
    const label = cars[m].code
    const vertices = new Map<string, number>()
    const vertex = (i: number) => {
      const key = [position.getX(i), position.getY(i), position.getZ(i)].map(x => Math.round(x * 1e6)).join(',')
      if (!vertices.has(key)) vertices.set(key, vertices.size)
      return vertices.get(key)!
    }
    const edges = new Set<number>()
    let faces = 0
    const indices = wheel.index!.array
    for (let i = 0; i < indices.length; i += 3) {
      if (surface.getW(indices[i]) !== 18) continue
      faces++
      for (let j = 0; j < 3; j++) {
        const a = vertex(indices[i + j]),
          b = vertex(indices[i + ((j + 1) % 3)])
        edges.add(Math.min(a, b) * position.count + Math.max(a, b))
      }
    }
    // A ring has Euler characteristic zero. Each hole in the swept face
    // reduces it by one, irrespective of tessellation or the shader.
    const apertures = edges.size - vertices.size - faces
    assert.equal(apertures, label === 'GT' ? 12 : 72, label)
    wheel.dispose()
  }
})
