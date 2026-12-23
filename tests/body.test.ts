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
  type BufferGeometry,
} from 'three'
import { cars, isHoverBike, isRoadster } from '../src/game/catalog'
import { poseBike } from '../src/graphics/bikePose'
import { bonnetGeometry, carGeometry, disposeModels, emitters } from '../src/graphics/body'
import { canopy } from '../src/graphics/carCabin'
import { cabinMounts, endSection, profiles, sideSteps, topSteps } from '../src/graphics/carProfile'
import { shell } from '../src/graphics/carShell'
import { dashboardCowl, dashboardEdge } from '../src/graphics/dashboard'
import { garageCamera, orbitElevation, showroomFov } from '../src/graphics/garageCamera'
import type { V } from '../src/graphics/mesh'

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
  }
  const ids = g.index.array
  for (let i = 0; i < ids.length; i += 3) {
    const j = ids[i],
      k = ids[i + 1],
      l = ids[i + 2]
    a.fromBufferAttribute(position, j)
    ab.fromBufferAttribute(position, k).sub(a)
    ac.fromBufferAttribute(position, l).sub(a)
    if (!(ab.cross(ac).lengthSq() > 1e-20)) assert.fail('Invalid or collapsed triangle at ' + i)
    if (surface.getW(j) !== surface.getW(k) || surface.getW(j) !== surface.getW(l)) {
      assert.fail('Triangle crosses a material boundary at ' + i)
    }
  }
}

test('every garage model has complete near and distant meshes sharing one set of vertices', () => {
  assert.equal(profiles.length, cars.length)
  for (const m of cars.keys()) {
    const near = carGeometry(m),
      far = carGeometry(m, true)
    assert.equal(near, carGeometry(m))
    assert.equal(far, carGeometry(m, true))
    assert.equal(!near.wheel, isHoverBike(m))
    assert.equal(!far.wheel, isHoverBike(m))
    for (const key of ['body', 'glass', 'wheel'] as const) {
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
  }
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
      const front = endSection(m, -1).z
      assert.ok(bonnet.index!.array.some(i => Math.abs(position.getZ(i) - front) < 1e-6))
    }
    assert.ok(bonnet.index!.array.every(i => position.getZ(i) < 0))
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
      for (const end of [-1, 1] as const) {
        const section = endSection(m, end)
        const points = vertices.filter(i => Math.abs(p.getZ(i) - section.z) < 1e-6)
        // A vertex on the join must occur in the shell and the end panel.
        for (const [curve, n] of [
          [section.top, topSteps],
          [section.side, sideSteps],
        ] as const) {
          for (let i = 0; i <= n; i += far ? 2 : 1) {
            const [x, y, z] = curve(i / n)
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
    const { tireRadius, tireHalfWidth } = profiles[m]
    if (wheel) {
      wheel.computeBoundingBox()
      const { min, max } = wheel.boundingBox!
      assert.ok(Math.abs(max.x - tireHalfWidth) < 1e-6)
      assert.ok(Math.abs(min.y + tireRadius) < 1e-6 && Math.abs(max.y - tireRadius) < 1e-6)
      const surface = wheel.attributes.surface
      assert.ok(surface.array.some((v, i) => i % 4 === 3 && v >= 32))
    } else assert.equal(tireRadius + tireHalfWidth, 0)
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

test('bonnet vents open into recessed ducts in the garage, on the road and from the driver seat', () => {
  const material = new MeshBasicMaterial({ side: DoubleSide })
  const ray = new Raycaster()
  for (const m of [0, 1, 5, 7]) {
    const { outlet, top } = shell(m)
    assert.ok(outlet)
    for (const g of [carGeometry(m).body, carGeometry(m, true).body, bonnetGeometry(m)]) {
      const mesh = new Mesh(g, material)
      for (const sign of [-1, 1]) {
        // Sample a blade or ramp and the perforated shield through its gap.
        const hits = new Set<number>()
        for (const v of [0.1, 0.3, 0.55, 0.71, 0.875, 0.96]) {
          const [u, z] = outlet(0.5, v)
          const [x, y] = top(z, u)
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
        const side = Math.sign(position.getX(ids[t]))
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
  checkLights(
    [...cars.keys()].filter(m => !isHoverBike(m)),
    8,
    -1
  )
})

test('both reversing lenses are visible from behind at either detail level', () => {
  checkLights([3, 4, 5, 6, 7, 8], 27, 1)
})

test('the dashboard is visible below the glazing and above the liner in both closed-car meshes', () => {
  const material = new MeshBasicMaterial({ side: DoubleSide })
  const ray = new Raycaster()
  for (const model of cars.keys()) {
    if (isRoadster(model) || isHoverBike(model)) continue
    const glass = canopy(shell(model))
    const { top } = dashboardEdge({ model, glass, tub: null })
    const { cowl } = dashboardCowl(model, glass, top)
    for (const far of [false, true]) {
      const g = carGeometry(model, far)
      const pane = new Mesh(g.glass, material)
      const body = new Mesh(g.body, material)
      for (const u of [0.25, 0.5, 0.75])
        for (const v of [1 / 3, 2 / 3]) {
          const [x, y, z] = cowl(u, v)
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
  const parts = [...Object.values(car), ...Object.values(carGeometry(0, true)), bonnetGeometry(0)].filter(
    p => p !== null
  )
  let freed = 0
  for (const part of parts) part.addEventListener('dispose', () => freed++)
  disposeModels()
  assert.equal(freed, parts.length)
  assert.notEqual(car, carGeometry(0))
  disposeModels()
})
