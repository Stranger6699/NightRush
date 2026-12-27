import assert from 'node:assert/strict'
import test from 'node:test'
import { Frustum, Mesh, OrthographicCamera, ShaderMaterial } from 'three'
import { Batch } from '../src/graphics/mesh'
import { cityMesh } from '../src/graphics/visibility'

function view(x: number) {
  const camera = new OrthographicCamera(x - 10, x + 10, 10, -10, 0.1, 1500)
  return new Frustum().setFromProjectionMatrix(camera.projectionMatrix)
}

// The renderer intersects each material group with the track's existing range.
function submitted(mesh: Mesh, frustum: Frustum) {
  if (!mesh.intersectsFrustum(frustum)) return { start: 0, end: 0 }
  const { drawRange, groups, index } = mesh.geometry
  assert.ok(index)
  const group = Array.isArray(mesh.material) ? groups[0] : { start: 0, count: index.count }
  assert.ok(groups.length <= 1)
  return {
    start: Math.max(group.start, drawRange.start),
    end: Math.min(group.start + group.count, drawRange.start + drawRange.count, index.count),
  }
}

test('city batches trim offscreen ends for each camera without changing the track detail range', () => {
  const batch = new Batch()
  for (let x = -160; x <= 160; x++) batch.box(x, 0, -20, 1, 1, 1, 0)
  const geometry = batch.geometry()
  const material = new ShaderMaterial()
  const mesh = cityMesh(geometry, material)
  const total = batch.indexCount
  const indices = total / 321
  const first = submitted(mesh, view(0))
  assert.ok(first.start > 0 && first.end < total)
  assert.ok(first.start <= 150 * indices && first.end >= 171 * indices)
  const left = submitted(mesh, view(-150))
  assert.equal(left.start, 0)
  assert.ok(left.end < first.end)
  const right = submitted(mesh, view(150))
  assert.equal(right.end, total)
  assert.ok(right.start > first.start)
  assert.deepEqual(submitted(mesh, view(0)), first)
  assert.deepEqual(geometry.drawRange, { start: 0, count: Infinity })

  geometry.setDrawRange(3 * indices, 123 * indices)
  assert.deepEqual(submitted(mesh, view(150)), { start: 0, end: 0 })
  assert.equal(submitted(mesh, view(-150)).start, 3 * indices)
  assert.equal(submitted(mesh, view(-35)).end, 126 * indices)
  assert.deepEqual(geometry.drawRange, { start: 3 * indices, count: 123 * indices })

  // A transformed train, or a section about to twist on a Dream lap,
  // can enter the frame even though its untransformed endpoints are hidden.
  geometry.setDrawRange(0, Infinity)
  mesh.matrixWorld.makeTranslation(100, 0, 0)
  assert.deepEqual(submitted(mesh, view(0)), { start: 0, end: total })
  mesh.matrixWorld.identity()
  geometry.setAttribute('aRibbon', geometry.attributes.surface)
  assert.deepEqual(submitted(mesh, view(0)), { start: 0, end: total })
  material.dispose()
  geometry.dispose()
})

test('moving rotors, spectators and faces spanning the entire view survive clipping in both city formats', () => {
  const material = new ShaderMaterial()
  for (const compact of [false, true]) {
    const b = new Batch()
    b.tri([80, 4, -20], [88, 4, -20], [80, 7, -20], [0, 32.7])
    for (let i = 0; i < 100; i++) b.box(90, i, -10, 1, 1, 1, 0)
    b.tri([72, 3, -20], [72, 4, -20], [73, 5, -20], [0, 34])
    for (let i = 0; i < 100; i++) b.box(90, i, -10, 1, 1, 1, 0)
    b.tri([-90, 0, -20], [90, 0, -20], [0, 18, -20], 0)
    const geometry = b.geometry(compact)
    const mesh = cityMesh(geometry, material)
    assert.deepEqual(submitted(mesh, view(0)), { start: 0, end: b.indexCount })
    geometry.setDrawRange(3 + 100 * 36, 3 + 100 * 36)
    const crowd = submitted(mesh, view(0))
    assert.equal(crowd.start, 3 + 100 * 36)
    assert.ok(crowd.end > crowd.start)
    geometry.dispose()
  }
  material.dispose()
})

test('a growing batch mirrors only completed faces and exports no spare vertices', () => {
  const b = new Batch()
  b.tri([0, 0, 0], [1, 0, 0], [0, 1, 0], 0)
  const first = b.count
  for (let i = 0; i < 46; i++) b.tri([i, 1, 1], [i, 2, 0], [i + 1, 0, 1], [0x4080c0, 2, 1.7])
  b.setUVFrom(first, 5, 6, 2)
  const original = b.geometry()
  const end = b.count
  b.mirrorX(first)
  b.scaleFrom(end, 1.5)
  const both = b.geometry()
  const { position, normal, surface, uv } = both.attributes
  assert.equal(b.count, end * 2 - first)
  for (const attr of Object.values(both.attributes)) assert.equal(attr.count, b.count)
  assert.equal(uv.getX(0), 0)
  assert.deepEqual(
    both.index!.array,
    Uint16Array.from({ length: b.count }, (_, i) => i)
  )
  for (let i = first; i < end; i++) {
    const j = i + end - first
    assert.equal(position.getX(j), -original.attributes.position.getX(i) * 1.5)
    assert.equal(position.getY(j), position.getY(i) * 1.5)
    assert.equal(position.getZ(j), position.getZ(i) * 1.5)
    assert.equal(normal.getX(j), normal.getX(i))
    assert.equal(normal.getY(j), -normal.getY(i))
    assert.equal(normal.getZ(j), -normal.getZ(i))
    assert.deepEqual(surface.array.slice(4 * j, 4 * j + 4), surface.array.slice(4 * i, 4 * i + 4))
    assert.equal(uv.getX(j), 5)
    assert.equal(uv.getY(j), 6)
  }
  original.dispose()
  both.dispose()
})
