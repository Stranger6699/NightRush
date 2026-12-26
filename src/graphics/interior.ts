import { smooth, TAU } from '../game/math'
import { profiles } from '../showroom/models/chassis'
import type { Batch, Surface } from './mesh'

// Shared across the front and rear halves of the same cabin.
export const accent = [0x2adfff, 0xff4928, 0xffb342, 0x40f9bf, 0xff8341, 0xc396ff, 0x5be9e3, 0xe0ff08, 0xec68ef]
export const headliner = [0x282a37, 0x211e26, 0x402d32, 0x1e302e, 0x352b2a, 0x231f35]
export const black = 0x0d0e17,
  hide = 0x242634
export const steel: Surface = [0x8994ac, 1],
  carbon: Surface = [0x282d3b, 2]
export const light = (color: number, power = 1): Surface => [color, 3, power]

// Material IDs within each assembly, shared with cockpit.frag.
export const finish = {
  cluster: 16,
  badge: 17,
  cavity: 28,
  rubber: 29,
  suede: 30,
  glass: 31,
  // Leather in group 11 has panel-space UVs in metres for diamond stitching.
  quilt: 11 * 32 + 15,
  grille: 12 * 32 + 1,
  webbing: 12 * 32 + 30,
} as const

// The low five bits select the surface finish. Higher bits distinguish
// moving assemblies and panels with a dedicated material projection.
export const windowFrame = 32,
  consoleFrame = 64,
  leftMirror = 96,
  rearMirror = 128,
  pillars = 160,
  wipers = 192,
  navigationFrame = 256,
  pedals = 288,
  embroideredCap = 13 * 32,
  panelWrap = 14 * 32,
  brakeLevers = 15 * 32

// Metres from the driver's nominal eye, plus the lens's vertical angle.
// The seat moves the observer only. All fittings stay bolted to the car.
export const cockpitSeats = [
  { y: 0.012, z: 0.017, fov: 67 },
  { y: 0, z: 0, fov: 65 },
  { y: -0.017, z: -0.026, fov: 62 },
] as const

// The touring cars have deep round rims, the coupes flatter ones. Account
// for that drop at the principal point, keeping the eye and glass fixed.
export function cockpitOffset(model: number, seat: number) {
  if (seat === 2) return model === 1 ? 0.084 : 0.111
  if (model === 2 || model === 4 || model === 6) return seat === 1 ? 0.18 : 0.152
  if (model === 3) return seat === 1 ? 0.157 : 0.145
  return model === 0 ? 0.135 : 0.12
}

// Lean into the space between the front buckets and turn over the right
// shoulder. Sit up to see over the engine covers, duck beneath the
// shorter headers. Fore/aft travel accounts for turning the head.
export const shoulderCheck = {
  x: 0.18,
  y: [-0.022, 0.022, -0.028, -0.019, -0.026, 0.018, 0.029, 0.038, 0.02],
  z: 0.11,
  yaw: -Math.PI + 0.13,
}

// The mid-engine cars have thin lining above the helmet wells, behind the folded
// visors. Blend back into the padded rails along the outside of the roof.
export function headlinerDepth(model: number, t: number, q: number) {
  if (model !== 1 && model !== 5) return 0.027
  const header = profiles[model].roof[1]
  return 0.027 - 0.016 * smooth(header + 0.21, header + 0.35, t) * smooth(0.9, 0.69, Math.abs(q))
}

// Preserve a minimum horizontal field. Wider windows see more of the
// doors, narrower ones see more roof and footwell.
export function cockpitZoom(aspect: number) {
  return Math.min(1, aspect / (5 / 3))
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
