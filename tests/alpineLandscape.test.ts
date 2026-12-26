import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import sharp from 'sharp'
import { courses } from '../src/game/catalog'
import { lampStride } from '../src/game/roadLighting'
import { trackFor } from '../src/game/track'
import { ploughDebris, snowbank } from '../src/graphics/alpineShoulder'
import { mountainStations } from '../src/graphics/auroraStations'
import { AuroraTerrain } from '../src/graphics/auroraTerrain'
import { Batch } from '../src/graphics/mesh'
import { passUV } from '../src/graphics/signs'
import { fence } from '../src/graphics/trackside'

const track = trackFor(courses.findIndex(t => t.id === 'aurora'))

test('adjacent mountain patches agree on height, slope and snow lighting at both resolutions', () => {
  for (const low of [true, false]) {
    const edges = new Map<string, number[]>()
    let joins = 0
    new AuroraTerrain(track, low).build(batch => {
      const geometry = batch.geometry()
      const { position, normal, uv } = geometry.attributes
      const stride = Math.sqrt(position.count)
      assert.ok(Number.isInteger(stride))
      for (let i = 0; i < position.count; i++) {
        if (i >= stride && i < position.count - stride && i % stride !== 0 && i % stride !== stride - 1) continue
        const key = position.getX(i) + ',' + position.getZ(i)
        const edge = [position.getY(i), normal.getX(i), normal.getY(i), normal.getZ(i), uv.getX(i), uv.getY(i)]
        const neighbour = edges.get(key)
        if (neighbour) {
          assert.deepEqual(edge, neighbour)
          joins++
        } else edges.set(key, edge)
      }
      geometry.dispose()
    })
    assert.ok(joins > 1000)
  }
})

test('each spruce has a side and an overhead silhouette with clear tile edges and lit snow', async () => {
  const path = fileURLToPath(new URL('../public/art/alpine.webp', import.meta.url))
  const { data, info } = await sharp(path).raw().toBuffer({ resolveWithObject: true })
  assert.deepEqual([info.width, info.height, info.channels], [1024, 1792, 4])
  for (const [row, height] of [
    [0, 512],
    [1536, 256],
  ]) {
    for (let tree = 0; tree < 4; tree++) {
      let mask = 0
      let snow = 0
      let needles = 0
      for (let y = row; y < row + height; y++) {
        for (let x = 0; x < 256; x++) {
          const i = (y * info.width + tree * 256 + x) * 4
          if (data[i + 3] < 90) continue
          if (x < 2 || x > 253) assert.fail('opaque branch reaches the next tile')
          mask++
          // The shader reads the green channel packed into the lower sign rows' alpha.
          if (data[i + 1] > 120) snow++
          if (data[i + 1] < 60) needles++
        }
      }
      const area = mask / (256 * height)
      assert.ok(area > 0.2 && area < 0.7, 'the silhouette is visible and transparent between branches')
      assert.ok(snow > mask * 0.02 && needles > mask * 0.2)
    }
  }
})

test('both snowbanks stitch through the lap seam and the warm spots align with the staggered lamps', () => {
  for (const side of [-1, 1]) {
    const b = new Batch()
    const lamp = side < 0 ? lampStride / 2 : lampStride
    for (const i of [track.count - 1, 0, lamp - 1, lamp]) snowbank(b, track, i, side)
    const g = b.geometry()
    const { position, uv, surface } = g.attributes
    const stride = position.count / 4
    for (const start of [0, 2 * stride]) {
      for (let n = start; n < start + stride; n += 4) {
        for (const [a, c] of [
          [n + 1, n + stride],
          [n + 2, n + stride + 3],
        ]) {
          assert.equal(position.getX(a), position.getX(c))
          assert.equal(position.getY(a), position.getY(c))
          assert.equal(position.getZ(a), position.getZ(c))
          assert.equal(uv.getY(a), uv.getY(c))
          assert.equal(surface.getW(a), 40)
        }
      }
    }
    assert.equal(uv.getX(3 * stride), 1)
    assert.equal(uv.getX(2 * stride + 1), 1)
    assert.equal(uv.getY(0) < 4, side < 0)
    g.dispose()
  }
})

test('the loose snow stays on the outer metre of the deck, even on hairpins and steep slopes', () => {
  for (const side of [-1, 1]) {
    const b = new Batch()
    const sections = [0, 29, track.count - 1]
    for (let i = 1; i < track.count; i += 41) sections.push(i)
    const offsets = sections.map(i => {
      const start = b.count
      ploughDebris(b, track, i, side)
      return { i, start, end: b.count }
    })
    const g = b.geometry()
    const { position, normal } = g.attributes
    for (const { i, start, end } of offsets) {
      assert.ok(end > start)
      const p = track.nodes[i]
      const q = track.nodes[(i + 1) % track.count]
      for (let j = start; j < end; j++) {
        const x = position.getX(j) - p.x
        const z = position.getZ(j) - p.z
        const edge = track.half - side * (p.rx * x + p.rz * z)
        assert.ok(edge > 0 && edge < 1)
        assert.ok(position.getY(j) >= Math.min(p.y, q.y) - 0.013)
        assert.ok(position.getY(j) < Math.max(p.y, q.y) + 0.17)
        assert.ok(Math.hypot(normal.getX(j), normal.getY(j), normal.getZ(j)) > 0.99)
      }
    }
    g.dispose()
  }
})

test('the snow lip clears the reflector lenses, and tunnels and blackout routes keep their own fittings', () => {
  for (const side of [-1, 1])
    for (const [tunnel, danger] of [
      [false, false],
      [true, false],
      [false, true],
    ]) {
      const b = new Batch()
      fence(b, track, 0, side, tunnel, true, danger)
      const g = b.geometry()
      const { position, surface, uv } = g.attributes
      const p = track.nodes[0]
      let markers = 0
      let snow = 0
      for (let j = 0; j < position.count; j++) {
        const kind = surface.getW(j)
        if (kind === 70) markers++
        if (kind !== 40) continue
        snow++
        if (uv.getY(j) % 4 < 3.1) continue
        const x = position.getX(j) - p.x
        const z = position.getZ(j) - p.z
        if (Math.abs(x * p.rz - z * p.rx) > 0.19) continue
        const offset = side * (p.rx * x + p.rz * z) - track.half
        assert.ok(position.getY(j) - p.y > 0.835 || offset > 0.1)
      }
      assert.equal(markers, tunnel || danger ? 0 : 4)
      assert.equal(snow > 0, !tunnel)
      g.dispose()
    }
})

test('the sixteen pass signs keep their own cells below the fir and terrain lighting layers', () => {
  const signs = [
    ...Array.from({ length: 11 }, (_, i) => i + 1),
    'start',
    'ridge',
    'valley',
    'climb',
    'descent',
  ] as const
  for (const [i, sign] of signs.entries()) {
    const [x1, y1, x2, y2] = passUV(sign)
    const col = (i % 4) * 256
    const row = 1536 + Math.floor(i / 4) * 128
    assert.ok(x1 * 1024 > col && x2 * 1024 < col + 256)
    assert.ok((1 - y2) * 2048 > row && (1 - y1) * 2048 < row + 128)
    assert.ok((x2 - x1) * 1024 > 245 && (y2 - y1) * 2048 > 118)
  }
})

test('rebuilding the pass clears old contact shadows and bakes the observatory at both detail levels', () => {
  const width = 1024
  const light = { width, data: new Uint8Array(width * width * 4) }
  const p = track.at(7720, -49)
  const col = Math.floor(((p.x + 1200) * width) / 3200)
  const row = Math.floor(((p.z + 1920) * width) / 3200)
  const pixel = (row * width + col) * 4
  light.data.set([63, 172], pixel + 2)
  for (const low of [false, true]) {
    const terrain = new AuroraTerrain(track, low, light)
    assert.equal(light.data[pixel], 255)
    assert.equal(light.data[pixel + 1], 255)
    mountainStations(track, terrain, () => {})
    assert.ok(light.data[pixel] < 54)
    assert.ok(light.data.slice(pixel - 24, pixel + 24).some((v, i) => i % 4 === 1 && v < 245))
    const shadow = light.data[pixel]
    terrain.contact(p.x, p.z, 18, 0.07, 0.51)
    assert.equal(light.data[pixel], shadow, 'spill from a second fixture leaves the deeper contact shadow intact')
    assert.deepEqual(
      [...light.data.slice(pixel + 2, pixel + 4)],
      [63, 172],
      'the packed rock and snow relief survive the rebake'
    )
  }
})
