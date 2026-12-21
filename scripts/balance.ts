import {
  cars,
  competitive,
  courses,
  coursesFor,
  difficultyNames,
  dreamLaps,
  opponents,
  type Mode,
} from '../src/game/catalog'
import { Race, STEP } from '../src/game/race'
import { idleInput } from '../src/game/vehicle'
import { dreamDriver, expertDriver, keyboardDriver, testDriver } from '../tests/driver'

// Run with node --import tsx scripts/balance.ts
// --all repeats the race cases at one, two and three laps.
// --formats runs the head-to-head and elimination cases instead.
// --dream compares the wide lane, two deliberate falls and an expert left-pad run.
// --details prints per-course results including the closest AI's estimated gap.
const details = process.argv.includes('--details')
const laps = process.argv.includes('--all') ? [1, 2, 3] : [2]
type Style = '无人转向' | '手柄' | '漂移' | '新手' | '键盘' | '走右侧' | '两次失足' | '手柄左带'

function driver(style: Style, seed: number) {
  if (style === '手柄左带') return dreamDriver({ expert: true, left: true })
  if (style === '走右侧' || style === '两次失足') {
    const falls = style === '两次失足'
    return dreamDriver({ falls, left: falls, sign: true })
  }
  if (style === '无人转向') {
    const pedals = { ...idleInput(), gas: 1, nitro: true }
    return () => pedals
  }
  if (style === '手柄') return expertDriver()
  if (style === '漂移') return (r: Race) => testDriver(r, true)
  return keyboardDriver(seed, style === '新手')
}

function simulate(
  mode: Mode,
  course: number,
  model: number,
  difficulty: number,
  laps: number,
  style: Style,
  rival?: number
) {
  const race = new Race({ mode, course, laps, difficulty, rival }, model)
  const seed = 32415 + 217 * model + 93 * course
  const drive = driver(style, seed)
  const assist = style === '无人转向' ? 2 : 1
  let nearby = 0
  while (!race.result && race.elapsed < Math.max(130, race.track.length / 35) * laps) {
    race.step(drive(race), assist)
    if (
      !race.player.rescueRemaining &&
      race.rivals.some(r => !r.eliminatedAt && !r.rescueRemaining && Math.abs(r.s - race.player.s) < 60)
    )
      nearby += STEP
  }
  const result = race.result
  if (!result) throw new Error(`DNF ${mode}, course ${course}, model ${model}, driver ${style}`)
  const gap =
    mode === 'race' || mode === 'dream'
      ? Math.min(
          ...race.rivals.map(
            rival =>
              (rival.finish || race.elapsed + (race.length - rival.s) / Math.max(30, rival.speed)) - result.total
          )
        )
      : 0
  const level = difficultyNames[difficulty]
  const event = {
    race: level + laps + '圈',
    dream: '梦境 · ' + level,
    time: '计时',
    drift: '漂移',
    elimination: '淘汰 · ' + level,
    duel: '对决 · ' + level + laps + '圈',
  }[mode]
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
    rescues: result.dream?.rescues ?? 0,
  }
  if (details) {
    const metric =
      mode === 'duel'
        ? race.rivals[0].name + ' P' + row.place + ' Δ' + race.duelGap.toFixed(2) + 'm'
        : mode === 'elimination'
          ? 'P' + row.place + ' ' + result.distance.toFixed(1) + 'm'
          : mode === 'race' || mode === 'dream'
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
      mode === 'dream' ? metric + ' ' + row.rescues + '次救援' : metric,
      row.hits + '次碰撞',
      row.pads + '条加速带'
    )
  }
  return row
}

function summary(mode: Mode, difficulty: number, laps: number, style: Style) {
  type Row = ReturnType<typeof simulate>
  const rows: Row[] = []
  for (const course of coursesFor(mode).keys())
    for (const model of cars.keys()) {
      if (mode === 'duel')
        for (const i of opponents.keys()) rows.push(simulate(mode, course, model, difficulty, laps, style, i + 1))
      else rows.push(simulate(mode, course, model, difficulty, laps, style))
    }
  const mean = (metric: (row: Row) => number) =>
    (rows.reduce((sum, row) => sum + metric(row), 0) / rows.length).toFixed(1)
  return {
    赛制: rows[0].event,
    输入: style,
    场次: rows.length,
    ...(mode === 'dream'
      ? {
          胜场: rows.filter(r => r.place === 1).length,
          平均名次: mean(r => r.place),
          平均救援: mean(r => r.rescues),
        }
      : { 金牌: rows.filter(r => r.medal === 3).length, 奖牌: rows.filter(r => r.medal > 0).length }),
    平均碰撞: mean(r => r.hits),
    平均加速带: mean(r => r.pads),
    平均超车: competitive(mode) ? mean(r => r.passes) : '—',
    近距离竞逐: competitive(mode) ? mean(r => r.near) + '%' : '—',
  }
}

const rows = []
if (process.argv.includes('--dream')) {
  for (const level of difficultyNames.keys()) {
    for (const style of ['走右侧', '两次失足', '手柄左带'] as const)
      rows.push(summary('dream', level, dreamLaps, style))
  }
} else if (process.argv.includes('--formats')) {
  for (const [level, style] of [
    [0, '新手'],
    [1, '键盘'],
    [2, '键盘'],
    [2, '手柄'],
  ] as const)
    rows.push(
      summary('duel', level, 1, style),
      summary('duel', level, 2, style),
      summary('elimination', level, 1, style)
    )
} else {
  rows.push(summary('time', 1, 1, '无人转向'), summary('time', 1, 1, '手柄'), summary('drift', 1, 1, '漂移'))
  for (const n of laps) {
    rows.push(
      summary('race', 0, n, '无人转向'),
      summary('race', 0, n, '新手'),
      summary('race', 1, n, '键盘'),
      summary('race', 2, n, '键盘'),
      summary('race', 2, n, '手柄')
    )
  }
}
console.table(rows)
