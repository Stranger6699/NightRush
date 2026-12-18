import { gain, Mixer, smoothParam } from './graph'

export const songs = ['Chrome Horizon', 'Redline District', 'Afterimage']
const tempos = [126, 147, 114]

// Vite fingerprints the pre-rendered local tracks. No CDN or live synthesis
// work on the main thread. Decode only the requested arrangement.
const files = [
  new URL('./music/chrome-horizon.ogg', import.meta.url),
  new URL('./music/redline-district.ogg', import.meta.url),
  new URL('./music/afterimage.ogg', import.meta.url),
  new URL('./music/chrome-horizon-finale.ogg', import.meta.url),
  new URL('./music/redline-district-finale.ogg', import.meta.url),
  new URL('./music/afterimage-finale.ogg', import.meta.url),
]

type Playing = { id: number; start: number; source: AudioBufferSourceNode; volume: GainNode }

export class Soundtrack {
  private current?: Playing
  private loading = false
  private requested = -1
  private controller?: AbortController
  private duck: GainNode
  private closed = false

  constructor(private readonly mixer: Mixer) {
    this.duck = gain(mixer.ctx, mixer.scoreTone, 1)
  }

  select(track: number, finale = false) {
    const id = track + (finale ? songs.length : 0)
    if (this.closed || this.requested === id || !songs[track]) return
    this.requested = id
    this.controller?.abort()
    if (!this.loading) void this.load()
  }

  private async load() {
    this.loading = true
    // Serialise decodes. Rapid cycling can cancel a fetch, but Chromium cannot
    // cancel decodeAudioData once started. Stale decodes are discarded below.
    while (!this.closed && this.requested !== this.current?.id) {
      const id = this.requested
      this.controller = new AbortController()
      try {
        const res = await fetch(files[id], { signal: this.controller.signal })
        if (!res.ok) throw new Error('Music asset unavailable')
        const buffer = await this.mixer.ctx.decodeAudioData(await res.arrayBuffer())
        if (!this.closed && id === this.requested) this.play(id, buffer)
      } catch {
        // A missing device or asset must never interrupt a race.
        if (id === this.requested && !this.controller.signal.aborted) {
          this.requested = -1
          break
        }
      }
    }
    this.controller = undefined
    this.loading = false
  }

  private play(id: number, buffer: AudioBuffer) {
    const { ctx } = this.mixer
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.loop = true
    const volume = gain(ctx, this.duck, 0)
    source.connect(volume)
    source.onended = () => {
      source.disconnect()
      volume.disconnect()
    }
    const now = ctx.currentTime,
      previous = this.current
    let start = now
    if (previous) {
      if (previous.start > now) {
        // A restart or radio change beat a scheduled transition. The original
        // track is still audible until that beat, so replace only its successor.
        start = previous.start
        previous.source.stop(now)
      } else {
        if (id === previous.id + songs.length) {
          const beat = 60 / tempos[previous.id]
          start = previous.start + Math.ceil((now + 0.02 - previous.start) / beat) * beat
        }
        smoothParam(previous.volume.gain, 0, start, 0.052)
        previous.source.stop(start + 0.31)
      }
    }
    smoothParam(volume.gain, 1, start, previous ? 0.045 : 0.016)
    source.start(start)
    this.current = { id, start, source, volume }
  }

  accent(depth: number, hold: number) {
    const now = this.mixer.ctx.currentTime
    const param = this.duck.gain
    param.cancelScheduledValues(now)
    smoothParam(param, 1 - depth, now, 0.014)
    smoothParam(param, 1, now + hold, 0.142)
  }

  dispose() {
    this.closed = true
    this.controller?.abort()
    this.current?.source.stop()
    this.current = undefined
    this.duck.disconnect()
  }
}
