import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import {
  BoxGeometry,
  BufferAttribute,
  DataTexture,
  DoubleSide,
  Mesh,
  Raycaster,
  RepeatWrapping,
  ShaderMaterial,
  Vector3,
} from 'three'
import { Track } from '../src/game/track'
import { buildBay, inBridgeSpan, seaLevel } from '../src/graphics/harbour'
import { coastGate, frame, pierSites, yardHeight } from '../src/graphics/shoreline'
import { bindSwell } from '../src/graphics/swell'
import { bridgeSpans } from '../src/graphics/trackside'
import { waterline } from '../src/graphics/waterline'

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
  for (const { gate } of pierSites) {
    const [x, y, z] = coastGate(track, gate)
    ray.ray.origin.set(x, y + 1, z)
    const [deck] = ray.intersectObjects(meshes, false)
    assert.ok(deck && Math.abs(deck.point.y - y) < 0.05)
  }
})

test('cargo stacks leave an open lane from the access bridge to the quay crane rails', () => {
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 10)
  const level = seaLevel + yardHeight
  for (const { lap, offset } of pierSites) {
    const pt = frame(track.at(track.length * lap, offset), level)
    for (let x = -24; x <= -11; x++)
      for (const lane of [-2.5, 0, 2.5]) {
        ray.ray.origin.set(...pt(x, 8, lane))
        const [deck] = ray.intersectObjects(meshes, false)
        assert.ok(deck && Math.abs(deck.point.y - level) < 0.05, 'Quay blocked at ' + lap)
      }
  }
})

test('the surf follows every cable-stayed pier and leaves open water between spans', () => {
  const { texture, bounds } = waterline(meshes, seaLevel, track.mapX, track.mapZ)
  const sample = (p: Vector3) =>
    texture.image.data![Math.floor(p.z + bounds.y) * texture.image.width + Math.floor(p.x + bounds.x)]
  const ray = new Raycaster(new Vector3(), new Vector3(), 0, 15)
  try {
    for (const [start, count, span] of bridgeSpans)
      for (let i = 0; i < count; i++) {
        const p = track.at(start + i * span)
        // Travel along the centre line from clear water to the footing.
        ray.ray.origin.set(p.x - 15 * p.rz, seaLevel, p.z + 15 * p.rx)
        ray.ray.direction.set(p.rz, 0, -p.rx)
        const [pier] = ray.intersectObjects(meshes, false)
        assert.ok(pier && sample(pier.point) > 220)
        assert.equal(sample(ray.ray.origin), 0)
      }
  } finally {
    texture.dispose()
  }
})

test('detachable Dream Race supports leave no fixed patches of foam beneath the rolled deck', () => {
  const geometry = new BoxGeometry(5, 10, 5)
  geometry.setAttribute('aRibbon', new BufferAttribute(new Float32Array(4 * geometry.attributes.position.count), 4))
  const { texture } = waterline([new Mesh(geometry, material)], 0, 0, 0, 32)
  assert.ok(texture.image.data!.every(value => value === 0))
  texture.dispose()
  geometry.dispose()
})

test('the sea normal field matches the periodic height field, including across tile edges', () => {
  const water = new ShaderMaterial()
  bindSwell(water, true)
  const wave: DataTexture = water.uniforms.uSwell.value
  assert.equal(wave.wrapS, RepeatWrapping)
  assert.equal(wave.wrapT, RepeatWrapping)
  const { width, height, data } = wave.image
  assert.ok(data)
  const sample = (x: number, y: number) => data[(((y + height) % height) * width + ((x + width) % width)) * 4 + 2]
  // The packed channels use different scales. Measure alignment of the
  // horizontal normal with the negative gradient of the stored heights.
  let dot = 0,
    slopes = 0,
    gradient = 0
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      const a = data[i] - 127.5,
        b = data[i + 1] - 127.5
      const dx = sample(x - 1, y) - sample(x + 1, y)
      const dy = sample(x, y - 1) - sample(x, y + 1)
      dot += a * dx + b * dy
      slopes += a * a + b * b
      gradient += dx * dx + dy * dy
    }
  assert.ok(dot / Math.sqrt(slopes * gradient) > 0.98)
  let disposed = 0
  wave.addEventListener('dispose', () => {
    disposed++
  })
  water.dispose()
  assert.equal(disposed, 1)
  assert.equal(water.uniforms.uSwell.value, null)
})

test('the cloud deck shares the shader without allocating a wave texture', () => {
  const sky = new ShaderMaterial()
  bindSwell(sky, false)
  assert.equal(sky.uniforms.uSwell.value, null)
  sky.dispose()
})
