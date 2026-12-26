import assert from 'node:assert/strict'
import test from 'node:test'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3, type BufferGeometry } from 'three'
import { cars, isHoverBike } from '../src/game/catalog'
import { sillHeight } from '../src/graphics/carProfile'
import { DisplayBatch } from '../src/showroom/model'
import { rear, exhausts } from '../src/showroom/models/carRear'
import { shell, type Shell } from '../src/showroom/models/carShell'
import { groundProfile } from '../src/showroom/models/clearance'

function checkFloor(g: BufferGeometry, skin: Shell, code: string) {
  const { position: p, surface } = g.attributes
  const indices = g.index!.array
  let area = 0
  // Looking straight up, no dark underbody triangle may cross back
  // over its neighbour where the tunnel cuts into the floor.
  for (let j = 0; j < indices.length; j += 3) {
    const a = indices[j],
      b = indices[j + 1],
      c = indices[j + 2]
    if (surface.getW(a) !== 0 || Math.max(p.getY(a), p.getY(b), p.getY(c)) > 0.131) continue
    const twice =
      (p.getX(b) - p.getX(a)) * (p.getZ(c) - p.getZ(a)) - (p.getZ(b) - p.getZ(a)) * (p.getX(c) - p.getX(a))
    const sign = Math.sign(p.getX(a) + p.getX(b) + p.getX(c))
    assert.ok(sign * twice >= -1e-10, code + ' doubled-back underfloor')
    area += Math.abs(twice) / 2
  }
  assert.ok(area > 0.14, code + ' missing underfloor')

  const edge = skin.side(skin.finish, sillHeight)[0]
  for (const d of [-1, 1]) {
    const joint: number[] = []
    for (let i = 0; i < p.count; i++) {
      if (Math.abs(p.getZ(i) - skin.finish) < 1e-5 && d * p.getX(i) >= edge - 1e-5) joint.push(i)
    }
    for (const [x, y] of [
      [0, sillHeight],
      [0.025, 0.14],
      [0.02285, 0.134],
      [0.02, 0.109],
    ])
      assert.ok(
        joint.some(i => Math.abs(p.getX(i) - d * (edge + x)) < 1e-5 && Math.abs(p.getY(i) - y) < 1e-5),
        code + ' missing rear sill return'
      )
  }
}

test('showroom: the diffuser turns into both sills and its rising ducts or exhaust shields follow the bumper', () => {
  const material = new MeshBasicMaterial({ side: DoubleSide })
  const ray = new Raycaster()
  const direction = new Vector3(0, 0, -1)
  for (const [m, { code }] of cars.entries()) {
    if (isHoverBike(m)) continue
    const skin = shell(m)
    const batch = new DisplayBatch()
    rear(batch, new DisplayBatch(), skin)
    const g = batch.geometry()
    checkFloor(g, skin, code)
    const { form, section } = groundProfile(skin)
    const mesh = new Mesh(form(g), material)
    const end = skin.p.length
    const at = (x: number, y: number) => {
      ray.set(new Vector3(x, section(end, y).height, 4), direction)
      return ray.intersectObject(mesh).map(hit => ({ tag: g.attributes.surface.getW(hit.face!.a), z: hit.point.z }))
    }
    for (const d of [-1, 1]) {
      if (code === 'VX' || code === 'LM' || code === 'XR') {
        // Sample between strakes. A vertical back plate plus an overhanging
        // shelf would fail the depth change through the middle of the ramp.
        const x = d * (code === 'VX' ? 0.378 : 0.344)
        const [toe, middle, lip] = [0.163, 0.208, 0.26].map(y => at(x, y)[0])
        assert.ok(
          [toe, middle, lip].every(p => p.tag === 4),
          code + ' missing diffuser'
        )
        assert.ok(toe.z < end - 0.05 && middle.z - toe.z > 0.03 && lip.z - middle.z > 0.09, code + ' flat diffuser')
        if (code !== 'LM') {
          const [lamp, tunnel, caseBack] = code === 'XR' ? at(d * 0.109, 0.217) : at(d * 0.208, 0.231)
          assert.equal(lamp.tag, code === 'XR' ? 7 : 5)
          assert.ok(
            lamp.z > tunnel.z && tunnel.z - caseBack.z > 0.002 && tunnel.z - caseBack.z < 0.015,
            code + ' lens case must reach into the diffuser roof'
          )
        }
      } else {
        // Probe just above the upper rim of each oval or round tailpipe.
        const rise = code === 'R7' ? 0.071 : code === 'S9' ? 0.077 : 0.082
        for (const [x, y, z] of exhausts(m)) {
          const shield = at(d * x, y + rise)[0]
          assert.equal(shield.tag, 4, code + ' missing heat shield')
          assert.ok(z - shield.z > 0.01 && z - shield.z < 0.05, code + ' exposed tailpipe sleeve')
        }
      }
    }
    g.dispose()
  }
  material.dispose()
})
