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

export function shell(m: number) {
  const p = profiles[m]
  const { frontAxle: f, rearAxle: r } = p
  const start = endSection(m, -1).z,
    finish = endSection(m, 1).z
  const wedge = m === 1,
    classic = m === 2
  // Independent centre, shoulder and plan lines let the nose drop between
  // the front wheels and the rear quarters stand proud of the trunk.
  const middle = curve(
    [start, p.hood, [0.172, 0.288, 0.101][m]],
    [f, [0.785, 0.722, 0.812][m], [0.109, 0.177, 0.066][m]],
    [-0.69, [0.838, 0.769, 0.853][m], 0.033],
    [0.65, [0.879, 0.819, 0.905][m], 0.06],
    [r + 0.15, [0.922, 0.861, 0.934][m], 0.019],
    [finish, p.deck, classic ? 0.06 : 0.013]
  )
  const shoulder = curve(
    [start, p.hood, [0.28, 0.53, 0.18][m]],
    [f, [0.868, 0.85, 0.887][m], 0],
    [wedge ? -0.67 : -0.48, [0.851, 0.799, 0.877][m], 0],
    [0.49, [0.885, 0.857, 0.908][m], wedge ? 0.121 : 0.063],
    [r, [0.962, 0.966, 0.971][m], 0],
    [finish, p.deck, [-0.06, -0.128, -0.04][m]]
  )
  const width = curve(
    [start, p.frontWidth, 0.129],
    [f, [0.973, 1.003, 0.951][m], 0],
    [wedge ? -0.35 : -0.1, [0.912, 0.916, 0.896][m], 0],
    [r, [0.98, 1.015, 0.961][m], 0],
    [finish, p.rearWidth, -0.104]
  )
  const sideHeight = (z: number) => shoulder(z) - roll(1)
  const top = (z: number, u: number, lift = 0): V => {
    const x = span(Math.abs(u))
    const flare = mix(middle(z), shoulder(z), smooth(wedge ? 0.38 : 0.21, 0.96, x))
    const hood = smooth(start, start + 0.36, z) * smooth(p.roof[0] + 0.21, p.roof[0] - 0.13, z)
    const ridge = smooth(0.19, 0.008, Math.abs(x - (p.shutLine + 0.043 + 0.096 * (z - start))))
    const muscle = classic
      ? 0.061 * smooth(0.58, 0.28, x)
      : wedge
        ? -0.022 * smooth(0.34, 0.06, x)
        : 0.016 * (1 - x * x)
    return [Math.sign(u) * x * width(z), flare - roll(Math.abs(u)) + hood * (muscle + 0.016 * ridge) + lift, z]
  }
  const side = (z: number, y: number, lift = 0): V => {
    const h = sideHeight(z)
    const v = clamp((y - sillHeight) / (h - sillHeight))
    const blend = smooth(start, start + 0.24, z) * smooth(finish, finish - 0.24, z)
    const belt = 0.706 + 0.039 * z + (classic ? 0.065 : wedge ? -0.047 : 0)
    const crease = 0.022 * smooth(belt - 0.125, belt, y) * smooth(belt + 0.071, belt, y)
    const scallop = (wedge ? 0.099 : classic ? 0.039 : 0.026) * smooth(-1.04, 0.46, z) * smooth(1.137, 0.51, z)
    const recess = scallop * smooth(0.204, 0.385, y) * smooth(belt + 0.042, belt - 0.14, y)
    const lower = 0.018 * smooth(0.099, 0, Math.abs(y - 0.255 - 0.023 * z))
    const base = width(z) - sideTuck(v) + blend * (crease + lower - recess) * smooth(1, 0.84, v)
    // Blend the flared opening back into the door, rather than laying a
    // floating moulding over the fender. The upper edge meets the deck.
    const radius = Math.hypot(Math.min(Math.abs(z - f), Math.abs(z - r)), Math.max(y - 0.353, 0))
    const flare = smooth(classic ? 0.55 : 0.66, 0.411, radius) * smooth(1, 0.86, v) * blend
    const arch = p.trackHalf + p.tireHalfWidth + 0.015
    return [mix(base, arch - 0.016 * (1 - v) ** 3, flare) + lift, y, z]
  }
  const opening = [0.391, 0.394, 0.392][m]
  const wheelFoot = opening * Math.sin(angle) + toe
  const seam = (z: number) => {
    if (z > 0) return mix(0.715, wedge ? 0.685 : 0.668, clamp((finish - z) / (finish - p.roof[3] + 0.168)))
    const t = clamp((z - start) / (p.roof[0] + (wedge ? 0.15 : 0.119) - start))
    return mix(p.shutLine, [0.642, 0.612, 0.697][m], t * (1.18 - 0.18 * t))
  }
  const hinge = [-0.735, -1.066, -0.488][m],
    latch = [0.433, 0.129, 0.6][m]
  const lower = [-0.746, -0.803, -0.682][m],
    rear = [0.483, 0.036, 0.645][m]
  const bottom = [0.222, 0.226, 0.239][m]
  const door = ([, y, z]: V): [number, number] => {
    const u = clamp((y - bottom - 0.08) / (sideHeight(z) - bottom - 0.08))
    const sweep = (wedge ? 0.034 : -0.031) * Math.sin(Math.PI * u) ** 2
    return [Math.min(z - mix(lower, hinge, u * u), mix(rear, latch, u * u) - z) - sweep, y - bottom]
  }
  return { m, p, start, finish, top, side, width, sideHeight, opening, wheelFoot, seam, hinge, latch, door }
}
export type Shell = ReturnType<typeof shell>

export function mirror(sign: number, p: V): V {
  return [sign * p[0], p[1], p[2]]
}

export const crown = 0.353
export const outer = 0.421
const toe = 0.033
const angle = 1.514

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

export function bodyShell(b: Batch, s: Shell) {
  const { p, start, finish, side, sideHeight, top } = s
  const { frontAxle: f, rearAxle: r } = p
  const inner = s.opening
  const inset = p.trackHalf - p.tireHalfWidth - 0.067
  b.box(0, 0.277, 0, inset * 2, 0.294, finish - start, gap)
  const section = b.count
  type Boundary = (u: number, radius: number) => [number, number]
  const strip = (steps: number, edge: Boundary, well = false) => {
    // UV.x is the lid boundary in this section. UV.y spans the bonnet.
    // The shader filters the actual shut line, even at grazing angles.
    b.grid(
      steps,
      topSteps,
      (u, v) => top(edge(u, outer)[0], v),
      deckPaint,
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
  const runout = outer * Math.sin(angle) + toe
  straight(start, f - runout, 6)
  straight(f + runout, r - runout, 32)
  straight(r + runout, finish, 6)
  for (const axle of [f, r]) {
    strip(
      32,
      (u, rad) => {
        const a = mix(-angle, angle, u)
        return [axle + rad * Math.sin(a), crown + rad * Math.cos(a)]
      },
      true
    )
    for (const sign of [-1, 1]) {
      strip(
        4,
        (u, rad) => [
          axle + sign * (rad * Math.sin(angle) + toe * u ** 1.57),
          mix(crown + rad * Math.cos(angle), sillHeight, u),
        ],
        true
      )
    }
  }
  b.mirrorX(section)
}
