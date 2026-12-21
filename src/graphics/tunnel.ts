import type { RoadPoint, Track } from '../game/track'
import { TAU } from '../game/math'
import { fixtureKey } from '../game/auroraPower'
import type { Batch, Surface } from './mesh'
import { tunnelStride } from './roadSurface'
import { tubeLight } from './routeLighting'
import { passUV, signalUV } from './signs'
import { place } from './trackside'
import { wireLamp } from './auroraGrid'

const steel: Surface = [0x596278, 15]
const black = 0x111524
const cool: Surface = [0xc4eeff, 2, 1.69]
const emergency: Surface = [0x3cffa7, 20, 1.69]

// The fan is built along the road tangent. A dark recessed grille and two
// steel collars leave a readable intake even from a shallow driving angle.
function jetFan(b: Batch, p: RoadPoint, x: number) {
  const h = 7.82
  const pt = (z: number, y = 0, dx = 0) => place(p, x + dx, h + y, z)
  b.tube(pt(-2.42), pt(2.42), 0.57, steel, 12, 0.57, false)
  for (const d of [-1, 1]) {
    b.tube(pt(d * 2.08), pt(d * 2.34), 0.614, 0x1d2132, 12, 0.614, false)
    b.tube(pt(d * 1.91), pt(d * 2.09), 0.579, [0xffb03b, 2, 0.84], 12, 0.579, false)
    b.tube(pt(d * 2.11), pt(d * 2.26), 0.568, black, 12)
    b.tube(pt(d * 2.29), pt(d * 2.43), 0.146, 0x66748b, 8)
    b.box(...pt(d * 1.47, 0.65), 0.43, 0.52, 0.27, steel, p.yaw)
    for (let i = 0; i < 8; i++) {
      const blade = (angle: number, r: number) => pt(2.33 * d, r * Math.sin(angle), r * Math.cos(angle))
      const a = (TAU * i) / 8
      b.quad(blade(a, 0.119), blade(a + 0.21, 0.119), blade(a + 0.53, 0.55), blade(a + 0.43, 0.55), 0x454959)
    }
  }
}

function serviceDoor(b: Batch, p: RoadPoint, side: number, half: number) {
  const pt = (z: number, y: number, inset: number) => place(p, side * (half - inset), y, z)
  const part = (z: number, y: number, depth: number, w: number, h: number, s: Surface) =>
    b.box(...pt(z, y, depth), 0.08, h, w, s, p.yaw)
  part(0, 1.63, 0.08, 2.23, 2.99, black)
  part(0, 1.56, 0.15, 1.9, 2.81, [0x355455, 15])
  part(0, 1.53, 0.207, 1.76, 0.086, steel)
  part(0, 2.28, 0.207, 1.16, 0.72, black)
  part(0, 2.28, 0.25, 1.076, 0.62, 0x498385)
  part(0, 3.42, 0.132, 1.31, 0.53, 0x104534)
  part(0, 3.72, 0.219, 1.46, 0.068, emergency)
  b.quad(
    pt(-0.59, 3.22, 0.184),
    pt(0.59, 3.22, 0.184),
    pt(0.59, 3.64, 0.184),
    pt(-0.59, 3.64, 0.184),
    [0xffffff, 22]
  )
  // Fire hose cabinet, reflector and latch on the adjoining tile.
  part(1.76, 1.97, 0.135, 0.82, 1.35, 0xaa2426)
  part(1.76, 2.08, 0.202, 0.62, 0.83, 0x421823)
  part(1.76, 2.72, 0.156, 0.78, 0.09, [0xff4523, 2, 1.68])
  part(1.42, 1.79, 0.235, 0.069, 0.25, steel)
}

// Both portals get a full lintel, weather flashing and a reinforced outer
// rim. The bottom of the lane signals is above the highest replay camera.
function portal(b: Batch, t: Track, i: number, face: number, accent: number) {
  const p = t.nodes[i % t.count]
  const half = t.half + 1.53
  const pt = (x: number, y: number, depth: number) => place(p, x * face, y, depth * face)
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, material: Surface) =>
    b.box(...pt(x, y, z), w, h, d, material, p.yaw)
  const frame: Surface = [0x697182, 15]
  const rim: Surface = [accent, 2, 1.44]
  box(0, 9.44, 0, (half + 1.41) * 2, 1.72, 3.37, frame)
  box(0, 10.39, 0, (half + 1.65) * 2, 0.24, 3.69, black)
  box(0, 8.56, 1.68, (half - 3.16) * 2, 0.14, 0.22, rim)
  box(0, 9.33, 1.74, 7.11, 1.57, 0.27, black)
  const id = t.index === 2 ? 14 : t.index === 3 ? 18 : 19
  const mountain = t.course.id === 'aurora'
  b.quad(
    pt(-3.45, 8.66, 1.91),
    pt(3.45, 8.66, 1.91),
    pt(3.45, 10, 1.91),
    pt(-3.45, 10, 1.91),
    [0xffffff, mountain ? 24 : 4, 1.11],
    mountain ? passUV(i < t.count / 2 ? 'ridge' : 'valley') : signalUV(id)
  )
  for (const d of [-1, 1]) {
    box(d * (half + 0.49), 4.27, 0, 1.64, 8.91, 3.35, frame)
    box(d * (half + 0.43), 3.46, 1.74, 0.62, 6.91, 0.22, black)
    box(d * (half + 0.43), 3.41, 1.87, 0.22, 6.8, 0.11, rim)
    box(d * (half + 0.39), 0.84, 1.83, 1.91, 1.85, 1.17, steel)
    b.beam(pt(d * (half + 0.45), 5.42, 0), pt(d * (half - 3.28), 9.19, 0), 3.28, 1.14, frame)
    for (const z of [1.64, -1.64])
      b.tri(pt(d * half, 5.59, z), pt(d * half, 8.77, z), pt(d * (half - 3.04), 8.77, z), frame)
    b.beam(pt(d * (half - 0.32), 5.42, 1.69), pt(d * (half - 3.38), 8.57, 1.69), 0.19, 0.165, rim)
    box(d * (half - 0.32), 3.04, 1.69, 0.152, 4.82, 0.19, rim)
    for (let n = 0; n < 5; n++) {
      const x = d * (4.66 + n * 1.37)
      b.beam(pt(x, 9.08, 1.702), pt(x + 0.57 * d, 9.97, 1.702), 0.129, 0.42, 0x292b39)
    }
    for (const k of [0.225, 0.652]) {
      const x = t.half * k * d
      box(x, 8.11, 0.96, 0.18, 1.44, 0.17, steel)
      box(x, 7.26, 0.96, 1.61, 1.25, 0.38, black)
      box(x, 7.26, 0.745, 1.42, 1.09, 0.053, steel)
      for (const y of [7.04, 7.22, 7.4]) box(x, y, 0.698, 0.98, 0.057, 0.076, black)
      box(x, 6.83, 0.698, 0.69, 0.091, 0.064, [0xffc374, 2, 1.33])
      box(x, 7.24, 1.17, 0.113, 0.73, 0.042, emergency)
      for (const side of [-1, 1])
        b.beam(pt(x, 6.88, 1.17), pt(x + side * 0.36, 7.24, 1.17), 0.061, 0.137, emergency)
    }
  }
}

export function tubeSection(b: Batch, t: Track, i: number, primary: number, secondary: number, danger = false) {
  const p = t.nodes[i]
  const q = t.nodes[(i + 1) % t.count]
  const half = t.half + 1.53
  const bay = i % tunnelStride
  const accent = t.index === 0 ? secondary : primary
  // Use exactly twelve texture metres per bay. Mortar, recesses and lamp
  // falloff stay registered with the structure after kilometres of turns.
  const u = (12 * i) / tunnelStride
  const ribbon = (x: number, h: number, x1: number, h1: number, surface: Surface, roof = false) => {
    b.quad(place(p, x, h), place(q, x, h), place(q, x1, h1), place(p, x1, h1), surface, [
      u,
      roof ? x : h,
      u + 12 / tunnelStride,
      roof ? x1 : h1,
    ])
  }
  if (!t.inTunnel((i - 0.5) * t.step)) {
    const start = b.count
    portal(b, t, i, 1, accent)
    if (danger) wireLamp(b, start, fixtureKey(i + tunnelStride - 1, 1, true))
  }
  if (!t.inTunnel((i + 1.5) * t.step)) {
    const start = b.count
    portal(b, t, i + 1, -1, accent)
    if (danger) wireLamp(b, start, fixtureKey(i, -1, true))
  }
  const arch: Surface = [accent, 2, 1.29]
  const faceColor = t.index === 2 ? 0x98988e : t.index === 3 ? 0xaba6bf : 0x85829e
  ribbon(-half + 3.29, 8.76, half - 3.29, 8.76, [0x626578, 19], true)
  for (const d of [-1, 1]) {
    ribbon(d * (half - 0.87), 0.15, d * half, 0.15, 0x51526a)
    ribbon(d * half, -0.29, d * half, 5.46, [faceColor, 18])
    ribbon(d * half, 5.46, d * (half - 1.14), 7.06, [faceColor, 18])
    ribbon(d * (half - 1.14), 7.06, d * (half - 3.29), 8.76, [0x737785, 18])
    // Service trunking, cable trays and the linear lights below the haunch.
    ribbon(d * (half - 0.092), 4.86, d * (half - 0.092), 5.17, steel)
    const first = b.count
    ribbon(d * (half - 0.05), 4.68, d * (half - 0.05), 4.745, [secondary, 2, 1.18])
    ribbon(d * (half - 3.42), 8.58, d * (half - 3.99), 8.58, black)
    if (bay !== 0) ribbon(d * (half - 3.57), 8.548, d * (half - 3.84), 8.548, cool)
    for (const x of [1.66, 3.35]) ribbon(d * x, 8.63, d * (x + 0.32), 8.63, steel)
    if (bay === 0) {
      const pt = (x: number, y: number, z = 0) => place(p, d * x, y, z)
      b.box(...pt(half - 0.16, 2.74), 0.52, 5.55, 0.48, steel, p.yaw)
      b.box(...pt(half - 0.44, 3.08), 0.091, 4.81, 0.157, arch, p.yaw)
      b.beam(pt(half - 0.2, 5.32), pt(half - 1.38, 6.99), 0.479, 0.37, steel)
      b.beam(pt(half - 1.38, 6.99), pt(half - 3.36, 8.48), 0.48, 0.37, steel)
      b.beam(pt(half - 0.445, 5.42), pt(half - 1.56, 6.83), 0.17, 0.14, arch)
      b.beam(pt(half - 1.56, 6.83), pt(half - 3.49, 8.31), 0.17, 0.14, arch)
      b.box(...pt((half - 3.27) * 0.5, 8.47), half - 3.27, 0.274, 0.53, steel, p.yaw)
      b.box(...pt(tubeLight.offset, tubeLight.height + 0.093), 4.81, 0.146, 0.337, black, p.yaw)
      b.box(...pt(tubeLight.offset, tubeLight.height), 4.56, 0.054, 0.21, arch, p.yaw)
    }
    if (danger) wireLamp(b, first, fixtureKey(i, d, true))
  }
}

export function tubeFixtures(b: Batch, t: Track, i: number, danger = false) {
  const p = t.nodes[i]
  for (const d of [-1, 1]) {
    if (i % (tunnelStride * 6) !== (d === 1 ? 2 : 17)) continue
    const first = b.count
    serviceDoor(b, p, d, t.half + 1.53)
    if (danger) wireLamp(b, first, fixtureKey(i, d, true))
  }
  if (i % (tunnelStride * 8) === 12) {
    const nearGate = Math.abs(t.delta(i * t.step, (Math.round((3 * i) / t.count) * t.length) / 3)) < 9
    if (!nearGate)
      for (const d of [-1, 1]) {
        const first = b.count
        jetFan(b, p, d * 2.72)
        if (danger) wireLamp(b, first, fixtureKey(i, d, true))
      }
  }
}
