import type { Settings } from '../game/profile'
import { isHoverBike } from '../game/catalog'
import type { Race } from '../game/race'
import type { Trigger } from '../game/vehicle'
import type { Language } from '../i18n'
import { Cues } from './cues'
import { type AudioPhase, Mixer, type UIAction } from './graph'
import { Soundtrack } from './music'
import { Powertrain } from './powertrain'
import { RiftAudio } from './rift'
import { StormAudio } from './storm'
import { CoDriver } from './voice'

export { songs } from './music'

export class GameAudio {
  private context?: AudioContext
  private mixer?: Mixer
  private power?: Powertrain
  private storm?: StormAudio
  private rift?: RiftAudio
  private cues?: Cues
  private music?: Soundtrack
  private driver?: CoDriver
  private language: Language = 'zh'
  private active = true
  private closed = false
  private phase: AudioPhase = 'menu'
  private finale = false
  private race: Race | null = null
  private gear = 1
  private settings = {
    volume: 68,
    music: 43,
    sound: 74,
    voice: 85,
    muted: false,
    song: 0,
    rain: true,
    minimalMotion: false,
  }
  private sleep?: ReturnType<typeof setTimeout>

  get ready() {
    return !this.closed && this.context?.state === 'running'
  }

  unlock(): void {
    if (this.closed || !this.active || typeof AudioContext === 'undefined') return
    if (!this.context) {
      try {
        const ctx = (this.context = new AudioContext({ latencyHint: 'interactive' }))
        const mixer = (this.mixer = new Mixer(ctx))
        this.cues = new Cues(mixer)
        this.power = new Powertrain(mixer)
        this.music = new Soundtrack(mixer)
        this.driver = new CoDriver(mixer)
        this.driver.setRace(this.race)
        this.levels()
      } catch {
        this.dispose()
        return
      }
    }
    if (!this.ready) void this.context.resume().catch(() => {})
  }

  configure(settings: Settings, language = this.language): void {
    const { volume, music, sound, voice, muted, song, rain, minimalMotion } = settings
    this.settings = { volume, music, sound, voice, muted, song, rain, minimalMotion }
    this.language = language
    this.levels()
  }

  private levels() {
    const s = this.settings
    const audible = this.active && !s.muted && s.volume > 0
    this.mixer?.levels(s.volume, s.music, s.sound, audible, this.phase, s.voice)
    this.driver?.configure(this.language, audible ? s.voice : 0)
    if (this.cues) this.cues.song = s.song
    if (audible && s.music > 0) this.music?.select(s.song, this.finale)
  }

  previewVoice() {
    this.unlock()
    return this.driver?.preview() ?? false
  }

  stopVoice() {
    this.driver?.stop()
  }

  chatOutput() {
    this.unlock()
    if (this.context && this.mixer && !this.closed) return { ctx: this.context, ...this.mixer.chat }
  }

  update(race: Race | null, phase: AudioPhase, dt: number, countdown = 0, live = true): void {
    const finale = phase === 'paused' ? this.finale : phase === 'race' && !!race?.finalStage
    if (this.phase === 'race' && phase !== 'race') this.stopVoice()
    if (phase !== this.phase || finale !== this.finale) {
      this.finale = finale
      this.phase = phase
      this.levels()
    }
    if (race !== this.race) {
      this.race = race
      this.driver?.setRace(race)
      this.gear = race?.player.gear ?? 1
    }
    if (!this.ready || !this.active) return
    if (live && phase === 'race') this.driver?.update()
    if (!race?.rift && this.rift) {
      this.rift.dispose()
      this.rift = undefined
    }
    if (race?.rift && this.mixer && (phase === 'race' || phase === 'countdown')) {
      this.rift ??= new RiftAudio(this.mixer)
      this.rift.update(race, this.settings.minimalMotion)
    }
    if (!race?.storm && this.storm) {
      this.storm.dispose()
      this.storm = undefined
    }
    if (race?.storm && this.mixer && (phase === 'countdown' || phase === 'race')) {
      this.storm ??= new StormAudio(this.mixer)
      this.storm.update(race, countdown, this.settings.minimalMotion)
    }
    if (race && phase === 'race' && this.gear !== race.player.gear) {
      if (race.player.gear < this.gear && !isHoverBike(race.player.model)) this.event('shift', -1)
      this.gear = race.player.gear
    }
    this.power?.update(race, phase, dt, this.settings.rain)
  }

  event(name: Trigger, value?: number): void {
    if (name === 'reset' || name === 'dreamFall' || name === 'finish' || name === 'rift') this.stopVoice()
    if (!this.active || this.settings.muted || !this.settings.sound) return
    if (name === 'boost' || name === 'pad' || name === 'exit') this.music?.accent(0.24, 0.117)
    if (name === 'turn' || name === 'warning') this.music?.accent(0.33, 0.149)
    if (name === 'draft') this.music?.accent(0.19, 0.108)
    if (name === 'dreamRadio') this.music?.accent(value === 4 ? 0.7 : 0.51, value === 4 ? 1.04 : 0.54)
    if (name === 'dreamFall') this.music?.accent(0.8, 0.53)
    if (name === 'rift') this.music?.accent(0.32, 0.21)
    if (name === 'impact' && (value ?? 0) > 0.41) this.music?.accent(0.39, 0.084)
    if (name === 'finish') this.music?.accent(0.64, 1)
    this.cues?.event(name, value, this.race?.player.model, this.race?.player.impactSide)
  }

  ui(action: UIAction): void {
    if (!this.active || this.settings.muted || !this.settings.sound) return
    if (action === 'start') this.music?.accent(0.21, 0.165)
    this.cues?.ui(action)
  }

  countdown(n: number): void {
    if (!this.active || this.settings.muted || !this.settings.sound) return
    this.music?.accent(n === 0 ? 0.27 : 0.17, 0.105)
    this.cues?.countdown(n)
  }

  setActive(active: boolean): void {
    if (this.closed || this.active === active) return
    this.active = active
    this.levels()
    clearTimeout(this.sleep)
    if (!this.context) return
    if (active) this.unlock()
    else
      this.sleep = setTimeout(() => {
        if (!this.active && this.ready) void this.context?.suspend().catch(() => {})
      }, 90)
  }

  dispose(): void {
    if (this.closed) return
    this.closed = true
    this.active = false
    clearTimeout(this.sleep)
    this.music?.dispose()
    this.driver?.dispose()
    this.driver = undefined
    this.storm?.dispose()
    this.storm = undefined
    this.rift?.dispose()
    this.rift = undefined
    this.mixer?.disconnect()
    if (this.context && this.context.state !== 'closed') void this.context.close().catch(() => {})
    this.context = undefined
    this.mixer = this.cues = this.power = undefined
    this.music = undefined
    this.race = null
  }
}
