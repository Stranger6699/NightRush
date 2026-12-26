import { DataTexture, LinearFilter, LinearMipmapLinearFilter } from 'three'
import { randomSource, TAU } from '../game/math'
import type { RoadPoint, Track } from '../game/track'
import type { City } from './architecture'
import { alpineCut } from './alpineCut'
import { AuroraTerrain, tunnelRidge, type AlpineLight } from './auroraTerrain'
import { gondola, mountainStations, moveGondola } from './auroraStations'
import { Batch, type Surface, type V } from './mesh'
import { drawPassSigns } from './passSigns'

// Shared by every alpine block. The top 512 rows hold four rendered
// firs. The centre is a square light field and the last 512 rows hold
// the pass signs. The material data survives low / full detail swaps.
const fieldStart = 1024 * 512 * 4
const fieldLength = 1024 * 1024 * 4

function fir(b: Batch, ground: AuroraTerrain, x: number, y: number, z: number, height: number, rand: () => number) {
  ground.contact(x, z, 2.4 + height * 0.29, 0.89)
  ground.contact(x + height * 0.1, z + height * 0.24, height * 0.51, 0.48)
  const width = height * (0.284 + rand() * 0.128)
  const cell = (y + rand() * 140 > 102 ? 2 : 0) + Math.floor(rand() * 2)
  const turn = TAU * rand()
  const light = 0.49 + rand() * 0.43
  const lean = rand() * 0.072 - 0.036
  for (let i = 0; i < 2; i++) {
    const a = turn + Math.PI * 0.5 * i
    const variant = cell ^ i
    const point = (side: number, h: number): V => [
      x + width * Math.cos(a) * side + lean * h,
      y + h,
      z + width * Math.sin(a) * side - 0.6 * lean * h,
    ]
    b.quad(
      point(-1, -0.45),
      point(1, -0.45),
      point(1, height),
      point(-1, height),
      [0xe1f4ff, 29, light],
      [variant / 4 + 0.004, 0.752, (variant + 1) / 4 - 0.004, 0.999]
    )
  }
  // Complete the crown between the two vertical projections. The upper
  // layers are visible on a switchback or in an aerial replay. Smaller
  // trees need just one and the mobile forest keeps its original budget.
  if (ground.low) return
  for (let i = 0; i < (height > 12 ? 2 : 1); i++) {
    const angle = turn + i * 1.71
    const r = width * (i ? 0.49 : 0.962)
    const h = height * (i ? 0.674 : 0.337)
    const dx = r * Math.cos(angle),
      dz = r * Math.sin(angle)
    const point = (u: number, v: number): V => [
      x + lean * h + u * dx - v * dz,
      y + h,
      z - 0.6 * lean * h + u * dz + v * dx,
    ]
    const variant = cell ^ i
    b.quad(
      point(-1, -1),
      point(1, -1),
      point(1, 1),
      point(-1, 1),
      [0xe1f4ff, 29, light * (i ? 1 : 0.78)],
      [variant / 4 + 0.003, 0.249, (variant + 1) / 4 - 0.003, 0.126]
    )
  }
}

// Lower trees grow on the graded shoulder itself. On the opposite side
// the cableway has an open wire fence and a clear run under the cabins.
function villageEdge(b: Batch, t: Track, ground: AuroraTerrain) {
  for (const [s, side, h] of [
    [87, -1, 10.6],
    [92, -1, 4.2],
    [111, -1, 3.4],
    [148, -1, 6.1],
    [155, -1, 3.6],
    [178, 1, 5.2],
    [184, 1, 7.3],
  ]) {
    const p = t.at(s, side * (t.half + 4.46))
    fir(b, ground, p.x, p.y + 0.04, p.z, h, randomSource(s + 904))
  }
  for (const [start, end, side] of [
    [96, 133, -1],
    [140, 166, -1],
    [105, 146, 1],
    [152, 169, 1],
  ]) {
    const wire = side > 0
    const sections = Math.ceil((end - start) / 3.6)
    const post = (i: number, h: number, d = 0): V => {
      const p = t.at(start + ((end - start) * i) / sections, side * (t.half + 3.89 + d))
      return [p.x, p.y + h, p.z]
    }
    const rail: Surface = wire ? [0x84919c, 15] : 0x493226
    const top = wire ? 2.67 : 1.83
    for (let i = 0; i <= sections; i++) {
      b.quad(
        post(i, -0.66, -0.071),
        post(i, -0.66, 0.071),
        post(i, top + 0.11, 0.071),
        post(i, top + 0.11, -0.071),
        rail
      )
      if (i === sections) break
      const panel = (h: number, y: number, d: number, material: Surface, uv?: [number, number, number, number]) =>
        b.quad(post(i, h, d), post(i + 1, h, d), post(i + 1, y, d), post(i, y, d), material, uv)
      if (wire) panel(-0.24, top, 0, [0x768495, 21], [0, 0, 3.6, top])
      else panel(-0.24, top, 0, [0x6a4833, 43], [0, 10, 19, 11])
      panel(top - 0.078, top + 0.014, -0.02, wire ? rail : 0xaebdcb)
      panel(0.78, 0.875, 0.05, rail)
    }
  }
}

export function auroraBlocks(
  track: Track,
  low: boolean,
  emit: (batch: Batch) => void,
  danger = false,
  light?: AlpineLight
) {
  const ground = new AuroraTerrain(track, low, light)
  ground.build(emit)
  for (const [start, end] of track.course.tunnels) {
    const ridge = new Batch()
    tunnelRidge(ridge, track, ground, start, end)
    emit(ridge)
  }
  const { lots, lifts } = mountainStations(track, ground, emit, danger)
  // An inner bank can meet another branch across a hairpin. Bucket samples
  // along X to avoid walking the entire course for each tree in the forest.
  const road = new Map<number, RoadPoint[]>()
  const bucket = (x: number) => Math.floor(x / 52)
  for (let i = 0; i < track.count; i += 4) {
    const p = track.nodes[i]
    for (let j = bucket(p.x - 26); j <= bucket(p.x + 26); j++) {
      if (!road.has(j)) road.set(j, [])
      road.get(j)!.push(p)
    }
  }
  const occupied = (x: number, z: number) =>
    lots.some(q => (x - q.x) ** 2 + (z - q.z) ** 2 < (q.radius + 4) ** 2) ||
    !!road.get(bucket(x))?.some(q => (x - q.x) ** 2 + (z - q.z) ** 2 < 26 ** 2)
  // Keep gaps between stands of spruce and broad views through the high
  // switchbacks. Tree density changes at the timberline before the summit.
  for (let start = 0; start < track.length; start += 480) {
    const rand = randomSource(6738 + start)
    const b = new Batch()
    const end = Math.min(start + 480, track.length)
    alpineCut(b, track, ground, start, end, occupied)
    if (!start) villageEdge(b, track, ground)
    // Keep the village lane and the observatory's windbreak legible at
    // both detail levels, independently of the thinning above the tree line.
    for (const [s, d, h] of [
      [99, -26.4, 15.8],
      [161, -26.5, 10.2],
      [167, -27.3, 8.4],
      [151, 59, 19.3],
      [155, 65, 17],
      [166, 44, 22.8],
      [7744, -58, 17],
      [7751, -53, 21],
      [7756, -42, 12],
      [7763, -49, 18.5],
      [7769, -39, 9.1],
      [7791, -56, 11.2],
      [7797, -82, 13.6],
      [7806, -45, 15],
      [7821, -73, 12],
    ]) {
      if (s < start || s >= end) continue
      const p = track.at(s, d)
      if (!occupied(p.x, p.z)) fir(b, ground, p.x, ground.height(p.x, p.z), p.z, h, randomSource(s + 239))
    }
    for (let s = start; s < end; s += low ? 5.9 : 3.5) {
      if (track.inTunnel(s)) continue
      for (const side of [-1, 1]) {
        const p = track.at(s + rand() * 3, side * (26 + rand() ** 1.6 * 179))
        if (Math.sin(s * 0.029 + side * 1.3) + 1.07 < rand() * 0.83) continue
        const count = 2 + Math.floor(rand() * 4)
        for (let i = 0; i < count; i++) {
          const x = p.x + (i ? rand() * 25 - 12.5 : 0)
          const z = p.z + (i ? rand() * 25 - 12.5 : 0)
          const y = ground.height(x, z)
          if (y > 173 + rand() * 27) continue
          if (occupied(x, z)) continue
          const height = i ? 5 + rand() * 14 : 15 + rand() * 12
          fir(b, ground, x, y, z, height, rand)
        }
      }
    }
    if (b.count) emit(b)
  }
  return lifts
}

export async function prepareAurora(city: City) {
  const source = new Image()
  source.src = './art/alpine.webp'
  await source.decode()
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 2048
  const c = canvas.getContext('2d', { willReadFrequently: true })!
  c.drawImage(source, 0, 0)
  const crown = c.getImageData(0, 1536, 1024, 256).data
  drawPassSigns(c)
  // Pack after reading the canvas and upload the buffer directly. Writing
  // it back to the canvas would premultiply RGB by the snow in alpha.
  const { data } = c.getImageData(0, 0, 1024, 2048)
  for (let i = fieldStart; i < fieldStart + fieldLength; i += 4) {
    data[i + 2] = data[i]
    data[i + 3] = data[i + 1]
  }
  // The sign shader only reads RGB. Store the crown mask and luminance
  // in the spare alpha channel of the upper and lower sign rows.
  const signs = fieldStart + fieldLength
  for (let i = 0; i < crown.length; i += 4) {
    data[signs + i + 3] = crown[i + 3]
    data[signs + crown.length + i + 3] = crown[i + 1]
  }
  const atlas = new DataTexture(new Uint8Array(data.buffer), 1024, 2048)
  atlas.flipY = true
  atlas.generateMipmaps = true
  atlas.magFilter = LinearFilter
  atlas.minFilter = LinearMipmapLinearFilter
  atlas.anisotropy = 4
  city.world.uniforms.uCurb.value = atlas
}

export function buildAurora(city: City, track: Track, low: boolean) {
  const atlas = city.world.uniforms.uCurb.value as DataTexture
  const light = { width: 1024, data: new Uint8Array(atlas.image.data!.buffer, fieldStart, fieldLength) }
  const lifts = auroraBlocks(track, low, b => city.batch(b), !!city.world.uniforms.uDanger.value, light)
  atlas.needsUpdate = true
  const cabins = lifts.flatMap(lift =>
    [-1, 1].map(lane => {
      const mesh = city.batch(gondola(lift.key))!
      mesh.rotation.y = -lift.p.yaw
      return { mesh, lift, lane }
    })
  )
  return (time: number) => {
    for (const { mesh, lift, lane } of cabins) moveGondola(mesh, lift, lane, time)
  }
}
