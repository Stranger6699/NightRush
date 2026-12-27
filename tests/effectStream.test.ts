import assert from 'node:assert/strict'
import test from 'node:test'
import { BufferGeometry, InstancedBufferGeometry, InstancedInterleavedBuffer, Matrix4 } from 'three'
import { effectStream } from '../src/graphics/effectStream'

test('an effect uploads just the live rows of all its attributes, including a smaller next frame', () => {
  const g = new BufferGeometry()
  const stream = effectStream(g, 20, { position: 3, tint: 4 })
  stream.position.setXYZ(1, 1, 2, 3)
  stream.tint.setXYZW(1, 4, 5, 6, 7)
  const { data } = stream.position
  assert.equal(stream.tint.data, data)
  assert.deepEqual(Array.from(data.array.slice(7, 14)), [1, 2, 3, 4, 5, 6, 7])
  assert.equal(g.getAttribute('tint').getW(1), 7)
  stream.upload(17)
  assert.deepEqual(data.updateRanges, [{ start: 0, count: 119 }])
  stream.upload(2)
  assert.deepEqual(data.updateRanges, [{ start: 0, count: 14 }])
  data.clearUpdateRanges()
  stream.upload(0)
  assert.deepEqual(data.updateRanges, [])
  assert.equal(data.version, 2)
})

test('instanced effects advance by one whole row per vehicle, including its full transform', () => {
  const g = new InstancedBufferGeometry()
  const stream = effectStream(g, 6, { aFrame: 16, aTint: 3 })
  const { aFrame, aTint } = stream
  assert.ok(aFrame.data instanceof InstancedInterleavedBuffer)
  assert.equal(aFrame.data.meshPerAttribute, 1)
  assert.equal(aFrame.count, 6)
  aTint.setXYZ(0, 0.5, 1, 2)
  const pose = new Matrix4().makeTranslation(1, 2, 3)
  pose.toArray(aFrame.array, aFrame.data.stride + aFrame.offset)
  assert.deepEqual(Array.from(aFrame.array.slice(16, 19)), [0.5, 1, 2])
  assert.deepEqual(Array.from(aFrame.array.slice(19, 35)), pose.elements)
})
