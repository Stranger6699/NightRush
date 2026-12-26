import assert from 'node:assert/strict'
import test from 'node:test'
import {
  DoubleSide,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Raycaster,
  Vector3,
  type BufferGeometry,
} from 'three'
import { cars } from '../src/game/catalog'
import { profiles } from '../src/showroom/models/chassis'
import { displayGeometry } from '../src/showroom/model'
import { groundProfile } from '../src/showroom/models/clearance'
import { shell } from '../src/showroom/models/carShell'
import { Framing, preset, designView, views, studies, closeup } from '../src/showroom/views'

function checkMesh(g: BufferGeometry, label: string) {
  const { position, normal, uv, surface } = g.attributes
  const indices = g.index!.array
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3()
  assert.ok(indices.length > 0 && indices.length % 3 === 0, label)
  for (const attr of [normal, uv, surface]) {
    assert.equal(attr.count, position.count, label)
    assert.ok(attr.array.every(Number.isFinite), label)
  }
  let min = Infinity,
    error = 0
  for (let j = 0; j < indices.length; j += 3) {
    a.fromBufferAttribute(position, indices[j])
    b.fromBufferAttribute(position, indices[j + 1])
    c.fromBufferAttribute(position, indices[j + 2])
    const face = b.sub(a).cross(c.sub(a))
    min = Math.min(min, face.lengthSq())
    // The renderer shows both sides. A folded triangle can disappear at
    // one angle and show up as a kink or a dark pit at another angle.
    for (let k = 0; k < 3; k++) {
      a.fromBufferAttribute(normal, indices[j + k])
      if (face.dot(a) < 0) assert.fail(label + ' folded face at triangle ' + j / 3)
    }
  }
  for (let i = 0; i < normal.count; i++)
    error = Math.max(error, Math.abs(a.fromBufferAttribute(normal, i).lengthSq() - 1))
  assert.ok(min > 1e-24, label + ' degenerate face')
  assert.ok(error < 1e-5, label + ' invalid normal')
}

// Exercise the actual projection, including the shift of the mirrored lens.
// All triangles live inside their vertices' convex hull, so the extrema
// of the projection suffice even on wheels reflected across the centre.
function checkViews(m: number, geometry: ReturnType<typeof displayGeometry>) {
  const rig = new Framing(m, geometry)
  const camera = new PerspectiveCamera(),
    mirror = new PerspectiveCamera()
  const projection = new Matrix4(),
    flip = new Matrix4().makeScale(1, -1, 1)
  const p = profiles[m]
  for (const [i, [label, , , x, y, z]] of studies(m).entries()) {
    for (const aspect of [1.97, 0.53]) {
      for (const delta of [0, 51, -78]) {
        const orbit = closeup(m, i)
        orbit.yaw += delta
        orbit.elevation += delta * 0.038
        rig.frame(orbit, aspect, camera, mirror)
        const screen = new Vector3(x, y + rig.rideHeight, z).project(camera)
        assert.ok(Math.hypot(screen.x, screen.y) < 1e-6, cars[m].code + ' lost detail ' + label)
        assert.ok(Math.abs(screen.z) < 1, cars[m].code + ' cropped ' + label)
      }
    }
  }
  for (const [aspect, frame] of [
    [1.5, preset],
    [0.47, preset],
    [2.76, preset],
    [1.5, designView],
  ] as const) {
    for (const i of views.keys()) {
      rig.frame(frame(i), aspect, camera, mirror)
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      const reflected = new Matrix4()
        .multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse)
        .multiply(flip)
      const values = projection.elements
      for (let k = 0; k < 16; k++) {
        const sign = k % 4 === 1 ? -1 : 1
        assert.ok(
          Math.abs(values[k] - sign * reflected.elements[k]) < 1e-7,
          'mirrored camera must share the same framing'
        )
      }
      let bound = 0
      const measure = (part: BufferGeometry, d = 1, x = 0, y = 0, z = 0) => {
        const a = part.attributes.position
        for (let n = 0; n < a.count; n++) {
          const X = x + d * a.getX(n),
            Y = y + a.getY(n),
            Z = z + a.getZ(n)
          const w = values[3] * X + values[7] * Y + values[11] * Z + values[15]
          const u = values[0] * X + values[4] * Y + values[8] * Z + values[12]
          const v = values[1] * X + values[5] * Y + values[9] * Z + values[13]
          const depth = values[2] * X + values[6] * Y + values[10] * Z + values[14]
          if (!(w > 0 && Math.abs(depth) < w)) assert.fail(cars[m].code + ' depth clip')
          bound = Math.max(bound, Math.max(Math.abs(u), Math.abs(v)) / w)
        }
      }
      measure(geometry.body, 1, 0, rig.rideHeight)
      measure(geometry.glass, 1, 0, rig.rideHeight)
      if (geometry.wheel)
        for (const d of [-1, 1])
          for (const z of [p.frontAxle, p.rearAxle])
            measure(
              z > 0 && geometry.rearWheel ? geometry.rearWheel : geometry.wheel,
              d,
              d * p.trackHalf,
              p.hubHeight,
              z
            )
      assert.ok(
        bound < (frame === designView ? 0.962 : 0.924) && bound > 0.63,
        cars[m].code + ' camera ' + i + ' at ' + aspect + ' crop ' + bound
      )
    }
  }
}

function checkDucts(m: number, body: BufferGeometry) {
  const shape = shell(m)
  if (!shape.intake) return
  const { section } = groundProfile(shape)
  const wall = new MeshBasicMaterial({ side: DoubleSide })
  const mesh = new Mesh(body, wall)
  const ray = new Raycaster()
  for (const d of [-1, 1]) {
    ray.ray.direction.set(-d, 0, 0)
    // Probe on both sides of the splitter, deliberately clear of the blades.
    for (const [u, v] of [
      [0.18, 0.21],
      [0.35, 0.21],
      [m === 5 ? 0.65 : 0.813, 0.51],
    ]) {
      const [z, y] = shape.intake(u, v)
      const x = shape.side(z, y)[0]
      ray.ray.origin.set(d * 2, section(z, y).height, z)
      const hits = ray.intersectObject(mesh, false)
      const cooler = hits.findIndex(hit => body.attributes.surface.getW(hit.face!.a) === 20)
      const code = cars[m].code
      assert.ok(cooler === 0 || cooler === 2, code + ' blocked side grille')
      const distance = (i: number) => x - d * hits[i].point.x
      // The radiator is 24 mm behind the retaining flange. Through a
      // punched cell the ray reaches it directly. Between cells it also
      // crosses the front and back of the perforated metal.
      const depth = distance(cooler) - 0.024
      assert.ok(depth > 0.079 && depth < 0.112, code + ' duct depth ' + depth)
      if (cooler) {
        assert.equal(body.attributes.surface.getW(hits[0].face!.a), 3)
        assert.equal(body.attributes.surface.getW(hits[1].face!.a), 0)
        const wall = distance(1) - distance(0)
        assert.ok(wall > 0.0094 && wall < 0.0102, code + ' broken honeycomb')
        assert.ok(Math.abs(distance(cooler) - distance(1) - 0.0124) < 0.00016, code + ' side radiator separation')
      }
    }
  }
  wall.dispose()
}

test('showroom: every exhibit has valid surfaces, open side ducts and complete six-view framing', () => {
  assert.equal(views.length, 6)
  for (const m of cars.keys()) {
    const geometry = displayGeometry(m)
    for (const [part, g] of Object.entries(geometry)) if (g) checkMesh(g, cars[m].code + ' ' + part)
    checkViews(m, geometry)
    if (geometry.wheel) checkDucts(m, geometry.body)
    for (const g of Object.values(geometry)) g?.dispose()
  }
})
