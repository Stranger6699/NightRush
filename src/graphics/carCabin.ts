import { clamp, mix, smooth, TAU } from '../game/math'
import { carbon, curve, darkMetal, gap, mirror, paint, rubber, type Shell } from './carShell'
import type { Batch, Surface, V } from './mesh'

const glass: Surface = [0x182436, 16]
const heated: Surface = [0x182436, 17]
const pillar: Surface = [0x080c16, 2]

// The centre rail sweeps from the scuttle to the trunk. Curving each
// transverse section in both plan and elevation wraps the windscreen
// around the A-pillars. Its endpoints sit on the actual bonnet surface.
function canopy(s: Shell) {
  const { p, m, top } = s
  const {
    height: H,
    roof: [wind, a, b, trunk],
  } = p
  const wedge = m === 1,
    classic = m === 2
  const apex = mix(a, b, classic ? 0.54 : 0.43)
  const spine = curve(
    [wind, top(wind, 0)[1], wedge ? 0.442 : 0.61],
    [a, H - (classic ? 0.055 : 0.041), wedge ? 0.211 : 0.266],
    [apex, H, 0],
    [b, H - (wedge ? 0.017 : 0.035), wedge ? -0.115 : -0.171],
    [trunk, top(trunk, 0)[1], wedge ? -0.153 : classic ? -0.345 : -0.232]
  )
  const bow = curve(
    [wind, wedge ? 0.235 : 0.152, -0.134],
    [apex, 0, -0.184],
    [trunk, classic ? -0.149 : -0.192, -0.1]
  )
  const base = (t: number, u: number, lift = 0) => {
    const z = t + bow(t) * u * u
    const foot = (wedge ? 0.757 : 0.781) + 0.043 * Math.sin((Math.PI * (t - wind)) / (trunk - wind))
    return top(z, u * foot, lift)
  }
  const pane = (t: number, u: number, lift = 0, q = base(t, u)): V => {
    const centre = top(t, 0)[1]
    const height = spine(t)
    const rise = clamp((height - centre) / (H - centre))
    const w = (wedge ? 0.574 : classic ? 0.607 : 0.618) + 0.015 * Math.cos((t - apex) * 2.4)
    const crown = (classic ? 0.027 : 0.034) * u * u + 0.036 * u ** 10
    return [mix(q[0], w * u, rise), height + mix(q[1] - centre, -crown, rise) + lift, q[2]]
  }
  const side = (t: number, v: number, lift = 0): V => {
    const lo = base(t, 1),
      hi = pane(t, 1, 0, lo)
    const arc = Math.sin(Math.PI * v) * clamp((hi[1] - lo[1]) * 4.5)
    return [mix(lo[0], hi[0], v) + 0.018 * arc + lift - 0.004 * v ** 6, mix(lo[1], hi[1], v), hi[2]]
  }
  return { base, pane, side }
}

function roof(b: Batch, windows: Batch, s: Shell, shape: ReturnType<typeof canopy>) {
  const {
    m,
    p: {
      roof: [wind, a, back, trunk],
    },
  } = s
  const { pane } = shape
  const span = (
    batch: Batch,
    start: number,
    end: number,
    left: number,
    right: number,
    nx: number,
    ny: number,
    surf: Surface
  ) => batch.grid(nx, ny, (u, v) => pane(mix(start, end, u), mix(left, right, v)), surf)
  // Turn the stamped edge down over the separate window frame. Follow the
  // exact longitudinal samples of the roof so the two panels overlap.
  const fold = (lo: number, hi: number, d: number, n: number) => {
    b.grid(
      n,
      2,
      (u, v) => {
        const [x, y, z] = pane(mix(lo, hi, u), d)
        return [x + d * (0.002 * v - 0.009 * v * v), y - 0.014 * v, z]
      },
      paint
    )
  }
  const windshield = (lo: number, hi: number, front: boolean) => {
    const edge = front ? 0.905 : m === 1 ? 0.641 : 0.844
    const seal = edge + 0.022
    const u0 = lo + (front ? 0.051 : 0.029),
      u1 = hi - (front ? 0.026 : 0.049)
    span(windows, u0, u1, -edge, edge, 16, 22, front || m === 1 ? glass : heated)
    span(b, lo, u0, -edge, edge, 2, 22, rubber)
    span(b, u1, hi, -edge, edge, 2, 22, rubber)
    for (const d of [-1, 1]) {
      for (const [z0, z1, n] of [
        [lo, u0, 2],
        [u0, u1, 16],
        [u1, hi, 2],
      ]) {
        span(b, z0, z1, d * edge, d * seal, n, 1, rubber)
        span(b, z0, z1, d * seal, d, n, front ? 3 : 5, paint)
        fold(z0, z1, d, n)
      }
    }
  }
  windshield(wind, a, true)
  windshield(back, trunk, false)
  span(b, a, back, -1, 1, 14, 32, paint)
  for (const d of [-1, 1]) {
    fold(a, back, d, 14)
    b.grid(18, 1, (u, v) => pane(mix(a, back, u), d * (0.922 + v * 0.012), 0.0025), rubber)
  }
}

function sideGlass(b: Batch, windows: Batch, s: Shell, shape: ReturnType<typeof canopy>, d: number) {
  const {
    m,
    p: {
      roof: [wind, , , trunk],
    },
  } = s
  const start = wind + [0.19, 0.229, 0.178][m]
  const end = trunk - [0.416, 0.602, 0.472][m]
  const split = [0.486, 0.191, 0.617][m]
  const side = (t: number, v: number, dx = 0) => {
    // Rake the B pillar into the roof and taper the rear quarter glass.
    const post = smooth(start, split, t) * smooth(end, split, t)
    return mirror(d, shape.side(t + post * (v - 0.23) * (m === 2 ? -0.037 : 0.055), v, dx))
  }
  // The gasket, glass, window frame and each of their normal samples use
  // the same window heights. Cache these only while building this side.
  const sections = new Map<number, { lower: number; upper: number }>()
  const bounds = (t: number) => {
    const known = sections.get(t)
    if (known) return known
    const h = Math.max(0.046, shape.pane(t, 1)[1] - shape.base(t, 1)[1])
    const nose = smooth(start + 0.116, start, t)
    const tail = smooth(end - 0.28, end, t)
    const lower = clamp((0.018 + 0.011 * nose + (m === 2 ? 0.059 : 0.046) * tail) / h, 0.02, 0.44)
    const upper = 1 - clamp((0.026 + 0.018 * nose + (m === 2 ? 0.061 : 0.035) * tail) / h, 0.06, 0.45)
    const limits = { lower, upper }
    sections.set(t, limits)
    return limits
  }
  const frame = (t: number, v: number): V => {
    const { lower, upper } = bounds(t)
    return side(t, mix(lower, upper, v))
  }
  // At the tips of the A and C pillars both rails meet at one vertex.
  // End each fan on the very same three edges as the window surround.
  const corner = (tip: number, t: number) => {
    const a = mix(tip, t, 0.23)
    const { lower, upper } = bounds(t)
    const n = Math.ceil(Math.abs(t - a) * 22)
    for (const [lo, hi, steps] of [
      [0, lower, 2],
      [lower, upper, 6],
      [upper, 1, 2],
    ]) {
      const panel = (u: number, v: number) => side(mix(a, t, u), mix(lo, hi, v))
      b.grid(n, steps, panel, paint)
      for (let k = 0; k < steps; k++) b.tri(side(tip, 0), panel(0, k / steps), panel(0, (k + 1) / steps), paint)
    }
  }
  corner(wind, start)
  corner(trunk, end)
  const glassBay = (from: number, to: number, n: number, surf: Surface) => {
    const along = (u: number) => mix(from, to, d > 0 ? 1 - u : u)
    const cover = (batch: Batch, lo: number, hi: number, k: number, material: Surface) =>
      batch.grid(n, k, (u, v) => frame(along(u), mix(lo, hi, v)), material)
    cover(windows, 0.034, 0.952, 5, surf)
    cover(b, 0, 0.034, 1, m === 2 ? darkMetal : gap)
    cover(b, 0.952, 1, 1, gap)
  }
  const pillarWidth = m === 1 ? 0.035 : 0.061
  const seal = 0.018
  const rails = [start, start + seal, split, split + pillarWidth, end - seal, end]
  const subdivisions = [1, 24, 2, 10, 1]
  for (let j = 0; j < rails.length - 1; j++) {
    const a = rails[j],
      z = rails[j + 1],
      n = subdivisions[j]
    for (const edge of [0, 1])
      b.grid(
        n,
        2,
        (u, v) => {
          const t = mix(a, z, u),
            p = frame(t, edge),
            q = side(t, edge)
          return [mix(p[0], q[0], v), mix(p[1], q[1], v), mix(p[2], q[2], v)]
        },
        paint
      )
    if (j === 1 || j === 3) glassBay(a, z, n, glass)
    else b.grid(n, 6, (u, v) => frame(mix(a, z, u), v), j === 2 ? pillar : rubber)
  }
}

// Seen through the external glazing only. The first-person view uses its
// own cockpit, and the same parked car in the showroom has empty seats.
function driver(b: Batch, s: Shell, wheelY: number, wheelZ: number) {
  const { m, p } = s
  const x = -0.345,
    y = p.height - (m === 1 ? 0.189 : 0.215),
    z = [0.089, -0.037, 0.112][m]
  const suit: Surface = [0x1c222e, 24]
  const shell: Surface = [0x9aa2ae, 24]
  const visor: Surface = [0x0a1423, 25]
  const stripe: Surface = [[0x2e637d, 0xc53e48, 0x3755a0][m], 24]
  const cap = (a: number, t: number, lift = 0): V => {
    const r = Math.cos(t),
      h = Math.sin(t)
    const jaw = smooth(-0.06, -0.64, h) * Math.max(0, Math.cos(a)) ** 3
    return [x + (0.127 + lift) * r * Math.sin(a), y + 0.143 * h, z - (0.147 + lift) * r * Math.cos(a) - 0.047 * jaw]
  }
  b.grid(20, 12, (u, v) => cap(u * TAU, mix(-1.12, 1.483, v)), shell)
  for (const t of [-1.12, 1.483])
    for (let i = 0; i < 20; i++) {
      b.tri(cap((i * TAU) / 20, t), cap(((i + 1) * TAU) / 20, t), [x, y + 0.143 * Math.sign(t), z], suit)
    }
  const shield = (u: number, v: number, lift: number) => {
    const a = u * 2 - 1
    return cap(a * 1.325, mix(-0.09 + 0.172 * a * a, 0.455 - 0.064 * a * a, v), lift)
  }
  b.grid(14, 4, (u, v) => shield(u, v, 0.008), visor)
  for (const e of [0, 1]) b.grid(14, 1, (u, v) => shield(u, e + 0.089 * (2 * e - 1) * v, 0.008 - 0.011 * v), suit)
  b.grid(20, 1, (u, v) => cap(TAU * u, -0.519 + 0.118 * v, 0.003), stripe)
  b.grid(10, 5, (u, v) => cap((u - 0.5) * 0.32, mix(0.51, 1.479, v), 0.003), stripe)
  // Collar, shoulders and gauntlets follow the wheel and seat in each car.
  b.tube([x, y - 0.267, z], [x, y - 0.082, z], 0.126, suit, 10, 0.083)
  b.tube([x - 0.158, y - 0.238, z], [x + 0.158, y - 0.238, z], 0.101, suit, 10)
  for (const d of [-1, 1]) {
    const shoulder: V = [x + 0.167 * d, y - 0.217, z]
    const elbow: V = [x + 0.198 * d, wheelY - 0.078, z - 0.114]
    const hand: V = [x + 0.143 * d, wheelY + 0.036, wheelZ - 0.007]
    b.tube(shoulder, elbow, 0.077, suit, 8, 0.064)
    b.tube(elbow, hand, 0.064, suit, 8, 0.037)
    b.tube(
      [hand[0], hand[1] - 0.043, hand[2]],
      [hand[0] - d * 0.02, hand[1] + 0.039, hand[2]],
      0.036,
      suit,
      8,
      0.032
    )
    b.tube([hand[0], hand[1] - 0.03, hand[2]], [hand[0], hand[1] - 0.017, hand[2]], 0.038, stripe, 8)
  }
}

function interior(b: Batch, s: Shell, shape: ReturnType<typeof canopy>) {
  const {
    m,
    p: {
      height,
      roof: [wind, , , trunk],
    },
  } = s
  b.grid(30, 20, (u, v) => shape.base(mix(wind + 0.027, trunk - 0.03, u), (v * 2 - 1) * 0.979, 0.004), gap)
  const dark: Surface = [0x272733, 3]
  const edge = [0x5c6877, 0x9b2636, 0x435899][m]
  for (const d of [-1, 1]) {
    const z = [0.237, 0.087, 0.275][m]
    const h = Math.min(height - 0.122, shape.pane(z + 0.215, 0.737)[1] - 0.037)
    // Bucket seat backs, a rolled headrest and a pair of contrasting seams.
    const seat = (u: number, v: number, dx = 0): V => {
      const a = u * TAU
      const shoulder = smooth(0.74, 0.505, v)
      const taper = 1 - 0.35 * v ** 12
      return [
        d * 0.35 + (0.123 + 0.107 * shoulder) * taper * Math.cos(a),
        mix(h - 0.412, h, v),
        z + 0.114 * v + (0.075 * taper + dx) * Math.sin(a) - 0.083 * shoulder * Math.cos(a) ** 2,
      ]
    }
    b.grid(16, 9, seat, dark)
    for (let i = 0; i < 16; i++)
      b.tri(seat(i / 16, 1), seat((i + 1) / 16, 1), [d * 0.35, h + 0.009, z + 0.114], dark)
    for (const k of [0.579, 0.893]) {
      b.grid(1, 7, (u, v) => seat(k + 0.026 * u, 0.18 + 0.674 * v, 0.007), [edge, 3])
    }
    // Inner cap on the belt line keeps the opposite door dark through glass.
    b.grid(
      20,
      2,
      (u, v) => {
        const q = shape.base(mix(wind + 0.117, trunk - 0.17, u), d * (0.995 - 0.123 * v))
        q[1] += 0.016 * Math.sin(v * Math.PI)
        return q
      },
      rubber
    )
  }
  const dash = shape.base(wind + 0.228, 0)[1] + 0.034
  b.grid(
    20,
    6,
    (u, v) => {
      const a = 2 * u - 1
      return [
        a * 0.701,
        dash + 0.024 * Math.sin(Math.PI * v) - 0.014 * a * a,
        wind + 0.084 + v * (-wind - 0.477) + 0.129 * a * a,
      ]
    },
    dark
  )
  const y = dash + 0.021,
    z = m === 1 ? -0.324 : -0.262
  b.grid(
    24,
    5,
    (u, v) => {
      const a = TAU * u,
        t = TAU * v
      const r = 0.147 + 0.017 * Math.cos(t)
      return [-0.345 + r * Math.cos(a), y + r * Math.sin(a), z + 0.017 * Math.sin(t) - 0.029 * Math.sin(a)]
    },
    rubber
  )
  b.beam([-0.473, y + 0.031, z], [-0.217, y + 0.031, z], 0.027, 0.029, dark)
  b.box(-0.345, y + 0.018, z, 0.112, 0.085, 0.044, rubber)
  driver(b, s, y, z)
  const mount = shape.pane(mix(s.p.roof[1], s.p.roof[2], 1 / 7), 0, -0.003)
  b.grid(
    10,
    1,
    (u, v) => [
      0.011 * Math.cos(u * TAU),
      mix(mount[1], height - 0.092, v),
      mount[2] + 0.011 * Math.sin(u * TAU) - 0.027 * v,
    ],
    rubber
  )
  b.box(0, height - 0.094, mount[2] - 0.029, 0.216, 0.056, 0.026, dark)
}

function exterior(b: Batch, s: Shell, shape: ReturnType<typeof canopy>) {
  const {
    m,
    p: {
      roof: [wind, , back, trunk],
    },
  } = s
  // Wiper blades park on the lower windscreen. Follow its compound curve
  // rather than running a straight bar through the glass.
  for (const [root, tip] of [
    [-0.063, -0.804],
    [0.793, -0.05],
  ]) {
    const blade = (u: number, v: number, lift: number) =>
      shape.pane(wind + 0.074 + 0.027 * u * u + 0.009 * v, mix(root, tip, u), lift)
    b.grid(15, 1, (u, v) => blade(u, v, 0.007), rubber)
    b.grid(15, 1, (u, v) => blade(u, 1, 0.002 + v * 0.007), gap)
    b.grid(
      10,
      1,
      (u, v) =>
        shape.pane(wind + 0.031 + 0.054 * u + 0.011 * v, mix(root + 0.079, mix(root, tip, 0.525), u), 0.009),
      darkMetal
    )
  }
  if (m === 0) {
    const z = back - 0.152
    const fin = (u: number, v: number) => {
      const a = TAU * u
      const p = shape.pane(
        z + 0.106 * Math.cos(a) * (1 - 0.95 * v) + 0.072 * v,
        0.048 * Math.sin(a) * (1 - 0.97 * v)
      )
      p[1] += 0.083 * v - 0.002
      return p
    }
    b.grid(14, 5, fin, carbon)
  } else if (m === 2) {
    // Slats sit on two narrow runners with an open gap between each pair.
    for (const d of [-1, 1])
      b.grid(
        16,
        1,
        (u, v) => shape.pane(mix(back + 0.031, trunk - 0.037, u), d * (0.76 + v * 0.031), 0.011),
        rubber
      )
    for (let i = 0; i < 6; i++) {
      const t = mix(back + 0.049, trunk - 0.109, i / 5)
      const vane = (u: number, v: number, rise = 0): V => {
        const a = 2 * u - 1
        const p = shape.pane(t + v * 0.094, a * (0.805 - 0.012 * v), 0.011 + v * 0.039 + rise)
        p[1] += 0.012 * (1 - a * a)
        return p
      }
      b.grid(18, 2, vane, carbon)
      b.grid(18, 1, (u, v) => vane(u, 1, -0.012 * v), darkMetal)
      for (const edge of [0, 1]) b.tri(vane(edge, 0), vane(edge, 1), vane(edge, 1, -0.043), rubber)
    }
  }
}

export function cabin(b: Batch, windows: Batch, s: Shell) {
  const shape = canopy(s)
  roof(b, windows, s, shape)
  for (const d of [-1, 1]) sideGlass(b, windows, s, shape, d)
  interior(b, s, shape)
  exterior(b, s, shape)
}
