import { cars, courses, difficultyNames, type Mode } from '../src/game/catalog'
import { Race, STEP } from '../src/game/race'
import { idleInput } from '../src/game/vehicle'
import { expertDriver, keyboardDriver, testDriver } from '../tests/driver'

// Run with node --import tsx scripts/balance.ts
// --all repeats the race cases at one, two and three laps.
// --details prints per-course results including the closest AI's estimated gap.
const details = process.argv.includes('--details')
const laps = process.argv.includes('--all') ? [1, 2, 3] : [2]
type Style = '无人转向' | '手柄' | '漂移' | '新手' | '键盘'

function simulate(mode: Mode, course: number, model: number, difficulty: number, laps: number, style: Style) {
  const race = new Race({ mode, course, laps, difficulty }, model)
  const seed = 32415 + 217 * model + 93 * course
  const noSteer = { ...idleInput(), gas: 1, nitro: true }
  const drive =
    style === '无人转向'
      ? () => noSteer
      : style === '手柄'
        ? expertDriver()
        : style === '漂移'
          ? (r: Race) => testDriver(r, true)
          : keyboardDriver(seed, style === '新手')
  const assist = style === '无人转向' ? 2 : 1
  let nearby = 0
  while (!race.result && race.elapsed < 130 * laps) {
    race.step(drive(race), assist)
    if (race.rivals.some(r => Math.abs(r.s - race.player.s) < 60)) nearby += STEP
  }
  const result = race.result
  if (!result) throw new Error(`DNF ${mode}, course ${course}, model ${model}, driver ${style}`)
  const gap = Math.min(
    ...race.rivals.map(
      rival => (rival.finish || race.elapsed + (race.length - rival.s) / Math.max(30, rival.speed)) - result.total
    )
  )
  const event = mode === 'race' ? difficultyNames[difficulty] + laps + '圈' : mode === 'time' ? '计时' : '漂移'
  const row = {
    event,
    style,
    course: courses[course].name,
    car: cars[model].code,
    total: result.total,
    medal: result.medal,
    place: result.position,
    gap,
    near: (nearby * 100) / result.total,
    kmh: result.maxSpeed,
    score: result.score,
    hits: result.hits,
    pads: result.pads,
    passes: result.overtakes,
  }
  if (details) {
    const metric =
      mode === 'race'
        ? `P${row.place} Δ${gap.toFixed(2)}s ${row.passes}次超车`
        : mode === 'time'
          ? `${row.kmh} km/h`
          : `${row.score} 分`
    console.log(
      row.course,
      row.car,
      event,
      style,
      result.total.toFixed(2) + 's',
      metric,
      row.hits + '次碰撞',
      row.pads + '条加速带'
    )
  }
  return row
}

function summary(mode: Mode, difficulty: number, laps: number, style: Style) {
  type Row = ReturnType<typeof simulate>
  const rows: Row[] = []
  for (const course of courses.keys())
    for (const model of cars.keys()) {
      rows.push(simulate(mode, course, model, difficulty, laps, style))
    }
  const mean = (metric: (row: Row) => number) =>
    (rows.reduce((sum, row) => sum + metric(row), 0) / rows.length).toFixed(1)
  return {
    赛制: rows[0].event,
    输入: style,
    场次: rows.length,
    金牌: rows.filter(r => r.medal === 3).length,
    奖牌: rows.filter(r => r.medal > 0).length,
    平均碰撞: mean(r => r.hits),
    平均加速带: mean(r => r.pads),
    平均超车: mode === 'race' ? mean(r => r.passes) : '—',
    近距离竞逐: mode === 'race' ? mean(r => r.near) + '%' : '—',
  }
}

const rows = [summary('time', 1, 1, '无人转向'), summary('time', 1, 1, '手柄'), summary('drift', 1, 1, '漂移')]
for (const n of laps) {
  rows.push(
    summary('race', 0, n, '无人转向'),
    summary('race', 0, n, '新手'),
    summary('race', 1, n, '键盘'),
    summary('race', 2, n, '键盘'),
    summary('race', 2, n, '手柄')
  )
}
console.table(rows)
