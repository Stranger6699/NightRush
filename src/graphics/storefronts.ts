import { randomSource } from '../game/math'
import type { Track } from '../game/track'
import { billboard, dark, neon, offset, panel, steel, tower, wall } from './architecture'
import { fromHex, type Batch, type Surface, type V } from './mesh'
import { shopDisplay } from './shopDisplay'
import { signalUV, vertical } from './signs'
import { shopProps } from './shopProps'
import { shopUV } from './storeAtlas'
import { streetArt } from './streetArt'
import { serviceLot, streetLot } from './streetLots'
import { transitBay } from './streetlife'

type Point = (x: number, h: number, z: number) => V
const trim: Surface = [0x68758b, 15]
const brushed: Surface = [0x373e54, 15]

// Material 56 uses the integral part of U as the room width in metres.
// Keep fittings and parallax at the same scale from a 12 m corner shop
// to a 26 m arcade. The fractional part stays inside the selected tile.
function roomUV(id: number, width: number) {
  const uv = shopUV(id)
  const span = Math.round(width)
  uv[0] += span
  uv[2] += span
  return uv
}

export function shop(b: Batch, pt: Point, yaw: number, w: number, id: number, entry: number, seed = 937 + id * 31) {
  const accent = fromHex(vertical[id][2])
  const books = id === 6
  const warm = books || id === 1 || id === 2 || id === 3 || id === 7
  const lamp = warm ? 0xffc580 : 0xc0efff
  const box = (x: number, y: number, z: number, width: number, h: number, depth: number, surface: Surface) =>
    b.box(...pt(x, y, z), width, h, depth, surface, yaw)
  const face = (x: number, y: number, z: number, width: number, h: number, s: Surface) =>
    panel(b, ...pt(x, y, z), width, h, yaw, s)
  const radius = w / 2
  const bays = Math.max(3, Math.round(w / 3.43))
  const span = (w - 0.8) / bays
  const xAt = (i: number) => (i - bays / 2) * span
  const door = Math.min(bays - 1, Math.floor(bays * entry))
  const x = xAt(door + 0.5)
  const decorate = shopDisplay(b, pt, yaw, id, span, door, seed)

  // The illuminated rear wall, freestanding displays, pendants and glazed
  // entrance are at different depths to give a reveal past each mullion.
  box(0, 0.02, 0.77, w + 0.12, 0.16, 2.13, steel)
  box(0, 4.69, 0.69, w, 1.03, 1.73, 0x14191d)
  panel(
    b,
    ...pt(0, 2.14, 0.39),
    w - 0.42,
    4.11,
    yaw,
    [warm ? 0xfff5e8 : 0xd2e2f2, 56, books ? 1.31 : warm ? 1.17 : 1.13],
    roomUV(id, w)
  )
  for (const side of [-1, 1]) {
    box(side * (radius - 0.2), 2.1, 0.73, 0.42, 4.21, 1.62, warm ? 0x4b3c33 : wall)
    face(side * (radius - 0.2), 2.85, 1.56, 0.064, 1.95, neon(lamp, 0.89))
  }
  for (let i = 1; i < bays; i++) box(xAt(i), 2.14, 1.37, 0.128, 4.15, 0.23, brushed)
  for (let i = 0; i < bays; i++) {
    const middle = xAt(i + 0.5)
    if (id === 4 && i % 2 === 0 && i !== door) {
      face(middle, 2.14, 1.36, span, 4.11, [0x56607a, 6])
      face(middle, 1.55, 1.39, span, 0.22, [0xefb949, 8])
      continue
    }
    decorate(i, middle)
    if (i === door) continue
    face(middle, 3.12, 1.47, span, 0.091, brushed)
    face(middle, 0.24, 1.47, span, 0.27, wall)
    face(middle, 2.22, 1.46, 0.061, 3.99, 0x1d2131)
    if (!books && warm && (seed + i) % 2) {
      face(middle, 3.89, 0.89, span * 0.42, 0.057, neon(lamp, 1.33))
    }
  }
  box(x, 2.86, 1.39, span, 0.26, 0.27, brushed)
  face(x, 2.9, 1.54, span * 0.68, 0.051, neon(lamp, 1.35))
  box(x, 1.41, 1.4, 0.093, 2.66, 0.13, brushed)
  for (const side of [-1, 1]) {
    box(x + side * 0.21, 1.34, 1.56, 0.051, 0.72, 0.093, trim)
    face(x + side * span * 0.25, 1.51, 1.44, span * 0.42, 0.058, neon(lamp, 0.59))
  }

  panel(b, ...pt(0, 4.68, 1.59), 5.07, 0.95, yaw, [0xffffff, 13, 1.09], shopUV(id, true))
  for (const side of [-1, 1]) {
    const wing = (w - 5.07) / 2 - 0.56
    const x = side * (2.77 + wing / 2)
    face(x, 4.69, 1.59, wing, 0.91, [0x252b30, 6])
  }
  box(0, 5.22, 1.11, w + 0.23, 0.21, 2.38, brushed)
  face(0, 5.22, 2.32, w, 0.084, neon(accent, 1.19))
  if (id === 3 || id === 7) {
    const cloth = id === 3 ? 0xab3540 : 0x286655
    for (let i = 0; i < bays; i++) {
      const l = xAt(i),
        r = xAt(i + 1)
      b.quad(pt(l, 3.49, 2.57), pt(r, 3.49, 2.57), pt(r, 4.14, 1.47), pt(l, 4.14, 1.47), cloth)
      face((l + r) / 2, 3.39, 2.57, span - 0.035, 0.23, cloth)
    }
    const stand = (dx: number, h: number, z: number) => pt(x - span * 0.69 + dx, h, z)
    for (const side of [-1, 1]) {
      b.beam(stand(0.296 * side, 0.09, 2.69), stand(0.296 * side, 1.19, 2.39), 0.048, 0.054, 0x72422a)
      b.beam(stand(0.296 * side, 0.09, 2.02), stand(0.296 * side, 1.19, 2.39), 0.048, 0.054, 0x72422a)
    }
    b.quad(
      stand(-0.31, 0.28, 2.65),
      stand(0.31, 0.28, 2.65),
      stand(0.31, 1.19, 2.41),
      stand(-0.31, 1.19, 2.41),
      [0xffebcd, 13, 0.92],
      shopProps.menu
    )
  } else {
    box(x, 4.04, 1.94, span + 0.44, 0.15, 1.13, brushed)
    face(x, 4.04, 2.52, span + 0.31, 0.057, neon(lamp, 1.17))
  }
}

function projectingSign(b: Batch, pt: Point, yaw: number, x: number, id: number, h: number) {
  const w = h / 4
  const low = 6.34
  const center = pt(x, low + h / 2, 1.92)
  // Anchor the brackets through the setback at a rounded office corner.
  for (const y of [low - 0.18, low + h + 0.18]) b.beam(pt(x, y, -1.67), pt(x, y, 2 + w / 2), 0.23, 0.21, steel)
  billboard(b, ...center, w, h, yaw, id, 1.16)
  const back = offset(...center, yaw, 0, 0, -0.34)
  panel(b, ...back, w, h, yaw + Math.PI, [0xffffff, 4], signalUV(id))
}

// The east corner of the bookshop faces the approaching driver. Its small
// double-sided sign is readable before the longer fascia comes into view.
function bookBlade(b: Batch, pt: Point, yaw: number, x: number) {
  for (const y of [8.26, 10.35]) b.beam(pt(x, y, -1.67), pt(x, y, 2.41), 0.091, 0.123, steel)
  const center = pt(x, 9.3, 2.53)
  b.box(...center, 1.44, 2.78, 0.236, dark, yaw)
  for (const d of [-1, 1]) {
    const p = offset(...center, yaw, 0, 0, 0.129 * d)
    panel(b, ...p, 1.31, 2.61, yaw + (d < 0 ? Math.PI : 0), [0xffffff, 24, 1.21], streetArt.books)
  }
}

function corner(b: Batch, pt: Point, w: number, depth: number, id: number, side: number) {
  // No ground-floor apartment windows peeking through the pavement at
  // the end of a shop. The lit return wraps into the pedestrian passage.
  const along = Math.min(6.93, depth * 0.53)
  const edge = w * 0.5
  const pane = (
    dx: number,
    z: number,
    lower: number,
    top: number,
    width: number,
    s: Surface,
    uv?: ReturnType<typeof shopUV>
  ) => {
    const p = (h: number, dz: number) => pt(side * (edge + dx), h, z - side * dz)
    b.quad(p(lower, -width / 2), p(lower, width / 2), p(top, width / 2), p(top, -width / 2), s, uv)
  }
  pane(0.236, -depth * 0.5 + 0.69, -0.27, 5.33, depth + 1.55, wall)
  const [u, v, r, top] = roomUV(id, along / 0.36)
  const center = 1.42 - along / 2
  pane(0.25, center, 0.17, 4.15, along, [0xfff1db, 56, 1.08], [u, v, u + (r - u) * 0.36, top])
  pane(0.27, center, 3, 3.1, along, dark)
  pane(0.28, center, 4.99, 5.11, along + 0.13, neon(fromHex(vertical[id][2]), 0.84))
  for (let j = 0; j <= 4; j++) pane(0.29, 1.42 - (j * along) / 4, 0.17, 4.2, 0.119, brushed)
}

// Glass offices above the shopping arcade. Keep the storey spacing and the
// curtain-wall mullions aligned through the rounded corners. The roof is
// visible from elevated replay cameras and across the metro platforms.
function atrium(b: Batch, pt: Point, yaw: number, width: number, depth: number, height: number, seed: number) {
  const r = Math.min(width, depth) * 0.16
  const w = width * 0.5
  const z = depth * 0.5
  const start = 5.34
  const floors = Math.round((height - start) / 3.49)
  const base = (x: number, h: number, dz: number) => pt(x, h, dz - z)
  const box = (x: number, h: number, dz: number, sx: number, sy: number, sz: number, s: Surface) =>
    b.box(...base(x, h, dz), sx, sy, sz, s, yaw)
  box(0, 2.37, 0, width, 5.94, depth, 0x1b2329)
  const outline: [number, number][] = []
  for (const [x, y, turn] of [
    [1, 1, 1],
    [1, -1, 0],
    [-1, -1, -1],
    [-1, 1, -2],
  ])
    for (let i = 0; i <= 2; i++) {
      const a = ((turn - i * 0.5) * Math.PI) / 2
      outline.push([x * (w - r) + r * Math.cos(a), y * (z - r) + r * Math.sin(a)])
    }
  const top = base(0, height, 0)
  let u = seed % 415
  const v = seed % 293
  for (const [i, [x0, z0]] of outline.entries()) {
    const [x1, z1] = outline[(i + 1) % outline.length]
    const l = Math.hypot(x1 - x0, z1 - z0)
    const bays = Math.max(1, Math.round(l / 1.89))
    const pos = (f: number, h: number, lip = 0) =>
      base(x0 + (x1 - x0) * f - ((z1 - z0) * lip) / l, h, z0 + (z1 - z0) * f + ((x1 - x0) * lip) / l)
    b.quad(
      pos(0, start),
      pos(1, start),
      pos(1, height),
      pos(0, height),
      [0x142633, 1],
      [u, v, u + bays, v + floors]
    )
    b.tri(top, pos(0, height), pos(1, height), 0x1d242d)
    b.quad(pos(0, height), pos(1, height), pos(1, height + 0.74), pos(0, height + 0.74), brushed)
    for (let j = 0; j < bays; j += 2) {
      const f = j / bays
      b.quad(pos(f, start), pos(f, start, 0.148), pos(f, height, 0.148), pos(f, height), brushed)
    }
    u += bays
  }
  box(0, height + 1.4, 0, width * 0.53, 2.8, depth * 0.34, [0x37404a, 6])
  for (const d of [-1, 1]) {
    const x = w * 0.24 * d
    box(x, height + 0.63, z * 0.58, 2.6, 1.26, 1.53, [0x59636c, 6])
    for (const dx of [-0.61, 0.61]) {
      const point = (a: number, radius = 0.54) =>
        base(x + dx + Math.cos(a) * radius, height + 1.28, z * 0.58 + Math.sin(a) * radius)
      for (let j = 0; j < 8; j++) b.tri(point(0, 0), point((j * Math.PI) / 4), point(((j + 1) * Math.PI) / 4), dark)
    }
    box(w * d * 0.68, height + 0.88, 0, 0.29, 0.32, 0.31, [0xff372e, 9, 2])
  }
}

export function streets(b: Batch, t: Track, s: number, d: number, j: number) {
  const lot = streetLot(t, s, d, j)
  if (!lot) return
  const { center, yaw, width: w, depth, height, seed, business: id, ad } = lot
  const annex = serviceLot(t, s, d, seed)
  if (annex) {
    const { center, width, height, depth, yaw } = annex
    tower(b, ...center, width, height, depth, yaw, 0x323049, seed + 75, 0)
    const face = (x: number, h: number, z: number) => offset(...center, yaw, x, h, depth / 2 + z)
    panel(b, ...face(0, 2.18, 0.11), width, 4.36, yaw, steel)
    panel(b, ...face(0, 2.01, 0.17), 5.33, 3.94, yaw, [0x454456, 6])
    panel(b, ...face(0, 3.99, 0.23), 5.56, 0.18, yaw, neon(j % 3 ? 0x88dfff : 0xffb374, 1.21))
    for (const side of [-1, 1]) panel(b, ...face(side * 2.78, 1.7, 0.18), 0.21, 3.39, yaw, [0xffb347, 8])
    b.box(...face(0, 4.38, 0.75), width, 0.23, 1.68, wall, yaw)
  }
  const variation = randomSource(seed)
  const colors = [0x192733, 0x1c2231, 0x121c27, 0x252933, 0x16262d]
  const col = colors[Math.floor(variation() * colors.length)]
  const pt: Point = (x, h, z) => offset(...center, yaw, x, h + 4.16, z + depth * 0.5)
  if (!t.inTunnel(s) && (id === 1 || id === 2 || id === 6 || lot.elevated))
    atrium(b, pt, yaw, w, depth, height - 4.16, seed)
  else tower(b, ...center, w, height, depth, yaw, col, seed, 2)
  if (t.inTunnel(s)) return
  if (lot.depot) transitBay(b, t, s, d)
  shop(b, pt, yaw, w, id, 0.21 + variation() * 0.58, seed)
  corner(b, pt, w, depth, id, d)
  if (lot.elevated || id === 6 || id === 2) corner(b, pt, w, depth, id, -d)
  if (lot.elevated) return
  const approach = yaw - d * Math.PI * 0.5
  const station = s > 36 && s < 95
  const afterTrain = t.delta(0.425 * t.length, s)
  const businessDistrict = afterTrain > 0 && afterTrain < 119
  if (id === 6 && !station) bookBlade(b, pt, approach, -d * (w / 2 - 1.09))
  else if ((station && id === 2) || (businessDistrict && id === 0) || (id !== 6 && variation() > 0.52))
    projectingSign(b, pt, approach, d * (w / 2 - 0.98), id, businessDistrict ? 5.48 : 6.02 + variation() * 3.67)

  if (businessDistrict) return
  if (station && id === 2) {
    for (const h of [6.61, 21.53]) b.beam(pt(0.55, h, -0.1), pt(0.55, h, 1.51), 0.46, 0.36, steel)
    billboard(b, ...pt(0.55, 14.21, 1.78), 8.26, 16.52, yaw - d * 0.29, streetArt.flash, 1.14)
  } else if ((station && id === 6) || (id !== 6 && variation() > 0.69)) {
    const flank = !station && variation() < 0.31
    const size = Math.min((height - 13) * 0.42, (flank ? depth : w) * 0.59, 10.4)
    const loc = (h: number, z: number) => (flank ? pt(d * (w / 2 + z), h, -depth / 2) : pt(-d * w * 0.087, h, z))
    const y = 6.88 + size
    for (const end of [-1, 1]) {
      const h = y + end * (size - 0.44)
      b.beam(loc(h, -0.05), loc(h, 0.57), 0.48, 0.39, steel)
    }
    billboard(b, ...loc(y, 0.79), size, size * 2, flank ? approach : yaw, ad, 0.86)
  }
}
