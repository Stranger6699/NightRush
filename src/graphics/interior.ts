import { TAU } from '../game/math'
import type { Batch, Surface, V } from './mesh'

export const accent = [0x2adfff, 0xff4928, 0xffb342]
export const black = 0x0d0e17,
  hide = 0x242634
export const steel: Surface = [0x8994ac, 1],
  carbon: Surface = [0x282d3b, 2]
export const light = (color: number, power = 1): Surface => [color, 3, power]

// Each group of 32 surface kinds shares a projection (see cockpit.vert).
// Zero is the physical steering column, in metres about the driver's eye.
export const windowFrame = 32,
  consoleFrame = 64,
  leftMirror = 96,
  rearMirror = 128,
  pillars = 160,
  wipers = 192,
  navigationFrame = 256
export function projected(x: number, y: number, d: number): V {
  return [(x - 0.5) * 1.23 * (16 / 9) * d, (0.34 - y) * 1.23 * d, -d]
}

// A panel facing the driver. Text and control markings come from the same atlas.
export function face(
  b: Batch,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  s: Surface,
  uv?: [number, number, number, number]
) {
  const l = x - w * 0.5,
    r = x + w * 0.5,
    t = y + h * 0.5,
    f = y - h * 0.5
  b.quad([l, f, z], [r, f, z], [r, t, z], [l, t, z], s, uv)
}

// Rounded bezel or padded control with a rolled edge. The last ring closes
// the face, preserving a flat front and a highlight only around its perimeter.
export function bezel(
  b: Batch,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  depth: number,
  s: Surface,
  round = 0.32
) {
  const curve = (v: number) => Math.sign(v) * Math.abs(v) ** round
  b.grid(
    32,
    6,
    (u, v) => {
      const arc = Math.min(1, v * 1.2) * Math.PI * 0.5
      const inset = (1 - Math.cos(arc)) * Math.min(depth, h * 0.16)
      const k = Math.max(0.0001, Math.min(1, (1 - v) * 6))
      return [
        x + k * (w * 0.5 - inset) * curve(Math.cos(u * TAU)),
        y + k * (h * 0.5 - inset) * curve(Math.sin(u * TAU)),
        z - depth * (1 - Math.sin(arc)),
      ]
    },
    s
  )
}
