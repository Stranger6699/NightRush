import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Ray, Triangle, Vector3 } from 'three'
import { cars, isHoverBike, isRoadster } from '../src/game/catalog'
import { canopy } from '../src/graphics/carCabin'
import { cabinMounts, floorHeight, helmetRadii, wheelMount } from '../src/graphics/carProfile'
import { shell } from '../src/graphics/carShell'
import { cockpitInstruments } from '../src/graphics/cockpitInstruments'
import { cockpitRear } from '../src/graphics/cockpitRear'
import { bucketSeats } from '../src/graphics/cockpitSeats'
import { cockpitShell } from '../src/graphics/cockpitShell'
import { hoverRearCamera, hoverScreen } from '../src/graphics/hoverBike'
import { hoverCockpit } from '../src/graphics/hoverCockpit'
import { cockpitSeats, leftMirror, navigationFrame, pedals, shoulderCheck } from '../src/graphics/interior'
import { Batch, sub } from '../src/graphics/mesh'
import { mirrorViews } from '../src/graphics/mirrors'
import { steering } from '../src/graphics/steering'
import { wiperMotion } from '../src/graphics/weather'
import { bikeWindscreen, windscreen } from '../src/graphics/windscreen'

const wheeled = Array.from(cars.keys()).filter(m => !isHoverBike(m))

test('wheel, centre display and pedals have physical sizes and clearances in every cabin', () => {
  for (const m of wheeled) {
    const wheel = new Batch()
    steering(wheel, m)
    const rim = wheel.geometry()
    rim.computeBoundingBox()
    const diameter = rim.boundingBox!.max.x - rim.boundingBox!.min.x
    assert.ok(diameter > 0.33 && diameter < 0.4)
    const hub = wheelMount(m)
    const { eye } = cabinMounts[m]
    const dash = new Batch()
    cockpitInstruments(dash, m)
    const { position, surface } = dash.geometry().attributes
    const bounds = (match: (id: number) => boolean) => {
      const box = new Box3()
      const v = new Vector3()
      for (let i = 0; i < position.count; i++)
        if (match(surface.getW(i))) box.expandByPoint(v.fromBufferAttribute(position, i))
      assert.ok(!box.isEmpty())
      return box
    }
    const map = bounds(id => id === navigationFrame + 20)
    const size = map.getSize(new Vector3())
    assert.ok(size.x > 0.27 && size.x < 0.34)
    assert.ok(Math.abs(size.x / size.y - 1152 / 512) < 0.001)
    assert.ok(map.min.x > diameter / 2 && map.max.z < hub.z)
    const brake = bounds(id => Math.floor(id / 32) === pedals / 32)
    const gas = bounds(id => Math.floor(id / 32) === pedals / 32 + 1)
    assert.ok(brake.max.x < gas.min.x)
    for (const pedal of [brake, gas]) {
      assert.ok(pedal.min.y + eye[1] > floorHeight && pedal.max.z < hub.z)
    }
    for (const seat of cockpitSeats) {
      assert.ok(seat.y - hub.y > 0.27 && seat.y - hub.y < 0.4)
      assert.ok(seat.z - hub.z > 0.5 && seat.z - hub.z < 0.66)
    }
  }
})

test('the roadsters have a clear sky above each seat', () => {
  for (const m of cars.keys()) {
    if (!isRoadster(m)) continue
    const { eye } = cabinMounts[m]
    const b = new Batch()
    cockpitShell(b, m)
    cockpitRear(b, m)
    const mesh = b.geometry()
    const p = mesh.attributes.position
    const index = mesh.index!.array
    const hit = new Vector3(),
      tri = new Triangle()
    for (const x of [0, -2 * eye[0]]) {
      const sky = new Ray(new Vector3(x, 0, 0), new Vector3(0, 1, 0))
      for (let i = 0; i < index.length; i += 3) {
        tri.a.fromBufferAttribute(p, index[i])
        tri.b.fromBufferAttribute(p, index[i + 1])
        tri.c.fromBufferAttribute(p, index[i + 2])
        assert.equal(sky.intersectTriangle(tri.a, tri.b, tri.c, false, hit), null)
      }
    }
  }
})

test('the motorcycle has a centred handlebar, dual displays and a short deflector', () => {
  for (const m of cars.keys()) {
    if (!isHoverBike(m)) continue
    const { eye } = cabinMounts[m]
    assert.equal(eye[0], 0)
    const dash = new Batch(),
      rear = new Batch(),
      bars = new Batch()
    hoverCockpit(dash, rear, bars)
    const grips = bars.geometry()
    grips.computeBoundingBox()
    assert.ok(grips.boundingBox!.min.x < -wheelMount(m).radius)
    assert.ok(grips.boundingBox!.max.x > wheelMount(m).radius)
    const { surface, position, uv } = dash.geometry().attributes
    const kinds = new Set(Array.from({ length: surface.count }, (_, i) => surface.getW(i) % 32))
    for (const tag of [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 18, 20, 23, 26]) assert.ok(kinds.has(tag))
    assert.equal(kinds.has(19), false)
    const screens = [new Box3(), new Box3()]
    for (let i = 0; i < position.count; i++) {
      if (surface.getW(i) !== navigationFrame + 20) continue
      const side = Number(position.getX(i) > 0)
      screens[side].expandByPoint(new Vector3().fromBufferAttribute(position, i))
      assert.ok(uv.getX(i) >= side / 2 && uv.getX(i) <= (side + 1) / 2)
    }
    for (const screen of screens) {
      const size = screen.getSize(new Vector3())
      assert.ok(size.x > 0.13 && size.y > 0.12)
      assert.ok(Math.abs(size.x / size.y - 576 / 512) < 0.02)
    }
    const { glass, point } = bikeWindscreen()
    assert.ok(glass.x < 0.6 && glass.y < 0.6)
    for (const u of [0, 0.25, 0.5, 0.75, 1])
      for (const v of [0, 0.25, 0.5, 0.75, 1]) {
        const { position, mask } = point((v - 0.5) * glass.x, u * glass.y)
        assert.ok(Math.hypot(...sub(position, hoverScreen(u, v))) < 1e-6)
        assert.equal(mask, Number(u > 0 && u < 1 && v > 0 && v < 1))
      }
  }
})

test('the helmet clears the headrest, roof and folded visors at either end of the suspension travel', () => {
  const origin = new Vector3()
  const up = new Vector3(0, 1, 0)
  const radius = new Vector3(...helmetRadii)
  const nearest = new Vector3()
  const triangle = new Triangle()
  for (const m of cars.keys()) {
    const cabin = new Batch()
    const bike = isHoverBike(m)
    if (bike) hoverCockpit(cabin, cabin, new Batch())
    else {
      cockpitShell(cabin, m)
      cockpitRear(cabin, m)
      bucketSeats(cabin, m)
    }
    const mesh = cabin.geometry()
    const p = mesh.attributes.position
    const ids = mesh.index!.array
    const { eye, helmet } = cabinMounts[m]
    const head = new Vector3(...sub(helmet, eye))
    for (const seat of cockpitSeats)
      for (const rear of [false, true]) {
        const yaw = rear ? (bike ? -Math.PI : shoulderCheck.yaw) : 0
        const centre = head.clone().applyAxisAngle(up, yaw)
        if (rear) centre.add(new Vector3(bike ? 0 : shoulderCheck.x, shoulderCheck.y[m], shoulderCheck.z))
        // Combine a bump with either lean and the limits of fore/aft travel.
        for (const lean of [-0.016, 0.016])
          for (const travel of [-0.0104, 0.00832]) {
            const offset = centre.clone().add(new Vector3(lean, seat.y + 0.0095, seat.z + travel))
            // Transform the cabin into unit-sphere space. The nearest point
            // can be in the middle of a panel, far from its corner vertices.
            const points = Array.from({ length: p.count }, (_, i) =>
              new Vector3().fromBufferAttribute(p, i).sub(offset).applyAxisAngle(up, -yaw).divide(radius)
            )
            for (let i = 0; i < ids.length; i += 3) {
              triangle.set(points[ids[i]], points[ids[i + 1]], points[ids[i + 2]])
              if (!(triangle.closestPointToPoint(origin, nearest).lengthSq() > 1))
                assert.fail(cars[m].code + ' helmet intersects trim at triangle ' + i / 3)
            }
          }
      }
  }
})

test('reflection rays match the glass and the outside mirror arms stay behind it', () => {
  const hit = new Vector3()
  for (const m of cars.keys()) {
    const shell = new Batch()
    if (isHoverBike(m)) hoverCockpit(shell, new Batch(), new Batch())
    else cockpitShell(shell, m)
    const mesh = shell.geometry()
    const { surface, position } = mesh.attributes
    const ids = mesh.index!.array
    const point = (i: number) => new Vector3().fromBufferAttribute(position, i)
    const supports: Triangle[] = []
    for (let i = 0; i < ids.length; i += 3) {
      if (surface.getW(ids[i]) === leftMirror + (m === 6 ? 1 : 2))
        supports.push(new Triangle(point(ids[i]), point(ids[i + 1]), point(ids[i + 2])))
    }
    assert.ok(supports.length, cars[m].code + ' missing mirror arms')
    for (const [i, view] of mirrorViews(m).entries()) {
      const { normal, center, camera } = view
      if (!i && isHoverBike(m)) {
        assert.deepEqual(view.position.toArray(), hoverRearCamera)
        assert.ok(view.position.z > cabinMounts[m].helmet[2])
        assert.ok(camera.getWorldDirection(new Vector3()).z > 0.99)
        continue
      }
      const apex = new Vector3(center.x, center.y, center.z)
      const reflected = apex.clone().normalize().reflect(normal)
      assert.ok(reflected.distanceTo(camera.getWorldDirection(new Vector3())) < 1e-6)
      const kind = [19, 18, 23][i]
      let samples = 0
      for (let j = 0; j < position.count; j++) {
        if (surface.getW(j) % 32 !== kind) continue
        samples++
        const delta = point(j).sub(apex)
        const depth = delta.dot(normal)
        const radial = delta.addScaledVector(normal, -depth).lengthSq()
        assert.ok(Math.abs(depth + 0.5 * center.w * radial) < 1e-6)
        if (i === 0) continue
        const ray = new Ray(new Vector3(), point(j).normalize())
        const distance = point(j).length() - 0.0005
        for (const { a, b, c } of supports) {
          if (ray.intersectTriangle(a, b, c, false, hit) && hit.length() < distance)
            assert.fail(cars[m].code + ' mirror arm blocks the glass')
        }
      }
      assert.ok(samples > 0)
    }
  }
})

test('the wipers sweep the curved glass without stretching across the taper', () => {
  const wipe = new Vector3()
  wiperMotion(wipe, 5.82, 1, false)
  for (const m of wheeled) {
    const { point, glass, spindles } = windscreen(m, canopy(shell(m)))
    for (const [i, pivot] of spindles.entries()) {
      const lengths = []
      for (let step = 0; step <= 12; step++) {
        const a = pivot.z + (step / 12) * wipe.x * (i ? 0.78 : 1)
        let length = 0
        const last = new Vector3()
        for (let j = 0; j <= 16; j++) {
          const r = glass.w + (pivot.w - glass.w) * (j / 16)
          const x = pivot.x - Math.cos(a) * r + Math.sin(a) * glass.z
          const y = pivot.y + Math.sin(a) * r + Math.cos(a) * glass.z
          const { position, mask } = point(x, y)
          assert.ok(mask > 0.1)
          if (j) length += last.distanceTo(new Vector3(...position))
          last.set(...position)
        }
        lengths.push(length)
      }
      assert.ok(Math.max(...lengths) - Math.min(...lengths) < 0.003)
    }
  }
})
