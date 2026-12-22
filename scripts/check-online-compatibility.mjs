// Run with node scripts/check-online-compatibility.mjs in a full Git checkout.
// Read pinned sources in memory so this check also works with local edits.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { posix } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { tsImport } from 'tsx/esm/api'

const { supportedVersions } = await tsImport('../server/versions.ts', import.meta.url)
const { Lobby } = await tsImport('../server/lobby.ts', import.meta.url)
const { Simulation } = await tsImport('../src/net/simulation.ts', import.meta.url)
const { PROTOCOL, RULES, carIds } = await tsImport('../src/net/protocol.ts', import.meta.url)
const { standardCourses } = await tsImport('../src/game/catalog.ts', import.meta.url)
const courseIds = standardCourses.map(course => course.id)
const root = fileURLToPath(new URL('../', import.meta.url))
const three = JSON.parse(await readFile(new URL('../node_modules/three/package.json', import.meta.url))).version
const revisions = new Map([
  ['1.2.2-online.1', '53c957a65aece17bcabbd3c19a157558a60d4e11'],
  ['1.2.2-online.2', '318d6a1d467bc35980490ec0a113c922512cb2da'],
  ['1.2.4-online.1', '8e3982e0cb87d1e268f03c872e355e70331b3d71'],
])

function readAt(commit, file) {
  try {
    return execFileSync('git', ['cat-file', 'blob', commit + ':' + file], {
      cwd: root,
      encoding: 'utf8',
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, GIT_ALLOW_PROTOCOL: '', GIT_NO_LAZY_FETCH: '1', GIT_NO_REPLACE_OBJECTS: '1' },
    })
  } catch {
    throw new Error('无法读取 ' + commit + ' 的 ' + file + '。请在有完整 Git 历史的源码仓库中运行此检查。')
  }
}

async function archivedClient(commit) {
  // Track sampling imports Three.js. Do not compare against a silently upgraded spline implementation.
  assert.equal(JSON.parse(readAt(commit, 'package.json')).dependencies.three, three, '历史版 Three.js 版本不同')
  const entry = [
    "export { Simulation } from './src/net/simulation'",
    "export { PROTOCOL, RULES, carIds, courseIds, parseServer } from './src/net/protocol'",
    "export { testDriver, dreamDriver } from './tests/driver'",
  ].join('\n')
  const archive = {
    name: 'archived-client',
    setup(builder) {
      builder.onResolve({ filter: /^archived-client$/ }, () => ({ namespace: 'git', path: 'index.ts' }))
      builder.onResolve({ namespace: 'git', filter: /^\./ }, ({ importer, path }) => ({
        namespace: 'git',
        path: posix.join(posix.dirname(importer), path) + '.ts',
      }))
      builder.onLoad({ namespace: 'git', filter: /.*/ }, ({ path }) => ({
        loader: 'ts',
        resolveDir: root,
        contents: path === 'index.ts' ? entry : readAt(commit, path),
      }))
    },
  }
  const { outputFiles } = await build({
    entryPoints: [archive.name],
    plugins: [archive],
    bundle: true,
    format: 'esm',
    platform: 'node',
    write: false,
  })
  return import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))
}

function handshake(client) {
  const lobby = new Lobby('NightRush')
  let reply
  const peer = lobby.connect('old', m => (reply = client.parseServer(JSON.stringify(m))), assert.fail)
  peer.receive(JSON.stringify({ type: 'hello', protocol: client.PROTOCOL, rules: client.RULES }))
  assert.equal(reply?.type, 'hello')
  assert.equal(reply.rules, client.RULES)
  assert.equal(reply.protocol, client.PROTOCOL)
  peer.receive(JSON.stringify({ type: 'create', name: 'A', car: client.carIds.at(-1), requestId: '1' }))
  assert.equal(reply?.type, 'room')
  const latest = lobby.connect('current', () => {}, assert.fail)
  latest.receive(JSON.stringify({ type: 'hello', protocol: PROTOCOL, rules: RULES }))
  latest.receive(
    JSON.stringify({
      type: 'join',
      code: reply.room.code,
      name: 'B',
      car: 'R7',
      aurora: true,
      danger: true,
      rift: true,
      requestId: '1',
    })
  )
  assert.equal(reply?.room?.members.length, 2)
  assert.equal(reply.room.aurora, undefined)
  assert.equal(reply.room.rift, undefined)
}

function compare(client, car, setup) {
  const old = new client.Simulation(setup, car)
  const current = new Simulation(setup, car)
  const drive = setup.mode === 'dream' ? client.dreamDriver({ falls: true, left: true }) : client.testDriver
  const check = () => {
    assert.deepEqual(current.snapshot(), old.snapshot())
    assert.deepEqual(current.pose(), old.pose())
  }
  try {
    check()
    old.step(0)
    current.step(0)
    for (let tick = 1; tick <= 72_000 && !old.race.player.finish; tick++) {
      if (tick % 4 === 1) {
        const input = drive(old.race)
        old.input(input, 1)
        current.input({ ...input }, 1)
      }
      old.step(tick)
      current.step(tick)
      assert.equal(current.race.player.s, old.race.player.s)
      assert.equal(current.race.player.heading, old.race.player.heading)
      assert.equal(current.race.player.finish, old.race.player.finish)
      if (tick % 240 === 0) check()
    }
    check()
    assert.ok(old.race.player.finish, '未完赛')
    return old.tick
  } catch (error) {
    console.error(client.RULES, car, setup, 'tick', old.tick)
    throw error
  }
}

assert.deepEqual([...revisions.keys()].sort(), supportedVersions.map(v => v.rules).sort(), '请同步联机核验版本表')
assert.deepEqual(supportedVersions.find(v => v.protocol === PROTOCOL && v.rules === RULES)?.cars, carIds)
for (const { rules, protocol, cars } of supportedVersions) {
  const client = await archivedClient(revisions.get(rules))
  assert.equal(client.PROTOCOL, protocol)
  assert.equal(client.RULES, rules)
  assert.deepEqual(client.carIds, cars)
  assert.deepEqual(client.courseIds, courseIds)
  handshake(client)
  let races = 0
  let ticks = 0
  for (const car of cars) {
    for (const courseId of courseIds) {
      for (const laps of [1, 2, 3, 0]) {
        ticks += compare(client, car, { courseId, mode: laps ? 'race' : 'dream', laps: laps || 3 })
        races++
      }
    }
  }
  console.log('PASS', rules, '握手、同房、比赛', races, '场，模拟', ticks, '步')
}
