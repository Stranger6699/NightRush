import assert from 'node:assert/strict'
import test from 'node:test'
import { Race } from '../src/game/race'
import { lapPercent, riftReadout } from '../src/ui/riftHud'

const setup = { mode: 'rift', course: 0, difficulty: 1, laps: 3 } as const

test('lap percentage and rift cues follow the displayed track in both seek directions', () => {
  const r = new Race(setup, 0, undefined, { powerSeed: 4 })
  const route = r.rift!
  const p = r.player
  assert.equal(lapPercent(2.3 - 2), 30)
  assert.equal(lapPercent(-0.01), 0)
  assert.equal(lapPercent(1.01), 100)
  for (const gate of [...route.gates].reverse()) {
    route.restore(p, gate.index)
    r.lap = Math.floor(gate.progress) + 1
    p.speed = 72
    p.s = gate.s - 300
    assert.equal(riftReadout(r)?.approach, undefined)
    p.s = gate.s - 38.5
    const cue = riftReadout(r)?.approach
    assert.equal(cue?.target, gate.to.course.name)
    assert.equal(cue?.metres, 39)
    assert.ok(cue.proximity > 0 && cue.proximity < 1)
    r.wrongWay = true
    assert.equal(riftReadout(r)?.approach, undefined)
    r.wrongWay = false
    p.s = gate.s
    const percent = riftReadout(r)!.percent
    assert.equal(percent, lapPercent(gate.progress % 1))
    route.cross(p)
    assert.deepEqual(riftReadout(r), { percent, approach: undefined })
  }
  assert.equal(riftReadout(new Race({ ...setup, mode: 'race' }, 0)), undefined)
})
