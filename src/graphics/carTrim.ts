import { isRoadster } from '../game/catalog'
import { mix, smooth, TAU } from '../game/math'
import { mirrorMount, sillHeight } from './carProfile'
import {
  alloy,
  carbon,
  crown,
  darkMetal,
  gap,
  mirror,
  outer,
  paint,
  roadsterTub,
  rubber,
  ventRim,
  type Shell,
} from './carShell'
import type { Batch, Surface, V } from './mesh'

const vents: Surface = [0x293440, 20]
const lens: Surface = [0x677687, 2]

function rockers(b: Batch, s: Shell) {
  const { p, m, start, finish, side, wheelFoot } = s
  const { rearAxle: r, frontAxle: f } = p
  const bottom = p.trackHalf - p.tireHalfWidth - 0.069
  // Close the ends of each sill and join the skirt to the floor. At the
  // front the four sections continue the splitter round to the tyre.
  const returns = (z0: number, z1: number, steps: number, door: boolean) => {
    const wedge = m === 1 || m === 5 || m === 7
    const at = (t: number, i: number): V => {
      const z = mix(z0, z1, t)
      const edge = side(z, sillHeight)[0]
      const h = door ? 0.104 : 0.109
      const reach = door ? 0.036 + 0.057 * Math.sin(Math.PI * t) ** 2 : 0.02
      const x = edge + reach
      const blade = door ? (wedge ? 0.119 : 0.047) * smooth(0.62, 1, t) : 0
      if (i === 0) return [edge, sillHeight, z]
      if (i === 1) return [x + 0.005, 0.14 + blade, z]
      if (i === 2) return [x + 0.00285, 0.134 + blade, z]
      if (i === 3) return [x, h, z]
      if (i === 4) return [bottom, h + 0.017, z]
      return [bottom, 0.175, z]
    }
    for (let k = 0; k < 5; k++) {
      b.grid(
        steps,
        1,
        (u, v) => {
          const a = at(u, k),
            z = at(u, k + 1)
          return [mix(a[0], z[0], v), mix(a[1], z[1], v), a[2]]
        },
        k === 1 ? darkMetal : carbon
      )
    }
    for (const u of [0, 1]) {
      const a = at(u, 4)
      b.tri(a, at(u, 0), at(u, 5), rubber)
      b.tri(a, at(u, 1), at(u, 0), rubber)
      b.quad(a, at(u, 3), at(u, 2), at(u, 1), rubber)
    }
    if (!door) return
    // Rocker face tapers in at the door, kicking up ahead of the rear wheel.
    const edge = (u: number, v: number): V => {
      const a = at(u, 1),
        z = a[2]
      const y = mix(a[1], 0.209 + 0.06 * smooth(0.58, 0.98, u) + (wedge ? 0.066 * u ** 4 : 0), v)
      const outer = side(z, y)[0]
      return [mix(a[0], outer - 0.004, v) + 0.01 * Math.sin(v * Math.PI), y, z]
    }
    const finish = m === 2 || m === 6 ? paint : carbon
    b.grid(steps, 2, (u, v) => edge(u, 0.28 * v), finish)
    b.grid(steps, 1, (u, v) => edge(u, 0.28 + 0.135 * v), m === 6 ? alloy : m === 2 ? darkMetal : paint)
    b.grid(steps, 3, (u, v) => edge(u, 0.415 + 0.585 * v), finish)
  }
  returns(start, f - wheelFoot, 7, false)
  returns(f + wheelFoot, r - wheelFoot, 30, true)
  returns(r + wheelFoot, finish, 7, false)
}

function door(b: Batch, s: Shell) {
  const { m, side, top, hinge, latch } = s
  const wedge = m === 1 || m === 5 || m === 7
  const tub = isRoadster(m) ? roadsterTub(s) : null
  const edge = (z: number, y: number, dx = 0.0036) => side(z, y, dx)
  // Carry the vertical shut lines over the rolled shoulder to the seals.
  for (const [z, width] of [
    [hinge, tub?.edge(hinge) ?? (wedge ? 0.769 : 0.792)],
    [latch, tub?.edge(latch) ?? (wedge ? 0.797 : 0.821)],
  ]) {
    b.grid(
      10,
      1,
      (u, v) => {
        const p = top(z + 0.0045 * (v - 0.5), mix(1, width, u), 0.0022)
        p[0] += 0.002 * (1 - u) ** 4
        return p
      },
      gap
    )
  }

  // A thin return into the outer skin, then a recessed finger pocket. The
  // modern cars have a flush lever and the GT has a separate lock barrel.
  const z = latch - (wedge ? 0.193 : 0.174),
    y = [0.733, 0.679, 0.768, 0.786, 0.774, 0.669, 0.697, 0.648][m]
  const w = wedge ? 0.086 : 0.099
  const pull = (u: number, r: number, h: number) => {
    const a = TAU * u
    const x = Math.cos(a),
      v = Math.sin(a)
    return edge(z + w * r * x * (1 + 0.38 * v * v), y + 0.009 * r * x + 0.022 * r * v * (1 + 0.38 * x * x), h)
  }
  const lip = (r1: number, r2: number, h1: number, h2: number, surf: Surface) => {
    b.grid(20, 1, (u, v) => pull(u, mix(r1, r2, v), mix(h1, h2, v)), surf)
  }
  lip(1.14, 1, 0.001, 0.007, paint)
  lip(1, 0.851, 0.007, 0.005, darkMetal)
  lip(0.851, 0.66, 0.005, 0.005, gap)
  const h = m === 2 || m === 6 ? 0.032 : 0.015
  lip(0.66, 0.742, 0.005, h - 0.006, rubber)
  lip(0.742, 0.61, h - 0.006, h, m === 2 ? alloy : darkMetal)
  const face: Surface = m === 2 || m === 4 || m === 6 ? alloy : wedge ? carbon : paint
  lip(0.61, 0.14, h, h + 0.003, face)
  for (let k = 0; k < 20; k++) {
    b.tri(pull(k / 20, 0.14, h + 0.003), pull((k + 1) / 20, 0.14, h + 0.003), edge(z, y, h + 0.0031), face)
  }
  if (m === 2 || m === 6) {
    const p = edge(z + 0.128, y - 0.003, 0.012)
    b.tube(edge(z + 0.128, y - 0.003, -0.002), p, 0.013, alloy, 12)
    b.ring([p[0] + 0.001, p[1], p[2]], 0.012, 0.009, darkMetal, 12, 'x')
    b.box(p[0] + 0.001, p[1], p[2], 0.002, 0.014, 0.0035, gap)
  } else {
    const p = edge(z + w * 0.464, y + 0.004, h + 0.003)
    b.box(p[0], p[1], p[2], 0.003, 0.009, 0.021, rubber)
  }
}

// Replaceable arch extensions follow the same centre and radius as the
// pressed flange. Keep the flexible guards behind the tyres at full lock.
function rallyArches(b: Batch, s: Shell) {
  for (const axle of [s.p.frontAxle, s.p.rearAxle]) {
    const arch = (t: number, radius: number, lift: number) => {
      const a = 1.514 * (2 * t - 1)
      return s.side(axle + radius * Math.sin(a), crown + radius * Math.cos(a), lift)
    }
    const lip = s.opening + 0.002
    b.grid(32, 2, (u, v) => arch(u, mix(lip, outer, v), 0.009 + 0.01 * v), rubber)
    b.grid(32, 2, (u, v) => arch(u, outer + 0.024 * v, 0.019 - 0.005 * v), carbon)
    b.grid(32, 2, (u, v) => arch(u, outer + 0.024 + 0.011 * v, 0.014 - 0.021 * v), rubber)
    for (const d of [-1, 1]) {
      const leg = (u: number, v: number, lift: number) => {
        const p = arch(0.5 + 0.5 * d, mix(lip, outer + 0.035, u), 0)
        return s.side(p[2] + d * 0.033 * v ** 1.57, mix(p[1], sillHeight, v), lift)
      }
      b.grid(6, 6, (u, v) => leg(u, v, 0.009 + 0.011 * Math.sin(Math.PI * u) - 0.014 * u ** 6), carbon)
    }
    for (let i = 0; i < 7; i++) {
      const t = (i + 1) / 8
      const a = arch(t, outer + 0.011, 0.012)
      b.tube(a, [a[0] + 0.009, a[1], a[2]], 0.007, darkMetal, 6, 0.005)
    }
    const flap = (u: number, v: number, lift = 0): V => [
      s.p.trackHalf + (u - 0.5) * 0.307,
      0.258 - v * (0.199 - 0.023 * u ** 8),
      axle + s.wheelFoot - 0.018 + v * v * 0.064 + lift,
    ]
    b.grid(8, 6, flap, rubber)
    b.grid(8, 1, (u, v) => flap(u, 0.869 + 0.065 * v, 0.002), darkMetal)
  }
}

function sideIntake(b: Batch, s: Shell) {
  const lm = s.m === 5
  // A polished fender extractor on the S9, a much deeper turning duct
  // ahead of the LM rear axle. Follow the flank rather than a flat plane.
  const vent = (u: number, v: number, lift: number) => {
    const z = lm ? mix(0.071 + 0.239 * v * v, 0.776 + 0.114 * v, u) : mix(-0.993 - 0.065 * v, -0.689 - 0.036 * v, u)
    const y = lm ? mix(0.278 + 0.035 * u, 0.609 + 0.101 * u, v) : mix(0.471 + 0.066 * u, 0.683, v)
    return s.side(z, y, 0.009 + lift)
  }
  b.grid(16, 10, (u, v) => vent(u, v, 0), vents)
  ventRim(b, vent, lm ? 0.53 : 0.85)
  if (lm) {
    // The leading edge sweeps from the sill into the rear shoulder. A
    // smaller carbon splitter divides the air stream inside the opening.
    for (const outside of [false, true]) {
      const vane = (u: number, v: number, depth = 0) => {
        const arc = Math.sin(Math.PI * v)
        const t = outside ? 1.016 - u * 0.219 - 0.059 * arc : 0.273 + 0.064 * u - 0.09 * arc
        const lift = outside ? 0.005 + 0.028 * u + 0.087 * u * arc : 0.017 + 0.044 * u * arc
        return vent(t, v, lift - depth)
      }
      b.grid(6, 16, vane, outside ? paint : carbon)
      b.grid(
        1,
        16,
        (u, v) => {
          const [x, y, z] = vane(1, v)
          return [mix(x, s.side(z, y, 0.012)[0], u), y, z]
        },
        carbon
      )
      for (const edge of [0, 1]) b.grid(6, 1, (u, v) => vane(u, edge, 0.036 * v), carbon)
    }
  } else {
    for (let i = 0; i < 3; i++) {
      const row = 0.146 + 0.308 * i
      b.grid(10, 3, (u, v) => vent(u, row + 0.102 * v, 0.007 + v * 0.021), darkMetal)
      b.grid(10, 1, (u, v) => vent(u, row + 0.102 + 0.019 * v, 0.028 - 0.007 * v), alloy)
      b.grid(10, 1, (u, v) => vent(u, row + 0.121, 0.021 * (1 - v)), carbon)
    }
  }
}

function fenderVents(b: Batch, s: Shell) {
  if (s.m === 3) return rallyArches(b, s)
  if (s.m === 4 || s.m === 5) return sideIntake(b, s)
  const side = (z: number, y: number, dx = 0.004) => s.side(z, y, dx)
  if (s.m === 6) {
    // An enamel roundel sits just aft of the SP's front wheel arch.
    const medallion = (u: number, r: number, lift: number) =>
      side(-0.727 + 0.059 * r * Math.cos(u * TAU), 0.617 + 0.059 * r * Math.sin(u * TAU), lift)
    b.grid(20, 1, (u, v) => medallion(u, 1 - 0.126 * v, 0.011 * v), alloy)
    b.grid(20, 2, (u, v) => medallion(u, 0.874 - 0.873 * v, 0.011 + 0.004 * v), [0x253d52, 2])
    for (const d of [-1, 1])
      b.grid(
        2,
        4,
        (u, v) => side(-0.727 + d * (0.009 + 0.015 * u) - 0.022 * (v - 0.5), 0.593 + 0.048 * v, 0.017),
        alloy
      )
  } else if (s.m === 7) {
    // Deep, double-lipped NACA scoop. A body-colour bridge kicks the
    // upper stream clear of the wheel while a dark fin feeds the brakes.
    const scoop = (u: number, v: number, lift: number) =>
      side(
        mix(0.084 + 0.26 * v ** 2, 0.823 + 0.087 * v, u),
        mix(0.276 + 0.027 * u, 0.554 + 0.163 * u, v),
        0.011 + lift
      )
    b.grid(16, 10, (u, v) => scoop(u, v, 0), vents)
    ventRim(b, scoop, 0.53)
    for (const high of [false, true]) {
      const blade = (u: number, v: number, seat = 1) => {
        const x = 1.017 * u - 0.008
        const sweep = Math.sin(Math.PI * u)
        const y = (high ? 0.794 : 0.521) - 0.248 * u + 0.074 * v + 0.032 * sweep
        return scoop(x, y, seat * (0.01 + (high ? 0.098 : 0.054) * sweep * (1 - 0.65 * v)))
      }
      b.grid(14, 2, (u, v) => blade(u, v), high ? paint : carbon)
      for (const edge of [0, 1]) b.grid(14, 1, (u, v) => blade(u, edge, v), carbon)
    }
  } else if (s.m === 1) {
    // The floor and the waist converge around the mid-engine air duct.
    const duct = (u: number, v: number, lift: number): V => {
      const lip = mix(0.096, 0.485, v) - 0.046 * Math.sin(v * Math.PI)
      const z = mix(lip, 0.742 + 0.166 * v, u)
      const y = mix(0.252 + 0.029 * u, 0.638 + 0.094 * u, v)
      return side(z, y, lift)
    }
    b.grid(16, 10, (u, v) => duct(u, v, 0.009), vents)
    ventRim(b, (u, v, h) => duct(u, v, 0.009 + h), 0.59)
    // A curved turning vane and a rolled outer lip frame the intake.
    for (const [a, w] of [
      [0.56, 0.055],
      [0.88, 0.119],
    ]) {
      const vane = (u: number, v: number) => {
        const t = Math.sin(v * Math.PI)
        const x = a + w * u + 0.065 * t
        return duct(x, v, 0.016 + (0.011 + 0.038 * t) * Math.sin(u * 2.47))
      }
      b.grid(4, 10, vane, a > 0.6 ? carbon : darkMetal)
      b.grid(
        1,
        10,
        (u, v) => {
          const p = vane(1, v)
          p[0] -= 0.041 * u
          return p
        },
        gap
      )
    }
    b.grid(
      7,
      16,
      (u, v) => {
        const z = mix(0.08, 0.47, v) - 0.046 * Math.sin(v * Math.PI)
        const y = mix(0.26, 0.645, v)
        const dx = (1 - v) * 0.023 + 0.079
        const contour = Math.sin(Math.PI * v)
        const rise = 0.062 * Math.sin(Math.PI * u) * contour
        return side(z - dx * u, y + 0.027 * u, 0.024 * contour * (1 - u) + rise - 0.006 * u)
      },
      paint
    )
  } else if (s.m === 0) {
    const vent = (u: number, v: number, lift: number) => {
      const z = mix(-0.947 - 0.082 * v * v, -0.81 - 0.025 * v, u)
      return side(z, 0.378 + v * (0.285 + 0.049 * u) + 0.035 * u, lift)
    }
    b.grid(10, 10, (u, v) => vent(u, v, 0.006), vents)
    ventRim(b, (u, v, h) => vent(u, v, 0.006 + h), 0.84)
    b.grid(3, 10, (u, v) => vent(0.819 + 0.18 * u, v, 0.009 + 0.009 * Math.sin(Math.PI * u)), darkMetal)
    for (let k = 0; k < 3; k++) {
      b.grid(7, 2, (u, v) => vent(0.046 + 0.876 * u, 0.294 + 0.221 * k + 0.054 * v, 0.009 + v * 0.016), carbon)
      b.grid(7, 1, (u, v) => vent(0.046 + 0.876 * u, 0.348 + 0.221 * k, 0.025 - 0.004 * v), darkMetal)
    }
  } else {
    for (let i = 0; i < 3; i++) {
      const slot = (u: number, v: number, lift: number) => {
        const z = -0.861 + 0.059 * i - 0.035 * v + (u - 0.5) * 0.036
        return side(z, 0.502 + 0.143 * v + 0.006 * i, lift)
      }
      b.grid(2, 5, (u, v) => slot(u, v, 0.009), gap)
      b.grid(2, 5, (u, v) => slot(0.789 + u * 0.21, v, 0.011 + 0.007 * u), alloy)
    }
  }
}

function filler(b: Batch, s: Shell) {
  const { m, p } = s
  const d = m === 2 ? -1 : 1
  const z = p.rearAxle + 0.307
  const y = [0.746, 0.739, 0.76, 0.771, 0.771, 0.743, 0.707, 0.729][m]
  const cap = (u: number, r: number, lift: number) =>
    mirror(d, s.side(z + r * Math.cos(TAU * u), y + r * Math.sin(TAU * u), lift))
  b.grid(28, 1, (u, v) => cap(u, 0.077 + 0.005 * v, 0.004), gap)
  if (m === 0 || m === 3) return
  b.grid(28, 2, (u, v) => cap(u, 0.056 + 0.021 * v, 0.007 + Math.sin(v * Math.PI) * 0.003), alloy)
  b.grid(28, 1, (u, v) => cap(u, 0.049 + 0.007 * v, 0.009), gap)
  b.grid(28, 1, (u, v) => cap(u, 0.004 + 0.045 * v, 0.009 + 0.004 * (1 - v)), m === 1 ? darkMetal : alloy)
  for (let i = 0; i < 6; i++) {
    const p = cap(i / 6, 0.067, 0.012)
    b.ring(p, 0.0037, 0.001, darkMetal, 6, 'x')
  }
}

// Mirror the mounting pads across the centre line. Aim each glass and
// its surround independently at the driver on the left.
export function wingMount(s: Shell, side: -1 | 1) {
  const { m } = s
  const mount = mirrorMount(m, side)
  const w = m === 6 ? 0.101 : m === 2 ? 0.106 : 0.119,
    h = m === 6 ? 0.067 : m === 1 || m === 5 || m === 7 ? 0.047 : 0.058
  const stem = s.top(s.p.wingMirror[2] - 0.054, 0.804)
  const arm = (u: number, v: number): V => {
    const a = TAU * u
    const sn = Math.sin(a),
      cs = Math.cos(a)
    // Terminate inside the canted bowl. In particular, the far mirror
    // turns in sharply and a stem parallel to the door can pierce the face.
    const tip = mount.point(side * (-0.052 + 0.009 * sn), -0.021 - 0.013 * sn, -0.039 + 0.021 * cs)
    const bend = Math.sin(v * Math.PI)
    return [
      mix(side * (stem[0] + 0.01 * sn), tip[0], v),
      mix(stem[1] - 0.006 - 0.016 * sn, tip[1], v + 0.09 * bend),
      mix(stem[2] + 0.036 * cs, tip[2], v) - bend * (0.019 + 0.011 * cs),
    ]
  }
  const pad = (u: number, v: number) => {
    const a = TAU * u
    return mirror(
      side,
      s.top(
        stem[2] + 0.08 * Math.cos(a) * (1 - v * 0.962),
        0.804 + 0.046 * Math.sin(a) * (1 - v * 0.962),
        v * 0.021 - 0.002
      )
    )
  }
  const outline = (u: number) => {
    const a = u * TAU,
      dx = Math.cos(a),
      dy = Math.sin(a)
    return m === 6 ? [dx, dy] : [dx * (1 + 0.24 * dy * dy), dy * (1 + 0.25 * dx * dx)]
  }
  const section = (u: number, r: number, t?: number): V => {
    const [dx, dy] = outline(u)
    const px = side * w * r * dx,
      py = h * r * dy + 0.012 * r * Math.cos(u * TAU)
    return mount.point(px, py, t ?? mount.surface(px, py))
  }
  const bowl = (u: number, v: number) => {
    const t = 0.012 + v * 1.718
    return section(u, Math.sin(t), -0.089 * Math.cos(t))
  }
  const glass = (u: number, r: number) => section(u, 0.873 * r)
  const rim = (u: number, v: number): V => {
    const a = bowl(u, 1),
      b = glass(u, 1)
    return [mix(a[0], b[0], v), mix(a[1], b[1], v), mix(a[2], b[2], v)]
  }
  return { arm, pad, section, outline, bowl, rim, glass }
}

function wingMirror(b: Batch, s: Shell, side: -1 | 1) {
  const { m } = s
  const { arm, pad, section, bowl, rim, glass } = wingMount(s, side)
  b.grid(12, 5, arm, m === 6 ? alloy : carbon)
  b.grid(16, 3, pad, rubber)
  // Closed, swept housing, dark gasket and slightly convex mirror glass.
  for (const k of [0, 0.5]) {
    b.grid(10, 7, (u, v) => bowl(k + u * 0.5, v), m === 6 ? alloy : k === 0 && m !== 1 && m !== 5 ? paint : carbon)
  }
  for (let j = 0; j < 20; j++) {
    const a = j / 20,
      end = (j + 1) / 20
    b.tri(bowl(a, 0), bowl(end, 0), section(0, 0, -0.089), carbon)
    b.tri(glass(a, 1), glass(end, 1), glass(0, 0), lens)
  }
  b.grid(20, 2, rim, rubber)
  if (m !== 2 && m !== 6)
    b.grid(
      12,
      1,
      (u, v) => {
        const a = 0.689 + 0.825 * u
        return section(0.009 + 0.029 * v, Math.sin(a) + 0.009, -0.09 * Math.cos(a))
      },
      [0xff9f43, 6, 0.76]
    )
}

export function sideTrim(b: Batch, s: Shell) {
  const start = b.count
  rockers(b, s)
  door(b, s)
  fenderVents(b, s)
  b.mirrorX(start)
  wingMirror(b, s, -1)
  wingMirror(b, s, 1)
  filler(b, s)
}
