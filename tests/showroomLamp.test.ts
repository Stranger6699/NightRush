import assert from 'node:assert/strict'
import test from 'node:test'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, type BufferGeometry } from 'three'
import { unit, cross, sub } from '../src/graphics/mesh'
import { cars, isHoverBike } from '../src/game/catalog'
import { DisplayBatch } from '../src/showroom/model'
import { front, frontPanels } from '../src/showroom/models/carFront'
import { shell } from '../src/showroom/models/carShell'
import { groundProfile } from '../src/showroom/models/clearance'

// The two batches do not share indices. Match complete edges to a micron
// after subdivision and the non-uniform change in ground clearance.
function edges(g: BufferGeometry, material: number, visit: (edge: string) => void) {
  const { position, surface } = g.attributes
  const index = g.index!.array
  const names: string[] = []
  const point = (i: number) =>
    (names[i] ??= [position.getX(i), position.getY(i), position.getZ(i)].map(v => Math.round(v * 1e6)).join(','))
  for (let i = 0; i < index.length; i += 3) {
    if (surface.getW(index[i]) !== material) continue
    for (let k = 0; k < 3; k++) {
      const a = point(index[i + k]),
        b = point(index[i + ((k + 1) % 3)])
      visit(a < b ? a + '/' + b : b + '/' + a)
    }
  }
}

test('showroom: headlamp glass seats on its bezel and clears the recessed emitters', () => {
  const material = new MeshBasicMaterial({ side: DoubleSide })
  const ray = new Raycaster()
  ray.ray.direction.set(0, 0, -1)
  for (const model of cars.keys()) {
    if (isHoverBike(model)) continue
    const { code } = cars[model]
    const b = new DisplayBatch(),
      windows = new DisplayBatch()
    const skin = shell(model)
    front(b, windows, skin)
    const { form } = groundProfile(skin)
    const body = form(b.geometry()),
      glass = form(windows.geometry())
    const rim = new Set<string>()
    edges(glass, 19, key => {
      if (!rim.delete(key)) rim.add(key)
    })
    assert.ok(rim.size > 0, code + ' missing glass perimeter')
    edges(body, 5, key => rim.delete(key))
    assert.equal(rim.size, 0, code + ' unsupported glass edges')

    const cover = new Mesh(glass, material)
    glass.computeBoundingBox()
    const { min, max } = glass.boundingBox!
    const { position, surface } = body.attributes
    let checked = 0
    for (let i = 0; i < position.count; i++) {
      const type = surface.getW(i)
      if (type !== 6 && type !== 8) continue
      const p = ray.ray.origin.fromBufferAttribute(position, i)
      // Left and right modules are mirrored. Exclude the external amber
      // markers and the R7's uncovered daytime strip in its lower duct.
      if (p.x < 0 || (code === 'R7' && p.y < 0.5)) continue
      if (type === 6 && (p.x > max.x + 0.005 || p.y < min.y - 0.005)) continue
      const gap = ray.intersectObject(cover)[0]?.distance
      if (!(gap >= 0.004 && gap < 0.065)) assert.fail(code + ' emitter to glass gap ' + gap + ' at ' + p.toArray())
      checked++
    }
    assert.ok(checked > 0, code + ' missing recessed lamps')
    body.dispose()
    glass.dispose()
  }
  material.dispose()
})

// Project a cover vertex back to the uncut bumper at the same (x,y).
// The lens mesh uses a skewed and rounded aperture, not the UV space
// of the underlying pressing. Solve for that pressing in two dimensions.
function underLens(face: ReturnType<typeof frontPanels>['face'], x: number, y: number) {
  let u = x,
    v = y
  const h = 1e-5
  for (let i = 0; i < 10; i++) {
    const p = face(u, v),
      a = sub(face(u + h, v), p),
      b = sub(face(u, v + h), p)
    const dx = x - p[0],
      dy = y - p[1]
    if (Math.abs(dx) + Math.abs(dy) < 1e-7) return { depth: p[2], normal: unit(cross(a, b)) }
    const scale = h / (a[0] * b[1] - a[1] * b[0])
    u += scale * (dx * b[1] - dy * b[0])
    v += scale * (dy * a[0] - dx * a[1])
  }
  assert.fail('lamp cover outside bumper at ' + [x, y])
}

test('showroom: swept covers leave the fender tangentially and clear the uncut skin', () => {
  for (const model of cars.keys()) {
    // The GT has recessed circular lamps behind a full-width grille.
    if (isHoverBike(model) || model === 2) continue
    const s = shell(model)
    const name = cars[model].code
    const { face } = frontPanels(s)
    const glass = new DisplayBatch()
    front(new DisplayBatch(), glass, s)
    const g = glass.geometry()
    const { position, normal, uv } = g.attributes
    let checked = 0
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i),
        y = position.getY(i)
      // Only test one half and exclude the rally car's separate fog lamp.
      if (x < 0 || (model === 3 && y < 0.43)) continue
      const skin = underLens(face, x, y)
      const offset = skin.depth - position.getZ(i)
      const u = uv.getX(i),
        v = uv.getY(i)
      if (model === 6) {
        // The roadster has a domed lens and a raised circular metal surround.
        assert.ok(offset > 0.002 && offset < 0.02, name + ' round cover offset ' + offset)
        checked++
        continue
      }
      assert.ok(offset > 0.00099 && offset < 0.00601, name + ' lens offset ' + offset)
      if (u > 0 && u < 1 && v > 0 && v < 1) continue
      const [a, b, c] = skin.normal
      const alignment = Math.abs(a * normal.getX(i) + b * normal.getY(i) + c * normal.getZ(i))
      assert.ok(alignment > Math.cos(Math.PI / 180), name + ' raised or folded lens edge at ' + [x, y])
      assert.ok(Math.abs(offset - 0.001) < 0.00001, name + ' non-uniform bezel')
      checked++
    }
    assert.ok(checked > 30, name + ' missing lens samples')
    g.dispose()
  }
})
