import { mix, TAU } from '../../game/math'
import { add, mul, sub, unit, cross, type Batch, type Surface, type V } from '../../graphics/mesh'
import { VehicleBatch } from '../../graphics/vehicleBatch'
import { windscreen, wiperBlades } from '../../graphics/windscreen'
import { rearMirrorMount, type canopy } from './carCabin'
import { alloy, carbon, darkMetal, rubber, type Shell } from './carShell'

type Canopy = ReturnType<typeof canopy>

// Work in metres along the screen rather than stretching a rectangular
// blade across the tapered window UVs. The two spindle centres and parked
// angles come from the same jig as the driver's moving wipers.
function parkedWipers(b: Batch, model: number, shape: Canopy) {
  const { point, glass, spindles, run, rise } = windscreen(model, shape)
  const normal = unit([0, run, -rise])
  const finish: Surface = model === 6 ? darkMetal : [0x343941, 3]
  const spring: Surface = model === 6 ? darkMetal : [0x23272d, 3]
  for (const pivot of spindles) {
    const c = Math.cos(pivot.z),
      s = Math.sin(pivot.z)
    const at = (r: number, h: number, lift: number) => {
      const p = point(pivot.x - c * r + s * h, pivot.y + s * r + c * h).position
      return add(p, mul(normal, lift))
    }
    const spindle = (d: number) => at(0, 0, d)
    b.tube(spindle(-0.006), spindle(0.007), 0.022, rubber, 24, 0.02)
    b.tube(spindle(0.007), spindle(0.021), 0.017, finish, 24, 0.015)
    b.tube(spindle(0.021), spindle(0.023), 0.012, rubber, 18)
    b.tube(spindle(0.023), spindle(0.025), 0.007, darkMetal, 6)

    // Sweep closed sections over the bowed pane, including the two end
    // returns. A narrow wiping edge touches the glass below the steel spine.
    type Section = (u: number, width: number, height: number) => V
    const sweep = (steps: number, axis: Section, profile: [number, number][], material: Surface) => {
      for (let i = 0; i < profile.length; i++) {
        const [x, y] = profile[i],
          [a, h] = profile[(i + 1) % profile.length]
        const edge = (u: number, v: number) => axis(u, mix(x, a, v), mix(y, h, v))
        b.grid(steps, 1, edge, material)
        for (const end of [0, 1]) b.tri(edge(end, 0), edge(end, 1), axis(end, 0, 0), material)
      }
    }
    const blade = (u: number) => mix(glass.w, pivot.w, u)
    sweep(
      20,
      (u, w, h) => at(blade(u), glass.z + w, 0.0045 + h),
      [
        [-0.0009, -0.0048],
        [0.0009, -0.0048],
        [0.0055, 0.0015],
        [0.0055, 0.0035],
        [-0.0055, 0.0035],
        [-0.0055, 0.0015],
      ],
      rubber
    )
    const bevel: [number, number][] = [
      [-1, -1],
      [1, -1],
      [1, 0.37],
      [0.71, 1],
      [-0.71, 1],
      [-1, 0.37],
    ]
    sweep(20, (u, w, h) => at(blade(u), glass.z + 0.0067 * w, 0.01 + 0.0024 * h), bevel, spring)
    const hinge = blade(0.53)
    sweep(3, (u, w, h) => at(hinge + 0.047 * (u - 0.5), glass.z + 0.009 * w, 0.015 + 0.0061 * h), bevel, rubber)
    sweep(
      12,
      (u, w, h) =>
        at(
          hinge * u,
          glass.z * u * u + mix(0.011, 0.0067, u) * w,
          0.015 + 0.005 * u + 0.004 * Math.sin(Math.PI * u) + mix(0.005, 0.003, u) * h
        ),
      bevel,
      finish
    )
    const pin = (w: number) => at(hinge, glass.z + w, 0.017)
    b.tube(pin(-0.01), pin(0.01), 0.0039, darkMetal, 10)
  }
}

function rearViewMirror(b: Batch, model: number, shape: Canopy) {
  const { mount, t, q } = rearMirrorMount(shape, model)
  const { pane, front } = shape
  // A bonded oval foot follows the inside of the windscreen. On the
  // short wedge canopies it moves forward to clear the upper seal.
  const center = Math.min(t, front.end - 0.024)
  const foot = (u: number, r: number, h: number) =>
    pane(center + 0.021 * r * Math.cos(TAU * u), q + 0.025 * r * Math.sin(TAU * u), h)
  b.grid(16, 1, (u, v) => foot(u, 1 - 0.135 * v, -0.0002 - 0.006 * v), rubber)
  b.grid(16, 1, (u, v) => foot(u, 0.865 - 0.584 * v, -0.0062 - 0.007 * v), darkMetal)
  // Both faces of the pad are visible through the glass at shallow angles.
  for (let i = 0; i < 32; i++) {
    const u = i / 32,
      v = (i + 1) / 32
    b.tri(foot(u, 1, -0.0002), foot(v, 1, -0.0002), foot(0, 0, -0.0002), rubber)
    b.tri(foot(v, 0.281, -0.0132), foot(u, 0.281, -0.0132), foot(0, 0, -0.0132), darkMetal)
  }
  const anchor = foot(0, 0, -0.01)

  // Allow for the driver's viewing angle when measuring the two outer
  // corners. Even the high edge of the housing must stay behind the pane.
  let drop = 0
  for (const x of [-0.112, 0, 0.112])
    for (const depth of [-0.014, 0.017]) {
      const p = mount.point(x, 0.032, depth)
      let a = t,
        h = q
      for (let i = 0; i < 4; i++) {
        const v = pane(a, h)
        a += p[2] - v[2]
        h += (p[0] - v[0]) / 0.645
      }
      drop = Math.max(drop, p[1] + 0.014 - pane(a, h)[1])
    }
  const local = (x: number, y: number, d: number) => add(mount.point(x, y, d), [0, -drop, 0])
  const joint = local(0, 0.011, -0.014)
  const axis = unit(sub(anchor, joint))
  const upper = unit(cross(axis, [1, 0, 0]))
  const side = cross(upper, axis)
  b.tube(anchor, joint, 0.0085, darkMetal, 16, 0.0064)
  b.tube(add(joint, mul(side, -0.012)), add(joint, mul(side, 0.012)), 0.011, rubber, 18)
  for (const d of [-1, 1])
    b.tube(add(joint, mul(side, d * 0.012)), add(joint, mul(side, d * 0.013)), 0.005, darkMetal, 12)

  const edge = (u: number, r: number, depth?: number) => {
    const c = Math.cos(TAU * u),
      s = Math.sin(TAU * u)
    const k = r * (c ** 8 + s ** 8) ** (-1 / 8)
    const x = 0.112 * k * c,
      y = 0.031 * k * s
    return local(x, y, depth ?? mount.surface(x, y))
  }
  const trim = model === 6 ? alloy : darkMetal
  const cap = model === 7 ? carbon : rubber
  const contour = (from: number, z0: number, to: number, z1: number, mat: Surface) =>
    b.grid(36, 1, (u, v) => edge(u, mix(from, to, v), mix(z0, z1, v)), mat)
  contour(0.67, -0.017, 0.88, -0.013, cap)
  contour(0.88, -0.013, 0.976, -0.006, cap)
  contour(0.976, -0.006, 1, 0.005, cap)
  contour(1, 0.005, 1, 0.011, trim)
  contour(1, 0.011, 0.966, 0.017, trim)
  contour(0.966, 0.017, 0.912, 0.017, rubber)
  b.grid(
    36,
    1,
    (u, v) => {
      const p = edge(u, 0.912)
      return add(p, mul(sub(edge(u, 0.912, 0.017), p), v))
    },
    rubber
  )
  const silver: Surface = [0xbac3cb, 29]
  b.grid(36, 4, (u, v) => edge(u, 0.016 + 0.896 * v), silver)
  for (let i = 0; i < 72; i++) {
    b.tri(edge(i / 72, 0.67, -0.017), edge((i + 1) / 72, 0.67, -0.017), local(0, 0, -0.017), cap)
    b.tri(edge(i / 72, 0.016), edge((i + 1) / 72, 0.016), edge(0, 0), silver)
  }
  b.oriented(local(0, -0.033, 0), mul(mount.right, 0.022), mul(mount.up, 0.011), mul(mount.normal, 0.016), rubber)
}

export function windscreenTrim(b: Batch, s: Shell, shape: Canopy) {
  if (b instanceof VehicleBatch) wiperBlades(b, windscreen(s.m, shape))
  else parkedWipers(b, s.m, shape)
  rearViewMirror(b, s.m, shape)
}
