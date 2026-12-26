import assert from 'node:assert/strict'
import test from 'node:test'
import { BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial, Raycaster } from 'three'
import { cars } from '../src/game/catalog'
import { displayGeometry } from '../src/showroom/model'

test('showroom: all four H1 lamp covers seat on their rims and the intake shoulders stay convex', () => {
  const { body, glass } = displayGeometry(cars.findIndex(car => car.code === 'H1'))
  const seals = new Map<string, number>()
  const panes = new Set<number>()
  const key = (g: BufferGeometry, i: number) => {
    const p = g.attributes.position
    return [p.getX(i), p.getY(i), p.getZ(i)].map(v => Math.round(v * 1e6)).join(',')
  }
  const edge = (a: string, b: string) => (a < b ? a + '|' + b : b + '|' + a)
  const { position, uv, surface } = glass.attributes
  const ids = new Set<string>()
  const pane = glass.index!.array
  for (let i = 0; i < pane.length; i += 3) {
    const id = pane[i]
    if (surface.getW(id) !== 19) continue
    const front = position.getZ(id) < 0
    panes.add(Math.sign(position.getX(id)) * (front ? 1 : 2))
    for (let j = 0; j < 3; j++) {
      let a = pane[i + j],
        b = pane[i + ((j + 1) % 3)]
      const x = key(glass, a),
        y = key(glass, b)
      const k = edge(x, y)
      if (!seals.delete(k)) seals.set(k, 0)
      ids.add(x)
      // The upper and lower rails both rise into the outer tip. A
      // small return on the old upper rail left a hook in the light.
      if (!front || uv.getY(a) !== uv.getY(b) || ![0, 1].includes(uv.getY(a))) continue
      if (uv.getX(a) > uv.getX(b)) [a, b] = [b, a]
      assert.ok(Math.abs(position.getX(b)) > Math.abs(position.getX(a)) && position.getY(b) > position.getY(a))
    }
  }
  assert.equal(panes.size, 4)
  assert.ok(seals.size > 200)

  const p = body.attributes.position
  const index = body.index!.array
  const patches: number[] = []
  const matched = new Map<number, string>()
  // Restrict the search to the actual lamp boundaries. For every
  // glass segment two edges of the mating groove must meet exactly.
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i),
      y = p.getY(i)
    if (!((z < -1.18 && y > 0.685 && y < 0.849) || (z > 1.25 && y > 0.948 && y < 1.069))) continue
    const id = key(body, i)
    if (ids.has(id)) matched.set(i, id)
  }
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i],
      z = p.getZ(a)
    if (body.attributes.surface.getW(a) === 1 && z < -0.5 && z > -1.54 && Math.abs(p.getX(a)) > 0.28)
      patches.push(a, index[i + 1], index[i + 2])
    if (!(z < -1.17 || z > 1.24)) continue
    for (let j = 0; j < 3; j++) {
      const x = matched.get(index[i + j]),
        y = matched.get(index[i + ((j + 1) % 3)])
      if (x && y) {
        const id = edge(x, y)
        if (seals.has(id)) seals.set(id, seals.get(id)! + 1)
      }
    }
  }
  for (const [id, count] of seals) assert.equal(count, 2, 'unseated H1 lamp edge ' + id)

  // Slice the painted skin every 18 mm up each cheek. The centre must
  // stand proud of its chord, with no local indent next to the grille.
  const area = new BufferGeometry().setAttribute('position', p).setIndex(patches)
  const mesh = new Mesh(area, new MeshBasicMaterial({ side: DoubleSide }))
  const ray = new Raycaster()
  for (const d of [-1, 1])
    for (const z of [-1.44, -1.42, -1.39, -1.33, -1.25, -1.19, -1.07, -0.95, -0.79, -0.69]) {
      const path = Array.from({ length: 9 }, (_, j) => {
        ray.ray.origin.set(d, 0.59 + 0.018 * j, z)
        ray.ray.direction.set(-d, 0, 0)
        const hit = ray.intersectObject(mesh, false)[0]
        assert.ok(hit, 'missing H1 cheek at ' + z)
        return d * hit.point.x
      })
      const crown = path[4] - (path[0] + path[8]) / 2
      assert.ok(crown > 0.003 && crown < 0.009, 'flat or swollen H1 cheek at ' + z)
      for (let j = 1; j < 8; j++)
        assert.ok(path[j] > (path[j - 1] + path[j + 1]) / 2 - 0.0001, 'dimple by H1 intake at ' + z)
    }
  area.dispose()
  mesh.material.dispose()
  body.dispose()
  glass.dispose()
})
