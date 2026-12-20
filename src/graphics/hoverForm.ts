import { mix, TAU } from '../game/math'
import { curve } from './carShell'
import { add, cross, mul, sub, unit, type Batch, type Surface, type V } from './mesh'

// Frames of a longitudinal mould in metres. The four rails move
// independently so a pod can sweep outwards and taper at the same time.
type Frame = [z: number, x: number, y: number, halfWidth: number, halfHeight: number]

export function fairing(b: Batch, material: Surface, frames: Frame[], flat = 0.34, sides = 24) {
  const rail = (i: number) =>
    curve(
      ...frames.map((f, j): [number, number, number] => {
        const prev = frames[j - 1],
          next = frames[j + 1]
        const slope = (g: Frame) => (f[i] - g[i]) / (f[0] - g[0])
        if (!prev || !next) return [f[0], f[i], slope(prev ?? next)]
        const before = slope(prev),
          after = slope(next)
        // A horizontal tangent at each extremum keeps the profile inside its
        // end frames, including the very narrow return at the tip of a wing.
        return [f[0], f[i], before * after <= 0 ? 0 : (2 * before * after) / (before + after)]
      })
    )
  const x = rail(1),
    y = rail(2),
    width = rail(3),
    height = rail(4)
  const start = frames[0][0],
    end = frames[frames.length - 1][0]
  // The rounded section has a continuous normal at every angle. Zero
  // points up, so cheek vents and sill strakes use the same local frame.
  const point = (z: number, a: number, lift = 0): V => {
    const s = Math.sin(a),
      c = Math.cos(a)
    return [
      x(z) + s * ((1 + flat * c * c) * width(z) + lift),
      y(z) + c * ((1 + flat * s * s) * height(z) + lift),
      z,
    ]
  }
  b.grid(sides, (frames.length - 1) * 4, (u, v) => point(mix(start, end, v), TAU * u), material)
  for (const z of [start, end]) {
    const center: V = [x(z), y(z), z]
    for (let i = 0; i < sides; i++)
      b.tri(center, point(z, (i * TAU) / sides), point(z, ((i + 1) * TAU) / sides), material)
  }
  return point
}

// The two circular axes are perpendicular to the bone. Rounded shoulders
// overlap the neighbouring joint and leave no open sleeve or hard bevel.
export function sleeve(
  b: Batch,
  start: V,
  end: V,
  from: number,
  to: number,
  material: Surface,
  depth = 1,
  steps = 16
) {
  const length = sub(end, start)
  const axis = unit(length)
  const right = unit(cross(Math.abs(axis[1]) > 0.96 ? [0, 0, 1] : [0, 1, 0], axis))
  const up = mul(cross(axis, right), depth)
  const point = (u: number, t: number, lift = 0): V => {
    const a = u * TAU
    const edge = Math.max(0, Math.abs(2 * t - 1) - 0.64) / 0.36
    const r = mix(from, to, t) * Math.sqrt(1 - 0.994 * edge * edge) + lift
    return add(add(start, mul(length, t)), add(mul(right, r * Math.cos(a)), mul(up, r * Math.sin(a))))
  }
  b.grid(steps, steps >= 14 ? 10 : steps >= 10 ? 8 : 6, point, material)
  for (const t of [0, 1]) {
    const c = t ? end : start
    for (let i = 0; i < steps; i++) b.tri(c, point(i / steps, t), point((i + 1) / steps, t), material)
  }
  return point
}
