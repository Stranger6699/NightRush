import { randomSource } from '../game/math'
import type { Track } from '../game/track'
import { billboard, dark, neon, offset, panel, steel, tower, wall } from './architecture'
import { fromHex, type Batch, type Surface, type V } from './mesh'
import { signalUV, vertical } from './signs'
import { shopUV } from './storeAtlas'
import { serviceLot, streetLot } from './streetLots'

type Point = (x: number, h: number, z: number) => V
const trim: Surface = [0x68758b, 15]
const brushed: Surface = [0x373e54, 15]

export function shop(b: Batch, pt: Point, yaw: number, w: number, id: number, entry: number) {
  const accent = fromHex(vertical[id][2])
  const warm = id === 1 || id === 3 || id === 7
  const lamp = warm ? 0xffd398 : 0xc0efff
  const box = (x: number, y: number, z: number, width: number, h: number, depth: number, surface: Surface) =>
    b.box(...pt(x, y, z), width, h, depth, surface, yaw)
  const face = (x: number, y: number, z: number, width: number, h: number, s: Surface) =>
    panel(b, ...pt(x, y, z), width, h, yaw, s)
  const radius = w / 2
  const bays = Math.max(3, Math.round(w / 3.9))
  const span = (w - 0.8) / bays
  const xAt = (i: number) => (i - bays / 2) * span
  const door = Math.min(bays - 1, Math.floor(bays * entry))
  const x = xAt(door + 0.5)

  // Keep the shelves on the rear wall. A moving camera sees the reveal,
  // door frames, handles and canopy at their actual depths.
  box(0, 0.02, 0.74, w + 0.12, 0.16, 2.08, steel)
  box(0, 4.33, 0.56, w, 1.71, 1.55, dark)
  panel(b, ...pt(0, 1.81, 0.38), w - 0.42, 3.42, yaw, [0xffffff, 12], shopUV(id))
  for (const side of [-1, 1]) {
    box(side * (radius - 0.22), 1.76, 0.65, 0.49, 3.56, 1.43, warm ? 0x5e4340 : wall)
    face(side * (radius - 0.22), 1.88, 1.38, 0.065, 2.82, neon(lamp, 0.91))
  }
  for (let i = 1; i < bays; i++) box(xAt(i), 1.79, 1.06, 0.123, 3.41, 0.25, brushed)
  for (let i = 0; i < bays; i++) {
    if (i === door) continue
    const x = xAt(i + 0.5)
    if (id === 4 && i % 2 === 0) {
      face(x, 1.78, 1.04, span, 3.39, [0x56607a, 6])
      face(x, 1.55, 1.07, span, 0.22, [0xefb949, 8])
    } else {
      face(x, 2.99, 1.12, span, 0.083, brushed)
      face(x, 0.31, 1.12, span, 0.43, wall)
    }
  }
  box(x, 2.78, 1.13, span, 0.29, 0.27, brushed)
  face(x, 2.82, 1.28, span * 0.68, 0.051, neon(lamp, 1.35))
  box(x, 1.36, 1.1, 0.093, 2.56, 0.13, brushed)
  for (const side of [-1, 1]) {
    box(x + side * 0.21, 1.34, 1.26, 0.051, 0.72, 0.093, trim)
    face(x + side * span * 0.25, 1.51, 1.12, span * 0.42, 0.089, neon(lamp, 0.63))
  }

  // Size signs from their artwork rather than stretching one across a block.
  const signW = 7.36
  panel(b, ...pt(0, 4.32, 1.38), signW, 1.38, yaw, [0xffffff, 13, 1.05], shopUV(id, true))
  for (const side of [-1, 1]) {
    const wing = (w - signW) / 2 - 0.56
    const x = side * (signW / 2 + wing / 2 + 0.24)
    face(x, 4.32, 1.38, wing, 1.19, [0x48526b, 6])
    face(x, 4.32, 1.4, wing * 0.92, 0.08, neon(accent, 1.2))
  }
  box(0, 5.22, 1.04, w + 0.23, 0.21, 2.19, brushed)
  face(0, 5.22, 2.16, w, 0.084, neon(accent, 1.38))
  if (warm && id !== 1) {
    const cloth = id === 3 ? 0xab3540 : 0x286655
    for (let i = 0; i < bays; i++) {
      const l = xAt(i),
        r = xAt(i + 1)
      b.quad(pt(l, 3.07, 2.26), pt(r, 3.07, 2.26), pt(r, 3.55, 1.28), pt(l, 3.55, 1.28), cloth)
      face((l + r) / 2, 2.92, 2.26, span - 0.035, 0.31, cloth)
      face((l + r) / 2, 2.83, 2.28, span - 0.07, 0.04, neon(lamp, 0.87))
    }
  } else {
    box(x, 3.45, 1.77, span + 0.74, 0.24, 1.57, brushed)
    face(x, 3.47, 2.57, span + 0.54, 0.082, neon(lamp, 1.33))
  }
}

function projectingSign(b: Batch, pt: Point, yaw: number, x: number, id: number, h: number) {
  const w = h / 4
  const low = 6.61
  const center = pt(x, low + h / 2, 1.92)
  for (const y of [low - 0.22, low + h + 0.22]) b.beam(pt(x, y, -0.05), pt(x, y, 2 + w / 2), 0.23, 0.21, steel)
  billboard(b, ...center, w, h, yaw, id, 1.16)
  const back = offset(...center, yaw, 0, 0, -0.34)
  panel(b, ...back, w, h, yaw + Math.PI, [0xffffff, 4], signalUV(id))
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
  const colors = [0x26364c, 0x292743, 0x20213a, 0x33374a, 0x252d44]
  const col = colors[Math.floor(variation() * colors.length)]
  tower(b, ...center, w, height, depth, yaw, col, seed, 2)
  if (t.inTunnel(s)) return
  const pt: Point = (x, h, z) => offset(...center, yaw, x, h + 4.16, z + depth * 0.5)
  shop(b, pt, yaw, w, id, 0.21 + variation() * 0.58)
  if (lot.elevated) return
  const approach = yaw - d * Math.PI * 0.5
  if (variation() > 0.23) projectingSign(b, pt, approach, d * (w / 2 - 1.16), id, 7.09 + variation() * 3.33)

  if (variation() > 0.27) {
    const flank = variation() < 0.31
    const size = Math.min((height - 13) * 0.42, (flank ? depth : w) * 0.59, 10.4)
    const loc = (h: number, z: number) => (flank ? pt(d * (w / 2 + z), h, -depth / 2) : pt(-d * w * 0.087, h, z))
    const y = 6.88 + size
    for (const end of [-1, 1]) {
      const h = y + end * (size - 0.44)
      b.beam(loc(h, -0.05), loc(h, 0.57), 0.48, 0.39, steel)
    }
    billboard(b, ...loc(y, 0.79), size, size * 2, flank ? approach : yaw, ad, 1.02)
  }
}
