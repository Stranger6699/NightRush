import assert from 'node:assert/strict'
import test from 'node:test'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3, type BufferGeometry } from 'three'
import { cars } from '../src/game/catalog'
import { sillHeight } from '../src/graphics/carProfile'
import { groundProfile } from '../src/showroom/models/clearance'
import { DisplayBatch } from '../src/showroom/model'
import { bodyShell, crown, shell, type Shell } from '../src/showroom/models/carShell'
import { stampJoints } from '../src/showroom/models/panelJoints'
import { decks } from '../src/showroom/models/carDeck'
import { front, frontPanels } from '../src/showroom/models/carFront'
import { rear } from '../src/showroom/models/carRear'
import { cross, sub, unit } from '../src/graphics/mesh'
import { cabin, canopy, sideWindow } from '../src/showroom/models/carCabin'

// Inspect the *unfolded* shell. A fold or flipped patch can be invisible
// in a beauty shot if the surface is rendered from both sides.
function smoothPanels(g: BufferGeometry, code: string) {
  const { position, normal, surface } = g.attributes
  const index = g.index!.array
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3()
  let min = 1
  for (let i = 0; i < index.length; i += 3) {
    const id = index[i],
      tag = surface.getW(id)
    if (tag !== 22 && tag !== 23) continue
    a.fromBufferAttribute(position, id)
    b.fromBufferAttribute(position, index[i + 1]).sub(a)
    c.fromBufferAttribute(position, index[i + 2]).sub(a)
    const face = b.cross(c).normalize()
    for (let j = 0; j < 3; j++) min = Math.min(min, face.dot(a.fromBufferAttribute(normal, index[i + j])))
  }
  assert.ok(min > 0.9, code + ' bent or inverted panel ' + min)
}

function verifyCuts(shape: Shell, g: BufferGeometry) {
  const code = cars[shape.m].code
  const mat = new MeshBasicMaterial({ side: DoubleSide })
  const mesh = new Mesh(g, mat)
  const ray = new Raycaster()
  ray.ray.direction.set(0, -1, 0)
  const down = (x: number, z: number) => {
    ray.ray.origin.set(x, 2, z)
    return ray.intersectObject(mesh, false)[0]?.point.y ?? 0
  }
  for (const d of [-1, 1]) {
    for (const hole of [shape.outlet, shape.scoop, shape.deckOpening, shape.sideGallery, shape.rearSlot]) {
      if (!hole) continue
      const [u, z] = hole(0.44, 0.61)
      const [x, y] = shape.top(z, d * u)
      assert.ok(down(x, z) < y - 0.11, code + ' blocked deck aperture at ' + z)
    }
    assert.ok(Math.abs(down(d * 0.283, 0.019) - 0.17) < 1e-6, code + ' closed passenger well')
  }
  stampJoints(g, shape)
  // Find the rear vertical edge of the door without using any of the
  // short pieces of geometry made by stampJoints. Probe the lip on either side.
  const y = 0.52
  let a = -0.29,
    b = 0.86
  for (let i = 0; i < 24; i++) {
    const z = (a + b) / 2
    if (shape.door(shape.side(z, y))[0] > 0) a = z
    else b = z
  }
  for (const d of [-1, 1]) {
    ray.ray.direction.set(-d, 0, 0)
    for (const offset of [-0.011, 0, 0.011]) {
      const z = a + offset
      ray.ray.origin.set(d * 2, y, z)
      const hit = ray.intersectObject(mesh, false)[0]
      assert.ok(hit, code + ' open cut through door')
      const depth = shape.side(z, y)[0] - d * hit.point.x
      const tag = g.attributes.surface.getW(hit.face!.a)
      if (offset === 0) {
        assert.equal(tag, 3, code + ' missing door seal')
        assert.ok(depth > 0.006 && depth < 0.011, code + ' seal depth ' + depth)
      } else {
        assert.equal(tag, 23, code + ' missing painted door edge')
        assert.ok(Math.abs(depth) < 0.0007, code + ' bent door edge ' + depth)
      }
    }
  }
  mat.dispose()
}

test('Showroom body panels flow into the shoulder and openings are cut through the skin', () => {
  for (let m = 0; m < 8; m++) {
    const b = new DisplayBatch(),
      shape = shell(m),
      code = cars[m].code
    for (let i = 0; i <= 128; i++) {
      const z = shape.start + ((shape.finish - shape.start) * i) / 128
      const side = shape.side(z, shape.sideHeight(z)),
        crown = shape.top(z, 1)
      assert.ok(Math.hypot(crown[0] - side[0], crown[1] - side[1]) < 1e-9, code + ' open shoulder')
    }
    bodyShell(b, shape)
    const g = b.geometry()
    smoothPanels(g, code)
    verifyCuts(shape, g)
    g.dispose()
  }
})
// Compare the shared vertices of the two pressings beside each side
// window. Joining the endpoints alone can leave a kink half way across.
function verifyWindowRails(g: BufferGeometry, s: Shell) {
  const glasshouse = canopy(s)
  const { surface, position, normal } = g.attributes
  for (const d of [-1, 1]) {
    const { start, end, side, bounds } = sideWindow(s, glasshouse, d)
    for (const t of [start, end]) {
      const { lower, upper } = bounds(t)
      for (const v of [lower / 2, (upper + 1) / 2]) {
        const [x, y, z] = side(t, v).map(Math.fround)
        const matches: Vector3[] = []
        for (let i = 0; i < position.count; i++) {
          if (surface.getW(i) === 1 && position.getZ(i) === z && position.getX(i) === x && position.getY(i) === y)
            matches.push(new Vector3().fromBufferAttribute(normal, i))
        }
        const where = cars[s.m].code + ' side window at ' + [x, y, z]
        assert.equal(matches.length, 2, where)
        assert.ok(Math.abs(matches[0].dot(matches[1])) > 0.99999, where + ' crease')
      }
    }
  }
}

test('Showroom window rails meet the pillars and cabin supports stay above the floor pan', () => {
  for (let m = 0; m < 8; m++) {
    const b = new DisplayBatch(),
      windows = new DisplayBatch()
    const s = shell(m)
    cabin(b, windows, s)
    const g = b.geometry()
    if (m < 6) verifyWindowRails(g, s)
    g.computeBoundingBox()
    const y = g.boundingBox!.min.y
    assert.ok(y >= 0.129, cars[m].code + ' cabin minimum height ' + y)
    g.dispose()
  }
})

test('Showroom quarter panels turn continuously towards the axle without a reverse dent', () => {
  for (let m = 0; m < 8; m++) {
    const s = shell(m)
    for (const [end, axle] of [
      [s.start, s.p.frontAxle],
      [s.finish, s.p.rearAxle],
    ]) {
      const step = (axle - end) / 96
      // Work in horizontal sections of the original pressing, before the
      // wheel aperture is trimmed. A concave run reverses the strip light.
      for (const y of [0.198, 0.27, 0.395, 0.508, 0.552, 0.621, 0.65]) {
        let last = Infinity
        let x = s.side(end, y)[0]
        for (let i = 1; i <= 96; i++) {
          const z = end + i * step
          const q = s.side(z, y)[0]
          const slope = (q - x) / Math.abs(step)
          assert.ok(slope - last < 0.0001, cars[m].code + ' reverse curvature at ' + [y, z])
          x = q
          last = slope
        }
      }
    }
  }
})

// Maximum signed distance to a chord in the section, in metres.
function hollow(points: [number, number][]) {
  let depth = 0
  for (let a = 0; a < points.length; a++) {
    const [y, z] = points[a]
    for (let b = a + 2; b < points.length; b++) {
      const dy = points[b][0] - y,
        dz = points[b][1] - z
      const length = Math.hypot(dy, dz)
      for (let j = a + 1; j < b; j++) {
        const [h, t] = points[j]
        depth = Math.max(depth, (dy * (t - z) - dz * (h - y)) / length)
      }
    }
  }

  return depth
}

// Slice across the complete lamp pressing in plan. A curved aperture
// can have a perfect seal and still sit in a much wider dent.
test('Showroom headlamp surrounds turn continuously into the front corners', () => {
  for (let m = 0; m < 8; m++) {
    const s = shell(m)
    const { face, cheek } = frontPanels(s)
    const cap = face(1, 1)[1]
    for (const y of [0.26, 0.39, 0.46, 0.51, 0.55, 0.59, cap - 0.031, cap - 0.009]) {
      const points: [number, number][] = []
      const add = (sample: (v: number) => number[]) => {
        if (sample(1)[1] < y || sample(0)[1] > y) return
        let lo = 0,
          hi = 1
        for (let k = 0; k < 18; k++) {
          const mid = (lo + hi) / 2
          if (sample(mid)[1] < y) lo = mid
          else hi = mid
        }
        const [x, , z] = sample((lo + hi) / 2)
        points.push([x, z])
      }
      for (let i = 0; i < 28; i++) add(v => face(0.44 + (0.56 * i) / 28, v))
      for (let i = 0; i < 24; i++) add(v => cheek(v, i / 24))
      for (let i = 0; i <= 20; i++) {
        const z = s.start + ((s.p.frontAxle - s.start) * i) / 20
        if (s.sideHeight(z) >= y) points.push([s.side(z, y)[0], z])
      }
      assert.ok(hollow(points) < 0.001, cars[m].code + ' dent across lamp at ' + y)
    }
  }
})

// Check the reflected strip as it travels from the lamp past the side
// repeater. Sections in a fixed x or y plane can miss a short twist on
// this diagonal even when their chord error stays below one millimetre.
test('Showroom front corners turn in one direction across the side repeater', () => {
  const step = 0.001
  const direction = (surface: ReturnType<typeof frontPanels>['cheek'], u: number, t: number) => {
    const up = sub(surface(Math.min(u + step, 1), t), surface(u - step, t))
    const along = sub(surface(u, Math.min(t + step, 1)), surface(u, Math.max(t - step, 0)))
    const n = cross(unit(up), unit(along))
    // A collapsed row makes the one-sided grid normal unstable.
    assert.ok(Math.hypot(...n) > 0.075, 'collapsed lamp return')
    return unit(n)
  }
  for (let m = 0; m < 8; m++) {
    const s = shell(m)
    const { cheek, hood } = frontPanels(s)
    const flank = (u: number, t: number) => {
      const z = s.start + 0.162 * t
      return s.side(z, sillHeight + (s.sideHeight(z) - sillHeight) * u)
    }
    for (let row = 17; row <= 24; row++) {
      const u = row / 24
      let low = Infinity
      for (let j = 0; j <= 50; j++) {
        const t = j / 48
        const n = j <= 48 ? direction(cheek, u, t) : direction(flank, u, t - 1)
        const where = cars[m].code + ' at ' + [row, j]
        const yaw = Math.atan2(Math.abs(n[2]), Math.abs(n[0]))
        assert.ok(yaw < low + Math.PI / 720, where + ' reverse bend')
        low = Math.min(low, yaw)
        if (row === 24 && j <= 48) {
          const other = direction(hood, 1, t)
          assert.ok(Math.hypot(...cross(n, other)) < Math.sin(Math.PI / 360), where + ' creased shoulder')
        }
      }
    }
  }
})

// Section the pressed skin in world space. Constant mesh coordinates drift
// sideways around a lamp and miss the dip just above the outer corner.
test('Showroom front wings roll from lamp to axle without a hollow or a folded edge', () => {
  for (let m = 0; m < 8; m++) {
    const s = shell(m),
      nose = frontPanels(s)
    for (const x of [
      0, 0.22, 0.415, 0.56, 0.626, 0.685, 0.704, 0.733, 0.75, 0.78, 0.81, 0.842, 0.855, 0.865, 0.881, 0.897, 0.916,
      0.937, 0.958,
    ]) {
      const points: [number, number][] = []
      for (let i = 0; i <= 72; i++) {
        const path = (u: number) =>
          i < 8
            ? nose.face(u, 0.8 + i / 40)
            : i < 40
              ? nose.hood(u, (i - 8) / 32)
              : s.top(s.start + ((s.p.frontAxle - s.start) * (i - 40)) / 32, u)
        if (path(1)[0] < x) continue
        let a = 0,
          b = 1
        for (let j = 0; j < 22; j++) {
          const t = (a + b) * 0.5
          if (path(t)[0] < x) a = t
          else b = t
        }
        const [, y, z] = path((a + b) * 0.5)
        if (points.length && z <= points[points.length - 1][1])
          assert.fail(cars[m].code + ' folded edge at ' + [x, z])
        points.push([y, z])
      }
      const depth = hollow(points)
      assert.ok(depth < 0.0008, cars[m].code + ' wing hollow ' + depth + ' at ' + x)
    }
  }
})

test('Showroom GT ram inlet and reverse S9 cowl have a clear path down to their grille', () => {
  const mat = new MeshBasicMaterial({ side: DoubleSide })
  for (const m of [2, 4]) {
    const s = shell(m),
      batch = new DisplayBatch()
    decks(batch, new DisplayBatch(), s)
    const g = batch.geometry(),
      part = new Mesh(g, mat)
    const dir = m === 2 ? 1 : -1
    const ray = new Raycaster(new Vector3(), new Vector3(0, 0, dir))
    for (const q of [-0.31, -0.19, 0.19, 0.31]) {
      const [u, z] = s.scoop!(Math.abs(q), dir === 1 ? 0 : 1)
      const [x, y] = s.top(z, Math.sign(q) * u)
      ray.ray.origin.set(x, y + 0.031, z - 0.15 * dir)
      const hit = ray.intersectObject(part, false)[0]
      assert.ok(hit, cars[m].code + ' missing grille')
      assert.equal(g.attributes.surface.getW(hit.face!.a), 13, cars[m].code + ' blocked inlet')
      const run = (hit.point.z - z) * dir
      assert.ok(run > 0.035 && run < 0.063, cars[m].code + ' inlet depth ' + run)
    }
    g.dispose()
  }
  mat.dispose()
})

test('Showroom VX glazing clears both banks of the engine and has a recessed vent behind it', () => {
  const mat = new MeshBasicMaterial({ side: DoubleSide })
  const s = shell(1),
    b = new DisplayBatch(),
    w = new DisplayBatch()
  decks(b, w, s)
  const glass = new Mesh(w.geometry(), mat),
    engine = new Mesh(b.geometry(), mat)
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
  for (const d of [-1, 1]) {
    for (const q of [0.13, 0.3, 0.51, 0.67]) {
      for (const v of [0.22, 0.41, 0.585, 0.77]) {
        const [u, z] = s.deckOpening!(q, v)
        const [x] = s.top(z, d * u)
        ray.ray.origin.set(x, 2, z)
        const outer = ray.intersectObject(glass, false)[0],
          inner = ray.intersectObject(engine, false)[0]
        assert.ok(outer && inner, 'VX open bay')
        assert.equal(glass.geometry.attributes.surface.getW(outer.face!.a), 30)
        const clearance = inner.distance - outer.distance
        assert.ok(clearance > 0.011 && clearance < 0.088, 'VX engine clearance ' + clearance)
      }
    }
    const [u, z] = s.rearSlot!(0.61, 0.86)
    const [x, y] = s.top(z, d * u)
    ray.ray.origin.set(x, 2, z)
    const hit = ray.intersectObject(engine, false)[0]
    assert.ok(hit && y - hit.point.y > 0.027, 'VX rear slot blocked')
  }
  glass.geometry.dispose()
  engine.geometry.dispose()
  mat.dispose()
})

test('Showroom bumper joints are rolled into both wings and bedded on rubber', () => {
  const mat = new MeshBasicMaterial({ side: DoubleSide })
  const ray = new Raycaster()
  for (let m = 0; m < 8; m++) {
    const s = shell(m),
      b = new DisplayBatch(),
      w = new DisplayBatch()
    bodyShell(b, s)
    const nose = front(b, w, s)
    const tail = rear(b, w, s)
    // Follow the actual height of the lamp-to-wheel seam, including the
    // different approach angles of the bumper and sill after installation.
    const { section } = groundProfile(s)
    let station = -Infinity,
      last = Infinity
    for (const [x, y, z] of nose) {
      const { height } = section(z, y)
      assert.ok(x + z > station && height < last + 0.00001, cars[m].code + ' reversed front joint at ' + z)
      station = x + z
      last = height
    }
    const begin = b.count
    const g = stampJoints(b.geometry(), s, { nose, tail })
    const part = new Mesh(g, mat)
    for (const path of [nose, tail]) {
      // Check the seal itself reaches the arch return on both sides.
      // On RS a separate moulding laps over the end of the cut.
      const { position, surface } = g.attributes
      const [, tipY, tipZ] = path[path.length - 1]
      const axle = tipZ < 0 ? s.p.frontAxle : s.p.rearAxle
      const nearest = [Infinity, Infinity]
      for (let i = begin; i < position.count; i++) {
        if (surface.getW(i) !== 3) continue
        const x = position.getX(i),
          y = position.getY(i),
          z = position.getZ(i)
        if (Math.abs(x) < 0.5 || Math.abs(y - tipY) > 0.034 || Math.abs(z - tipZ) > 0.1) continue
        const side = x < 0 ? 0 : 1
        const gap = Math.hypot(z - axle, y - crown) - s.opening
        nearest[side] = Math.min(nearest[side], gap)
      }
      const tolerance = m === 3 ? 0.032 : 0.0002
      for (const d of nearest)
        assert.ok(Math.abs(d) < tolerance, cars[m].code + ' unfinished bumper joint at ' + tipZ + ' gap ' + d)
      // In the quarter between each lamp and the wheel we can measure
      // the return relative to the smooth, uncut outside of the panel.
      const [, y, z] = path[path.length - 9]
      for (const d of [-1, 1]) {
        ray.ray.direction.set(-d, 0, 0)
        for (const dt of [-0.013, 0, 0.013]) {
          ray.ray.origin.set(d * 1.5, y + dt, z)
          const hit = ray.intersectObject(part, false)[0]
          const where = cars[m].code + ' at ' + z + ' / ' + dt
          assert.ok(hit, where)
          const depth = s.side(z, y + dt)[0] - d * hit.point.x
          if (dt === 0) {
            assert.equal(g.attributes.surface.getW(hit.face!.a), 3, where)
            assert.ok(depth > 0.006 && depth < 0.013, where + ' depth ' + depth)
          } else {
            assert.ok(Math.abs(depth) < 0.0012, where + ' kink ' + depth)
          }
        }
      }
    }
    g.dispose()
  }
  mat.dispose()
})

test('Showroom door skin rolls into the wing without a second outward kink', () => {
  for (let m = 0; m < 8; m++) {
    const s = shell(m)
    for (let i = 0; i <= 114; i++) {
      const z = s.start + ((s.finish - s.start) * i) / 114
      const h = s.sideHeight(z)
      const xAt = (v: number) => s.side(z, sillHeight + v * (h - sillHeight))[0]
      let peak = 0,
        last = xAt(0)
      for (let j = 1; j <= 100; j++) {
        const x = xAt(j / 100)
        if (last < peak - 0.00001 && x > last + 0.000001)
          assert.fail(cars[m].code + ' pinched shoulder at ' + [z, j])
        peak = Math.max(peak, x)
        last = x
      }
      const [x, y] = s.top(z, 0.999999)
      const flank = (last - xAt(0.999999)) / (0.000001 * (h - sillHeight))
      const deck = (last - x) / (h - y)
      assert.ok(Math.abs(flank - deck) < 0.01, cars[m].code + ' mismatched crown slope at ' + z)
    }
  }
})

test('Showroom valances rise towards the bumpers without compressing a pipe or moving an arch crown', () => {
  for (let m = 0; m < 8; m++) {
    const s = shell(m)
    const { section } = groundProfile(s)
    const { frontAxle: f, rearAxle: r, length } = s.p
    const floor = section(0, 0.104).height
    assert.ok(floor > 0.113 && floor < 0.145)
    for (const z of [f, r]) {
      assert.equal(section(z, 0.756).height, 0.756)
      assert.equal(section(z, 0.756).dy, 1)
    }
    for (const sign of [-1, 1]) {
      let clearance = 0
      for (let i = 0; i <= 96; i++) {
        const z = (sign * i * length) / 96
        const { height } = section(z, 0.109)
        assert.ok(height >= clearance, cars[m].code + ' lower valance at ' + z)
        clearance = height
        for (let j = 0; j <= 96; j++) {
          const y = j / 96
          const { dy, dz } = section(z, y)
          const diff = (a: number, b: number) =>
            (section(z + a, y + b).height - section(z - a, y - b).height) / 0.000002
          if (dy < 0.64 || Math.abs(diff(0, 0.000001) - dy) > 0.00001 || Math.abs(diff(0.000001, 0) - dz) > 0.00001)
            assert.fail(cars[m].code + ' wrong normal transform at ' + [z, y])
        }
      }
      assert.ok(clearance > floor)
    }
    const y = [0.242, 0.51, 0.237, 0.241, 0.241, 0.47, 0.229, 0.438][m]
    const rPipe = [0.057, 0.075, 0.067, 0.069, 0.063, 0.074, 0.068, 0.089][m]
    const span = section(length, y + rPipe).height - section(length, y - rPipe).height
    assert.ok(Math.abs(span - 2 * rPipe) < 1e-8, cars[m].code + ' flattened exhaust')
  }
})

test('Showroom windshields and rear glass have one continuous bow, with no reverse curvature', () => {
  for (let m = 0; m < 8; m++) {
    const s = shell(m),
      c = canopy(s)
    const { pane } = c
    const glass = m < 6 ? [c.front, c.rear] : [c.front]
    for (const { start, end, edge } of glass) {
      const previous = new Float64Array(33).fill(-1)
      for (let i = 0; i <= 32; i++) {
        const t = start + 0.0001 + ((end - start - 0.0002) * i) / 32
        let last = 0
        for (let j = 0; j <= 32; j++) {
          const u = (edge * j) / 32,
            h = 0.00001
          const [x, y, z] = unit(cross(sub(pane(t + h, u), pane(t - h, u)), sub(pane(t, u + h), pane(t, u - h))))
          // The outward normal turns in only one direction across
          // either arc of a pane. A reversal kinks the reflected strip.
          if (y <= 0 || x < last - 0.00001 || z < previous[j] - 0.00001)
            assert.fail(cars[m].code + ' distorted windshield at ' + [t, u])
          previous[j] = z
          last = x
        }
      }
    }
    if (m >= 6) continue
    const [, a, b] = s.p.roof
    let peak = 0,
      last = 0
    for (let j = 0; j <= 120; j++) {
      const h = pane(a + ((b - a) * j) / 120, 0)[1]
      if (last < peak - 0.00002 && h > last + 0.000001) assert.fail(cars[m].code + ' dipped roof')
      peak = Math.max(h, peak)
      last = h
    }
  }
})
