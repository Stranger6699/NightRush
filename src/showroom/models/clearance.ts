import type { BufferGeometry } from 'three'
import { clamp } from '../../game/math'
import type { Shell } from './carShell'

// Ground clearance relative to the shell's construction plane, in
// metres. Columns are sill, splitter, nose above the grille and diffuser.
// The GT and RS keep their tall aprons. The three wedges sit much lower.
const rake = [
  [0.024, 0.034, 0.019, 0.039],
  [0.014, 0.019, 0.022, 0.045],
  [0.033, 0.046, 0.029, 0.054],
  [0.035, 0.046, 0.034, 0.046],
  [0.023, 0.033, 0.026, 0.039],
  [0.011, 0.016, 0.022, 0.047],
  [0.029, 0.037, 0.017, 0.047],
  [0.011, 0.019, 0.015, 0.049],
] as const

// Set the rake in section, using the same stations for the two shells,
// liners, lamps, splitters and their fasteners. The fade above the lights
// leaves the arch crowns and the glasshouse at their original hard points.
export function groundProfile(s: Shell) {
  const [sill, lip, brow, tail] = rake[s.m]
  const { frontAxle, rearAxle, length } = s.p
  const ease = (v: number) => v * v * (3 - 2 * v)
  const slope = (v: number) => 6 * v * (1 - v)
  const start = 0.236
  const F = 1 / (length + frontAxle - start)
  const R = 1 / (length - rearAxle - start)
  const bottom = 1 / (0.509 - 0.159)
  const bonnet = 1 / (0.941 - 0.543)
  // Place the full cross-section of a low tailpipe on one datum.
  // The mid-engine exhausts exit above the rising diffuser instead.
  const high = s.m === 1 || s.m === 5 || s.m === 7
  const returnStart = high ? 0.129 : 0.318
  const returnRate = 1 / ((high ? 0.348 : 0.584) - returnStart)

  function section(z: number, y: number) {
    const front = clamp((frontAxle - z - start) * F)
    const rear = clamp((z - rearAxle - start) * R)
    const lower = clamp((y - 0.159) * bottom)
    const upper = clamp((y - 0.543) * bonnet)
    const f = ease(front),
      r = ease(rear),
      v = ease(lower),
      h = 1 - ease(upper)
    const exit = clamp((y - returnStart) * returnRate)
    const end = 1 - ease(exit)
    const undertray = (1 - r) * sill + f * (lip - sill)
    const rise = undertray * (1 - v) + f * brow * v * h + r * tail * end
    // Inverse transpose for the change of datum (x,y+rise,z). No
    // smoothing across the edges of a grille, brake duct or seam.
    const dy =
      1 +
      (f * brow * h - undertray) * slope(lower) * bottom -
      f * brow * v * slope(upper) * bonnet -
      r * tail * slope(exit) * returnRate
    const dz =
      (tail * end - sill * (1 - v)) * slope(rear) * R - slope(front) * F * ((lip - sill) * (1 - v) + brow * v * h)
    return { height: y + rise, dy, dz }
  }
  function form(g: BufferGeometry) {
    const { position, normal } = g.attributes
    for (let i = 0; i < position.count; i++) {
      const y = position.getY(i)
      if (y >= 0.941) continue
      const station = section(position.getZ(i), y)
      if (station.height === y) continue
      position.setY(i, station.height)
      const nx = normal.getX(i) * station.dy,
        ny = normal.getY(i),
        nz = normal.getZ(i) * station.dy - ny * station.dz
      const length = Math.sqrt(nx * nx + ny * ny + nz * nz)
      normal.setXYZ(i, nx / length, ny / length, nz / length)
    }
    return g
  }
  return { section, form }
}
