import assert from 'node:assert/strict'
import test from 'node:test'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, RepeatWrapping, Vector3 } from 'three'
import { cabinGrain } from '../src/graphics/cabinGrain'
import { buildCabin } from '../src/graphics/cabinGeometry'
import { hoverCockpit } from '../src/graphics/hoverCockpit'
import { brakeArm, brakePin } from '../src/graphics/hoverHardware'
import { Batch } from '../src/graphics/mesh'
import { steering } from '../src/graphics/steering'
import { outlet } from '../src/graphics/dashboard'
import { brakeLevers, finish, leftMirror } from '../src/graphics/interior'
import { cockpitInstruments, r7ClusterY } from '../src/graphics/cockpitInstruments'
import { instrumentScale } from '../src/graphics/carProfile'

test('the GT and SP spokes have open slots and the S9 has filled recesses', () => {
  const material = new MeshBasicMaterial({ side: DoubleSide })
  const ray = new Raycaster()
  const direction = new Vector3(0, 0, -1)
  for (const model of [2, 4, 6]) {
    const parts = new Batch()
    steering(parts, model)
    const wheel = new Mesh(parts.geometry(), material)
    const scale = instrumentScale(model)
    const hit = (x: number, y: number) => {
      ray.set(new Vector3(x * scale, y * scale, 0.1), direction)
      return ray.intersectObject(wheel).length > 0
    }
    const slope = model === 2 ? 0.114 : model === 4 ? 0.203 : 0.188
    for (const d of [-1, 1]) {
      for (const r of model === 2 ? [0.088, 0.116, 0.144] : [0.114]) {
        const x = d * r * Math.cos(slope)
        const y = -r * Math.sin(slope)
        assert.equal(hit(x, y), model === 4)
        assert.ok(hit(x, y + 0.016) && hit(x, y - 0.016))
      }
    }
    if (model !== 4) {
      assert.ok(!hit(0, -0.116))
      assert.ok(hit(-0.017, -0.116) && hit(0.017, -0.116))
    }
    wheel.geometry.dispose()
  }
  material.dispose()
})

test('a parked cabin can be prepared without a renderer, including shadows and the far mirror', () => {
  for (const model of [0, 8]) {
    const { dash, rear, wheel, rightGlass } = buildCabin(model, true)
    const { surface } = dash.attributes
    const expected: number[] = []
    for (let i = 0; i < surface.count; i++) if (surface.getW(i) === leftMirror + 23) expected.push(i)
    assert.ok(expected.length > 0)
    assert.deepEqual(rightGlass, expected)
    for (const part of [dash, rear, wheel]) {
      assert.equal(part.attributes.contact.count, part.attributes.position.count)
      assert.ok(part.attributes.contact.normalized)
      assert.ok(part.index!.count > 0)
      part.dispose()
    }
  }
})

test('the parked H1 can show the complete bars without the rider in one draw', () => {
  const { dash, rear, wheel: geometry, bareBars: count } = buildCabin(8, true)
  const hardware = geometry.index!.array.subarray(0, count)
  const rider = geometry.index!.array.subarray(count)
  const { surface, position } = geometry.attributes
  assert.equal(count % 3, 0)
  const fingertips = (i: number) => surface.getW(i) === brakeLevers + 15
  assert.ok(!hardware.some(fingertips))
  for (const side of [-1, 1]) {
    assert.ok(rider.some(i => fingertips(i) && side * position.getX(i) > 0.27))
    assert.ok(hardware.some(i => surface.getW(i) === brakeLevers + 1 && side * position.getX(i) > 0.29))
  }
  dash.dispose()
  rear.dispose()
  geometry.dispose()
})

test('both H1 levers and the fingers resting on them share a pivot, leaving the grip fixed', () => {
  const bars = new Batch()
  hoverCockpit(new Batch(), new Batch(), bars)
  const geometry = bars.geometry()
  const { surface, uv, position } = geometry.attributes
  const tip = brakeArm(1)
  for (const side of [-1, 1]) {
    let lever = false,
      fingers = false,
      grip = false
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i) * side
      if (x < 0.2) continue
      const id = surface.getW(i)
      if (id < brakeLevers || id >= brakeLevers + 32) {
        if (id % 32 === 24 && x > 0.27) grip = true
        continue
      }
      assert.equal(uv.getX(i), Math.fround(brakePin[0]))
      assert.equal(uv.getY(i), Math.fround(brakePin[2]))
      if (id % 32 === 1 && x > tip[0]) lever = true
      if (id % 32 === 15 && x > 0.27) fingers = true
    }
    assert.ok(lever && fingers && grip)
  }
  geometry.dispose()
})

test('cabin grain reuses the tile while each race owns a separately disposable texture', () => {
  const a = cabinGrain()
  const b = cabinGrain()
  assert.notEqual(a, b)
  assert.equal(a.image.data, b.image.data)
  assert.ok(a.generateMipmaps && a.wrapS === RepeatWrapping && a.wrapT === RepeatWrapping)
  a.dispose()
  const { data, width, height } = b.image
  assert.ok(data instanceof Uint8Array)
  assert.equal(data.length, width * height * 4)
  for (let channel = 0; channel < 4; channel++) {
    let min = 255,
      max = 0
    for (let i = channel; i < data.length; i += 4) {
      min = Math.min(min, data[i])
      max = Math.max(max, data[i])
    }
    assert.ok(min < 80 && max > 175)
  }
  b.dispose()
})

test('the R7 badge is convex and the LCD lies directly behind all eight live glyphs', () => {
  const wheel = new Batch()
  steering(wheel, 0)
  const mesh = wheel.geometry()
  const { position, surface, uv, normal } = mesh.attributes
  let centre = -Infinity
  let edge = -Infinity
  for (let i = 0; i < position.count; i++) {
    if (surface.getW(i) !== finish.badge) continue
    const r = Math.hypot(uv.getX(i), uv.getY(i))
    assert.ok(r <= 1.00001 && normal.getZ(i) > 0.94)
    if (r < 0.001) centre = position.getZ(i)
    if (r > 0.999) edge = Math.max(edge, position.getZ(i))
  }
  assert.ok(Number.isFinite(centre - edge) && centre > edge)
  mesh.dispose()

  const dash = new Batch()
  cockpitInstruments(dash, 0)
  const panel = dash.geometry()
  const a = panel.attributes
  const height = r7ClusterY * instrumentScale(0)
  const glyphs = new Set<number>()
  let backing = -Infinity
  let nearest = Infinity
  for (let i = 0; i < a.position.count; i++) {
    const kind = a.surface.getW(i)
    if (kind === finish.cluster) backing = Math.max(backing, a.position.getZ(i))
    if (kind < 5 || kind > 12) continue
    glyphs.add(kind)
    assert.ok(Math.abs(a.position.getY(i) - height) < 0.033 * instrumentScale(0))
    nearest = Math.min(nearest, a.position.getZ(i))
  }
  assert.equal(glyphs.size, 8)
  assert.ok(Number.isFinite(backing) && backing < nearest)
  panel.dispose()
})

test('R7 pressure lights keep three independent pedal thresholds on the two moving thumb pads', () => {
  const batch = new Batch()
  steering(batch, 0)
  const geometry = batch.geometry()
  const { position, surface, uv } = geometry.attributes
  for (const type of [21, 22]) {
    const levels = new Set<number>()
    for (let i = 0; i < position.count; i++) {
      if (surface.getW(i) !== type) continue
      const x = position.getX(i)
      assert.ok(type === 21 ? x < 0 : x > 0)
      levels.add(uv.getX(i))
    }
    assert.deepEqual([...levels].sort(), [1 / 6, 0.5, 5 / 6].map(Math.fround))
  }
  geometry.dispose()
})

test('the R7 side and centre vents have valid normals and a slider in front of the surround', () => {
  const n = new Vector3()
  for (const [w, h] of [
    [0.136, 0.056],
    [0.12, 0.044],
  ]) {
    const batch = new Batch()
    outlet(batch, 0, w, h, (x, y, z) => [x, y, z])
    const geometry = batch.geometry()
    const { position, normal, surface } = geometry.attributes
    let lip = -Infinity
    let tab = Infinity
    for (let i = 0; i < position.count; i++) {
      assert.ok(Math.abs(n.fromBufferAttribute(normal, i).lengthSq() - 1) < 1e-5)
      if (Math.abs(position.getX(i)) > w * 0.4) lip = Math.max(lip, position.getZ(i))
      if (surface.getW(i) % 32 === 3) tab = Math.min(tab, position.getZ(i))
    }
    assert.ok(Number.isFinite(tab - lip) && tab > lip)
    geometry.dispose()
  }
})
