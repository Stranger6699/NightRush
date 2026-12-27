import {
  carIds,
  defaultSetup,
  isSetup,
  loadingTimeout,
  sameSetup,
  type Action,
  type CarId,
  type Command,
  type ErrorCode,
  type Member,
  type Room,
  type ServerMessage,
  type VoiceFrame,
} from '../src/net/protocol'
import { Heat } from './race'
import type { ClientVersion } from './versions'

export type RoomError = ErrorCode | { code: 'incompatible'; availableCars: CarId[] }

export interface Peer {
  send(message: ServerMessage): void
  revoke(): void
}

export class Seat {
  peer?: Peer
  token = ''
  expires = Infinity
  voiceSeq = -1
  voiceDue = 0
  legacyVoice = false

  constructor(
    readonly room: RaceRoom,
    readonly member: Member,
    readonly version: ClientVersion,
    readonly aurora?: true,
    readonly danger?: true,
    readonly rift?: true
  ) {}

  clearVoice() {
    this.legacyVoice = false
    delete this.member.voice
    delete this.member.listening
  }
}

export class RaceRoom {
  private seats: Seat[] = []
  private host?: Seat
  private setup = defaultSetup
  private setupVersion = 1
  private phase: Room['phase'] = 'waiting'
  private raceId?: string
  private loadingDeadline = Infinity
  private heat?: Heat
  private returnAt?: number
  private nextPingUpdate: number
  private voiceNoticeDue = 0

  constructor(
    readonly code: string,
    now: number
  ) {
    this.nextPingUpdate = now + 2000
  }

  get empty() {
    return !this.seats.some(s => s.token)
  }

  get loading() {
    return this.phase === 'loading'
  }

  get activeSetup() {
    return this.heat && this.setup
  }

  find(token: string) {
    return this.seats.find(s => s.token === token)
  }

  // Include reserved offline seats until removal. Drivers who left during
  // a race also stay in the standings until the return to the room.
  private commonCars(joining?: ClientVersion) {
    return carIds.filter(
      car => (!joining || joining.cars.includes(car)) && this.seats.every(s => s.version.cars.includes(car))
    )
  }

  private get hasAurora() {
    return this.seats.every(s => s.aurora)
  }

  private get hasDanger() {
    return this.seats.every(s => s.danger)
  }

  private get hasRift() {
    return this.seats.every(s => s.rift)
  }

  add(action: Extract<Action, { type: 'create' | 'join' }>, version: ClientVersion): Seat | RoomError {
    const { name, car, paintJob, aurora, danger, rift } = action
    if (this.phase !== 'waiting') return 'started'
    if (this.seats.length === 5) return 'full'
    if (this.seats.some(s => s.version.family !== version.family)) return 'incompatible'
    if (!isSetup(this.setup, !!aurora, !!danger, !!rift)) return 'incompatible'
    const availableCars = this.commonCars(version)
    if (!availableCars.length) return 'incompatible'
    if (!availableCars.includes(car) || this.seats.some(s => !availableCars.includes(s.member.car)))
      return { code: 'incompatible', availableCars }
    const seat = [1, 2, 3, 4, 5].find(n => !this.seats.some(s => s.member.seat === n))!
    const entry = new Seat(
      this,
      {
        name: name.trim(),
        car,
        paintJob,
        seat,
        playerId: crypto.randomUUID(),
        ready: false,
        loaded: false,
        online: true,
        ping: 0,
      },
      version,
      aurora,
      danger,
      rift
    )
    // A new driver may narrow the shared catalog. Never forward a stale
    // suggestion to a legacy client, including after host migration.
    for (const s of this.seats) {
      const pick = s.member.preference
      if (pick && !isSetup(pick, !!aurora, !!danger, !!rift)) delete s.member.preference
    }
    this.seats.push(entry)
    return entry
  }

  bind(seat: Seat, peer: Peer, requestId: string) {
    if (seat.peer) {
      seat.peer.revoke()
      this.heat?.release(seat.member.playerId, false)
    }
    seat.token = crypto.randomUUID()
    seat.peer = peer
    // The previous connection's consent never transfers with its seat.
    seat.clearVoice()
    seat.expires = Infinity
    seat.member.online = true
    this.promote()
    this.publish(seat, requestId, true)
    this.heat?.snapshots(this.sendSnapshot, seat.member.playerId)
  }

  private promote() {
    if (this.host?.token) return
    this.host = this.seats.find(s => s.peer)
    if (this.host) delete this.host.member.preference
  }

  leave(seat: Seat, now: number, voluntary: boolean) {
    seat.peer = undefined
    seat.member.online = false
    seat.clearVoice()
    seat.expires = voluntary ? now : now + 15_000
    const cancelled = this.phase === 'loading' || this.phase === 'countdown'
    if (cancelled) this.wait()
    if (voluntary) this.expire(seat, now)
    else this.heat?.release(seat.member.playerId, false)
    this.publish(undefined, undefined, false, cancelled ? [seat.member.name] : undefined)
  }

  private expire(seat: Seat, now: number) {
    seat.token = ''
    seat.expires = Infinity
    delete seat.member.preference
    // Preserve the starting grid in the results even if a driver leaves.
    if (this.heat) {
      this.heat.release(seat.member.playerId, true)
      if (this.phase === 'racing' && this.heat.done) this.finish(now)
    } else this.seats = this.seats.filter(s => s !== seat)
    this.promote()
  }

  private wait() {
    this.phase = 'waiting'
    this.heat = undefined
    this.raceId = undefined
    this.returnAt = undefined
    this.seats = this.seats.filter(s => s.token)
    for (const s of this.seats) s.member.ready = s.member.loaded = false
  }

  private finish(now: number) {
    this.phase = 'results'
    this.returnAt = now + 30_000
  }

  reply(seat: Seat, requestId?: string, grant = false, cancelled?: string[]) {
    if (!seat.peer || !this.host) return
    const availableCars = this.commonCars()
    const members = this.seats.map(s => {
      const member = { ...s.member }
      if (seat !== this.host && seat !== s) delete member.preference
      // The first voice client checks this single flag for both potential
      // listeners and incoming speakers. Only adapt that client's roster.
      if (seat.legacyVoice && seat !== s && member.listening) member.voice = true
      return member
    })
    seat.peer.send({
      type: 'room',
      room: {
        code: this.code,
        hostId: this.host.member.playerId,
        setup: this.setup,
        setupVersion: this.setupVersion,
        phase: this.phase,
        members,
        availableCars: availableCars.length < carIds.length ? availableCars : undefined,
        aurora: this.hasAurora ? true : undefined,
        danger: this.hasDanger ? true : undefined,
        rift: this.hasRift ? true : undefined,
        raceId: this.raceId,
        greenAt: this.heat?.greenAt,
        returnAt: this.returnAt,
        standings: this.phase === 'results' || this.phase === 'racing' ? this.heat?.standings() : undefined,
        cancelled,
      },
      playerId: seat.member.playerId,
      token: grant ? seat.token : undefined,
      requestId,
    })
  }

  private publish(sender?: Seat, requestId?: string, grant = false, cancelled?: string[]) {
    for (const seat of this.seats)
      this.reply(seat, seat === sender ? requestId : undefined, seat === sender && grant, cancelled)
  }

  setVoice(seat: Seat, enabled: boolean, listening: boolean | undefined, now: number) {
    const { member } = seat
    const legacy = enabled && listening === undefined
    listening ??= enabled
    if (!!member.voice === enabled && !!member.listening === listening && seat.legacyVoice === legacy) return
    seat.legacyVoice = legacy
    // A speaker change never starts a new outgoing microphone stream.
    if (enabled && !member.voice) seat.voiceSeq = -1
    if (enabled) member.voice = true
    else delete member.voice
    if (listening) member.listening = true
    else delete member.listening
    // Apply privacy changes immediately. Coalesce excessive toggles into the
    // next roster update instead of sending a full room per message.
    if (this.voiceNoticeDue > now + 1000) this.nextPingUpdate = Math.min(this.nextPingUpdate, now + 100)
    else {
      this.voiceNoticeDue = Math.max(now, this.voiceNoticeDue) + 100
      this.publish()
    }
  }

  relayVoice(seat: Seat, frame: VoiceFrame, now: number) {
    if (!seat.member.voice || frame.seq <= seat.voiceSeq) return
    seat.voiceSeq = frame.seq
    // Allow four frames of jitter, then drop excess audio. Toggling voice
    // resets sequence numbers but cannot replenish this seat's bandwidth.
    if (seat.voiceDue > now + 120) return
    seat.voiceDue = Math.max(now, seat.voiceDue) + 40
    const message = { ...frame, playerId: seat.member.playerId, now }
    for (const listener of this.seats)
      if (listener !== seat && listener.member.listening) listener.peer?.send(message)
  }

  input(seat: Seat, id: string, commands: Command[]): ErrorCode | undefined {
    if (!this.heat || this.heat.id !== id) return 'stale'
    if (this.phase === 'results') return 'phase'
    return this.heat.input(seat.member.playerId, commands)
  }

  handle(seat: Seat, action: Action, requestId: string, now: number): RoomError | undefined {
    const me = seat.member
    if ('setupVersion' in action && action.setupVersion !== this.setupVersion) return 'stale'
    if ('raceId' in action && action.raceId !== this.raceId) return 'stale'
    if (action.type === 'loaded') {
      if (this.phase !== 'loading') return 'phase'
      me.loaded = true
      if (this.seats.every(s => s.member.loaded)) {
        this.phase = 'countdown'
        this.heat = new Heat(
          action.raceId,
          now + 3000,
          this.setup,
          this.seats.map(s => s.member)
        )
      }
    } else if (action.type === 'return') {
      if (seat !== this.host) return 'forbidden'
      if (this.phase !== 'results') return 'phase'
      this.wait()
    } else {
      if (this.phase !== 'waiting') return 'phase'
      if ('setup' in action && action.setup && !isSetup(action.setup, this.hasAurora, this.hasDanger, this.hasRift))
        return 'incompatible'
      switch (action.type) {
        case 'setSetup': {
          if (seat !== this.host) return 'forbidden'
          if (!sameSetup(this.setup, action.setup)) {
            this.setup = action.setup
            this.setupVersion++
            for (const s of this.seats) s.member.ready = false
          }
          break
        }
        case 'setPreference':
          if (seat === this.host || !this.host) return 'forbidden'
          me.preference = action.setup
          this.reply(this.host)
          this.reply(seat, requestId)
          return
        case 'selectCar': {
          const availableCars = this.commonCars()
          if (!availableCars.includes(action.car)) return { code: 'incompatible', availableCars }
          if (me.car !== action.car) me.ready = false
          me.car = action.car
          me.paintJob = action.paintJob
          break
        }
        case 'ready':
          me.ready = action.ready
          break
        case 'start':
          if (seat !== this.host) return 'forbidden'
          if (this.seats.length < 2 || !this.seats.every(s => s.peer && s.member.ready)) return 'notReady'
          this.phase = 'loading'
          this.raceId = crypto.randomUUID()
          this.loadingDeadline = now + loadingTimeout(this.setup)
          break
        default:
          return 'phase'
      }
    }
    this.publish(seat, requestId)
  }

  private sendSnapshot = (id: string, message: ServerMessage) => {
    this.seats.find(s => s.member.playerId === id)?.peer?.send(message)
  }

  advance(now: number) {
    let changed = false
    let cancelled: string[] | undefined
    if (now >= this.loadingDeadline && this.phase === 'loading') {
      cancelled = this.seats.filter(s => !s.member.loaded).map(s => s.member.name)
      this.wait()
      changed = true
    }
    if (this.heat && this.phase === 'countdown' && now >= this.heat.greenAt) {
      this.phase = 'racing'
      for (const s of this.seats) delete s.member.preference
      changed = true
    }
    // Run coasting cars only up to their seat deadline, even after a long stall.
    for (const s of this.seats.filter(s => now >= s.expires).sort((a, b) => a.expires - b.expires)) {
      this.heat?.advance(s.expires)
      this.expire(s, s.expires)
      changed = true
    }
    if (this.heat && this.phase !== 'results') {
      const update = this.heat.advance(now)
      if (update.snapshot || update.changed) this.heat.snapshots(this.sendSnapshot)
      if (this.heat.done) this.finish(now)
      if (update.changed) changed = true
    }
    if (this.returnAt !== undefined && now >= this.returnAt) {
      this.wait()
      changed = true
    }
    if (changed || now >= this.nextPingUpdate) {
      this.nextPingUpdate = now + 2000
      this.publish(undefined, undefined, false, cancelled)
    }
  }
}
