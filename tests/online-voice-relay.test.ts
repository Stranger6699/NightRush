import assert from 'node:assert/strict'
import test from 'node:test'
import { Lobby } from '../server/lobby'
import { PROTOCOL, RULES, parseClient, parseServer, type Room, type ServerMessage } from '../src/net/protocol'

const hello = { type: 'hello', protocol: PROTOCOL, rules: RULES }
const frame = { type: 'voice', seq: 0, data: Buffer.alloc(324).toString('base64') }

class Driver {
  readonly link
  readonly log: ServerMessage[] = []
  room!: Room
  id = ''
  token = ''
  closed = false

  constructor(lobby: Lobby, rules = RULES, address = 'test') {
    this.link = lobby.connect(
      address,
      reply => {
        const message = parseServer(JSON.stringify(reply))
        assert.ok(message)
        this.log.push(message)
        if (message.type === 'room') {
          this.room = message.room
          this.id = message.playerId
          if (message.token) this.token = message.token
        }
      },
      () => (this.closed = true)
    )!
    this.send({ ...hello, rules })
    const ack = this.log[0]
    assert.ok(ack.type === 'hello')
    assert.equal(ack.voice, rules === RULES ? true : undefined)
    assert.equal(ack.voiceListen, rules === RULES ? true : undefined)
  }

  send(message: object) {
    this.link.receive(JSON.stringify(message))
  }

  enter(code?: string) {
    this.send({ type: code ? 'join' : 'create', code, car: 'R7', name: 'Lin', requestId: '1' })
    assert.ok(this.token)
  }

  voice(enabled: boolean, listening?: boolean) {
    this.send({ type: 'voiceState', enabled, listening })
  }

  get heard() {
    return this.log.filter(m => m.type === 'voice')
  }
}

test('voice has a fixed wire shape, no user-supplied identity or timestamp and explicit opt-in', () => {
  const relayed = { ...frame, playerId: 'driver', now: 7.5 }
  const server = { ...hello, name: 'Test', now: 0 }
  assert.deepEqual(parseClient(JSON.stringify(frame)), frame)
  assert.deepEqual(parseServer(JSON.stringify(relayed)), relayed)
  assert.deepEqual(parseServer(JSON.stringify(server)), server)
  const previous = { ...server, voice: true }
  assert.deepEqual(parseServer(JSON.stringify(previous)), previous)
  assert.equal(parseServer(JSON.stringify({ ...server, voice: false })), undefined)
  assert.equal(parseServer(JSON.stringify({ ...server, voiceListen: true })), undefined)
  assert.equal(parseServer(JSON.stringify({ ...previous, voiceListen: false })), undefined)
  for (const bad of [
    { seq: -1 },
    { seq: 2.5 },
    { seq: Number.MAX_SAFE_INTEGER + 1 },
    { data: null },
    { data: frame.data.slice(1) },
    { data: frame.data + 'A' },
    { data: frame.data.slice(1) + '=' },
    { data: frame.data.slice(1) + '\n' },
    { requestId: 'x' },
  ]) {
    assert.equal(parseClient(JSON.stringify({ ...frame, ...bad })), undefined)
    assert.equal(parseServer(JSON.stringify({ ...relayed, ...bad })), undefined)
  }
  for (const bad of [
    { ...hello, voice: true },
    { ...frame, playerId: 'driver' },
    { ...frame, now: 7.5 },
    { type: 'voiceState', enabled: 1 },
    { type: 'voiceState', enabled: 'listen' },
    { type: 'voiceState', listening: true },
    { type: 'voiceState', enabled: false, listening: 'true' },
    { type: 'voiceState', enabled: true, listening: null },
    { type: 'voiceState', enabled: true, playerId: 'driver' },
    { type: 'voiceState', enabled: true, muted: ['driver'] },
  ])
    assert.equal(parseClient(JSON.stringify(bad)), undefined)
  for (const bad of [frame, { ...relayed, playerId: '' }, { ...relayed, now: -1 }])
    assert.equal(parseServer(JSON.stringify(bad)), undefined)

  const a = new Driver(new Lobby('Test'))
  a.voice(true)
  assert.deepEqual(a.log.at(-1), { type: 'error', code: 'phase' })
  a.enter()
  for (const invalid of [
    { voice: 'mic' },
    { voice: false },
    { voice: true, online: false },
    { listening: 1 },
    { listening: false },
    { listening: true, online: false },
  ]) {
    const room = { ...a.room, members: [{ ...a.room.members[0], ...invalid }] }
    assert.equal(parseServer(JSON.stringify({ type: 'room', room, playerId: a.id })), undefined)
  }
})

test('earlier voice clients keep their two-way switch, room scope and no echoes or duplicate frames', () => {
  const lobby = new Lobby('Test', () => 25)
  const a = new Driver(lobby)
  const b = new Driver(lobby)
  const c = new Driver(lobby)
  const silent = new Driver(lobby)
  const legacy = new Driver(lobby, '1.2.2-online.1')
  const other = new Driver(lobby)
  a.enter()
  for (const peer of [b, c, silent, legacy]) peer.enter(a.room.code)
  other.enter()
  other.voice(true)
  legacy.voice(true)
  assert.deepEqual(legacy.log.at(-1), { type: 'error', code: 'incompatible' })
  b.voice(true)
  c.voice(true)
  a.send(frame)
  silent.send(frame)
  c.send({ ...frame, playerId: a.id })
  assert.deepEqual(c.log.at(-1), { type: 'error', code: 'invalid' })
  a.voice(true)
  const roster = a.room
  assert.ok(roster.members.slice(0, 3).every(m => m.voice && m.listening))
  for (const seq of [0, 2, 2, 1]) {
    a.voice(true)
    a.send({ ...frame, seq })
  }
  assert.equal(a.room, roster)
  const expected = [0, 2].map(seq => ({ ...frame, playerId: a.id, now: 25, seq }))
  for (const peer of [b, c]) assert.deepEqual(peer.heard, expected)
  for (const peer of [a, silent, legacy, other]) assert.deepEqual(peer.heard, [])
  b.voice(false)
  assert.ok(!a.room.members[1].voice && !a.room.members[1].listening)
  a.voice(false)
  a.send({ ...frame, seq: 3 })
  a.voice(true)
  a.send(frame)
  c.send(frame)
  assert.deepEqual(a.heard, [{ ...frame, playerId: c.id, now: 25 }])
  assert.deepEqual(b.heard, expected)
  assert.deepEqual(c.heard, [...expected, expected[0]])
})

test('only active legacy senders see a listener as a voice peer and this grants no mic permission', () => {
  const lobby = new Lobby('Test', () => 0)
  const old = new Driver(lobby)
  const listener = new Driver(lobby)
  const observer = new Driver(lobby)
  old.enter()
  listener.enter(old.room.code)
  observer.enter(old.room.code)
  listener.voice(false, true)
  assert.equal(old.room.members[1].voice, undefined)
  old.voice(true)
  assert.equal(old.room.members[1].voice, true)
  for (const current of [listener, observer]) {
    assert.equal(current.room.members[1].voice, undefined)
    assert.equal(current.room.members[1].listening, true)
  }
  old.send(frame)
  listener.send(frame)
  assert.equal(listener.heard.length, 1)
  assert.equal(old.heard.length, 0)
  assert.equal(observer.heard.length, 0)

  // Switching to explicit two-way state changes just the legacy view.
  old.voice(true, true)
  assert.equal(old.room.members[1].voice, undefined)
  old.send(frame)
  assert.equal(listener.heard.length, 1)
  old.voice(true)
  old.voice(false)
  assert.equal(old.room.members[1].voice, undefined)
  old.voice(true)
  listener.voice(false, false)
  assert.equal(old.room.members[1].voice, undefined)
  listener.voice(false, true)
  assert.equal(old.room.members[1].voice, true)
  const resumed = new Driver(lobby)
  resumed.send({ type: 'resume', token: old.token, requestId: '1' })
  assert.equal(resumed.room.members[1].voice, undefined)
  assert.equal(resumed.room.members[1].listening, true)
})

test('independent speakers receive without a mic, and speaker changes cannot replay outgoing audio', () => {
  const lobby = new Lobby('Test', () => 0)
  const a = new Driver(lobby)
  const b = new Driver(lobby)
  const c = new Driver(lobby)
  a.enter()
  b.enter(a.room.code)
  c.enter(a.room.code)
  a.voice(true, false)
  b.voice(false, true)
  c.voice(true, true)
  assert.deepEqual(
    a.room.members.map(m => [m.voice, m.listening]),
    [
      [true, undefined],
      [undefined, true],
      [true, true],
    ]
  )
  for (const driver of [a, b, c]) driver.send(frame)
  assert.equal(a.heard.length, 0)
  assert.deepEqual(
    b.heard.map(m => m.playerId),
    [a.id, c.id]
  )
  assert.deepEqual(
    c.heard.map(m => m.playerId),
    [a.id]
  )

  b.voice(false, false)
  a.voice(true, true)
  a.send(frame)
  a.send({ ...frame, seq: 1 })
  c.send({ ...frame, seq: 1 })
  assert.deepEqual(
    a.heard.map(m => m.playerId),
    [c.id]
  )
  assert.equal(b.heard.length, 2)
  assert.deepEqual(
    c.heard.map(m => m.seq),
    [0, 1]
  )
  c.voice(false, true)
  c.send({ ...frame, seq: 2 })
  a.send({ ...frame, seq: 2 })
  assert.equal(a.heard.length, 1)
  assert.equal(c.heard.length, 3)
})

test('replacing or losing a hosted LAN connection always drops voice consent, even with the same seat', () => {
  const lobby = new Lobby('Test', () => 0, { owner: '', code: '004321' })
  const host = new Driver(lobby, RULES, '')
  const guest = new Driver(lobby)
  host.enter()
  guest.enter(host.room.code)
  host.voice(true)
  guest.voice(true)
  guest.send(frame)
  assert.equal(host.heard.length, 1)
  const resumed = new Driver(lobby)
  resumed.send({ type: 'resume', token: guest.token, requestId: '1' })
  assert.ok(guest.closed)
  assert.equal(resumed.id, guest.id)
  assert.equal(host.room.members[1].voice, undefined)
  assert.equal(host.room.members[1].listening, undefined)
  guest.send({ ...frame, seq: 1 })
  resumed.send(frame)
  host.send(frame)
  assert.equal(host.heard.length, 1)
  assert.equal(resumed.heard.length, 0)
  resumed.voice(false, true)
  resumed.send(frame)
  assert.equal(host.heard.length, 1)
  host.send({ ...frame, seq: 1 })
  assert.equal(resumed.heard.length, 1)
  resumed.link.disconnect()
  assert.equal(host.room.members[1].voice, undefined)
  assert.equal(host.room.members[1].listening, undefined)
  assert.equal(host.room.members[1].online, false)
  host.send({ ...frame, seq: 2 })
  assert.equal(resumed.heard.length, 1)
})

test('burst control drops excess frames, keeps opt-out immediate and coalesces repeated state changes', () => {
  let now = 0
  const lobby = new Lobby('Test', () => now)
  const a = new Driver(lobby)
  const b = new Driver(lobby)
  a.enter()
  b.enter(a.room.code)
  a.voice(true)
  b.voice(false, true)
  for (let seq = 0; seq < 50; seq++) a.send({ ...frame, seq })
  assert.deepEqual(
    b.heard.map(m => m.seq),
    [0, 1, 2, 3]
  )
  now = 40
  a.send({ ...frame, seq: 50 })
  assert.equal(b.heard.length, 5)
  for (let i = 0; i < 50; i++) b.voice(false, i % 2 === 0)
  assert.ok(a.log.length < 20)
  now = 140
  a.send({ ...frame, seq: 51 })
  lobby.tick()
  assert.equal(b.heard.length, 5)
  assert.equal(a.room.members[1].listening, undefined)
  b.send({ type: 'ready', ready: true, setupVersion: 1, requestId: '2' })
  assert.ok(a.room.members[1].ready)
})

test('five microphones share a race and rematch without changing readiness, snapshots or setup', () => {
  let now = 0
  const lobby = new Lobby('Test', () => now)
  const drivers = Array.from({ length: 5 }, () => new Driver(lobby))
  const [host] = drivers
  for (const driver of drivers) {
    driver.enter(host.room?.code)
    driver.send({ type: 'ready', ready: true, setupVersion: 1, requestId: '2' })
    driver.voice(true, true)
  }
  assert.ok(host.room.members.every(m => m.voice && m.listening && m.ready))
  host.send({ type: 'start', setupVersion: 1, requestId: '3' })
  const raceId = host.room.raceId
  assert.ok(raceId)
  for (const driver of drivers) {
    driver.send(frame)
    driver.send({ type: 'loaded', raceId, requestId: '4' })
  }
  now = 3100
  for (const driver of drivers) driver.send({ ...frame, seq: 1 })
  assert.equal(host.room.phase, 'countdown')
  lobby.tick()
  assert.equal(host.room.phase, 'racing')
  for (let seq = 2; seq < 27; seq++) {
    now += 40
    for (const driver of drivers) driver.send({ ...frame, seq })
    lobby.tick()
  }
  for (const driver of drivers) {
    assert.equal(driver.heard.length, 4 * 27)
    assert.ok(driver.log.some(m => m.type === 'snapshot'))
    assert.ok(driver.log.every(m => m.type !== 'error'))
  }
  now = 603_100
  for (const driver of drivers) driver.send({ type: 'ping', sent: now, ping: 1 })
  lobby.tick()
  assert.equal(host.room.phase, 'results')
  host.voice(false, true)
  drivers[1].voice(true, false)
  drivers[1].send({ ...frame, seq: 27 })
  assert.equal(host.heard.length, 4 * 27 + 1)
  host.send({ type: 'return', raceId, requestId: '5' })
  assert.equal(host.room.phase, 'waiting')
  assert.equal(host.room.setupVersion, 1)
  assert.ok(host.room.members.every(m => !m.ready))
  assert.ok(!host.room.members[0].voice && host.room.members[0].listening)
  assert.ok(host.room.members[1].voice && !host.room.members[1].listening)
})
