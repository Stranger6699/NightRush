import { icePatches, rockfalls, summitSlide, type HazardWarning } from '../game/auroraDanger'
import { TAU } from '../game/math'
import type { Track } from '../game/track'
import { Batch, type Surface } from './mesh'
import { lampStride } from './roadSurface'
import { place } from './trackside'

const ink = 0x101323
const steel = 0x445267
const colors = { ice: 0x99efff, rock: 0xffb43f, avalanche: 0xff634a }
// The left-hand billboards at 3557 and 4104 m cross the normal sightline
// in these bends. Put the rock warning first and align both ice boards.
const lead = new Map([
  [3652, 112],
  [4210, 94],
])

export function warningSites(track: Track) {
  const signs: { kind: HazardWarning['kind']; s: number; side: number }[] = []
  const spacing = lampStride * track.step
  const placeSign = (kind: HazardWarning['kind'], at: number, side: number) => {
    // Leave room beyond each tunnel's stone apron and clear the lamp poles.
    let s = at - (lead.get(at) ?? 100)
    for (const [, end] of track.course.tunnels) {
      if (at > end * track.length) s = Math.max(s, end * track.length + 13)
    }
    const shift = side < 0 ? 0.5 : 0
    const pole = spacing * (Math.round(s / spacing - shift) + shift)
    if (Math.abs(s - pole) < 6) s = pole + (s < pole ? -7 : 7)
    signs.push({ kind, s, side })
  }
  for (const { start, side } of icePatches) {
    if (side <= 0) placeSign('ice', start, -1)
    if (side >= 0) placeSign('ice', start, 1)
  }
  for (const { s, side } of rockfalls) placeSign('rock', s, side)
  placeSign('avalanche', summitSlide.start, summitSlide.side)
  return signs
}

// One small batch for the whole route. Raised pictograms stay readable on
// both language settings and use the same side as the approaching hazard.
export function warningBoards(track: Track) {
  const b = new Batch()
  for (const { kind, side, s } of warningSites(track)) {
    const p = track.at(s, side * (track.half + 1.82))
    p.yaw += side * 0.36
    p.rx = Math.cos(p.yaw)
    p.rz = Math.sin(p.yaw)
    const pt = (x: number, h: number, z = 0.092) => place(p, x, h + 2.69, z)
    const accent: Surface = [colors[kind], 1]
    b.box(...pt(0, -1.29, -0.16), 0.17, 3.87, 0.17, steel, p.yaw)
    b.box(...pt(0, -2.72, -0.16), 0.52, 0.28, 0.54, steel, p.yaw)
    const deck = track.at(s, side * (track.half + 0.49))
    b.beam([deck.x, deck.y - 0.19, deck.z], pt(0, -2.88, -0.16), 0.36, 0.21, steel)
    b.box(...pt(0, -0.49, -0.11), 1.92, 0.15, 0.16, steel, p.yaw)
    for (const [k, z, surface] of [
      [1, 0, ink],
      [0.95, 0.028, accent],
      [0.85, 0.052, ink],
      [0.74, 0.073, accent],
    ] as const)
      b.tri(pt(-1.44 * k, -0.83 * k, z), pt(1.44 * k, -0.83 * k, z), pt(0, 1.66 * k, z), surface)

    const line = (a: number, d: number, x: number, y: number, width: number) => {
      const w = (0.5 * width) / Math.hypot(x - a, y - d)
      const u = (d - y) * w
      const v = (x - a) * w
      b.quad(pt(a + u, d + v), pt(a - u, d - v), pt(x - u, y - v), pt(x + u, y + v), ink)
    }
    if (kind === 'ice') {
      for (let i = 0; i < 6; i++) {
        const a = (i * TAU) / 6
        const x = Math.sin(a)
        const y = Math.cos(a)
        line(0, 0.09, x * 0.56, y * 0.56 + 0.09, 0.091)
        for (const d of [-1, 1])
          line(0.29 * x, 0.29 * y + 0.09, 0.44 * x + y * d * 0.16, 0.44 * y + 0.09 - x * d * 0.16, 0.07)
      }
    } else if (kind === 'rock') {
      const x = side
      b.quad(pt(0, 0.72), pt(x * 0.69, -0.48), pt(-0.2 * x, -0.48), pt(0.13 * x, 0.11), ink)
      for (const [u, h, size] of [
        [-0.13, 0.28, 0.096],
        [-0.34, -0.018, 0.126],
        [-0.54, -0.34, 0.146],
      ])
        b.quad(
          pt(x * u, h + size),
          pt(x * (u + size), h),
          pt(x * (u - 0.052), h - size),
          pt(x * (u - size), h),
          ink
        )
    } else {
      b.tri(pt(-0.71, -0.49), pt(-0.17, 0.45), pt(0.21, -0.49), ink)
      for (const [x, h, r] of [
        [0.08, 0.32, 0.13],
        [0.23, 0.03, 0.19],
        [0.42, -0.29, 0.21],
      ])
        b.tube(pt(x, h, 0.08), pt(x, h, 0.11), r, ink, 8)
    }
  }
  return b
}
