import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { RepeatWrapping } from 'three'
import { asphaltMap } from '../src/graphics/textures'

test('asphalt noise preserves all four channels used by road, paint and wet patches', () => {
  const texture = asphaltMap()
  try {
    const { width, height, data } = texture.image
    assert.equal(width, 512)
    assert.equal(height, 512)
    assert.equal(texture.wrapS, RepeatWrapping)
    assert.equal(texture.wrapT, RepeatWrapping)
    assert.equal(texture.generateMipmaps, true)
    assert.ok(data instanceof Uint8Array)
    // Full RGBA output of the original per-pixel sampler with seed 94817.
    assert.equal(
      createHash('sha256').update(data).digest('hex'),
      '6165f04bdc8dee8e1313b0377df83261ba003fcd4e86bd88481c8e1b405da24c'
    )
  } finally {
    texture.dispose()
  }
})
