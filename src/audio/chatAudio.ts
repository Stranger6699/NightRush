import { CHAT_RATE, CHAT_SAMPLES, decodeChat } from './chatCodec'
import { gain, smoothParam } from './graph'

export type ChatOutput = { ctx: AudioContext; input: AudioNode; background: AudioParam }

export const CHAT_SPEECH_THRESHOLD = 0.004

export function chatRms(samples: Float32Array) {
  let energy = 0
  for (let i = 0; i < samples.length; i++) energy += samples[i] * samples[i]
  return samples.length ? Math.sqrt(energy / samples.length) : 0
}

const modules = new WeakMap<AudioContext, Promise<void>>()
export function prepareCapture(ctx: AudioContext) {
  let module = modules.get(ctx)
  if (!module) {
    // Vite emits a local JS asset, including the resampler, for the offline builds.
    module = import('./chatCapture?worker&url')
      .then(({ default: url }) => ctx.audioWorklet.addModule(url))
      .catch(error => {
        modules.delete(ctx)
        throw error
      })
    modules.set(ctx, module)
  }
  return module
}

type Capture = { samples: Float32Array; at: number }

export class ChatMicrophone {
  private readonly source: MediaStreamAudioSourceNode
  private readonly filter: BiquadFilterNode
  private readonly node: AudioWorkletNode
  constructor(
    ctx: AudioContext,
    stream: MediaStream,
    capture: (samples: Float32Array) => void,
    failed: () => void
  ) {
    this.source = ctx.createMediaStreamSource(stream)
    this.filter = ctx.createBiquadFilter()
    this.filter.type = 'highpass'
    this.filter.frequency.value = 85
    const node = (this.node = new AudioWorkletNode(ctx, 'night-chat-capture', {
      numberOfOutputs: 0,
      channelCount: 1,
      channelCountMode: 'explicit',
    }))
    node.onprocessorerror = failed
    node.port.onmessage = ({ data }: MessageEvent<Capture>) => {
      // A busy renderer can stall delivery. Never drain old speech after
      // a long shader compilation.
      if (ctx.currentTime - data.at < 0.15) capture(data.samples)
    }
    this.source.connect(this.filter).connect(node)
  }

  dispose() {
    this.node.onprocessorerror = null
    this.node.port.onmessage = null
    this.node.port.close()
    this.source.disconnect()
    this.filter.disconnect()
    this.node.disconnect()
  }
}

type Talker = { seq: number; end: number; sources: Set<AudioBufferSourceNode> }

// Every participant has their own playout clock. A slow player or lost packet
// must never delay someone else's call, the simulation or the next race.
export class ChatPlayback {
  private readonly level: GainNode
  private readonly talkers = new Map<string, Talker>()
  private ducked = false

  constructor(
    readonly output: ChatOutput,
    volume: number
  ) {
    this.level = gain(output.ctx, output.input, 0)
    this.volume(volume)
  }

  volume(percent: number) {
    smoothParam(this.level.gain, (percent / 100) ** 1.2 * 1.6, this.output.ctx.currentTime, 0.01)
  }

  duck(on: boolean) {
    if (on === this.ducked) return
    this.ducked = on
    smoothParam(this.output.background, on ? 0.5 : 1, this.output.ctx.currentTime, on ? 0.024 : 0.16)
  }

  // Quiet tails still play on time. Only speech should extend the speaking
  // indicator and lower the game mix.
  play(id: string, seq: number, data: string) {
    const { ctx } = this.output
    if (ctx.state !== 'running') return false
    const now = ctx.currentTime
    const talker = this.talkers.get(id) ?? { seq: -1, end: 0, sources: new Set<AudioBufferSourceNode>() }
    if (seq <= talker.seq || talker.end - now > 0.2) return false
    const samples = decodeChat(data)
    if (!samples) return false
    const buffer = ctx.createBuffer(1, CHAT_SAMPLES, CHAT_RATE)
    buffer.getChannelData(0).set(samples)
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.connect(this.level)
    // Allow a little jitter at the beginning of each utterance. Adjacent
    // packets run on the Web Audio clock even on a 30 fps display.
    const start = talker.end < now + 0.004 ? now + 0.06 : talker.end
    source.onended = () => {
      source.disconnect()
      talker.sources.delete(source)
    }
    source.start(start)
    talker.end = start + buffer.duration
    talker.seq = seq
    talker.sources.add(source)
    this.talkers.set(id, talker)
    return chatRms(samples) >= CHAT_SPEECH_THRESHOLD
  }

  stop(id: string) {
    const talker = this.talkers.get(id)
    if (!talker) return
    for (const source of talker.sources) {
      source.onended = null
      source.stop()
      source.disconnect()
    }
    this.talkers.delete(id)
  }

  clear() {
    for (const id of this.talkers.keys()) this.stop(id)
    this.duck(false)
  }

  dispose() {
    this.clear()
    this.level.disconnect()
  }
}
