import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { PaceNotes } from '../src/audio/paceNotes'
import zh from '../src/audio/voice/zh.json'
import en from '../src/audio/voice/en.json'
import { Race } from '../src/game/race'
import { expertDriver } from './driver'

const setup = { mode: 'race', course: 0, difficulty: 1, laps: 2 } as const

test('both offline banks contain every call, with silence between playable slices', () => {
  assert.deepEqual(Object.keys(zh), Object.keys(en))
  for (const [language, bank] of Object.entries({ zh, en })) {
    const file = new URL(`../src/audio/voice/voice-${language}.ogg`, import.meta.url)
    const data = readFileSync(file)
    const header = data.indexOf('\x01vorbis')
    assert.ok(header > 0)
    assert.equal(data[header + 11], 1)
    const rate = data.readUInt32LE(header + 12)
    assert.equal(rate, 24000)
    const tail = data.lastIndexOf('OggS')
    const ms = (Number(data.readBigUInt64LE(tail + 6)) * 1000) / rate
    let end = -100
    for (const [start, duration] of Object.values(bank)) {
      assert.ok(start - end >= 98 && duration > 250 && duration < 2000)
      end = start + duration
    }
    assert.ok(ms - end >= 98 && ms - end <= 102)
    for (let i = 60; i <= 190; i += 10) assert.ok('m' + i in bank)
  }
})

test('the current HUD distance is rounded once, with a shorter call for a tight approach', () => {
  const r = new Race(setup, 0, undefined, { online: true })
  const notes = new PaceNotes(r)
  const first = r.track.turns[0]
  r.player.speed = 64
  r.player.s = first.s - 152
  r.turn = { ...first, distance: 152 }
  assert.deepEqual(notes.next(zh), { prefix: 'm150', cue: 'right1' })
  notes.interruptTurn()
  assert.deepEqual(notes.next(zh), { cue: 'right1' })
  const saved = r.captureDrive()
  r.restoreDrive(saved)
  assert.equal(notes.next(zh), undefined)
  r.turn = { ...first, s: first.s + 1e-7, distance: 152 }
  assert.equal(notes.next(en), undefined)
  r.player.s += r.track.length + 78
  r.turn = { ...first, s: first.s + r.track.length, distance: 74 }
  assert.deepEqual(notes.next(zh), { cue: 'right1' })
  r.turn.s += r.track.length
  assert.equal(notes.next(zh), undefined)
})

test('at race pace both languages cover every turn on all five courses, without repeating linked bends', () => {
  for (const bank of [zh, en]) {
    for (const course of [0, 1, 2, 3, 4]) {
      const r = new Race({ ...setup, course, laps: 1 }, 2, undefined, { online: true })
      const drive = expertDriver()
      const notes = new PaceNotes(r)
      const heard: string[] = []
      let available = 0
      let linked = false
      for (let tick = 0; tick < 240 * 120 && !r.result; tick++) {
        r.step(drive(r))
        // Poll at 30 Hz and allow each phrase to finish on the audio clock.
        if (tick % 4 || r.elapsed < available) continue
        const call = notes.next(bank)
        if (!call) continue
        const { cue, prefix } = call
        available = r.elapsed + 0.14 + bank[cue][1] / 1000 + (prefix ? bank[prefix][1] / 1000 + 0.045 : 0)
        if (prefix) assert.ok(Math.abs(Number(prefix.slice(1)) - r.turn!.distance) <= 5)
        linked ||= cue.startsWith('into_')
        heard.push(cue.replace('into_', ''))
      }
      assert.ok(r.result)
      assert.ok(linked)
      assert.deepEqual(heard, [...r.track.turns.map(t => (t.k < 0 ? 'left' : 'right') + t.grade), 'finish'])
      assert.equal(notes.next(bank), undefined)
    }
  }
})

test('danger calls give the safe side first and do not replay after braking', () => {
  const r = new Race({ ...setup, course: 4, danger: true }, 0)
  const notes = new PaceNotes(r)
  r.player.speed = 55
  r.player.s = 150
  r.turn = { ...r.track.turns[0], distance: 99 }
  assert.deepEqual(notes.next(zh), { cue: 'iceLeft' })
  assert.deepEqual(notes.next(zh), { cue: 'left2' })
  r.player.s -= 5
  assert.equal(notes.next(zh), undefined)
  r.turn = undefined
  r.player.s = 1000
  assert.deepEqual(notes.next(zh), { cue: 'iceRight' })
  r.player.s = 1590
  assert.deepEqual(notes.next(zh), { cue: 'ice' })
})

test('rifts cut off linked calls and a shorter destination starts its own sequence of turns', () => {
  for (const bank of [zh, en]) {
    const r = new Race({ ...setup, mode: 'rift' }, 0, undefined, { powerSeed: 4 })
    const notes = new PaceNotes(r)
    const first = r.rift!.gates[0]
    const p = r.player
    p.speed = 55
    const call = (s: number) => {
      r.turn = { ...r.track.turns[0], s, distance: 144 }
      p.s = s - 144
      return notes.next(bank)
    }
    assert.ok(call(first.s - 60))
    assert.equal(call(first.s + 1), undefined)
    const after = first.targetS + 155
    assert.ok(after < first.s - 60)
    p.s = first.s
    r.rift!.cross(p)
    assert.ok(call(after))
    assert.equal(call(after), undefined)
    // A short pair of bends would normally be called together. The
    // second bend here is on the part of the original road we skip.
    const pair = new Race({ ...setup, mode: 'rift' }, 0, undefined, { powerSeed: 9 })
    const gate = pair.rift!.gates[0]
    const next = pair.track.turns.find(t => t.s > gate.s)!
    const linked = new PaceNotes(pair)
    pair.player.speed = 60
    pair.player.s = next.s - 95
    const s = gate.s - 4
    pair.turn = { ...next, s, distance: s - pair.player.s }
    assert.ok(linked.next(bank))
    assert.equal(linked.next(bank), undefined)
  }
})

test('dream calls use actual surface transitions and both gap routes, and stop during rescue', () => {
  const r = new Race({ ...setup, mode: 'dream' }, 0)
  const notes = new PaceNotes(r)
  r.player.speed = 80
  const { wall, ceiling, descent, home, gaps } = r.dream!.layout
  r.lap = 3
  const check = (local: number) => {
    r.player.s = 2 * r.track.length + local
    return notes.next(zh)?.cue
  }
  assert.equal(check(wall.start - 230), 'wall')
  assert.equal(check(gaps[0].warning), 'gapRight')
  r.player.rescueRemaining = 0.4
  assert.equal(check(ceiling.start - 235), undefined)
  r.player.rescueRemaining = 0
  assert.equal(check(ceiling.start - 220), 'invert')
  assert.equal(check(descent.start - 210), 'side')
  assert.equal(check(gaps[1].warning), 'gapCenter')
  assert.equal(check(home.start - 200), 'level')
})

test('ignore brief spins, stale turns, stationary cars and finished drivers', () => {
  const r = new Race(setup, 0)
  const notes = new PaceNotes(r)
  r.turn = { ...r.track.turns[0], distance: 50 }
  assert.equal(notes.next(zh), undefined)
  r.player.speed = 95
  r.wrongWay = true
  assert.equal(notes.next(zh), undefined)
  r.elapsed = 0.55
  assert.deepEqual(notes.next(zh), { cue: 'wrong' })
  r.elapsed = 12
  assert.equal(notes.next(zh), undefined)
  r.wrongWay = false
  assert.equal(notes.next(zh), undefined)
  r.turn = { ...r.track.turns[1], distance: 185 }
  r.player.finish = 42
  assert.equal(notes.next(zh), undefined)
})
