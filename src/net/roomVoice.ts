import { shallowReactive } from 'vue'
import {
  CHAT_SPEECH_THRESHOLD,
  ChatMicrophone,
  ChatPlayback,
  chatRms,
  prepareCapture,
  type ChatOutput,
} from '../audio/chatAudio'
import { encodeChat } from '../audio/chatCodec'
import { t } from '../i18n'
import type { ClientMessage, Member, RelayedVoice } from './protocol'

type VoiceHooks = {
  send: (message: Extract<ClientMessage, { type: 'voice' | 'voiceState' }>) => void
  audio?: () => ChatOutput | undefined
  muted?: () => boolean
}

const volumeKey = 'nightrush.chat.volume'
function loadVolume() {
  try {
    const saved = localStorage.getItem(volumeKey)
    if (saved && /^([0-9]{1,2}|100)$/.test(saved)) return Number(saved)
  } catch {
    // Private browsing may block storage.
  }
  return 85
}

function micFailure(error: unknown) {
  switch ((error as { name?: string } | null)?.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return t('需允许麦克风访问', 'Allow microphone access')
    case 'NotFoundError':
    case 'OverconstrainedError':
      return t('未检测到麦克风', 'No microphone found')
    case 'NotReadableError':
    case 'AbortError':
      return t('麦克风不可用或被占用', 'Microphone unavailable or busy')
    default:
      return t('无法开启麦克风', 'Cannot start microphone')
  }
}

function stopTracks(stream?: MediaStream) {
  for (const track of stream?.getTracks() ?? []) {
    track.onended = null
    track.stop()
  }
}

// One instance per connection owner, independent of lobby/race component lifetimes.
// Only receive volume is saved. Consent and per-driver mutes belong to this room.
export class RoomVoice {
  private lastVolume = loadVolume()
  readonly state = shallowReactive({
    available: false,
    mic: false,
    speaker: this.lastVolume > 0,
    pending: false,
    paused: false,
    error: '',
    volume: this.lastVolume,
    level: 0,
    speaking: new Set<string>() as ReadonlySet<string>,
    muted: new Set<string>() as ReadonlySet<string>,
  })
  private playerId = ''
  private members: Member[] = []
  private independent = true
  private subscribed = false
  private transmitting = false
  private playback?: ChatPlayback
  private stream?: MediaStream
  private mic?: ChatMicrophone
  private micContext?: AudioContext
  private request = 0
  private seq = 0
  private tail = 0
  private readonly lights = new Map<string, ReturnType<typeof setTimeout>>()

  constructor(private hooks: VoiceHooks) {}

  get micIssue() {
    if (this.hooks.muted?.()) return t('请先取消游戏静音', 'Unmute the game first')
    if (globalThis.isSecureContext === false)
      return t('开麦需要安装版、HTTPS 或 localhost', 'Microphone requires the app, HTTPS or localhost')
    if (!navigator.mediaDevices?.getUserMedia || typeof AudioWorkletNode === 'undefined')
      return t('当前设备不支持麦克风', 'Microphone unsupported')
    return ''
  }

  sync(available: boolean, members: Member[], playerId: string, independent = true) {
    if (this.playerId && this.playerId !== playerId) this.reset()
    this.playerId = playerId
    this.independent = independent
    this.state.available = available
    if (!available) this.interrupt()
    for (const member of this.members) {
      const id = member.playerId
      if (id === playerId) continue
      const next = members.find(m => m.playerId === id)
      if (!next?.voice) this.silence(id)
      if (!next && this.state.muted.has(id)) this.toggleMute(id)
    }
    this.members = members
    this.updateChannel()
  }

  // Playout starts on the first incoming frame. Joining a room or changing
  // the speaker must never open the capture device or its permission dialog.
  private updateChannel() {
    const s = this.state
    const listening = s.available && s.speaker && !s.paused && !this.hooks.muted?.() && !!this.hooks.audio
    if (this.subscribed === listening && this.transmitting === s.mic) return
    const wasActive = this.transmitting || this.subscribed
    if (!listening && this.subscribed) this.stopPlayback()
    this.subscribed = listening
    this.transmitting = s.mic
    if (!s.available) return
    if (this.independent) this.hooks.send({ type: 'voiceState', enabled: s.mic, listening })
    // Earlier servers only know membership in a two-way voice channel.
    // Permission and the actual microphone stream still remain local.
    else if (wasActive !== (s.mic || listening))
      this.hooks.send({ type: 'voiceState', enabled: s.mic || listening })
  }

  // Never reacquire the microphone automatically when a seat reconnects.
  interrupt() {
    this.state.available = false
    this.stopMic()
  }

  reset() {
    this.interrupt()
    this.playerId = ''
    this.members = []
    this.state.speaker = this.state.volume > 0
    this.state.muted = new Set()
    this.seq = 0
  }

  leave() {
    if (this.state.available && (this.transmitting || this.subscribed)) {
      this.hooks.send(
        this.independent
          ? { type: 'voiceState', enabled: false, listening: false }
          : { type: 'voiceState', enabled: false }
      )
    }
    this.interrupt()
  }

  stopMic() {
    const s = this.state
    this.request++
    s.pending = s.mic = false
    s.level = this.tail = 0
    s.error = ''
    stopTracks(this.stream)
    this.stream = undefined
    this.mic?.dispose()
    this.mic = undefined
    this.micContext?.removeEventListener('statechange', this.checkAudio)
    this.micContext = undefined
    this.silence(this.playerId)
    this.updateChannel()
  }

  private stopPlayback() {
    this.playback?.dispose()
    this.playback = undefined
    for (const id of this.lights.keys()) if (id !== this.playerId) this.silence(id)
  }

  toggleSpeaker() {
    const s = this.state
    if (!s.available) return
    if (!s.volume) return this.setVolume(this.lastVolume || 85)
    s.speaker = !s.speaker
    this.updateChannel()
  }

  gameMuteChanged() {
    if (this.hooks.muted?.()) this.stopMic()
    else this.updateChannel()
  }

  setActive(active: boolean, cancelPending = false) {
    this.state.paused = !active
    // Permission sheets can transiently blur the game. A real background
    // transition invalidates even an unresolved system permission prompt.
    if (!active && (this.state.mic || (cancelPending && this.state.pending))) this.stopMic()
    else this.updateChannel()
  }

  private checkAudio = () => {
    if (this.micContext && this.micContext.state !== 'running') {
      this.stopMic()
      this.state.error = t('音频已中断', 'Audio interrupted')
    }
  }

  async toggleMic() {
    const s = this.state
    if (s.mic || s.pending) return this.stopMic()
    if (s.paused || !s.available) return
    s.error = this.micIssue
    if (s.error) return
    const output = this.hooks.audio?.()
    if (!output?.ctx.audioWorklet) {
      s.error = t('无法开启麦克风', 'Cannot start microphone')
      return
    }
    const { ctx } = output
    const request = ++this.request
    s.pending = true
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false,
      })
      if (request !== this.request) {
        stopTracks(stream)
        return
      }
      this.stream = stream
      const track = stream.getAudioTracks()[0]
      if (!track || track.readyState === 'ended') throw new Error()
      const interrupted = () => {
        if (request !== this.request) return
        this.stopMic()
        s.error = t('麦克风已断开', 'Microphone disconnected')
      }
      track.onended = interrupted
      await prepareCapture(ctx)
      if (request !== this.request) return
      if (s.paused || ctx.state !== 'running' || track.readyState !== 'live') return interrupted()
      this.micContext = ctx
      ctx.addEventListener('statechange', this.checkAudio)
      this.mic = new ChatMicrophone(ctx, stream, samples => this.capture(samples), interrupted)
      s.pending = false
      s.mic = true
      this.updateChannel()
    } catch (error) {
      if (request !== this.request) return
      this.stopMic()
      s.error = micFailure(error)
    }
  }

  private capture(samples: Float32Array) {
    if (!this.state.mic) return
    const rms = chatRms(samples)
    this.state.level = Math.min(1, Math.round(rms * 160) / 20)
    // Quiet microphones still pick up consonants. Keep the end of each
    // phrase, then stop sending packets until the next sound.
    if (rms >= CHAT_SPEECH_THRESHOLD) {
      this.tail = 6
      this.light(this.playerId)
    } else if (this.tail) this.tail--
    else return
    if (
      this.members.some(m => m.playerId !== this.playerId && m.online && (this.independent ? m.listening : m.voice))
    )
      this.hooks.send({ type: 'voice', seq: this.seq++, data: encodeChat(samples) })
  }

  receive(packet: RelayedVoice, now: number) {
    const { playerId, seq, data } = packet
    if (
      !this.subscribed ||
      playerId === this.playerId ||
      this.state.muted.has(playerId) ||
      Math.abs(now - packet.now) > 500 ||
      !this.members.some(m => m.playerId === playerId && m.online && m.voice)
    )
      return
    if (!this.playback) {
      const output = this.hooks.audio?.()
      if (!output || output.ctx.state !== 'running') return
      this.playback = new ChatPlayback(output, this.state.volume)
    }
    if (this.playback.play(playerId, seq, data)) this.light(playerId)
  }

  setVolume(percent: number) {
    if (!Number.isFinite(percent)) return
    const level = Math.max(0, Math.min(100, Math.round(percent)))
    if (level) this.lastVolume = level
    if (!this.state.volume || !level) this.state.speaker = level > 0
    this.state.volume = level
    this.updateChannel()
    this.playback?.volume(level)
    this.updateDucking()
    try {
      localStorage.setItem(volumeKey, String(level))
    } catch {
      // Leave the current session's volume intact.
    }
  }

  toggleMute(id: string) {
    if (id === this.playerId || !this.members.some(m => m.playerId === id)) return
    const muted = new Set(this.state.muted)
    if (!muted.delete(id)) {
      muted.add(id)
      this.silence(id)
    }
    this.state.muted = muted
  }

  private light(id: string) {
    clearTimeout(this.lights.get(id))
    this.lights.set(
      id,
      setTimeout(() => this.unlight(id), 320)
    )
    if (this.state.speaking.has(id)) return
    this.state.speaking = new Set(this.lights.keys())
    this.updateDucking()
  }

  private updateDucking() {
    this.playback?.duck(this.state.volume > 0 && this.lights.size > Number(this.lights.has(this.playerId)))
  }

  private unlight(id: string) {
    if (!this.lights.delete(id)) return
    this.state.speaking = new Set(this.lights.keys())
    this.updateDucking()
  }

  private silence(id: string) {
    this.playback?.stop(id)
    clearTimeout(this.lights.get(id))
    this.unlight(id)
  }
}
