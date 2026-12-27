import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { CHAT_SPEECH_THRESHOLD, ChatPlayback, chatRms, type ChatOutput } from '../src/audio/chatAudio'
import { CHAT_SAMPLES, encodeChat } from '../src/audio/chatCodec'
import type { Member } from '../src/net/protocol'
import { RoomVoice } from '../src/net/roomVoice'

const driver = (playerId: string, seat: number): Member => ({
  playerId,
  seat,
  name: 'Lin',
  car: 'R7',
  loaded: false,
  online: true,
  ready: false,
  ping: 0,
})
const me = driver('local', 1)
const other = driver('other', 2)
const third = driver('third', 3)
const listening = { type: 'voiceState', enabled: false, listening: true }
const silent = { ...listening, listening: false }

test('personal mutes follow the player ID, survive a reconnect and never leak to the next room', () => {
  const sent: unknown[] = []
  const voice = new RoomVoice({ send: m => sent.push(m) })
  voice.sync(true, [me, other, third], me.playerId)
  for (const id of [me.playerId, 'nobody', other.playerId]) voice.toggleMute(id)
  assert.deepEqual([...voice.state.muted], [other.playerId])
  voice.interrupt()
  voice.sync(true, [me, { ...other, online: false }, third], me.playerId)
  voice.sync(true, [{ ...me, seat: 2 }, { ...other, seat: 1, name: 'Alo' }, third], me.playerId)
  assert.deepEqual([...voice.state.muted], [other.playerId])
  voice.sync(true, [me, driver('replacement', 2), third], me.playerId)
  assert.equal(voice.state.muted.size, 0)
  voice.toggleMute(third.playerId)
  voice.reset()
  assert.equal(voice.state.available, false)
  assert.equal(voice.state.muted.size, 0)
  assert.deepEqual(sent, [])
})

function property(t: TestContext, owner: object, key: string, value: unknown) {
  const descriptor = Object.getOwnPropertyDescriptor(owner, key)
  Object.defineProperty(owner, key, { value, configurable: true })
  t.after(() => {
    if (descriptor) Object.defineProperty(owner, key, descriptor)
    else Reflect.deleteProperty(owner, key)
  })
}

function request(t: TestContext) {
  const pending: ((stream: MediaStream) => void)[] = []
  const sent: unknown[] = []
  let stops = 0
  const stream = { getTracks: () => [{ stop: () => stops++ }] } as unknown as MediaStream
  property(t, globalThis, 'AudioWorkletNode', class {})
  property(t, navigator, 'mediaDevices', {
    getUserMedia(constraints: MediaStreamConstraints) {
      assert.equal(constraints.video, false)
      return new Promise<MediaStream>(resolve => pending.push(resolve))
    },
  })
  const voice = new RoomVoice({
    send: message => sent.push(message),
    audio: () => ({ ctx: { audioWorklet: {} } }) as ChatOutput,
  })
  t.after(() => voice.reset())
  return { voice, pending, sent, stream, stops: () => stops }
}

test('no microphone request before opt-in, on a legacy host or on an insecure LAN page', async t => {
  const { voice, pending, sent } = request(t)
  await voice.toggleMic()
  voice.sync(false, [me], me.playerId)
  await voice.toggleMic()
  voice.sync(true, [me], me.playerId)
  assert.equal(pending.length, 0)
  property(t, globalThis, 'isSecureContext', false)
  await voice.toggleMic()
  assert.match(voice.state.error, /HTTPS/)
  assert.equal(pending.length, 0)
  assert.deepEqual(sent, [listening])
})

test('a late permission grant cannot open a mic after cancellation, background, room exit or a reconnect', async t => {
  const { voice, pending, sent, stream, stops } = request(t)
  for (const cancel of [
    () => voice.toggleMic(),
    () => voice.setActive(false, true),
    () => voice.reset(),
    () => voice.interrupt(),
  ]) {
    voice.setActive(true)
    voice.sync(true, [me], me.playerId)
    const result = voice.toggleMic()
    assert.ok(voice.state.pending)
    cancel()
    assert.equal(voice.state.pending, false)
    pending.shift()!(stream)
    await result
    assert.equal(voice.state.mic, false)
  }
  assert.equal(stops(), 4)
  assert.deepEqual(sent, [listening, silent, listening, listening])
})

test('superseded permission replies release only their own stream', async t => {
  const { voice, pending, sent, stream, stops } = request(t)
  voice.sync(true, [me], me.playerId)
  const first = voice.toggleMic()
  await voice.toggleMic()
  const current = voice.toggleMic()
  pending[0](stream)
  await first
  assert.equal(stops(), 1)
  assert.equal(voice.state.pending, true)
  voice.reset()
  pending[1](stream)
  await current
  assert.equal(stops(), 2)
  assert.deepEqual(sent, [listening])
})

function playout() {
  const log: { start: number; stopped: boolean }[] = []
  const backing: number[] = []
  const ctx = {
    audioWorklet: {},
    state: 'running',
    currentTime: 10,
    createGain: () => ({ gain: { setTargetAtTime() {} }, connect() {}, disconnect() {} }),
    createBuffer: (_: number, n: number, rate: number) => ({
      duration: n / rate,
      getChannelData: () => new Float32Array(n),
    }),
    createBufferSource() {
      const entry = { start: -1, stopped: false }
      log.push(entry)
      return {
        start(at: number) {
          entry.start = at
        },
        stop() {
          entry.stopped = true
        },
        connect() {},
        disconnect() {},
      }
    },
  }
  const playback = new ChatPlayback(
    {
      ctx,
      background: { setTargetAtTime: (level: number) => backing.push(level) },
    } as unknown as ChatOutput,
    85
  )
  return { playback, ctx, log, backing }
}

const speech = Float32Array.from({ length: CHAT_SAMPLES }, (_, i) => 0.02 * Math.sin((i * Math.PI) / 16))

function roomAudio(t: TestContext, independent = true) {
  const { playback, log, backing } = playout()
  const sent: unknown[] = []
  let muted = false
  const voice = new RoomVoice({
    send: m => sent.push(m),
    audio: () => playback.output,
    muted: () => muted,
  })
  const join = () =>
    voice.sync(true, [me, { ...other, voice: true }, { ...third, voice: true }], me.playerId, independent)
  const data = encodeChat(speech)
  let seq = 0
  const speak = (driver: Member, delay = 0) =>
    voice.receive({ type: 'voice', playerId: driver.playerId, seq: seq++, data, now: 1000 }, 1000 + delay)
  function muteGame(value: boolean) {
    muted = value
    voice.gameMuteChanged()
  }
  t.after(() => {
    voice.reset()
    playback.dispose()
  })
  join()
  return { voice, sent, speak, join, log, backing, muteGame }
}

test('joining plays speech without capture, including during permissions and after cancellation', async t => {
  property(t, globalThis, 'AudioWorkletNode', class {})
  let deny!: (reason: Error) => void
  const permission = new Promise<MediaStream>((_, reject) => {
    deny = reject
  })
  property(t, navigator, 'mediaDevices', { getUserMedia: () => permission })
  const { voice, sent, speak, join, log } = roomAudio(t)
  join()
  assert.deepEqual(sent, [listening])
  assert.ok(voice.state.speaker && !voice.state.mic)
  speak(me)
  speak(other, 501)
  assert.equal(log.length, 0)
  speak(other)
  assert.ok(voice.state.speaking.has(other.playerId))
  const opening = voice.toggleMic()
  assert.equal(voice.state.pending, true)
  speak(other)
  voice.stopMic()
  deny(new DOMException('Denied', 'NotAllowedError'))
  await opening
  assert.equal(voice.state.pending, false)
  speak(other)
  assert.equal(log.length, 3)
  assert.ok(log.every(entry => !entry.stopped))
  assert.deepEqual(sent, [listening])
})

test('speaker toggle restores the previous level from zero and does not override a personal mute', t => {
  const { voice, sent, speak, log } = roomAudio(t)
  voice.toggleMute(other.playerId)
  voice.setVolume(25)
  voice.setVolume(0)
  speak(third)
  assert.ok(!voice.state.speaker)
  voice.toggleSpeaker()
  assert.equal(voice.state.volume, 25)
  speak(other)
  speak(third)
  assert.equal(log.length, 1)
  assert.deepEqual(sent, [listening, silent, listening])
})

test('speaker cancels queued speech and ducking, preserves individual mutes, volume and reconnect choice', t => {
  const { voice, sent, speak, join, log, backing } = roomAudio(t)
  voice.setVolume(35)
  speak(other)
  speak(third)
  voice.toggleMute(other.playerId)
  assert.deepEqual(
    log.map(item => item.stopped),
    [true, false]
  )
  voice.toggleSpeaker()
  assert.equal(voice.state.speaker, false)
  assert.equal(voice.state.speaking.size, 0)
  assert.deepEqual(backing, [0.5, 1])
  assert.ok(log.every(item => item.stopped))
  speak(third)
  voice.interrupt()
  join()
  speak(third)
  assert.equal(log.length, 2)
  assert.deepEqual(sent, [listening, silent])
  voice.toggleSpeaker()
  speak(other)
  speak(third)
  assert.equal(log.length, 3)
  assert.deepEqual([...voice.state.speaking], [third.playerId])
  assert.equal(voice.state.volume, 35)
  assert.deepEqual(sent, [listening, silent, listening])
  voice.leave()
  speak(third)
  assert.deepEqual(sent.at(-1), silent)
  assert.equal(log.length, 3)
  assert.ok(log.every(item => item.stopped))
})

test('focus, game sound and reconnect restore listening without reopening capture', t => {
  const { voice, sent, speak, join, log, muteGame } = roomAudio(t)
  speak(other)
  voice.setActive(false, true)
  assert.ok(log[0].stopped)
  voice.setActive(true)
  speak(other)
  muteGame(true)
  speak(other)
  assert.ok(log[1].stopped)
  muteGame(false)
  voice.interrupt()
  speak(other)
  join()
  speak(other)
  assert.equal(log.length, 3)
  assert.deepEqual(sent, [listening, silent, listening, silent, listening, listening])
  assert.ok(voice.state.speaker && !voice.state.mic)
})

test('older voice servers get only their original channel switch, with mic capture still off', t => {
  const { voice, sent, speak, log } = roomAudio(t, false)
  speak(other)
  voice.toggleSpeaker()
  speak(other)
  voice.toggleSpeaker()
  speak(other)
  assert.deepEqual(
    sent,
    [true, false, true].map(enabled => ({ type: 'voiceState', enabled }))
  )
  assert.equal(log.length, 2)
  assert.equal(voice.state.mic, false)
})

test('quiet tails keep their playout slots without extending the speaking light or lowering the mix', () => {
  const { playback, log } = playout()
  const quiet = speech.map(sample => sample / 10)
  assert.equal(chatRms(Float32Array.of(-1, 1, 0, 0)), Math.SQRT1_2)
  assert.ok(chatRms(quiet) < CHAT_SPEECH_THRESHOLD)
  assert.ok(chatRms(speech) > CHAT_SPEECH_THRESHOLD)
  assert.equal(playback.play('a', 0, encodeChat(new Float32Array(CHAT_SAMPLES))), false)
  assert.equal(playback.play('a', 1, encodeChat(quiet)), false)
  assert.equal(playback.play('a', 1, encodeChat(speech)), false)
  assert.equal(playback.play('a', 2, encodeChat(speech)), true)
  assert.equal(playback.play('a', 3, encodeChat(quiet)), false)
  assert.equal(log.length, 4)
  for (let i = 0; i < log.length; i++) assert.ok(Math.abs(log[i].start - log[0].start - 0.04 * i) < 1e-6)
  playback.dispose()
})

test('voice playout bounds jitter, rejects corrupt and repeated blocks and cancels only the muted speaker', () => {
  const { playback, ctx, log, backing } = playout()
  const data = encodeChat(speech)
  assert.equal(playback.play('a', 0, 'broken'), false)
  assert.ok(playback.play('a', 0, data))
  assert.ok(playback.play('a', 1, data))
  assert.equal(playback.play('a', 1, data), false)
  assert.ok(playback.play('b', 0, data))
  assert.equal(log[0].start, log[2].start)
  assert.ok(Math.abs(log[1].start - log[0].start - 0.04) < 1e-6)
  for (let seq = 2; seq < 100; seq++) playback.play('a', seq, data)
  assert.ok(log.length <= 6)
  playback.stop('a')
  assert.deepEqual(
    log.filter(entry => !entry.stopped),
    [log[2]]
  )
  playback.duck(true)
  ctx.currentTime += 5
  assert.ok(playback.play('b', 2, data))
  assert.ok(log.at(-1)!.start > ctx.currentTime)
  playback.dispose()
  assert.ok(log.every(entry => entry.stopped))
  assert.deepEqual(backing, [0.5, 1])
})
