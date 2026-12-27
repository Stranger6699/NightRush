import assert from 'node:assert/strict'
import test from 'node:test'
import {
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Raycaster,
  Vector3,
  Vector4,
  type BufferGeometry,
} from 'three'
import { cars, isHoverBike, isRoadster } from '../src/game/catalog'
import { mix } from '../src/game/math'
import { poseBike } from '../src/graphics/bikePose'
import { bonnetGeometry, carGeometry, disposeModels, emitters, rearViewGeometry } from '../src/graphics/body'
import { cabinMounts, sideSteps, sillHeight, topSteps } from '../src/graphics/carProfile'
import { garageCamera, orbitElevation, showroomFov } from '../src/graphics/garageCamera'
import type { V } from '../src/graphics/mesh'
import { disposeMirrorViews, mirrorViews } from '../src/graphics/mirrors'
import { canopy } from '../src/showroom/models/carCabin'
import { shell } from '../src/showroom/models/carShell'
import { profiles } from '../src/showroom/models/chassis'
import { groundProfile } from '../src/showroom/models/clearance'
import { dashboardProfile } from '../src/showroom/models/coupeInterior'

function checkMesh(g: BufferGeometry) {
  const { position, normal, surface, uv } = g.attributes
  assert.ok(g.index)
  assert.equal(g.index.count % 3, 0)
  for (const a of [position, normal, surface, uv]) {
    assert.equal(a.count, position.count)
    assert.ok(a.array.every(Number.isFinite))
  }
  const a = new Vector3(),
    ab = new Vector3(),
    ac = new Vector3()
  for (let i = 0; i < normal.count; i++) {
    const length = a.fromBufferAttribute(normal, i).lengthSq()
    if (Math.abs(length - 1) > 1e-5) assert.fail('Invalid normal at vertex ' + i)
    // The packed attribute stores raw half-float bits in a Uint16Array.
    const tag = surface.getW(i)
    if (!Number.isInteger(tag) || tag < 0 || tag >= 64) assert.fail('Invalid vehicle finish at vertex ' + i)
    if (!Number.isFinite(surface.getX(i) + surface.getY(i) + surface.getZ(i))) assert.fail('Invalid pigment')
  }
  const ids = g.index.array
  for (let i = 0; i < ids.length; i += 3) {
    const j = ids[i],
      k = ids[i + 1],
      l = ids[i + 2]
    a.fromBufferAttribute(position, j)
    ab.fromBufferAttribute(position, k).sub(a)
    ac.fromBufferAttribute(position, l).sub(a)
    const face = ab.cross(ac)
    if (!(face.lengthSq() > 1e-20)) assert.fail('Invalid or collapsed triangle at ' + i)
    for (let t = i; t < i + 3; t++) {
      if (face.dot(a.fromBufferAttribute(normal, ids[t])) < 0) assert.fail('Folded vehicle surface at ' + i)
    }
    if (surface.getW(j) !== surface.getW(k) || surface.getW(j) !== surface.getW(l)) {
      assert.fail('Triangle crosses a material boundary at ' + i)
    }
  }
}

test('every garage model has complete near and distant meshes sharing one set of vertices', () => {
  assert.equal(profiles.length, cars.length)
  const buffers = new Set<ArrayBufferLike>()
  for (const m of cars.keys()) {
    const near = carGeometry(m),
      far = carGeometry(m, true)
    assert.equal(near, carGeometry(m))
    assert.equal(far, carGeometry(m, true))
    assert.equal(!near.wheel, isHoverBike(m))
    assert.equal(!far.wheel, isHoverBike(m))
    for (const key of ['body', 'glass', 'wheel', 'rearWheel'] as const) {
      const full = near[key],
        reduced = far[key]
      if (!full || !reduced) continue
      checkMesh(full)
      checkMesh(reduced)
      for (const name in full.attributes) assert.equal(full.attributes[name], reduced.attributes[name])
      assert.ok(reduced.index!.count < full.index!.count)
    }
    const triangles = (g: typeof near) =>
      (g.body.index!.count + g.glass.index!.count + 4 * (g.wheel?.index!.count ?? 0)) / 3
    assert.ok(triangles(far) < triangles(near) * 0.5)
    assert.ok(triangles(near) <= 150000 && triangles(far) <= 55000, cars[m].code + ' mesh budget')
    for (const g of [...Object.values(near), ...Object.values(far), bonnetGeometry(m), rearViewGeometry(m)]) {
      if (!g) continue
      for (const attr of [...Object.values(g.attributes), g.index!]) buffers.add(attr.array.buffer)
    }
  }
  const bytes = Array.from(buffers).reduce((sum, b) => sum + b.byteLength, 0)
  assert.ok(bytes <= 56 * 1024 * 1024, 'fleet geometry ' + bytes)
})

test('the garage camera keeps every model between the controls while turning', () => {
  const point = new Vector3()
  for (const [width, height, left, top, w, h] of [
    [568, 320, 276, 98, 280, 114],
    [800, 360, 310, 101, 452, 139],
    [393, 852, 16, 79, 339, 169],
    [1280, 720, 443, 66, 784, 534],
  ]) {
    const camera = new PerspectiveCamera(showroomFov, width / height, 0.074, 1650)
    for (const m of cars.keys()) {
      const area = { left, top, width: w, height: h }
      const { aim, distance, shiftX, shiftY } = garageCamera(m, area, width, height)
      camera.setViewOffset(width, height, -shiftX * width, shiftY * height, width, height)
      const radius = Math.cos(orbitElevation) * distance
      const { body, glass } = carGeometry(m)
      let fill = 0
      for (const angle of [-0.745, -0.83 * Math.PI, -Math.PI / 2, 0]) {
        camera.position.set(
          Math.sin(angle) * radius,
          aim + Math.sin(orbitElevation) * distance,
          Math.cos(angle) * radius
        )
        camera.lookAt(0, aim, 0)
        camera.updateMatrixWorld()
        let x0 = width,
          x1 = 0,
          y0 = height,
          y1 = 0
        for (const mesh of [body, glass]) {
          const vertices = mesh.attributes.position
          for (let i = 0; i < vertices.count; i++) {
            point.fromBufferAttribute(vertices, i)
            if (isHoverBike(m)) point.y += angle === 0 ? 0.043 : -0.015
            point.project(camera)
            const x = ((1 + point.x) * width) / 2,
              y = ((1 - point.y) * height) / 2
            x0 = Math.min(x0, x)
            x1 = Math.max(x1, x)
            y0 = Math.min(y0, y)
            y1 = Math.max(y1, y)
          }
        }
        assert.ok(x0 > left && y0 > top && x1 < left + w && y1 < top + h, cars[m].code + ' at ' + width)
        fill = Math.max(fill, (x1 - x0) / w, (y1 - y0) / h)
      }
      assert.ok(fill >= 0.75, cars[m].code + ' too small at ' + width)
    }
  }
})

test('the bonnet visible from the seat is cut from the exterior body', () => {
  for (const m of cars.keys()) {
    const { body } = carGeometry(m)
    const bonnet = bonnetGeometry(m)
    assert.equal(bonnet, bonnetGeometry(m))
    for (const name in body.attributes) assert.equal(bonnet.attributes[name], body.attributes[name])
    checkMesh(bonnet)
    assert.ok(bonnet.index!.count > 0 && bonnet.index!.count < body.index!.count)
    const { position } = bonnet.attributes
    if (isHoverBike(m)) assert.ok(bonnet.index!.array.some(i => position.getZ(i) < -1.25))
    else {
      const front = shell(m).start
      assert.ok(bonnet.index!.array.some(i => Math.abs(position.getZ(i) - front) < 1e-6))
    }
    assert.ok(bonnet.index!.array.every(i => position.getZ(i) < 0))
  }
})

test('parked vehicles expose both ends of the real body and reserve the cockpit for close-up parts', () => {
  for (const m of cars.keys()) {
    const deck = bonnetGeometry(m, true)
    const race = bonnetGeometry(m)
    assert.equal(deck, bonnetGeometry(m, true))
    const { body } = carGeometry(m)
    assert.equal(deck.attributes.position, body.attributes.position)
    const { position, surface } = deck.attributes
    const indices = deck.index!.array.subarray(0, deck.drawRange.count)
    assert.ok(indices.length > race.index!.count && indices.length < body.index!.count)
    assert.ok(indices.some(i => position.getZ(i) < -1.25))
    assert.ok(indices.some(i => position.getZ(i) > 1.25))
    assert.ok(!indices.some(i => surface.getW(i) === 24))
    if (isRoadster(m)) {
      // Roll hoops and raised fairings sit behind and above the driver's eye.
      const [, y, z] = cabinMounts[m].eye
      assert.ok(indices.some(i => position.getZ(i) > z && position.getY(i) > y))
    }
    if (isHoverBike(m)) assert.equal(deck.index, body.index)
    else {
      // The additional triangles must not restore the closed door skins.
      for (const i of indices.subarray(race.index!.count))
        assert.ok(position.getZ(i) >= profiles[m].roof[2] - 0.025)
    }
  }
})

test('rear cockpit views share the skin without drawing the showroom seats or the driver twice', () => {
  for (const m of cars.keys()) {
    const { body } = carGeometry(m)
    const exterior = rearViewGeometry(m)
    if (isHoverBike(m)) {
      assert.equal(exterior, body)
      continue
    }
    assert.equal(body.index, exterior.index)
    for (const name in body.attributes) assert.equal(exterior.attributes[name], body.attributes[name])
    const { start, count } = exterior.drawRange
    assert.equal(start, 0)
    assert.ok(count > 0 && count < body.index!.count && count % 3 === 0)
    const driver = (i: number) => body.attributes.surface.getW(i) === 24
    assert.ok(!body.index!.array.subarray(0, count).some(driver))
    assert.ok(body.index!.array.subarray(count).some(driver))
  }
})

test('fixed mirrors retain all potentially visible body triangles in order, including dented doors', () => {
  const point = new Vector4()
  for (const model of cars.keys()) {
    const { body } = carGeometry(model)
    const { position, surface } = body.attributes
    const full = body.index!.array
    const layout = mirrorViews(model, body)
    let released = 0
    // The garage changes the reflection axis with the viewing preset.
    assert.ok(mirrorViews(model).every(view => !view.body))
    for (const [index, view] of layout.entries()) {
      const subset = view.body!
      subset.addEventListener('dispose', () => released++)
      for (const name in body.attributes) assert.equal(subset.attributes[name], body.attributes[name])
      const visible = subset.index!.array
      assert.ok(visible.length < full.length / 2)
      const outside = new Uint8Array(position.count)
      const mask = (i: number, x: number) => {
        const p = view.position
        const clip = point
          .set(x - p.x, position.getY(i) - p.y, position.getZ(i) - p.z, 1)
          .applyMatrix4(view.project)
        const w = clip.w
        return (
          (clip.x < -w ? 1 : 0) |
          (clip.x > w ? 2 : 0) |
          (clip.y < -w ? 4 : 0) |
          (clip.y > w ? 8 : 0) |
          (clip.z < -w ? 16 : 0) |
          (clip.z > w ? 32 : 0)
        )
      }
      for (let i = 0; i < position.count; i++) {
        const x = position.getX(i)
        outside[i] = mask(i, x)
        if (surface.getW(i) === 23) outside[i] &= mask(i, x - Math.sign(x) * 0.071)
      }
      let j = 0
      for (let i = 0; i < full.length; i += 3) {
        const a = full[i],
          b = full[i + 1],
          c = full[i + 2]
        if (visible[j] === a && visible[j + 1] === b && visible[j + 2] === c) j += 3
        else if (!(outside[a] & outside[b] & outside[c]))
          assert.fail(cars[model].code + ' mirror ' + index + ' omitted a visible triangle')
      }
      assert.equal(j, visible.length)
    }
    disposeMirrorViews(layout)
    assert.equal(released, 3)
    assert.equal(body.attributes.position, position)
    assert.equal(body.index!.array, full)
  }
})

test('both bumpers meet the actual shell on both sides at each level of detail', () => {
  for (const m of cars.keys())
    for (const far of [false, true]) {
      if (isHoverBike(m)) continue
      const { body } = carGeometry(m, far)
      const p = body.attributes.position
      const { normal, surface } = body.attributes
      const vertices = [...new Set(body.index!.array)]
      const mould = shell(m)
      const { section } = groundProfile(mould)
      for (const end of [-1, 1] as const) {
        const z = end === -1 ? mould.start : mould.finish
        const points = vertices.filter(i => Math.abs(p.getZ(i) - z) < 1e-6)
        // A vertex on the join must occur in the shell and the end panel.
        for (const [curve, n] of [
          [(u: number) => mould.top(z, u), topSteps],
          [(v: number) => mould.side(z, mix(sillHeight, mould.sideHeight(z), v)), sideSteps],
        ] as const) {
          for (let i = 0; i <= n; i += far ? 2 : 1) {
            const [x, raw] = curve(i / n)
            const y = section(z, raw).height
            for (const sign of [-1, 1]) {
              const matches = points.filter(
                j => Math.abs(p.getX(j) - sign * x) < 1e-6 && Math.abs(p.getY(j) - y) < 1e-6
              )
              assert.ok(matches.length >= 2, cars[m].code + ' gap at ' + [x * sign, y, z])
              if (end === -1) {
                // The rolled shoulder and the lamp surround must meet on
                // the same tangent plane. Mirrored patches reverse winding.
                const paint = matches.filter(j => [1, 22, 23].includes(surface.getW(j)))
                assert.ok(paint.length >= 2)
                const first = new Vector3().fromBufferAttribute(normal, paint[0])
                for (const j of paint.slice(1)) {
                  const dot = first.dot(new Vector3().fromBufferAttribute(normal, j))
                  assert.ok(Math.abs(dot) > Math.cos(Math.PI / 90), cars[m].code + ' crease at ' + [x * sign, y, z])
                }
              }
            }
          }
        }
      }
    }
})

test('tyres, fixed calipers and visible light and exhaust anchors stay aligned with each model', () => {
  for (const m of cars.keys()) {
    const { body, wheel } = carGeometry(m)
    const { radius, tireHalfWidth } = profiles[m]
    if (wheel) {
      wheel.computeBoundingBox()
      const { min, max } = wheel.boundingBox!
      assert.ok(Math.abs(max.x - tireHalfWidth) < 1e-6)
      assert.ok(Math.abs(min.y + radius) < 1e-6 && Math.abs(max.y - radius) < 1e-6)
      const surface = wheel.attributes.surface
      assert.ok(wheel.index!.array.some(i => surface.getW(i) >= 32))
    } else assert.equal(radius + tireHalfWidth, 0)
    const { position: p, surface: s } = body.attributes
    const close = (v: V, type: number) => {
      for (const sign of [-1, 1]) {
        let distance = Infinity
        for (let i = 0; i < p.count; i++)
          if (s.getW(i) === type)
            distance = Math.min(distance, Math.hypot(p.getX(i) - sign * v[0], p.getY(i) - v[1], p.getZ(i) - v[2]))
        assert.ok(distance < 0.09, cars[m].code + ' detached emitter at ' + v)
      }
    }
    const { front, rear, outlets } = emitters[m]
    close(front, 8)
    close(rear, 7)
    for (const outlet of outlets) close(outlet, 5)
  }
})

test('a rolling tyre stays planted as the contact patch moves between tread samples', () => {
  for (const m of cars.keys()) {
    if (isHoverBike(m)) continue
    const { radius, hubHeight } = profiles[m]
    const squash = radius - hubHeight
    const flat = 0.58 * squash
    const transition = 2 * (squash - flat)
    for (const distant of [false, true]) {
      const wheel = carGeometry(m, distant).wheel!
      const { position, surface } = wheel.attributes
      const tread = [...new Set(wheel.index!.array)].filter(i => surface.getW(i) === 14)
      for (let step = 0; step < 64; step++) {
        const phase = (Math.PI * step) / 64
        const c = Math.cos(phase),
          s = Math.sin(phase)
        let height = Infinity
        for (const i of tread) height = Math.min(height, radius + c * position.getY(i) + s * position.getZ(i))
        const slope = Math.max(0, (height - flat) / transition)
        const gap = height >= flat + transition ? height - squash : 0.5 * transition * slope * slope
        assert.ok(gap < (distant ? 0.0017 : 0.000025), cars[m].code + ' tyre gap ' + gap)
      }
    }
  }
})

test('only the S9 reverses the fixed caliper, keeping both rolling assemblies identical', () => {
  for (const m of cars.keys())
    for (const distant of [false, true]) {
      const { wheel, rearWheel } = carGeometry(m, distant)
      assert.equal(!!rearWheel, cars[m].code === 'S9')
      if (!rearWheel) continue
      const front = wheel!.attributes,
        rear = rearWheel.attributes
      assert.deepEqual(wheel!.index!.array, rearWheel.index!.array)
      for (let i = 0; i < front.surface.count; i++) {
        const sign = front.surface.getW(i) >= 32 ? -1 : 1
        assert.equal(front.surface.getW(i), rear.surface.getW(i))
        for (const attr of ['position', 'normal']) {
          assert.equal(front[attr].getX(i), rear[attr].getX(i))
          assert.equal(front[attr].getY(i) * sign, rear[attr].getY(i))
          assert.equal(front[attr].getZ(i) * sign, rear[attr].getZ(i))
        }
      }
    }
})

test('bonnet vents open into recessed ducts in the garage, on the road and from the driver seat', () => {
  const material = new MeshBasicMaterial({ side: DoubleSide })
  const ray = new Raycaster()
  for (const m of [0, 1, 5, 7]) {
    const mould = shell(m)
    const { outlet, top } = mould
    const { section } = groundProfile(mould)
    assert.ok(outlet)
    for (const g of [carGeometry(m).body, carGeometry(m, true).body, bonnetGeometry(m)]) {
      const mesh = new Mesh(g, material)
      for (const sign of [-1, 1]) {
        // Sample a blade or ramp and the perforated shield through its gap.
        const hits = new Set<number>()
        for (const v of [0.1, 0.3, 0.55, 0.71, 0.875, 0.96]) {
          const [u, z] = outlet(0.5, v)
          const [x, raw] = top(z, u)
          const y = section(z, raw).height
          ray.set(new Vector3(x * sign, y + 0.1, z), new Vector3(0, -1, 0))
          const hit = ray.intersectObject(mesh)[0]
          assert.ok(hit && hit.point.y > y - 0.09, cars[m].code + ' open to the ground')
          assert.ok(hit.point.y < y + 0.006, cars[m].code + ' protruding blade')
          const kind = g.attributes.surface.getW(hit.face!.a)
          if (kind === 21) assert.ok(y - hit.point.y > 0.03, cars[m].code + ' grille on the paint')
          hits.add(kind)
        }
        assert.ok(hits.has(21) && hits.size > 1 && !hits.has(22), cars[m].code + ' blocked vent')
      }
    }
  }
  material.dispose()
})

function checkLights(models: number[], lamp: number, end: -1 | 1) {
  const material = new MeshBasicMaterial({ side: DoubleSide })
  const ray = new Raycaster()
  for (const m of models) {
    for (const far of [false, true]) {
      const { body } = carGeometry(m, far)
      const mesh = new Mesh(body, material)
      const { position, surface } = body.attributes
      const ids = body.index!.array
      const visible = new Set<number>()
      for (let t = 0; t < ids.length && visible.size < 2; t += 3) {
        if (surface.getW(ids[t]) !== lamp) continue
        const x = position.getX(ids[t])
        // A central high-mounted stop lamp is not either of the outer units.
        if (lamp === 7 && Math.abs(x) < emitters[m].rear[0] * 0.6) continue
        const side = Math.sign(x)
        if (visible.has(side)) continue
        // Aim at a cell. The geometric centre of a split lens can be a divider.
        const centre = new Vector3()
        for (let j = t; j < t + 3; j++) centre.add(new Vector3().fromBufferAttribute(position, ids[j]))
        ray.set(new Vector3(centre.x / 3, centre.y / 3, end * 4), new Vector3(0, 0, -end))
        const hit = ray.intersectObject(mesh)[0]
        if (surface.getW(hit.face!.a) === lamp) visible.add(side)
      }
      assert.deepEqual(visible, new Set([-1, 1]), cars[m].code + ' obscured lamp')
    }
  }
  material.dispose()
}

test('both headlights remain visible through the raked surrounds at either detail level', () => {
  checkLights([...cars.keys()], 8, -1)
})

test('both reversing lenses are visible from behind at either detail level', () => {
  checkLights([...cars.keys()], 27, 1)
})

test('brake lights are visible on both sides at either detail level', () => {
  checkLights([...cars.keys()], 7, 1)
})

test('the dashboard is visible below the glazing and above the liner in both closed-car meshes', () => {
  const material = new MeshBasicMaterial({ side: DoubleSide })
  const ray = new Raycaster()
  for (const model of cars.keys()) {
    if (isRoadster(model) || isHoverBike(model)) continue
    const mould = shell(model)
    const { dash } = dashboardProfile(mould, canopy(mould))
    const { section } = groundProfile(mould)
    for (const far of [false, true]) {
      const g = carGeometry(model, far)
      const pane = new Mesh(g.glass, material)
      const body = new Mesh(g.body, material)
      // Stay behind the demister slots and the parked wipers.
      for (const u of [0.25, 0.5, 0.75])
        for (const v of [0.4, 0.5, 2 / 3, 0.75]) {
          const [x, raw, z] = dash(u, v)
          const y = section(z, raw).height
          ray.set(new Vector3(x, 2, z), new Vector3(0, -1, 0))
          const hit = ray.intersectObject(body)[0]
          assert.ok(Math.abs(hit.point.y - y) < 0.002, cars[model].code + ' buried instrument hood')
          assert.ok(ray.intersectObject(pane)[0].point.y > hit.point.y, cars[model].code + ' exposed dashboard')
        }
    }
  }
  material.dispose()
})

test('both roadsters have real openings above the seats and only front glazing', () => {
  const material = new MeshBasicMaterial({ side: DoubleSide })
  const ray = new Raycaster()
  for (const m of cars.keys()) {
    if (!isRoadster(m)) continue
    const [x, y, z] = cabinMounts[m].helmet
    for (const far of [false, true]) {
      const { body, glass } = carGeometry(m, far)
      const mesh = new Mesh(body, material)
      ray.set(new Vector3(x, 2, z), new Vector3(0, -1, 0))
      const hit = ray.intersectObject(mesh)[0]
      assert.equal(body.attributes.surface.getW(hit.face!.a), 24, cars[m].code + ' helmet is covered')
      assert.ok(hit.point.y > y)
      ray.set(new Vector3(-x, 2, z - 0.17), new Vector3(0, -1, 0))
      assert.ok(ray.intersectObject(mesh)[0].point.y < y, cars[m].code + ' passenger space is closed')
      const { position, surface } = glass.attributes
      assert.ok(glass.index!.array.some(i => surface.getW(i) === 16))
      assert.ok(
        glass.index!.array.every(i => surface.getW(i) !== 17 && (surface.getW(i) !== 16 || position.getZ(i) < z))
      )
    }
  }
  material.dispose()
})

test('the rider leans into turns and clears the road even at maximum bank and pitch', () => {
  const model = cars.findIndex(c => c.code === 'H1')
  const { body } = carGeometry(model)
  const { surface, position } = body.attributes
  const frame = new Group(),
    p = new Vector3()
  assert.equal(cabinMounts[model].eye[0], 0)
  const finishes = new Set(Array.from(body.index!.array, i => surface.getW(i)))
  for (const id of [11, 24, 25, 28]) assert.ok(finishes.has(id), 'missing bike finish ' + id)
  for (const lean of [-0.15, 0, 0.15])
    for (const suspension of [-0.0325, 0.026]) {
      const rider = { lean, suspension, speed: 40 }
      poseBike(frame, 1.683, false, rider)
      frame.updateMatrix()
      assert.ok(lean === 0 || frame.rotation.z * lean < 0)
      let clearance = Infinity
      for (let i = 0; i < position.count; i++)
        clearance = Math.min(clearance, p.fromBufferAttribute(position, i).applyMatrix4(frame.matrix).y)
      assert.ok(clearance > 0.04, 'pod clearance ' + clearance)
      poseBike(frame, 0, true, rider)
      const height = frame.position.y
      poseBike(frame, 1, true, rider)
      assert.equal(frame.position.y, height)
      assert.ok(Math.abs(frame.rotation.z) <= 0.14)
    }
})

test('releasing the fleet disposes both detail levels and drops the model cache', () => {
  const car = carGeometry(0)
  const parts = [
    ...Object.values(car),
    ...Object.values(carGeometry(0, true)),
    bonnetGeometry(0),
    rearViewGeometry(0),
  ].filter(p => p !== null)
  let freed = 0
  for (const part of parts) part.addEventListener('dispose', () => freed++)
  disposeModels()
  assert.equal(freed, parts.length)
  assert.notEqual(car, carGeometry(0))
  disposeModels()
})
