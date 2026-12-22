import assert from 'node:assert/strict'
import { once } from 'node:events'
import { test, type TestContext } from 'node:test'
import { WebSocket } from 'ws'
import { startServer } from '../server/host'
import { describe, OnlineClient, sameSetup } from '../src/net/client'
import { normalizeAddress, localServer, readInvitation } from '../src/net/address'
import { defaultSetup, parseClient, parseServer, type Room } from '../src/net/protocol'

test('server preview normalizes WSS and restricts HTTP play to the same private host', () => {
  const page = { protocol: 'http:', host: '192.168.1.3:8788' }
  const plain = 'ws://' + page.host + '/ws'
  assert.equal(normalizeAddress('race.example.org:4444'), 'wss://race.example.org:4444/ws')
  assert.equal(normalizeAddress('10.0.0.3:8787/'), 'wss://10.0.0.3:8787/ws')
  assert.equal(normalizeAddress(plain, page), plain)
  assert.equal(normalizeAddress(plain, { ...page, protocol: 'https:' }), '')
  assert.equal(normalizeAddress('ws://example.org/ws', { ...page, host: 'example.org' }), '')
  assert.equal(localServer('wss://172.16.0.9/ws'), true)
  assert.equal(localServer('wss://172.32.0.9/ws'), false)
  for (const raw of [
    '',
    'wss://a:b@host/ws',
    'http://foo',
    'ws://192.168.1.4:8788/ws',
    'wss://a/ws?',
    'a/ws#fragment',
    '0.0.0.0:8787',
    'a:0',
    'a:65536',
    'a/b/../ws',
  ]) {
    assert.equal(normalizeAddress(raw, page), '', raw)
  }
  const pin = 'A1'.repeat(32)
  for (const code of ['房间号 038271', '房间码 038271', 'Room code 038271']) {
    assert.deepEqual(readInvitation(['NightRush', plain, code, 'SHA-256 ' + pin].join('\n')), {
      address: plain,
      room: '038271',
      pin,
    })
  }
})

test('rejects forged player identities and unsupported commands before dispatch', () => {
  for (const msg of [
    { type: 'setPreference', setup: defaultSetup, playerId: 'other', requestId: 'p2' },
    { type: 'ready', ready: true, setupVersion: 1, position: 1, requestId: 'p3' },
    { type: 'create', name: '\n', car: 'R7', requestId: 'p4' },
    { type: 'join', name: 'Lin', car: 'R7', code: 123456, requestId: 'p5' },
    { type: 'setSetup', setup: { ...defaultSetup, mode: 'dream' }, setupVersion: 1, requestId: 'p6' },
    { type: 'create', name: 'Lin', car: 'R7', aurora: 'true', requestId: 'p7' },
    { type: 'setSetup', setup: { courseId: 'aurora', mode: 'dream', laps: 3 }, setupVersion: 1, requestId: 'p8' },
    { type: 'setPreference', setup: { courseId: 'aurora', mode: 'dream', laps: 3 }, requestId: 'p9' },
    { type: 'setPreference', setup: { ...defaultSetup, danger: true }, requestId: 'p10' },
    { type: 'create', name: 'Lin', car: 'R7', danger: true, requestId: 'p11' },
    { type: 'setPreference', setup: { courseId: 'aurora', mode: 'race', laps: 1, danger: 1 }, requestId: 'p12' },
    { type: 'create', name: 'Lin', car: 'R7', rift: true, requestId: 'p13' },
    { type: 'resume', token: 'token', aurora: true, rift: 1, requestId: 'p14' },
    { type: 'setPreference', setup: { courseId: 'aurora', mode: 'rift', laps: 1, danger: true }, requestId: 'p15' },
    { type: 'setPreference', setup: { ...defaultSetup, mode: 'rift', seed: 42 }, requestId: 'p16' },
    { type: 'setPreference', setup: { ...defaultSetup, mode: 'rift', courseId: 'sky' }, requestId: 'p17' },
    { type: 'setPreference', setup: { ...defaultSetup, mode: 'rift', danger: true }, requestId: 'p18' },
    {
      type: 'input',
      raceId: 'race',
      commands: [
        { seq: 1, step: 1, input: { gas: 1, brake: 0, steer: 2, handbrake: false, nitro: true }, assist: 1 },
      ],
    },
  ])
    assert.equal(parseClient(JSON.stringify(msg)), undefined)
})

async function until(ok: () => boolean) {
  const deadline = performance.now() + 6000
  while (!ok()) {
    assert.ok(performance.now() < deadline, 'Timed out awaiting the client state')
    await new Promise(resolve => setTimeout(resolve, 10))
  }
}

async function browser(t: TestContext) {
  const host = await startServer({ host: '127.0.0.1', port: 0, publicUrl: 'wss://race.example.org/ws' })
  const endpoint = 'ws://127.0.0.1:' + host.port + '/ws'
  const storage = new Map<string, string>()
  const sockets: WebSocket[] = []
  const clients: OnlineClient[] = []
  const previous = ['window', 'location', 'localStorage', 'WebSocket'].map(
    key => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const
  )
  t.after(async () => {
    for (const client of clients) client.disconnect()
    await host.stop()
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor)
      else Reflect.deleteProperty(globalThis, key)
    }
  })
  Object.assign(globalThis, {
    window: { setTimeout },
    location: new URL('https://game.example.org'),
    localStorage: {
      getItem: (key: string) => storage.get(key),
      setItem: (key: string, value: string) => storage.set(key, value),
    },
    // Terminate the test transport at the loopback proxy, retaining the WSS URL seen by the game.
    WebSocket: class extends WebSocket {
      constructor() {
        super(endpoint)
        sockets.push(this)
      }
    },
  })
  function driver() {
    const client = new OnlineClient({ room() {}, frame() {}, notice() {} })
    clients.push(client)
    return client
  }
  const first = { url: host.url, alias: 'One', pin: '' }
  return { driver, first, storage, sockets, endpoint }
}

test('a stalled preview gets a fresh probe, but two unanswered probes still trigger reconnect', async t => {
  const { driver, first } = await browser(t)
  let heartbeat: (() => void) | undefined
  Object.assign(window, {
    setTimeout(callback: () => void, delay: number) {
      if (delay !== 2000) return setTimeout(callback, delay)
      heartbeat = callback
      return 0
    },
  })
  const client = driver()
  client.connect(first, false, { type: 'create', name: 'Lin', car: 'VX' })
  await until(() => !!client.me)
  assert.ok(heartbeat)
  // Keep the socket open, but hold replies in the event queue as a blocked
  // WebView would. Advance only the synchronous callbacks, never the server.
  let now = performance.now() + 7100
  const clock = t.mock.method(performance, 'now', () => now)
  try {
    heartbeat()
    assert.ok(client.state.connected)
    now += 2000
    heartbeat()
    assert.ok(client.state.connected)
    now += 2000
    heartbeat()
    assert.equal(client.state.reconnecting, true)
  } finally {
    clock.mock.restore()
  }
})

test('no probes on selection, persistent LAN and online choices, handshake, rapid setup and real reconnect', async t => {
  const { driver, first, sockets, storage } = await browser(t)
  const client = driver()
  const second = { ...first, url: 'wss://another.example.org/ws' }
  const lan = { ...first, url: 'wss://192.168.1.4:8787/ws' }
  client.chooseMode(false)
  assert.equal(client.state.page, 'settings')
  client.select(first)
  assert.equal(client.state.page, 'join')
  client.select(second)
  client.select(lan)
  assert.equal(client.selected?.url, second.url)
  client.chooseMode(true)
  assert.equal(client.selected?.url, lan.url)
  const net = driver()
  net.chooseMode(false)
  assert.equal(net.selected?.url, second.url)
  net.forget(second.url)
  assert.equal(net.selected?.url, first.url)
  assert.equal(sockets.length, 0)
  net.connect(first, true)
  await until(() => !net.state.busy)
  assert.equal(net.state.connected, false)
  assert.equal(net.state.server, 'NightRush')
  assert.equal(Boolean(net.state.room), false)
  net.connect(first, false, { type: 'create', name: 'Lin', car: 'VX' })
  await until(() => !!net.me)
  const me = net.me!.playerId
  net.setSetup({ ...defaultSetup, laps: 1 })
  net.setSetup({ ...defaultSetup, courseId: 'sky' })
  net.setSetup({ courseId: 'sunset', mode: 'dream', laps: 3 })
  await until(() => !net.state.pending)
  const setup = { courseId: 'sunset', mode: 'dream', laps: 3 }
  assert.deepEqual(net.state.room?.setup, setup)
  assert.equal(net.state.room?.aurora, true)
  assert.equal(net.state.room?.danger, true)
  assert.equal(net.state.room?.rift, true)
  sockets.at(-1)!.terminate()
  await until(() => net.state.reconnecting)
  await until(() => !net.state.reconnecting)
  assert.equal(net.me!.playerId, me)
  assert.equal(net.state.room?.aurora, true)
  assert.deepEqual(net.state.room?.setup, setup)
  assert.deepEqual([...storage.keys()], ['nightrush.servers.v1'])
  assert.ok(!storage.get('nightrush.servers.v1')!.includes(me))
  net.act({ type: 'leave' })
  await until(() => !net.state.room)
})

test('rift support and route setup survive a real guest reconnect', async t => {
  const { driver, first, sockets } = await browser(t)
  const host = driver()
  const guest = driver()
  host.connect(first, false, { type: 'create', name: 'Lin', car: 'XR' })
  await until(() => !!host.me)
  const code = host.state.room!.code
  guest.connect(first, false, { type: 'join', name: 'Alo', car: 'H1', code })
  await until(() => !!guest.me)
  assert.ok(guest.state.room?.rift)
  const setup = { ...defaultSetup, mode: 'rift', laps: 1 } as const
  assert.match(describe(setup), /^(破碎空间 · 随机赛道 · 1 圈|Shattered Space · Random tracks · 1 lap)$/)
  guest.act({ type: 'setPreference', setup })
  await until(() => !!host.state.room?.members[1].preference)
  host.setSetup(setup)
  await until(() => guest.state.room?.setup.mode === 'rift')
  assert.equal(guest.state.circuitLaps, 1)
  const id = guest.state.playerId
  sockets.at(-1)!.terminate()
  await until(() => guest.state.reconnecting)
  await until(() => !guest.state.reconnecting)
  assert.equal(guest.state.playerId, id)
  assert.deepEqual(guest.state.room?.setup, setup)
  assert.ok(guest.state.room?.rift)
})

async function legacyDriver(endpoint: string, rules: string, code?: string) {
  const socket = new WebSocket(endpoint)
  await once(socket, 'open')
  const welcome = once(socket, 'message', { signal: AbortSignal.timeout(3000) })
  socket.send(JSON.stringify({ type: 'hello', protocol: 1, rules }))
  const [raw] = await welcome
  const ack = parseServer(raw.toString())
  assert.ok(ack?.type === 'hello' && ack.rules === rules)
  let room: Room | undefined
  socket.on('message', data => {
    const message = parseServer(data.toString())
    if (message?.type === 'room') room = message.room
  })
  const action = code ? { type: 'join', code } : { type: 'create' }
  socket.send(JSON.stringify({ ...action, name: rules, car: 'GT', requestId: '1' }))
  await until(() => !!room)
  return {
    get room() {
      return room!
    },
    leave: () => socket.send(JSON.stringify({ type: 'leave', requestId: '2' })),
  }
}

test('a rejected H1 join offers an explicit retry, then the catalog follows the remaining drivers', async t => {
  const { driver, first, endpoint, sockets, storage } = await browser(t)
  const old = await legacyDriver(endpoint, '1.2.2-online.1')
  const { code } = old.room
  const net = driver()
  net.chooseMode(false)
  net.select(first)
  const join = { type: 'join', name: 'Lin', code, car: 'H1' } as const
  net.connect(first, false, join)
  const s = net.state
  await until(() => !s.busy && !s.pending)
  assert.ok(s.connected)
  assert.equal(s.page, 'join')
  assert.equal(s.playerId, '')
  assert.equal(Boolean(s.room), false)
  assert.equal(old.room.members.length, 1)
  assert.match(s.error, /R7.*VX.*GT/)
  const option = s.joinOption
  assert.deepEqual(option, { code, car: 'R7' })
  net.act({ ...join, ...option })
  await until(() => !s.pending && old.room.members.length === 2)
  assert.equal(sockets.length, 1)
  assert.equal(s.error, '')
  assert.equal(s.joinOption, undefined)
  assert.equal(net.me?.car, 'R7')
  assert.equal(old.room.members[1].playerId, s.playerId)
  assert.deepEqual(s.room?.availableCars, ['R7', 'VX', 'GT'])
  assert.equal(s.room?.aurora, undefined)
  assert.equal(s.room?.rift, undefined)
  net.act({ type: 'selectCar', car: 'H1' })
  await until(() => !s.pending)
  assert.match(s.error, /R7.*VX.*GT/)
  assert.equal(s.joinOption, undefined)
  assert.equal(net.me?.car, 'R7')
  const middle = await legacyDriver(endpoint, '1.2.2-online.2', code)
  await until(() => s.room?.members.length === 3)
  assert.match(s.error, /R7.*VX.*GT/)
  old.leave()
  await until(() => net.host && s.room?.members.length === 2)
  assert.deepEqual(s.room?.availableCars, ['R7', 'VX', 'GT', 'RS', 'S9', 'LM'])
  assert.equal(s.error, '')
  net.act({ type: 'selectCar', car: 'LM' })
  await until(() => !s.pending)
  assert.equal(net.me?.car, 'LM')
  middle.leave()
  await until(() => s.room?.members.length === 1)
  assert.equal(s.room?.availableCars, undefined)
  assert.equal(s.room?.aurora, true)
  assert.equal(s.room?.rift, true)
  net.act({ type: 'selectCar', car: 'H1' })
  await until(() => !s.pending)
  assert.equal(net.me?.car, 'H1')
  net.act({ type: 'leave' })
  await until(() => !s.room)
  assert.equal(s.playerId, '')
  assert.equal(s.joinOption, undefined)
  assert.equal(s.circuitLaps, undefined)
  assert.deepEqual([...storage.keys()], ['nightrush.servers.v1'])
  assert.deepEqual(JSON.parse(storage.get('nightrush.servers.v1')!), [first])
})

test('the last result survives a fast return to the lobby and clears on leaving', async t => {
  const { driver, first, endpoint, sockets } = await browser(t)
  const host = await legacyDriver(endpoint, '1.2.2-online.1')
  const net = driver()
  const s = net.state
  net.connect(first, false, { type: 'join', name: 'Lin', car: 'R7', code: host.room.code })
  await until(() => !!s.room)
  const waiting = s.room!
  // Deliver a final broadcast and a return back to back, before the UI can draw a frame.
  const result: Room = {
    ...waiting,
    phase: 'results',
    raceId: 'previous',
    returnAt: net.now + 30_000,
    standings: waiting.members.map(({ name, playerId, car, seat }, i) => ({
      name,
      playerId,
      car,
      seat,
      rank: i + 1,
      dnf: false,
      total: 80 + i,
      lapTimes: [40, 40 + i],
      rescues: 0,
    })),
  }
  for (const room of [result, waiting]) {
    const message = JSON.stringify({ type: 'room', room, playerId: s.playerId })
    sockets[0].emit('message', Buffer.from(message), false)
  }
  assert.equal(s.room?.phase, 'waiting')
  assert.deepEqual(s.lastResult, result)
  net.act({ type: 'leave' })
  await until(() => !s.room)
  assert.equal(s.lastResult, undefined)
})

test('setup comparison checks the course, mode and laps independently of object identity', () => {
  const setup = { ...defaultSetup, laps: 3 } as const
  assert.ok(sameSetup(setup, { ...setup }))
  assert.ok(!sameSetup(setup, { ...setup, courseId: 'sky' }))
  assert.ok(!sameSetup(setup, { ...setup, mode: 'dream' }))
  assert.ok(!sameSetup(setup, defaultSetup))
  const pass = { ...defaultSetup, courseId: 'aurora' as const }
  assert.ok(!sameSetup(pass, { ...pass, danger: true }))
})
