import assert from 'node:assert/strict'
import test from 'node:test'
import { courses } from '../src/game/catalog'
import { trackFor } from '../src/game/track'
import { Batch } from '../src/graphics/mesh'
import { onGantry, routeLamps } from '../src/graphics/routeLighting'
import { boostMarkers, fence, lightPole, outsideBend } from '../src/graphics/trackside'

test('both barrier profiles close at the timing line, including the ribbed mountain rail', () => {
  for (const course of courses.keys()) {
    const track = trackFor(course)
    for (const side of [-1, 1]) {
      const b = new Batch()
      for (const i of [track.count - 1, 0]) fence(b, track, i, side, false)
      const { position, uv, surface } = b.geometry().attributes
      const profile = (s: number) => {
        const points = []
        for (let j = 0; j < position.count; j++) {
          if (![16, 17, 37, 38].includes(surface.getW(j)) || uv.getX(j) !== Math.fround(s)) continue
          points.push([position.getX(j), position.getY(j), position.getZ(j)])
        }
        return points.sort((a, b) => a[1] - b[1])
      }
      const start = profile(0)
      assert.ok(start.length >= 6)
      assert.deepEqual(profile(track.length), start)
    }
  }
})

test('the geometric lamp lenses and the paint reflections use the same light positions', () => {
  for (const course of courses.keys()) {
    const track = trackFor(course)
    for (const [bank, lights] of routeLamps(track).entries()) {
      const side = bank ? 1 : -1
      const poles = lights.filter(l => l.sign === 1 && !onGantry(track, l.s))
      assert.ok(poles.length > 1)
      for (const light of poles.filter((_, i) => i % 7 === 0)) {
        const b = new Batch()
        lightPole(b, track.node(light.s), track, side)
        const { position, surface } = b.geometry().attributes
        let n = 0,
          x = 0,
          y = 0,
          z = 0
        for (let i = 0; i < position.count; i++) {
          if (surface.getW(i) !== 2) continue
          x += position.getX(i)
          y += position.getY(i)
          z += position.getZ(i)
          n++
        }
        assert.ok(n > 0)
        assert.ok(Math.hypot(x / n - light.x, y / n - light.y, z / n - light.z) < 0.00025)
      }
    }
  }
})

test('boost strip markers follow each shoulder and keep both light banks outside the road', () => {
  for (const course of courses.keys()) {
    const t = trackFor(course)
    for (const pad of t.pads) {
      const b = new Batch()
      boostMarkers(b, t, pad.s)
      const { position, surface } = b.geometry().attributes
      const banks = new Set<number>()
      for (let j = 0; j < position.count; j++) {
        if (surface.getW(j) !== 2) continue
        const x = position.getX(j),
          z = position.getZ(j)
        const p = t.at(pad.s)
        const side = Math.sign((x - p.x) * p.rx + (z - p.z) * p.rz)
        const index = Math.round(((x - p.x) * p.rz - (z - p.z) * p.rx) / 3 + 1.5)
        const base = t.at(pad.s + index * 3 - 4.5)
        const outside = side * ((x - base.x) * base.rx + (z - base.z) * base.rz)
        assert.ok(outside > t.half && outside < t.half + 0.8)
        assert.ok(Math.abs(position.getY(j) - base.y - 1.43 - index * 0.089) < 0.15)
        banks.add(side * (index + 1))
      }
      assert.equal(banks.size, 8)
    }
  }
})

test('each chevron points away from the outer barrier as seen on approach', () => {
  for (const course of courses.keys()) {
    const t = trackFor(course)
    let boards = 0
    for (let i = 0; i < t.count; i++) {
      const s = i * t.step
      for (const side of [-1, 1]) {
        if (!outsideBend(t, s, side)) continue
        const b = new Batch()
        fence(b, t, i, side, t.inTunnel(s))
        const { position, surface, uv } = b.geometry().attributes
        const p = t.nodes[i]
        // A camera 16 m before the board looking along the tangent.
        const screenX = (j: number) => {
          const x = position.getX(j) - p.x,
            z = position.getZ(j) - p.z
          return (x * p.rx + z * p.rz) / (16 + x * p.rz - z * p.rx)
        }
        for (let j = 0; j < position.count; j++) {
          if (surface.getW(j) !== 5) continue
          // The point is on the low-U side of the two painted strokes.
          const direction = (screenX(j) - screenX(j + 1)) * Math.sign(uv.getX(j + 1) - uv.getX(j))
          assert.ok(direction * side < 0)
          assert.equal(outsideBend(t, s, -side), false)
          boards++
          j += 3
        }
      }
    }
    assert.ok(boards > 0)
  }
})
