import assert from 'node:assert/strict'
import test from 'node:test'
import { dreamSetup } from '../src/game/catalog'
import { dreamGaps, dreamRescueOffset, dreamRescueSeconds } from '../src/game/dream'
import { Race } from '../src/game/race'
import { dreamRoute, setLanguage } from '../src/i18n'
import { dreamReadout } from '../src/ui/dreamHud'

function frame(race: Race, lap: number, metres: number, offset = 0) {
  race.lap = lap
  race.player.place((lap - 1) * race.track.length + metres, offset)
  return dreamReadout(race, false)!
}

test('dream HUD follows the displayed lap and never replaces a regular race HUD', () => {
  assert.equal(dreamReadout(new Race({ ...dreamSetup(), mode: 'race' }, 0), false), undefined)
  const race = new Race(dreamSetup(), 0)
  setLanguage('zh')
  const first = frame(race, 1, 320)
  assert.equal(first.stage, '现实')
  assert.equal(first.turn, undefined)
  assert.equal(first.gap, undefined)
  const wall = frame(race, 2, 230)
  assert.equal(wall.stage, '失重')
  assert.deepEqual(wall.turn, { name: '上墙', to: 90, distance: 220 })
  assert.equal(frame(race, 2, 690).gap, undefined)
  assert.equal(frame(race, 3, 0).stage, '崩坏')
  assert.equal(frame(race, 3, -2).angle, 0)
  race.dream!.awake = true
  assert.equal(frame(race, 3, race.track.length).stage, '醒来')
  setLanguage('en')
  assert.equal(dreamReadout(race, false)?.stage, 'Wake up')
  assert.equal(dreamRoute('right'), 'Right')
  assert.equal(dreamRoute('left'), 'Left')
})

test('safe lane meter switches on the exact boundary, including on a backward seek', () => {
  const race = new Race(dreamSetup(), 0)
  assert.equal(frame(race, 3, 319.99).gap, undefined)
  const first = frame(race, 3, 320, 1.5).gap!
  assert.equal(first.either, false)
  assert.equal(first.distance, 355)
  assert.equal(first.side, 'right')
  assert.equal(first.car, first.right)
  assert.equal(first.left, 0)
  assert.equal(frame(race, 3, 675, 1.49).gap?.side, null)
  assert.equal(frame(race, 3, 740, 1.5).gap?.distance, 0)
  assert.equal(frame(race, 3, 740.01).gap, undefined)
  assert.equal(frame(race, 3, 1979.99).gap, undefined)
  const second = frame(race, 3, 1980, -3).gap!
  assert.equal(second.either, true)
  assert.equal(second.distance, 340)
  assert.equal(second.car, second.left)
  assert.equal(second.side, 'left')
  assert.equal(frame(race, 3, 2320, -2.99).gap?.side, null)
  assert.equal(frame(race, 3, 2390, 1.5).gap?.side, 'right')
  assert.equal(frame(race, 3, 2390.01).gap, undefined)
  race.wrongWay = true
  const reverse = frame(race, 3, 2380, -4)
  assert.equal(reverse.gap?.side, 'left')
  assert.equal(reverse.turn, undefined)
})

test('rescue replaces the cues until landing, then both routes get a fresh warning', () => {
  const race = new Race(dreamSetup(), 0)
  for (const gap of dreamGaps) {
    race.dream!.rescues++
    race.dream!.rescueRemaining = dreamRescueSeconds
    const rescue = frame(race, 3, gap.start)
    assert.equal(rescue.rescue, true)
    assert.equal(rescue.rescues, gap.id)
    assert.equal(rescue.turn, undefined)
    assert.equal(rescue.gap, undefined)
    race.dream!.rescueRemaining = 0
    const landing = frame(race, 3, gap.respawn, dreamRescueOffset)
    assert.equal(landing.rescue, false)
    assert.equal(landing.gap?.distance, gap.start - gap.respawn)
    assert.equal(landing.gap?.side, 'right')
  }
})

test('reduced motion uses a fixed surface icon and retains the same preview and gap guidance', () => {
  const race = new Race(dreamSetup(), 0)
  setLanguage('en')
  for (const [metres, angle] of [
    [480, 0],
    [570, 90],
    [1980, 180],
  ]) {
    const live = frame(race, 3, metres, -3)
    assert.notEqual(live.angle, angle)
    assert.deepEqual(dreamReadout(race, true), { ...live, angle })
    assert.deepEqual(dreamReadout(race, false), live)
  }
  assert.equal(frame(race, 3, 1150).turn?.name, 'Inverted')
  assert.equal(frame(race, 3, 2290).turn?.name, 'Level')
})
