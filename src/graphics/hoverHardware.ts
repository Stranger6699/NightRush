import { mix, TAU } from '../game/math'
import { add, cross, mul, sub, unit, type Batch, type Surface, type V } from './mesh'
import { finish } from './interior'

export const satin: Surface = [0xb4b3b3, 1]
export const graphite: Surface = [0x44454c, 1]
export const seal: Surface = [0x171920, finish.rubber]
export const recess: Surface = [0x0e1017, finish.cavity]

// Handlebar-local coordinates. The lever and the rider's two leading
// fingers are articulated together about the same vertical pin.
export const brakePin: V = [0.221, 0.062, -0.059]
export const brakeSpan = 0.195
export function brakeArm(t: number): V {
  const bend = Math.sin(Math.PI * t)
  return [
    brakePin[0] + brakeSpan * t,
    brakePin[1] + 0.019 * t - 0.01 * bend * (1 - t),
    brakePin[2] + 0.072 * t - 0.024 * bend,
  ]
}

type Mount = (x: number, y: number, lift: number) => V

// Cut a rounded rectangle on a local mounting plane. Each quadrant has
// three arc segments followed by the straight between adjacent corners.
export function rim(b: Batch, at: Mount, width: number, height: number, radius: number, steps = 16) {
  function point(u: number, inset: number, z: number) {
    const q = Math.floor(4 * u)
    const t = 4 * u - q
    const a = (q + Math.min(1, t / 0.75)) * Math.PI * 0.5
    const s = 1 - 8 * Math.max(0, t - 0.75)
    const x = (width * 0.5 - radius) * (q % 4 === 0 || q % 4 === 3 ? 1 : -1) * (q % 2 ? 1 : s)
    const y = (height * 0.5 - radius) * (q % 4 < 2 ? 1 : -1) * (q % 2 ? s : 1)
    const r = Math.max(0.00025, radius - inset)
    return at(x + r * Math.cos(a), y + r * Math.sin(a), z)
  }
  function band(i: number, z: number, j: number, h: number, material: Surface) {
    b.grid(steps, 1, (u, v) => point(u, mix(i, j, v), mix(z, h, v)), material)
  }
  function lid(i: number, z: number, material: Surface) {
    const center = at(0, 0, z)
    for (let k = 0; k < steps; k++) b.tri(center, point(k / steps, i, z), point((k + 1) / steps, i, z), material)
  }
  return { band, lid }
}

// Lathe a coaxial stack. Keep a hard break between the machined faces,
// smooth the circumference and omit hidden caps between mating parts.
export function spindle(b: Batch, origin: V, direction: V, steps = 16) {
  const axis = unit(direction)
  const x = unit(cross(axis, Math.abs(axis[2]) > 0.95 ? [0, 1, 0] : [0, 0, 1]))
  const y = cross(axis, x)
  const center = (d: number) => add(origin, mul(axis, d))
  const point = (u: number, r: number, d: number) =>
    add(center(d), add(mul(x, r * Math.cos(TAU * u)), mul(y, r * Math.sin(TAU * u))))
  function band(r: number, d: number, s: number, e: number, material: Surface) {
    b.grid(steps, 1, (u, v) => point(u, mix(r, s, v), mix(d, e, v)), material)
  }
  function lid(r: number, d: number, material: Surface) {
    const c = center(d)
    for (let i = 0; i < steps; i++) b.tri(c, point(i / steps, r, d), point((i + 1) / steps, r, d), material)
  }
  return { center, point, band, lid }
}

export function socket(b: Batch, at: V, axis: V, r: number) {
  const pin = spindle(b, at, axis, 12)
  pin.band(r * 1.25, -r * 0.27, r, r * 0.06, seal)
  pin.band(r, r * 0.06, r * 0.81, r * 0.35, satin)
  pin.band(r * 0.81, r * 0.35, r * 0.38, r * 0.35, graphite)
  pin.band(r * 0.38, r * 0.35, r * 0.31, r * 0.11, seal)
  pin.lid(r * 0.31, r * 0.11, recess)
}

// A section perpendicular to the tangent keeps a hose round in its bend.
export function hose(b: Batch, line: (t: number) => V, radius: number, material: Surface) {
  const surface = (u: number, t: number, r = radius) => {
    const tangent = unit(sub(line(t + 0.001), line(t - 0.001)))
    const side = unit(cross(tangent, [0, 0, 1]))
    return add(line(t), add(mul(side, r * Math.cos(u * TAU)), mul(cross(tangent, side), r * Math.sin(u * TAU))))
  }
  b.grid(8, 16, surface, material)
  return surface
}
