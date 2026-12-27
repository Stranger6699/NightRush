import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three'
import { clamp, randomSource, smooth } from '../game/math'

// A 176 mm square of hide. The slopes in RG, the compressed valleys in B
// and a separate fibre channel can be filtered down to a subpixel finish.
// Keep the small CPU tile across car changes, but let the cockpit own the
// GPU copy so it can be released when the player leaves a race.
const size = 256
let tile: Uint8Array<ArrayBuffer> | undefined

function grainTile() {
  const random = randomSource(0x59b2b)
  const data = new Uint8Array(size * size * 4)
  const height = new Float32Array(size * size)
  const wrap = (x: number, y: number) => (x & (size - 1)) + (y & (size - 1)) * size
  // Break up the tumbled hide into unequal lobes. Look up wrapped centres,
  // but measure distances in the original cell to keep all four edges tiled.
  const cells = 64
  const centres = Float32Array.from({ length: cells * cells * 2 }, random)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = (x * cells) / size + (random() - 0.5) * 0.12
      const v = (y * cells) / size + (random() - 0.5) * 0.12
      let first = 10,
        second = 10
      for (let j = Math.floor(v) - 1; j <= Math.floor(v) + 1; j++)
        for (let i = Math.floor(u) - 1; i <= Math.floor(u) + 1; i++) {
          const k = 2 * ((i & (cells - 1)) + (j & (cells - 1)) * cells)
          const dx = u - i - centres[k]
          const dy = v - j - centres[k + 1]
          const distance = dx * dx + dy * dy
          second = Math.min(second, Math.max(first, distance))
          first = Math.min(first, distance)
        }
      const index = wrap(x, y)
      const groove = smooth(0, 0.32, Math.sqrt(second) - Math.sqrt(first))
      height[index] = 0.21 + 0.55 * groove - first * 0.18 + 0.32 * (random() - 0.5)
      data[index * 4 + 2] = Math.round(255 * clamp(height[index]))
      data[index * 4 + 3] = Math.round(255 * random())
    }
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = wrap(x, y) * 4
      const dx = height[wrap(x - 1, y)] - height[wrap(x + 1, y)]
      const dy = height[wrap(x, y - 1)] - height[wrap(x, y + 1)]
      data[i] = Math.round(255 * clamp(0.5 + 0.67 * dx))
      data[i + 1] = Math.round(255 * clamp(0.5 + 0.67 * dy))
    }
  return data
}

export function prepareCabinGrain() {
  return (tile ??= grainTile())
}

export function cabinGrain() {
  const texture = new DataTexture(prepareCabinGrain(), size, size)
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.generateMipmaps = true
  texture.anisotropy = 2
  texture.needsUpdate = true
  return texture
}
