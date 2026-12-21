import test from 'node:test'
import assert from 'node:assert/strict'
import { standardCourses } from '../src/game/catalog'
import { completeRound, newSeason, restoreSeason, standings } from '../src/game/championship'
import { defaultProfile, finishEvent, loadProfile } from '../src/game/profile'
import { Race } from '../src/game/race'
import { expertDriver } from './driver'

test('a full season survives restarts and registers the title and bonus exactly once', () => {
  let p = defaultProfile(),
    data = ''
  const storage = {
    getItem: () => data,
    setItem: (_k: string, s: string) => {
      data = s
    },
  }
  p.cup = newSeason(0, 1)
  const standalone = structuredClone(p.event)
  for (const course of standardCourses.keys()) {
    const race = new Race({ course, difficulty: 0, mode: 'race', laps: 1 }, 1)
    assert.equal(completeRound(p, race), 0)
    const driver = expertDriver()
    while (!race.result && race.elapsed < 150) race.step(driver(race))
    assert.ok(race.result)
    assert.equal(race.position, 1)
    const bonus = completeRound(p, race)
    const xp = p.xp
    const reward = finishEvent(p, race.result, race.length, storage, bonus)
    assert.equal(bonus, course === 3 ? 500 : 0)
    assert.equal(xp + reward.xp, p.xp)
    assert.equal(completeRound(p, race), 0)
    const frozen = structuredClone(p)
    p = loadProfile(false, storage)
    assert.deepEqual(frozen, p)
    assert.deepEqual(standalone, p.event)
    assert.equal(p.cup!.rounds.length, course + 1)
    assert.equal(p.stats.starts, course + 1)
    assert.equal(standings(p.cup!)[0].total, 10 * (course + 1))
  }
  assert.deepEqual(p.championships, [1, 0, 0])
  assert.deepEqual(p.bestPoints, [40, 0, 0])
})

test('countback uses wins and then latest result, with no player priority', () => {
  const c = newSeason(1, 0)
  c.rounds.push([0, 1, 2, 3, 4, 5], [1, 0, 2, 3, 4, 5])
  assert.deepEqual(
    standings(c).map(d => d.id),
    [1, 0, 2, 3, 4, 5]
  )
  c.rounds = [
    [2, 0, 1, 3, 4, 5],
    [3, 1, 0, 2, 4, 5],
    [1, 0, 2, 3, 5, 4],
    [0, 2, 1, 4, 3, 5],
  ]
  const t = standings(c)
  assert.deepEqual(t[0].scores, [7, 5, 7, 10])
  // 1st + 5th ties 2nd + 3rd. The winner outranks the driver who finished
  // ahead on the most recent round.
  c.rounds = [
    [1, 0, 2, 3, 4, 5],
    [3, 4, 0, 5, 1, 2],
  ]
  const a = standings(c)
  assert.equal(a.find(d => d.id === 0)?.total, 12)
  assert.equal(a.find(d => d.id === 1)?.total, 12)
  assert.ok(a.findIndex(d => d.id === 1) < a.findIndex(d => d.id === 0))
  // Both have one win and 20 points. More second places break the tie.
  c.rounds = [
    [0, 2, 1, 3, 4, 5],
    [2, 3, 1, 0, 4, 5],
    [1, 0, 3, 2, 4, 5],
  ]
  const b = standings(c)
  assert.equal(b.find(d => d.id === 0)?.total, 20)
  assert.equal(b.find(d => d.id === 1)?.total, 20)
  assert.ok(b.findIndex(d => d.id === 0) < b.findIndex(d => d.id === 1))
})

test('unrelated results and invalid orders never change a saved championship', () => {
  const p = defaultProfile()
  p.cup = newSeason(0, 2)
  const race = new Race({ ...p.event, laps: 1 }, 1)
  const driver = expertDriver()
  while (!race.result && race.elapsed < 95) race.step(driver(race))
  assert.ok(race.result)
  assert.equal(completeRound(p, race), 0)
  assert.deepEqual(p.cup.rounds, [])
  for (const rounds of [[[1, 2, 3, 4, 5, 5]], [[]], [[0, 1, 2, 3, 4, 6]], ['123'], [null]]) {
    assert.equal(restoreSeason({ ...p.cup, rounds }), null)
  }
  assert.equal(restoreSeason({ ...p.cup, difficulty: 1.5 }), null)
  assert.equal(restoreSeason({ ...p.cup, model: -1 }), null)
})
