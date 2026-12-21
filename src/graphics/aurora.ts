import { randomSource, TAU } from '../game/math'
import type { RoadPoint, Track } from '../game/track'
import type { City } from './architecture'
import { AuroraTerrain, tunnelRidge } from './auroraTerrain'
import { gondola, mountainStations, moveGondola } from './auroraStations'
import { Batch, type V } from './mesh'
import { drawPassSigns } from './passSigns'
import { canvasMap } from './textures'

// The village firs and the two snow-laden silhouettes share one atlas. As
// with the city trees, both cards are rooted in the scene, even in a mirror.
function firAtlas() {
  const rand = randomSource(6049)
  return canvasMap(1024, 1024, c => {
    c.lineCap = 'round'
    for (let k = 0; k < 4; k++) {
      c.save()
      c.translate(128 + k * 256, 0)
      c.fillStyle = '#322f3f'
      c.beginPath()
      c.moveTo(-6, 512)
      c.lineTo(0, 7)
      c.lineTo(6, 512)
      c.fill()
      for (let i = 58; i > 0; i--) {
        const y = 7 + 6.8 * i
        const width = (5 + 96 * (i / 58) ** (k % 2 ? 0.66 : 1.07)) * (k % 2 ? 0.76 : 1)
        for (const side of [-1, 1]) {
          if (i > 12 && rand() < 0.23) continue
          const reach = width * side * (0.42 + rand() * 0.71)
          const dip = width * (0.13 + rand() * 0.67)
          c.fillStyle = i % 3 ? '#102b38' : '#163744'
          c.beginPath()
          c.moveTo(0, y - 14)
          c.lineTo(reach, y + dip)
          c.lineTo(0, y + dip * 0.72 + 5)
          c.fill()
          for (let j = 0; j < 14; j++) {
            const t = j / 14
            const x = reach * t
            const h = y + dip * t
            const ice = k > 1 && rand() < 0.28 + (1 - t) * 0.39
            c.strokeStyle = ice ? (i % 2 ? '#588398' : '#81b4c5') : i % 2 ? '#1b4551' : '#24505a'
            c.lineWidth = 1.7 + rand() * 3.8
            c.beginPath()
            c.moveTo(x, h)
            c.lineTo(x + side * (3 + rand() * 9), h - rand() * 14 + t * 10)
            c.stroke()
          }
        }
      }
      c.restore()
    }
    drawPassSigns(c)
  })
}

function fir(b: Batch, x: number, y: number, z: number, height: number, rand: () => number) {
  const width = height * (0.2 + rand() * 0.16)
  const cell = (y + rand() * 60 > 137 ? 2 : 0) + Math.floor(rand() * 2)
  const turn = TAU * rand()
  const light = 0.39 + rand() * 0.54
  const lean = rand() * 0.14 - 0.07
  for (let i = 0; i < 2; i++) {
    const a = turn + Math.PI * 0.5 * i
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
      [cell / 4 + 0.004, 0.516, (cell + 1) / 4 - 0.004, 1]
    )
  }
}

export function auroraBlocks(track: Track, low: boolean, emit: (batch: Batch) => void, danger = false) {
  const ground = new AuroraTerrain(track, low)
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
  // Keep gaps between stands of spruce and broad views through the high
  // switchbacks. Tree density changes at the timberline before the summit.
  for (let start = 0; start < track.length; start += 480) {
    const rand = randomSource(6738 + start)
    const b = new Batch()
    for (let s = start; s < Math.min(start + 480, track.length); s += low ? 5.9 : 3.5) {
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
          if (lots.some(q => (x - q.x) ** 2 + (z - q.z) ** 2 < (q.radius + 4) ** 2)) continue
          if (road.get(bucket(x))?.some(q => (x - q.x) ** 2 + (z - q.z) ** 2 < 26 ** 2)) continue
          const height = i ? 5 + rand() * 14 : 15 + rand() * 12
          fir(b, x, y, z, height, rand)
        }
      }
    }
    if (b.count) emit(b)
  }
  return lifts
}

export function buildAurora(city: City, track: Track, low: boolean) {
  city.world.uniforms.uCurb.value ??= firAtlas()
  const lifts = auroraBlocks(track, low, b => city.batch(b), !!city.world.uniforms.uDanger.value)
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
