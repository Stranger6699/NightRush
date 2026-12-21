import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { GameAudio, songs } from '../src/audio'
import { debrisSound } from '../src/audio/storm'
import { rockAt, rockBounces, rockfalls, summitSlide } from '../src/game/auroraDanger'
import { stormStrength } from '../src/game/auroraWeather'
import { trackFor } from '../src/game/track'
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

test('storm sound follows shelter, rock position and the active summit slide', () => {
  const track = trackFor(4)
  for (const [start, end] of track.course.tunnels) {
    const s = ((start + end) / 2) * track.length
    assert.equal(stormStrength(track, s, 8), 0)
    assert.equal(stormStrength(track, s + track.length, 3), 0)
  }
  assert.ok(stormStrength(track, 0, 3) > 0.3)
  const { s, side } = rockfalls[0]
  const rock = rockAt(rockfalls[0], rockfalls[0].phase + 2)!
  const contact = rockfalls[0].phase + 2 - rock.age + rockBounces[0] + 0.001
  const hit = debrisSound(s, contact)!
  assert.equal(Math.sign(hit.pan), side)
  assert.ok(hit.bass > 2 * debrisSound(s, contact + 0.6)!.bass)
  assert.equal(debrisSound(s - 200, contact), undefined)
  assert.equal(debrisSound(summitSlide.start, 0), undefined)
  assert.ok(debrisSound(summitSlide.start, 10)!.bass > 0.5)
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
