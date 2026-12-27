import { shallowReactive } from 'vue'
import { t, label, lapsText } from '../i18n'
import { courses, modes, type PaintJob } from '../game/catalog'
import { nativeAvailable, openNative } from './native'
import { openHost } from './host'
import { RoomVoice } from './roomVoice'
import type { ChatOutput } from '../audio/chatAudio'
import { discoverLan } from './discovery'
import { normalizeAddress, localServer, validPin, type ServerEntry, loadServers, storeServers } from './address'
import {
  parseServer,
  loadingTimeout,
  PROTOCOL,
  RULES,
  courseIds,
  type ClientMessage,
  type Action,
  type CarId,
  type Room,
  type Frame,
  type Setup,
  type ErrorCode,
} from './protocol'

export { sameSetup } from './protocol'

export function describe(setup: Setup) {
  const mode = label(setup.danger ? '危险模式' : modes.find(mode => mode.id === setup.mode)!.name)
  const laps = lapsText(setup.laps)
  return setup.mode === 'rift'
    ? [mode, t('随机赛道', 'Random tracks'), laps].join(' · ')
    : [label(courses[courseIds.indexOf(setup.courseId)].name), mode, laps].join(' · ')
}
function carRestriction(cars: CarId[]) {
  return t('房间共用车型为 ', 'Available to everyone in this room · ') + cars.join(' / ')
}
function errorMessage(code: ErrorCode) {
  return {
    invalid: t('联机消息无效', 'Invalid message'),
    incompatible: t(
      '联机规则不兼容，请检查游戏、房间和服务器支持的版本。',
      'Incompatible rules. Check the versions supported by the room and server.'
    ),
    notFound: t('房间不存在，请核对地址和房间码', 'Room not found. Check the server and room code.'),
    full: t('房间已满', 'Room full'),
    started: t('比赛已经开始', 'Race already started'),
    expired: t('房间已关闭或席位已过期', 'Room closed or seat expired'),
    forbidden: t('无权执行此操作', 'Permission denied'),
    stale: t('赛事设置已更新，请重新确认', 'Race settings changed. Confirm them again.'),
    notReady: t(
      '至少两名车手，全员在线并准备后才能开始',
      'At least two drivers must be online and everyone ready.'
    ),
    rate: t('操作过于频繁，请稍后再试', 'Too many requests. Try again later.'),
    phase: t('本阶段无法进行该操作', 'Unavailable in this phase'),
    busy: t('服务器繁忙', 'Server busy'),
  }[code]
}

type Hooks = {
  room: () => void
  frame: (frame: Frame) => void
  notice: (message: string) => void
  paintJob?: (car: CarId) => PaintJob
  chatAudio?: () => ChatOutput | undefined
  muted?: () => boolean
}
function browserSocket(url: string, callbacks: Parameters<typeof openNative>[2]) {
  const ws = new WebSocket(url)
  ws.onopen = callbacks.open
  ws.onmessage = event => callbacks.message(event.data)
  ws.onclose = () => callbacks.close('failed')
  return {
    send: (data: string, disposable = false) => {
      if (ws.readyState === WebSocket.OPEN && (!disposable || ws.bufferedAmount < 8192)) ws.send(data)
    },
    close: () => ws.close(),
  }
}

export class OnlineClient {
  readonly state = shallowReactive({
    page: 'modes' as 'modes' | 'lan' | 'settings' | 'join',
    lan: undefined as boolean | undefined,
    searching: false,
    hosting: false,
    discoverable: false,
    entries: loadServers(),
    connected: false,
    busy: false,
    reconnecting: false,
    pending: false,
    error: '',
    server: '',
    ping: 0,
    target: { url: '', alias: '', pin: '' },
    challenge: '',
    room: undefined as Room | undefined,
    lastResult: undefined as Room | undefined,
    circuitLaps: undefined as Setup['laps'] | undefined,
    joinOption: undefined as { code: string; car: CarId } | undefined,
    playerId: '',
    draft: undefined as Setup | undefined,
  })
  readonly voice = new RoomVoice({
    send: message => {
      const s = this.state
      if (s.room && s.connected && !s.reconnecting && this.current?.type !== 'leave')
        this.socket?.send(JSON.stringify(message), message.type === 'voice')
    },
    audio: () => this.hooks.chatAudio?.(),
    muted: () => !!this.hooks.muted?.(),
  })
  private socket?: ReturnType<typeof browserSocket>
  private search?: AbortController
  private epoch = 0
  private timer = 0
  private token = ''
  private aurora?: true
  private danger?: true
  private rift?: true
  private garage?: true
  private chat?: 'duplex' | 'independent'
  private retryUntil = 0
  private request = 0
  private offset = 0
  private current?: Action
  private queued?: Setup
  private afterConnect?: Action
  private verified?: ServerEntry
  private test = false
  constructor(private hooks: Hooks) {}
  get now() {
    return performance.now() + this.offset
  }
  get me() {
    return this.state.room?.members.find(m => m.playerId === this.state.playerId)
  }
  get host() {
    return this.state.room?.hostId === this.state.playerId
  }
  private save(rows: ServerEntry[]) {
    this.state.entries = rows
    if (!storeServers(rows))
      this.hooks.notice(t('本次连接有效，无法保存服务器', 'Server could not be saved for next time'))
  }
  get selected() {
    const { lan, entries } = this.state
    const saved = entries.find(e => lan === undefined || localServer(e.url) === lan)
    if (saved || !lan || nativeAvailable()) return saved
    const url = normalizeAddress('ws://' + location.host, location)
    return url ? { url, pin: '', alias: '' } : undefined
  }
  get usesLanRooms() {
    return this.state.lan && nativeAvailable()
  }
  chooseMode(lan: boolean) {
    this.state.lan = lan
    this.state.page = this.usesLanRooms ? 'lan' : this.selected ? 'join' : 'settings'
  }
  async enterLan(action: Extract<Action, { type: 'create' | 'join' }>, invitationPin = '') {
    const s = this.state
    if (s.page !== 'lan' || s.busy || s.pending || s.room || !this.usesLanRooms) return
    this.disconnect()
    if (action.type === 'create') {
      s.hosting = true
      s.target = { url: '', pin: '', alias: action.name }
    } else {
      const search = (this.search = new AbortController())
      s.busy = s.searching = true
      try {
        const rooms = await discoverLan(action.code, search.signal)
        if (search.signal.aborted) return
        if (rooms.length !== 1) {
          s.error = rooms.length
            ? t(
                '有多个房间使用此号码，请房主重新建房。',
                'More than one room has this code. Ask the host to create a new room.'
              )
            : t(
                '未找到房间。请核对房间号，确保双方在同一局域网，且未开启设备隔离。',
                'Room not found. Check the code, local network and Wi-Fi client isolation.'
              )
          return
        }
        const [room] = rooms
        if (!room.compatible) {
          s.error = errorMessage('incompatible')
          return
        }
        if (invitationPin && room.pin !== invitationPin) {
          s.error = t(
            '与邀请中的指纹不符，请联系房主。',
            'Fingerprint differs from the invitation. Check with the host.'
          )
          return
        }
        s.target = { url: room.url, pin: room.pin, alias: '' }
      } catch {
        if (!search.signal.aborted)
          s.error = t(
            '无法搜索房间，请检查网络和局域网权限。',
            'Cannot search for rooms. Check your network and local network permissions.'
          )
        return
      } finally {
        if (this.search === search) {
          this.search = undefined
          s.busy = s.searching = false
        }
      }
    }
    this.test = false
    this.afterConnect = action
    this.open()
  }
  select(entry: ServerEntry) {
    const url = normalizeAddress(entry.url, location)
    if (!url || this.state.room) return
    const { entries, lan } = this.state
    const pin = this.verified?.url === url ? this.verified.pin : (entries.find(row => row.url === url)?.pin ?? '')
    if (this.state.target.url !== url) this.disconnect()
    this.save(
      [{ url, alias: entry.alias.trim().slice(0, 40), pin }, ...entries.filter(row => row.url !== url)].slice(0, 30)
    )
    if (lan !== undefined && localServer(url) === lan) this.state.page = 'join'
  }
  forget(url: string) {
    if (this.state.room) return
    if (this.verified?.url === url) this.verified = undefined
    if (this.state.target.url === url) this.disconnect()
    this.save(this.state.entries.filter(r => r.url !== url))
  }
  private clearSocket() {
    this.epoch++
    this.voice.interrupt()
    clearTimeout(this.timer)
    this.socket?.close()
    this.socket = undefined
    this.aurora = undefined
    this.danger = undefined
    this.rift = undefined
    this.garage = undefined
    this.chat = undefined
    this.current = this.queued = undefined
    Object.assign(this.state, { pending: false, busy: false, connected: false, draft: undefined })
  }
  private clearRoom() {
    this.voice.reset()
    this.token = ''
    this.retryUntil = 0
    this.state.room = undefined
    this.state.lastResult = undefined
    this.state.circuitLaps = undefined
    this.state.joinOption = undefined
    this.state.playerId = ''
    this.state.reconnecting = false
    this.hooks.room()
  }
  disconnect() {
    this.search?.abort()
    this.search = undefined
    this.state.searching = false
    if (this.state.room && this.state.connected) this.send({ type: 'leave', requestId: String(++this.request) })
    this.clearSocket()
    this.clearRoom()
    this.afterConnect = undefined
    Object.assign(this.state, { error: '', challenge: '', server: '', hosting: false, discoverable: false })
  }
  connect(entry: ServerEntry, test = false, join?: Action) {
    if (this.state.room) return
    const url = normalizeAddress(entry.url, location)
    if (!url || (nativeAvailable() && !url.startsWith('wss:'))) {
      this.state.error = t(
        '地址格式有误，请填写主机和端口或完整的 WSS 地址',
        'Invalid address. Enter a host and port or a WSS URL.'
      )
      return
    }
    this.disconnect()
    const saved = this.state.entries.find(s => s.url === url)
    this.state.target = { url, alias: entry.alias.trim().slice(0, 40), pin: saved?.pin ?? '' }
    this.test = test
    this.afterConnect = join
    this.open()
  }
  trust() {
    if (!validPin(this.state.challenge) || this.state.room) return
    this.state.target = { ...this.state.target, pin: this.state.challenge }
    this.state.challenge = ''
    this.open()
  }
  private send(message: ClientMessage) {
    this.socket?.send(JSON.stringify(message))
  }
  private open() {
    this.clearSocket()
    const s = this.state
    const epoch = this.epoch
    s.busy = true
    s.error = ''
    let hello = false
    let replies = 0
    let best = Infinity
    let lastReply = performance.now()
    const pendingPings = new Set<number>()
    const ping = () => {
      let sent = performance.now()
      while (pendingPings.has(sent)) sent += 0.001
      pendingPings.add(sent)
      this.send({ type: 'ping', sent, ping: s.ping })
    }
    const lost = (reason = 'failed') => {
      if (epoch !== this.epoch) return
      if (s.hosting) {
        this.disconnect()
        s.error = t(
          '无法在本机开房。请检查 Wi-Fi 或有线网络，以及游戏的局域网权限。',
          'Could not host a room. Check Wi-Fi or Ethernet and allow local network access for the game.'
        )
        return
      }
      this.clearSocket()
      if (reason.startsWith('pin:') && validPin(reason.slice(4))) {
        this.clearRoom()
        if (s.page === 'lan') {
          s.error = t(
            '房间指纹已变化，请重新输入房间号。',
            'Room fingerprint changed. Check the code and try again.'
          )
          return
        }
        s.challenge = reason.slice(4)
        s.error = s.target.pin
          ? t('证书指纹已变化，请重新核对', 'Certificate changed. Verify the new fingerprint.')
          : ''
        return
      }
      if (this.token && reason !== 'certificate' && reason !== 'incompatible' && reason !== 'expired') {
        this.retryUntil ||= performance.now() + 15000
        if (performance.now() < this.retryUntil) {
          s.reconnecting = true
          this.hooks.room()
          this.timer = window.setTimeout(() => this.open(), 650)
          return
        }
        reason = 'expired'
      }
      this.clearRoom()
      s.error =
        reason === 'expired' || reason === 'incompatible'
          ? errorMessage(reason)
          : reason === 'certificate'
            ? t('证书无效，请检查有效期、地址和指纹', 'Invalid certificate. Check expiry, address and fingerprint.')
            : reason === 'timeout'
              ? t('连接超时，请检查网络和端口', 'Connection timed out. Check network and port.')
              : t(
                  '连接失败，请检查地址、证书、防火墙及 Wi-Fi 隔离',
                  'Connection failed. Check address, certificate, firewall and Wi-Fi isolation.'
                )
    }
    const heartbeat = () => {
      if (epoch !== this.epoch) return
      // A slow WebView can delay this timer and queue replies while it compiles
      // a car or track. A late timer alone doesn't mean the connection failed.
      const timeout = s.room?.phase === 'loading' ? loadingTimeout(s.room.setup) : 6000
      if (pendingPings.size >= 2 && performance.now() - lastReply > timeout) {
        lost('timeout')
        return
      }
      ping()
      this.timer = window.setTimeout(heartbeat, 2000)
    }
    const callbacks = {
      open: () => {
        if (epoch === this.epoch) this.send({ type: 'hello', protocol: PROTOCOL, rules: RULES })
      },
      close: lost,
      message: (raw: string) => {
        if (epoch !== this.epoch) return
        const m = parseServer(raw, s.room?.setup)
        if (!m) {
          lost('invalid')
          return
        }
        if (m.type === 'error') {
          if (s.page === 'lan' && !s.room) {
            this.disconnect()
            s.error = errorMessage(m.code)
            return
          }
          if (!s.connected || this.current?.type === 'resume') {
            lost(m.code === 'incompatible' ? m.code : this.token ? 'expired' : 'failed')
            return
          }
          if (!m.requestId && s.room && ['phase', 'stale'].includes(m.code)) return
          const action = m.requestId === String(this.request) ? this.current : undefined
          if (action) this.ack(false)
          if (m.code === 'incompatible' && m.availableCars?.length) {
            s.error = carRestriction(m.availableCars)
            if (action?.type === 'join' && !m.availableCars.includes(action.car))
              s.joinOption = { code: action.code, car: m.availableCars[0] }
          } else s.error = errorMessage(m.code)
          return
        }
        if (m.type === 'hello' && !hello) {
          if (m.protocol !== PROTOCOL || m.rules !== RULES) {
            lost('incompatible')
            return
          }
          hello = true
          this.aurora = m.aurora
          this.danger = m.danger
          this.rift = m.rift
          this.garage = m.garage
          this.chat = m.voice ? (m.voiceListen ? 'independent' : 'duplex') : undefined
          s.server = m.name
          // Back-to-back probes avoid three WebView round trips on low-frame-rate devices.
          for (let sample = 0; sample < 3; sample++) ping()
          return
        }
        if (m.type === 'pong' && hello && pendingPings.delete(m.sent)) {
          const now = (lastReply = performance.now())
          const rtt = Math.max(0, now - m.sent)
          if (rtt < best) {
            best = rtt
            this.offset = m.now - (now + m.sent) / 2
          }
          if (++replies < 3) return
          s.ping = Math.round(replies === 3 ? best : rtt)
          if (replies % 8 === 0) best = Infinity
          if (replies === 3) {
            clearTimeout(this.timer)
            if (s.page !== 'lan') this.verified = s.target
            if (this.test) {
              this.clearSocket()
              return
            }
            s.connected = true
            s.busy = false
            this.timer = window.setTimeout(heartbeat, 2000)
            if (this.token) this.act({ type: 'resume', token: this.token })
            else {
              if (s.page !== 'lan')
                this.save([s.target, ...s.entries.filter(x => x.url !== s.target.url)].slice(0, 30))
              if (this.afterConnect) this.act(this.afterConnect)
              this.afterConnect = undefined
            }
          }
          return
        }
        if (!s.connected) return
        if (m.type === 'voice') {
          if (this.chat && s.room && !s.reconnecting) this.voice.receive(m, this.now)
          return
        }
        if (m.type === 'snapshot') {
          if (s.room?.raceId === m.raceId && !s.reconnecting) this.hooks.frame(m)
          return
        }
        if (m.type === 'left') {
          if (s.page === 'lan') {
            s.connected = false
            this.disconnect()
            return
          }
          this.ack(false)
          this.clearRoom()
          return
        }
        if (m.type !== 'room') return
        if (!s.room && !['create', 'join'].includes(this.current?.type ?? '')) return
        if (s.reconnecting && !m.token) return
        if (m.token) this.token = m.token
        s.reconnecting = false
        this.retryUntil = 0
        const prev = s.room
        // Older servers don't relay cosmetics. Still show our own garage locally.
        if (!this.garage && this.hooks.paintJob) {
          const me = m.room.members.find(driver => driver.playerId === m.playerId)!
          me.paintJob = { ...this.hooks.paintJob(me.car) }
        }
        s.room = m.room
        s.playerId = m.playerId
        if (this.current?.type !== 'leave')
          this.voice.sync(!!this.chat, m.room.members, m.playerId, this.chat === 'independent')
        if (
          s.error &&
          prev?.availableCars &&
          s.error === carRestriction(prev.availableCars) &&
          prev.availableCars.join() !== m.room.availableCars?.join()
        )
          s.error = ''
        if (m.room.setup.mode !== 'dream' && (!prev || prev.setupVersion !== m.room.setupVersion))
          s.circuitLaps = m.room.setup.laps
        // Keep one result in room memory so a quick rematch cannot erase a
        // slower driver's chance to check splits. Never persist it to a save.
        if (m.room.phase === 'results') s.lastResult = m.room
        if (prev && prev.hostId !== m.room.hostId && this.host)
          this.hooks.notice(t('你已接任房主', 'You are now the host'))
        if (prev && prev.setupVersion !== m.room.setupVersion) {
          const needsReady = prev.members.some(member => member.playerId === s.playerId && member.ready)
          this.hooks.notice(
            (this.host ? t('本场已更新为', 'Race updated to ') : t('房主已切换为', 'Host selected ')) +
              describe(m.room.setup) +
              (needsReady ? t('，请重新准备', '. Ready up again.') : '')
          )
        }
        if (m.room.cancelled?.length && prev?.phase !== 'waiting')
          this.hooks.notice(
            t('发车取消，未就绪车手 ', 'Start cancelled. Not ready — ') + m.room.cancelled.join(', ')
          )
        if (m.requestId === String(this.request)) this.ack(true)
        this.hooks.room()
      },
    }
    this.timer = window.setTimeout(() => lost('timeout'), s.hosting ? 10000 : 5000)
    try {
      if (s.hosting) {
        this.socket = openHost(
          s.target.alias,
          endpoint => {
            s.target = { url: endpoint.url, pin: endpoint.pin, alias: s.target.alias }
            s.discoverable = endpoint.discoverable
          },
          callbacks
        )
      } else {
        this.socket = nativeAvailable()
          ? openNative(s.target.url, s.target.pin, callbacks)
          : browserSocket(s.target.url, callbacks)
      }
    } catch {
      lost()
    }
  }
  private ack(success: boolean) {
    const next = success ? this.queued : undefined
    this.current = this.queued = undefined
    this.state.pending = false
    this.state.draft = undefined
    if (next) this.setSetup(next)
  }
  act(action: Action) {
    if (!this.state.connected || this.current) return
    if (action.type === 'leave') this.voice.leave()
    this.state.error = ''
    this.state.joinOption = undefined
    // Older servers reject unknown fields. Mirror only the advertised extensions.
    if (action.type === 'create' || action.type === 'join' || action.type === 'resume')
      action = { ...action, aurora: this.aurora, danger: this.danger, rift: this.rift }
    if ('car' in action) {
      const paintJob = this.garage ? (this.hooks.paintJob?.(action.car) ?? action.paintJob) : undefined
      action = { ...action, paintJob }
    }
    this.current = action
    this.state.pending = true
    this.send({ ...action, requestId: String(++this.request) })
  }
  setSetup(setup: Setup) {
    const s = this.state
    if (!s.room || !this.host || !s.connected || s.room.phase !== 'waiting') return
    if (this.current && this.current.type !== 'setSetup') return
    s.draft = setup
    if (this.current) this.queued = setup
    else this.act({ type: 'setSetup', setup, setupVersion: s.room.setupVersion })
  }
  drive(message: Extract<ClientMessage, { commands: unknown }>) {
    if (this.state.connected && !this.state.reconnecting) this.send(message)
  }
}
