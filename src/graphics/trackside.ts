import type { Mesh } from 'three'
import { angleDiff } from '../game/math'
import { fixtureKey } from '../game/auroraPower'
import type { RoadPoint, Track } from '../game/track'
import type { Batch, Surface, V } from './mesh'
import { lampOffset, pierStride, roadLamps } from './roadSurface'
import { wireLamp } from './auroraGrid'
import { skyPier } from './skyPier'
import { ploughDebris, snowbank } from './alpineShoulder'

export type AttachFixture = (mesh?: Mesh) => void

export const overpassFractions = [0.044, 0.209, 0.324, 0.425, 0.534, 0.616, 0.736, 0.892, 0.95]

// The builders and Dream Race's overhead signs share the same stations.
// Each run gives its first station, number of supports and pitch in metres.
export const bridgeSpans = [
  [92.75, 3, 105.5],
  [2069.75, 2, 74.5],
  [3333.25, 2, 85.5],
]
export const serviceArches = [
  [13, 2, 12.5],
  [703.5, 5, 10.5],
  [1443, 5, 10.5],
  [2193, 5, 10],
  [3065.5, 5, 10],
]
export const suspensionRings = [
  [110, 5, 17],
  [888, 5, 15.5],
  [1472.5, 5, 15.5],
  [2492, 5, 17],
  [3182, 5, 17],
  [4294, 5, 17],
]

export function nearStructure(track: Track, s: number, clearance: number) {
  const near = (at: number) => Math.abs(track.delta(s, at)) < clearance
  const { length, index } = track
  if (track.course.tunnels.some(([a, b]) => near(a * length) || near(b * length))) return true
  if ((index === 0 || index === 2) && overpassFractions.some(f => near(f * length) && !track.inTunnel(f * length)))
    return true
  const runs = [[], bridgeSpans, serviceArches, suspensionRings][index] ?? []
  for (const [start, count, pitch] of runs) for (let i = 0; i < count; i++) if (near(start + i * pitch)) return true
  return false
}

export const place = (p: RoadPoint, lateral: number, h: number, back = 0): V => [
  p.x + p.rx * lateral - p.rz * back,
  p.y + h,
  p.z + p.rz * lateral + p.rx * back,
]

const rail: Surface = [0x85898d, 15]
const steel: Surface = [0x555860, 15]
const rubber = 0x17191d
const chevron: Surface = [0xffb721, 5]

// A bank of hooded timing lamps identifies a boost strip even if the
// pavement is hidden by another car. Sample each mounting point on hills.
export function boostMarkers(b: Batch, t: Track, s: number) {
  const lens: Surface = [0x46f6ff, 2, 1.68]
  for (let i = 0; i < 4; i++) {
    const at = s + 3 * i - 4.5
    const p = t.at(at)
    const bottom = t.index === 4 && !t.inTunnel(at) ? 0.32 : 0.82
    for (const side of [-1, 1]) {
      // Fit inside the cap, clear of the catch fence and the chevrons.
      const pt = (x: number, y: number, z = 0) => place(p, side * (t.half + x), y, z)
      const head = 1.43 + i * 0.089
      b.box(...pt(0.404, bottom + 0.061), 0.28, 0.141, 0.376, steel, p.yaw)
      b.box(...pt(0.414, (bottom + head) / 2), 0.121, head - bottom, 0.155, steel, p.yaw)
      const yaw = p.yaw + side * 0.61
      b.box(...pt(0.35, head), 0.365, 0.457, 0.202, rubber, yaw)
      b.box(...pt(0.35, head + 0.252, 0.03), 0.407, 0.063, 0.344, rail, yaw)
      for (const h of [-0.084, 0.084]) b.box(...pt(0.332, head + h, 0.028), 0.286, 0.112, 0.205, lens, yaw)
      b.box(...pt(0.334, head, 0.07), 0.363, 0.024, 0.181, steel, yaw)
    }
  }
}

export function outsideBend(track: Track, s: number, side: number) {
  const bend = angleDiff(track.node(s - 18).yaw, track.node(s + 29).yaw)
  return Math.abs(bend) > 0.27 && Math.sign(bend) !== side
}

// Face the retroreflective panels into the approach. The UVs run from
// the point of the arrow towards its tail on both sides of the carriageway.
function bendBoard(b: Batch, t: Track, i: number, side: number) {
  const p = t.nodes[i]
  const highRoad = t.index === 3 || t.index === 1
  if (highRoad) {
    // Short linked panels on exposed bridges leave a view through to the
    // next bend. The metal nosing runs to the end of each individual panel.
    if (i % 12 > 7) return
    const q = t.nodes[(i + 1) % t.count]
    const face = (at: RoadPoint, h: number) => place(at, side * (t.half + 0.5), h)
    b.quad(face(p, 1.13), face(q, 1.13), face(q, 2.21), face(p, 2.21), chevron, [2, 0, 0, 1])
    b.quad(face(p, 2.21), face(q, 2.21), face(q, 2.262), face(p, 2.262), rail)
    return
  }
  if (i % 2 === 0 || (t.index === 4 && i % 4 === 3)) return
  const x = t.half + 0.61
  const h = t.index === 4 ? 1.51 : 1.68
  const w = t.index === 4 ? 0.458 : 0.534
  const corner = (u: number, v: number, z = 0) => place(p, side * (x + 0.72 * u + z), h + v, 0.694 * u - z)
  const y = 0.556
  b.quad(corner(-w, -y), corner(w, -y), corner(w, y), corner(-w, y), chevron)
  b.quad(corner(w, -y, 0.032), corner(-w, -y, 0.032), corner(-w, y, 0.032), corner(w, y, 0.032), steel)
  b.quad(corner(-w, y), corner(w, y), corner(w, y, 0.032), corner(-w, y, 0.032), rail)
  b.quad(
    corner(-0.06, 0.39, 0.075),
    corner(0.06, 0.39, 0.075),
    corner(0.06, 0.81 - h, 0.075),
    corner(-0.06, 0.81 - h, 0.075),
    rail
  )
}

// Join each profile to the next road sample, including the last-to-first
// segment. Wall UVs are in metres so the concrete never stretches on a hill.
export function fence(
  b: Batch,
  t: Track,
  i: number,
  side: number,
  covered: boolean,
  withPavement = true,
  danger = false
) {
  const p = t.nodes[i]
  const q = t.nodes[(i + 1) % t.count]
  const s = i * t.step
  const a = (dx: number, h: number) => place(p, side * (t.half + dx), h)
  const c = (dx: number, h: number) => place(q, side * (t.half + dx), h)
  const ribbon = (x: number, y: number, x1: number, y1: number, surface: Surface) =>
    b.quad(a(x, y), c(x, y), c(x1, y1), a(x1, y1), surface, [s, y, s + t.step, y1])
  const alpine = t.index === 4 && !covered
  const concrete: Surface = [0xaca9a3, side < 0 ? 16 : 17]
  if (alpine) {
    // The two rolled ribs catch the light separately. They sit just above
    // the cut snowbank and return to a concrete kerb inside the tunnels.
    const galvanised: Surface = [0x999b9d, side < 0 ? 37 : 38]
    ribbon(0.36, 0.143, 0.28, 0.38, galvanised)
    ribbon(0.28, 0.38, 0.145, 0.455, galvanised)
    ribbon(0.145, 0.455, 0.145, 0.534, galvanised)
    ribbon(0.145, 0.534, 0.305, 0.628, galvanised)
    ribbon(0.305, 0.628, 0.145, 0.718, galvanised)
    ribbon(0.145, 0.718, 0.145, 0.802, galvanised)
    // The snow profile closes the upper return of the rail. Keep the
    // continuous strips together before adding individual posts.
    snowbank(b, t, i, side)
  } else {
    ribbon(0.005, -0.28, 0.005, 0.119, concrete)
    ribbon(0.005, 0.119, 0.257, 0.528, concrete)
    ribbon(0.257, 0.528, 0.28, 0.84, concrete)
    ribbon(0.28, 0.84, 0.881, 0.84, rail)
    ribbon(0.881, 0.84, 0.981, -0.25, [0xa29d97, 39])
    ribbon(0.5, 1.014, 0.5, 1.12, steel)
    ribbon(0.5, 1.12, 0.68, 1.12, rail)
  }
  if (i % 2 === 0) {
    // The visible webs and return flanges of an I-post share the rail cap.
    const bottom = alpine ? -0.12 : 0.84
    const front = alpine ? 0.356 : 0.519
    const top = alpine && !danger ? 0.98 : 1.09
    b.quad(a(front, bottom), a(front + 0.17, bottom), a(front + 0.17, top), a(front, top), steel)
    const f = (h: number, z: number) => place(p, side * (t.half + front), h, z)
    b.quad(f(bottom, -0.087), f(bottom, 0.087), f(top, 0.087), f(top, -0.087), rail)
    if ((t.index === 1 || t.index === 3) && !covered) {
      // The seaward face is visible from the next span and on a switchback.
      const back = (h: number, z: number) => place(p, side * (t.half + 0.898), h, z)
      b.quad(back(0.72, -0.104), back(0.72, 0.104), back(1.117, 0.104), back(1.117, -0.104), steel)
      b.quad(a(0.52, 1.095), a(0.898, 1.095), a(0.898, 1.036), a(0.52, 1.036), rail)
    }
    if (!danger && alpine) {
      const marker = (y: number, z: number, x = 0.089) => place(p, side * (t.half + x), y, z)
      const reflector: Surface = [side < 0 ? 0x38f5c2 : 0xff841a, 70]
      b.quad(marker(0.707, -0.18), marker(0.707, 0.18), marker(0.86, 0.18), marker(0.86, -0.18), reflector)
      for (const z of [-0.18, 0.18])
        b.quad(marker(0.707, z), marker(0.707, z, 0.17), marker(0.86, z, 0.17), marker(0.86, z), rubber)
    } else if (danger && i % 4 === 0) {
      // Battery-powered amber beacons face traffic, including cars passing
      // tangentially to a bend. Two facets share an inward-facing ridge.
      const edge = (x: number, y: number, z: number) => place(p, side * (t.half + x), y, z)
      for (const d of [-1, 1]) {
        const face = (h: number, top: number, material: Surface) =>
          b.quad(edge(0.19, h, 0), edge(0.59, h, d * 0.18), edge(0.59, top, d * 0.18), edge(0.19, top, 0), material)
        face(1.08, 1.18, rubber)
        face(1.18, 1.4, [0xff760f, 20, 1.55])
        face(1.4, 1.44, rubber)
        face(1.44, 1.51, [0xffc463, 20, 1.54])
        face(1.51, 1.56, steel)
      }
    }
  }
  if (outsideBend(t, s, side)) {
    bendBoard(b, t, i, side)
  } else if (!covered && (t.index === 0 || t.index === 2) && i % 24 < 8) {
    ribbon(0.68, 1.11, 0.68, 1.85, [0x778196, 21])
    ribbon(0.645, 1.85, 0.645, 1.904, rail)
    if (i % 2 === 0) b.box(...a(0.633, 1.506), 0.085, 0.8, 0.073, steel, p.yaw)
    if (i % 24 === 7) b.box(...c(0.633, 1.506), 0.085, 0.8, 0.073, steel, q.yaw)
  }
  if (t.index === 0 && !covered && withPavement) pavement(b, t, i, side)
  if (alpine) ploughDebris(b, t, i, side)
}

// The pedestrian street belongs to the buildings. The guardrail belongs to
// the deck even when it peels away from its original street in Dream Race.
export function pavement(b: Batch, t: Track, i: number, side: number) {
  const s = i * t.step
  const a = (dx: number, h: number) => place(t.nodes[i], side * (t.half + dx), h)
  const c = (dx: number, h: number) => place(t.nodes[(i + 1) % t.count], side * (t.half + dx), h)
  b.quad(a(0.86, 0.16), a(11, 0.16), c(11, 0.16), c(0.86, 0.16), [0x505268, 14], [0.86, s, 11, s + t.step])
  b.quad(a(11, 0.16), c(11, 0.16), c(11, -0.4), a(11, -0.4), steel, [s, 0.16, s + t.step, -0.4])
  b.quad(a(11, 0), a(40, 0), c(40, 0), c(11, 0), [0x373449, 27], [11, s, 40, s + t.step])
}

export function lightPole(b: Batch, p: RoadPoint, t: Track, side: number, index?: number) {
  const { height: h, color } = roadLamps[t.index]
  const root = 0.95
  const reach = root + lampOffset
  const pt = (dx: number, y: number, z = 0) => place(p, side * (t.half + root - dx), y, z)
  const box = (x: number, y: number, w: number, height: number, depth: number, s: Surface) =>
    b.box(...pt(x, y), w, height, depth, s, p.yaw)
  const arc = t.index % 2 === 0
  const r = t.index === 0 ? 1.45 : 0.86
  const neck = arc ? h + 0.112 - r : h - 0.291
  box(0, 0.31, 0.465, 1.23, 0.51, 0x767478)
  box(0, 0.954, 0.418, 0.08, 0.424, steel)
  b.tube(pt(0, 0.97), pt(0, neck), 0.118, steel, 7, 0.066, false)
  b.tube(pt(0, 1.03), pt(0, 1.35), 0.15, rail, 7, 0.144, false)
  if (arc) {
    // Swan necks in the city, at the plant and along the mountain road.
    const bend = (a: number) => pt(r * (1 - Math.cos(a)), neck + r * Math.sin(a))
    for (let i = 0; i < 4; i++)
      b.tube(bend((i * Math.PI) / 8), bend(((i + 1) * Math.PI) / 8), 0.066, steel, 5, 0.066, false)
    b.tube(bend(Math.PI / 2), pt(reach - 0.21, h + 0.112), 0.066, steel, 5, 0.061, false)
  } else {
    b.beam(pt(0, neck), pt(0.76, h + 0.11), 0.134, 0.138, steel)
    b.beam(pt(0.72, h + 0.11), pt(reach, h + 0.11), 0.113, 0.121, steel)
  }
  box(reach - 0.04, h + 0.11, 1.14, 0.104, 0.342, steel)
  box(reach, h + 0.042, 1.22, 0.093, 0.452, rubber)
  const first = b.count
  box(reach, h - 0.027, 1.067, 0.056, 0.337, [color, 2, arc ? 2.52 : 1.87])
  if (index !== undefined) wireLamp(b, first, fixtureKey(index, side, false))
}

// The outer rim stays attached to the guardrail when the deck opens.
// Put the soffit, girders and pier head on the removable part of that span.
export function elevatedDeck(b: Batch, t: Track, i: number, support = b) {
  const p = t.nodes[i]
  const q = t.nodes[(i + 1) % t.count]
  const x = t.half + 1.24
  support.quad(place(p, -x, -0.84), place(p, x, -0.84), place(q, x, -0.84), place(q, -x, -0.84), 0x24263b)
  for (const side of [-1, 1]) {
    const a = (w: number, h: number) => place(p, side * w, h)
    const c = (w: number, h: number) => place(q, side * w, h)
    const fascia: Surface = t.index === 3 ? [0x99959a, 46] : 0x656377
    b.quad(a(x, -0.84), c(x, -0.84), c(x, 0.04), a(x, 0.04), fascia, [i * t.step, -5.4, (i + 1) * t.step, -4.52])
    b.quad(a(x, 0.04), c(x, 0.04), c(t.half + 0.83, 0.04), a(t.half + 0.83, 0.04), steel)
    const web = x - 2.4
    support.quad(a(web, -1.8), c(web, -1.8), c(web, -0.84), a(web, -0.84), 0x383852)
    support.quad(a(web - 0.33, -1.8), c(web - 0.33, -1.8), c(web + 0.33, -1.8), a(web + 0.33, -1.8), steel)
  }
  if (i % pierStride !== 0) return
  if (t.index === 3) return skyPier(support, p, x)
  // Stay cables transfer the load to the pylons' own marine foundations.
  if (
    t.index === 1 &&
    bridgeSpans.some(
      ([start, count, pitch]) =>
        Math.abs(t.delta(i * t.step, start + (count - 1) * pitch * 0.5)) < count * pitch * 0.5
    )
  )
    return
  const foot = -15
  const height = p.y - 2.39 - foot
  support.box(p.x, p.y - 2.09, p.z, x * 1.75, 1.08, 3.45, 0x616077, p.yaw)
  support.box(p.x, foot + height / 2, p.z, 3.63, height, 3.84, 0x5b5d74, p.yaw)
  for (const side of [-1, 1])
    support.beam(place(p, 1.11 * side, -6.54), place(p, x * 0.66 * side, -2.19), 3.02, 1.49, 0x55576c)
}
