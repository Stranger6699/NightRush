import assert from 'node:assert/strict'
import test from 'node:test'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, type BufferGeometry } from 'three'
import { cars, isHoverBike } from '../src/game/catalog'
import { mirrorMount } from '../src/graphics/carProfile'
import { DisplayBatch } from '../src/showroom/model'
import { bodyShell, ductColumns, ductRows, shell, type Shell } from '../src/showroom/models/carShell'
import { handleCenter, rockers, sideTrim, wingMount } from '../src/showroom/models/carTrim'
import { stampJoints } from '../src/showroom/models/panelJoints'

function trim(s: Shell) {
  const batch = new DisplayBatch()
  sideTrim(batch, s)
  return batch.geometry()
}

test('showroom: the side fittings are closed and each duct shares its entire perimeter with the stamped shell', () => {
  for (const m of cars.keys()) {
    if (isHoverBike(m)) continue
    const label = cars[m].code
    const s = shell(m)
    const part = trim(s)
    const vertices = new Map<string, number>()
    const edges = new Map<number, number>()
    const stride = part.attributes.position.count
    // Weld across hard normals and UV seams, then require two incident
    // faces per geometric edge. Only look up existing edges in the shell.
    const visit = (geometry: BufferGeometry, body = false) => {
      const position = geometry.attributes.position
      const indices = geometry.index!.array
      const ids = Array.from({ length: position.count }, (_, i) => {
        const key = [position.getX(i), position.getY(i), position.getZ(i)].map(x => Math.round(x * 1e6)).join(',')
        if (!body && !vertices.has(key)) vertices.set(key, i)
        return vertices.get(key) ?? -1
      })
      for (let i = 0; i < indices.length; i += 3) {
        for (let j = 0; j < 3; j++) {
          const a = ids[indices[i + j]],
            b = ids[indices[i + ((j + 1) % 3)]]
          if (a < 0 || b < 0) continue
          const edge = Math.min(a, b) * stride + Math.max(a, b)
          if (!body || edges.has(edge)) edges.set(edge, (edges.get(edge) ?? 0) + 1)
        }
      }
    }
    visit(part)
    const open = [...edges].filter(([, n]) => n === 1)
    const hasDuct = !!(s.intake || s.extractor)
    // Two sides of the car, two pairs of opposite edges, doubled sampling.
    assert.equal(open.length, hasDuct ? 8 * (ductColumns + ductRows(m)) : 0, label + ' open fitting')
    if (hasDuct) {
      const panels = new DisplayBatch()
      bodyShell(panels, s)
      const body = stampJoints(panels.geometry(), s)
      visit(body, true)
      body.dispose()
    }
    for (const [edge, n] of edges) assert.equal(n, 2, label + ' unmatched edge ' + edge)
    part.dispose()
  }
})

// Axial cuts through a fitting, measured inward from the underlying
// pressing. Stop at the centreline and weld hits on shared triangles.
function section(s: Shell, geometry: BufferGeometry, material: MeshBasicMaterial, d: number) {
  const mesh = new Mesh(geometry, material)
  const ray = new Raycaster()
  ray.ray.direction.set(-d, 0, 0)
  ray.far = 2
  return (z: number, y: number) => {
    ray.ray.origin.set(2 * d, y, z)
    const skin = s.side(z, y)[0]
    const hits = ray.intersectObject(mesh, false).map(hit => skin - d * hit.point.x)
    return hits.filter((x, i) => !i || x - hits[i - 1] > 0.0001)
  }
}

test('showroom: the front ports and side intakes have independent vanes ahead of their screens', () => {
  const material = new MeshBasicMaterial({ side: DoubleSide })
  for (const m of cars.keys()) {
    if (isHoverBike(m)) continue
    const code = cars[m].code
    const s = shell(m)
    const opening = s.extractor ?? s.intake
    if (code === 'RS' || code === 'SP') continue
    assert.ok(opening, code + ' missing side vent')
    const geometry = trim(s)
    for (const d of [-1, 1]) {
      const depths = section(s, geometry, material, d)
      const front = (u: number, v: number) => depths(...opening(u, v))[0]
      const vane = (u: number, v: number) => {
        const [face, back, screen] = depths(...opening(u, v))
        assert.ok(face < 0.008 && back - face > 0.01, code + ' thin or missing blade')
        assert.ok(screen - back > 0.018, code + ' blocked air channel')
        assert.ok(screen > (s.intake ? 0.08 : 0.043), code + ' shallow grille')
      }
      if (s.extractor) {
        if (code === 'GT') {
          for (const u of [0.14, 0.5, 0.86]) assert.ok(front(u, 0.5) > 0.039, 'GT shallow slot')
          for (const u of [0.315, 0.685]) assert.ok(Math.abs(front(u, 0.5)) < 0.003, 'GT missing bridge')
        } else {
          assert.ok(front(0.5, 0.38) > 0.043, code + ' shallow duct')
          for (const v of code === 'S9' ? [0.214, 0.5, 0.786] : [0.264, 0.491, 0.718]) vane(0.5, v)
        }
      } else if (code === 'XR') {
        vane(0.5, 0.693)
        vane(0.5, 0.318)
      } else {
        vane(code === 'LM' ? 0.8 : 0.6, 0.5)
      }
    }
    geometry.dispose()
  }
  material.dispose()
})

test('showroom: door pulls leave finger space, flush paddles stay low and sill returns penetrate the pressing', () => {
  const material = new MeshBasicMaterial({ side: DoubleSide })
  for (const m of cars.keys()) {
    if (isHoverBike(m)) continue
    const code = cars[m].code
    const s = shell(m)
    const geometry = trim(s)
    for (const d of [-1, 1]) {
      const depths = section(s, geometry, material, d)
      const { z, y } = handleCenter(s)
      assert.ok(s.door(s.side(z, y))[0] > 0.13 && s.sideHeight(z) - y > 0.04, code + ' handle at panel edge')
      const [face, back, pocket] = depths(z + 0.007, y)
      if (s.intake) {
        assert.ok(face < -0.004 && face > -0.012 && back > face + 0.004, code + ' paddle')
      } else {
        assert.ok(back - face > 0.013 && pocket - back > 0.023 && Math.abs(pocket) < 0.005, code + ' blocked pull')
      }
      const front = s.p.frontAxle + s.wheelFoot
      const rear = s.p.rearAxle - s.wheelFoot
      for (let i = 1; i < 20; i++) {
        const hits = depths(front + ((rear - front) * i) / 20, 0.158)
        assert.ok(hits[0] < -0.015 && hits[hits.length - 1] > 0.005, code + ' detached skirt at ' + i)
      }
    }
    geometry.dispose()
  }
  material.dispose()
})

test('showroom: the rocker and shoe are one solid and the rear fin clears the intake', () => {
  const material = new MeshBasicMaterial({ side: DoubleSide })
  const ray = new Raycaster()
  ray.ray.direction.set(0, -1, 0)
  for (const m of cars.keys()) {
    if (isHoverBike(m)) continue
    const code = cars[m].code
    const s = shell(m)
    const geometry = trim(s)
    // The intake lip now projects above the rocker in plan. Section
    // the closed rocker on its own, then check the complete assembly
    // for the gap under the inlet on each side.
    const batch = new DisplayBatch()
    rockers(batch, s)
    batch.mirrorX(0)
    const mesh = new Mesh(batch.geometry(), material)
    const front = s.p.frontAxle + s.wheelFoot
    const rear = s.p.rearAxle - s.wheelFoot
    for (const d of [-1, 1]) {
      const cut = (u: number, x?: number) => {
        const z = front + (rear - front) * u
        ray.ray.origin.set(d * (x ?? s.side(z, s.intake ? 0.23 : 0.2)[0] + 0.012), 0.294, z)
        const y = ray.intersectObject(mesh, false).map(hit => hit.point.y)
        return y.filter((height, i) => !i || y[i - 1] - height > 0.0001)
      }
      // A vertical section just outside the door crosses only the upper
      // return and the floor. An overlapping shoe adds two hidden faces.
      for (let i = 1; i < 32; i++) {
        const u = (i + 0.21) / 32
        const hits = cut(u)
        assert.equal(hits.length, 2, code + ' internal wall at ' + u)
        assert.ok(hits[0] > 0.17 && hits[1] > 0.1 && hits[1] < 0.115, code + ' floor clearance')
      }
      if (!s.intake) continue
      // Only the rising rear section reaches 30 mm beyond the tyre.
      const outside = s.p.trackHalf + s.p.tireHalfWidth + 0.03
      assert.equal(cut(0.38, outside).length, 0, code + ' wide front edge')
      const fin = cut(0.84, outside)
      assert.equal(fin.length, 2, code + ' missing fin')
      assert.ok(fin[1] > 0.175 && fin[0] - fin[1] > 0.01, code + ' shallow fin')
      const depths = section(s, geometry, material, d)
      for (let j = 1; j < 12; j++) {
        const lip: [number, number] = s.intake(j / 12, 0)
        assert.equal(depths(lip[0], lip[1] - 0.005).length, 0, code + ' rocker touching intake lip')
        assert.ok(depths(lip[0], lip[1] - 0.068)[0] < -0.035, code + ' missing shelf below intake')
      }
    }
    mesh.geometry.dispose()
    geometry.dispose()
  }
  material.dispose()
})

test('showroom: wing mirrors have a continuous pad, a clear hinge and recessed glass', () => {
  for (const m of cars.keys()) {
    if (isHoverBike(m)) continue
    const s = shell(m)
    for (const d of [-1, 1] as const) {
      const wing = wingMount(s, d)
      const { normal } = mirrorMount(m, d)
      for (let i = 0; i < 32; i++) {
        const u = i / 32
        assert.deepEqual(wing.pad(u, 1), wing.arm(u, 0))
        assert.ok(Math.abs(wing.pad(u, 0)[2] - s.hinge) > 0.01, cars[m].code + ' hinge trapped')
        const edge = wing.glass(u, 1)
        const recess = wing.rim(u, 0).reduce((sum, x, j) => sum + (x - edge[j]) * normal[j], 0)
        assert.ok(recess > 0.005, cars[m].code + ' exposed glass')
      }
    }
  }
})
test('showroom: both side screens have open cells and full-depth honeycomb walls', () => {
  const material = new MeshBasicMaterial({ side: DoubleSide })
  for (const m of [0, 1, 4, 5, 7]) {
    const s = shell(m)
    const port = (s.extractor ?? s.intake)!
    const g = trim(s)
    for (const d of [-1, 1]) {
      const depths = section(s, g, material, d)
      let holes = 0,
        lands = 0
      const [z, y] = port(s.intake ? 0.363 : 0.51, s.intake ? 0.53 : 0.376)
      for (let i = -30; i <= 30; i++) {
        const hit = depths(z + i * 0.001, y)
        if (hit.length === 1) holes++
        else if (
          hit.length === 3 &&
          Math.abs(hit[1] - hit[0] - 0.0098) < 0.00042 &&
          Math.abs(hit[2] - hit[1] - 0.0124) < 0.00015
        )
          lands++
      }
      assert.ok(holes >= 14 && lands >= 4, cars[m].code + ' grille openings ' + [holes, lands])
    }
    g.dispose()
  }
  material.dispose()
})
