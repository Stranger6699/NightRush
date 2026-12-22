import assert from 'node:assert/strict'
import test from 'node:test'
import { HostedLobby, randomRoomCode } from '../src/net/hostedLobby'
import { PROTOCOL, RULES, parseServer, type ServerMessage } from '../src/net/protocol'

const create = { type: 'create', name: 'Lin', car: 'R7', requestId: '1' }
const join = { type: 'join', name: 'Alo', car: 'VX', requestId: '2' }
const guest = '192.168.5.10'

function hostGame(code = '004321') {
  const replies = new Map<string, ServerMessage | null>()
  const lobby = new HostedLobby(
    'NightRush',
    (peer, data) => {
      if (data === null) return void replies.set(peer, null)
      const reply = parseServer(data)
      assert.ok(reply)
      replies.set(peer, reply)
    },
    code
  )
  function request(peer: string, message: object) {
    replies.delete(peer)
    lobby.receive(peer, JSON.stringify(message))
    return replies.get(peer)
  }
  function open(peer: string) {
    lobby.open(peer, peer ? guest : '')
    assert.equal(request(peer, { type: 'hello', protocol: PROTOCOL, rules: RULES })?.type, 'hello')
  }
  open('')
  return { lobby, replies, request, open }
}

test('hosted lobbies require a six-digit code', () => {
  for (const invalid of ['', '12345', '1234567', '12345A']) assert.throws(() => hostGame(invalid))
  assert.match(randomRoomCode(), /^\d{6}$/)
})

test('a temporary LAN host accepts only the version it advertises', () => {
  const { lobby, request } = hostGame()
  lobby.open('old', guest)
  assert.deepEqual(request('old', { type: 'hello', protocol: PROTOCOL, rules: '1.2.2-online.1' }), {
    type: 'error',
    code: 'incompatible',
  })
  assert.equal(request('old', { ...join, code: '004321' })?.type, 'error')
})

test('device-hosted rooms negotiate rifts independently of clear Aurora races', () => {
  const { request, open, replies } = hostGame()
  const support = { aurora: true, rift: true }
  const owner = request('', { ...create, ...support })
  assert.ok(owner?.type === 'room' && owner.room.rift)
  const code = owner.room.code
  open('a')
  const older = request('a', { ...join, code, aurora: true })
  assert.ok(older?.type === 'room' && older.room.aurora && !older.room.rift)
  const setup = { mode: 'rift', courseId: 'night', laps: 2 }
  const pick = { type: 'setSetup', setup, setupVersion: 1 }
  assert.deepEqual(request('', { ...pick, requestId: '2' }), {
    type: 'error',
    requestId: '2',
    code: 'incompatible',
  })
  request('a', { type: 'leave', requestId: '3' })
  open('b')
  request('b', { ...join, code, ...support })
  const confirmed = request('', { ...pick, requestId: '3' })
  const guest = replies.get('b')
  assert.ok(confirmed?.type === 'room' && guest?.type === 'room' && guest.room.rift)
  assert.deepEqual(guest.room.setup, setup)
})

test('only the in-process host can create a room, and only once per hosted lobby', () => {
  const { lobby, replies, request, open } = hostGame()
  lobby.open('fake', '')
  assert.equal(replies.get('fake'), null)
  assert.equal(request('fake', create), undefined)
  open('a')
  const forbidden = { type: 'error', requestId: '1', code: 'forbidden' }
  assert.deepEqual(request('a', create), forbidden)
  const owner = request('', create)
  assert.ok(owner?.type === 'room' && owner.room.hostId === owner.playerId)
  assert.equal(owner.room.code, '004321')
  assert.deepEqual(request('a', { ...create, requestId: '2' }), { ...forbidden, requestId: '2' })
  assert.equal(request('', { type: 'leave', requestId: '2' })?.type, 'left')
  lobby.tick()
  assert.deepEqual(request('', { ...create, requestId: '3' }), { ...forbidden, requestId: '3' })
})

test('local hosting preserves room code checks, host controls, reconnection and token rotation', () => {
  const { lobby, replies, request, open } = hostGame()
  const owner = request('', create)
  assert.ok(owner?.type === 'room' && owner.token)
  const code = owner.room.code
  open('a')
  assert.deepEqual(request('a', { ...join, code: '000000', requestId: '1' }), {
    type: 'error',
    requestId: '1',
    code: 'notFound',
  })
  const driver = request('a', { ...join, code })
  assert.ok(driver?.type === 'room' && driver.token)
  assert.equal(driver.room.hostId, owner.playerId)
  assert.notEqual(driver.token, owner.token)
  assert.deepEqual(request('a', { type: 'start', setupVersion: 1, requestId: '3' }), {
    type: 'error',
    requestId: '3',
    code: 'forbidden',
  })
  lobby.close('a')
  const status = replies.get('')
  assert.ok(status?.type === 'room' && !status.room.members[1].online)
  open('b')
  const resume = { type: 'resume', token: driver.token, requestId: '1' }
  const restored = request('b', resume)
  assert.ok(restored?.type === 'room' && restored.token)
  assert.equal(restored.playerId, driver.playerId)
  assert.notEqual(restored.token, driver.token)
  open('c')
  assert.deepEqual(request('c', resume), { type: 'error', requestId: '1', code: 'expired' })
  assert.equal(request('c', { ...resume, token: restored.token, requestId: '2' })?.type, 'room')
  assert.equal(replies.get('b'), null)
  assert.equal(request('b', { type: 'leave', requestId: '4' }), undefined)
})
