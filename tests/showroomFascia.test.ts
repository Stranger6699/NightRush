import assert from 'node:assert/strict'
import test, { after } from 'node:test'
import { Box3, DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { cars, isHoverBike } from '../src/game/catalog'
import { sillHeight } from '../src/graphics/carProfile'
import { DisplayBatch, displayGeometry } from '../src/showroom/model'
import { groundProfile } from '../src/showroom/models/clearance'
import { front } from '../src/showroom/models/carFront'
import { exhausts, rear } from '../src/showroom/models/carRear'
import { lightCenters } from '../src/showroom/models/carRearLamps'
import { shell } from '../src/showroom/models/carShell'

const material = new MeshBasicMaterial({ side: DoubleSide })
const ray = new Raycaster()
const direction = new Vector3(0, 0, -1)

function rearView(model: number) {
  const { body } = displayGeometry(model)
  const mesh = new Mesh(body, material)
  const { position, surface } = body.attributes
  const at = (x: number, y: number) => {
    ray.set(new Vector3(x, y, 4), direction)
    return ray.intersectObject(mesh).map(hit => ({ type: surface.getW(hit.face!.a), z: hit.point.z }))
  }
  return { at, position, surface, indices: body.index!.array }
}

test('showroom: every painted bumper edge joins another panel, a recess or the body shell', () => {
  for (const model of cars.keys()) {
    if (isHoverBike(model)) continue
    const skin = shell(model)
    for (const build of [front, rear]) {
      const b = new DisplayBatch()
      build(b, new DisplayBatch(), skin)
      const end = build === front ? skin.start : skin.finish
      const shape = b.geometry(),
        index = shape.index!.array
      const { position, surface, normal } = shape.attributes
      const context = cars[model].code + (build === front ? ' front' : ' rear')
      // Weld separately sampled patches at 10 µm. Count all materials so
      // a grille return can close an opening in the painted panel.
      const stations = new Map<string, number>()
      const id = Array.from({ length: position.count }, (_, i) => {
        const key = [position.getX(i), position.getY(i), position.getZ(i)].map(x => Math.round(x * 1e5)).join(',')
        if (!stations.has(key)) stations.set(key, stations.size)
        return stations.get(key)!
      })
      const edges = new Map<number, number>()
      const a = new Vector3(),
        c = new Vector3(),
        n = new Vector3()
      // The bonnet and boot use a different paint tag to the quarters.
      // Check tangent planes across both joins, even when the two grid
      // parameterizations have opposite winding.
      const deck = new Map<number, number>()
      for (let i = 0; i < id.length; i++) if (surface.getW(i) === 22) deck.set(id[i], i)
      let shared = 0
      for (let i = 0; i < id.length; i++) {
        if (surface.getW(i) !== 1) continue
        const other = deck.get(id[i])
        if (other === undefined) continue
        const alignment = a.fromBufferAttribute(normal, i).dot(c.fromBufferAttribute(normal, other))
        assert.ok(Math.abs(alignment) > Math.cos((4 * Math.PI) / 180), context + ' creased shoulder')
        shared++
      }
      assert.ok(shared >= 24, context + ' missing deck joint')
      for (let j = 0; j < index.length; j += 3) {
        const tag = surface.getW(index[j])
        const paint = tag === 1 || tag === 22
        if (paint || tag === 13) {
          const origin = n.fromBufferAttribute(position, index[j])
          a.fromBufferAttribute(position, index[j + 1]).sub(origin)
          c.fromBufferAttribute(position, index[j + 2]).sub(origin)
          a.cross(c)
          for (let k = 0; k < 3; k++)
            assert.ok(a.dot(n.fromBufferAttribute(normal, index[j + k])) > 0, context + ' folded skin or grille')
        }
        for (let k = 0; k < 3; k++) {
          const i = index[j + k],
            l = index[j + ((k + 1) % 3)]
          const key = Math.min(id[i], id[l]) * stations.size + Math.max(id[i], id[l])
          // Zero denotes an edge accounted for, including the open joint
          // that is subsequently connected to the end of the monocoque.
          const joint = Math.abs(position.getZ(i) - end) < 1e-5 && Math.abs(position.getZ(l) - end) < 1e-5
          edges.set(key, paint && !joint && !edges.has(key) ? i + 1 : 0)
        }
      }
      for (const i of edges.values())
        if (i) assert.fail(context + ' open edge at ' + a.fromBufferAttribute(position, i - 1).toArray())
      shape.dispose()
    }
  }
})

test('showroom: clear headlamp domes remain continuous after exhibit subdivision', () => {
  for (const [code, covers] of [
    ['GT', 4],
    ['RS', 4],
    ['SP', 2],
  ] as const) {
    const model = cars.findIndex(car => car.code === code)
    const { glass } = displayGeometry(model)
    const { position, surface } = glass.attributes
    const index = glass.index!.array
    const vertices = new Set<string>(),
      edges = new Set<string>()
    let faces = 0
    // A fan and its outer ring have separate vertices. Weld their positions
    // to a micron before counting edges in each open disk (V - E + F = 1).
    const point = (id: number) =>
      [position.getX(id), position.getY(id), position.getZ(id)].map(x => Math.round(x * 1e6)).join(',')
    for (let i = 0; i < index.length; i += 3) {
      if (surface.getW(index[i]) !== 19 || position.getZ(index[i]) >= 0) continue
      const triangle = [point(index[i]), point(index[i + 1]), point(index[i + 2])]
      for (let j = 0; j < 3; j++) {
        const a = triangle[j],
          b = triangle[(j + 1) % 3]
        vertices.add(a)
        edges.add(a < b ? a + '/' + b : b + '/' + a)
      }
      faces++
    }
    assert.equal(vertices.size - edges.size + faces, covers, code + ' broken lens seam')
  }
})

test('showroom: front splitter joins both sill returns and has a solid leading edge', () => {
  for (const code of ['R7', 'GT', 'RS', 'S9', 'SP']) {
    const model = cars.findIndex(car => car.code === code)
    const s = shell(model)
    const { start, side } = s
    const { section } = groundProfile(s)
    const edge = side(start, sillHeight)[0]
    const { body } = displayGeometry(model)
    const { position, surface } = body.attributes
    let bottom = Infinity,
      top = 0
    const index = body.index!.array
    const nose = new Set<string>(),
      sill = new Set<string>()
    const point = (x: number, y: number) => [Math.round(x * 1e5), Math.round(y * 1e5)].join(',')
    for (let j = 0; j < index.length; j++) {
      const i = index[j]
      if (surface.getW(i) !== 4) continue
      const x = position.getX(i),
        y = position.getY(i),
        z = position.getZ(i)
      if (x === 0 && z < start - 0.11 && y < section(z, 0.18).height) {
        bottom = Math.min(bottom, y)
        top = Math.max(top, y)
      }
      if (Math.abs(start - z) > 1e-5 || y > section(start, sillHeight).height + 1e-5) continue
      // Require the same knot on triangles coming from both sides of the joint.
      const tri = j - (j % 3)
      for (let t = tri; t < tri + 3; t++) {
        const d = position.getZ(index[t]) - start
        if (Math.abs(d) > 1e-5) (d < 0 ? nose : sill).add(point(x, y))
      }
    }
    assert.ok(bottom > 0.08 && top - bottom > 0.04, code + ' splitter clearance or thickness')
    for (const sign of [-1, 1])
      for (const [x, y] of [
        [0, sillHeight],
        [0.025, 0.14],
        [0.02285, 0.134],
        [0.02, 0.109],
      ]) {
        const knot = point(sign * (edge + x), section(start, y).height)
        assert.ok(nose.has(knot) && sill.has(knot), code + ' sill return at ' + knot)
      }
  }
})

test('showroom: the rear screens, plate lettering and exhaust throats are unobstructed', () => {
  const ducts: Record<string, [number, number, number]> = {
    R7: [0.718, 0.414, 0.018],
    RS: [0.694, 0.39, 0.018],
    VX: [0.649, 0.537, -0.038],
    LM: [0.642, 0.529, -0.038],
    XR: [0.643, 0.509, -0.038],
  }
  for (const model of cars.keys()) {
    if (isHoverBike(model)) continue
    const { at, position, surface, indices } = rearView(model)
    const context = cars[model].code
    const s = shell(model)
    const { section } = groundProfile(s)
    if (ducts[context]) {
      const [x, y, depth] = ducts[context]
      for (const side of [-1, 1]) {
        const hits = at(x * side, section(s.p.length, y).height)
        assert.equal(hits[0].type, 13, context + ' covered cooler')
        assert.ok(hits[0].z < shell(model).p.length + depth, context + ' shallow cooler')
      }
    }
    const plate = new Box3()
    for (const i of indices)
      if (surface.getW(i) === 9) plate.expandByPoint(new Vector3().fromBufferAttribute(position, i))
    assert.ok(!plate.isEmpty(), context)
    const p = plate.getCenter(new Vector3())
    for (const x of [0.054, 0.5, 0.946])
      for (const y of [0.084, 0.916]) {
        p.x = plate.min.x + x * (plate.max.x - plate.min.x)
        p.y = plate.min.y + y * (plate.max.y - plate.min.y)
        const hits = at(p.x, p.y)
        assert.equal(hits[0].type, 9, context + ' covered plate')
        const behind = hits.find(hit => hit.type !== 9)
        assert.ok(behind && p.z - behind.z > 0.008, context + ' plate depth conflict')
      }
    for (const [x, y, z] of exhausts(model))
      for (const sign of [-1, 1]) {
        const throat = at(sign * x, section(z, y).height)[0]
        assert.equal(throat.type, 0, context + ' exhaust blocked by the bumper')
        assert.ok(z - throat.z > 0.04, context + ' shallow exhaust')
      }
  }
})

test('showroom: the S9 light guide is visible around the full perimeter, including the two rounded returns', () => {
  const model = cars.findIndex(car => car.code === 'S9')
  const [x, top] = lightCenters[model]
  const radius = 0.09,
    center = top - radius
  const { at } = rearView(model)
  for (const side of [-1, 1]) {
    for (const rail of [-1, 1])
      for (const t of [0, 0.25, 0.5, 0.75, 1]) assert.equal(at(side * x * t, center + rail * radius)[0].type, 7)
    for (const a of [-Math.PI / 3, -Math.PI / 6, 0, Math.PI / 6, Math.PI / 3])
      assert.equal(at(side * (x + radius * Math.cos(a)), center + radius * Math.sin(a))[0].type, 7)
  }
})

after(() => {
  material.dispose()
})
