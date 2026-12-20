import assert from 'node:assert/strict'
import test from 'node:test'
import { Lobby } from '../server/lobby'
import { idleInput } from '../src/game/vehicle'
import {
  PROTOCOL,
  RULES,
  courseIds,
  defaultSetup,
  parseServer,
  type Action,
  type CarId,
  type ErrorCode,
  type Frame,
  type Room,
  type ServerMessage,
  type Setup,
} from '../src/net/protocol'
import { Simulation } from '../src/net/simulation'
import { dreamDriver, testDriver } from './driver'

const hello = { type: 'hello', protocol: PROTOCOL, rules: RULES }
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
    handshake = true
  ) {
    this.link = lobby.connect(
      'local',
      m => this.receive(m),
      () => {
        this.closed = true
      }
    )!
    if (handshake) {
      this.send(hello)
      assert.equal(this.last?.type, 'hello')
    }
  }

  private receive(m: ServerMessage) {
    // Always exercise the wire format on transitions, and sample one full
    // recovery state per second on long runs.
    if (m.type !== 'snapshot' || !this.frame || m.step % 120 === 0) {
      const parsed = parseServer(JSON.stringify(m))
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

  constructor(count = 2) {
    for (let i = 0; i < count; i++) {
      const p = new Pilot(this.lobby, i < 2 ? 'R7' : i === 2 ? 'VX' : 'GT')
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
    const sim = new Simulation(setup, p.car)
    sim.step(0)
    const driver = setup.mode === 'dream' ? dreamDriver({ falls: i === 2, left: i === 3 }) : testDriver
    return { p, sim, driver }
  })
  for (let tick = 0; tick < 72_000 && host.room.phase !== 'results'; tick += 4) {
    s.now = green + (tick * 1000) / 120 + rtt / 2
    s.lobby.tick()
    const rescue = clients[2]?.p.frame?.self.drive.dream?.recovery
    if (rescue && !resumedRescue) {
      const previous = clients[2].p
      previous.link.disconnect()
      const restored = new Pilot(s.lobby, previous.car)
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
      const input = driver(sim.race)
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
    assert.equal(row.total, sim.race.player.finish)
    assert.deepEqual(row.lapTimes, sim.race.player.lapTimes)
    assert.equal(row.lapTimes.length, setup.laps)
    assert.equal(row.rescues, sim.race.dream?.rescues ?? 0)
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

test('all 16 legal courses, modes and lap counts, 2–5 drivers, same-room rematches', () => {
  for (const [index, courseId] of courseIds.entries()) {
    const session = new Session(index + 2)
    for (const laps of [2, 3, 1] as const) {
      drive(session, { courseId, mode: 'race', laps })
      if (laps === 2) drive(session, { courseId, mode: 'dream', laps: 3 })
    }
  }
})

test('five clients at 30 ms and 200 ms RTT and 90 seconds to finish', () => {
  const session = new Session(5)
  const setup = { ...defaultSetup, laps: 1 } as const
  drive(session, setup, 30)
  drive(session, setup, 200)
  drive(session, setup, 100, true)
})
