import assert from 'node:assert/strict'
import test from 'node:test'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster } from 'three'
import { cars, isHoverBike } from '../src/game/catalog'
import { DisplayBatch } from '../src/showroom/model'
import { front } from '../src/showroom/models/carFront'
import { shell } from '../src/showroom/models/carShell'

test('showroom: solid front lips project beyond the fitted bumper and sweep back to both wheels', () => {
  const material = new MeshBasicMaterial({ side: DoubleSide })
  const ray = new Raycaster()
  ray.ray.direction.set(0, 0, 1)
  for (const [m, { code }] of cars.entries()) {
    if (isHoverBike(m)) continue
    const batch = new DisplayBatch()
    front(batch, new DisplayBatch(), shell(m))
    const body = batch.geometry()
    const mesh = new Mesh(body, material)
    const { position } = body.attributes
    let lip = Infinity,
      bumper = Infinity
    // Measure the whole assembled nose, including the GT's bumper rail
    // and the RS's offset tow eye. The shell's bottom edge is further aft.
    for (let i = 0; i < position.count; i++) {
      const y = position.getY(i),
        z = position.getZ(i)
      if (y < 0.175) lip = Math.min(lip, z)
      if (y > 0.2) bumper = Math.min(bumper, z)
    }
    const projection = bumper - lip
    const minimum = ['VX', 'LM', 'XR'].includes(code) ? 0.05 : code === 'RS' ? 0.005 : 0.015
    assert.ok(projection > minimum && projection < 0.082, code + ' splitter projection ' + projection)
    // Slice the material below the rolled bead. A stray fastener or a
    // single projecting vertex cannot satisfy this test on its own.
    for (const sign of [-1, 1]) {
      let previous = lip,
        step = 0
      for (let i = 0; i <= 19; i++) {
        const x = sign * (0.001 + 0.04 * i)
        ray.ray.origin.set(x, 0.136, -4)
        const hit = ray.intersectObject(mesh)[0]
        assert.ok(hit, code + ' opening in lip at ' + x)
        const z = hit.point.z
        if (i === 0) assert.ok(z < bumper && z - lip < 0.007, code + ' thin splitter')
        else {
          assert.ok(z >= previous - 0.0002 && z - previous >= step - 0.001, code + ' reversed sweep at ' + x)
          step = z - previous
        }
        previous = z
      }
      assert.ok(previous - lip > 0.04, code + ' square splitter corner')
    }
    body.dispose()
  }
  material.dispose()
})
