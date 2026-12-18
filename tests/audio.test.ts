import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { GameAudio, songs } from '../src/audio'
import { defaultSettings } from '../src/game/profile'
import { Race } from '../src/game/race'

test('every selectable track ships as a complete stereo Vorbis loop', () => {
  const meters = [
    [126, 64],
    [147, 64],
    [114, 56],
  ]
  assert.equal(songs.length, meters.length)
  assert.equal(new Set(songs).size, meters.length)
  songs.forEach((title, index) => {
    for (const finale of [false, true]) {
      const file = title.toLowerCase().replaceAll(' ', '-') + (finale ? '-finale.ogg' : '.ogg')
      const data = readFileSync(new URL('../src/audio/music/' + file, import.meta.url))
      assert.equal(data.toString('ascii', 0, 4), 'OggS')
      const head = data.indexOf('\x01vorbis')
      assert.ok(head > 0)
      assert.equal(data[head + 11], 2)
      const sampleRate = data.readUInt32LE(head + 12)
      assert.equal(sampleRate, 44100)
      const tail = data.lastIndexOf('OggS')
      assert.ok(tail > head && (data[tail + 5] & 4) !== 0, 'missing end-of-stream page')
      const samples = Number(data.readBigUInt64LE(tail + 6))
      const [bpm, original] = meters[index]
      const bars = finale ? 24 : original
      assert.ok(Math.abs(samples - (sampleRate * bars * 4 * 60) / bpm) < 1, file)
    }
  })
})

test('the finale starts on the last lap, last sector or final pair, and stays on when reversing', () => {
  const race = new Race({ mode: 'race', course: 0, laps: 2, difficulty: 0 }, 0)
  assert.equal(race.finalStage, false)
  race.lap = 2
  assert.equal(race.finalStage, true)
  const trial = new Race({ ...race.setup, mode: 'time', laps: 1 }, 0)
  trial.sectors.push(15)
  assert.equal(trial.finalStage, false)
  trial.sectors.push(29)
  assert.equal(trial.finalStage, true)
  const survival = new Race({ ...race.setup, mode: 'elimination' }, 0)
  survival.lap = 4
  survival.active.length = 3
  assert.equal(survival.finalStage, false)
  survival.active.length = 2
  assert.equal(survival.finalStage, true)
})

test('an unavailable audio device allows the full race lifecycle', () => {
  const audio = new GameAudio()
  const race = new Race({ mode: 'race', course: 0, laps: 1, difficulty: 0 }, 0)
  audio.configure(defaultSettings())
  audio.unlock()
  audio.ui('start')
  audio.update(race, 'countdown', 1 / 60)
  for (const n of [3, 2, 1, 0]) audio.countdown(n)
  audio.update(race, 'race', 1 / 60)
  audio.event('boost')
  audio.setActive(false)
  audio.update(race, 'paused', 1 / 60)
  audio.setActive(true)
  audio.unlock()
  audio.event('finish', 1)
  audio.update(race, 'result', 1 / 60)
  audio.update(null, 'menu', 1 / 60)
  audio.dispose()
  audio.unlock()
  audio.dispose()
  assert.equal(audio.ready, false)
})
