import { dreamGaps, dreamTurn, type DreamGap } from '../game/dream'
import { mix, randomSource } from '../game/math'
import type { Track } from '../game/track'
import { Batch, type Surface, type V } from './mesh'
import { roadGeometry, type RoadSlice } from './roadSurface'
import { place } from './trackside'

const lamp = (color: number, strength = 1.3): Surface => [color, 1, strength]
const blue = lamp(0x48baff)
const safe = lamp(0x55ffdb, 1.52)
const warning = lamp(0xff487e, 1.38)
const steel = 0x394766
const rubber = 0x0b1027
export const dreamColumns = 4

// Keep road, fixtures and artwork in the driver's frame. UVs on the road
// remain in metres even where the two strips run alongside one another.
type Piece = {
  batch: Batch
  from: number
  to: number
  lap: number
  lastLap?: number
  underground?: boolean
  lowCount?: number
}

export function dreamSignPose(track: Track) {
  const pad = track.pads[1]
  const road = track.at(pad.s)
  return { road, centre: place(road, pad.offset, 7.98), height: 2.94 }
}

function billboard(track: Track) {
  const b = new Batch()
  const { road, centre, height } = dreamSignPose(track)
  const w = 2 * height
  const h = height / 2
  const pt = (x: number, y: number, z: number): V => [
    centre[0] + road.rx * x - road.rz * z,
    centre[1] + y,
    centre[2] + road.rz * x + road.rx * z,
  ]
  const post = -track.half - 0.86 - track.pads[1].offset
  b.box(...pt(post, -3.55, -0.46), 0.51, 10.1, 0.53, steel, road.yaw)
  b.box(...pt(post, -3.55, -0.18), 0.15, 9.92, 0.055, blue, road.yaw)
  b.beam(pt(post, -2.48, -0.46), pt(-w + 2.49, -0.1, -0.46), 0.39, 0.38, steel)
  for (const side of [-1, 1]) {
    b.box(...pt(-0.91, h * side, -0.46), 2 * w + 1.95, 0.18, 0.42, steel, road.yaw)
    b.box(...pt(0, (h + 0.08) * side, -0.08), 2 * w + 0.22, 0.065, 0.17, blue, road.yaw)
  }
  for (let i = -4; i < 5; i++) b.box(...pt(i * 1.36, 0, -0.44), 0.14, 2 * h, 0.38, steel, road.yaw)
  // Keep a proper light-box recess behind the luminous face. At a shallow
  // angle the depth buffer cannot distinguish a thin decal from the panel.
  b.box(...pt(0, 0, -0.32), 2 * w + 0.2, 2 * h + 0.18, 0.27, rubber, road.yaw)
  b.quad(pt(-w, -h, 0), pt(w, -h, 0), pt(w, h, 0), pt(-w, h, 0), [0xffffff, 2])
  // The second face behind the cable tray is readable in the rear view.
  b.quad(pt(w, -h, -0.72), pt(-w, -h, -0.72), pt(-w, h, -0.72), pt(w, h, -0.72), [0xffffff, 2])
  return b
}

// Solid arrows are independent of colour and point to the driver's left
// and right, including when the skyline is upside down. Keep the bottom of
// each sign above the highest chase and replay camera.
function signals(track: Track, gap: DreamGap) {
  const b = new Batch()
  for (const s of [gap.warning + 35, (gap.warning + gap.start) * 0.5, gap.start - 58]) {
    const p = track.at(s)
    const pt = (x: number, y: number, z = 0) => place(p, x, 7.56 + y, z)
    for (const d of [-1, 1]) {
      const edge = (track.half + 0.25) * d
      b.box(...pt(edge, -3.3, -0.33), 0.28, 8.6, 0.33, steel, p.yaw)
      b.beam(pt(edge, -1.75, -0.33), pt(d * 8, -0.06, -0.33), 0.19, 0.24, steel)
      b.box(...pt(0, d * 0.63, -0.33), 2 * track.half + 0.48, 0.16, 0.22, steel, p.yaw)
      b.box(...pt(0, d * 0.99, -0.05), 14.55, 0.052, 0.11, blue, p.yaw)
    }
    b.box(...pt(0, 0, -0.22), 14.5, 2.03, 0.19, rubber, p.yaw)
    const cross = gap.left === null ? -3.95 : (gap.left + gap.right) / 2
    for (const side of [-1, 1])
      b.beam(pt(cross - 0.66, -0.65 * side), pt(cross + 0.66, 0.65 * side), 0.08, 0.32, warning)
    const arrow = (x: number, dir: number) => {
      const q = (u: number, v: number) => pt(x + dir * u, v, 0.03)
      b.quad(q(-1.72, -0.23), q(0.23, -0.23), q(0.23, 0.23), q(-1.72, 0.23), safe)
      b.tri(q(0.22, -0.79), q(1.64, 0), q(0.22, 0.79), safe)
    }
    arrow(3.66, 1)
    if (gap.left === null) arrow(-0.15, 1)
    else arrow(-4.38, -1)
  }
  return b
}

// Read the same transition as the HUD. The rear silhouette and short arc
// indicate the next surface, not a steering instruction. Both are fixed on
// the sign, including when reduced motion holds the horizon still.
function surfaceSigns(track: Track, lap: number, stations: number[], lastLap = 3): Piece {
  const b = new Batch()
  const accent = lamp(0xb8a3ff, 1.23)
  const body = lamp(0xdfe7ff, 1.09)
  for (const s of stations) {
    const turn = dreamTurn(lap, s)
    if (!turn) continue
    const p = track.at(s)
    const tunnel = track.inTunnel(s)
    const scale = tunnel ? 1.01 : 1.35
    const height = tunnel ? 4.13 : 5.51
    const target = (turn.to * Math.PI) / 180,
      source = (turn.from * Math.PI) / 180
    for (const side of [-1, 1]) {
      const x = side * (track.half + (tunnel ? 0.4 : 0.82))
      const tilt = side * 0.34
      const pos = (u: number, v: number, z = 0) =>
        place(p, x + scale * Math.cos(tilt) * u, height + scale * v, z + scale * Math.sin(tilt) * u)
      if (!tunnel) b.box(...place(p, x, 0.5 * height, -0.28), 0.14, height, 0.18, steel, p.yaw)
      else b.box(...place(p, x + side * 0.67, height, -0.27), 1.35, 0.2, 0.21, steel, p.yaw)
      b.box(...pos(0, 0, -0.13), 2.12 * scale, 2.12 * scale, 0.17, steel, p.yaw + tilt)
      b.quad(pos(-1, -1), pos(1, -1), pos(1, 1), pos(-1, 1), rubber)
      const a = Math.cos(target),
        c = Math.sin(target)
      const pt = (u: number, v: number, z = 0.044) => pos(a * u - c * v, c * u + a * v, z)
      const box = (u: number, v: number, w: number, h: number, tint: Surface, z = 0.06) =>
        b.quad(pt(u, v, z), pt(u + w, v, z), pt(u + w, v + h, z), pt(u, v + h, z), tint)
      box(-0.65, -0.52, 1.3, 0.09, accent)
      box(-0.47, -0.28, 0.94, 0.43, body, 0.047)
      b.quad(pt(-0.45, 0.14), pt(0.45, 0.14), pt(0.23, 0.43), pt(-0.23, 0.43), body)
      b.quad(pt(-0.31, 0.15, 0.06), pt(0.31, 0.15, 0.06), pt(0.19, 0.35, 0.06), pt(-0.19, 0.35, 0.06), rubber)
      box(-0.43, -0.16, 0.86, 0.2, rubber, 0.075)
      for (const d of [-1, 1]) {
        box(d * 0.29 - 0.11, -0.115, 0.22, 0.11, warning, 0.104)
        box(d * 0.37 - 0.08, -0.36, 0.16, 0.089, body)
      }
      const arc = (t: number, r: number) => {
        const angle = mix(source, target, t)
        return pos(r * Math.sin(angle), -r * Math.cos(angle), 0.05)
      }
      for (let j = 0; j < 9; j++) {
        const f = j * 0.085
        b.quad(arc(f, 0.75), arc(f, 0.87), arc(f + 0.085, 0.87), arc(f + 0.085, 0.75), accent)
      }
      b.tri(arc(0.72, 0.61), arc(1, 0.82), arc(0.72, 0.997), accent)
    }
  }
  return { batch: b, lap, lastLap, from: stations[0], to: stations[stations.length - 1] }
}

function wallGlass(track: Track, from: number, to: number, ceiling = false) {
  const b = new Batch()
  for (let i = Math.round(from / track.step); i < Math.round(to / track.step); i++) {
    const p = track.nodes[i],
      q = track.nodes[i + 1]
    const s = i * track.step
    if (ceiling) {
      // Leave space around both tunnel fans and the sector gantry.
      if (Math.abs(s - (2 * track.length) / 3) < 3) continue
      for (const side of [-1, 1]) {
        const x = side * 6.05
        b.quad(
          place(p, x, 8.13),
          place(q, x, 8.13),
          place(q, x + side * 0.13, 8.13),
          place(p, x + side * 0.13, 8.13),
          blue
        )
        if (i % 4 === 0)
          b.quad(
            place(p, x + side * 0.17, 8.13),
            place(q, x + side * 0.17, 8.13),
            place(q, x + side * 0.77, 8.13, 1.24),
            place(p, x + side * 0.77, 8.13, 1.24),
            lamp(0xb990ff)
          )
      }
    } else {
      for (const d of [-1, 1]) {
        const x = d * (track.half + 0.37)
        const strip = (a: number, c: number, surface: Surface) =>
          b.quad(place(p, x, a), place(q, x, a), place(q, x, c), place(p, x, c), surface, [s, a, s + track.step, c])
        // Slots between bays preserve sight lines to the city. Leave the
        // original chevrons on the outside of each bend unobstructed.
        if (i % 6 < 4) {
          strip(2.58, 3.96, [0x99baff, 3])
          strip(3.96, 4.04, d === 1 ? lamp(0xb98bff) : blue)
        }
        if (i % 6 === 0 || i % 6 === 4) {
          // The stanchions run behind the original yellow turn chevrons.
          b.quad(
            place(p, x + d * 0.31, 0.84, 0.072),
            place(p, x + d * 0.31, 0.84, -0.072),
            place(p, x, 4.04, -0.072),
            place(p, x, 4.04, 0.072),
            steel
          )
          b.quad(
            place(p, x + d * 0.31, 0.84, 0.072),
            place(p, x + d * 0.19, 0.84, 0.072),
            place(p, x - d * 0.12, 4.04, 0.072),
            place(p, x, 4.04, 0.072),
            steel
          )
        }
        strip(2.51, 2.58, blue)
      }
    }
  }
  return b
}

type Lip = { s: number; lo: number; hi: number }

// The same irregular cut defines the deck triangles and the glass below
// them. Keep a chassis half-width of reinforced glass past each centre-line
// limit so a car exactly on the safe boundary still has all four tyres down.
function opening(track: Track, gap: DreamGap, strips: RoadSlice[]): Piece {
  const rand = randomSource(618 + gap.id)
  const lips: Lip[] = []
  const width = track.half + 0.8
  const sections = Math.ceil((gap.end - gap.start) / 0.83)
  for (let i = 0; i <= sections; i++) {
    const s = mix(gap.start, gap.end, i / sections)
    const lo = gap.left === null ? -track.half - 0.01 : gap.left + 1.11 + 0.38 * rand()
    const hi = gap.right - 1.11 - 0.38 * rand()
    lips.push({ s, lo, hi })
  }
  for (const d of [-1, 1]) {
    for (const { s, lo, hi } of lips)
      strips.push({ s, left: d < 0 ? -width : hi, right: d < 0 ? lo : width, detached: s === gap.start })
  }

  const b = new Batch()
  const depth = -34
  const point = (s: number, x: number, y: number) => place(track.at(s), x, y)
  const face = (s: number, x: number, t: number, z: number, u: number, v: number) => {
    const a = point(s, x, 0),
      c = point(t, z, 0)
    const end = point(t, z, -0.29),
      start = point(s, x, -0.29)
    b.quad(a, c, point(t, z, -0.058), point(s, x, -0.058), warning)
    const glass: Surface = [0x60a9ff, 5, 0.41 + rand() * 0.47]
    b.tri(point(s, x, -0.058), point(t, z, -0.058), start, glass)
    b.tri(point(t, z, -0.058), end, start, [0xb39eff, 5, 0.36 + rand() * 0.38])
    b.quad(start, end, point(t, z, depth), point(s, x, depth), [0x1d2349, 4], [u, 0, v, depth])
  }
  for (let i = 1; i < lips.length; i++) {
    const a = lips[i - 1],
      c = lips[i]
    for (const key of ['lo', 'hi'] as const) face(a.s, a[key], c.s, c[key], a.s, c.s)
    b.quad(
      point(a.s, a.lo, depth),
      point(a.s, a.hi, depth),
      point(c.s, c.hi, depth),
      point(c.s, c.lo, depth),
      lamp(0x060a1c, 1)
    )
  }
  for (const { s, lo, hi } of [lips[0], lips[lips.length - 1]]) {
    const count = Math.ceil((hi - lo) / 0.73)
    for (let i = 0; i < count; i++) {
      const x = mix(lo, hi, i / count),
        z = mix(lo, hi, (i + 1) / count)
      face(s, x, s, z, x, z)
    }
  }
  if (gap.left === null) {
    // The old pad is broken into disconnected, unlit LED cells. The
    // functional pad on the left of the second opening stays on the deck.
    const pad = track.pads[1]
    for (let i = -4; i <= 4; i++) {
      for (const d of [-1, 1]) {
        const s = pad.s + i * 1.13
        const y = -(0.94 + rand() ** 2 * 3.34)
        const x = pad.offset + rand() * 0.51 - 0.26
        b.beam(point(s, x + 0.21 * d, y), point(s - 1.16, x + d * 2.48, y - rand()), 0.43, 0.19, [0x4268bc, 5])
      }
    }
  }
  const lowCount = b.indexCount
  for (let i = 0; i < 160; i++) {
    const a = lips[Math.floor(rand() * lips.length)]
    const x = mix(a.lo + 0.39, a.hi - 0.39, rand())
    const y = -0.48 - 14 * rand() ** 2
    const r = 0.06 + 0.38 * rand()
    b.tri(point(a.s, x, y), point(a.s + r, x + 0.61 * r, y - r), point(a.s - r, x - r, y - 1.76 * r), [
      i % 4 === 0 ? 0xff6497 : 0x88bcff,
      6,
      0.46 + rand() * 0.47,
    ])
  }
  return { batch: b, from: gap.start, to: gap.end, lap: 3, underground: true, lowCount }
}

export function buildDreamRoad(track: Track) {
  const pieces: Piece[] = []
  const sign = track.pads[1].s
  pieces.push({ batch: billboard(track), from: sign, to: sign, lap: 1 })
  pieces.push(
    surfaceSigns(track, 2, [248, 411]),
    surfaceSigns(track, 3, [1178, 1315]),
    surfaceSigns(track, 2, [1750, 1903], 2),
    surfaceSigns(track, 3, [1750, 1903]),
    surfaceSigns(track, 3, [2435, 2490])
  )
  for (const [from, to, lap] of [
    [515, 840, 2],
    [840, 1260, 2],
    [1260, 1700, 2],
    [1954, 2280, 3],
    [2280, 2660, 3],
  ]) {
    pieces.push({ batch: wallGlass(track, from, to), from, to, lap })
  }
  const [from, to] = track.course.tunnels[0].map(f => f * track.length)
  pieces.push({ batch: wallGlass(track, from, to, true), from, to, lap: 3 })

  const strips: RoadSlice[] = []
  const full = (start: number, end: number) => {
    const width = track.half + 0.8
    strips.push({ s: start, left: -width, right: width, detached: true })
    for (let i = Math.floor(start / track.step) + 1; i * track.step < end; i++) {
      strips.push({ s: i * track.step, left: -width, right: width })
    }
    strips.push({ s: end, left: -width, right: width })
  }
  let start = 0
  for (const gap of dreamGaps) {
    full(start, gap.start)
    pieces.push({ batch: signals(track, gap), from: gap.warning, to: gap.start, lap: 3 })
    pieces.push(opening(track, gap, strips))
    start = gap.end
  }
  full(start, track.length)
  return { pieces, deck: roadGeometry(track, strips, dreamColumns) }
}
