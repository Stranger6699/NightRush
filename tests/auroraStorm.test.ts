import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3, Vector4 } from 'three'
import { icePatches, rockAt, rockClearance, rockfalls, summitSlide } from '../src/game/auroraDanger'
import { stormStrength, stormWind } from '../src/game/auroraWeather'
import { courses } from '../src/game/catalog'
import { Race } from '../src/game/race'
import { RaceTape } from '../src/game/replay'
import { trackFor } from '../src/game/track'
import { Vehicle } from '../src/game/vehicle'
import { warningBoards, warningSites } from '../src/graphics/auroraWarnings'
import { rockContact } from '../src/graphics/rockContact'
import { routeLamps } from '../src/graphics/routeLighting'
import { testDriver } from './driver'

const track = trackFor(courses.findIndex(c => c.id === 'aurora'))

test('a glancing hit chips the rock at the chassis, keeps the chase view clear and survives a seek', () => {
  const race = new Race({ course: track.index, mode: 'race', laps: 2, difficulty: 1, danger: true }, 0)
  const tape = new RaceTape(race)
  while (race.elapsed < 13) {
    race.step(testDriver(race))
    tape.capture(race)
  }
  const hit = race.events.find(e => e.type === 'impact' && Math.abs(e.distance - rockfalls[0].s) < 6)!
  assert.ok(hit)
  const viewAt = (t: number) => {
    const { all, player } = tape.seek(t)
    const rock = rockAt(rockfalls[0], t)!
    const state = player.captureDrive()
    const contact = rockContact(all, rock)
    assert.deepEqual(player.captureDrive(), state)
    if (contact?.car === player) {
      assert.ok(contact.radius <= rockClearance(player, player.s, player.offset, rock).distance)
      assert.ok(contact.right > 0)
      return contact.loss
    }
  }
  const peak = viewAt(hit.time + 0.083)
  assert.ok(peak && peak > 0.3 && peak < 0.75)
  assert.ok(viewAt(hit.time + 0.2))
  assert.equal(viewAt(hit.time - 0.03), undefined)
  assert.equal(viewAt(hit.time + 0.4), undefined)
  // The following driver can strike the same rock after the player clears.
  const later = tape.view
  assert.equal(rockContact([later.player], rockAt(rockfalls[0], later.elapsed)!)?.loss, undefined)
  assert.equal(viewAt(hit.time + 0.083), peak)
})

test('a stopped car splits a stone, leaving the same hazard for another driver after it passes', () => {
  const player = new Vehicle(track, 0, 0, 'driver')
  const other = new Vehicle(track, 0, 1, 'rival')
  const rock = rockAt(rockfalls[0], 12.475)!
  const original = { ...rock }
  player.place(rock.s - 6, rock.offset)
  other.place(rock.s, -5)
  assert.equal(rockContact([player, other], rock), undefined)
  player.place(rock.s, rock.offset)
  const stopped = rockContact([player, other], rock)!
  assert.ok(stopped.radius < 0.2 && stopped.loss > 0.85)
  player.place(rock.s + 6, rock.offset)
  player.damageRight = player.damageLeft = 0.6
  assert.ok(rockContact([player, other], rock))
  assert.equal(rockContact([other, player], rock), undefined)
  assert.deepEqual(rock, original)
})

test('wind continues from countdown and gives the same flake trajectories after a seek', () => {
  const a = new Vector4(),
    b = new Vector4(),
    velocity = new Vector4()
  const dt = 0.0001
  for (const time of [-3.2, -0.001, 0, 1, 97.1, 579.8, 15, 0]) {
    stormWind(time - dt, a)
    stormWind(time + dt, b)
    stormWind(time, velocity)
    assert.ok(Math.abs((b.x - a.x) / (2 * dt) - velocity.z) < 1e-5)
    assert.ok(Math.abs((b.y - a.y) / (2 * dt) - velocity.w) < 1e-5)
    assert.ok(velocity.z > 0 && velocity.z < 20)
    assert.ok(Math.abs(velocity.w) < 10)
    assert.deepEqual(stormWind(time, a), velocity)
  }
})

test('both bores shelter the player with a continuous gust fade on every lap', () => {
  for (const [start, end] of track.course.tunnels) {
    const enter = start * track.length
    const exit = end * track.length
    for (const t of [0, 47, 118.4]) {
      assert.equal(stormStrength(track, enter + 19, t), 0)
      assert.equal(stormStrength(track, exit - 19, t), 0)
      const at = (s: number) => stormStrength(track, s, t)
      for (let i = -10; i <= 18; i++) {
        assert.ok(at(enter + i) >= at(enter + i + 1) - 0.001)
        assert.ok(at(exit - i) >= at(exit - i - 1) - 0.001)
        assert.ok(Math.abs(at(enter + i) - at(track.length + enter + i)) < 1e-10)
        assert.ok(Math.abs(at(exit - i) - at(track.length + exit - i)) < 1e-10)
      }
    }
  }
  for (let t = 0; t < 60; t += 0.11) {
    const crest = stormStrength(track, 7655, t)
    const village = stormStrength(track, 0, t)
    assert.ok(crest > village && village > 0.4 && crest <= 1)
  }
})

test('storm warning boards stand on the affected shoulder ahead of each hazard and clear the road and lamps', () => {
  const signs = warningSites(track)
  const lamps = routeLamps(track)
  const expected = [
    ...icePatches.flatMap(p => (p.side ? [p.side] : [-1, 1]).map(side => ({ kind: 'ice', side, at: p.start }))),
    ...rockfalls.map(p => ({ kind: 'rock', side: p.side, at: p.s })),
    { kind: 'avalanche', side: summitSlide.side, at: summitSlide.start },
  ]
  assert.equal(signs.length, expected.length)
  for (const { kind, side, at } of expected) {
    const sign = signs.find(p => p.kind === kind && p.side === side && at - p.s >= 75 && at - p.s < 125)
    assert.ok(sign, 'Missing warning for ' + kind + ' at ' + at)
    assert.ok(!track.inTunnel(sign.s))
    assert.ok(lamps[side > 0 ? 1 : 0].every(p => Math.abs(p.s - sign.s) > 5))
    if (side < 0) for (const billboard of [3557, 4104]) assert.ok(Math.abs(sign.s - billboard) > 10)
  }
  const geometry = warningBoards(track).geometry()
  try {
    const { position, normal } = geometry.attributes
    const n = new Vector3()
    for (let i = 0; i < position.count; i++) {
      assert.ok(Math.abs(n.fromBufferAttribute(normal, i).length() - 1) < 1e-5)
      const x = position.getX(i),
        z = position.getZ(i)
      const site = signs.find(p => {
        const q = track.at(p.s, p.side * (track.half + 1.82))
        return (x - q.x) ** 2 + (z - q.z) ** 2 < 4
      })
      assert.ok(site)
      assert.ok(track.project(x, z, site.s).offset * site.side > track.half + 0.28)
    }
  } finally {
    geometry.dispose()
  }
})
