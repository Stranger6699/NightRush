import type { Race } from '../game/race'
import type { Language } from '../i18n'
import { gain, type Mixer, smoothParam } from './graph'
import { type Call, type Clip, PaceNotes } from './paceNotes'
import zh from './voice/zh.json'
import en from './voice/en.json'

const banks = {
  zh: { url: new URL('./voice/voice-zh.ogg', import.meta.url), clips: zh },
  en: { url: new URL('./voice/voice-en.ogg', import.meta.url), clips: en },
}

export class CoDriver {
  private notes?: PaceNotes
  private bank = banks.zh
  private buffer?: AudioBuffer
  private loading?: Promise<void>
  private fetcher?: AbortController
  private playing?: { sources: AudioBufferSourceNode[]; level: GainNode; cue: Clip; directionAt?: number }
  private previewId = 0
  private volume = 0
  private availableAt = 0

  constructor(private readonly mixer: Mixer) {}

  configure(language: Language, volume: number) {
    this.volume = volume
    if (this.bank !== banks[language]) {
      this.dispose()
      this.bank = banks[language]
    }
    if (!volume) this.stop()
    else this.prepare()
  }

  private prepare() {
    if (this.loading || this.buffer) return
    const { signal } = (this.fetcher = new AbortController())
    this.loading = fetch(this.bank.url, { signal })
      .then(response => {
        if (!response.ok) throw Error('Voice unavailable')
        return response.arrayBuffer()
      })
      .then(data => this.mixer.ctx.decodeAudioData(data))
      .then(buffer => {
        if (!signal.aborted) this.buffer = buffer
      })
      .catch(() => {
        // Keep the directional tones and HUD. A later preview or race may retry.
        if (!signal.aborted) this.loading = undefined
      })
  }

  async preview() {
    if (!this.volume) return false
    this.stop()
    const id = this.previewId
    this.prepare()
    await this.loading
    if (id !== this.previewId) return
    if (!this.buffer || this.mixer.ctx.state !== 'running') return false
    this.play({ prefix: 'm150', cue: 'left3' })
    return true
  }

  setRace(race: Race | null) {
    this.stop()
    this.notes = race ? new PaceNotes(race) : undefined
  }

  update() {
    if (!this.notes || !this.volume || !this.buffer) return
    const { race } = this.notes
    const player = race.player
    if (race.result || player.finish || player.online?.dnf || player.rescueRemaining) {
      if (this.playing) this.stop()
      return
    }
    if (this.playing && (race.wrongWay !== (this.playing.cue === 'wrong') || (!race.wrongWay && player.speed < 4)))
      this.stop()
    if (this.playing || this.mixer.ctx.currentTime < this.availableAt) return
    const call = this.notes.next(this.bank.clips)
    if (call) this.play(call, true)
  }

  private play({ cue, prefix }: Call, live = false) {
    const { ctx, voice, backing } = this.mixer
    const level = gain(ctx, voice, 1)
    const sources: AudioBufferSourceNode[] = []
    const now = ctx.currentTime
    let start = now + 0.025
    const speak = (key: Clip) => {
      const [offset, ms] = this.bank.clips[key]
      const source = ctx.createBufferSource()
      source.buffer = this.buffer!
      source.connect(level)
      source.start(start, offset / 1000, ms / 1000)
      start += ms / 1000 + 0.045
      sources.push(source)
    }
    if (prefix) speak(prefix)
    const directionAt = live && prefix ? start : undefined
    speak(cue)
    this.playing = { sources, level, cue, directionAt }
    this.availableAt = start + 0.07
    sources[sources.length - 1].onended = () => {
      for (const source of sources) source.disconnect()
      level.disconnect()
      if (this.playing?.level === level) this.playing = undefined
    }
    backing.gain.cancelScheduledValues(now)
    smoothParam(backing.gain, 1 - Math.min(0.48, this.volume * 0.006), now, 0.018)
    smoothParam(backing.gain, 1, start, 0.12)
  }

  stop() {
    this.previewId++
    this.availableAt = 0
    if (!this.playing) return
    const { ctx, backing } = this.mixer
    const now = ctx.currentTime
    if (this.playing.directionAt && now < this.playing.directionAt + 0.25) this.notes?.interruptTurn()
    smoothParam(this.playing.level.gain, 0, now, 0.004)
    for (const source of this.playing.sources) source.stop(now + 0.02)
    this.playing = undefined
    backing.gain.cancelScheduledValues(now)
    smoothParam(backing.gain, 1, now, 0.055)
  }

  dispose() {
    this.stop()
    this.fetcher?.abort()
    this.loading = undefined
    this.buffer = undefined
  }
}
