import assert from 'node:assert/strict'
import test, { after } from 'node:test'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { cars } from '../src/game/catalog'
import { TAU } from '../src/game/math'
import { profiles } from '../src/graphics/carProfile'
import { DisplayBatch, displayGeometry } from '../src/showroom/model'
import { hoverBike, hoverEmitters } from '../src/showroom/models/hoverBike'
import { cabin, canopy, seatProfile } from '../src/showroom/models/carCabin'
import { roadsterTub, shell } from '../src/showroom/models/carShell'
import { roadsterFrame } from '../src/showroom/models/roadsterCabin'
import { windscreenTrim } from '../src/showroom/models/windscreenTrim'
import { windscreen } from '../src/graphics/windscreen'
import { Batch, type V } from '../src/graphics/mesh'

const material = new MeshBasicMaterial({ side: DoubleSide })
after(() => material.dispose())

function probe(model: number, body = displayGeometry(model).body) {
  const mesh = new Mesh(body, material)
  const ray = new Raycaster()
  return (origin: V, direction: V) => {
    ray.set(new Vector3(...origin), new Vector3(...direction))
    const hit = ray.intersectObject(mesh, false)[0]
    assert.ok(hit, cars[model].code + ' missing surface at ' + origin)
    return { type: body.attributes.surface.getW(hit.face!.a), point: hit.point }
  }
}

test('showroom: open cabins and H1 have no folded triangles or exposed dash returns', () => {
  const a = new Vector3(),
    edge = new Vector3(),
    delta = new Vector3(),
    n = new Vector3()
  for (const code of ['SP', 'XR', 'H1']) {
    const model = cars.findIndex(c => c.code === code)
    const body = new DisplayBatch(),
      glass = new DisplayBatch()
    if (code === 'H1') hoverBike(body, glass)
    else cabin(body, glass, shell(model))
    for (const batch of [body, glass]) {
      const g = batch.geometry()
      const { position, normal, surface } = g.attributes
      const index = g.index!.array
      // Unit normals alone do not detect a bend that inverts one end
      // of a tapered panel. Check every corner against the actual face.
      for (let i = 0; i < index.length; i += 3) {
        a.fromBufferAttribute(position, index[i])
        edge.fromBufferAttribute(position, index[i + 1]).sub(a)
        delta.fromBufferAttribute(position, index[i + 2]).sub(a)
        const face = edge.cross(delta)
        for (let j = 0; j < 3; j++) {
          n.fromBufferAttribute(normal, index[i + j])
          if (!(face.dot(n) > 0)) assert.fail(code + ' folded face at ' + a.toArray())
        }
      }
      if (batch === body && code !== 'H1') {
        // An underside return used to cut a dark line across the crest
        // of each dash just behind the centre display.
        const { front } = roadsterTub(shell(model))
        const mesh = new Mesh(g, material)
        const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
        const end = code === 'SP' ? -0.585 : -0.775
        for (const x of [-0.073, 0.03, 0.117]) {
          let cover
          for (let z = front + 0.061; z < end; z += 0.006) {
            ray.ray.origin.set(x, 0.983, z)
            const hit = ray.intersectObject(mesh, false)[0]
            assert.ok(hit, code + ' open dash')
            const color = surface.getX(hit.face!.a)
            cover ??= color
            assert.equal(color, cover, code + ' dash seam at ' + [x, z])
          }
        }
      }
      g.dispose()
    }
  }
})

test('showroom: mirrors clear the windscreen and parked blades touch it on all eight cars', () => {
  for (let model = 0; model < 8; model++) {
    const s = shell(model),
      shape = canopy(s)
    const b = new Batch()
    windscreenTrim(b, s, shape)
    const g = b.geometry()
    const { position, surface } = g.attributes
    let clearance = Infinity
    for (let i = 0; i < position.count; i++) {
      if (surface.getW(i) !== 29) continue
      const x = position.getX(i),
        y = position.getY(i),
        z = position.getZ(i)
      let t = z,
        q = x / 0.645
      for (let j = 0; j < 5; j++) {
        const p = shape.pane(t, q)
        t += z - p[2]
        q += (x - p[0]) / 0.645
      }
      clearance = Math.min(clearance, shape.pane(t, q)[1] - y)
    }
    assert.ok(Number.isFinite(clearance) && clearance > 0.01, cars[model].code + ' mirror too close to glass')
    const mesh = new Mesh(g, material)
    const { point, spindles, glass, rise, run } = windscreen(model, shape)
    const normal = new Vector3(0, run, -rise).normalize()
    for (const p of spindles) {
      const c = Math.cos(p.z),
        s = Math.sin(p.z)
      const section = (r: number, h: number) => {
        const origin = new Vector3(...point(p.x - c * r + s * h, p.y + s * r + c * h).position).addScaledVector(
          normal,
          0.04
        )
        const hits = new Raycaster(origin, normal.clone().negate()).intersectObject(mesh)
        return hits.map(hit => 0.04 - hit.distance)
      }
      assert.ok(section(0, 0)[0] > 0.02, cars[model].code + ' missing pivot')
      for (const r of [glass.w + 0.03, p.w - 0.03]) {
        const hits = section(r, glass.z)
        assert.ok(hits[0] > 0.01 && Math.min(...hits) < 0.001, cars[model].code + ' blade lifted off pane')
      }
    }
    g.dispose()
  }
})

test('showroom: both roadster windscreens meet a closed frame around each upper corner', () => {
  // Match coordinates across the seams between the rubber, metal and glass
  // batches. A point on a longer edge is not enough to seal a curved bend.
  const edges = (batch: Batch) => {
    const g = batch.geometry()
    const p = g.attributes.position
    const ids = Array.from({ length: p.count }, (_, i) =>
      [p.getX(i), p.getY(i), p.getZ(i)].map(x => Math.round(x * 1e6)).join(',')
    )
    const idx = g.index!.array
    const counts = new Map<string, number>()
    for (let i = 0; i < idx.length; i += 3) {
      for (let j = 0; j < 3; j++) {
        const key = [ids[idx[i + j]], ids[idx[i + ((j + 1) % 3)]]].sort().join('|')
        counts.set(key, (counts.get(key) ?? 0) + 1)
      }
    }
    g.dispose()
    return counts
  }
  for (const m of [6, 7]) {
    const skin = shell(m),
      shape = canopy(skin)
    const solid = new DisplayBatch(),
      glass = new DisplayBatch()
    roadsterFrame(solid, glass, skin, shape, [0x182436, 16])
    const frame = edges(solid)
    for (const [key, count] of frame) if (count === 1) assert.fail(cars[m].code + ' open return ' + key)
    const rim = [...edges(glass)].filter(([, count]) => count === 1)
    assert.ok(rim.length > 0)
    for (const [key] of rim) if (!frame.has(key)) assert.fail(cars[m].code + ' unseated pane ' + key)

    // The posts should tuck in towards the header without a concave kink.
    const [wind, top] = skin.p.roof
    const base = shape.pane(wind, 1),
      tip = shape.pane(top, 1)
    assert.ok(tip[0] < 0.84 * base[0])
    for (let j = 1; j < 10; j++) {
      const [x, y] = shape.pane(wind + ((top - wind) * j) / 10, 1)
      const chord = base[0] + ((y - base[1]) / (tip[1] - base[1])) * (tip[0] - base[0])
      assert.ok(x >= chord - 0.0001 && x <= chord + 0.016)
    }
  }
})

test('showroom: the SP retains two metal hoops and padded leather pleats', () => {
  const model = cars.findIndex(c => c.code === 'SP')
  const body = shell(model)
  const seat = seatProfile(body, canopy(body), 1)
  const cast = probe(model)
  for (const d of [-1, 1]) {
    const hoop = cast([d * seat.x, 2, 0.686], [0, -1, 0])
    assert.equal(hoop.type, 5)
    assert.ok(hoop.point.y > seat.crown[1])
  }
  // Subtract the recline at each station before measuring a rib.
  const depth = (v: number) => {
    const [x, y, z] = seat.point(0.75, v)
    const hit = cast([x, y, 0], [0, 0, 1])
    assert.equal(hit.type, 26)
    return z - hit.point.z
  }
  for (const v of [0.1, 0.3, 0.5]) assert.ok(depth(v + 0.05) - depth(v) > 0.007)
})

test('showroom: the XR fairings fall towards the tail on either side of a visible grille', () => {
  const model = cars.findIndex(c => c.code === 'XR')
  const cast = probe(model)
  for (const d of [-1, 1]) {
    const deck = (x: number, z: number) => cast([d * x, 2, z], [0, -1, 0])
    const inlet = deck(0.375, 0.74)
    // Four separate carbon blades and the open space behind each one.
    for (const z of [0.761, 0.855, 0.948, 1.041]) {
      const blade = deck(0.375, z - 0.037)
      const mesh = deck(0.375, z)
      assert.equal(blade.type, 4)
      assert.equal(mesh.type, 21)
      assert.ok(blade.point.y > mesh.point.y + 0.04)
    }
    const shoulder = deck(0.38, 1.14)
    const tail = deck(0.42, 1.5)
    const grille = deck(0.12, 1.5)
    assert.ok(inlet.point.y > shoulder.point.y && shoulder.point.y > tail.point.y)
    assert.ok(tail.point.y > grille.point.y + 0.035)
    assert.equal(shoulder.type, 1)
    assert.equal(tail.type, 1)
    for (const hit of [inlet, grille]) assert.ok(hit.type === 4 || hit.type === 21)
  }
})

test('showroom: all four XR harness passages pass through the seat shell', () => {
  const model = cars.findIndex(c => c.code === 'XR')
  const skin = shell(model)
  const cast = probe(model)
  for (const d of [-1, 1]) {
    const seat = seatProfile(skin, canopy(skin), d)
    for (const sign of [-1, 1]) {
      const [x, y] = seat.point(0.75 + sign * 0.07, 0.567)
      const deck = cast([x, y, 0], [0, 0, 1])
      assert.ok(deck.point.z > seat.crown[2] + 0.05)
      const trim = cast([x, y + 0.032, 0], [0, 0, 1])
      assert.equal(trim.type, 26)
      assert.ok(trim.point.z < seat.crown[2])
    }
  }
})

test('showroom: H1 has one instrument pod and recessed shoulder ducts', () => {
  const model = cars.findIndex(c => c.code === 'H1')
  const cast = probe(model)
  // The shroud must stay below the visible face of the display.
  for (const x of [-0.05, 0, 0.05]) {
    for (const y of [1.081, 1.105, 1.131]) assert.equal(cast([x, y, -0.55], [0, 0, -1]).type, 2)
  }
  for (const d of [-1, 1]) {
    const top = cast([0.218 * d, 2, -0.816], [0, -1, 0])
    assert.ok(top.point.y < 1.1, 'a display blocks the gap beside the screen')
    const duct = (z: number) => cast([d * 0.441, 0.92, z], [0, -1, 0])
    for (const z of [-0.976, -0.873, -0.772]) {
      const panel = duct(z - 0.03)
      const mesh = duct(z)
      assert.equal(panel.type, 1)
      assert.equal(mesh.type, 13)
      assert.ok(panel.point.y > mesh.point.y + 0.015)
    }
    // The tip of the blue shoulder used to cross the leading slits in
    // the inverter. Check both ends of each sloping slot from the side.
    for (let i = 0; i < 8; i++) {
      for (const h of [-0.044, 0.044]) {
        const z = -0.221 + 0.03384 * (i - 3.5) + h / 2
        const slit = cast([2 * d, 0.622 + h, z], [-d, 0, 0])
        assert.ok(Math.abs(d * slit.point.x - 0.213) < 0.001, 'obstructed inverter slot ' + i)
      }
    }
  }
})

test('showroom: H1 mirror faces and all six projector cells remain exposed', () => {
  const model = cars.findIndex(c => c.code === 'H1')
  const [mx, my] = profiles[model].wingMirror
  const { body, glass } = displayGeometry(model)
  const cast = probe(model, body)
  const shield = probe(model, glass)
  for (const d of [-1, 1]) {
    assert.equal(cast([d * mx, my, 2], [0, 0, -1]).type, 29)
    // The inner light guide used to be buried in the centre fairing.
    // All four rays must pass through a lens before hitting the LEDs.
    for (const [x, y] of [
      [0.139, 0.745],
      [0.207, 0.775],
      [0.267, 0.794],
      [0.327, 0.81],
    ]) {
      const led = cast([d * x, y, -2], [0, 0, 1])
      const pane = shield([d * x, y, -2], [0, 0, 1])
      assert.equal(led.type, 8)
      assert.equal(pane.type, 19)
      const depth = led.point.z - pane.point.z
      assert.ok(depth > 0.004 && depth < 0.016)
    }
  }
})

test('showroom: H1 inlet blades, metal honeycomb and recessed plenum occupy separate planes', () => {
  const model = cars.findIndex(c => c.code === 'H1')
  const { body } = displayGeometry(model)
  const cast = probe(model, body)
  for (const d of [-1, 1]) {
    const front = (x: number, y: number) => cast([d * x, y, -2], [0, 0, 1])
    const blade = front(0.24, 0.642)
    const web = front(0.24925, 0.657)
    const opening = front(0.2565, 0.657)
    assert.equal(web.type, 5)
    assert.equal(opening.type, 0)
    assert.ok(web.point.z - blade.point.z > 0.009)
    assert.ok(opening.point.z - web.point.z > 0.015)
  }
  // Sample the projected outline every 10 mm, from the nose shoulder
  // across the grille to the start of the flank. A flat grille used to
  // stick out by 30 mm at the inner corner and step back at the outer.
  const p = body.attributes.position
  const index = body.index!.array
  const outline = new Float64Array(39).fill(Infinity)
  for (let i = 0; i < index.length; i += 3) {
    if (p.getZ(index[i]) > -1.1) continue
    for (let k = 0; k < 3; k++) {
      const a = index[i + k],
        b = index[i + ((k + 1) % 3)]
      const l = p.getX(a) * 100,
        r = p.getX(b) * 100
      if (r <= l) continue
      for (let j = Math.max(10, Math.ceil(l)); j < outline.length && j <= r; j++) {
        const depth = p.getZ(a) + ((p.getZ(b) - p.getZ(a)) * (j - l)) / (r - l)
        outline[j] = Math.min(outline[j], depth)
      }
    }
  }
  for (let j = 11; j < outline.length; j++) {
    const step = outline[j] - outline[j - 1]
    assert.ok(step > -0.001 && step < 0.017, 'H1 inlet corner at x=' + j / 100)
  }
})

test('showroom: all four H1 bells flare into light guides and both exhaust rings stay unobstructed', () => {
  const model = cars.findIndex(c => c.code === 'H1')
  const [x, y] = hoverEmitters.outlets[0]
  const cast = probe(model)
  for (const d of [-1, 1]) {
    for (const [z, base] of [
      [-1.011, 0.281],
      [0.997, 0.29],
    ]) {
      const side = (h: number) => cast([2 * d, base + h, z], [-d, 0, 0])
      const bell = side(0.133)
      const rim = side(0.061)
      assert.equal(bell.type, 11)
      assert.equal(rim.type, 28)
      assert.ok(d * rim.point.x > d * bell.point.x)
      assert.equal(side(0.023).type, 3)
    }
    for (let i = 0; i < 12; i++) {
      const a = (TAU * (i + 0.5)) / 12
      const ring = cast([x * d + 0.12 * Math.cos(a), y + 0.12 * Math.sin(a), 2], [0, 0, -1])
      assert.equal(ring.type, 28)
    }
  }
})
