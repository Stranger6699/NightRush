import { isRoadster } from '../game/catalog'
import { clamp, mix, smooth } from '../game/math'
import { endSection, profiles, roll, sideSteps, sideTuck, sillHeight, span, topSteps } from './carProfile'
import type { Batch, Surface, V } from './mesh'

export const paint: Surface = [0xffffff, 1]
export const deckPaint = [0xffffff, 22] satisfies Surface
const flank: Surface = [0xffffff, 23]
export const carbon: Surface = [0x191c23, 4]
export const rubber: Surface = [0x14161d, 3]
export const alloy: Surface = [0xa1a5ad, 5]
export const darkMetal: Surface = [0x464c59, 5]
export const gap = 0x090911

// Cubic Hermite stations [distance, ordinate, tangent]. Horizontal tangents
// at the extrema keep the wheel haunches and roof from overshooting.
export function curve(...stations: [number, number, number][]) {
  return (z: number) => {
    let i = 1
    while (i < stations.length - 1 && z > stations[i][0]) i++
    const a = stations[i - 1],
      b = stations[i]
    const width = b[0] - a[0]
    const t = clamp((z - a[0]) / width)
    return mix(a[1], b[1], t * t * (3 - 2 * t)) + width * t * (1 - t) * mix(a[2], -b[2], t)
  }
}

// Heights along the spine and shoulder, half-widths in plan and the door
// cut in side elevation. Keep one set of stations per body, in metres.
const moulds = [
  {
    spine: [0.122, 0.785, 0.086, 0.838, 0.879, 0.922],
    shoulder: [0.243, 0.868, 0.851, 0.885, 0.962, -0.06],
    plan: [0.973, 0.912, 0.98],
    door: [-0.735, 0.433, -0.746, 0.483, 0.222],
    opening: 0.391,
    seam: 0.642,
    belt: 0,
    recess: 0.026,
  },
  {
    spine: [0.213, 0.722, 0.138, 0.769, 0.819, 0.861],
    shoulder: [0.34, 0.85, 0.799, 0.857, 0.966, -0.128],
    plan: [1.003, 0.916, 1.015],
    door: [-1.066, 0.129, -0.803, 0.036, 0.226],
    opening: 0.394,
    seam: 0.612,
    belt: -0.047,
    recess: 0.099,
  },
  {
    spine: [0.082, 0.812, 0.066, 0.853, 0.905, 0.934],
    shoulder: [0.196, 0.887, 0.877, 0.908, 0.971, -0.04],
    plan: [0.951, 0.896, 0.961],
    door: [-0.488, 0.6, -0.682, 0.645, 0.239],
    opening: 0.392,
    seam: 0.697,
    belt: 0.065,
    recess: 0.039,
  },
  {
    spine: [0.119, 0.85, 0.084, 0.891, 0.926, 0.955],
    shoulder: [0.208, 0.921, 0.901, 0.931, 0.989, -0.058],
    plan: [0.96, 0.893, 0.964],
    door: [-0.757, 0.414, -0.726, 0.45, 0.231],
    opening: 0.405,
    seam: 0.667,
    belt: 0.057,
    recess: 0.018,
  },
  {
    spine: [0.088, 0.822, 0.062, 0.867, 0.896, 0.918],
    shoulder: [0.201, 0.909, 0.889, 0.923, 1.015, -0.144],
    plan: [1.006, 0.93, 1.028],
    door: [-0.524, 0.657, -0.584, 0.613, 0.227],
    opening: 0.392,
    seam: 0.695,
    belt: 0.053,
    recess: 0.058,
  },
  {
    spine: [0.194, 0.718, 0.132, 0.768, 0.803, 0.846],
    shoulder: [0.391, 0.88, 0.787, 0.84, 0.987, -0.182],
    plan: [1.017, 0.899, 1.034],
    door: [-0.985, 0.164, -0.749, -0.014, 0.247],
    opening: 0.389,
    seam: 0.606,
    belt: -0.062,
    recess: 0.12,
  },
  {
    spine: [0.124, 0.767, 0.085, 0.793, 0.808, 0.839],
    shoulder: [0.322, 0.871, 0.805, 0.832, 0.922, -0.158],
    plan: [0.921, 0.841, 0.936],
    door: [-0.613, 0.536, -0.625, 0.512, 0.22],
    opening: 0.388,
    seam: 0.662,
    belt: -0.04,
    recess: 0.028,
  },
  {
    spine: [0.183, 0.702, 0.111, 0.762, 0.775, 0.819],
    shoulder: [0.351, 0.858, 0.774, 0.819, 0.972, -0.21],
    plan: [1.025, 0.928, 1.039],
    door: [-0.909, 0.137, -0.728, -0.007, 0.239],
    opening: 0.391,
    seam: 0.6,
    belt: -0.074,
    recess: 0.123,
  },
] as const

// Half-bonnet coordinates [transverse station, longitudinal distance].
// The same outline cuts the pressing and locates the rolled duct liner.
type Opening = (u: number, v: number) => [number, number]
const heatOutlets: Partial<Record<number, Opening>> = {
  0: (u, v) => [0.238 + 0.047 * v + (0.145 + 0.037 * v) * u, -1.786 + 0.289 * v + 0.034 * u],
  1: (u, v) => [0.218 + 0.055 * v + (0.116 + 0.072 * v) * u, -1.881 + 0.253 * v + 0.054 * u],
  5: (u, v) => [0.069 + 0.264 * u + 0.119 * v * (1 - 0.47 * u), -2.002 + 0.389 * v + 0.133 * u * u - 0.061 * u * v],
  7: (u, v) => [0.225 + 0.129 * u + 0.134 * v, -1.853 + 0.349 * v + 0.062 * u],
}

function heatOutlet(model: number): Opening | undefined {
  const shape = heatOutlets[model]
  if (!shape) return
  return (u, v) => {
    const x = 2 * u - 1,
      y = 2 * v - 1
    const bevel = (x * y) ** 8
    return shape(u - 0.045 * x * bevel, v - 0.019 * y * bevel)
  }
}

export function shell(m: number) {
  const p = profiles[m]
  const { frontAxle: f, rearAxle: r } = p
  const { z: start, flare } = endSection(m, -1),
    finish = endSection(m, 1).z
  const mould = moulds[m]
  const { spine, shoulder: rail, plan, opening } = mould
  const wedge = m === 1 || m === 5 || m === 7,
    classic = m === 2
  // Independent centre, shoulder and plan lines let the nose drop between
  // the front wheels and the rear quarters stand proud of the trunk.
  const middle = curve(
    [start, p.hood, spine[0]],
    [f, spine[1], spine[2]],
    [-0.69, spine[3], 0.033],
    [0.65, spine[4], 0.06],
    [r + 0.15, spine[5], 0.019],
    [finish, p.deck, classic ? 0.06 : 0.013]
  )
  const shoulder = curve(
    [start, p.brow, rail[0]],
    [f, rail[1], 0],
    [wedge ? -0.67 : -0.48, rail[2], 0],
    [0.49, rail[3], wedge ? 0.121 : 0.063],
    [r, rail[4], 0],
    [finish, p.deck, rail[5]]
  )
  const width = curve(
    [start, p.frontWidth, 0.129],
    [f, plan[0], 0],
    [wedge ? -0.35 : -0.1, plan[1], 0],
    [r, plan[2], 0],
    [finish, p.rearWidth, -0.104]
  )
  const seam = (z: number) => {
    if (z > 0) return mix(0.715, wedge ? 0.685 : 0.668, clamp((finish - z) / (finish - p.roof[3] + 0.168)))
    const t = clamp((z - start) / (p.roof[0] + (wedge ? 0.15 : 0.119) - start))
    return mix(p.shutLine, mould.seam, t * (1.18 - 0.18 * t))
  }
  const sideHeight = (z: number) => shoulder(z) - roll(1)
  const top = (z: number, u: number, lift = 0): V => {
    const x = span(Math.abs(u))
    const profile = mix(middle(z), shoulder(z), flare(x))
    // Each pressed ridge follows its bonnet cut, then softens into the cowl.
    const hood = smooth(start, start + (wedge ? 0.29 : 0.42), z) * smooth(p.roof[0] + 0.21, p.roof[0] - 0.13, z)
    const delta = x - span(seam(z)) - (wedge ? 0.046 : 0.027)
    const ridge = smooth(delta < 0 ? 0.169 : 0.143, 0.002, Math.abs(delta))
    const muscle =
      classic || m === 4
        ? (classic ? 0.061 : 0.03) * smooth(0.58, 0.28, x)
        : wedge
          ? (m === 7 ? -0.018 : m === 5 ? -0.011 : -0.014) * smooth(0.371, 0.025, x)
          : (m === 6 ? 0.031 : m === 3 ? 0.01 : 0.016) * (1 - x * x)
    const crown = muscle + (m === 6 ? 0.009 : wedge ? 0.013 : 0.016) * ridge
    return [Math.sign(u) * x * width(z), profile - roll(Math.abs(u)) + hood * crown + lift, z]
  }
  const side = (z: number, y: number, lift = 0): V => {
    const h = sideHeight(z)
    const v = clamp((y - sillHeight) / (h - sillHeight))
    const blend = smooth(start, start + 0.24, z) * smooth(finish, finish - 0.24, z)
    const belt = 0.706 + 0.039 * z + mould.belt
    const crease = 0.022 * smooth(belt - 0.125, belt, y) * smooth(belt + 0.071, belt, y)
    const scallop = mould.recess * smooth(-1.04, 0.46, z) * smooth(1.137, 0.51, z)
    const recess = scallop * smooth(0.204, 0.385, y) * smooth(belt + 0.042, belt - 0.14, y)
    const lower = 0.018 * smooth(0.099, 0, Math.abs(y - 0.255 - 0.023 * z))
    // The upper cheek grows out of the lamp surround and rolls back in
    // above the wheel arch. Keep both the sill and deck edges unchanged.
    const line = h - mix(0.109, 0.055, smooth(start, f, z))
    const cheek = (m === 6 ? 0.011 : wedge ? 0.014 : 0.017) * smooth(f + 0.22, start + 0.09, z)
    const fold = smooth(line - 0.166, line, y) * smooth(h, line, y)
    const base = width(z) - sideTuck(v) + blend * ((crease + lower - recess) * smooth(1, 0.84, v) + cheek * fold)
    // Blend the flared opening back into the door, rather than laying a
    // floating moulding over the fender. The upper edge meets the deck.
    const radius = Math.hypot(Math.min(Math.abs(z - f), Math.abs(z - r)), Math.max(y - 0.353, 0))
    const flare = smooth(m === 3 ? 0.515 : classic ? 0.55 : 0.66, 0.411, radius) * smooth(1, 0.86, v) * blend
    const arch = p.trackHalf + p.tireHalfWidth + 0.015
    return [mix(base, arch - 0.016 * (1 - v) ** 3, flare) + lift, y, z]
  }
  const wheelFoot = opening * Math.sin(angle) + toe
  const [hinge, latch, lower, rear, bottom] = mould.door
  const door = ([, y, z]: V): [number, number] => {
    const u = clamp((y - bottom - 0.08) / (sideHeight(z) - bottom - 0.08))
    const sweep = (wedge ? 0.034 : -0.031) * Math.sin(Math.PI * u) ** 2
    return [Math.min(z - mix(lower, hinge, u * u), mix(rear, latch, u * u) - z) - sweep, y - bottom]
  }
  return {
    m,
    p,
    start,
    finish,
    top,
    side,
    width,
    sideHeight,
    opening,
    wheelFoot,
    seam,
    hinge,
    latch,
    door,
    outlet: heatOutlet(m),
  }
}
export type Shell = ReturnType<typeof shell>

// Dish the hidden deck below the driver, seat backs and instrument hood.
// Follow the rake of the glazing, leaving an undisturbed rim at the seals.
// The dark liner turns in later to cover the paint on the coarser mesh.
export function cabinWell(s: Shell, p: V, liner = false): V {
  const [wind] = s.p.roof
  const x = Math.abs(p[0])
  const low = s.m === 1 || s.m === 5
  const front = wind + (low ? 0.35 : s.m === 4 ? 0.068 : 0.195) * x * x
  const t = p[2] - front
  const edge = Math.min(0.745 - x, (liner ? 0.775 : 0.952) - p[2])
  if (edge > 0 && t > 0.095) {
    const floor = liner ? 0.14 * smooth(0.044, 0.174, edge) : 0.248 * smooth(0, 0.141, edge)
    p[1] -= floor * smooth(liner ? 0.141 : 0.095, liner ? 0.423 : 0.341, t)
  }
  return p
}

export function mirror(sign: number, p: V): V {
  return [sign * p[0], p[1], p[2]]
}

export const crown = 0.353
export const outer = 0.421
const toe = 0.033
const angle = 1.514
const runout = outer * Math.sin(angle) + toe

// Between the wheel wells only the tops of the doors remain. Close both
// ends on exact deck columns, including at the lower level of detail.
export function roadsterTub(s: Shell) {
  const front = s.p.frontAxle + runout,
    back = s.p.rearAxle - runout
  const edge = (z: number) =>
    (12 + (s.m === 6 ? 1.81 : 1.39) * smooth(front, front + 0.24, z) * smooth(back, back - 0.24, z)) / topSteps
  const rim = (z: number) => s.top(z, edge(z))
  return { front, back, edge, rim }
}

// Return the stiffening flange into the body. Each ring has an inner wall,
// a highlight on the rolled edge and an outer fillet that sinks into paint.
export type Vent = (u: number, v: number, lift: number) => V
export function ventRim(b: Batch, vent: Vent, scale = 1) {
  for (const edge of [0, 1])
    for (const vertical of [true, false]) {
      const point = (u: number, border: number, lift: number) => {
        border *= scale
        const a = edge + (edge * 2 - 1) * border,
          t = mix(-border, 1 + border, u)
        return vertical ? vent(a, t, lift) : vent(t, a, lift)
      }
      b.grid(10, 1, (u, v) => point(u, 0.006 * v, 0.014 * v), gap)
      b.grid(10, 1, (u, v) => point(u, 0.006 + 0.022 * v, 0.014 + 0.001 * v), darkMetal)
      b.grid(10, 2, (u, v) => point(u, 0.028 + 0.046 * v, 0.015 - 0.021 * v * v), carbon)
    }
}

// The two sides of each aperture have the same samples as the wing. Build
// the surrounding paint from the four edges inwards so the cooling vanes
// and the mesh can actually sit below the bonnet, including on distant cars.
const leadingSteps = 6,
  toeSteps = 6,
  archSteps = 32
export const outletColumns = 12,
  outletRows = leadingSteps + toeSteps + archSteps / 2
function ventedBonnet(b: Batch, s: Shell, outline: Opening, wing: number[]) {
  const width = outletColumns / topSteps
  wing.sort((a, b) => a - b)
  for (const longitudinal of [true, false]) {
    for (const edge of [0, 1]) {
      const patch: Opening = (t, v) => {
        const u = longitudinal ? edge : t,
          w = longitudinal ? t : edge
        const [x, z] = outline(u, w)
        const i = Math.min(Math.floor(w * outletRows), outletRows - 1)
        const outerZ = mix(wing[i], wing[i + 1], w * outletRows - i)
        const linearZ = mix(s.start, s.p.frontAxle, w)
        return [mix(width * u, x, v), mix(linearZ, z, v) + u * (outerZ - linearZ) * (1 - v) ** 3]
      }
      b.grid(
        longitudinal ? outletRows : outletColumns,
        6,
        (t, v) => {
          const [x, z] = patch(t, v)
          return s.top(z, x)
        },
        deckPaint,
        ([, , z], t, v) => [s.seam(z), patch(t, v)[0]]
      )
    }
  }
}

export function bodyShell(b: Batch, s: Shell) {
  const { p, start, finish, side, sideHeight, top } = s
  const { frontAxle: f, rearAxle: r } = p
  const inner = s.opening
  const inset = p.trackHalf - p.tireHalfWidth - 0.067
  const open = isRoadster(s.m)
  const floor = open ? 0.04 : 0.294
  b.box(0, 0.13 + floor / 2, 0, inset * 2, floor, finish - start, gap)
  const section = b.count
  type Boundary = (u: number, radius: number) => [number, number]
  const wing: number[] = [f]
  const strip = (steps: number, edge: Boundary, well = false, tub?: ReturnType<typeof roadsterTub>) => {
    // UV.x is the lid boundary in this section. UV.y spans the bonnet.
    // The shader filters the actual shut line, even at grazing angles.
    const first = edge(0, outer)[0],
      last = edge(1, outer)[0]
    const split = s.outlet && Math.min(first, last) < f ? (last > f ? 0.5 : 1) : 0
    if (split) {
      // Straight, runout and the forward half of the wheel opening. The
      // runout is traversed backwards. Record each shared end only once.
      for (let i = 0; i < steps * split; i++) wing.push(edge(first < last ? i / steps : 1 - i / steps, outer)[0])
      const from = outletColumns / topSteps
      b.grid(
        steps * split,
        topSteps - outletColumns,
        (u, v) => top(edge(u * split, outer)[0], mix(from, 1, v)),
        deckPaint,
        ([, , z], _, v) => [s.seam(z), mix(from, 1, v)]
      )
    }
    if (split < 1)
      b.grid(
        steps * (1 - split),
        tub ? topSteps - 12 : topSteps,
        (u, v) => {
          const z = edge(mix(split, 1, u), outer)[0]
          const p = top(z, tub ? mix(tub.edge(z), 1, v) : v)
          return open ? p : cabinWell(s, p)
        },
        tub ? paint : deckPaint,
        ([, , z], _, v) => [s.seam(z), v]
      )
    b.grid(
      steps,
      sideSteps,
      (u, v) => {
        const [z, y] = edge(u, outer)
        return side(z, mix(y, sideHeight(z), v))
      },
      flank,
      s.door
    )
    const lip = (u: number, v: number): V => {
      const [z, y] = edge(u, mix(outer, inner, v))
      const rolled = 0.008 * Math.sin(v * Math.PI) - 0.003 * v ** 4
      return side(z, y, rolled)
    }
    if (well) {
      b.grid(steps, 4, lip, paint)
      b.grid(
        steps,
        1,
        (u, v) => {
          const [x, y, z] = lip(u, 1)
          return [mix(x, inset, v), y, z]
        },
        rubber
      )
      b.grid(
        steps,
        1,
        (u, v) => {
          const [, y, z] = lip(u, 1)
          return [inset, mix(y, 0.125, v), z]
        },
        gap
      )
    } else {
      b.grid(
        steps,
        1,
        (u, v) => {
          const [x, y, z] = lip(u, 0)
          return [mix(x, inset, v), y - 0.015 * v, z]
        },
        carbon
      )
    }
  }
  const straight = (a: number, z: number, n: number) => strip(n, u => [mix(a, z, u), sillHeight])
  straight(start, f - runout, leadingSteps)
  if (open) {
    const tub = roadsterTub(s)
    strip(32, u => [mix(tub.front, tub.back, u), sillHeight], false, tub)
  } else straight(f + runout, r - runout, 32)
  straight(r + runout, finish, 6)
  for (const axle of [f, r]) {
    strip(
      archSteps,
      (u, rad) => {
        const a = mix(-angle, angle, u)
        return [axle + rad * Math.sin(a), crown + rad * Math.cos(a)]
      },
      true
    )
    for (const sign of [-1, 1]) {
      strip(
        s.outlet && axle === f && sign < 0 ? toeSteps : 4,
        (u, rad) => [
          axle + sign * (rad * Math.sin(angle) + toe * u ** 1.57),
          mix(crown + rad * Math.cos(angle), sillHeight, u),
        ],
        true
      )
    }
  }
  if (s.outlet) ventedBonnet(b, s, s.outlet, wing)
  b.mirrorX(section)
}
