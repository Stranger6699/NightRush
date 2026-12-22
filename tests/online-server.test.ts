import assert from 'node:assert/strict'
import test from 'node:test'
import { Lobby } from '../server/lobby'
import { supportedVersions, versionsForEngine } from '../server/versions'
import { glows, paints } from '../src/game/catalog'
import { riftGatesPerLap } from '../src/game/rift'
import { idleInput } from '../src/game/vehicle'
import {
  PROTOCOL,
  RULES,
  carIds,
  courseIds,
  defaultSetup,
  isSetup,
  parseClient,
  parseServer,
  type Action,
  type CarId,
  type ErrorCode,
  type Frame,
  type Room,
  type ServerMessage,
  type Setup,
} from '../src/net/protocol'
import { raceLimits, raceSeed, Simulation } from '../src/net/simulation'
import { dreamDriver, testDriver } from './driver'

const hello = { type: 'hello', protocol: PROTOCOL, rules: RULES }
const three = '1.2.2-online.1'
const six = '1.2.2-online.2'
const classic = ['R7', 'VX', 'GT']
const expanded = [...classic, 'RS', 'S9', 'LM']
const gas = { ...idleInput(), gas: 1, manualGas: true }
const dream = { courseId: 'sunset', mode: 'dream', laps: 3 } as const

class Pilot {
  room!: Room
  frame?: Frame
  id = ''
  token = ''
  closed = false
  last?: ServerMessage
  errors: ErrorCode[] = []
  private counter = 0
  readonly link

  constructor(
    lobby: Lobby,
    readonly car: CarId = 'R7',
    readonly rules: string | false = RULES,
    readonly aurora = rules === RULES,
    readonly danger = aurora,
    readonly rift = danger
  ) {
    this.link = lobby.connect(
      'local',
      m => this.receive(m),
      () => {
        this.closed = true
      }
    )!
    if (rules) {
      this.send({ ...hello, rules })
      assert.ok(this.last?.type === 'hello')
      assert.equal(this.last.rules, rules)
    }
  }

  private receive(m: ServerMessage) {
    // Always exercise the wire format on transitions, and sample one full
    // recovery state per second on long runs.
    if (m.type !== 'snapshot' || !this.frame || m.step % 120 === 0) {
      const parsed = parseServer(JSON.stringify(m), this.room?.setup)
      assert.ok(parsed, JSON.stringify(m))
      m = parsed
    }
    if (m.type !== 'snapshot') this.last = m
    if (m.type === 'room') {
      this.room = m.room
      this.id = m.playerId
      if (m.token) this.token = m.token
    }
    if (m.type === 'snapshot') this.frame = m
    if (m.type === 'error') this.errors.push(m.code)
  }

  send(message: unknown) {
    this.link.receive(JSON.stringify(message))
  }

  act(action: Action, expected?: ErrorCode, requestId = 'p' + ++this.counter) {
    if (this.aurora && (action.type === 'create' || action.type === 'join' || action.type === 'resume'))
      action = { ...action, aurora: true, danger: this.danger || undefined, rift: this.rift || undefined }
    this.send({ ...action, requestId })
    const last = this.last!
    assert.ok('requestId' in last && last.requestId === requestId)
    if (expected) assert.ok(last.type === 'error' && last.code === expected, JSON.stringify(last))
    else assert.ok(last.type === 'room' || last.type === 'left', JSON.stringify(last))
  }

  ready() {
    this.act({ type: 'ready', ready: true, setupVersion: this.room.setupVersion })
  }

  ping() {
    this.send({ type: 'ping', sent: 0, ping: 50 })
  }
}

class Session {
  now = 0
  readonly lobby = new Lobby('Test', () => this.now)
  readonly pilots: Pilot[] = []

  constructor(count = 2, rules: string[] = []) {
    for (let i = 0; i < count; i++) {
      const p = new Pilot(this.lobby, i < 2 ? 'R7' : i === 2 ? 'VX' : 'GT', rules[i])
      const name = 'D' + i
      if (!i) p.act({ type: 'create', name, car: p.car })
      else p.act({ type: 'join', code: this.pilots[0].room.code, name, car: p.car })
      this.pilots.push(p)
    }
  }

  start(setup: Setup = defaultSetup, load = true) {
    const [host] = this.pilots
    host.act({ type: 'setSetup', setupVersion: host.room.setupVersion, setup })
    for (const p of this.pilots) p.ready()
    host.act({ type: 'start', setupVersion: host.room.setupVersion })
    const raceId = host.room.raceId!
    if (load) for (const p of this.pilots) p.act({ type: 'loaded', raceId })
    return raceId
  }

  until(at: number) {
    while (this.now < at) {
      this.now = Math.min(this.now + 5000, at)
      for (const p of this.pilots) p.ping()
      this.lobby.tick()
    }
  }
}

test('handshake, room scope, capacity and permissions', () => {
  const s = new Session(1)
  const [host] = s.pilots
  const peer = new Pilot(s.lobby, 'R7', false)
  peer.send({ type: 'create', name: 'driver', car: 'R7', requestId: 'noHello' })
  peer.send({ ...hello, protocol: 0 })
  peer.send({ ...hello, rules: 'old' })
  assert.deepEqual(peer.errors, ['incompatible', 'incompatible', 'incompatible'])
  peer.send(hello)
  const join = { type: 'join', code: host.room.code, name: 'D0', car: 'R7' } as const
  host.ready()
  const start = { type: 'start', setupVersion: 1 } as const
  host.act(start, 'notReady')
  peer.act({ ...join, code: host.room.code === '000000' ? '000001' : '000000' }, 'notFound')
  peer.act(join)
  assert.notEqual(peer.id, host.id)
  assert.notEqual(peer.token, host.token)
  peer.act({ ...start, type: 'setSetup', setup: dream }, 'forbidden')
  peer.send({ type: 'setPreference', setup: dream, playerId: host.id, requestId: 'spoof' })
  peer.send({ type: 'setSetup', setupVersion: 1, setup: { ...dream, laps: 1 }, requestId: 'bad' })
  peer.send({ type: 'setSetup', setupVersion: 1, setup: { ...dream, mode: 'drift' }, requestId: 'bad' })
  peer.send({ type: 'setSetup', setupVersion: 1, setup: { ...dream, courseId: 'no' }, requestId: 'bad' })
  assert.deepEqual(peer.errors.slice(-4), ['invalid', 'invalid', 'invalid', 'invalid'])
  peer.ready()
  peer.act(start, 'forbidden')
  for (let i = 0; i < 3; i++) new Pilot(s.lobby).act(join)
  const other = new Pilot(s.lobby)
  other.act(join, 'full')
  other.act({ type: 'create', name: 'D0', car: 'VX' })
  assert.notEqual(other.room.code, host.room.code)
  assert.equal(host.room.members.length, 5)
  assert.equal(new Set(host.room.members.map(m => m.seat)).size, 5)
  assert.equal(other.room.members.length, 1)
})

test('drivers may share paint and keep their own garage setup through reconnect, results and a rematch', () => {
  const s = new Session(0)
  const host = new Pilot(s.lobby)
  const guest = new Pilot(s.lobby)
  s.pilots.push(host, guest)
  assert.ok(host.last?.type === 'hello' && host.last.garage)
  const paintJob = { paint: paints.length - 1, glow: glows.length - 1, decals: 2, wheels: 3 }
  const other = { ...paintJob, glow: 0, decals: 0, wheels: 0 }
  host.act({ type: 'create', name: 'A', car: 'R7', paintJob })
  guest.act({ type: 'join', name: 'B', code: host.room.code, car: 'R7', paintJob: other })
  for (const p of s.pilots) {
    assert.deepEqual(
      p.room.members.map(m => m.paintJob),
      [paintJob, other]
    )
    p.ready()
  }
  guest.act({ type: 'selectCar', car: 'R7', paintJob })
  assert.ok(host.room.members.every(m => m.ready))
  assert.deepEqual(host.room.members[1].paintJob, paintJob)
  guest.act({ type: 'selectCar', car: 'H1', paintJob: other })
  assert.equal(host.room.members[1].ready, false)
  const raceId = s.start()
  s.until(3100)
  guest.link.disconnect()
  const resumed = (s.pilots[1] = new Pilot(s.lobby))
  resumed.act({ type: 'resume', token: guest.token })
  assert.deepEqual(resumed.room.members[1].paintJob, other)
  resumed.act({ type: 'selectCar', car: 'H1', paintJob }, 'phase')
  s.until(603_100)
  assert.deepEqual(host.room.members[1].paintJob, other)
  host.act({ type: 'return', raceId })
  assert.deepEqual(
    resumed.room.members.map(m => m.paintJob),
    [paintJob, other]
  )
  resumed.act({ type: 'selectCar', car: 'VX' })
  assert.equal(host.room.members[1].paintJob, undefined)
})

test('garage messages reject incomplete, extra and out-of-range paint fields in either direction', () => {
  const [host] = new Session(1).pilots
  const job = { paint: 0, glow: 0, decals: 0, wheels: 0 }
  for (const paintJob of [
    null,
    { paint: 0 },
    { ...job, paint: -1 },
    { ...job, paint: paints.length },
    { ...job, glow: glows.length },
    { ...job, decals: 3 },
    { ...job, wheels: 4 },
    { ...job, wheels: 1.5 },
    { ...job, glow: '0' },
    { ...job, power: 1 },
  ]) {
    for (const action of [
      { type: 'create', name: 'Lin' },
      { type: 'join', name: 'Lin', code: host.room.code },
      { type: 'selectCar' },
    ])
      assert.equal(parseClient(JSON.stringify({ ...action, car: 'R7', requestId: '1', paintJob })), undefined)
    const room = { ...host.room, members: [{ ...host.room.members[0], paintJob }] }
    assert.equal(parseServer(JSON.stringify({ type: 'room', playerId: host.id, room })), undefined)
  }
})

test('an unverified engine or changed catalog serves only its matching client', () => {
  for (const engine of [
    { protocol: PROTOCOL, rules: 'new-rules', cars: carIds },
    { protocol: PROTOCOL + 1, rules: RULES, cars: carIds },
    { protocol: PROTOCOL, rules: RULES, cars: carIds.slice(0, -1) },
    { protocol: PROTOCOL, rules: RULES, cars: carIds.slice().reverse() },
  ]) {
    const versions = versionsForEngine(engine.protocol, engine.rules, engine.cars)
    assert.deepEqual(
      versions.map(({ protocol, rules, cars }) => ({ protocol, rules, cars })),
      [engine]
    )
  }
})

test('a verified engine never offers more cars than it can simulate', () => {
  assert.deepEqual(
    versionsForEngine(1, three, carIds.slice(0, 3)).map(v => v.rules),
    [three]
  )
  assert.deepEqual(
    versionsForEngine(1, six, carIds.slice(0, 6))
      .map(v => v.rules)
      .sort(),
    [three, six]
  )
})

test('only tested protocol and rule pairs negotiate, and a second hello cannot upgrade a connection', () => {
  const s = new Session(0)
  const legacy = new Pilot(s.lobby, 'R7', false)
  const current = supportedVersions.find(v => v.protocol === PROTOCOL && v.rules === RULES)!
  assert.deepEqual(current.cars, carIds)
  for (const bad of [{ protocol: 2, rules: three }, { rules: '1.2.2-online.99' }, { rules: RULES + ' ' }]) {
    legacy.send({ ...hello, ...bad })
    assert.deepEqual(legacy.last, { type: 'error', code: 'incompatible' })
  }
  legacy.send({ ...hello, rules: three })
  legacy.send(hello)
  assert.deepEqual(legacy.last, { type: 'error', code: 'incompatible' })
  legacy.act({ type: 'create', name: 'A', car: 'RS' }, 'incompatible', 'tooNew')
  assert.deepEqual(legacy.last, {
    type: 'error',
    code: 'incompatible',
    requestId: 'tooNew',
    availableCars: classic,
  })
  legacy.act({ type: 'create', name: 'A', car: 'GT' })
  assert.deepEqual(legacy.room.availableCars, classic)
  const join = { type: 'join', code: legacy.room.code, name: 'B', car: 'GT' } as const
  assert.equal(s.lobby.enter(join, { ...current, family: 'other-physics' }, 'other', s.now), 'incompatible')
})

test('mixed rooms use the intersection without changing an existing car or readiness on a rejected action', () => {
  const s = new Session(1)
  const [host] = s.pilots
  const middle = new Pilot(s.lobby, 'LM', six)
  const oldest = new Pilot(s.lobby, 'GT', three)
  const join = { type: 'join', code: host.room.code, name: 'Guest', car: 'LM' } as const
  host.act({ type: 'selectCar', car: 'H1' })
  host.ready()
  middle.act({ ...join, code: join.code === '000001' ? '000002' : '000001' }, 'notFound')
  middle.act(join, 'incompatible', 'existing')
  assert.deepEqual(middle.last, {
    type: 'error',
    requestId: 'existing',
    code: 'incompatible',
    availableCars: expanded,
  })
  assert.equal(host.room.members.length, 1)
  assert.equal(host.room.members[0].car, 'H1')
  assert.ok(host.room.members[0].ready)
  assert.equal(host.room.availableCars, undefined)
  host.act({ type: 'selectCar', car: 'GT' })
  middle.act(join)
  assert.deepEqual(host.room.availableCars, expanded)
  oldest.act({ ...join, car: 'GT' }, 'incompatible')
  middle.act({ type: 'selectCar', car: 'VX' })
  oldest.act({ ...join, car: 'GT' })
  for (const p of [host, middle, oldest]) {
    assert.deepEqual(p.room.availableCars, classic)
    p.ready()
  }
  host.act({ type: 'selectCar', car: 'SP' }, 'incompatible', 'blocked')
  assert.deepEqual(host.last, {
    type: 'error',
    code: 'incompatible',
    requestId: 'blocked',
    availableCars: classic,
  })
  assert.ok(host.room.members.every(m => m.ready))
  const latest = new Pilot(s.lobby)
  latest.act(join, 'incompatible')
  latest.act({ ...join, car: 'R7' })
  assert.ok(latest.room.members.slice(0, 3).every(m => m.ready))
  assert.deepEqual(
    latest.room.members.map(m => m.car),
    ['GT', 'VX', 'GT', 'R7']
  )
  oldest.act({ type: 'leave' })
  assert.deepEqual(latest.room.availableCars, expanded)
  latest.act({ type: 'selectCar', car: 'LM' })
  middle.act({ type: 'leave' })
  assert.equal(host.room.availableCars, undefined)
  latest.act({ type: 'selectCar', car: 'H1' })
})

test('reserved seats keep their car restrictions, resume requires the exact version, expiry promotes the host', () => {
  const s = new Session(2, [three, RULES])
  const [legacy, current] = s.pilots
  const wrong = new Pilot(s.lobby, 'R7', six)
  wrong.act({ type: 'resume', token: legacy.token }, 'incompatible')
  assert.equal(legacy.closed, false)
  legacy.link.disconnect()
  current.act({ type: 'selectCar', car: 'RS' }, 'incompatible')
  wrong.act({ type: 'resume', token: legacy.token }, 'incompatible')
  const recovered = new Pilot(s.lobby, 'R7', three)
  recovered.act({ type: 'resume', token: legacy.token })
  assert.equal(recovered.id, legacy.id)
  assert.notEqual(recovered.token, legacy.token)
  assert.deepEqual(recovered.room.availableCars, classic)
  recovered.link.disconnect()
  s.until(14_999)
  assert.equal(current.room.hostId, legacy.id)
  assert.deepEqual(current.room.availableCars, classic)
  s.until(15_000)
  assert.equal(current.room.hostId, current.id)
  assert.equal(current.room.availableCars, undefined)
  current.act({ type: 'selectCar', car: 'XR' })
  new Pilot(s.lobby, 'R7', three).act({ type: 'resume', token: recovered.token }, 'expired')
})

test('a retired seat keeps the mixed catalog through standings and releases it on return', () => {
  const s = new Session(2, [RULES, three])
  const [host, legacy] = s.pilots
  const raceId = s.start()
  s.until(3100)
  legacy.act({ type: 'leave' })
  s.until(603_100)
  assert.equal(host.room.phase, 'results')
  assert.deepEqual(host.room.availableCars, classic)
  assert.equal(host.room.standings?.length, 2)
  host.act({ type: 'return', raceId })
  assert.equal(host.room.availableCars, undefined)
  host.act({ type: 'selectCar', car: 'H1' })
})

test('Aurora Pass requires every seat to opt in, including older builds with the same rules', () => {
  const s = new Session()
  const [host, guest] = s.pilots
  const setup: Setup = { courseId: 'aurora', mode: 'race', laps: 3 }
  const choose = { type: 'setSetup', setupVersion: 1, setup } as const
  const pick = { type: 'setPreference', setup } as const
  assert.equal(host.room.aurora, true)
  guest.act(pick)
  assert.deepEqual(host.room.members[1].preference, setup)
  const join = { type: 'join', code: host.room.code, car: 'R7', name: 'Guest' } as const
  const old = new Pilot(s.lobby, 'R7', RULES, false)
  old.act(join)
  assert.equal(host.room.aurora, undefined)
  assert.equal(host.room.members[1].preference, undefined)
  host.act(choose, 'incompatible')
  guest.act(pick, 'incompatible')
  assert.deepEqual(old.room.setup, defaultSetup)
  old.link.disconnect()
  new Pilot(s.lobby).act({ type: 'resume', token: old.token }, 'incompatible')
  s.until(14_999)
  assert.equal(host.room.aurora, undefined)
  s.until(15_000)
  assert.equal(host.room.aurora, true)
  host.act(choose)
  assert.deepEqual(guest.room.setup, setup)
  new Pilot(s.lobby, 'R7', RULES, false).act(join, 'incompatible')
  new Pilot(s.lobby, 'R7', three, true).act(join, 'incompatible')
  assert.equal(host.room.members.length, 2)
  const badRoom = { ...host.room, aurora: undefined }
  assert.equal(parseServer(JSON.stringify({ type: 'room', room: badRoom, playerId: host.id })), undefined)
})

test('Danger Mode needs every seat, resets readiness on a weather change and survives a reconnect', () => {
  const s = new Session()
  const [host, guest] = s.pilots
  const clear: Setup = { courseId: 'aurora', mode: 'race', laps: 1 }
  const storm: Setup = { ...clear, danger: true }
  const join = { type: 'join', code: host.room.code, car: 'R7', name: 'Pass only' } as const
  const pick = { type: 'setPreference', setup: storm } as const
  const change = { type: 'setSetup', setupVersion: 2, setup: storm } as const
  host.act({ type: 'setSetup', setupVersion: 1, setup: clear })
  guest.act(pick)
  assert.deepEqual(host.room.members[1].preference, storm)
  const older = new Pilot(s.lobby, 'R7', RULES, true, false)
  older.act(join)
  assert.ok(host.room.aurora && !host.room.danger)
  assert.equal(host.room.members[1].preference, undefined)
  guest.act(pick, 'incompatible')
  host.act(change, 'incompatible')
  older.link.disconnect()
  new Pilot(s.lobby).act({ type: 'resume', token: older.token }, 'incompatible')
  s.until(14_999)
  assert.equal(host.room.danger, undefined)
  s.until(15_000)
  assert.equal(host.room.danger, true)
  host.ready()
  guest.ready()
  host.act(change)
  assert.equal(guest.room.setupVersion, 3)
  assert.ok(guest.room.members.every(m => !m.ready))
  new Pilot(s.lobby, 'R7', RULES, true, false).act(join, 'incompatible')
  const bad = { ...guest.room, danger: undefined }
  assert.equal(parseServer(JSON.stringify({ type: 'room', room: bad, playerId: guest.id })), undefined)
  const id = s.start(storm)
  s.until(18_100)
  guest.link.disconnect()
  const reconnect = new Pilot(s.lobby)
  reconnect.act({ type: 'resume', token: guest.token })
  assert.equal(reconnect.room.raceId, id)
  assert.deepEqual(reconnect.room.setup, storm)
  assert.ok(reconnect.frame)
})

test('a legacy seat blocks rift drafts and starts, including while reserved', () => {
  const s = new Session()
  const [host, guest] = s.pilots
  const setup = { ...defaultSetup, mode: 'rift' } as const
  const change = { type: 'setSetup', setupVersion: 1, setup } as const
  const pick = { type: 'setPreference', setup } as const
  const join = { type: 'join', code: host.room.code, car: 'R7', name: 'Clear and storm' } as const
  assert.ok(host.room.rift)
  guest.act(pick)
  assert.deepEqual(host.room.members[1].preference, setup)
  const old = new Pilot(s.lobby, 'R7', RULES, true, true, false)
  old.act(join)
  assert.ok(host.room.aurora && host.room.danger && !host.room.rift)
  assert.equal(host.room.members[1].preference, undefined)
  host.act(change, 'incompatible')
  guest.act(pick, 'incompatible')
  old.link.disconnect()
  new Pilot(s.lobby).act({ type: 'resume', token: old.token }, 'incompatible')
  s.until(14_999)
  assert.equal(host.room.rift, undefined)
  s.until(15_000)
  assert.equal(host.room.rift, true)
  host.ready()
  guest.ready()
  host.act(change)
  assert.deepEqual(guest.room.setup, setup)
  assert.ok(guest.room.members.every(m => !m.ready))
  new Pilot(s.lobby, 'R7', RULES, true, true, false).act(join, 'incompatible')
  for (const rift of [undefined, false, 1]) {
    const room = { ...host.room, rift }
    assert.equal(parseServer(JSON.stringify({ type: 'room', playerId: host.id, room })), undefined)
  }
})

test('rift loading waits for all destination scenes and returns to the room on timeout', () => {
  const s = new Session()
  const [host] = s.pilots
  const raceId = s.start({ ...defaultSetup, mode: 'rift' }, false)
  host.act({ type: 'loaded', raceId })
  s.until(89_999)
  assert.equal(host.room.phase, 'loading')
  s.until(90_000)
  assert.equal(host.room.phase, 'waiting')
  assert.deepEqual(host.room.cancelled, ['D1'])
})

test('a guest resuming after a rift receives the original route and correct car state', () => {
  const s = new Session()
  const [host, guest] = s.pilots
  const setup = { ...defaultSetup, mode: 'rift', laps: 1 } as const
  const raceId = s.start(setup)
  const car = new Simulation(setup, guest.car, raceSeed(raceId))
  const green = guest.room.greenAt! + 100
  s.until(green)
  car.step(0)
  for (let tick = 0; tick < 12000 && !car.race.player.riftStage; tick += 4) {
    const input = testDriver(car.race)
    guest.send({
      type: 'input',
      raceId,
      commands: [{ seq: tick / 4 + 1, step: tick + 1, input, assist: 1 }],
    })
    car.input(input, 1)
    for (let i = 1; i <= 4; i++) car.step(tick + i)
    s.until(green + ((tick + 4) * 1000) / 120)
  }
  assert.equal(car.race.player.riftStage, 1)
  guest.link.disconnect()
  const resume = { type: 'resume', token: guest.token } as const
  new Pilot(s.lobby, 'R7', RULES, true, true, false).act(resume, 'incompatible')
  const restored = new Pilot(s.lobby)
  restored.act(resume)
  assert.equal(restored.room.raceId, raceId)
  assert.equal(restored.frame!.self.drive.car.riftStage, 1)
  assert.deepEqual(restored.frame!.self.drive, JSON.parse(JSON.stringify(car.race.captureDrive())))
  assert.equal(host.room.members[1].online, true)
})

test('room and error car lists reject empty, duplicate, unknown and contradictory entries', () => {
  const [host] = new Session(1).pilots
  const room = (availableCars: unknown) =>
    parseServer(
      JSON.stringify({
        type: 'room',
        playerId: host.id,
        room: { ...host.room, availableCars },
      })
    )
  const error = (availableCars: unknown, code = 'incompatible') =>
    parseServer(JSON.stringify({ type: 'error', code, availableCars }))
  for (const invalid of [[], ['R7', 'R7'], ['R7', '???'], null, 'R7', {}]) {
    assert.equal(room(invalid), undefined)
    assert.equal(error(invalid), undefined)
  }
  assert.equal(room(['VX']), undefined)
  assert.equal(error(classic, 'notFound'), undefined)
  assert.ok(room(classic))
  assert.ok(error(classic))
})

test('a final room carries exactly one confirmed result per original seat', () => {
  const s = new Session(2)
  const [host] = s.pilots
  s.start()
  s.until(603_100)
  const [a, b] = host.room.standings!
  const parse = (standings: unknown) =>
    parseServer(JSON.stringify({ type: 'room', playerId: host.id, room: { ...host.room, standings } }))
  assert.ok(parse([b, a]))
  for (const rows of [
    [],
    [b],
    [b, b],
    [a, { ...b, seat: a.seat }],
    [a, { ...b, car: 'H1' }],
    [a, { ...b, rank: 0 }],
    [a, { ...b, dnf: false, total: 0 }],
  ]) {
    assert.equal(parse(rows), undefined)
  }
})

test('preferences are private and independent of official setup, ready version, car and host', () => {
  const s = new Session(5)
  const [host, first, second, third, last] = s.pilots
  for (const p of s.pilots) p.ready()
  const choice = { type: 'setPreference', setup: dream } as const
  for (const p of s.pilots.slice(1)) p.act(choice)
  assert.deepEqual(host.room.setup, defaultSetup)
  assert.equal(host.room.members.filter(m => m.preference).length, 4)
  assert.equal(second.room.members.filter(m => m.preference).length, 1)
  third.act({ ...choice, setup: { ...defaultSetup, laps: 1 } })
  last.act({ ...choice, setup: null })
  host.act({ type: 'setSetup', setup: defaultSetup, setupVersion: 1 })
  assert.ok(host.room.members.every(m => m.ready))
  third.act({ type: 'selectCar', car: 'VX' })
  assert.deepEqual(
    host.room.members.map(m => m.ready),
    [true, true, true, false, true]
  )
  const change = { type: 'setSetup', setup: dream, setupVersion: 1 } as const
  host.act(change, undefined, 'change')
  host.act(change, undefined, 'change')
  assert.equal(host.room.setupVersion, 2)
  assert.ok(!host.room.members.some(m => m.ready))
  second.act({ type: 'ready', ready: true, setupVersion: 1 }, 'stale')
  assert.deepEqual(second.room.setup, dream)
  host.act({ type: 'leave' })
  assert.equal(first.room.hostId, first.id)
  assert.equal(first.room.members[0].preference, undefined)
  assert.deepEqual(first.room.members[1].preference, dream)
  assert.equal(first.room.members[2].preference?.laps, 1)
  first.act({ type: 'setSetup', setup: { ...defaultSetup, laps: 3 }, setupVersion: 2 })
  second.act({ ...choice, setup: null })
  first.act({ type: 'setSetup', setup: defaultSetup, setupVersion: 3 })
  assert.equal(second.room.setupVersion, 4)
  assert.deepEqual(last.room.setup, defaultSetup)
})

test('a mobile client may miss heartbeats during track compilation up to the loading deadline', () => {
  const s = new Session()
  const raceId = s.start(defaultSetup, false)
  const [host, guest] = s.pilots
  host.act({ type: 'loaded', raceId })
  for (s.now = 1000; s.now < 44_000; s.now += 1000) {
    host.ping()
    s.lobby.tick()
  }
  assert.equal(guest.closed, false)
  guest.act({ type: 'loaded', raceId })
  assert.equal(host.room.phase, 'countdown')
  s.now += 10_001
  host.ping()
  s.lobby.tick()
  assert.ok(guest.closed)
})

test('loading timeout, pre-green disconnect, token rotation, stale receipts and host expiry', () => {
  const s = new Session()
  const [host, guest] = s.pilots
  guest.act({ type: 'setPreference', setup: dream })
  const raceId = s.start(defaultSetup, false)
  host.act({ type: 'loaded', raceId })
  new Pilot(s.lobby).act({ type: 'join', code: host.room.code, car: 'R7', name: 'X' }, 'started')
  guest.act({ type: 'setPreference', setup: null }, 'phase')
  s.until(45_000)
  assert.deepEqual(host.room.cancelled, ['D1'])
  assert.equal(host.room.phase, 'waiting')
  assert.ok(!host.room.members.some(m => m.ready))
  assert.deepEqual(host.room.members[1].preference, dream)
  assert.notEqual(s.start(), raceId)
  guest.act({ type: 'loaded', raceId }, 'stale')
  s.until(47_995)
  guest.link.disconnect()
  assert.equal(host.room.phase, 'waiting')
  assert.equal(host.room.members[1].online, false)
  const next = new Pilot(s.lobby)
  next.act({ type: 'resume', token: guest.token })
  assert.equal(guest.id, next.id)
  assert.deepEqual(next.room.members[1].preference, dream)
  assert.notEqual(guest.token, next.token)
  const renewed = new Pilot(s.lobby)
  renewed.act({ type: 'resume', token: guest.token }, 'expired')
  renewed.act({ type: 'resume', token: next.token })
  assert.ok(next.closed)
  s.pilots[1] = renewed
  host.link.disconnect()
  s.until(s.now + 14_999)
  assert.equal(renewed.room.hostId, host.id)
  s.until(s.now + 1)
  assert.equal(renewed.room.hostId, renewed.id)
  assert.equal(renewed.room.members[0].preference, undefined)
  new Pilot(s.lobby).act({ type: 'resume', token: host.token }, 'expired')
})

test('shared 100 ms delay, ordered inputs, launch, unique reset, timeout and resume', () => {
  const s = new Session()
  const [host, guest] = s.pilots
  const raceId = s.start()
  const cmd = { seq: 1, step: -11, input: gas, assist: 1 }
  const send = (p: Pilot, commands: unknown[], type = 'input') => p.send({ type, raceId, commands })
  s.until(2900)
  send(host, [cmd])
  send(guest, [cmd, { ...cmd, seq: 2, input: idleInput() }, { ...cmd, seq: 3 }])
  send(host, [cmd])
  send(host, [{ ...cmd, seq: 2, step: 100 }])
  send(host, [{ ...cmd, seq: 2, assist: 4 }])
  send(host, [{ ...cmd, seq: 2, input: { ...gas, steer: 1.5 } }])
  host.send({ type: 'input', raceId: 'other', commands: [cmd] })
  assert.deepEqual(host.errors, ['stale', 'invalid', 'invalid', 'invalid', 'stale'])
  s.until(3000)
  assert.equal(host.frame!.step, -12)
  s.until(3100)
  assert.equal(host.frame!.step, 0)
  assert.equal(host.frame!.self.drive.car.s, 0)
  assert.equal(host.frame!.self.drive.car.skillBoost, 0.6)
  assert.equal(guest.frame!.self.drive.car.skillBoost, 0)
  const reset = [{ ...cmd, seq: 2, step: 5, reset: true }]
  send(host, reset, 'reset')
  send(host, reset, 'reset')
  s.until(3150)
  assert.equal(host.frame!.self.drive.resetCount, 1)
  assert.equal(host.frame!.ack, 2)
  s.until(3500)
  assert.equal(host.frame!.self.input.gas, 0)
  guest.link.disconnect()
  s.until(4100)
  const resume = new Pilot(s.lobby)
  resume.act({ type: 'resume', token: guest.token })
  assert.equal(resume.frame!.step, 120)
  assert.equal(resume.frame!.ack, 3)
  assert.equal(resume.frame!.self.drive.frame, 120)
  host.act({ type: 'leave' })
  assert.equal(resume.room.hostId, resume.id)
  assert.equal(resume.room.phase, 'racing')
  assert.ok(resume.room.standings!.some(row => row.playerId === host.id && row.dnf))
  resume.act({ type: 'setSetup', setup: dream, setupVersion: 1 }, 'phase')
  s.pilots[1] = resume
  s.until(603_100)
  assert.equal(resume.room.phase, 'results')
  assert.ok(resume.room.standings!.every(row => row.dnf))
  s.until(633_100)
  assert.equal(resume.room.phase, 'waiting')
  assert.equal(resume.room.members.length, 1)
})

// Separate clients steer their own copy of the car and send only inputs, at
// 30 Hz. Vary the network delay up to the full server buffer and compare every
// final crossing with the local prediction, including simultaneous finishes.
function drive(s: Session, setup: Setup, rtt = 100, idle = false) {
  const raceId = s.start(setup)
  const [host] = s.pilots
  const green = host.room.greenAt!
  let resumedRescue = false
  const clients = s.pilots.map((p, i) => {
    const sim = new Simulation(setup, p.car, raceSeed(raceId))
    sim.step(0)
    const driver = setup.mode === 'dream' ? dreamDriver({ falls: i === 2, left: i === 3 }) : testDriver
    return { p, sim, driver }
  })
  // A delayed start forces real inputs, snapshots and a finish beyond the old 10 min limit.
  const slowStart = setup.courseId === 'aurora' && setup.laps === 3
  const limit = raceLimits(setup)
  for (let tick = 0; tick < limit.ticks && host.room.phase !== 'results'; tick += 4) {
    s.now = green + (tick * 1000) / 120 + rtt / 2
    s.lobby.tick()
    const rescue = clients[2]?.p.frame?.self.drive.dream?.recovery
    if (rescue && !resumedRescue) {
      const previous = clients[2].p
      previous.link.disconnect()
      const restored = new Pilot(s.lobby, previous.car, previous.rules)
      restored.act({ type: 'resume', token: previous.token })
      assert.deepEqual(restored.frame?.self.drive.dream?.recovery, rescue)
      assert.equal(restored.frame?.self.drive.dream?.rescues, 1)
      assert.equal(restored.frame?.self.drive.car.nitro, previous.frame!.self.drive.car.nitro)
      clients[2].p = s.pilots[2] = restored
      resumedRescue = true
    }
    for (const { p, sim, driver } of clients) {
      if (sim.race.player.finish || (idle && p !== host)) {
        if (tick % 240 === 0) p.ping()
        continue
      }
      const input = slowStart && tick < 180 * 120 ? idleInput() : driver(sim.race)
      const commands = [{ seq: tick / 4 + 1, step: tick + 1, input, assist: 1 }]
      p.send({ type: 'input', raceId, commands })
      sim.input(input, 1)
      for (let k = 1; k <= 4; k++) sim.step(tick + k)
    }
  }
  assert.equal(host.room.phase, 'results')
  const rows = host.room.standings!
  assert.equal(rows.length, clients.length)
  for (const { p, sim } of clients) {
    assert.deepEqual(p.errors, [])
    assert.deepEqual(p.room.standings, rows)
    const row = rows.find(r => r.playerId === p.id)!
    if (idle && p !== host) {
      assert.ok(row.dnf)
      continue
    }
    assert.ok(!row.dnf)
    if (slowStart) assert.ok(row.total > 600)
    assert.equal(row.total, sim.race.player.finish)
    assert.deepEqual(row.lapTimes, sim.race.player.lapTimes)
    assert.equal(row.lapTimes.length, setup.laps)
    assert.equal(row.rescues, sim.race.dream?.rescues ?? 0)
    if (setup.mode === 'rift') {
      assert.equal(p.frame!.self.drive.car.riftStage, setup.laps * riftGatesPerLap)
      assert.equal(sim.race.track.index, clients[0].sim.race.track.index)
    }
  }
  if (!idle)
    assert.equal(rows.find(r => r.playerId === host.id)!.rank, rows.find(r => r.playerId === s.pilots[1].id)!.rank)
  if (setup.mode === 'dream' && clients.length >= 3) {
    assert.ok(resumedRescue)
    assert.equal(rows.find(r => r.playerId === clients[2].p.id)!.rescues, 2)
  }
  if (idle) assert.ok(Math.abs(s.now - green - rows[0].total * 1000 - 90_100) < 40)
  host.act({ type: 'return', raceId })
  assert.equal(host.room.phase, 'waiting')
  assert.ok(!host.room.members.some(m => m.ready))
}

test('three compatible versions can race, resume during a rescue and play a rematch together', () => {
  const s = new Session(3, [RULES, six, three])
  drive(s, { ...defaultSetup, laps: 1 })
  drive(s, dream)
  for (const p of s.pilots) assert.deepEqual(p.room.availableCars, classic)
})

test('circuit and dream courses, lap counts, 2–5 drivers and same-room rematches', () => {
  for (const [index, courseId] of courseIds.entries()) {
    const session = new Session(2 + (index % 4))
    for (const laps of [2, 3, 1] as const) {
      drive(session, { courseId, mode: 'race', laps })
      const dreamSetup = { courseId, mode: 'dream', laps: 3 } as const
      if (laps === 2 && isSetup(dreamSetup)) drive(session, dreamSetup)
    }
  }
})

test('rift races finish over one to three laps and the same room can return to a circuit', () => {
  const s = new Session(3)
  for (const laps of [1, 2, 3] as const) drive(s, { ...defaultSetup, mode: 'rift', laps })
  drive(s, { ...defaultSetup, laps: 1 })
})

test('five clients at 30 ms and 200 ms RTT and 90 seconds to finish', () => {
  const session = new Session(5)
  const setup = { ...defaultSetup, laps: 1 } as const
  drive(session, setup, 30)
  drive(session, setup, 200)
  drive(session, setup, 100, true)
})
