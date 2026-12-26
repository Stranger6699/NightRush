import assert from 'node:assert/strict'
import test from 'node:test'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3, type BufferGeometry } from 'three'
import { cars } from '../src/game/catalog'
import { DisplayBatch } from '../src/showroom/model'
import { decks } from '../src/showroom/models/carDeck'
import { rear } from '../src/showroom/models/carRear'
import { shell } from '../src/showroom/models/carShell'
import { groundProfile } from '../src/showroom/models/clearance'

// Weld the independently generated covers and returns to a micron. A rim
// must have one lens edge, one bezel edge and one edge of the inner wall.
function checkRims(body: BufferGeometry, glass: BufferGeometry, label: string, expected: number) {
  const points = new Map<string, number>()
  const lensEdges = new Map<number, number>()
  const contacts = new Map<number, number>()
  for (const g of [glass, body]) {
    const p = g.attributes.position
    const index = g.index!.array
    const id = Array.from({ length: p.count }, (_, i) => {
      const key = [p.getX(i), p.getY(i), p.getZ(i)].map(x => Math.round(1e6 * x)).join(',')
      if (g === glass && !points.has(key)) points.set(key, points.size)
      return points.get(key) ?? -1
    })
    const edges = g === glass ? lensEdges : contacts
    for (let i = 0; i < index.length; i += 3) {
      for (let j = 0; j < 3; j++) {
        const a = id[index[i + j]],
          c = id[index[i + ((j + 1) % 3)]]
        if (a < 0 || c < 0) continue
        const key = Math.min(a, c) * points.size + Math.max(a, c)
        edges.set(key, (edges.get(key) ?? 0) + 1)
      }
    }
  }
  for (const [edge, n] of lensEdges) {
    assert.ok(n === 1 || n === 2, label + ' overlapping covers')
    if (n === 1) assert.equal(contacts.get(edge), 2, label + ' unsupported lens rim')
  }
  // Each disk contributes one. The S9 outer racetrack is an annulus.
  assert.equal(points.size - lensEdges.size + glass.index!.count / 3, expected, label + ' broken cover')
}

// Horizontal cuts retain the dark centres of the circular and upright
// units and count the individual light bars in the raked lamp assemblies.
function runs(body: BufferGeometry, y: number) {
  const { position: p, surface } = body.attributes
  const index = body.index!.array
  const spans: [number, number][] = []
  for (let i = 0; i < index.length; i += 3) {
    if (surface.getW(index[i]) !== 7) continue
    const x: number[] = []
    for (let j = 0; j < 3; j++) {
      const a = index[i + j],
        c = index[i + ((j + 1) % 3)]
      const from = p.getY(a),
        to = p.getY(c)
      if (from <= y === to <= y) continue
      x.push(p.getX(a) + ((p.getX(c) - p.getX(a)) * (y - from)) / (to - from))
    }
    if (x.length && x[0] > 0 && x[0] < 0.85) spans.push([Math.min(...x), Math.max(...x)])
  }
  const strips: [number, number][] = []
  for (const [a, c] of spans.sort(([a], [c]) => a - c)) {
    const last = strips.at(-1)
    if (!last || a > last[1] + 0.0001) strips.push([a, c])
    else last[1] = Math.max(last[1], c)
  }
  return strips
}

test('showroom: tail lenses fit their actual openings and the distinct guides clear the glazing', () => {
  const material = new MeshBasicMaterial({ side: DoubleSide })
  const ray = new Raycaster()
  const rearward = new Vector3(0, 0, -1)
  const sections = [
    [0.699, 4],
    [0.669, 8],
    [0.738, 6],
    [0.813, 6],
    [0.697, 6],
    [0.624, 8],
    [0.632, 2],
    [0.601, 4],
  ]
  for (const [m, [y, count]] of sections.entries()) {
    const label = cars[m].code
    const s = shell(m)
    const b = new DisplayBatch(),
      w = new DisplayBatch()
    rear(b, w, s)
    if (m === 6) decks(b, w, s)
    const { form, section } = groundProfile(s)
    const body = form(b.geometry()),
      glass = form(w.geometry())
    checkRims(body, glass, label, [9, 7, 9, 6, 4, 5, 3, 5][m])
    const lamps = new Mesh(body, material),
      covers = new Mesh(glass, material)
    const check = (origin: Vector3, direction: Vector3, minimum = 0.002, tag = 7) => {
      ray.set(origin, direction)
      const source = ray.intersectObject(lamps, false)[0]
      const lens = ray.intersectObject(covers, false)[0]
      const where = label + ' lamp at ' + origin.toArray()
      assert.ok(source && lens, where)
      assert.equal(body.attributes.surface.getW(source.face!.a), tag, where)
      assert.equal(glass.attributes.surface.getW(lens.face!.a), 19, where)
      const gap = source.distance - lens.distance
      assert.ok(gap > minimum && gap < 0.05, where + ' clearance ' + gap)
    }
    const bars = runs(body, y)
    assert.equal(bars.length, count, label + ' guide count')
    for (const [a, c] of bars) {
      assert.ok(c - a > 0.005, label + ' blade width')
      for (const sign of [-1, 1]) check(new Vector3((sign * (a + c)) / 2, y, 4), rearward)
    }
    const stop = [1.169, 0.945, 0.982, 0, 0.988, 1.314, 0, 0][m]
    for (const sign of [-1, 1]) {
      if (stop) check(new Vector3(0.039 * sign, stop, 4), rearward, 0.001)
      if (m === 1) check(new Vector3(0.207 * sign, section(s.p.length, 0.231).height, 4), rearward, 0.001, 5)
      if (m === 7) check(new Vector3(0.102 * sign, section(s.p.length, 0.218).height, 4), rearward, 0.001)
    }
    if (m === 6) {
      for (const x of [-0.16, 0, 0.16]) {
        check(new Vector3(x, 1.3, 1.782), new Vector3(0, -1, 0), 0.001)
        // Aim through the centre of the raised lamp, 11 mm above the boot.
        check(new Vector3(x, s.top(1.782, 0)[1] + 0.011, 3), rearward, 0.001)
      }
    }
    body.dispose()
    glass.dispose()
  }
  material.dispose()
})
