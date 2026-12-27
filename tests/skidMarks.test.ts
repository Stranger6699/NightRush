import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { trackFor } from '../src/game/track'
import { ribbonCoordinates } from '../src/graphics/dreamFrame'
import { SkidMarks } from '../src/graphics/skidMarks'

const footprint = (z: number) => [-2, -1, 1, 2].map(x => new Vector3(x, 0.023, z))
function append(marks: SkidMarks, t: number) {
  const old = { time: t - 0.05, points: footprint(-1), strength: 0.7, metres: 17 }
  marks.append(old, footprint(0), t, 0.9, 18)
}

test('each pair of tyre marks preserves the two triangles, the taper and the tread distance', () => {
  const marks = new SkidMarks()
  const g = marks.geometry
  append(marks, 1)
  marks.draw(1)
  assert.deepEqual(g.drawRange, { start: 0, count: 12 })
  const position = g.getAttribute('position')
  const tread = g.getAttribute('tread')
  const birth = g.getAttribute('birth')
  const index = g.getIndex()!
  const vertices = new Set<number>()
  for (let i = 0; i < 12; i++) {
    const j = index.getX(i)
    vertices.add(j)
    const corner = [0, 1, 3, 0, 3, 2][i % 6]
    const old = corner < 2
    const edge = corner % 2
    assert.equal(position.getX(j), (i < 6 ? -2 : 1) + edge)
    assert.equal(position.getZ(j), old ? -1 : 0)
    assert.equal(tread.getX(j), edge ? 1 : -1)
    assert.equal(tread.getY(j), Math.fround(old ? 0.7 : 0.9))
    assert.equal(tread.getZ(j), old ? 17 : 18)
    assert.equal(birth.getX(j), Math.fround(old ? 0.95 : 1))
  }
  assert.equal(vertices.size, 8)
})

test('the newer edge of a mark stays visible until fully faded, including after a rewind', () => {
  const marks = new SkidMarks()
  const { drawRange } = marks.geometry
  append(marks, 1)
  append(marks, 3)
  marks.draw(7.49)
  assert.deepEqual(drawRange, { start: 0, count: 24 })
  marks.draw(7.5)
  assert.deepEqual(drawRange, { start: 12, count: 12 })
  marks.draw(9.5)
  assert.equal(drawRange.count, 0)
  marks.draw(7)
  assert.deepEqual(drawRange, { start: 0, count: 24 })
  marks.reset()
  marks.draw(1)
  assert.deepEqual(drawRange, { start: 0, count: 0 })
})

test('wrapping a full ring preserves both live ends, then retires only the old end', () => {
  const marks = new SkidMarks()
  const g = marks.geometry
  const count = g.getIndex()!.count
  assert.equal(count, 2048 * 6)
  for (let i = 0; i < count / 12; i++) append(marks, i === count / 12 - 1 ? 9 : 1)
  append(marks, 10)
  marks.draw(10)
  assert.deepEqual(g.drawRange, { start: 0, count })
  marks.draw(15.5)
  assert.deepEqual(g.drawRange, { start: 0, count: 12 })
  marks.draw(16.5)
  assert.equal(g.drawRange.count, 0)
})

test('dream marks use the same road projection as the deck and release it when leaving the race', () => {
  const marks = new SkidMarks()
  const g = marks.geometry
  const project = ribbonCoordinates(trackFor(0))
  marks.setRibbon(project)
  append(marks, 1)
  const expected = g.clone()
  expected.deleteAttribute('aRibbon')
  expected.deleteAttribute('aTurns')
  project(expected)
  for (const name of ['aRibbon', 'aTurns']) {
    for (let i = 0; i < 8; i++) {
      for (let k = 0; k < 4; k++) {
        assert.equal(g.getAttribute(name).getComponent(i, k), expected.getAttribute(name).getComponent(i, k))
      }
    }
  }
  marks.setRibbon()
  assert.equal(g.hasAttribute('aRibbon'), false)
  assert.equal(g.hasAttribute('aTurns'), false)
})
