import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector4 } from 'three'
import { trackFor } from '../src/game/track'
import { portalLight, tireWater, wiperMotion } from '../src/graphics/weather'
import { asphaltMap } from '../src/graphics/textures'

test('wipers park between sweeps, clear only the traversed arc and stay parked on dry or reduced views', () => {
  const state = new Vector4()
  const at = (seconds: number, rain = 1, reduced = false) => {
    wiperMotion(state, seconds, rain, reduced, 0.055)
    assert.equal(state.w, 0.055)
    return state.toArray().slice(0, 3)
  }
  assert.deepEqual(at(0), [0, 0, 0])
  assert.deepEqual(at(2), [0, 0, 0])
  const start = at(5.55)
  assert.ok(start[0] > 0.35 && start[0] < 1.3)
  assert.equal(start[1], start[0])
  assert.equal(start[2], 1)
  const top = at(5.82)
  assert.ok(top[0] > 1.46 && top[0] < 1.65)
  const back = at(6.14)
  assert.ok(back[0] < top[0] && back[1] === top[0])
  assert.ok(at(6.9)[2] < 1 && at(6.9)[2] > 0)
  assert.deepEqual(at(8.3), [0, 0, 0])
  assert.deepEqual(at(5.82, 0), [0, 0, 0])
  assert.deepEqual(at(5.82, 1, true), [0, 0, 0])
  assert.ok(at(5.82, 0.3)[0] < top[0])
  assert.deepEqual(at(5.55), start)
})

test('every tunnel changes exposure continuously at either portal, even on a later lap', () => {
  for (const course of [0, 2, 3]) {
    const t = trackFor(course)
    for (const [a, b] of t.course.tunnels) {
      const middle = ((a + b) * t.length) / 2
      assert.equal(portalLight(t, middle, false).cover, 1)
      for (const portal of [a, b]) {
        const s = portal * t.length
        const normal = portalLight(t, s, false)
        const reduced = portalLight(t, s, true)
        assert.ok(normal.cover > 0 && normal.cover < 1)
        assert.ok(Math.abs(normal.exposure - 1) > Math.abs(reduced.exposure - 1))
        assert.ok(Math.abs(normal.exposure - portalLight(t, s + t.length, false).exposure) < 1e-7)
        let previous = portalLight(t, s - 60, false)
        for (let x = s - 59; x <= s + 60; x++) {
          const current = portalLight(t, x, false)
          assert.ok(Math.abs(current.exposure - previous.exposure) < 0.01)
          assert.ok(current.exposure >= 0.89 && current.exposure <= 1.17)
          assert.ok(Math.abs(current.cover - previous.cover) < 0.06)
          previous = current
        }
      }
    }
  }
  assert.deepEqual(portalLight(trackFor(1), 120, false), { cover: 0, exposure: 1 })
})

test('tire spray follows wet patches and stops under cover or on a dry course', () => {
  const noise = asphaltMap()
  const t = trackFor(0)
  const water = Array.from({ length: 110 }, (_, i) => {
    const p = t.at(i, 0.9)
    return tireWater(t, i, p.x, p.z, noise)
  })
  assert.ok(Math.min(...water) > 0 && Math.max(...water) <= 1)
  assert.ok(Math.max(...water) - Math.min(...water) > 0.55)
  for (const i of [1, 2, 3]) assert.equal(tireWater(trackFor(i), 12, 0, -12, noise), 0)
  assert.equal(tireWater(t, t.length * 0.64, 0, -12, noise), 0)
  assert.equal(tireWater(t, t.length * 1.64, 0, -12, noise), 0)
  noise.dispose()
})
