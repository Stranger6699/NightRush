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
const galvanized: Surface = [0xbac2c6, 64]
const girder: Surface = [0x615650, 64]
const duct: Surface = [0x3c3936, 64]
const signalRed: Surface = [0xff2414, 2, 1.54]
const taskLight: Surface = [0xfff7de, 2, 1.51]

// A common hanger carries both axial fans. The swept impellers are behind
// a fine wire cage, so the case and the blades still have depth from below.
function extractorPair(b: Batch, p: RoadPoint) {
  const sides = 24
  for (const d of [-1, 1]) {
    const z = d * 0.91
    b.box(...place(p, 0, 8.63, z), 5.54, 0.154, 0.24, girder, p.yaw)
    b.box(...place(p, 0, 8.51, z), 0.47, 0.226, 0.39, galvanized, p.yaw)
    const cable = (at: number) => place(p, d * 0.094, 8.502, at)
    b.tube(cable(-1.08), cable(1.08), 0.053, duct, 6, 0.053, false)
    for (const x of [-2.35, -0.93, 0.93, 2.35]) {
      b.tube(place(p, x, 7.98, z), place(p, x, 8.57, z), 0.043, galvanized, 6, 0.043, false)
      b.box(...place(p, x, 7.97, z), 0.18, 0.16, 0.18, galvanized, p.yaw)
      b.box(...place(p, x, 8.52, z), 0.152, 0.098, 0.151, duct, p.yaw)
    }
  }
  for (const x of [-1.64, 1.64]) {
    const pt = (z: number, dx: number, y: number) => place(p, x + dx, 7.51 + y, z)
    const radial = (z: number, r: number, a: number) => pt(z, r * Math.cos(a), r * Math.sin(a))
    const skin = (z: number, end: number, r: number, r1: number, mat: Surface) =>
      b.grid(sides, 1, (u, v) => radial(z + (end - z) * v, r + (r1 - r) * v, u * TAU), mat, [0, z, 1, end])
    skin(-1.36, 1.36, 0.816, 0.816, [0xc9c9c4, 68])
    for (const d of [-1, 1]) {
      skin(d * 0.82, d * 1.02, 0.836, 0.836, girder)
      skin(d * 0.86, d * 0.98, 0.839, 0.839, galvanized)
      skin(d * 1.34, d * 1.58, 0.839, 0.868, [0xb7b9bd, 68])
      b.grid(
        sides,
        1,
        (u, v) => radial(d * (1.58 + 0.04 * v), 0.868 - 0.127 * v, u * TAU),
        [0xbfbfb7, 68],
        [2, 0, 3, 1]
      )
      skin(d * 1.62, d * 1.04, 0.741, 0.741, duct)
      skin(d * 1.04, d * 1.04, 0.743, 0.14, 0x090a0c)
      b.box(...pt(d * 0.91, 0, 0.64), 1.56, 0.17, 0.25, girder, p.yaw)
      b.tube(pt(1.02 * d, 0, 0), pt(1.64 * d, 0, 0), 0.172, galvanized, 12)
      for (let i = 0; i < 5; i++) {
        const a = (TAU * i) / 5 + (x > 0 ? 0.55 : 0)
        b.quad(
          radial(d * 1.49, 0.158, a),
          radial(d * 1.32, 0.158, a + 0.77),
          radial(d * 1.25, 0.734, a + 0.93),
          radial(d * 1.48, 0.734, a + 0.37),
          [0xd3d4cc, 64, 1.27]
        )
      }
      for (let i = 0; i < 6; i++) {
        const a = (i * TAU) / 6
        b.quad(
          radial(d * 1.649, 0.114, a - 0.136),
          radial(d * 1.649, 0.146, a - 0.136),
          radial(d * 1.649, 0.146, a + 0.136),
          radial(d * 1.649, 0.114, a + 0.136),
          duct
        )
      }
      const guard = (u: number, v: number) => pt(1.572 * d, u * 0.746, v * 0.746)
      b.quad(guard(-1, -1), guard(1, -1), guard(1, 1), guard(-1, 1), [0xffffff, 67], [-1, -1, 1, 1])
    }
  }
}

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

function serviceDoor(b: Batch, p: RoadPoint, side: number, half: number, factory: boolean) {
  const pt = (z: number, y: number, inset: number) => place(p, side * (half - inset), y, z)
  const part = (z: number, y: number, depth: number, w: number, h: number, s: Surface, thickness = 0.08) =>
    b.box(...pt(z, y, depth), thickness, h, w, s, p.yaw)
  part(0, 1.63, 0.08, 2.23, 2.99, factory ? duct : black)
  part(0, 3.42, 0.132, 1.31, 0.53, 0x104534)
  part(0, 3.72, 0.219, 1.46, 0.068, emergency)
  b.quad(
    pt(-0.59, 3.22, 0.184),
    pt(0.59, 3.22, 0.184),
    pt(0.59, 3.64, 0.184),
    pt(-0.59, 3.64, 0.184),
    [0xffffff, 22]
  )
  if (!factory) {
    part(0, 1.56, 0.15, 1.9, 2.81, [0x355455, 15])
    part(0, 1.53, 0.207, 1.76, 0.086, steel)
    part(0, 2.28, 0.207, 1.16, 0.72, black)
    part(0, 2.28, 0.25, 1.076, 0.62, 0x498385)
    part(1.76, 1.97, 0.135, 0.82, 1.35, 0xaa2426)
    part(1.76, 2.08, 0.202, 0.62, 0.83, 0x421823)
    part(1.76, 2.72, 0.156, 0.78, 0.09, [0xff4523, 2, 1.68])
    part(1.42, 1.79, 0.235, 0.069, 0.25, steel)
    return
  }

  // A flush door, wired inspection glass, hydraulic closer and push bar.
  const panel = (z: number, y: number, w: number, h: number, depth: number, color: number, u: number) => {
    const at = (a: number, c: number) => pt(z + w * a, y + h * c, depth)
    b.quad(at(-0.5, -0.5), at(0.5, -0.5), at(0.5, 0.5), at(-0.5, 0.5), [color, 69], [u, 0, u + 1, 1])
  }
  const line = (z: number, low: number, high: number, depth: number, r: number, mat: Surface) =>
    b.tube(pt(z, low, depth), pt(z, high, depth), r, mat, 6, r, false)
  part(0, 1.56, 0.15, 1.9, 2.81, duct)
  panel(0, 1.56, 1.9, 2.81, 0.193, 0xabb5b6, 2)
  part(0, 2.25, 0.224, 0.502, 0.856, galvanized)
  panel(0, 2.25, 0.431, 0.787, 0.267, 0x562e18, 0)
  part(-0.57, 2.839, 0.246, 0.494, 0.11, duct)
  part(-0.38, 2.922, 0.315, 0.532, 0.047, galvanized)
  part(0, 1.516, 0.31, 1.62, 0.073, galvanized)
  for (const d of [-1, 1]) {
    part(0.794 * d, 1.518, 0.262, 0.093, 0.202, girder, 0.145)
    line(1.215 * d, 0.14, 3.94, 0.078, 0.047, duct)
    for (const h of [1.08, 2.49, 3.55]) part(1.215 * d, h, 0.097, 0.134, 0.045, galvanized)
  }
  for (const y of [0.45, 1.72, 2.67]) line(-0.969, y - 0.099, y + 0.099, 0.193, 0.048, galvanized)
  // Breaker panel has a separate conduit all the way to the cable tray.
  line(-1.577, 1.69, 3.94, 0.089, 0.034, steel)
  part(-1.577, 2.12, 0.167, 0.419, 0.664, girder, 0.204)
  part(-1.577, 2.257, 0.282, 0.284, 0.172, black, 0.04)
  part(-1.491, 1.941, 0.289, 0.069, 0.067, emergency, 0.043)
  part(-1.647, 1.941, 0.287, 0.068, 0.068, duct, 0.041)
  // The reel and valve stand proud of the recessed enamel cabinet.
  const red: Surface = [0xbb241b, 64, 1.38]
  part(1.984, 1.956, 0.169, 1.32, 1.37, red, 0.282)
  panel(1.984, 1.956, 1.32, 1.37, 0.313, 0xe32e23, 4)
  for (const h of [1.47, 1.963, 2.47]) part(2.615, h, 0.341, 0.064, 0.14, galvanized)
  part(1.446, 1.935, 0.339, 0.062, 0.193, galvanized)
  b.grid(
    28,
    1,
    (u, v) => {
      const a = TAU * u,
        r = 0.037 + 0.327 * v
      return pt(2.04 + r * Math.cos(a), 1.891 + r * Math.sin(a), 0.362 + 0.05 * v)
    },
    [0xe2ccb3, 69],
    [6, 0, 7, 1]
  )
  line(1.581, 1.49, 2.219, 0.371, 0.058, galvanized)
  b.tube(pt(1.559, 2.219, 0.371), pt(1.882, 2.219, 0.371), 0.067, red, 7)
  for (const h of [1.63, 2.078]) line(1.581, h, h + 0.046, 0.371, 0.079, girder)
  b.grid(
    12,
    1,
    (u, v) =>
      pt(1.592 + (0.065 + 0.02 * v) * Math.cos(u * TAU), 2.217 + (0.065 + 0.02 * v) * Math.sin(u * TAU), 0.465),
    red
  )
  // Amber lamp in a protective cage above the hose.
  line(1.957, 3.07, 3.94, 0.109, 0.04, duct)
  line(1.957, 2.822, 3.055, 0.214, 0.1, [0xff6733, 2, 2.4])
  part(1.957, 3.079, 0.153, 0.254, 0.103, duct, 0.34)
  for (const h of [2.838, 2.954, 3.022]) line(1.957, h, h + 0.013, 0.214, 0.113, girder)
  for (const d of [-1, 1]) part(1.957 + 0.067 * d, 2.93, 0.312, 0.013, 0.229, girder, 0.016)
}

// The cable tray runs into a breaker cabinet just inside each portal. The
// conduits use the same spacing and height as the long runs in the tile shader.
function cableDrop(b: Batch, p: RoadPoint, half: number, face: number) {
  for (const side of [-1, 1]) {
    const pt = (z: number, y: number, inset = 0.48) => place(p, side * (half - inset), y, face * z)
    const box = (z: number, y: number, inset: number, depth: number, h: number, w: number, mat: Surface) =>
      b.box(...pt(z, y, inset), depth, h, w, mat, p.yaw)
    box(-1.14, 2.82, 0.44, 0.31, 1.04, 0.82, duct)
    box(-1.14, 2.82, 0.617, 0.079, 0.97, 0.74, [0x8c7b68, 64])
    box(-1.32, 2.56, 0.67, 0.056, 0.21, 0.27, [0xe7ac31, 8])
    box(-0.86, 2.83, 0.682, 0.063, 0.22, 0.053, steel)
    for (const z of [-2.37, -3.82]) box(z, 3.94, 0.31, 0.54, 0.56, 0.089, girder)
    for (const i of [-1, 0, 1]) {
      const r = 0.31 + 0.112 * i
      const start = -1.45
      const h = 3.63
      const path = (u: number, a: number, z = 0, y = 0) => {
        const size = r + 0.045 * Math.cos(TAU * u)
        return pt(start + z + size * Math.sin(a), h + y + size * Math.cos(a), 0.51 + 0.045 * Math.sin(TAU * u))
      }
      // Return into the tiled wall at the last clamp.
      b.grid(
        6,
        1,
        (u, v) =>
          pt(-3.81 - 0.62 * v, h + r + 0.045 * Math.cos(TAU * u), 0.51 + 0.045 * Math.sin(TAU * u) - 0.61 * v),
        duct
      )
      b.grid(6, 1, (u, v) => path(u, 0, -2.36 * v), duct)
      b.grid(6, 3, (u, v) => path(u, Math.PI * 0.5 * v), duct)
      b.grid(6, 1, (u, v) => path(u, Math.PI * 0.5, 0, -0.34 * v), duct)
      b.tube(pt(start + r, 2.35), pt(start + r, 0.14), 0.045, duct, 6, 0.045, false)
    }
  }
}

// Both portals get a full lintel, weather flashing and a reinforced outer
// rim. The bottom of the lane signals is above the highest replay camera.
function portal(b: Batch, t: Track, i: number, face: number, accent: number) {
  const p = t.nodes[i % t.count]
  const half = t.half + 1.53
  const pt = (x: number, y: number, depth: number) => place(p, x * face, y, depth * face)
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, material: Surface) =>
    b.box(...pt(x, y, z), w, h, d, material, p.yaw)
  const factory = t.index === 2
  const frame: Surface = factory ? [0x877c70, 64] : [0x697182, 15]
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
    if (factory) {
      box(d * (half + 0.4), 1.53, 1.945, 1.58, 0.95, 0.16, [0xe7ac31, 8])
      // The jamb carries a recessed light and the shadow of the breaker.
      const cheek = (z: number, y: number) => pt(d * (half - 0.391), y, z)
      b.quad(
        cheek(-1.665, 0),
        cheek(1.665, 0),
        cheek(1.665, 5.42),
        cheek(-1.665, 5.42),
        [0x9e9282, 64],
        [-37.665, 0, -34.335, 5.42]
      )
      box(d * (half - 0.417), 2.78, 0, 0.091, 2.62, 0.23, signalRed)
      for (const z of [-1.03, 1.03]) {
        b.beam(pt(d * (half - 0.56), 5.32, z), pt(d * (half - 3.56), 8.32, z), 0.55, 0.14, duct)
        b.beam(pt(d * (half - 1.21), 5.87, z), pt(d * (half - 2.99), 7.65, z), 0.27, 0.095, signalRed)
      }
    }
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
  const factory = t.index === 2
  const rib = factory ? girder : steel
  const bay = i % tunnelStride
  const accent = t.index === 0 ? secondary : primary
  // Use exactly twelve texture metres per bay. Mortar, recesses and lamp
  // falloff stay registered with the structure after kilometres of turns.
  const u = (12 * i) / tunnelStride
  const ribbon = (x: number, h: number, x1: number, h1: number, surface: Surface, roof = false) => {
    // The alternating escape doors are 36 metres apart. Shift only the
    // tile UVs, in whole bays, preserving the roof openings in Dream Race.
    const along = factory && !roof && x < 0 ? u + 36 : u
    b.quad(place(p, x, h), place(q, x, h), place(q, x1, h1), place(p, x1, h1), surface, [
      along,
      roof ? x : h,
      along + 12 / tunnelStride,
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
  const arch: Surface = factory ? signalRed : [accent, 2, 1.29]
  const faceColor = factory ? 0xc5c6c4 : t.index === 3 ? 0xaba6bf : 0x85829e
  ribbon(-half + 3.29, 8.76, half - 3.29, 8.76, [0x626578, 19], true)
  for (const d of [-1, 1]) {
    ribbon(d * (half - 0.87), 0.15, d * half, 0.15, 0x51526a)
    ribbon(d * half, -0.29, d * half, 5.46, [faceColor, 18])
    ribbon(d * half, 5.46, d * (half - 1.14), 7.06, [faceColor, 18])
    ribbon(d * (half - 1.14), 7.06, d * (half - 3.29), 8.76, [0x737785, 18])
    // Service trunking, cable trays and the linear lights below the haunch.
    ribbon(d * (half - 0.092), 4.86, d * (half - 0.092), 5.17, factory ? duct : steel)
    const first = b.count
    ribbon(d * (half - 0.05), 4.68, d * (half - 0.05), 4.745, [secondary, 2, factory ? 1.03 : 1.18])
    ribbon(d * (half - 3.42), 8.58, d * (half - 3.99), 8.58, black)
    if (factory ? bay === 2 : bay !== 0)
      ribbon(d * (half - 3.57), 8.548, d * (half - 3.84), 8.548, factory ? taskLight : cool)
    for (const x of [1.66, 3.35]) ribbon(d * x, 8.63, d * (x + 0.32), 8.63, rib)
    if (bay === 0) {
      const pt = (x: number, y: number, z = 0) => place(p, d * x, y, z)
      b.box(...pt(half - 0.16, 2.74), 0.52, 5.55, 0.48, rib, p.yaw)
      b.box(...pt(half - 0.44, 3.08), 0.091, 4.81, 0.157, arch, p.yaw)
      b.beam(pt(half - 0.2, 5.32), pt(half - 1.38, 6.99), 0.479, 0.37, rib)
      b.beam(pt(half - 1.38, 6.99), pt(half - 3.36, 8.48), 0.48, 0.37, rib)
      b.beam(pt(half - 0.445, 5.42), pt(half - 1.56, 6.83), 0.17, 0.14, arch)
      b.beam(pt(half - 1.56, 6.83), pt(half - 3.49, 8.31), 0.17, 0.14, arch)
      b.box(...pt((half - 3.27) * 0.5, 8.47), half - 3.27, 0.274, 0.53, rib, p.yaw)
      b.box(...pt(tubeLight.offset, tubeLight.height + 0.093), 4.81, 0.146, 0.337, black, p.yaw)
      b.box(...pt(tubeLight.offset, tubeLight.height), 4.56, 0.054, 0.21, arch, p.yaw)
    }
    if (danger) wireLamp(b, first, fixtureKey(i, d, true))
  }
}

export function tubeFixtures(b: Batch, t: Track, i: number, danger = false) {
  const p = t.nodes[i]
  const factory = t.index === 2
  if (factory && !t.inTunnel((i - 0.5) * t.step)) cableDrop(b, p, t.half + 1.53, 1)
  if (factory && !t.inTunnel((i + 1.5) * t.step)) cableDrop(b, t.nodes[(i + 1) % t.count], t.half + 1.53, -1)
  for (const d of [-1, 1]) {
    if (factory) {
      const q = t.nodes[(i + 1) % t.count]
      const half = t.half + 1.53
      // The large header is proud of the haunch. Its rear face is hidden
      // in the concrete. Nearby metal straps join the paired cable trays.
      const pipe = (node: RoadPoint, u: number) =>
        place(
          node,
          d * (half - 0.89 - 0.199 * Math.sin((u + 0.25) * Math.PI)),
          6.59 + 0.199 * Math.cos((u + 0.25) * Math.PI)
        )
      b.grid(
        5,
        1,
        (u, v) => {
          const a = pipe(p, u),
            c = pipe(q, u)
          return [a[0] + (c[0] - a[0]) * v, a[1] + (c[1] - a[1]) * v, a[2] + (c[2] - a[2]) * v]
        },
        galvanized
      )
      const pt = (x: number, h: number, z: number) => place(p, d * (half - x), h, z)
      b.quad(pt(0.12, 4.61, -0.066), pt(0.12, 4.61, 0.066), pt(0.12, 5.26, 0.066), pt(0.12, 5.26, -0.066), girder)
    }
    if (i % (tunnelStride * 6) !== (d === 1 ? 2 : 17)) continue
    const first = b.count
    serviceDoor(b, p, d, t.half + 1.53, factory)
    if (danger) wireLamp(b, first, fixtureKey(i, d, true))
  }
  if (i % (tunnelStride * 8) === 12) {
    const nearGate = Math.abs(t.delta(i * t.step, (Math.round((3 * i) / t.count) * t.length) / 3)) < 9
    if (!nearGate && factory) extractorPair(b, p)
    else if (!nearGate)
      for (const d of [-1, 1]) {
        const first = b.count
        jetFan(b, p, d * 2.72)
        if (danger) wireLamp(b, first, fixtureKey(i, d, true))
      }
  }
}
