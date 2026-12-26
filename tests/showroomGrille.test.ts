import assert from 'node:assert/strict'
import test, { after } from 'node:test'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster } from 'three'
import { cars, isHoverBike } from '../src/game/catalog'
import { DisplayBatch } from '../src/showroom/model'
import { front } from '../src/showroom/models/carFront'
import { shell } from '../src/showroom/models/carShell'
import { groundProfile } from '../src/showroom/models/clearance'
import { radiatorGrille } from '../src/showroom/models/grille'

const material = new MeshBasicMaterial({ side: DoubleSide })
const ray = new Raycaster()

test('showroom: a cut honeycomb is sealed at the frame and open through its mirrored centre holes', () => {
  // An unpainted taper with the same grille support and final subdivision
  // as the car. Leave the aperture in the XY plane to measure depth.
  const b = new DisplayBatch()
  radiatorGrille(b, (u, v) => [(0.27 + 0.067 * v) * u, 0.13 * v, 0], 12, 7, { along: t => t, centre: true })
  b.mirrorX(0)
  const geometry = b.geometry()
  const mesh = new Mesh(geometry, material)
  const { position } = geometry.attributes
  const indices = geometry.index!.array
  const knots = new Map<string, number>()
  const ids = Array.from({ length: position.count }, (_, i) => {
    const key = [position.getX(i), position.getY(i), position.getZ(i)].map(x => Math.round(x * 1e6)).join(',')
    if (!knots.has(key)) knots.set(key, knots.size)
    return knots.get(key)!
  })
  // Only the mounting perimeter at z=0 is normally closed by the fascia.
  // Count both copies at the centre to catch overlap or a missing half-cell.
  const edges = new Map<number, number>()
  for (let i = 0; i < indices.length; i += 3)
    for (let k = 0; k < 3; k++) {
      const a = indices[i + k],
        c = indices[i + ((k + 1) % 3)]
      if (!position.getZ(a) && !position.getZ(c)) continue
      const edge = Math.min(ids[a], ids[c]) * knots.size + Math.max(ids[a], ids[c])
      edges.set(edge, (edges.get(edge) ?? 0) + 1)
    }
  for (const val of edges.values()) assert.equal(val, 2, 'unpaired or doubled perforation edge')
  for (const sign of [-1, 1]) {
    ray.ray.origin.set(sign * 0.004, 0.065, 0)
    ray.ray.direction.set(0, 0, 1)
    assert.ok(ray.intersectObject(mesh, false)[0].point.z > 0.031, 'plugged hole')
    ray.ray.direction.set(sign * 0.6, 0, 1).normalize()
    const side = ray.intersectObject(mesh, false)[0].point
    assert.ok(side.z > 0.004 && side.z < 0.011, 'missing inner wall')
  }
  geometry.dispose()
})

test('showroom: brake duct wires pass over then under, with a clear gap between neighbouring strands', () => {
  // Ten by six pitches. Leave the receiver planar so a direct sightline
  // through the middle of a diamond must end at the radiator.
  const b = new DisplayBatch()
  radiatorGrille(b, (u, v) => [0.214 * u, 0.13 * v, 0], 10, 6, { along: t => t, centre: false, woven: true })
  const geometry = b.geometry()
  const mesh = new Mesh(geometry, material)
  ray.ray.direction.set(0, 0, 1)
  const at = (x: number, y: number) => {
    // The edge clamp hides two millimetres at each end. Bias the ray
    // just off the wire apex to get one hit per wall at either crossing.
    ray.ray.origin.set(0.002 + x * 0.021, 0.00201 + y * 0.021, 0)
    return ray.intersectObject(mesh, false)
  }
  const [end, ...extra] = at(4.5, 3)
  assert.equal(extra.length, 0)
  assert.ok(end.distance > 0.03)
  for (const delta of [0, 0.5, 1, 1.5]) {
    const hits = at(4 + delta, 3 + delta)
    assert.equal(hits.length, 5)
    assert.ok(hits[1].distance - hits[0].distance > 0.0024)
    assert.ok(hits[2].distance - hits[1].distance > 0.0007)
    assert.ok(hits[3].distance - hits[2].distance > 0.0024)
    const n = hits[0].face!.normal
    assert.equal(n.x * n.y > 0, Number.isInteger(delta), 'the same wire stayed on top')
  }
  geometry.dispose()
})

test('showroom: each car has a clear front aperture, a full-depth web and a separate dark radiator', () => {
  for (const m of cars.keys()) {
    if (isHoverBike(m)) continue
    const b = new DisplayBatch()
    const skin = shell(m)
    front(b, new DisplayBatch(), skin)
    const geometry = groundProfile(skin).form(b.geometry())
    const mesh = new Mesh(geometry, material)
    const { position: p, surface } = geometry.attributes
    const index = geometry.index!.array
    const at = (x: number, y: number) => {
      ray.ray.origin.set(x, y, -4)
      ray.ray.direction.set(0, 0, 1)
      return ray.intersectObject(mesh, false).map(h => ({
        z: h.point.z,
        material: surface.getW(h.face!.a),
        red: surface.getX(h.face!.a),
      }))
    }
    // Use the first vertical hex edge next to the centreline. Follow its
    // actual height so a change to the bumper doesn't invalidate the ray.
    let checked = false
    for (let k = 0; k < index.length; k += 3) {
      const a = index[k],
        c = index[k + 1],
        d = index[k + 2]
      if (surface.getW(a) !== 3) continue
      const x = p.getX(a),
        y = (p.getY(a) + p.getY(c)) * 0.5
      if (
        x < 0.008 ||
        x > 0.012 ||
        y > 0.39 ||
        x !== p.getX(c) ||
        x - p.getX(d) < 0.0007 ||
        Math.abs(p.getY(a) - p.getY(c)) < 0.009
      )
        continue
      const [lip, back, core] = at(x * 0.934, y)
      const [clear] = at(0.001, y)
      // Slats ahead of the screen can obscure some of its rows.
      if (lip?.material !== 3 || clear?.material !== 0) continue
      const code = cars[m].code
      assert.ok(back && back.z - lip.z > 0.009, code + ' thin honeycomb')
      assert.ok(core && core.z - back.z > 0.018, code + ' missing plenum')
      assert.ok(
        Math.abs(clear.z - core.z) < 0.002 && clear.red < lip.red * 0.25,
        code + ' blocked or bright radiator'
      )
      checked = true
      break
    }
    assert.ok(checked, cars[m].code + ' missing grille')
    geometry.dispose()
  }
})

after(() => material.dispose())
