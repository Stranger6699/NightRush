export const CHAT_RATE = 16_000
export const CHAT_SAMPLES = 640

// A 40 ms mono IMA ADPCM block starts with a signed little-endian sample,
// its step index and a reserved zero byte. The 639 differences follow low
// nibble first. Each block is independent so dropping one cannot cause drift.
const blockBytes = 4 + CHAT_SAMPLES / 2
const steps = [
  7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107,
  118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963,
  1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894,
  6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794,
  32767,
]
const changes = [-1, -1, -1, -1, 2, 4, 6, 8]
const maxIndex = steps.length - 1
const clamp16 = (value: number) => Math.max(-32768, Math.min(32767, value))
const pcm = (sample: number) => (Number.isFinite(sample) ? clamp16(Math.round(sample * 32768)) : 0)
const nextIndex = (index: number, code: number) => Math.max(0, Math.min(maxIndex, index + changes[code & 7]))

function predict(previous: number, step: number, code: number) {
  let delta = step >> 3
  if (code & 4) delta += step
  if (code & 2) delta += step >> 1
  if (code & 1) delta += step >> 2
  return clamp16(previous + (code & 8 ? -delta : delta))
}

export function encodeChat(samples: Float32Array): string {
  if (samples.length !== CHAT_SAMPLES) throw new RangeError('Expected a 40 ms chat frame')
  const bytes = new Uint8Array(blockBytes)
  let previous = pcm(samples[0])
  // Seed the step from the first half millisecond to avoid clipping onsets.
  let peak = 0
  for (let i = 1; i <= 8; i++) peak = Math.max(peak, Math.abs(pcm(samples[i]) - pcm(samples[i - 1])))
  let index = 0
  while (index < maxIndex && steps[index] < peak) index++
  bytes[0] = previous
  bytes[1] = previous >> 8
  bytes[2] = index
  for (let i = 1; i < CHAT_SAMPLES; i++) {
    const step = steps[index]
    const diff = pcm(samples[i]) - previous
    let left = Math.abs(diff)
    let code = diff < 0 ? 8 : 0
    if (left >= step) {
      code |= 4
      left -= step
    }
    if (left >= step >> 1) {
      code |= 2
      left -= step >> 1
    }
    if (left >= step >> 2) code |= 1
    bytes[4 + ((i - 1) >> 1)] |= i & 1 ? code : code << 4
    previous = predict(previous, step, code)
    index = nextIndex(index, code)
  }
  return btoa(String.fromCharCode(...bytes))
}

export function decodeChat(data: string): Float32Array<ArrayBuffer> | undefined {
  if (typeof data !== 'string' || data.length !== (blockBytes * 4) / 3 || /[^A-Za-z0-9+/]/.test(data)) return
  const bytes = atob(data)
  let index = bytes.charCodeAt(2)
  if (index > maxIndex || bytes.charCodeAt(3) || bytes.charCodeAt(blockBytes - 1) > 15) return
  let previous = bytes.charCodeAt(0) | (bytes.charCodeAt(1) << 8)
  if (previous >= 32768) previous -= 65536
  const samples = new Float32Array(CHAT_SAMPLES)
  samples[0] = previous / 32768
  for (let i = 1; i < CHAT_SAMPLES; i++) {
    const pair = bytes.charCodeAt(4 + ((i - 1) >> 1))
    const code = i & 1 ? pair & 15 : pair >> 4
    previous = predict(previous, steps[index], code)
    index = nextIndex(index, code)
    samples[i] = previous / 32768
  }
  return samples
}

// Blackman-windowed sinc. Precompute fractional offsets so the audio thread
// only needs a dot product per output sample. At 48 kHz the delay is 1 ms.
const phases = 160 // exact fractional positions for 44.1 kHz (441:160)
function kernels(rate: number) {
  const scale = Math.min(1, CHAT_RATE / rate)
  const radius = Math.ceil(16 / scale)
  // At 48 and 96 kHz every output lands on an integer input sample.
  const count = rate % CHAT_RATE === 0 ? 1 : phases + 1
  return Array.from({ length: count }, (_, phase) => {
    const weights = new Float32Array(2 * radius + 1)
    let sum = 0
    for (let i = 0; i < weights.length; i++) {
      const offset = i - radius + phase / phases
      if (Math.abs(offset) >= radius) continue
      const angle = (Math.PI * offset) / radius
      const window = 0.42 + 0.5 * Math.cos(angle) + 0.08 * Math.cos(2 * angle)
      const x = Math.PI * 0.84 * scale * offset
      weights[i] = window * (x ? Math.sin(x) / x : 1)
      sum += weights[i]
    }
    for (let i = 0; i < weights.length; i++) weights[i] /= sum
    return weights
  })
}

/** Only complete, independently transferable buffers leave the capture thread. */
export class ChatResampler {
  private readonly filters: Float32Array[]
  private readonly history: Float32Array
  private head = 0
  private phase = 0
  private frame = new Float32Array(CHAT_SAMPLES)
  private count = 0

  constructor(
    private readonly rate: number,
    private readonly emit: (samples: Float32Array<ArrayBuffer>) => void
  ) {
    if (!(rate >= 1000 && rate <= 768_000)) throw new RangeError('Invalid capture sample rate')
    this.filters = rate === CHAT_RATE ? [] : kernels(rate)
    this.history = new Float32Array((this.filters[0]?.length ?? 0) * 2)
  }

  reset() {
    this.head = this.phase = this.count = 0
    this.history.fill(0)
    this.frame.fill(0)
  }

  push(samples: Float32Array) {
    const size = this.history.length / 2
    for (let i = 0; i < samples.length; i++) {
      const sample = Number.isFinite(samples[i]) ? samples[i] : 0
      if (!size) {
        this.output(sample)
        continue
      }
      // Mirror the ring so each filter sees a contiguous span. Keep time in
      // integer rate units across arbitrary render quanta, including 44.1 kHz.
      this.history[this.head] = this.history[this.head + size] = sample
      if (++this.head === size) this.head = 0
      this.phase += CHAT_RATE
      while (this.phase >= this.rate) {
        this.phase -= this.rate
        const weights = this.filters[Math.round((this.phase * phases) / CHAT_RATE)]
        let value = 0
        for (let j = 0; j < size; j++) value += weights[j] * this.history[this.head + j]
        this.output(value)
      }
    }
  }

  private output(sample: number) {
    this.frame[this.count++] = sample
    if (this.count < CHAT_SAMPLES) return
    const frame = this.frame
    this.frame = new Float32Array(CHAT_SAMPLES)
    this.count = 0
    this.emit(frame)
  }
}
