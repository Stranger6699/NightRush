import assert from 'node:assert/strict'
import { test } from 'node:test'
import { WebSocket } from 'ws'
import { startServer } from '../server/host'
import { OnlineClient } from '../src/net/client'
import { normalizeAddress, localServer, readInvitation } from '../src/net/address'
import { defaultSetup, parseClient } from '../src/net/protocol'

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

test('no probes on selection, persistent LAN and online choices, handshake, rapid setup and real reconnect', async t => {
  const host = await startServer({ host: '127.0.0.1', port: 0, publicUrl: 'wss://race.example.org/ws' })
  t.after(host.stop)
  const storage = new Map<string, string>()
  const sockets: WebSocket[] = []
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
        super('ws://127.0.0.1:' + host.port + '/ws')
        sockets.push(this)
      }
    },
  })
  const hooks = { room() {}, frame() {}, notice() {} }
  const client = new OnlineClient(hooks)
  const first = { url: host.url, alias: 'One', pin: '' }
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
  const net = new OnlineClient(hooks)
  t.after(() => net.disconnect())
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
  sockets.at(-1)!.terminate()
  await until(() => net.state.reconnecting)
  await until(() => !net.state.reconnecting)
  assert.equal(net.me!.playerId, me)
  assert.deepEqual(net.state.room?.setup, setup)
  assert.deepEqual([...storage.keys()], ['nightrush.servers.v1'])
  assert.ok(!storage.get('nightrush.servers.v1')!.includes(me))
  net.act({ type: 'leave' })
  await until(() => !net.state.room)
})
