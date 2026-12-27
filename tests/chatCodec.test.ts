import assert from 'node:assert/strict'
import test from 'node:test'
import { CHAT_RATE, CHAT_SAMPLES, ChatResampler, decodeChat, encodeChat } from '../src/audio/chatCodec'

const tone = (rate: number, hz: number, length: number) =>
  Float32Array.from({ length }, (_, i) => 0.5 * Math.sin((i * 2 * Math.PI * hz) / rate + 0.4))
const rms = (samples: Float32Array) => Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length)

test('room chat encodes independent 40 ms blocks and exact silence', () => {
  assert.equal(CHAT_SAMPLES / CHAT_RATE, 0.04)
  const silence = new Float32Array(CHAT_SAMPLES)
  assert.equal(encodeChat(silence), 'A'.repeat(432))
  const frame = tone(CHAT_RATE, 480, CHAT_SAMPLES)
  const data = encodeChat(frame)
  assert.match(data, /^[A-Za-z0-9+/]{432}$/)
  const audio = decodeChat(data)!
  assert.equal(audio.length, CHAT_SAMPLES)
  assert.ok(rms(frame.map((sample, i) => sample - audio[i])) < rms(frame) * 0.03)
  assert.deepEqual(decodeChat(encodeChat(silence)), silence)
  assert.deepEqual(decodeChat(data), audio)
})

test('mono IMA reference block preserves the initial signed sample, step and nibble order', () => {
  const block = Buffer.alloc(324)
  block.writeInt16LE(-1234)
  block[2] = 40
  block.set([0x71, 0xb4, 0xfa, 0x80, 0x25, 0x63, 0x69, 0x11], 4)
  const audio = decodeChat(block.toString('base64'))!
  // Independent reference from audioop.adpcm2lin, with high/low nibble order reversed.
  assert.deepEqual(
    Array.from(audio.slice(0, 17), x => x * 32768),
    [-1234, -1108, -534, 206, -490, -942, -2175, -1999, -2159, -557, 509, 1867, 4159, 3223, 6915, 8424, 9796]
  )
})

test('invalid or partial chat blocks are dropped and clipped capture stays finite', () => {
  const silence = 'A'.repeat(432)
  for (const bad of ['', silence.slice(1), silence + 'A', '=' + silence.slice(1), silence.slice(1) + '\n'])
    assert.equal(decodeChat(bad), undefined)
  for (const [byte, value] of [
    [2, 89],
    [3, 1],
    [323, 16],
  ]) {
    const block = Buffer.alloc(324)
    block[byte] = value
    assert.equal(decodeChat(block.toString('base64')), undefined)
  }
  assert.throws(() => encodeChat(new Float32Array(CHAT_SAMPLES - 1)), RangeError)
  const clipped = new Float32Array(CHAT_SAMPLES).fill(2)
  clipped.set([-2, NaN, Infinity, -Infinity])
  const samples = decodeChat(encodeChat(clipped))!
  assert.equal(samples[0], -1)
  assert.ok(samples.every(sample => sample >= -1 && sample < 1))
})

test('capture clock and samples are independent of worklet buffer size at common hardware rates', () => {
  for (const rate of [8000, 16_000, 44_100, 48_000, 96_000, 192_000]) {
    const input = tone(rate, 1000, rate / 5)
    const frames: Float32Array[] = []
    const sampler = new ChatResampler(rate, frame =>
      frames.push(structuredClone(frame, { transfer: [frame.buffer] }))
    )
    for (let offset = 0; offset < input.length; offset += 128) sampler.push(input.subarray(offset, offset + 128))
    assert.equal(frames.length, 5)
    assert.equal(new Set(frames.map(frame => frame.buffer)).size, frames.length)
    assert.ok(frames.every(frame => frame.length === CHAT_SAMPLES))
    if (rate === CHAT_RATE) assert.deepEqual(frames[0], input.slice(0, CHAT_SAMPLES))
    const audio = frames[1]
    assert.ok(Math.abs(rms(audio) - Math.SQRT1_2 / 2) < 0.001)
    // One period at 1 kHz occupies 16 output samples even at fractional ratios.
    for (let i = 16; i < audio.length; i++) assert.ok(Math.abs(audio[i] - audio[i - 16]) < 0.001)
    sampler.reset()
    sampler.push(input)
    assert.deepEqual(frames.slice(5), frames.slice(0, 5))
  }
})

test('downsampling suppresses out-of-band tones before they can alias into speech', () => {
  for (const rate of [44_100, 48_000]) {
    const frames: Float32Array[] = []
    new ChatResampler(rate, frame => frames.push(frame)).push(tone(rate, 11_000, rate / 10))
    assert.ok(rms(frames[1]) < 0.0001)
  }
})

test('reset discards all captured audio including filter history and fractional phase', () => {
  const frames: Float32Array[] = []
  const sampler = new ChatResampler(48_000, frame => frames.push(frame))
  sampler.push(new Float32Array(1919).fill(1))
  sampler.reset()
  sampler.push(new Float32Array(1919))
  assert.equal(frames.length, 0)
  sampler.push(new Float32Array(1))
  assert.deepEqual(frames, [new Float32Array(CHAT_SAMPLES)])
  for (const rate of [0, -1, Infinity, NaN]) assert.throws(() => new ChatResampler(rate, () => {}), RangeError)
})
