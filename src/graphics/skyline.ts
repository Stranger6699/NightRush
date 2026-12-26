import { randomSource, TAU } from '../game/math'
import type { RoadPoint, Track } from '../game/track'
import { Batch, sub, type Surface, type V } from './mesh'
import { streetArt } from './streetArt'
import { place } from './trackside'

export type ClearLot = (t: Track, x: number, z: number, r: number) => boolean
type Tower = RoadPoint & { id: number; width: number }

const ground = -54
const metal: Surface = [0x686877, 15]
const graphite = 0x393948
const warning: Surface = [0xfa503a, 9, 1.74]
// Each family occupies a separate range of V coordinates. The integer part
// inside the range is still a storey number, continuous around a corner or
// across a setback. Widths are in metres per complete glazing module.
const facades = [
  { tint: 0x465777, bay: 1.42 }, // steel blue, clear glass
  { tint: 0x98929a, bay: 1.68 }, // pale stone piers
  { tint: 0x304853, bay: 1.87 }, // green glass and horizontal sunshades
  { tint: 0x795f58, bay: 1.39 }, // warm bronze fins
  { tint: 0x31384a, bay: 1.28 }, // dark mirror and narrow lights
  { tint: 0x657185, bay: 1.56 }, // aluminium ribbon windows
]
const glassFloor = (style: number, seed: number) => style * 256 + ((seed * 13) % 149) + 1
// Storey counts west of the first crest, indexed by blocks west and north
// of the city centre. The low terraces at (9, 7) and (12, 13) let the dawn
// sun reach the curtain wall of the first observation tower.
const westEnd: Record<number, Record<number, number>> = {
  7: { 3: 27 },
  8: { 3: 29 },
  9: { 3: 61, 4: 49, 7: 27 },
  10: { 5: 34 },
  11: { 5: 60, 6: 56 },
  12: { 3: 79, 13: 39 },
}

// Preserve the established sites, particularly the two connected offices
// overlooking the first crest. Roof heights and signs can then vary without
// moving every subsequent building or its shadow.
export function towerLots(t: Track, clear: ClearLot) {
  const rand = randomSource(47953)
  const sites: Tower[] = []
  for (let id = 0; id < 96; id++) {
    const side = id % 2 ? 1 : -1
    const p = t.at((id * t.length) / 96, side * (36 + rand() * 28))
    if (id === 12) p.z -= 9.8
    if (!clear(t, p.x, p.z, 22) || sites.some(q => (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < 35 * 35)) continue
    const roof = p.y + 11 + rand() ** 1.3 * 116
    const width = 13 + rand() * 6
    // The curtain wall beside the long gallery faces the sunrise, while
    // the radio mast on the opposite bank stands clear of the horizon.
    const yaw = id === 10 ? -2.461 : p.yaw + side * 1.24
    sites.push({
      ...p,
      id,
      yaw,
      rx: Math.cos(yaw),
      rz: Math.sin(yaw),
      y: roof + (id === 12 ? 21 : id === 11 ? 6 : 0),
      width: width * (id === 10 ? 1.25 : 1.07),
    })
  }
  return sites
}

// Curved corners are built from tangential glass bays. A shared storey
// number keeps the window heads and warm offices level around a corner.
function curtainWall(b: Batch, site: Tower, round: number) {
  const { width, id, y } = site
  const style = id === 10 ? 0 : id === 11 ? 5 : id === 12 ? 2 : (id * 17 + Math.floor(id / 9)) % facades.length
  const { tint, bay } = facades[style]
  const r = width / 2
  const rx = id === 10 ? r * 1.35 : id % 7 === 1 ? r * 1.23 : r
  const rz = id === 10 ? r * 0.81 : r
  const corner = r * round
  const steps = Math.ceil(round * 5)
  const top: V[] = []
  for (let i = 0; i < 4; i++) {
    const mid = (0.5 - i) * Math.PI * 0.5
    const x = Math.sign(Math.cos(mid)) * (rx - corner)
    const z = Math.sign(Math.sin(mid)) * (rz - corner)
    for (let k = 0; k <= steps; k++) {
      const a = (1 - i - k / steps) * Math.PI * 0.5
      top.push(place(site, x + corner * Math.cos(a), 0, z + corner * Math.sin(a)))
    }
  }
  const seed = glassFloor(style, id)
  const levels = Math.round((y - ground) / 3.62)
  // Some offices stand on a broader podium with a parapet terrace. Keep
  // the advertising faces and the observation drums on straight shafts.
  const step =
    levels > 21 && id % 5 < 2 && id % 7 !== 4 && id % 13 !== 7 && id > 12 && round < 0.8
      ? Math.round(levels * (id % 2 ? 0.46 : 0.73))
      : 0
  const ledge = ground + ((y - ground) * step) / levels
  const floor = (p: V): V => [p[0], ledge, p[2]]
  const lower = (p: V, h: number): V => [site.x + (p[0] - site.x) * 1.19, h, site.z + (p[2] - site.z) * 1.19]
  let u = id * 7
  for (let i = 0; i < top.length; i++) {
    const a = top[i],
      c = top[(i + 1) % top.length]
    const bays = Math.max(1, Math.round(Math.hypot(a[0] - c[0], a[2] - c[2]) / bay))
    b.quad(floor(a), floor(c), c, a, [tint, 44], [u, seed + step, u + bays, seed + levels])
    if (step) {
      const sill = lower(a, ledge),
        end = lower(c, ledge)
      b.quad(lower(a, ground), lower(c, ground), end, sill, [tint, 44], [u, seed, u + bays, seed + step])
      b.quad(sill, end, floor(c), floor(a), metal)
      b.quad(sill, end, lower(c, ledge + 0.71), lower(a, ledge + 0.71), 0x777987)
    }
    // Full-height projecting mullions at every second pair of panes.
    // The curved end bays have their own narrow glazing beads.
    if (bays >= 7 && style !== 2 && style !== 5) {
      const dx = (c[0] - a[0]) / bays,
        dz = (c[2] - a[2]) / bays
      for (let k = 2; k < bays; k += 4) {
        const x = a[0] + dx * k,
          z = a[2] + dz * k
        const face: V = [x - dz * 0.15, y, z + dx * 0.15]
        const inner: V = [x, y, z]
        b.quad(floor(inner), floor(face), face, inner, graphite)
        const lip: V = [face[0] + dx * 0.087, y, face[2] + dz * 0.087]
        b.quad(floor(face), floor(lip), lip, face, metal)
      }
    }
    u += bays
  }
  for (let i = 1; i + 2 < top.length; i += 2) b.quad(top[0], top[i], top[i + 1], top[i + 2], metal)
}

type BroadcastSite = Pick<Tower, 'x' | 'y' | 'z' | 'width' | 'id'> & { broadcast: true }
function observationDeck(b: Batch, site: Tower | BroadcastSite) {
  const broadcast = 'broadcast' in site
  const { x, y, z, width, id } = site
  const rim = Math.max(14.2, width * (id === 10 ? 0.86 : 0.8))
  const pt = (a: number, h: number, r: number): V => [x + r * Math.cos(a), y + h, z + r * Math.sin(a)]
  const casing = (h: number, r: number, top: number, end: number, surface: Surface) =>
    b.grid(36, 1, (u, v) => pt(u * TAU, h + (top - h) * v, r + (end - r) * v), surface)
  const base = width * 0.38
  casing(-0.19, base, 2.12, rim, graphite)
  casing(2.12, rim, 2.68, rim, metal)
  casing(2.68, rim, 2.68, rim - 0.82, metal)
  casing(2.68, rim - 0.24, 2.85, rim - 0.24, graphite)
  casing(3.74, rim - 0.19, 3.81, rim - 0.19, metal)
  for (let i = 0; i < 36; i++) {
    const a = (i * TAU) / 36,
      c = ((i + 1) * TAU) / 36
    b.quad(
      pt(c, 2.68, rim - 0.82),
      pt(a, 2.68, rim - 0.82),
      pt(a, 7.48, rim - 0.43),
      pt(c, 7.48, rim - 0.43),
      [0x555b6a, 45],
      [2 * i, id, 2 * i + 2, id + 1]
    )
    if (i % 2 === 0) {
      b.quad(
        pt(a, 2.68, rim - 0.82),
        pt(a, 2.68, rim - 0.24),
        pt(a, 7.49, rim + 0.03),
        pt(a, 7.49, rim - 0.43),
        metal
      )
      b.quad(
        pt(a, 2.82, rim - 0.21),
        pt(a + 0.009, 2.82, rim - 0.21),
        pt(a + 0.009, 7.51, rim + 0.04),
        pt(a, 7.51, rim + 0.04),
        graphite
      )
      b.quad(pt(a, -1.92, base), pt(a, 1.79, rim - 0.44), pt(a, 2.23, rim - 0.44), pt(a, 0.9, base), metal)
      b.quad(
        pt(a, 1.69, rim - 1.25),
        pt(a + 0.047, 1.69, rim - 1.25),
        pt(a + 0.047, 1.8, rim - 0.84),
        pt(a, 1.8, rim - 0.84),
        [0xffdfa9, 2, 1.06]
      )
    }
  }
  casing(7.46, rim - 0.43, 7.51, rim + 0.22, graphite)
  casing(7.51, rim + 0.22, 7.73, rim + 0.22, [0xabf6e5, 2, 1.06])
  casing(7.73, rim + 0.22, 8.38, rim, metal)
  casing(8.38, rim, 10.21, 5.1, 0x969191)
  const ridge = (height: number, surface: Surface) => {
    const radius = rim - ((rim - 5.1) * (height - 8.38)) / 1.83
    casing(height - 0.02, radius, height + 0.14, radius, surface)
  }
  ridge(8.66, graphite)
  ridge(9.34, metal)
  // An external lift shaft rises just past the observation floor.
  if (!broadcast && id % 2 === 1) {
    const depth = rim + 0.39 - width * 0.44
    const rise = y - ground + 12.5
    const centre = 12.5 - rise / 2
    b.box(...place(site, rim + 0.39 - depth / 2, centre), depth, rise, 1.81, metal, site.yaw)
    for (const side of [-1, 1]) {
      const pane = (x: number, h: number) => place(site, rim - x, 12.05 + h, side * 0.93)
      b.quad(
        pane(0, -rise),
        pane(depth - 0.59, -rise),
        pane(depth - 0.59, 0),
        pane(0, 0),
        [0x293143, 44],
        [0, 15, 4, 15 + Math.round(rise / 3.62)]
      )
    }
    b.box(...place(site, rim + 0.46, centre), 0.17, rise, 0.78, graphite, site.yaw)
    b.box(...place(site, rim + 0.57, centre), 0.11, rise, 0.41, [0xb1ffe3, 2, 1.12], site.yaw)
    b.box(...place(site, rim, 12.71), 0.49, 0.49, 0.48, warning, site.yaw)
  }
  // The rooftop plant conceals the mast footing and supports its tripod.
  const mast = (h: number): V => [x, y + h, z]
  b.tube(mast(9.96), mast(11.22), 5.28, graphite, 12)
  b.tube(mast(11.21), mast(22.81), 0.48, metal, 8, 0.16, false)
  for (let i = 0; i < 3; i++) b.beam(pt((TAU * i) / 3, 11, 2.2), mast(17.8), 0.24, 0.25, graphite)
  for (const h of [13, 15, 17])
    b.tube(mast(h), mast(h + 0.24), 1.52 - 0.15 * (h - 13), metal, 8, 1.52 - 0.15 * (h - 13), false)
  if (broadcast) {
    b.tube(mast(18.9), mast(28), 1.16, metal, 10, 0.61)
    b.tube(mast(28), mast(37), 0.45, graphite, 8, 0.24, false)
    for (const h of [19.2, 21.8, 25.4]) b.tube(mast(h), mast(h + 0.53), 1.67, [0xbfc8cd, 15], 12)
  }
  b.box(...mast(broadcast ? 37.35 : 23.16), 0.53, 0.71, 0.53, warning)
}

// At the radio stations the disk rests on a flared concrete shaft. The
// spines carry the upper platform and run down to a low service building.
function broadcastTower(b: Batch, site: BroadcastSite) {
  const { x, y, z } = site
  const shaft = (u: number, v: number): V => {
    const r = 3.5 + 3.7 * (1 - v) ** 2 + v ** 12
    return [x + r * Math.cos(u * TAU), ground + (y - ground) * v, z + r * Math.sin(u * TAU)]
  }
  b.grid(24, 12, shaft, [0xbdbcc5, 46], [0, ground - y - 1, 29, -1])
  for (let i = 0; i < 12; i++) {
    const outer = (h: number, r: number): V => [
      x + r * Math.cos((i * TAU) / 12),
      y + h,
      z + r * Math.sin((i * TAU) / 12),
    ]
    b.beam(outer(-19, 3.47), outer(1.5, 11.8), 0.61, 0.84, metal)
    for (let k = 0; k < 4; k++)
      b.beam(shaft(i / 12, k / 4), shaft(i / 12, (k + 1) / 4), 0.58, 0.49, i % 3 ? metal : graphite)
  }
  b.box(x, ground + 8.5, z, 24, 17, 24, [0x86858e, 6])
  b.box(x, ground + 17.1, z, 24.8, 0.54, 24.8, metal)
  observationDeck(b, site)
}

type Roof = (x: number, y: number, z: number) => V

// Two deep planting beds flank a service path. Crossed leaf clusters keep
// their volume when the replay camera passes the edge of the roof.
function terrace(b: Batch, pt: Roof, w: number, d: number, yaw: number, seed: number) {
  const rand = randomSource(seed * 391)
  for (const side of [-1, 1]) {
    const z = side * (d - 0.82)
    b.box(...pt(0, 0.43, z), w * 1.91, 0.89, 1.6, 0x96939a, yaw)
    b.box(...pt(0, 0.93, z), w * 1.93, 0.14, 1.69, metal, yaw)
    b.box(...pt(side * (w - 0.47), 0.39, 0), 0.29, 0.89, d * 2, metal, yaw)
    for (let x = 1.5 - w; x < w - 1; x += 1.38 + rand() * 1.09) {
      const r = 1.2 + rand() * 0.68
      const top = 1.12 + rand() * 1.19
      const shade: Surface = [rand() > 0.42 ? 0x415432 : 0x243e31, 23, 0.65 + rand() * 0.42]
      for (const tilt of [-1, 1]) {
        const tip = (s: number, v: number) => pt(x + r * s, top + r * v, z + 0.84 * s * tilt + 0.38 * v)
        b.quad(tip(-1, -1), tip(1, -1), tip(1, 1), tip(-1, 1), shade, streetArt.leaves[Math.floor(rand() * 3)])
      }
    }
  }
}

export function skyTower(b: Batch, site: Tower) {
  const { id, yaw, width } = site
  const deck = id === 10 || id % 13 === 11
  const round = deck && id !== 10 && id !== 11 ? 0.88 : id % 4 === 0 ? 0.43 : 0.08
  curtainWall(b, site, round)
  if (deck) observationDeck(b, site)
  else {
    const roof = (x: number, h: number, z = 0) => place(site, x, h, z)
    const crown = width * 0.59
    const height = 2.7 + (id % 5) * 1.15
    b.box(...roof(0, height / 2), crown, height, crown, [0x606275, 6], yaw)
    b.box(...roof(0, height), crown + 0.46, 0.31, crown + 0.46, metal, yaw)
    if (site.y < 54 && id % 3 > 0) {
      const half = width * (round > 0.4 ? 0.44 : 0.48)
      terrace(b, roof, half, half, yaw, id)
      for (const x of [-1.47, 1.47]) {
        b.box(...roof(x, height + 0.8), 2.39, 1.35, 2.1, [0x878896, 6], yaw)
        b.tube(roof(x, height + 1.47), roof(x, height + 1.71), 0.74, graphite, 8)
      }
    }
    if (id % 3 > 0 && id !== 12) {
      const h = height + 7.6
      b.box(...roof(1.2, (height + h) / 2, 2.33), 0.19, h - height, 0.18, metal, yaw)
      b.box(...roof(1.2, h, 2.33), 0.39, 0.58, 0.39, warning)
    } else {
      for (const d of [-1, 1]) {
        const x = d * width * 0.34
        const z = width * 0.496
        b.box(...roof(x, -6.5, z), 0.82, 34, 1.12, metal, yaw)
        b.box(...roof(x, -6.5, z + 0.59), 0.22, 34, 0.09, [0xa5ffed, 2, 0.96], yaw)
        b.box(...roof(x, 10.8, z), 0.42, 0.59, 0.4, warning, yaw)
      }
    }
  }
}

// Waiting areas at the ends are inside the towers. The two glass skins
// and the bearing trusses descend to a closed soffit visible from the road.
export function skywalk(b: Batch, p: Tower, q: Tower) {
  const length = Math.hypot(q.x - p.x, q.z - p.z)
  if (length < 37 || length > 132) return
  const high = Math.min(p.y, q.y)
  if (high < 73) return
  const y = Math.min(high - 11, 56 + (p.id % 5) * 3.5)
  const yaw = Math.atan2(q.z - p.z, q.x - p.x)
  const centre = { ...p, x: (q.x + p.x) * 0.5, z: (q.z + p.z) * 0.5, y, rx: Math.cos(yaw), rz: Math.sin(yaw) }
  const pt = (u: number, h: number, z: number) => place(centre, u, h, z)
  const count = 2 * Math.ceil(length / 13)
  const width = length / count
  b.box(...pt(0, 0, 0), length, 0.94, 5.78, graphite, yaw)
  b.box(...pt(0, 6.84, 0), length, 0.54, 5.75, metal, yaw)
  for (const side of [-1, 1]) {
    const face = (x: number, h: number) => pt(x * side, h, side * 2.59)
    const left = -length / 2
    b.quad(
      face(left, 0.44),
      face(-left, 0.44),
      face(-left, 6.64),
      face(left, 6.64),
      [0x6c7b8e, 45],
      [0, 0, 4 * count, 1]
    )
    b.box(...pt(0, 6.66, side * 2.87), length, 0.119, 0.15, [0xddf7f3, 2, 0.96], yaw)
    b.box(...pt(0, 0.43, side * 2.86), length, 0.32, 0.22, metal, yaw)
    b.box(...pt(0, 1.88, side * 2.66), length, 0.088, 0.15, metal, yaw)
    b.box(...pt(0, -0.53, side * 1.33), length, 0.28, 0.27, metal, yaw)
    const joint = (i: number, shift: number) => pt(left + width * i, i % 2 ? 0.51 : 6.55, side * shift)
    for (let i = 0; i < count; i++) {
      b.beam(joint(i, 2.76), joint(i + 1, 2.76), 0.36, 0.52, graphite)
      b.beam(joint(i, 2.96), joint(i + 1, 2.96), 0.12, 0.41, [0x999aa5, 15])
      b.box(...joint(i, 3.01), 0.76, 0.67, 0.21, metal, yaw)
      const end = (x: number, h: number) => pt(left + width * i + x, (i % 2 ? 0.51 : 6.55) + h, side * 3.13)
      b.quad(end(-0.37, -0.33), end(0.37, -0.33), end(0.37, 0.33), end(-0.37, 0.33), [0x868591, 46], [0, 6, 1, 7])
      const x = left + (i + 0.5) * width
      b.box(...pt(x, -0.5, side * 2.11), width * 0.29, 0.086, 0.26, [0xffdfb3, 2, 1.06], yaw)
    }
  }
}

// Each hoop is one closed steel box section, not a series of touching beams.
// U counts rolled steel plates. V selects the outside skin, a recessed light
// tray on the inside, or either of the two inset edge strips.
export function ringSpan(b: Batch, t: Track, start: number, count: number, spacing: number) {
  let last: V[] = []
  for (let i = 0; i < count; i++) {
    const p = t.at(start + i * spacing)
    const radius = 14.36 + 0.39 * Math.cos((TAU * i) / Math.max(1, count - 1))
    const colour: Surface = [i % 2 ? 0xe28cf1 : 0x78f3d9, 46]
    // The small axial tilt carries the two shoes to opposite ends of their
    // base plates. It is shared by the cables and their clamping blocks.
    const pt = (a: number, r: number, z: number) => {
      const x = Math.cos(a) * (radius + r)
      const y = Math.sin(a) * (radius + r)
      return place(p, 0.989 * x - 0.148 * z, 1.25 + y, 0.148 * x + 0.989 * z)
    }
    const band = (r0: number, z0: number, r1: number, z1: number, surface: Surface, row = 0) =>
      b.grid(72, 1, (u, v) => pt(u * TAU, r0 + (r1 - r0) * v, z0 + (z1 - z0) * v), surface, [0, row, 32, row + 1])
    band(0.57, -0.83, 0.57, 0.83, colour, 4)
    band(-0.57, -0.81, -0.57, 0.81, colour, 2)
    for (const d of [-1, 1]) {
      band(-0.47, d * 0.92, 0.48, d * 0.92, colour)
      band(0.48, d * 0.92, 0.57, d * 0.83, metal)
      band(-0.57, d * 0.81, -0.47, d * 0.92, graphite)
      const a = d === 1 ? 0 : Math.PI
      const foot = (x: number, y: number, z = 0) => place(p, d * (t.half + x), y, d * 1.84 + z)
      // Twin gussets transfer the load into a transverse beam below the
      // live lane. Plates and their fasteners are visible from both sides.
      b.beam(foot(-0.87, -1.26), pt(a - d * 0.174, 0, 0), 1.42, 1.12, metal)
      b.beam(foot(-0.94, -1.19), pt(a - d * 0.41, 0, 0), 0.82, 0.47, graphite)
      b.box(...foot(1.53, -0.8), 0.48, 1.67, 2.03, metal, p.yaw)
      for (const side of [-1, 1]) {
        b.box(...foot(1.56, -0.86, side * 1.06), 0.67, 1.52, 0.17, 0x939194, p.yaw)
        b.tri(foot(1.75, -0.31, side * 0.82), foot(2.83, -1.16, side * 0.49), foot(1.75, -1.02, side * 0.82), metal)
        for (const y of [-0.44, -1.25]) {
          const bolt = (z: number) => foot(1.56, y, side * z)
          b.tube(bolt(1.13), bolt(1.29), 0.149, [0x434551, 15], 6)
        }
      }
    }
    const anchors = [Math.PI * 0.32, Math.PI * 0.68].map(a => {
      const middle = pt(a, 0.13, 0)
      b.beam(pt(a, 0.13, -1.21), pt(a, 0.13, 1.21), 0.78, 0.82, metal)
      b.quad(
        pt(a - 0.014, -0.08, 1.22),
        pt(a + 0.014, -0.08, 1.22),
        pt(a + 0.014, 0.31, 1.22),
        pt(a - 0.014, 0.31, 1.22),
        graphite
      )
      return middle
    })
    for (const a of [0.16 * Math.PI, 0.5 * Math.PI, 0.84 * Math.PI]) {
      // Align the lamp and its gasket with the tangent of the circular rib.
      b.oriented(
        pt(a, 0.16, 1.02),
        sub(pt(a + 0.021, 0.16, 1), pt(a - 0.021, 0.16, 1)),
        sub(pt(a, 0.45, 1), pt(a, -0.13, 1)),
        sub(pt(a, 0.16, 1.17), pt(a, 0.16, 0.87)),
        metal
      )
      b.quad(
        pt(a - 0.015, -0.014, 1.18),
        pt(a + 0.015, -0.014, 1.18),
        pt(a + 0.015, 0.36, 1.18),
        pt(a - 0.015, 0.36, 1.18),
        graphite
      )
      b.quad(
        pt(a - 0.011, 0.07, 1.2),
        pt(a + 0.011, 0.07, 1.2),
        pt(a + 0.011, 0.27, 1.2),
        pt(a - 0.011, 0.27, 1.2),
        [0xffedcb, 2, 1.17]
      )
    }
    if (i) for (const k of [0, 1]) b.beam(last[k], anchors[k], 0.14, 0.15, graphite)
    last = anchors
  }
}

// A continuous two-lane feeder runs outside the pier heads, below the
// playable viaduct. Its lights stay on that lower deck, even in Dream Race.
export function feeder(b: Batch, t: Track, section: number) {
  const steps = 36
  // An integral number of 48 m traffic periods closes the loop at the line.
  const stride = (96 * 48) / (12 * steps)
  const at = (i: number) => (i * t.length) / (12 * steps)
  const point = (i: number, x: number, h: number): V => {
    const p = t.at(at(i), -16 + x)
    return [p.x, -28 + p.y * 0.21 + h, p.z]
  }
  for (let i = section * steps; i < (section + 1) * steps; i++) {
    const a = (x: number, h = 0) => point(i, x, h)
    const c = (x: number, h = 0) => point(i + 1, x, h)
    b.quad(a(-4), c(-4), c(4), a(4), [0x41404d, 44], [i * stride, -12, (i + 1) * stride, -4])
    for (const d of [-1, 1]) {
      const x = d * 4
      b.quad(a(x, -1.17), c(x, -1.17), c(x, 0.81), a(x, 0.81), 0x86838b)
      b.quad(a(x, 0.81), c(x, 0.81), c(x - 0.32 * d, 0.81), a(x - 0.32 * d, 0.81), metal)
    }
    if (i % 4 === 0) {
      const [x, y, z] = a(0)
      const yaw = t.at(at(i)).yaw
      b.box(x, (y + ground - 1) / 2, z, 2.34, y - ground - 1, 2.2, 0x878493, yaw)
      b.box(x, y - 1.45, z, 7.31, 1.34, 2.53, 0x787882, yaw)
    }
  }
}

type Lot = { x: number; z: number; w: number; d: number }

function officeBlock(b: Batch, lot: Lot, height: number, seed: number, outer: boolean, nearRoad: boolean) {
  const roof = ground + height * 3.47
  const garden = nearRoad && roof > 0 && roof < 55
  const style = garden ? 1 : (seed + Math.floor(seed / 4)) % facades.length
  const { tint, bay } = facades[style]
  const first = glassFloor(style, seed)
  const material: Surface = [tint, 44]
  const section = (start: number, stop: number, { x, z, w, d }: Lot) => {
    const bottom = ground + start * 3.47,
      top = ground + stop * 3.47
    const p = (dx: number, y: number, dz: number): V => [x + dx, y, z + dz]
    for (const side of [-1, 1]) {
      const right = w * side,
        front = d * side
      const u = seed * side
      b.quad(
        p(-right, bottom, front),
        p(right, bottom, front),
        p(right, top, front),
        p(-right, top, front),
        material,
        [u, first + start, u + Math.round((2 * w) / bay), first + stop]
      )
      b.quad(
        p(right, bottom, front),
        p(right, bottom, -front),
        p(right, top, -front),
        p(right, top, front),
        material,
        [u + 77, first + start, u + 77 + Math.round((2 * d) / bay), first + stop]
      )
    }
    b.quad(p(-w, top, -d), p(w, top, -d), p(w, top, d), p(-w, top, d), 0x72737e)
  }

  const tier = height > 20 && seed % 5 < 3 ? Math.floor(height * (0.52 + (seed % 7) * 0.06)) : 0
  const crown = { ...lot }
  if (tier) {
    section(0, tier, lot)
    crown.x += lot.w * ((seed % 3) - 1) * 0.14
    crown.z += lot.d * ((seed % 7) / 3 - 1) * 0.13
    crown.w *= seed % 2 ? 0.79 : 0.63
    crown.d *= seed % 3 ? 0.83 : 0.69
  }
  section(tier, height, crown)
  if (outer) return
  const { x, z, w, d } = crown
  const highRise = height > 41
  if (highRise) {
    // The parapet also screens condensers and lift machinery on the roof.
    for (const s of [-1, 1]) {
      const wall = (u: number, v: number, h: number): V => [x + s * u, roof + h, z + s * v]
      b.quad(wall(-w, d, 0), wall(w, d, 0), wall(w, d, 1.16), wall(-w, d, 1.16), metal)
      b.quad(wall(w, d, 0), wall(w, -d, 0), wall(w, -d, 1.16), wall(w, d, 1.16), metal)
    }
    if (seed % 3 === 0) {
      const post = w * 0.67
      b.box(x + post, roof + 4, z, 0.36, 8, 0.35, metal)
      b.box(x + post, roof + 8.2, z, 0.48, 0.46, 0.48, warning)
      b.box(x + post, roof + 5.1, z, 0.91, 0.19, 0.98, graphite)
    }
  }
  if (garden) terrace(b, (dx, y, dz) => [x + dx, roof + y, z + dz], w, d, 0, seed)
  if (seed % 4 !== 0 || highRise) {
    const top = 1.87 + (seed % 6) * 0.54
    b.box(x, roof + top / 2, z, w * 1.12, top, d * 1.29, [0x697079, 6])
    if (garden || seed % 3 === 1) {
      b.box(x, roof + top, z, w * 1.17, 0.29, d * 1.34, metal)
      b.box(x - 1, roof + top + 1.1, z, w * 0.58, 2.1, d * 0.51, [0x93929b, 6])
    }
  }
  if (seed % 7 === 0 || (garden && seed % 2 === 1)) {
    b.box(x, roof + 6, z, 0.29, 12, 0.29, metal)
    b.box(x, roof + 12.25, z, 0.54, 0.57, 0.54, warning)
  }
}

// The inner business district uses a separate random stream from the
// distant high-rises. Expanding the horizon won't move a foreground tower.
export function* skylineDistricts(t: Track, sites: Tower[], clear: ClearLot) {
  const local = randomSource(685)
  const distant = randomSource(1189)
  const extent = 15 * 72
  const corner = (x: number, z: number): V => [t.mapX + x, ground, t.mapZ + z]
  const grid = new Batch()
  grid.quad(
    corner(-extent, -extent),
    corner(extent, -extent),
    corner(extent, extent),
    corner(-extent, extent),
    [0x454350, 44],
    [-extent, -extent - 2048, extent, extent - 2048]
  )
  yield grid
  for (let sector = -15; sector < 15; sector += 3) {
    const b = new Batch()
    for (let j = sector; j < sector + 3; j++) {
      for (let i = -15; i < 15; i++) {
        const outer = Math.max(Math.abs(i + 0.5), Math.abs(j + 0.5)) > 12
        if (outer && distant() < 0.27) continue
        const rand = outer ? distant : local
        let x = t.mapX + 72 * (i + 0.5) + 8 * (rand() - 0.5)
        let z = t.mapZ + 72 * (j + 0.5) + 8 * (rand() - 0.5)
        let w = 9 + 13 * rand()
        let d = 9 + 12 * rand()
        // Stagger the two offices overlooking the first crest on opposite
        // sides of the avenue so both silhouettes read through the gallery.
        if (i === -9 && j === -3) {
          x -= 8
          z += 6
          w = 13
          d = 13.5
        } else if (i === -9 && j === -4) {
          x -= 10
          z += 11
          w = 14
          d = 9.5
        } else if (i === -12 && j === -3) z -= 10
        const r = Math.hypot(w, d)
        if (!clear(t, x, z, r + 13) || sites.some(p => (p.x - x) ** 2 + (p.z - z) ** 2 < (r + 18) ** 2)) continue
        const seed = Math.floor(rand() * 451) + 1
        const range = Math.max(Math.abs(x - t.mapX), Math.abs(z - t.mapZ))
        const levels = 9 + Math.floor(rand() ** 1.15 * 47) + (outer ? 25 : range > 690 ? 13 : 0)
        // Radio towers punctuate the skyline beyond the two suspension
        // viaducts. The stepped blocks below leave their galleries visible.
        const mast = i === 3 && j === -5 ? 29 : i === -8 && j === 2 ? 60 : i === 3 && j === 4 ? 63 : 0
        if (mast) {
          broadcastTower(b, { x, y: mast, z, id: seed, width: 12, broadcast: true })
          continue
        }
        const height = westEnd[-i]?.[-j] ?? levels
        const nearRoad = !outer && height > 15 && height < 32 && !clear(t, x, z, 91)
        officeBlock(b, { x, z, w, d }, height, seed, outer, nearRoad)
      }
    }
    yield b
  }
}
