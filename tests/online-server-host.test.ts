import assert from 'node:assert/strict'
import { X509Certificate } from 'node:crypto'
import { once } from 'node:events'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test, { type TestContext } from 'node:test'
import { WebSocket } from 'ws'
import { parseOptions } from '../server/cli'
import { startServer } from '../server/host'
import { lanCertificate } from '../server/lan'
import { Lobby } from '../server/lobby'
import { supportedVersions } from '../server/versions'
import { PROTOCOL, RULES, type ServerMessage, parseServer } from '../src/net/protocol'

const hello = { type: 'hello', protocol: PROTOCOL, rules: RULES }
const proxy = { host: '127.0.0.1', port: 0, publicUrl: 'wss://race.example.org/ws' }

async function scratch(t: TestContext) {
  const directory = await mkdtemp(join(tmpdir(), 'nightrush-test-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  return directory
}

test('CLI only binds private IPv4 or a loopback backend with a public WSS endpoint', async () => {
  const lan = parseOptions(['--lan', '192.168.33.44'])
  assert.equal(lan.port, 8787)
  const args = ['--listen', '127.0.0.1:8787', '--public-url', proxy.publicUrl]
  assert.equal(parseOptions(args).host, proxy.host)
  assert.throws(() => parseOptions(['--lan', '0.0.0.0']))
  assert.throws(() => parseOptions(['--lan', '127.0.0.1']))
  assert.throws(() => parseOptions(['--lan', '10.0.0.1', '--port', '65536']))
  assert.throws(() => parseOptions([...args, '--web-port', '8888']))
  assert.throws(() => parseOptions([...args, '--lan', '192.168.33.44']))
  await assert.rejects(startServer({ ...proxy, host: '0.0.0.0' }))
  for (const publicUrl of [
    'wss://localhost/ws',
    'wss://192.168.1.3/ws',
    'ws://race.example.org/ws',
    'wss://example.org/ws?foo',
    'wss://a:b@example.org/ws',
  ])
    await assert.rejects(startServer({ ...proxy, publicUrl }))
})

test('LAN certificates are local, persistent, endpoint-specific and report the actual SHA-256 fingerprint', async t => {
  const dir = await scratch(t)
  const host = '192.168.33.44'
  const first = await lanCertificate(host, dir)
  const second = await lanCertificate(host, dir)
  assert.equal(first.fingerprint, second.fingerprint)
  const cert = new X509Certificate(first.cert)
  assert.equal(cert.fingerprint256.replaceAll(':', ''), first.fingerprint)
  assert.equal(cert.checkIP(host), host)
  assert.equal(cert.checkIP('192.168.33.45'), undefined)
  assert.equal(cert.ca, false)
  assert.ok(Date.parse(cert.validTo) > Date.now())
  assert.ok(cert.verify(cert.publicKey))
})

async function rpc(socket: WebSocket, message: object) {
  const next = once(socket, 'message', { signal: AbortSignal.timeout(3000) })
  socket.send(JSON.stringify(message))
  const [data] = await next
  const value = parseServer(data.toString())
  assert.ok(value)
  return value
}

test('the LAN client can load the offline track materials with their actual image types', async t => {
  const dist = await scratch(t)
  await writeFile(join(dist, 'index.html'), 'NightRush')
  await mkdir(join(dist, 'art'))
  const server = await startServer({ ...proxy, webPort: 0, dist })
  t.after(server.stop)
  for (const [name, type] of [
    ['asphalt.jpg', 'image/jpeg'],
    ['weathering.jpg', 'image/jpeg'],
    ['alpine.webp', 'image/webp'],
    ['billboards.png', 'image/png'],
  ]) {
    await writeFile(join(dist, 'art', name), name)
    const response = await fetch(server.webUrl + '/art/' + name)
    assert.equal(response.status, 200, name)
    assert.equal(response.headers.get('content-type'), type)
    assert.equal(await response.text(), name)
  }
})

test('native proxy socket and opt-in same-origin web client can race in the same lobby', async t => {
  const dist = await scratch(t)
  await writeFile(join(dist, 'index.html'), 'NightRush')
  await writeFile(join(dist, 'test.pem'), 'not a game file')
  const server = await startServer({ ...proxy, webPort: 0, dist })
  t.after(server.stop)
  const page = server.webUrl!
  assert.equal(await (await fetch(page)).text(), 'NightRush')
  assert.equal((await fetch(page + '/test.pem')).status, 404)
  assert.equal((await fetch(page + '/assets/%2e%2e%2ftest.pem')).status, 404)
  const web = page.replace(/^http:/, 'ws:') + '/ws'
  const address = 'ws://127.0.0.1:' + server.port + '/ws'
  for (const url of [web, address, address + '?token=oops']) {
    const rejected = new WebSocket(url, { origin: 'https://evil.example.org' })
    await assert.rejects(once(rejected, 'open'), /403/)
  }
  await assert.rejects(once(new WebSocket(web), 'open'), /403/)
  await assert.rejects(once(new WebSocket(address + '?token=oops'), 'open'), /403/)
  const a = new WebSocket(address)
  const b = new WebSocket(web, { origin: page })
  await Promise.all([once(a, 'open'), once(b, 'open')])
  assert.equal((await rpc(a, hello)).type, 'hello')
  assert.equal((await rpc(b, hello)).type, 'hello')
  const owner = await rpc(a, { type: 'create', name: 'A', car: 'R7', requestId: 'p1' })
  assert.ok(owner.type === 'room')
  const guest = await rpc(b, { type: 'join', code: owner.room.code, name: 'B', car: 'GT', requestId: 'p1' })
  assert.ok(guest.type === 'room')
  assert.equal(guest.room.hostId, owner.playerId)
  assert.equal(guest.room.members.length, 2)
  assert.notEqual(guest.token, owner.token)
  assert.ok(!JSON.stringify(guest).includes(owner.token!))
  const closed = once(b, 'close')
  b.send('x'.repeat(5000))
  assert.equal((await closed)[0], 1009)
  a.close()
})

test('one proxy endpoint serves all supported clients concurrently and accepts a shared car across versions', async t => {
  const server = await startServer(proxy)
  t.after(server.stop)
  const sockets = supportedVersions.map(() => new WebSocket('ws://127.0.0.1:' + server.port + '/ws'))
  await Promise.all(sockets.map(socket => once(socket, 'open')))
  const codes = await Promise.all(
    sockets.map(async (socket, i) => {
      const { protocol, rules, cars } = supportedVersions[i]
      const ack = await rpc(socket, { type: 'hello', protocol, rules })
      assert.ok(ack.type === 'hello')
      assert.equal(ack.protocol, protocol)
      assert.equal(ack.rules, rules)
      const owner = await rpc(socket, { type: 'create', name: 'A', car: cars.at(-1), requestId: '1' })
      assert.ok(owner.type === 'room')
      assert.equal(owner.room.members[0].car, cars.at(-1))
      return owner.room.code
    })
  )
  assert.equal(new Set(codes).size, sockets.length)
  const latest = sockets.find((_, i) => supportedVersions[i].rules === RULES)!
  const oldest = supportedVersions.findIndex(version => version.rules === '1.2.2-online.1')
  assert.equal((await rpc(latest, { type: 'leave', requestId: '2' })).type, 'left')
  const join = { type: 'join', code: codes[oldest], name: 'B', car: 'H1', requestId: '3' }
  assert.deepEqual(await rpc(latest, join), {
    type: 'error',
    code: 'incompatible',
    requestId: '3',
    availableCars: ['R7', 'VX', 'GT'],
  })
  const guest = await rpc(latest, { ...join, car: 'VX', requestId: '4' })
  assert.ok(guest.type === 'room')
  assert.deepEqual(
    guest.room.members.map(m => m.car),
    ['GT', 'VX']
  )
  for (const socket of sockets) socket.close()
})

test('rate limits cover guesses across versions and connections, idle peers and message bursts', () => {
  let now = 0
  const lobby = new Lobby('limits', () => now)
  const replies: ServerMessage[] = []
  let closed = 0
  const peer = (rules = RULES) => {
    const client = lobby.connect(
      'example',
      m => replies.push(m),
      () => {
        closed++
      }
    )!
    client.receive(JSON.stringify({ ...hello, rules }))
    return client
  }
  for (let i = 0; i < 31; i++) {
    const c = peer(supportedVersions[i % supportedVersions.length].rules)
    c.receive(JSON.stringify({ type: 'join', code: '000001', name: 'A', car: 'R7', requestId: 'a' }))
    c.disconnect()
  }
  assert.deepEqual(replies.at(-1), { type: 'error', code: 'rate', requestId: 'a' })
  const sender = peer()
  for (let i = 0; i < 130; i++) sender.receive(JSON.stringify({ type: 'ping', sent: 0, ping: 0 }))
  assert.equal(closed, 1)
  peer()
  now = 10_001
  lobby.tick()
  assert.equal(closed, 2)
})
