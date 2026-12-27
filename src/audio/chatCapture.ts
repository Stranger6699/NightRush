import { ChatResampler } from './chatCodec'

// AudioWorklet globals live outside the DOM/Worker type libraries.
declare const sampleRate: number
declare const currentTime: number
declare class AudioWorkletProcessor {
  readonly port: MessagePort
}
declare function registerProcessor(name: string, processor: typeof AudioWorkletProcessor): void

// A zero-output sink. No microphone samples are ever routed back to the
// driver's speakers. Keep only the current 40 ms packet on the audio thread.
class ChatCapture extends AudioWorkletProcessor {
  private resampler = new ChatResampler(sampleRate, samples => {
    this.port.postMessage({ at: currentTime, samples }, [samples.buffer])
  })

  process(inputs: Float32Array[][]) {
    const mono = inputs[0]?.[0]
    if (mono) this.resampler.push(mono)
    return true
  }
}

registerProcessor('night-chat-capture', ChatCapture)
