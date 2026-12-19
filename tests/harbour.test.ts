import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { DoubleSide, type Mesh, Raycaster, ShaderMaterial, Vector3 } from 'three'
import { Track } from '../src/game/track'
import { buildBay, inBridgeSpan, seaLevel } from '../src/graphics/harbour'
import { coastGate, pierGates } from '../src/graphics/shoreline'

const track = new Track(1)
const material = new ShaderMaterial({ side: DoubleSide })
const meshes: Mesh[] = []
buildBay(
  {
    batch(b) {
      const mesh = b.mesh(material)
      meshes.push(mesh)
      return mesh
    },
  },
  track
)

after(() => {
  for (const m of meshes) m.geometry.dispose()
  material.dispose()
})

test('bridge footings clear the driving lanes and reserve the roadsides for cable anchorages', () => {
  let checked = 0
  for (const { geometry } of meshes) {
    const p = geometry.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i)
      // The local track projection searches three segments either way.
      let nearest = -1,
        best = (track.half + 6) ** 2
      for (let j = 0; j < track.count; j += 4) {
        const q = track.nodes[j]
        const d = (x - q.x) ** 2 + (z - q.z) ** 2
        if (d < best) {
          best = d
          nearest = j
        }
      }
      if (nearest < 0) continue
      const hit = track.project(x, z, nearest * track.step)
      const height = y - hit.p.y
      const clearance = Math.abs(hit.offset) - track.half
      if (height <= 0.05 || height >= 5 || clearance > 4) continue
      assert.ok(clearance >= 0, 'Track obstruction at station ' + hit.s)
      assert.ok(inBridgeSpan(track, hit.s))
      checked++
    }
  }
  assert.ok(checked > 0)
  assert.equal(inBridgeSpan(track, track.length * 0.44), false)
})

test('the full sweep of each rotor fits the batch bounds and clears water and road', () => {
  let turbines = 0
  for (const { geometry } of meshes) {
    const { position, normal, uv, surface } = geometry.attributes
    const rotors = new Map<number, { centre: Vector3; axis: Vector3; radius: number }>()
    for (let i = 0; i < position.count; i++) {
      const rate = surface.getW(i)
      if (rate < 32 || rate >= 34) continue
      const axis = new Vector3().fromBufferAttribute(normal, i)
      const u = uv.getX(i),
        v = uv.getY(i)
      // Undo the rotor-plane displacement from mesh.vert. Each blade
      // and its painted tip must turn about exactly the same shaft.
      const centre = new Vector3().fromBufferAttribute(position, i).sub(new Vector3(axis.z * u, v, -axis.x * u))
      const rotor = rotors.get(rate) ?? { centre, axis, radius: 0 }
      assert.ok(Math.abs(axis.y) < 1e-5 && Math.abs(axis.lengthSq() - 1) < 1e-5)
      assert.ok(axis.distanceTo(rotor.axis) < 1e-5)
      assert.ok(centre.distanceTo(rotor.centre) < 0.001)
      rotor.radius = Math.max(rotor.radius, Math.hypot(u, v))
      rotors.set(rate, rotor)
    }
    const sphere = geometry.boundingSphere!
    for (const { centre, axis, radius } of rotors.values()) {
      const delta = centre.clone().sub(sphere.center)
      const axial = delta.dot(axis)
      const radial = delta.addScaledVector(axis, -axial).length()
      assert.ok(Math.hypot(axial, radial + radius) <= sphere.radius)
      assert.ok(centre.y - radius > seaLevel)
      for (const p of track.nodes) assert.ok(Math.hypot(p.x - centre.x, p.z - centre.z) > track.half + radius)
      turbines++
    }
  }
  assert.ok(turbines > 0)
})

test('each port access bridge reaches the opening at quay level', () => {
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 2)
  for (const gate of pierGates) {
    const [x, y, z] = coastGate(track, gate)
    ray.ray.origin.set(x, y + 1, z)
    const [deck] = ray.intersectObjects(meshes, false)
    assert.ok(deck && Math.abs(deck.point.y - y) < 0.05)
  }
})
