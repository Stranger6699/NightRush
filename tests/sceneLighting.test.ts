import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3, Vector4 } from 'three'
import { courses } from '../src/game/catalog'
import { trackFor } from '../src/game/track'
import { RouteLighting, tubeLight, onGantry, gateLightHeight } from '../src/graphics/routeLighting'
import { lampOffset, roadLamps, tunnelStride } from '../src/graphics/roadSurface'
import { courseLight, sunlightCamera } from '../src/graphics/sunlight'
import { portalLight } from '../src/graphics/weather'
import { place } from '../src/graphics/trackside'

const close = (a: number, b: number, tolerance = 1e-7) => assert.ok(Math.abs(a - b) < tolerance, `${a} != ${b}`)
const lights = () => Array.from({ length: 4 }, () => new Vector4())

test('the sun frustum covers both shoulders and the elevated structures over the entire lap', () => {
  const q = new Vector3()
  for (const index of [1, 3]) {
    const track = trackFor(index)
    const light = courseLight(index)
    close(light.length(), 1)
    assert.ok(light.y > 0)
    const camera = sunlightCamera(track, light)
    for (const p of track.nodes)
      for (const d of [-1, 1])
        for (const h of [-2, 39]) {
          q.set(...place(p, d * (track.half + 2), h)).project(camera)
          assert.ok(Math.max(Math.abs(q.x), Math.abs(q.y), Math.abs(q.z)) < 1)
        }
  }
})

test('reflections follow both portals and are continuous at the finish, after a reverse seek and on low quality', () => {
  for (const index of courses.keys())
    for (const low of [false, true]) {
      const t = trackFor(index)
      const route = new RouteLighting(t, low)
      const { sources, stops } = route.layout
      assert.ok(sources.length < 13)
      if (low) assert.equal(sources.length, 1 + Number(t.course.tunnels.length > 0))
      assert.equal(stops[0].s, 0)
      assert.equal(stops.at(-1)!.s, t.length)
      assert.equal(stops.at(-1)!.source, stops[0].source)
      const fixtures = lights(),
        mix = new Vector4()
      const brightness = (s: number) => {
        const b = route.sample(s, fixtures, mix)
        return sources[b.x] * (1 - b.z) + sources[b.y] * b.z
      }
      for (let i = 0; i < stops.length; i++) {
        const stop = stops[i]
        if (i) assert.ok(stop.s > stops[i - 1].s)
        assert.equal(t.inTunnel(sources[stop.source]), !!stop.cover)
        close(brightness(stop.s - 0.0001), brightness(stop.s + 0.0001), 0.0001)
      }
      for (let i = -4; i < t.count; i += 3) {
        const s = t.step * i
        const expected = brightness(s)
        close(mix.w, portalLight(t, s, false).cover)
        close(brightness(s - 2 * t.length), expected)
        close(brightness(s + t.length), expected)
      }
      for (const pair of t.course.tunnels) {
        for (const [i, edge] of pair.entries()) {
          const gate = t.node(t.length * edge)
          const plane = new Vector4()
          route.mouth(t.length * edge, plane)
          close(plane.x * gate.x + plane.y * gate.z + plane.z, 0)
          const exterior = t.node(t.length * edge + (i ? 10 : -10))
          assert.ok(plane.x * exterior.x + plane.y * exterior.z + plane.z > 7)
        }
      }
    }
})

test('each car samples the flanking fixtures with no change in incident power when a pair wraps', () => {
  const a = lights(),
    b = lights(),
    mix = new Vector4()
  for (const index of courses.keys()) {
    const t = trackFor(index),
      route = new RouteLighting(t, false)
    for (const [bank, lamps] of route.lamps.entries()) {
      const side = bank === 0 ? -1 : 1
      for (const lamp of lamps) {
        const p = t.node(lamp.s)
        const tube = t.inTunnel(lamp.s + t.step / 2)
        if (tube) assert.equal(Math.round(lamp.s / t.step) % tunnelStride, 0)
        const offset = side * (tube ? tubeLight.offset : t.half - lampOffset)
        const h = tube ? tubeLight.height : onGantry(t, lamp.s) ? gateLightHeight : roadLamps[index].height - 0.027
        assert.deepEqual([lamp.x, lamp.y, lamp.z], place(p, offset, h))
        route.sample(lamp.s - 0.00001, a, mix)
        route.sample(lamp.s + 0.00001, b, mix)
        const prev = a[bank * 2 + 1],
          next = b[bank * 2]
        assert.deepEqual(prev.toArray().slice(0, 3), next.toArray().slice(0, 3))
        close(prev.w, tube ? -1 : 1)
        close(next.w, prev.w)
      }
    }
    for (let i = 0; i < t.count; i += 5) {
      route.sample((i + 0.47) * t.step, a, mix)
      for (const j of [0, 2]) close(Math.abs(a[j].w) + Math.abs(a[j + 1].w), 1)
    }
  }
})

test('switching reflection quality mid-lap keeps the lamp layout and restores the original captures', () => {
  for (const index of courses.keys()) {
    const track = trackFor(index)
    const route = new RouteLighting(track, false)
    const { lamps, layout } = route
    const fixtures = lights(),
      mix = new Vector4()
    for (const low of [true, false, true, false]) {
      route.setQuality(low)
      const current = route.layout
      route.setQuality(low)
      assert.equal(route.layout, current)
      assert.equal(route.lamps, lamps)
      if (low) assert.equal(current.sources.length, track.course.tunnels.length ? 2 : 1)
      else assert.deepEqual(current, layout)
      for (const { s } of layout.stops) {
        route.sample(s, fixtures, mix)
        assert.ok(current.sources[mix.x] !== undefined && current.sources[mix.y] !== undefined)
        close(mix.w, portalLight(track, s, false).cover)
      }
    }
  }
})
