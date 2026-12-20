import { PROTOCOL, RULES, parseClient, type Action, type ErrorCode, type ServerMessage } from '../src/net/protocol'
import { RaceRoom, type Peer, type Seat } from './room'

export function randomRoomCode() {
  // Draw 20 random bits and reject the excess values to keep all six-digit codes equally likely.
  const sample = new Uint32Array(1)
  let value: number
  do {
    value = crypto.getRandomValues(sample)[0] >>> 12
  } while (value >= 1_000_000)
  return String(value).padStart(6, '0')
}

interface Quota {
  until: number
  opens: number
  creates: number
  joins: number
}

// One lobby can serve several transports. Its clock is shared by the ping
// exchange, all games and all seat deadlines, and can be driven by tests.
export class Lobby {
  private readonly rooms = new Map<string, RaceRoom>()
  private readonly quotas = new Map<string, Quota>()
  private readonly peers = new Set<Connection>()
  private nextCleanup = 0
  private created = false

  constructor(
    readonly name: string,
    readonly clock = () => performance.now(),
    private readonly hosted?: { owner: string; code: string }
  ) {}

  quota(address: string, now: number) {
    let quota = this.quotas.get(address)
    if (!quota || quota.until <= now) {
      quota = { until: now + 60_000, opens: 0, creates: 0, joins: 0 }
      this.quotas.set(address, quota)
    }
    return quota
  }

  connect(address: string, send: (m: ServerMessage) => void, close: () => void) {
    const now = this.clock()
    if (this.peers.size >= 256 || ++this.quota(address, now).opens > 60) return
    const peer = new Connection(this, address, send, close, () => this.peers.delete(peer))
    this.peers.add(peer)
    return peer
  }

  enter(
    action: Extract<Action, { type: 'create' | 'join' | 'resume' }>,
    address: string,
    now: number
  ): Seat | ErrorCode {
    const quota = this.quota(address, now)
    if (action.type === 'create') {
      if (this.hosted && (this.created || address !== this.hosted.owner)) return 'forbidden'
      if (++quota.creates > 12) return 'rate'
      if (this.rooms.size >= 64) return 'busy'
      let code = this.hosted?.code ?? randomRoomCode()
      while (this.rooms.has(code)) code = randomRoomCode()
      const room = new RaceRoom(code, now)
      this.created = true
      this.rooms.set(code, room)
      return room.add(action.name, action.car)
    }
    if (++quota.joins > 30) return 'rate'
    if (action.type === 'join') {
      const room = this.rooms.get(action.code)
      room?.advance(now)
      if (!room || room.empty) return 'notFound'
      return room.add(action.name, action.car)
    }
    for (const room of this.rooms.values()) {
      const seat = room.find(action.token)
      if (!seat) continue
      room.advance(now)
      if (seat.token === action.token) return seat
    }
    return 'expired'
  }

  tick() {
    const now = this.clock()
    for (const peer of this.peers) peer.checkTimeout(now)
    for (const [code, room] of this.rooms) {
      room.advance(now)
      if (room.empty) this.rooms.delete(code)
    }
    if (now >= this.nextCleanup) {
      for (const [ip, quota] of this.quotas) if (now >= quota.until) this.quotas.delete(ip)
      this.nextCleanup = now + 60_000
    }
  }
}

class Connection implements Peer {
  private seat?: Seat
  private ping = 0
  private compatible = false
  private closed = false
  private windowEnd = 0
  private messages = 0
  private actions = 0
  private readonly recent = new Map<string, { type: Action['type']; error?: ErrorCode; playerId?: string }>()
  private timeout: number

  constructor(
    private readonly lobby: Lobby,
    private readonly address: string,
    readonly send: (m: ServerMessage) => void,
    private readonly close: () => void,
    private readonly remove: () => void
  ) {
    this.timeout = lobby.clock() + 5000
  }

  checkTimeout(now: number) {
    // Compiling a track can block a mobile WebView's JS thread. During
    // loading the room's 45 s deadline owns liveness. Socket closes still
    // cancel the start immediately.
    if (this.seat?.room.loading) this.timeout = now + 10_000
    else if (now >= this.timeout) this.disconnect(true)
  }

  revoke() {
    this.seat = undefined
    this.disconnect(true)
  }

  disconnect(terminate = false) {
    if (this.closed) return
    this.closed = true
    this.remove()
    if (this.seat) {
      const now = this.lobby.clock()
      this.seat.room.advance(now)
      this.seat.room.leave(this.seat, now, false)
      this.seat = undefined
    }
    if (terminate) this.close()
  }

  private error(code: ErrorCode, requestId?: string) {
    if (code === 'stale' && requestId && this.seat) this.seat.room.reply(this.seat)
    this.send({ type: 'error', code, requestId })
  }

  receive(raw: string) {
    if (this.closed) return
    const now = this.lobby.clock()
    if (now >= this.windowEnd) {
      this.messages = this.actions = 0
      this.windowEnd = now + 1000
    }
    if (++this.messages > 120) return this.disconnect(true)
    const msg = parseClient(raw)
    if (!msg) return this.error('invalid')
    if (msg.type === 'hello') {
      if (msg.protocol !== PROTOCOL || msg.rules !== RULES) return this.error('incompatible')
      this.compatible = true
      this.timeout = now + 10_000
      return this.send({ type: 'hello', protocol: PROTOCOL, rules: RULES, name: this.lobby.name, now })
    }
    if (!this.compatible) return this.error('incompatible')
    this.timeout = now + 10_000
    if (msg.type === 'ping') {
      this.ping = Math.round(msg.ping)
      if (this.seat) this.seat.member.ping = this.ping
      return this.send({ type: 'pong', sent: msg.sent, now })
    }
    this.seat?.room.advance(now)
    if (!('requestId' in msg)) {
      if (!this.seat) return this.error('phase')
      const error = this.seat.room.input(this.seat, msg.raceId, msg.commands)
      if (error) this.error(error)
      return
    }
    const { requestId } = msg
    if (++this.actions > 24) return this.error('rate', requestId)
    const seen = this.recent.get(requestId)
    if (seen) {
      if (msg.type !== seen.type || this.seat?.member.playerId !== seen.playerId)
        return this.error('stale', requestId)
      if (seen.error) return this.error(seen.error, requestId)
      if (this.seat) this.seat.room.reply(this.seat, requestId)
      else this.send({ type: 'left', requestId })
      return
    }
    const error = this.handle(msg, requestId, now)
    this.recent.set(requestId, { type: msg.type, error, playerId: this.seat?.member.playerId })
    if (this.recent.size > 256) this.recent.delete(this.recent.keys().next().value!)
    if (error) this.error(error, requestId)
  }

  private handle(msg: Action, requestId: string, now: number): ErrorCode | undefined {
    if (msg.type === 'join' || msg.type === 'create' || msg.type === 'resume') {
      if (this.seat) return 'phase'
      const result = this.lobby.enter(msg, this.address, now)
      if (typeof result === 'string') return result
      this.seat = result
      result.member.ping = this.ping
      result.room.bind(result, this, requestId)
      return
    }
    const seat = this.seat
    if (!seat) return 'phase'
    if (msg.type === 'leave') {
      seat.room.leave(seat, now, true)
      this.seat = undefined
      this.send({ type: 'left', requestId })
      return
    }
    return seat.room.handle(seat, msg, requestId, now)
  }
}
