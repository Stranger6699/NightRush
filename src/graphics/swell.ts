import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  type ShaderMaterial,
  Uniform,
} from 'three'
import { clamp, randomSource, TAU } from '../game/math'

const size = 256

// Transform each row and then each column in place. The scale cancels
// when packing the slopes. Nothing here runs in the render loop.
function inverseFFT(real: Float32Array, imag: Float32Array) {
  const cos = Float32Array.from({ length: size / 2 }, (_, i) => Math.cos((i * TAU) / size))
  const sin = Float32Array.from({ length: size / 2 }, (_, i) => Math.sin((i * TAU) / size))
  for (const stride of [1, size])
    for (let line = 0; line < size; line++) {
      const start = line * (size / stride)
      for (let i = 1, reverse = 0; i < size; i++) {
        let bit = size >> 1
        while (reverse & bit) {
          reverse ^= bit
          bit >>= 1
        }
        reverse |= bit
        if (i >= reverse) continue
        const a = start + i * stride,
          b = start + reverse * stride
        const r = real[a],
          s = imag[a]
        real[a] = real[b]
        imag[a] = imag[b]
        real[b] = r
        imag[b] = s
      }
      for (let half = 1; half < size; half *= 2) {
        const step = size / (half * 2)
        for (let j = 0; j < size; j += 2 * half)
          for (let i = 0; i < half; i++) {
            const a = start + (j + i) * stride,
              b = a + half * stride
            const c = cos[i * step],
              s = sin[i * step]
            const r = real[b] * c - imag[b] * s
            const v = real[b] * s + imag[b] * c
            real[b] = real[a] - r
            imag[b] = imag[a] - v
            real[a] += r
            imag[a] += v
          }
      }
    }
}

// A periodic 32 m patch of sheltered sea. Start with a directional
// Phillips spectrum and random phases. Taking the real part pairs
// opposite frequencies, keeping both edges continuous at every mip.
function swellTexture() {
  const random = randomSource(42319)
  const count = size * size
  const wave = new Float32Array(count),
    imag = new Float32Array(count)
  const frequency = (j: number) => ((j < size / 2 ? j : j - size) * TAU) / 32
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const kx = frequency(x),
        ky = frequency(y)
      const k2 = kx * kx + ky * ky
      if (!k2) continue
      const wind = 0.17 + (0.83 * ky * ky) / k2
      const envelope = (Math.exp(-0.5 / (k2 * 2.1 ** 2) - 0.5 * k2 * 0.057 ** 2) * wind) / k2
      const amplitude = envelope * Math.sqrt(-2 * Math.log(1 - random()))
      const angle = random() * TAU
      wave[y * size + x] = amplitude * Math.cos(angle)
      imag[y * size + x] = amplitude * Math.sin(angle)
    }
  inverseFFT(wave, imag)
  // Store negative slopes in RG, elevation in B and crest curvature in A.
  // Filtering the slopes before reconstructing a normal keeps the sun's
  // reflection stable when several waves fall inside a single pixel.
  const field = new Float32Array(count * 4)
  let slope = 0,
    height = 0,
    curve = 0
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = y * size + x
      const left = wave[y * size + ((x + size - 1) % size)],
        right = wave[y * size + ((x + 1) % size)]
      const back = wave[(i + count - size) % count],
        front = wave[(i + size) % count]
      const dx = left - right,
        dy = back - front
      const h = wave[i],
        laplace = 4 * h - left - right - back - front
      field[4 * i] = dx
      field[4 * i + 1] = dy
      field[4 * i + 2] = h
      field[4 * i + 3] = laplace
      slope += dx * dx + dy * dy
      height += h * h
      curve += laplace * laplace
    }
  const gain = (energy: number) => 0.145 * Math.sqrt(count / energy)
  const scales = [gain(slope), gain(slope), gain(height), gain(curve)]
  const data = new Uint8Array(4 * count)
  for (let i = 0; i < data.length; i++) data[i] = Math.round(255 * clamp(0.5 + field[i] * scales[i % 4]))
  const texture = new DataTexture(data, size, size)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.minFilter = LinearMipmapLinearFilter
  texture.magFilter = LinearFilter
  texture.anisotropy = 4
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

export function bindSwell(material: ShaderMaterial, bay: boolean) {
  const field = new Uniform(bay ? swellTexture() : null)
  material.uniforms.uSwell = field
  if (bay)
    material.addEventListener('dispose', () => {
      field.value?.dispose()
      field.value = null
    })
}
