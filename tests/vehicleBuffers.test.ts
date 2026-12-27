import assert from 'node:assert/strict'
import test from 'node:test'
import { type BufferGeometry, Float16BufferAttribute } from 'three'
import { buildBody, type BodyGeometry } from '../src/graphics/body'
import { buildCabin, type CabinGeometry } from '../src/graphics/cabinGeometry'
import { disposeMirrorViews, mirrorViews } from '../src/graphics/mirrors'
import { packBody, packCabin, unpackBody, unpackCabin } from '../src/graphics/vehicleBuffers'

function parts(body: BodyGeometry, cabin: CabinGeometry) {
  return [
    ...Object.values(body.near),
    ...Object.values(body.far),
    body.exterior,
    body.bonnet,
    cabin.dash,
    cabin.rear,
    cabin.wheel,
  ].filter((g): g is BufferGeometry => !!g)
}

const attributes = (g: BufferGeometry) => Object.entries({ ...g.attributes, index: g.index! })

// Compare the stored bytes, including signed zero and the raw half-float bits.
function snapshot(g: BufferGeometry) {
  return {
    sphere: g.boundingSphere?.clone(),
    box: g.boundingBox?.clone(),
    range: { ...g.drawRange },
    buffers: attributes(g).map(([name, a]) => ({
      name,
      size: a.itemSize,
      normalized: a.normalized,
      half: a instanceof Float16BufferAttribute,
      type: a.array.constructor,
      data: new Uint8Array(a.array.buffer, a.array.byteOffset, a.array.byteLength).slice(),
    })),
  }
}

for (const model of [4, 8]) {
  test(`${model === 4 ? 'S9' : 'H1'} worker transfer preserves all meshes and shared vehicle buffers`, () => {
    const source = buildBody(model)
    const parked = buildCabin(model, true)
    const original = parts(source, parked)
    const expected = original.map(snapshot)
    const sent = new Set(original.flatMap(g => attributes(g).map(([, a]) => a.array.buffer)))
    const transfer: ArrayBuffer[] = []
    const packet = structuredClone(
      { body: packBody(source, transfer), cabin: packCabin(parked, transfer) },
      { transfer }
    )
    assert.equal(transfer.length, sent.size)
    for (const buffer of sent) assert.equal(buffer.byteLength, 0)
    const body = unpackBody(packet.body)
    const cabin = unpackCabin(packet.cabin)
    const restored = parts(body, cabin)
    assert.deepEqual(restored.map(snapshot), expected)
    assert.deepEqual(body.air, source.air)
    assert.equal(cabin.bareBars, parked.bareBars)
    assert.deepEqual(cabin.rightGlass, parked.rightGlass)

    const { near, far } = body
    assert.equal(!!near.wheel, model === 4)
    assert.equal(!!near.rearWheel, model === 4)
    assert.equal(body.exterior.index, near.body.index)
    for (const { name, array } of packet.body.body.attributes)
      assert.equal(near.body.attributes[name].array.buffer, array.buffer)
    for (const key of ['body', 'glass', 'wheel', 'rearWheel'] as const) {
      const full = near[key]
      if (full) for (const name in full.attributes) assert.equal(far[key]!.attributes[name], full.attributes[name])
    }
    const mirrors = mirrorViews(model, near.body)
    for (const view of [body.exterior, body.bonnet, ...mirrors.map(m => m.body!)])
      for (const name in near.body.attributes) assert.equal(view.attributes[name], near.body.attributes[name])
    disposeMirrorViews(mirrors)
    for (const g of restored) g.dispose()
  })
}
