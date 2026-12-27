import { cars, courses, coursesFor, glows, paints, type PaintJob } from '../game/catalog'
import type { Input } from '../game/vehicle'
import { type Pose, type SimulationState, isPose, isSimulationState, raceLimits } from './simulation'

export const PROTOCOL = 1
// Bump when vehicle tuning, track sampling, dream layout or integration changes.
export const RULES = '1.2.4-online.1'
export const courseIds = courses.map(course => course.id)
export const carIds = cars.map(car => car.code)
export type CarId = (typeof carIds)[number]
type CarSelection = { car: CarId; paintJob?: PaintJob }
// Optional modes require an explicit capability even among clients sharing
// the same circuit physics. Aurora can be chosen by any rift seed.
type RaceSupport = { aurora?: true; danger?: true; rift?: true }
export type Setup = {
  courseId: (typeof courseIds)[number]
  mode: 'race' | 'dream' | 'rift'
  laps: 1 | 2 | 3
  danger?: true
}
// Rift races prepare the destination scenes before the countdown.
export const loadingTimeout = (setup: Setup) => (setup.mode === 'rift' ? 90_000 : 45_000)
export function sameSetup(a: Setup, b: Setup) {
  return a.courseId === b.courseId && a.mode === b.mode && a.laps === b.laps && a.danger === b.danger
}
export const defaultSetup: Setup = { courseId: 'night', mode: 'race', laps: 2 }
export type VoiceFrame = { type: 'voice'; seq: number; data: string }
export type RelayedVoice = VoiceFrame & { playerId: string; now: number }
export type Member = CarSelection & {
  playerId: string
  name: string
  seat: number
  online: boolean
  ready: boolean
  ping: number
  loaded: boolean
  preference?: Setup | null
  voice?: true
  listening?: true
}
export type Command = { seq: number; step: number; input: Input; assist: number; reset?: boolean }
export type Frame = {
  type: 'snapshot'
  raceId: string
  step: number
  ack: number
  cars: (Pose & { playerId: string; rank: number; dnf: boolean })[]
  self: SimulationState
}
export type Standing = {
  playerId: string
  name: string
  seat: number
  car: CarId
  rank: number
  dnf: boolean
  total: number
  lapTimes: number[]
  rescues: number
}
export type Room = RaceSupport & {
  code: string
  hostId: string
  setup: Setup
  setupVersion: number
  members: Member[]
  /** All seats must support each selectable car. Omitted for an unrestricted room. */
  availableCars?: CarId[]
  phase: 'waiting' | 'loading' | 'countdown' | 'racing' | 'results'
  raceId?: string
  greenAt?: number
  returnAt?: number
  standings?: Standing[]
  cancelled?: string[]
}
export type Action =
  | (RaceSupport & CarSelection & { type: 'create'; name: string })
  | (RaceSupport & CarSelection & { type: 'join'; code: string; name: string })
  | (RaceSupport & { type: 'resume'; token: string })
  | { type: 'leave' }
  | { type: 'setPreference'; setup: Setup | null }
  | { type: 'setSetup'; setup: Setup; setupVersion: number }
  | (CarSelection & { type: 'selectCar' })
  | { type: 'ready'; ready: boolean; setupVersion: number }
  | { type: 'start'; setupVersion: number }
  | { type: 'loaded'; raceId: string }
  | { type: 'return'; raceId: string }
export type ClientMessage =
  | { type: 'hello'; protocol: number; rules: string }
  | { type: 'ping'; sent: number; ping: number }
  | { type: 'voiceState'; enabled: boolean; listening?: boolean }
  | VoiceFrame
  | (Action & { requestId: string })
  | { type: 'input' | 'reset'; raceId: string; commands: Command[] }
export type ErrorCode =
  | 'invalid'
  | 'incompatible'
  | 'notFound'
  | 'full'
  | 'started'
  | 'expired'
  | 'forbidden'
  | 'stale'
  | 'notReady'
  | 'rate'
  | 'phase'
  | 'busy'
export type ServerMessage =
  | (RaceSupport & {
      type: 'hello'
      protocol: number
      rules: string
      name: string
      now: number
      garage?: true
      voice?: true
      voiceListen?: true
    })
  | { type: 'pong'; sent: number; now: number }
  | RelayedVoice
  | { type: 'room'; room: Room; playerId: string; token?: string; requestId?: string }
  | { type: 'left'; requestId: string }
  | { type: 'error'; code: ErrorCode; requestId?: string; availableCars?: CarId[] }
  | Frame

const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value)
const only = (o: Record<string, unknown>, keys: string) => Object.keys(o).every(k => keys.split(' ').includes(k))
const bool = (v: unknown) => typeof v === 'boolean'
const number = (v: unknown, lo = 0, hi = Number.MAX_SAFE_INTEGER): v is number =>
  typeof v === 'number' && v >= lo && v <= hi
const int = (v: unknown, lo = 0, hi = Number.MAX_SAFE_INTEGER) => number(v, lo, hi) && Number.isInteger(v)
const id = (v: unknown) => typeof v === 'string' && /^[\w-]{1,128}$/.test(v)
// One self-contained 40 ms IMA ADPCM block (324 bytes), unpadded Base64.
const voiceFrame = (m: Record<string, unknown>) =>
  int(m.seq) && typeof m.data === 'string' && /^[A-Za-z0-9+/]{432}$/.test(m.data)
const code = (v: unknown) => typeof v === 'string' && /^\d{6}$/.test(v)
const name = (v: unknown, size = 24) =>
  typeof v === 'string' && v.length <= size && !!v.trim() && !/[\p{Cc}\p{Cs}\u202a-\u202e\u2066-\u2069]/u.test(v)
const car = (v: unknown) => carIds.some(c => v === c)
const carList = (v: unknown): v is CarId[] =>
  Array.isArray(v) && v.length > 0 && v.length <= carIds.length && v.every(car) && new Set(v).size === v.length
function validPaintJob(job: unknown) {
  if (job === undefined) return true
  return (
    record(job) &&
    only(job, 'paint glow decals wheels') &&
    int(job.paint, 0, paints.length - 1) &&
    int(job.glow, 0, glows.length - 1) &&
    int(job.decals, 0, 2) &&
    int(job.wheels, 0, 3)
  )
}
function validRaceSupport(v: Record<string, unknown>) {
  return (
    (v.aurora === undefined || v.aurora === true) &&
    (v.danger === undefined || (v.aurora === true && v.danger === true)) &&
    (v.rift === undefined || (v.aurora === true && v.rift === true))
  )
}
export function isSetup(v: unknown, aurora = true, danger = aurora, rift = aurora): v is Setup {
  if (!record(v) || !only(v, 'mode courseId laps danger')) return false
  // Keep one canonical placeholder in the shared wire shape. The race UUID
  // alone chooses the grid and destinations, not the host or a suggestion.
  if (v.mode === 'rift')
    return aurora && rift && v.courseId === defaultSetup.courseId && v.danger === undefined && int(v.laps, 1, 3)
  if (v.mode !== 'race' && v.mode !== 'dream') return false
  return (
    (aurora || v.courseId !== 'aurora') &&
    (v.danger === undefined || (danger && v.danger === true && v.mode === 'race' && v.courseId === 'aurora')) &&
    (v.mode === 'dream' ? v.laps === 3 : int(v.laps, 1, 3)) &&
    coursesFor(v.mode).some(c => v.courseId === c.id)
  )
}
function validCommand(v: unknown, reset: boolean, ticks: number) {
  if (
    !record(v) ||
    !only(v, 'input seq step assist reset') ||
    !int(v.seq, 1) ||
    !int(v.step, -360, ticks + 60) ||
    !int(v.assist, 0, 2) ||
    (reset ? v.reset !== true : v.reset !== undefined && v.reset !== false)
  )
    return false
  const i = v.input
  return (
    record(i) &&
    only(i, 'gas manualGas brake handbrake steer steerRate nitro') &&
    number(i.gas, 0, 1) &&
    number(i.brake, 0, 1) &&
    number(i.steer, -1, 1) &&
    (i.steerRate === undefined || number(i.steerRate, 0.6, 1.4)) &&
    (i.manualGas === undefined || bool(i.manualGas)) &&
    bool(i.handbrake) &&
    bool(i.nitro)
  )
}
function validClient(m: unknown, setup?: Setup): m is ClientMessage {
  if (!record(m)) return false
  if (m.type === 'hello') return only(m, 'type protocol rules') && int(m.protocol) && name(m.rules, 64)
  if (m.type === 'ping') return only(m, 'type sent ping') && number(m.sent) && number(m.ping, 0, 60000)
  if (m.type === 'voiceState')
    return only(m, 'type enabled listening') && bool(m.enabled) && (m.listening === undefined || bool(m.listening))
  if (m.type === 'voice') return only(m, 'type seq data') && voiceFrame(m)
  if (m.type === 'input' || m.type === 'reset') {
    const reset = m.type === 'reset'
    const { ticks } = raceLimits(setup)
    return (
      only(m, 'type commands raceId') &&
      id(m.raceId) &&
      Array.isArray(m.commands) &&
      m.commands.length >= 1 &&
      m.commands.length <= (reset ? 1 : 8) &&
      m.commands.every(c => validCommand(c, reset, ticks))
    )
  }
  if (!id(m.requestId)) return false
  const fields = (rest = '') => only(m, 'type requestId ' + rest)
  if (!validRaceSupport(m) || !validPaintJob(m.paintJob)) return false
  switch (m.type) {
    case 'create':
      return fields('name car paintJob aurora danger rift') && name(m.name) && car(m.car)
    case 'join':
      return fields('name car paintJob code aurora danger rift') && name(m.name) && car(m.car) && code(m.code)
    case 'resume':
      return fields('token aurora danger rift') && id(m.token)
    case 'leave':
      return fields()
    case 'setPreference':
      return fields('setup') && (m.setup === null || isSetup(m.setup))
    case 'setSetup':
      return fields('setup setupVersion') && int(m.setupVersion) && isSetup(m.setup)
    case 'selectCar':
      return fields('car paintJob') && car(m.car)
    case 'ready':
      return fields('ready setupVersion') && int(m.setupVersion) && bool(m.ready)
    case 'start':
      return fields('setupVersion') && int(m.setupVersion)
    case 'loaded':
    case 'return':
      return fields('raceId') && id(m.raceId)
    default:
      return false
  }
}

function driver(v: unknown) {
  return record(v) && id(v.playerId) && int(v.seat, 1, 5) && name(v.name) && car(v.car)
}
function validRoom(r: unknown, playerId: unknown) {
  if (
    !record(r) ||
    !code(r.code) ||
    !id(r.hostId) ||
    !validRaceSupport(r) ||
    !isSetup(r.setup, !!r.aurora, !!r.danger, !!r.rift) ||
    !int(r.setupVersion) ||
    !Array.isArray(r.members) ||
    r.members.length < 1 ||
    r.members.length > 5 ||
    !r.members.every(
      m =>
        driver(m) &&
        validPaintJob(m.paintJob) &&
        bool(m.ready) &&
        bool(m.online) &&
        (m.voice === undefined || (m.online && m.voice === true)) &&
        (m.listening === undefined || (m.online && m.listening === true)) &&
        bool(m.loaded) &&
        number(m.ping, 0, 60000) &&
        (m.preference == null || isSetup(m.preference, !!r.aurora, !!r.danger, !!r.rift))
    )
  )
    return false
  const availableCars = r.availableCars
  if (
    availableCars !== undefined &&
    (!carList(availableCars) || r.members.some(m => !availableCars.includes(m.car)))
  )
    return false
  if (
    new Set(r.members.map(m => m.playerId)).size !== r.members.length ||
    new Set(r.members.map(m => m.seat)).size !== r.members.length ||
    !r.members.some(m => m.playerId === playerId)
  )
    return false
  if (
    r.cancelled !== undefined &&
    (!Array.isArray(r.cancelled) || r.cancelled.length > 5 || !r.cancelled.every(n => name(n)))
  )
    return false
  if (r.standings !== undefined) {
    // The finish camera and the podium must refer to the same starting grid,
    // including disconnected drivers whose rows remain until the rematch.
    const grid = new Map(r.members.map(m => [m.playerId, m]))
    const maxTime = raceLimits(r.setup).seconds + 1
    if (!Array.isArray(r.standings) || r.standings.length !== grid.size) return false
    for (const s of r.standings) {
      if (!driver(s)) return false
      const member = grid.get(s.playerId)
      if (!member || s.seat !== member.seat || s.car !== member.car) return false
      if (
        !int(s.rank, 1, r.members.length) ||
        !bool(s.dnf) ||
        !number(s.total, 0, maxTime) ||
        (r.phase === 'results' && !s.total && !s.dnf) ||
        !Array.isArray(s.lapTimes) ||
        s.lapTimes.length > r.setup.laps ||
        !s.lapTimes.every((n: unknown) => number(n, 0, maxTime)) ||
        !int(s.rescues)
      )
        return false
      grid.delete(s.playerId)
    }
  }
  if (r.phase === 'waiting') return true
  if (!id(r.raceId)) return false
  if (r.phase === 'results') return !!r.standings && number(r.returnAt)
  return r.phase === 'loading' || ((r.phase === 'countdown' || r.phase === 'racing') && number(r.greenAt))
}
function validServer(m: unknown, setup?: Setup): m is ServerMessage {
  if (!record(m) || (m.requestId !== undefined && !id(m.requestId))) return false
  switch (m.type) {
    case 'hello':
      return (
        int(m.protocol) &&
        name(m.rules, 64) &&
        number(m.now) &&
        name(m.name, 96) &&
        validRaceSupport(m) &&
        (m.voice === undefined || m.voice === true) &&
        (m.voiceListen === undefined || (m.voice === true && m.voiceListen === true)) &&
        (m.garage === undefined || m.garage === true)
      )
    case 'pong':
      return number(m.now) && number(m.sent)
    case 'voice':
      return only(m, 'type seq data playerId now') && voiceFrame(m) && id(m.playerId) && number(m.now)
    case 'error':
      if (m.availableCars !== undefined && (m.code !== 'incompatible' || !carList(m.availableCars))) return false
      return [
        'invalid',
        'incompatible',
        'notFound',
        'full',
        'started',
        'expired',
        'forbidden',
        'stale',
        'notReady',
        'rate',
        'phase',
        'busy',
      ].some(c => c === m.code)
    case 'room':
      return id(m.playerId) && (m.token === undefined || id(m.token)) && validRoom(m.room, m.playerId)
    case 'left':
      return id(m.requestId)
    case 'snapshot': {
      const limit = raceLimits(setup)
      return (
        id(m.raceId) &&
        int(m.step, -360, limit.ticks + 60) &&
        int(m.ack) &&
        Array.isArray(m.cars) &&
        m.cars.length >= 1 &&
        m.cars.length <= 5 &&
        m.cars.every(p => record(p) && id(p.playerId) && bool(p.dnf) && int(p.rank, 0, 5) && isPose(p, limit)) &&
        isSimulationState(m.self, limit)
      )
    }
    default:
      return false
  }
}
function parse<T>(raw: string, limit: number, valid: (value: unknown, setup?: Setup) => value is T, setup?: Setup) {
  if (typeof raw !== 'string' || raw.length > limit) return
  try {
    const value: unknown = JSON.parse(raw)
    if (valid(value, setup)) return value
  } catch {
    /* A malformed peer never reaches the simulation. */
  }
}
export const parseClient = (raw: string, setup?: Setup) => parse(raw, 4096, validClient, setup)
export const parseServer = (raw: string, setup?: Setup) => parse(raw, 65536, validServer, setup)

type Announcement = { port: number; protocol: number; rules: string; pin: string; proof: string }
export const parseAnnouncement = (raw: string) =>
  parse(
    raw,
    1024,
    (m): m is Announcement =>
      record(m) &&
      only(m, 'port protocol rules pin proof') &&
      int(m.protocol) &&
      name(m.rules, 64) &&
      int(m.port, 1, 65535) &&
      typeof m.pin === 'string' &&
      /^[0-9A-F]{64}$/.test(m.pin) &&
      typeof m.proof === 'string' &&
      /^[0-9a-f]{64}$/.test(m.proof)
  )
