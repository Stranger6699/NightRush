// Same grid and driver decisions as the V1.1 two-lap reference. Run before and
// after a rules change. --record also saves the actual 120 Hz input streams,
// --replay uses those streams without correcting for a different racing line.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { cars, courses } from '../src/game/catalog'
import { Race } from '../src/game/race'
import { idleInput, type Input } from '../src/game/vehicle'
import { keyboardDriver } from '../tests/driver'

const output = '.qa/driving'
const record = process.argv.includes('--record')
const replay = process.argv.includes('--replay')
const rounds = Number(process.env.ROUNDS ?? 6)
const grid = [1, 2, 3, 4, 5]
if (record) mkdirSync(output, { recursive: true })
type Change = [number, Input]

function run(model: number, course: number, round: number, novice: boolean) {
  const seed = 32415 + 217 * model + 93 * course + 7919 * round
  const path = output + '/' + seed + (novice ? '-novice' : '') + '.json'
  const race = new Race({ course, mode: 'race', difficulty: 1, laps: 2 }, model, undefined, { grid })
  const drive = keyboardDriver(seed, novice)
  const stream: Change[] = replay ? JSON.parse(readFileSync(path, 'utf8')) : []
  let input = idleInput(),
    tick = 0,
    index = 0,
    near = 0,
    second = 0,
    changes = 0
  while (!race.result && race.elapsed < Math.max(260, race.length / 35)) {
    if (replay) {
      if (stream[index]?.[0] === tick) input = stream[index++][1]
    } else {
      const next = drive(race)
      if (record && input !== next) stream.push([tick, next])
      input = next
    }
    const position = race.position
    race.step(input, 1)
    if (race.lap === 2) {
      second++
      if (position !== race.position) changes++
      if (race.rivals.some(r => Math.abs(r.s - race.player.s) < 60)) near++
    }
    tick++
  }
  if (record) writeFileSync(path, JSON.stringify(stream), { flag: 'wx' })
  return {
    seed,
    course,
    model,
    novice,
    near: near / Math.max(1, second),
    changes,
    hits: race.hits,
    position: race.result?.position,
    total: race.result?.total,
  }
}

for (const novice of [false, true]) {
  const rows = []
  for (const course of courses.keys())
    for (const model of cars.keys()) for (let i = 0; i < rounds; i++) rows.push(run(model, course, i, novice))
  const average = (f: (r: (typeof rows)[number]) => number) => rows.reduce((sum, r) => sum + f(r), 0) / rows.length
  console.log(novice ? '新手' : '键盘', {
    races: rows.length,
    near: (100 * average(r => r.near)).toFixed(1) + '%',
    changes: rows.filter(r => r.changes > 0).length,
    hits: average(r => r.hits).toFixed(2),
    wins: rows.filter(r => r.position === 1).length,
    finished: rows.filter(r => r.total).length,
    first: rows[0],
  })
  if (record)
    writeFileSync(output + (novice ? '/novice.json' : '/keyboard.json'), JSON.stringify(rows), { flag: 'wx' })
}
