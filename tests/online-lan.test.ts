import assert from 'node:assert/strict'
import { createHash, createHmac } from 'node:crypto'
import { test } from 'node:test'
import { OnlineClient } from '../src/net/client'
import { PROTOCOL, RULES } from '../src/net/protocol'

const host = '192.168.10.20'
const port = 19099
const url = `wss://${host}:${port}/ws`
const pin = 'A1'.repeat(32)
const hooks = { room() {}, frame() {}, notice() {} }
const create = { type: 'create', name: 'Lin', car: 'R7' } as const
const join = { type: 'join', code: '012345', name: 'Alo', car: 'VX' } as const

function reply(id: string, code: string, certificate = pin) {
  const proof = createHmac('sha256', code).update(`NightRush/1 room ${id} ${port} ${certificate}`).digest('hex')
  return { host, data: JSON.stringify({ port, protocol: PROTOCOL, rules: RULES, pin: certificate, proof }) }
}

function android(legacyHost = false) {
  const storage = new Map<string, string>()
  const bridge = (postMessage: (value: string) => void) => ({
    postMessage,
    onmessage: null as null | ((event: MessageEvent<string>) => void),
    emit(data: string) {
      queueMicrotask(() => this.onmessage?.(new MessageEvent('message', { data })))
    },
  })
  const requests: { id: string; tag: string; action: string }[] = []
  let hosting = ''
  let guest = ''
  let code = ''
  let answers: (id: string) => unknown = id => [reply(id, code), reply(id, code)]
  const nightLan = bridge(raw => {
    const q = JSON.parse(raw)
    requests.push(q)
    if (q.action !== 'discover') return
    const found = answers(q.id)
    if (found) nightLan.emit(q.id + ':' + JSON.stringify(found))
  })
  const hostEvent = (event: object) => nightHost.emit(hosting + ':' + JSON.stringify(event))
  const nightHost = bridge(raw => {
    const q = JSON.parse(raw)
    if (q.action === 'start') {
      hosting = q.id
      code = q.code
      hostEvent({ type: 'ready', url, pin, discoverable: true })
    }
    if (q.action === 'send') {
      const message = JSON.parse(q.data)
      if (legacyHost && message.type === 'hello') {
        delete message.garage
        delete message.rift
      }
      nightRace.emit(guest + ':message:' + JSON.stringify(message))
    }
    if (q.action === 'stop') hosting = ''
  })
  const nightRace = bridge(raw => {
    const q = JSON.parse(raw)
    if (q.action === 'open') {
      assert.equal(q.url, url)
      assert.equal(q.pin, pin)
      guest = q.id
      hostEvent({ type: 'open', peer: 'remote', host: '192.168.10.25' })
      nightRace.emit(guest + ':open')
    }
    if (q.action === 'send') hostEvent({ type: 'message', peer: 'remote', data: q.data })
    if (q.action === 'close') {
      guest = ''
      hostEvent({ type: 'close', peer: 'remote' })
    }
  })
  Object.assign(globalThis, {
    window: Object.assign(new EventTarget(), { setTimeout, setInterval, nightLan, nightHost, nightRace }),
    location: new URL('https://appassets.androidplatform.net/assets/index.html'),
    localStorage: {
      getItem: (k: string) => storage.get(k),
      setItem: (k: string, v: string) => storage.set(k, v),
    },
  })
  return {
    requests,
    storage,
    answer: (fn: typeof answers) => (answers = fn),
    running: () => !!hosting,
    connected: () => !!guest,
  }
}

async function until(ok: () => boolean) {
  const deadline = performance.now() + 2000
  while (!ok()) {
    assert.ok(performance.now() < deadline, 'LAN client did not reach the expected state')
    await new Promise(resolve => setTimeout(resolve, 5))
  }
}

test('LAN uses a room code only, without browsing, deploying or replacing saved addresses', async t => {
  const env = android()
  const owner = new OnlineClient(hooks)
  const driver = new OnlineClient(hooks)
  t.after(() => {
    driver.disconnect()
    owner.disconnect()
  })
  owner.select({ url: 'wss://192.168.1.1/ws', alias: 'Saved', pin: '' })
  const previous = [...env.storage]
  owner.chooseMode(true)
  driver.chooseMode(true)
  assert.equal(owner.state.page, 'lan')
  assert.equal(env.requests.length, 0)
  await owner.enterLan(create)
  await until(() => !!owner.state.room)
  const code = owner.state.room!.code
  assert.match(code, /^\d{6}$/)
  assert.equal(env.requests.length, 0)
  await driver.enterLan({ ...join, code })
  await until(() => driver.state.room?.members.length === 2)
  assert.equal(owner.host, true)
  assert.equal(driver.host, false)
  assert.equal(driver.state.room?.code, code)
  assert.equal(driver.state.challenge, '')
  assert.equal(owner.state.room?.members[1].name, join.name)
  assert.ok(owner.state.room?.rift && driver.state.room?.rift)
  const route = { mode: 'rift', courseId: 'night', laps: 2 } as const
  owner.setSetup(route)
  await until(() => driver.state.room?.setup.mode === 'rift')
  assert.deepEqual(driver.state.room?.setup, route)
  assert.equal(env.requests.length, 1)
  const { id } = env.requests[0]
  const tag = createHash('sha256').update(`NightRush/1 find ${id} ${code}`).digest('hex')
  assert.deepEqual(env.requests[0], { id, action: 'discover', tag })
  driver.act({ type: 'leave' })
  await until(() => !driver.state.room)
  assert.ok(env.running())
  owner.act({ type: 'leave' })
  await until(() => !env.running())
  assert.equal(owner.state.hosting, false)
  assert.equal(owner.state.page, 'lan')
  assert.deepEqual([...env.storage], previous)
})

test('a legacy LAN host gets only the car code while the local driver still sees garage paint', async t => {
  android(true)
  const job = { paint: 9, glow: 0, decals: 1, wheels: 2 }
  const owner = new OnlineClient(hooks)
  const driver = new OnlineClient({ ...hooks, paintJob: () => job })
  t.after(() => {
    driver.disconnect()
    owner.disconnect()
  })
  owner.chooseMode(true)
  driver.chooseMode(true)
  await owner.enterLan(create)
  await until(() => !!owner.state.room)
  await driver.enterLan({ ...join, code: owner.state.room!.code })
  await until(() => !!driver.me)
  assert.equal(owner.state.room?.rift, undefined)
  assert.equal(driver.state.room?.rift, undefined)
  assert.equal(owner.state.room!.members[1].paintJob, undefined)
  assert.deepEqual(driver.me!.paintJob, job)
  driver.act({ type: 'selectCar', car: 'R7' })
  await until(() => driver.me?.car === 'R7')
  assert.equal(owner.state.room!.members[1].paintJob, undefined)
  assert.deepEqual(driver.me!.paintJob, job)
})

test('LAN never connects on a wrong code, invalid reply, duplicate room code, mismatched invite or cancelled search', async () => {
  const env = android()
  const client = new OnlineClient(hooks)
  client.chooseMode(true)
  await client.enterLan({ ...join, code: '12345' })
  assert.equal(env.requests.length, 0)
  env.answer(id => [
    reply(id, '112345'),
    reply('stale', join.code),
    { ...reply(id, join.code), host: '203.0.113.1' },
    { host, data: '{' },
    { host, data: reply(id, join.code).data.replace(String(port), '8787') },
  ])
  await client.enterLan(join)
  assert.match(client.state.error, /not found|未找到/)
  env.answer(id => [reply(id, join.code), reply(id, join.code, 'BB'.repeat(32))])
  await client.enterLan(join)
  assert.match(client.state.error, /More than one|多个/)
  env.answer(id => [reply(id, join.code)])
  await client.enterLan(join, 'CC'.repeat(32))
  assert.match(client.state.error, /invitation|邀请/)
  assert.equal(env.connected(), false)
  env.answer(() => undefined)
  const pending = client.enterLan(join)
  await until(() => env.requests.length === 4)
  client.disconnect()
  client.chooseMode(false)
  await pending
  assert.equal(env.requests.at(-1)?.action, 'cancel')
  assert.equal(client.state.searching, false)
  assert.equal(client.state.busy, false)
  assert.equal(client.state.error, '')
  assert.equal(env.connected(), false)
})
