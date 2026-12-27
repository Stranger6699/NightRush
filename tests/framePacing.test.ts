import assert from 'node:assert/strict'
import test from 'node:test'
import { frameLimits } from '../src/game/profile'
import { FramePacer, menuFrameLimit } from '../src/graphics/framePacing'

test('the 60 FPS menus and each driving cap keep their pace across display refresh rates', () => {
  assert.equal(menuFrameLimit, 60)
  for (const hz of [30, 60, 75, 90, 120, 144, 165, 240])
    for (const cap of frameLimits) {
      const clock = new FramePacer()
      const painted: number[] = []
      for (let i = 0; i <= hz * 10; i++) {
        // DOM timestamps are quantised. 16.6 ms is still one refresh on a 60 Hz display.
        const time = Math.round((i * 10000) / hz) / 10
        const delta = clock.next(time, cap)
        if (delta === undefined) continue
        assert.ok(Math.abs(delta - (time - (painted.at(-1) ?? time)) / 1000) < 1e-8)
        painted.push(time)
      }
      const target = Math.min(cap || hz, hz)
      assert.equal(painted.length, 10 * target + 1, `${hz} Hz with a ${cap} FPS cap`)
      for (let i = 1; i < painted.length; i++) {
        const ticks = Math.round(((painted[i] - painted[i - 1]) * hz) / 1000)
        assert.ok(ticks === Math.floor(hz / target) || ticks === Math.ceil(hz / target))
      }
    }
})

test('changing the cap, resuming and stalls never cause catch-up bursts or a stale FPS reading', () => {
  const clock = new FramePacer()
  for (let i = 0; i <= 120; i++) clock.next(i * (1000 / 120), 30)
  assert.equal(clock.fps, 30)
  assert.equal(clock.next(1002, 30), undefined)
  assert.equal(clock.next(1003, 120), 0)
  assert.equal(clock.fps, 0)
  assert.equal(clock.next(5000, 120), 0.12)
  assert.equal(clock.next(5001, 120), undefined)
  assert.equal(clock.next(5009, 120), 0.009)
  clock.reset()
  assert.equal(clock.next(5010, 120), 0)
  assert.equal(clock.next(5011, 0), 0)
  assert.equal(clock.next(5012, 0), 0.001)
})

test('a settled preview or paused replay never adds idle time to the next animation step', () => {
  const clock = new FramePacer()
  assert.equal(clock.next(0, 30), 0)
  clock.idle(10)
  assert.equal(clock.next(20, 30), undefined)
  assert.equal(clock.next(34, 30), 0.024)
  clock.idle(5000)
  assert.equal(clock.next(5007, 30), 0.007)
  assert.equal(clock.next(5014, 30), undefined)
})
