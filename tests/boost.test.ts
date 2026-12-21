import assert from 'node:assert/strict'
import test from 'node:test'
import { Color } from 'three'
import { paints } from '../src/game/catalog'
import { Race } from '../src/game/race'
import { backfire, BoostEnvelope, boostTints } from '../src/graphics/boost'

test('the air barrier follows paint hues and keeps neutral finishes distinct at night', () => {
  assert.equal(boostTints.length, paints.length)
  const distinct = new Set<number>()
  for (const [i, { hex }] of paints.entries()) {
    const paint = new Color(hex).convertLinearToSRGB()
    const tint = boostTints[i]
    const source = paint.toArray(),
      light = tint.toArray()
    assert.ok(light.every(c => c > 0 && c <= 1.05))
    distinct.add(tint.getHex())
    if (Math.max(...source) - Math.min(...source) < 0.1) {
      assert.ok(tint.b > tint.g && tint.g > tint.r && tint.b > 0.4)
    } else {
      const reference = paint.getHSL({ h: 0, s: 0, l: 0 })
      const glow = tint.getHSL({ h: 0, s: 0, l: 0 })
      const delta = Math.abs(glow.h - reference.h)
      assert.ok(Math.min(delta, 1 - delta) < 0.036 && glow.s > 0.7, hex)
    }
  }
  assert.equal(distinct.size, paints.length)
})

function setup() {
  const { player } = new Race({ course: 0, mode: 'time', laps: 1, difficulty: 1 }, 0)
  const fx = new BoostEnvelope()
  fx.update(player, 0, false)
  return { player, fx }
}

test('ignition, the travelling front and release keep the same timing across replay speeds', () => {
  for (const hz of [20, 60, 120, 480]) {
    const { player, fx } = setup()
    const advance = (seconds: number) => {
      for (let i = 0; i < Math.round(hz * seconds); i++) fx.update(player, 1 / hz, false)
    }
    player.boosting = true
    const drive = player.captureDrive()
    advance(0.05)
    assert.ok(fx.power > 0.81 && fx.power < 0.82)
    assert.equal(fx.ignition, 1)
    assert.ok(fx.front < -2.4 && fx.front > -2.6 && fx.light > fx.power)
    advance(0.15)
    assert.ok(fx.front > 0.4 && fx.front < 0.6)
    advance(0.2)
    assert.equal(fx.ignition, 0)
    assert.ok(fx.front > 3.6 && fx.power > 0.999)
    assert.deepEqual(player.captureDrive(), drive)
    player.boosting = false
    advance(0.05)
    assert.ok(fx.power > 0.36 && fx.power < 0.37)
    advance(0.2)
    assert.equal(fx.light, 0)
  }
})

test('a pad, skill boost and held nitro share a single surge until the throttle cuts', () => {
  const { player, fx } = setup()
  player.padBoost = 1
  fx.update(player, 0.05, false)
  assert.equal(fx.ignition, 0.82)
  fx.update(player, 0.4, false)
  player.padBoost = 0
  player.skillBoost = 1
  fx.update(player, 0.05, false)
  assert.equal(fx.ignition, 0)
  assert.ok(fx.power > 0.9 && fx.power < 0.96)
  player.skillBoost = 0
  player.boosting = true
  fx.update(player, 0.05, false)
  assert.equal(fx.ignition, 0)
  assert.ok(fx.power > 0.98)
  player.boosting = false
  fx.update(player, 1 / 120, false)
  player.boosting = true
  fx.update(player, 0.05, false)
  assert.ok(fx.ignition < 0.18 && fx.front > 3.6)
  player.boosting = false
  player.brake = 1
  fx.update(player, 0.11, false)
  assert.equal(fx.light, 0)
})

test('the barrier fills from front to rear, then drifts away after the jets cut at any frame rate', () => {
  for (const hz of [20, 60, 120, 480]) {
    const { player, fx } = setup()
    const air = fx.barrier
    const advance = (seconds: number) => {
      for (let i = 0; i < Math.round(hz * seconds); i++) fx.update(player, 1 / hz, false)
    }
    player.boosting = true
    advance(0.05)
    assert.ok(fx.power > 0.8 && air.x < 0.22 && air.x > air.y && air.y > air.z)
    advance(0.15)
    assert.ok(air.x > 0.8 && air.y > 0.63 && air.y < 0.65 && air.z > 0.4 && air.z < 0.45)
    advance(0.8)
    assert.ok(air.z > 0.99)
    player.boosting = false
    advance(0.05)
    assert.ok(air.x > 0.86 && air.x < air.y && air.y < air.z)
    advance(0.25)
    assert.equal(fx.power, 0)
    assert.ok(air.x < 0.14 && air.y > 0.3 && air.z > 0.51 && air.z < 0.54)
    advance(0.3)
    assert.ok(air.z < 0.08 && air.z > 0.06)
    advance(0.6)
    assert.equal(air.lengthSq(), 0)
  }
})

test('a short tap or a second press during release keeps the same wave moving', () => {
  const { player, fx } = setup()
  player.boosting = true
  fx.update(player, 0.1, false)
  const front = fx.front
  const tail = fx.barrier.z
  player.boosting = false
  fx.update(player, 0.08, false)
  assert.ok(fx.front > front && fx.front < 1 && fx.barrier.z > tail)
  const frozen = fx.barrier.clone()
  const wave = fx.front
  player.boosting = true
  fx.update(player, 0, false)
  assert.deepEqual(fx.barrier, frozen)
  fx.update(player, 1 / 60, false)
  assert.ok(fx.front > wave && fx.front < wave + 0.4)
  assert.ok(fx.ignition < 0.1 && fx.barrier.distanceTo(frozen) < 0.1)
})

test('finishing releases the air while a reset or reduced motion clears it immediately', () => {
  const { player, fx } = setup()
  player.boosting = true
  fx.update(player, 1, false)
  fx.update(player, 0.25, false, true)
  assert.ok(fx.barrier.z > 0.6 && fx.barrier.x < 0.25 && fx.power === 0)
  fx.reset()
  assert.equal(fx.barrier.lengthSq(), 0)
  fx.update(player, 0, false)
  assert.deepEqual(fx.barrier.toArray(), [1, 1, 1])
  fx.update(player, 0, true)
  assert.equal(fx.barrier.lengthSq(), 0)
  fx.update(player, 1 / 60, false)
  assert.ok(fx.barrier.x < 0.04 && fx.ignition === 0)
})

test('a frozen frame holds its sweep, a seek or reduced motion displays steady thrust', () => {
  const { player, fx } = setup()
  player.boosting = true
  fx.update(player, 0, false)
  assert.equal(fx.power, 0)
  fx.update(player, 0.05, false)
  const pause = [fx.ignition, fx.power, fx.front, fx.light]
  assert.equal(fx.ignition, 1)
  fx.update(player, 0, false)
  assert.deepEqual([fx.ignition, fx.power, fx.front, fx.light], pause)
  fx.update(player, 0, true)
  assert.deepEqual([fx.ignition, fx.power, fx.light], [0, 1, 1])
  fx.update(player, 0.05, false)
  assert.equal(fx.ignition, 0)
  fx.reset()
  assert.equal(fx.light, 0)
  fx.update(player, 0, false)
  assert.deepEqual([fx.ignition, fx.power, fx.light], [0, 1, 1])
  assert.ok(fx.front > 3.6)
})

test('air travels with forward speed across course seams and freezes with a replay', () => {
  for (const hz of [20, 60, 120, 480]) {
    const { player, fx } = setup()
    player.speed = 72
    player.boosting = true
    const start = fx.travel
    for (let i = 0; i < hz; i++) {
      player.s = i < hz / 2 ? player.track.length - i : -i
      fx.update(player, 1 / hz, false)
    }
    assert.ok(Math.abs(fx.travel - start - 72) < 1e-7 && fx.airspeed > 71)
    const frozen = fx.travel
    player.speed = -4
    fx.update(player, 0, false)
    assert.equal(fx.travel, frozen)
    fx.update(player, 0.05, false)
    assert.equal(fx.travel, frozen)
    assert.ok(fx.airspeed > 0 && fx.airspeed < 50)
    fx.reset()
    fx.update(player, 0, false)
    assert.equal(fx.travel, player.s)
    assert.equal(fx.airspeed, 0)
  }
})

test('only an unboosted hard shift emits the brief warm reflection', () => {
  const { player, fx } = setup()
  Object.assign(player, { throttle: 1, gear: 2, shiftTimer: 0.17 })
  fx.update(player, 0.01, false)
  assert.equal(backfire(player), 1)
  assert.ok(fx.light < 0)
  fx.update(player, 0.01, true)
  assert.equal(fx.light, 0)
  player.boosting = true
  fx.update(player, 0.01, false)
  assert.ok(fx.light > 0)
  for (const change of [{ gear: 1 }, { throttle: 0.6 }, { brake: 0.5 }, { shiftTimer: 0.09 }]) {
    Object.assign(player, { throttle: 1, brake: 0, gear: 2, shiftTimer: 0.17 }, change)
    assert.equal(backfire(player), 0)
  }
})
