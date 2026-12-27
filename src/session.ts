import { computed, inject, type InjectionKey, nextTick, reactive, ref, shallowRef, watch } from 'vue'
import { isEnglish, label, setLanguage, t, type Language } from './i18n'
import { GameAudio } from './audio'
import { displayDocument } from './viewport'
import { isAndroidApp, saveAndroidPhoto } from './android'
import {
  cars,
  courses,
  dreamSetup,
  isDanger,
  modeCategory,
  ranked,
  standardCourses,
  supportsMode,
  type EventSetup,
  type Mode,
  type ModeCategory,
} from './game/catalog'
import { completeRound, newSeason } from './game/championship'
import {
  type Action,
  type Button,
  Controls,
  type Device,
  acceptFocus,
  cancelPrompt,
  focusPrimary,
  navigate,
} from './game/controls'
import { clamp, intText, mod, timeText } from './game/math'
import { loadLayouts, type LayoutMode } from './game/controlLayout'
import { drivingCamera, finishEvent, personalGhost, loadProfile, type Rewards, saveProfile } from './game/profile'
import { Race } from './game/race'
import { riftStart } from './game/rift'
import { OnlineClient } from './net/client'
import { OnlineDrive } from './net/drive'
import { carIds, type CarId } from './net/protocol'
import { RaceClock } from './game/clock'
import { FinishDrive } from './game/finish'
import { Miss } from './game/techniques'
import { RaceTape } from './game/replay'
import { replayCameras } from './graphics/replayCamera'
import type { Trigger } from './game/vehicle'
import { defaultHomeLift, GameRenderer, type View } from './graphics/renderer'
import { FramePacer, menuFrameLimit } from './graphics/framePacing'
import type { GarageArea } from './graphics/garageCamera'
import { cabinViews, type CabinView } from './graphics/cabinViewer'

export type RecordTab = 'stats' | 'standard' | 'versus' | 'archive'
export type Screen =
  | 'loading'
  | 'error'
  | 'home'
  | 'online'
  | 'onlineFinish'
  | 'events'
  | 'cup'
  | 'resetCup'
  | 'garage'
  | 'records'
  | 'guide'
  | 'settings'
  | 'layout'
  | 'playing'
  | 'pause'
  | 'photo'
  | 'result'
  | 'replay'
  | 'exit'
  | 'leave'
const missText = computed<Record<Miss, string>>(() => ({
  [Miss.None]: '',
  [Miss.Early]: t('油门过早', 'Too early'),
  [Miss.Released]: t('未保持油门', 'Throttle released'),
  [Miss.Late]: t('错过黄灯', 'Missed the yellow light'),
  [Miss.Paused]: t('倒计时已中断', 'Countdown interrupted'),
  [Miss.ShortDrift]: t('有效漂移不足 0.6 秒', 'Drift under 0.6s'),
  [Miss.WideExit]: t('未及时回正', 'Straighten up sooner'),
  [Miss.Impact]: t('发生重撞', 'Heavy impact'),
  [Miss.Reverse]: t('逆向行驶', 'Wrong way'),
  [Miss.Brake]: t('踩下刹车', 'Braking'),
}))
type Area = 'notice' | 'pass' | 'fuel' | 'drift' | 'skill'
type Notice = { text: string; detail: string; until: number; priority: number }
const nextFrame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
const inRace = (screen: Screen) => screen === 'playing'
const inFinish = (screen: Screen) => screen === 'result' || screen === 'onlineFinish'
// Opaque menu backgrounds need no WebGL frames. Keep polling input and
// updating audio and online timing, even when the 3D scene is covered.
const opaqueMenus = new Set<Screen>(['events', 'cup', 'online', 'records', 'guide', 'settings'])

export const sessionKey: InjectionKey<Session> = Symbol('NightRush')
export const useSession = () => inject(sessionKey)!

export class Session {
  readonly layouts = reactive(loadLayouts())
  readonly profile = reactive(loadProfile(window.matchMedia('(prefers-reduced-motion: reduce)').matches))
  readonly race = shallowRef<Race | null>(null)
  readonly previewTarget = shallowRef<HTMLElement | null>(null)
  readonly loadingCar = ref<number | null>(null)
  readonly cabinView = ref<CabinView | null>(null)
  readonly rewards = shallowRef<Rewards | null>(null)
  readonly pulse = ref(0)
  readonly held = reactive<Record<Button, boolean>>({
    left: false,
    right: false,
    gas: false,
    brake: false,
    handbrake: false,
    nitro: false,
    rear: false,
  })
  tape?: RaceTape
  readonly playback = reactive({ moments: false, time: 0, playing: false, rate: 1, camera: 0, ui: true })
  // Preserve the record the driver opened until they back out or actually start a race.
  recordOrigin?: { tab: RecordTab; event?: Pick<EventSetup, 'course' | 'mode' | 'danger'> }
  private fromReplay = false
  private readonly categoryDrafts: Partial<Record<ModeCategory, EventSetup>> = {}
  private circuitDraft?: EventSetup
  private lastStandardCourse = 0
  inCup = false
  cupDifficulty = ref(this.profile.cup?.difficulty ?? this.profile.event.difficulty)
  readonly desktop = !!window.nightDesktop
  readonly state = reactive({
    screen: 'loading' as Screen,
    from: 'home' as Screen,
    device: (matchMedia('(pointer:coarse)').matches ? 'touch' : 'keys') as Device,
    touchAxis: undefined as number | undefined,
    loading: 0,
    loadingCourse: undefined as number | undefined,
    loadingText: t('启动引擎', 'Starting engine'),
    error: '',
    toast: '',
    messages: {} as Partial<Record<Area, Notice>>,
    skipped: false,
    landscape: innerWidth > innerHeight,
    fullscreen: false,
    countdown: 0,
    go: 0,
    fps: 0,
    audioReady: false,
    keyboard: false,
    driveKeysHidden: false,
    layoutMode: 'touch' as LayoutMode,
    layoutOnline: false,
    photoUi: true,
    photoPending: false,
    saving: true,
  })
  private onlineDrive?: OnlineDrive
  private onlineLoading = false
  private heardRifts = 0
  private onlineFrom: 'home' | 'settings' = 'home'
  readonly online = new OnlineClient({
    room: () => this.syncRoom(),
    frame: frame => this.onlineDrive?.receive(frame),
    notice: message => this.toast(message, 3500),
    paintJob: car => this.profile.garage[carIds.indexOf(car)],
    chatAudio: () => this.audio.chatOutput(),
    muted: () => this.profile.settings.muted,
  })
  private audio = new GameAudio()
  private controls!: Controls
  private renderer?: GameRenderer
  private homeYaw = 0
  private homeLift = defaultHomeLift
  private raf = 0
  private readonly frames = new FramePacer()
  private clock?: RaceClock
  private finishDrive?: FinishDrive
  private lastFrame = 0
  private toastId = 0
  private dirty = true
  private abort = new AbortController()
  private unbind?: () => void
  private unwatch?: () => void
  private disposed = false
  private active = true

  async mount(canvas: HTMLCanvasElement) {
    const { signal } = this.abort
    const display = displayDocument()
    const syncFullscreen = () => {
      this.state.fullscreen = !!display.fullscreenElement
    }
    if (window.nightDesktop) {
      this.state.fullscreen = await window.nightDesktop.isFullscreen()
      this.unbind = window.nightDesktop.onFullscreenChange?.(v => {
        this.state.fullscreen = v
      })
    } else display.addEventListener('fullscreenchange', syncFullscreen, { signal })
    this.controls = new Controls(
      (a, d, at) => this.command(a, d, at),
      d => {
        // Keep the touch targets under the driver's fingers when a key or stick is used mid-race.
        if (this.state.device === 'touch' && this.controls.holdingPointer) return
        this.state.device = d
      },
      () => this.unlock(),
      time => this.sampleControls(time),
      () => this.state.screen === 'playing' || this.state.screen === 'loading'
    )
    window.addEventListener(
      'resize',
      () => {
        this.state.landscape = innerWidth > innerHeight
        this.renderer?.resize(this.profile.settings)
        this.dirty = true
      },
      { signal }
    )
    window.addEventListener('blur', () => this.setActive(false), { signal })
    window.addEventListener('focus', () => this.setActive(true), { signal })
    document.addEventListener('visibilitychange', () => this.setActive(!document.hidden, !isAndroidApp()), {
      signal,
    })
    window.addEventListener(
      'keydown',
      () => {
        this.state.keyboard = true
      },
      { signal, capture: true }
    )
    window.addEventListener(
      'pointermove',
      e => {
        if (e.pointerType === 'mouse') this.state.keyboard = false
      },
      { signal, capture: true }
    )
    window.addEventListener(
      'pointerdown',
      () => {
        this.state.keyboard = false
      },
      { signal, capture: true }
    )
    window.addEventListener(
      'pagehide',
      () => {
        this.online.voice.setActive(false, true)
        saveProfile(this.profile)
      },
      { signal }
    )
    if (isAndroidApp()) {
      window.addEventListener(
        'night-back',
        event => {
          if (this.state.screen === 'error' || this.state.screen === 'loading') return
          event.preventDefault()
          this.back()
        },
        { signal }
      )
      window.addEventListener('night-pause', () => this.setActive(false), { signal })
      window.addEventListener('night-stop', () => this.setActive(false, true), { signal })
      window.addEventListener('night-resume', () => this.setActive(!document.hidden), { signal })
    }
    canvas.addEventListener(
      'webglcontextlost',
      e => {
        e.preventDefault()
        this.fail(new Error(t('显卡连接中断，请重新加载游戏。', 'Graphics connection lost. Reload the game.')))
      },
      { signal }
    )
    // Only a quality change or a new paint job needs to touch the renderer.
    // In particular, slider drags and race setup should not rebuild the car.
    const stopQuality = watch(
      () => this.profile.settings.quality,
      () => this.renderer?.resize(this.profile.settings)
    )
    const stopCar = watch(
      () => [this.profile.car, this.profile.garage[this.profile.car]],
      () => {
        this.renderer?.showCar(this.profile)
        this.loadingCar.value = this.renderer?.loadingCar ?? null
      },
      { deep: true }
    )
    const stopProfile = watch(
      this.profile,
      () => {
        this.state.saving = saveProfile(this.profile)
        this.audio.configure(this.profile.settings)
        this.dirty = true
      },
      { deep: true }
    )
    const stopMute = watch(
      () => this.profile.settings.muted,
      () => this.online.voice.gameMuteChanged(),
      { flush: 'sync' }
    )
    this.unwatch = () => {
      stopQuality()
      stopCar()
      stopProfile()
      stopMute()
    }
    this.audio.configure(this.profile.settings, isEnglish.value ? 'en' : 'zh')
    try {
      await this.loading(0.12, t('载入车库', 'Loading garage'))
      await Promise.all([
        document.fonts.load('italic 900 32px "Exo 2"'),
        document.fonts.load('italic 700 32px "Exo 2"'),
        document.fonts.load('900 48px "Exo 2"'),
        document.fonts.load('700 60px "Barlow Condensed"'),
        document.fonts.load('900 60px "Barlow Condensed"'),
      ])
      await this.loading(0.34, t('构建霓虹街区', 'Building city streets'))
      this.renderer = await GameRenderer.create(canvas, this.profile, true)
      if (this.disposed) {
        this.renderer.dispose()
        return
      }
      await this.loading(0.82, t('预热着色器', 'Warming up shaders'))
      this.render(0)
      await this.loading(1, t('准备就绪', 'Ready'))
      this.open('home', false)
      this.raf = requestAnimationFrame(this.tick)
    } catch (e) {
      this.fail(e)
    }
  }

  private async loading(progress: number, label?: string) {
    this.state.loading = progress
    if (label) this.state.loadingText = label
    await nextFrame()
    // A context-loss event can interrupt any of the asynchronous loading steps.
    if (this.state.screen === 'error') throw new Error(this.state.error)
  }
  private fail(error: unknown) {
    if (this.state.screen === 'error') return
    console.error(error)
    this.state.error = error instanceof Error ? error.message : String(error)
    this.open('error', false)
    this.online.voice.leave()
    this.audio.setActive(false)
    cancelAnimationFrame(this.raf)
  }
  private setActive(active: boolean, cancelPending = false) {
    this.active = active
    this.controls.setActive(active)
    this.audio.setActive(active && this.state.screen !== 'error')
    this.online.voice.setActive(active && this.state.screen !== 'error', cancelPending)
    this.lastFrame = 0
    if (!active && this.state.screen === 'playing') {
      // A system microphone prompt can blur the WebView. Release the pedals
      // without closing the pending request. A real background event cancels it.
      if (this.onlineDrive && this.online.voice.state.pending) this.onlineDrive.release()
      else this.pause()
    }
    if (!active) this.playback.playing = false
  }
  private unlock() {
    this.audio.unlock()
    this.state.audioReady = this.audio.ready
  }
  sound(kind: 'move' | 'select' | 'back' | 'change' | 'start' = 'move') {
    this.audio.ui(kind)
  }
  async previewVoice() {
    if ((await this.audio.previewVoice()) === false)
      this.toast(t('路书语音暂时无法播放', 'Co-driver audio is unavailable.'))
  }
  stopVoice() {
    this.audio.stopVoice()
  }
  changeLanguage(language: Language) {
    this.audio.configure(this.profile.settings, language)
    this.sound('change')
    // A still-active race notice could otherwise reappear in the old language on resume.
    this.state.messages = {}
    this.state.toast = ''
    if (!setLanguage(language))
      this.toast(t('无法保存语言选择，本次游戏内有效', 'Language changed for this session only.'))
  }
  toast(text: string, duration = 2400) {
    clearTimeout(this.toastId)
    this.state.toast = text
    this.toastId = window.setTimeout(() => {
      this.state.toast = ''
    }, duration)
  }
  private hint(text: string, detail = '', duration = 1.4, priority = 1, area: Area = 'notice') {
    const n = this.state.messages[area]
    const r = this.race.value
    if (!r || (n && n.priority > priority && r.elapsed < n.until)) return
    this.state.messages[area] = { text, detail, until: r.elapsed + duration, priority }
  }

  private trigger = (kind: Trigger, value = 0) => {
    const r = this.race.value!
    // Prediction can replay a crossing silently or cross it more than once.
    // Use the displayed stage for rifts and the server's rank for the finish.
    if (r.online && (kind === 'rift' || kind === 'finish' || (kind === 'dreamRadio' && value === 4))) return
    // Let the missing note finish on its own, without the victory fanfare.
    if (kind !== 'finish' || !r.dream) this.audio.event(kind, value)
    switch (kind) {
      case 'impact':
        this.renderer?.impact(value)
        break
      case 'launch':
        this.hint(t('完美起步', 'Perfect Start'), t('免费加速', 'Free boost'), 1.8, 2, 'skill')
        break
      case 'miss':
        this.hint(
          value <= Miss.Paused ? t('普通起步', 'Normal Start') : t('出弯未命中', 'Missed Exit'),
          missText.value[value as Miss],
          1.75,
          1,
          'skill'
        )
        break
      case 'exit':
        this.hint(t('完美出弯', 'Perfect Exit'), t('免费加速', 'Free boost'), 1.45, 2, 'skill')
        break
      case 'elimination':
        this.hint(t('淘汰', 'Knockout'), label(r.all.find(d => d.id === value)?.name ?? '你'), 1.65, 5, 'pass')
        break
      case 'pass':
        this.hint(
          value === 1 ? t('领跑', 'In the Lead') : t('超越', 'Overtake'),
          label(r.rivals.find(v => v.id === r.lastPass?.driver)?.name) || 'P' + value,
          0.93,
          1,
          'pass'
        )
        break
      case 'lap':
        this.hint(
          !r.elimination && r.lap === r.laps
            ? t('最后一圈', 'Final Lap')
            : t('第 ' + r.lap + ' 圈', 'Lap ' + r.lap),
          timeText(value),
          2.1,
          5
        )
        break
      case 'pad':
        this.hint(
          t('加速带', 'Boost Pad'),
          Math.round(value) > 0 ? t('氮气 +', 'Nitro +') + Math.round(value) : t('氮气已满', 'Nitro full'),
          1.15,
          2,
          'fuel'
        )
        break
      case 'bank':
        this.hint(
          value < 0 ? t('连击中断', 'Combo Lost') : t('漂移得分', 'Drift Score'),
          '+' + intText(Math.abs(value)),
          1.37,
          3,
          'drift'
        )
        break
      case 'sector':
        if (r.sectorDelta !== 0)
          this.hint(
            t('分段计时', 'Split'),
            (r.sectorDelta > 0 ? '+' : '') + r.sectorDelta.toFixed(3) + ' s',
            1.45,
            2
          )
        break
      case 'reset':
        if (!r.dream || !value) {
          // Reset ends the manoeuvre. A previous drift call occupies the
          // same HUD slot and could hide the entire confirmation.
          delete this.state.messages.skill
          this.hint(t('已复位', 'Reset'), t('回到赛道', 'Back on track'), 1.48, 4)
        }
        this.renderer?.resetCamera()
        break
      case 'dreamFall':
        this.state.messages = {}
        break
    }
  }

  private open(screen: Screen, effect = true) {
    if (screen !== 'garage') this.cabinView.value = null
    if (screen !== this.state.screen) {
      this.loadingCar.value = null
      if (this.online.voice.state.pending) this.online.voice.stopMic()
      this.stopVoice()
    }
    if (this.state.screen === 'playing' && screen !== 'playing' && !this.race.value?.result) this.clock?.pause()
    if (screen === 'home' || screen === 'loading') this.recordOrigin = undefined
    this.state.screen = screen
    this.dirty = true
    if (effect) this.sound('select')
    if (screen !== 'playing') this.controls?.clear()
    if (screen !== 'loading' && screen !== 'playing') void nextTick(focusPrimary)
  }
  editLayout(mode: LayoutMode, online: boolean) {
    this.state.layoutMode = mode
    this.state.layoutOnline = online
    this.open('layout')
  }
  go(screen: Screen) {
    if (screen === 'online') {
      this.onlineFrom = this.state.screen === 'settings' ? 'settings' : 'home'
      this.online.state.lan = undefined
      this.online.state.page = this.onlineFrom === 'settings' ? 'settings' : 'modes'
    }
    if (screen === 'photo' && this.onlineDrive) return
    if (screen === 'settings' || screen === 'garage' || screen === 'guide') this.state.from = this.state.screen
    if (screen === 'garage' || screen === 'photo') this.renderer?.resetOrbit()
    if (screen === 'photo') {
      this.state.photoUi = true
      this.fromReplay = this.state.screen === 'replay'
      if (this.fromReplay) this.playback.playing = false
    }
    this.open(screen)
  }
  back() {
    const now = this.state.screen
    if (now === 'loading' || now === 'error') return
    this.sound('back')
    if (now !== 'playing' && cancelPrompt()) return
    if (now === 'garage' && this.cabinView.value) {
      this.cabinView.value = null
      this.loadingCar.value = null
      this.dirty = true
      return
    }
    if (now === 'playing') {
      this.pause()
      return
    }
    if (now === 'pause') {
      this.resume()
      return
    }
    if (now === 'online' || now === 'onlineFinish') {
      if (
        this.onlineDrive &&
        this.online.state.room?.greenAt !== undefined &&
        !this.onlineFinished &&
        !this.online.state.reconnecting
      ) {
        this.resume()
      } else if (this.online.state.room) {
        this.toast(
          this.online.state.hosting
            ? t('请先选择「关闭房间」', 'Select Close room first')
            : t('请先选择「离开房间」', 'Select Leave Room first')
        )
      } else {
        const net = this.online.state
        if (net.challenge) {
          this.online.disconnect()
          return
        }
        this.online.disconnect()
        if (net.page !== 'lan' && this.online.usesLanRooms) this.online.chooseMode(true)
        else if (net.page === 'settings' && net.lan !== undefined && this.online.selected) net.page = 'join'
        else if (net.lan !== undefined) {
          net.page = 'modes'
          net.lan = undefined
        } else this.open(this.onlineFrom, false)
      }
      return
    }
    if (now === 'layout') {
      this.open(this.onlineDrive ? 'online' : 'settings', false)
      return
    }
    if ((now === 'events' || now === 'cup') && this.recordOrigin) {
      this.open('records', false)
      return
    }
    if (now === 'resetCup') {
      this.open('cup', false)
      return
    }
    if (now === 'replay') {
      if (this.playback.moments) {
        this.showMoments(false)
        return
      }
      this.playback.playing = false
      this.renderer?.setRaceView(this.finishDrive?.view ?? this.race.value!)
      this.open('result', false)
      return
    }
    if (now === 'photo' && this.fromReplay) {
      this.open('replay', false)
      return
    }
    if (now === 'photo' || now === 'leave') {
      this.open('pause', false)
      return
    }
    if (now === 'home') {
      if (this.desktop || isAndroidApp()) this.open('exit', false)
      return
    }
    if (now === 'settings' || now === 'garage' || now === 'guide') {
      this.open(this.state.from, false)
      return
    }
    if (now === 'result') {
      this.leave(this.inCup ? 'cup' : 'home')
      return
    }
    this.open('home', false)
  }
  pause() {
    if (!inRace(this.state.screen)) return
    if (this.onlineDrive) {
      this.onlineDrive.release()
      this.open('online', false)
    } else this.open('pause', false)
  }
  resume() {
    this.controls.enterRace(this.state.screen === 'loading')
    this.lastFrame = 0
    const now = performance.now()
    this.clock?.resume(now)
    this.open('playing', false)
    this.sampleControls(now)
  }
  resetCar(at: number) {
    if (this.state.screen !== 'playing') return
    if (this.onlineDrive)
      this.onlineDrive.sample(this.controls.read(this.profile.settings), this.profile.settings.assist, true)
    else this.clock?.input(at, 'reset')
  }
  get onlineFinished() {
    const s = this.online.state
    return (
      s.room?.phase === 'results' ||
      !!s.room?.standings?.some(row => row.playerId === s.playerId && (row.total > 0 || row.dnf))
    )
  }
  get driverTags() {
    return this.renderer?.driverTags ?? []
  }

  private syncRoom() {
    if (this.disposed || this.onlineLoading || this.state.screen === 'error') return
    const { room, reconnecting } = this.online.state
    if (reconnecting) {
      this.onlineDrive?.interrupt()
      if (this.state.screen === 'playing') this.pause()
      else if (this.state.screen !== 'online') this.open('online', false)
      return
    }
    if (this.onlineDrive && this.onlineDrive.id !== room?.raceId) {
      this.onlineDrive = undefined
      this.leave('online')
    }
    if (!room) {
      if (this.state.screen === 'online') this.state.toast = ''
      return
    }
    if (room.phase === 'loading' && !this.onlineDrive) void this.loadOnline(room.raceId!)
    if (!this.onlineDrive) return
    if (this.onlineFinished) {
      if (!this.finishDrive) {
        const race = this.onlineDrive.race
        const row = room.standings?.find(driver => driver.playerId === this.online.state.playerId)
        this.finishDrive = new FinishDrive(race)
        this.renderer?.setRaceView(this.finishDrive.view)
        this.state.messages = {}
        this.state.countdown = this.state.go = 0
        if (row?.total && !row.dnf) {
          if (race.dream) this.audio.event('dreamRadio', 4)
          else this.audio.event('finish', row.rank)
        }
      }
      if (this.state.screen !== 'onlineFinish') this.open('onlineFinish', false)
    } else if (this.state.screen === 'loading' && room.greenAt !== undefined) {
      this.state.countdown = 3
      this.resume()
      if (!this.active || document.hidden) this.pause()
    }
  }

  private async loadOnline(id: string) {
    const room = this.online.state.room
    if (!room || !this.renderer) return
    this.onlineLoading = true
    this.state.toast = ''
    this.open('loading', false)
    this.state.messages = {}
    this.state.go = 0
    this.state.skipped = true
    try {
      const drive = (this.onlineDrive = new OnlineDrive(this.online, room))
      this.heardRifts = 0
      this.state.loadingCourse = drive.race.setup.course
      await this.loading(
        0.03,
        drive.race.rift
          ? t('起点 · ', 'Start · ') + label(drive.race.track.course.name)
          : t('正在载入赛道', 'Loading track')
      )
      if (this.online.state.room?.raceId !== id || this.disposed) return
      const race = drive.race
      race.onEvent = this.trigger
      this.race.value = race
      await this.renderer.loadRace(race, this.profile.garage[race.player.model], n => this.loading(n))
      this.render(0)
      await this.loading(1, t('等待其他车手载入', 'Waiting for drivers'))
      if (this.online.state.room?.raceId === id && !this.online.state.reconnecting)
        this.online.act({ type: 'loaded', raceId: id })
    } catch (error) {
      this.online.disconnect()
      this.fail(error)
    } finally {
      this.onlineLoading = false
      this.syncRoom()
    }
  }

  leave(destination: 'home' | 'events' | 'cup' | 'online' = 'home') {
    this.inCup = false
    this.clock = undefined
    this.finishDrive = undefined
    this.tape = undefined
    this.playback.playing = false
    this.race.value = null
    this.rewards.value = null
    this.state.countdown = this.state.go = 0
    this.state.messages = {}
    this.state.skipped = false
    this.renderer?.showStudio(this.profile)
    this.open(destination, false)
  }
  quit() {
    saveProfile(this.profile)
    if (isAndroidApp()) window.nightAndroid?.postMessage('quit')
    else window.nightDesktop?.quit()
  }
  cycleCar(dir: number) {
    this.chooseCar(mod(this.profile.car + dir, cars.length))
  }
  chooseCar(i: number) {
    this.profile.car = i
    this.sound('change')
  }
  selectCategory(category: ModeCategory) {
    if (category === modeCategory(this.profile.event.mode)) return
    this.selectEvent(this.categoryDrafts[category]?.mode ?? (category === 'arcade' ? 'race' : 'time'))
  }
  selectEvent(mode: Mode, course?: number) {
    const ev = this.profile.event
    if (standardCourses[ev.course]) this.lastStandardCourse = ev.course
    const previous = modeCategory(ev.mode)
    const category = modeCategory(mode)
    // A category switch also happens when opening a challenge from Records.
    // Keep the other setup in memory without changing the save format.
    if (previous !== category) {
      this.categoryDrafts[previous] = { ...ev }
      const draft = this.categoryDrafts[category]
      delete ev.danger
      if (draft) Object.assign(ev, draft)
      else ev.mode = category === 'arcade' ? 'race' : 'time'
    }
    if (ev.mode !== mode) {
      if (ev.mode === 'race') this.circuitDraft = { ...ev }
      else if (ev.mode === 'dream' || ev.mode === 'rift') Object.assign(ev, this.circuitDraft)
      if (mode === 'dream') {
        Object.assign(ev, dreamSetup(ev.difficulty, this.lastStandardCourse))
      }
    }
    ev.mode = mode
    if (mode !== 'rift' && course !== undefined && supportsMode(course, mode)) ev.course = course
    if (!supportsMode(ev.course, mode)) ev.course = this.lastStandardCourse
    if (!isDanger(ev)) delete ev.danger
    if (mode === 'duel') {
      ev.rival ??= 3
      ev.laps = Math.min(2, ev.laps)
    }
    this.sound('change')
  }
  cycleSong(dir = 1) {
    this.profile.settings.song = mod(this.profile.settings.song + dir, 3)
    this.profile.settings.muted = false
    if (!this.profile.settings.music) this.profile.settings.music = 43
    this.sound('change')
  }
  mute() {
    this.profile.settings.muted = !this.profile.settings.muted
  }
  async full() {
    if (isAndroidApp()) return
    const display = displayDocument()
    try {
      if (window.nightDesktop) this.state.fullscreen = await window.nightDesktop.toggleFullscreen()
      else if (display.fullscreenElement) await display.exitFullscreen()
      else await display.documentElement.requestFullscreen()
    } catch {
      this.toast(t('当前窗口不支持全屏', 'Fullscreen unavailable in this window'))
    }
  }

  resetCup() {
    this.profile.cup = null
    this.open('cup')
  }
  startCup(difficulty: number) {
    const cup = this.profile.cup
    if (!cup || cup.rounds.length === standardCourses.length)
      this.profile.cup = newSeason(difficulty, this.profile.car)
    void this.start(true)
  }
  async start(championship = this.inCup) {
    if (!this.renderer || this.state.screen === 'loading') return
    this.unlock()
    this.sound('start')
    const cup = championship ? this.profile.cup : null
    if (cup && cup.rounds.length >= standardCourses.length) return
    this.inCup = !!cup
    const event = this.profile.event
    const setup: EventSetup = cup
      ? { course: cup.rounds.length, mode: 'race', difficulty: cup.difficulty, laps: 1 }
      : event.mode === 'dream'
        ? dreamSetup(event.difficulty, event.course)
        : { ...event }
    const model = cup?.model ?? this.profile.car
    const ghost = setup.mode === 'time' ? personalGhost(this.profile, setup.course) : undefined
    // A restart from pause reuses the route. A rematch after the finish
    // draws a fresh one, just as a new race ID does in a room.
    const retry = setup.mode === 'rift' && this.state.screen === 'pause' ? this.race.value : null
    const powerSeed =
      retry?.powerSeed ?? (isDanger(setup) || setup.mode === 'rift' ? Math.floor(Math.random() * 65536) : 0)
    this.state.loadingCourse = setup.mode === 'rift' ? riftStart(powerSeed) : setup.course
    this.open('loading', false)
    this.finishDrive = undefined
    this.state.messages = {}
    this.state.skipped = false
    this.rewards.value = null
    try {
      const course = label(courses[this.state.loadingCourse].name)
      const title =
        setup.mode === 'rift'
          ? label('破碎空间') + t(' · 起点 ', ' · Start · ') + course
          : isDanger(setup)
            ? course + ' · ' + label('危险模式')
            : course
      await this.loading(0.03, title)
      const race = new Race(setup, model, ghost, {
        showGhost: this.profile.settings.ghost,
        powerSeed,
      })
      this.tape = new RaceTape(race)
      this.playback.playing = false
      race.onEvent = this.trigger
      this.race.value = race
      await this.renderer.loadRace(race, this.profile.garage[model], x => this.loading(x))
      this.clock = new RaceClock(
        race,
        r => this.tape?.capture(r),
        n => this.audio.countdown(n)
      )
      this.state.countdown = this.clock.countdown
      this.state.go = 0
      this.pulse.value++
      this.render(0)
      await this.loading(1)
      this.lastFrame = 0
      this.resume()
      this.audio.countdown(3)
      if (!this.active || document.hidden) this.pause()
    } catch (e) {
      this.fail(e)
    }
  }

  get drivingCamera() {
    return drivingCamera(this.profile.settings.camera, this.state.landscape)
  }
  get launchSignal() {
    return this.onlineDrive?.prediction.signal ?? this.clock?.signal ?? 'wait'
  }
  camera() {
    const settings = this.profile.settings
    settings.camera = mod(this.drivingCamera + 1, this.state.landscape ? 4 : 3)
    this.toast(
      [t('跟车视角', 'Chase'), t('远景视角', 'Far'), t('引擎盖视角', 'Hood'), t('驾驶舱视角', 'Cockpit')][
        settings.camera
      ],
      1250
    )
  }
  openReplay(at?: number) {
    if (!this.tape || this.state.screen !== 'result') return
    const time = at === undefined ? this.tape.start : Math.max(this.tape.start, at - 3)
    if (at !== undefined && (at < this.tape.start || at > this.tape.end)) {
      this.toast(t('该片段已超出回放范围', 'This moment is outside the recorded replay.'))
      return
    }
    const camera = this.profile.settings.minimalMotion ? 1 : 0
    Object.assign(this.playback, { moments: false, time, playing: true, rate: 1, camera, ui: true })
    this.renderer?.setRaceView(this.tape.seek(time))
    this.renderer?.resetOrbit()
    this.lastFrame = 0
    this.open('replay')
  }
  showMoments(visible: boolean) {
    this.playback.moments = visible
    if (visible) this.playback.playing = false
    void nextTick(focusPrimary)
  }
  toggleReplay() {
    this.playback.moments = false
    if (!this.tape) return
    if (this.playback.time >= this.tape.end) this.seekReplay(this.tape.start)
    this.playback.playing = !this.playback.playing
    this.sound('select')
  }
  changeShot(step = 1) {
    this.playback.camera = mod(this.playback.camera + step, replayCameras.length)
    this.dirty = true
    this.sound('change')
  }
  seekReplay(seconds: number) {
    if (!this.tape) return
    this.playback.time = clamp(seconds, this.tape.start, this.tape.end)
    this.renderer?.setRaceView(this.tape.seek(this.playback.time))
    if (this.playback.time >= this.tape.end) this.playback.playing = false
    this.dirty = true
  }
  private advanceReplay(dt: number) {
    if (!this.tape || !this.playback.playing) return
    const time = Math.min(this.tape.end, this.playback.time + dt * this.playback.rate)
    // Only continuous playback can cross a cue. A scrub or photo never
    // dispatches the live race's events or restarts its music.
    const race = this.race.value
    if (race?.dream || race?.rift) {
      for (const event of race.events) {
        if (event.time <= this.playback.time || event.time > time) continue
        if (event.type === 'dreamRadio' || event.type === 'dreamFall' || event.type === 'rift')
          this.audio.event(event.type, event.value)
      }
    }
    // Cross a recorded reset just like a live one. Clear the old jets,
    // tyre contact points and light paths before drawing the new pose.
    const immunity = this.tape.view.player.immunity
    this.tape.seek(time)
    this.dirty = true
    if (this.tape.view.player.immunity > immunity + 0.0001) this.renderer?.resetCamera()
    this.playback.time = time
    if (time >= this.tape.end) {
      this.playback.playing = false
      this.playback.ui = true
    }
  }
  hold(e: PointerEvent, key: Button) {
    this.controls.touch(e, key)
  }
  touchSteer(e: PointerEvent, axis: number) {
    this.controls.touchSteer(e, axis)
  }
  orbit(dx: number, dy: number, delta = 0) {
    if (this.state.screen === 'home') {
      this.homeYaw -= dx
      this.homeLift = clamp(this.homeLift + dy * 4, -1, 2.6)
    } else this.renderer?.orbitBy(dx, dy, delta)
    this.dirty = true
  }
  frameGarage(area: GarageArea) {
    this.renderer?.frameGarage(area)
    this.dirty = true
  }
  inspectCabin(view: CabinView) {
    if (this.state.screen !== 'garage') return
    if (!this.cabinView.value) this.loadingCar.value = this.profile.car
    if (this.cabinView.value === view) this.resetOrbit()
    this.sound(this.cabinView.value ? 'change' : 'select')
    this.cabinView.value = view
    this.dirty = true
  }
  roomCarCover(car: CarId) {
    const model = carIds.indexOf(car)
    return this.renderer?.roomCarCover(model, this.profile.garage[model], this.profile)
  }
  previewRoomCar(car: CarId, entering: boolean) {
    if (this.state.screen !== 'online' || this.onlineDrive || !this.previewTarget.value) return
    this.renderer?.resize(this.profile.settings)
    const model = carIds.indexOf(car)
    this.renderer?.showRoomCar(model, this.profile.garage[model], entering)
    this.loadingCar.value = this.renderer?.loadingCar ?? null
    this.dirty = true
  }
  endRoomPreview() {
    this.previewTarget.value = null
    this.loadingCar.value = null
    // Wait for the canvas to be back at its full-screen size. A host may
    // have started the race while a ready guest was inspecting a car.
    void nextTick(() => {
      if (this.disposed || this.previewTarget.value) return
      this.renderer?.resize(this.profile.settings)
      if (!this.onlineDrive) this.renderer?.restoreStudio(this.profile)
      this.dirty = true
    })
  }
  resetOrbit(view?: 'front' | 'side' | 'rear') {
    if (this.state.screen === 'home') {
      this.homeYaw = 0
      this.homeLift = defaultHomeLift
    } else this.renderer?.resetOrbit(view ?? (this.previewTarget.value ? 'front' : undefined))
    this.dirty = true
  }
  async snapshot() {
    if (!this.renderer || this.state.photoPending) return
    this.state.photoPending = true
    try {
      const data = this.renderer.snapshot(
        this.profile.settings,
        this.state.screen === 'replay' ? this.playback : undefined,
        this.state.countdown
      )
      if (window.nightDesktop || isAndroidApp()) {
        const saved = window.nightDesktop ? await window.nightDesktop.savePhoto(data) : await saveAndroidPhoto(data)
        this.toast(
          saved
            ? t('照片已保存至「图片 / NightRush」', 'Photo saved to Pictures/NightRush')
            : t('照片保存失败，请检查图片目录', 'Could not save photo. Check the Pictures folder.')
        )
      } else {
        const a = document.createElement('a')
        a.href = data
        a.download = 'NightRush-' + Date.now() + '.png'
        a.click()
        this.toast(t('已导出照片', 'Photo exported'))
      }
      this.sound('select')
    } catch {
      this.toast(t('无法保存照片', 'Could not save photo'))
    } finally {
      this.state.photoPending = false
    }
  }

  private command(action: Action, source: Device, at: number) {
    const page = this.state.screen
    this.state.keyboard = true
    if (page === 'loading') return
    if (page === 'error') {
      if (action === 'accept' || action === 'quick') acceptFocus()
      return
    }
    if (action === 'full') {
      void this.full()
      return
    }
    if (action === 'mute') {
      this.mute()
      return
    }
    if (action === 'next') {
      this.cycleSong()
      return
    }
    if (action === 'back') {
      this.back()
      return
    }
    if (page === 'garage' && this.cabinView.value) {
      if (action === 'camera') {
        const index = cabinViews.indexOf(this.cabinView.value)
        this.inspectCabin(cabinViews[(index + 1) % cabinViews.length])
        return
      }
      if (action === 'reset') {
        this.resetOrbit()
        return
      }
    }
    if (page === 'online' && this.previewTarget.value && (action === 'left' || action === 'right')) {
      const step = action === 'left' ? -1 : 1
      const button = document.querySelector<HTMLButtonElement>(`[data-page] [data-car-step="${step}"]:enabled`)
      if (button) {
        button.click()
        return
      }
    }
    if ((page === 'home' || this.previewTarget.value) && (action === 'camera' || action === 'reset')) {
      if (action === 'camera') this.orbit(-Math.PI / 2, 0)
      else this.resetOrbit()
      return
    }
    if (
      this.previewTarget.value ||
      this.cabinView.value ||
      page === 'photo' ||
      (page === 'replay' && this.playback.camera === 4)
    ) {
      if (action === 'zoomIn' || action === 'zoomOut') {
        this.orbit(0, 0, action === 'zoomIn' ? -0.065 : 0.065)
        return
      }
    }
    if (page === 'replay' && !this.playback.moments) {
      if (action === 'accept' && !this.playback.ui) {
        this.playback.ui = true
        return
      }
      if (action === 'quick' || action === 'pause') {
        this.toggleReplay()
        return
      }
      if (action === 'camera') {
        this.changeShot()
        return
      }
      if (action === 'shot') {
        void this.snapshot()
        return
      }
      if (action === 'photo') {
        this.go('photo')
        return
      }
      if (action === 'toggleUi') {
        this.playback.ui = !this.playback.ui
        return
      }
      if (action === 'reset') {
        this.seekReplay(this.tape!.start)
        return
      }
      if (
        (action === 'left' || action === 'right') &&
        (source === 'keys' || document.activeElement instanceof HTMLInputElement)
      ) {
        this.seekReplay(this.playback.time + (action === 'left' ? -5 : 5))
        return
      }
    }
    if (page === 'playing') {
      if (source === 'keys' && action === 'accept') acceptFocus()
      if (action === 'guide' || (source === 'pad' && action === 'up')) this.state.skipped = true
      if (action === 'pause') this.pause()
      if (action === 'camera') this.camera()
      if (action === 'reset') this.resetCar(at)
      if (action === 'photo') this.go('photo')
      return
    }
    if (page === 'photo') {
      if (action === 'accept' && !this.state.photoUi) {
        this.state.photoUi = true
        return
      }
      if (action === 'toggleUi') {
        this.state.photoUi = !this.state.photoUi
        return
      }
      if (action === 'shot' || action === 'quick' || (source === 'pad' && action === 'accept')) {
        void this.snapshot()
        return
      }
      if (action === 'left' || action === 'right') {
        this.orbit(action === 'left' ? 0.123 : -0.123, 0)
        return
      }
      if (action === 'up' || action === 'down') {
        this.orbit(0, action === 'up' ? 0.06 : -0.06)
        return
      }
      if (action === 'reset') this.resetOrbit()
    }
    if (action === 'pause') {
      if (page === 'pause') this.resume()
      else if ((page === 'online' || page === 'onlineFinish') && this.onlineDrive) this.back()
      else if (page === 'home' || page === 'events') void this.start()
      return
    }
    if (action === 'guide' && ['pause', 'home', 'events'].includes(page)) {
      this.go('guide')
      return
    }
    if (action === 'quick' && (page === 'home' || page === 'events')) {
      void this.start()
      return
    }
    if (action === 'accept' || action === 'quick') {
      acceptFocus()
      return
    }
    if (action === 'left' || action === 'right' || action === 'up' || action === 'down') {
      if (page === 'home' && (action === 'left' || action === 'right')) this.cycleCar(action === 'left' ? -1 : 1)
      else {
        navigate(action)
        this.sound('move')
      }
    }
  }

  private sampleControls(time: number) {
    if (this.state.screen !== 'playing') return
    const input = this.controls.read(this.profile.settings)
    if (this.onlineDrive) this.onlineDrive.sample(input, this.profile.settings.assist)
    else this.clock?.input(time, input)
    // Show the driver's input, independent of automatic throttle and free boosts.
    this.state.touchAxis = this.controls.touchAxis
    this.held.left = input.steer < 0
    this.held.right = input.steer > 0
    this.held.gas = !!input.manualGas
    this.held.brake = input.brake > 0.02
    this.held.handbrake = input.handbrake
    this.held.nitro = input.nitro
    this.held.rear = this.controls.rear
  }

  private simulate(time: number) {
    const race = this.race.value
    if (!race || this.state.screen !== 'playing') return
    this.sampleControls(time)
    if (this.onlineDrive) this.state.countdown = this.onlineDrive.advance(n => this.audio.countdown(n))
    else if (this.clock) {
      this.clock.advance(time, this.profile.settings.assist)
      this.state.countdown = this.clock.countdown
    } else return
    this.state.go = this.state.countdown ? 0 : Math.max(0, 0.92 - race.elapsed)
    const messages = this.state.messages
    for (const key of Object.keys(messages) as Area[])
      if (race.elapsed >= messages[key]!.until) delete messages[key]
    if (this.onlineDrive) {
      if (race.rift && race.player.riftStage > this.heardRifts) {
        this.heardRifts = race.player.riftStage
        this.audio.event('rift', race.track.index)
      }
      return
    }
    if (race.result) {
      if (ranked(race.setup.mode)) {
        const bonus = this.inCup ? completeRound(this.profile, race) : 0
        this.rewards.value = finishEvent(this.profile, race.result, race.result.distance, undefined, bonus)
        if (!this.rewards.value.saved)
          this.toast(t('存档空间不足，本次纪录可能无法保存', 'Storage full. This result may not be saved.'))
      }
      if (!race.elimination) {
        this.finishDrive = new FinishDrive(race)
        this.renderer?.setRaceView(this.finishDrive.view)
      }
      this.open('result', false)
    }
  }
  private render(dt: number) {
    const { screen, countdown } = this.state
    const r = this.race.value
    const mode: View['mode'] = r
      ? screen === 'onlineFinish'
        ? 'result'
        : screen === 'photo' || screen === 'result' || screen === 'replay'
          ? screen
          : 'play'
      : screen === 'garage' || this.previewTarget.value
        ? 'garage'
        : 'home'
    const replay = screen === 'replay' ? this.playback : undefined
    const frozen = replay ? !replay.playing : !!r && screen !== 'playing' && !inFinish(screen)
    this.renderer?.draw(
      {
        mode,
        countdown,
        lookBack: this.controls.rear,
        frozen,
        replay,
        homeYaw: this.homeYaw,
        homeLift: this.homeLift,
        cabin: this.cabinView.value,
      },
      this.profile.settings,
      dt
    )
    if (!r) this.loadingCar.value = this.renderer?.loadingCar ?? null
  }
  private needsFrame(screen: Screen) {
    if (this.previewTarget.value || this.cabinView.value)
      return this.dirty || this.renderer?.previewMoving(this.profile.settings)
    if (opaqueMenus.has(screen)) return false
    if (this.dirty || !this.race.value || inRace(screen) || inFinish(screen)) return true
    // A frozen race only changes while the orbit camera is easing to its target.
    const orbit = screen === 'photo' || (screen === 'replay' && this.playback.camera === 4)
    return orbit && this.renderer?.previewMoving(this.profile.settings)
  }

  private tick = (time: number) => {
    if (this.disposed) return
    try {
      if (!this.lastFrame) this.frames.reset()
      const dt = this.lastFrame ? Math.min(0.12, Math.max(0, (time - this.lastFrame) / 1000)) : 0
      this.lastFrame = time
      this.controls.poll(time, inRace(this.state.screen))
      if (this.state.screen !== 'loading' && !document.hidden) {
        if (inFinish(this.state.screen)) this.finishDrive?.advance(dt)
        else this.simulate(time)
        const screen = this.state.screen
        if (screen === 'garage' && this.cabinView.value) {
          const motion = this.controls.cabinCamera
          if (motion) this.orbit(motion.x * dt * 2.2, motion.y * dt * 1.75, motion.zoom * dt * 0.9)
        }
        if (screen === 'replay') this.advanceReplay(dt)
        const replaying = screen === 'replay' && this.playback.playing
        const active = screen === 'playing' || replaying
        const phase = active
          ? this.state.countdown > 0
            ? 'countdown'
            : 'race'
          : inFinish(screen)
            ? 'result'
            : this.race.value
              ? 'paused'
              : 'menu'
        this.audio.update(
          screen === 'replay' ? this.tape!.view : this.race.value,
          phase,
          dt,
          this.state.countdown,
          screen === 'playing'
        )
        if (this.state.audioReady !== this.audio.ready) this.state.audioReady = this.audio.ready
        // Keep input, simulation, replay and audio on the refresh clock.
        // A drag or a settings change requests a frame without bypassing the cap.
        if (this.needsFrame(screen)) {
          const limit = this.race.value ? this.profile.settings.frameLimit : menuFrameLimit
          const elapsed = this.frames.next(time, limit)
          if (elapsed !== undefined) {
            this.render(elapsed)
            this.dirty = false
            if (inRace(screen)) {
              this.pulse.value++
              this.state.fps = this.frames.fps
            }
          }
        } else this.frames.idle(time)
      }
      this.raf = requestAnimationFrame(this.tick)
    } catch (e) {
      this.fail(e)
    }
  }

  dispose() {
    this.disposed = true
    this.online.disconnect()
    this.abort.abort()
    this.unbind?.()
    this.unwatch?.()
    this.controls?.dispose()
    clearTimeout(this.toastId)
    cancelAnimationFrame(this.raf)
    this.renderer?.dispose()
    this.audio.dispose()
  }
}
