import { isRoadster } from '../game/catalog'
import { clamp, mix, smooth, TAU } from '../game/math'
import { cabinMounts, helmetRadii, mirrorMount, wheelMount, wheelProfile } from './carProfile'
import { alloy, cabinWell, carbon, curve, darkMetal, gap, mirror, paint, rubber, type Shell } from './carShell'
import { dashboardCowl, dashboardEdge } from './dashboard'
import { helmetTrim, openInterior, openSeat, suitedDriver } from './roadsterCabin'
import { windscreen, wiperBlades } from './windscreen'
import { mul, type Batch, type Surface, type V } from './mesh'

const glass: Surface = [0x182436, 16]
const heated: Surface = [0x182436, 17]
const pillar: Surface = [0x080c16, 2]

// The centre rail sweeps from the scuttle to the trunk. Curving each
// transverse section in both plan and elevation wraps the windscreen
// around the A-pillars. Its endpoints sit on the actual bonnet surface.
export function canopy(s: Shell) {
  const { p, m, top } = s
  const {
    height: H,
    roof: [wind, a, b, trunk],
  } = p
  const wedge = m === 1 || m === 5 || m === 7,
    classic = m === 2,
    hatch = m === 3
  const apex = mix(a, b, hatch ? 0.29 : classic ? 0.54 : 0.43)
  const spine = curve(
    [wind, top(wind, 0)[1], hatch ? 0.735 : wedge ? 0.442 : 0.61],
    [a, H - (classic ? 0.055 : 0.041), wedge ? 0.211 : 0.266],
    [apex, H, 0],
    [b, H - (wedge ? 0.017 : 0.035), hatch ? -0.223 : wedge ? -0.115 : -0.171],
    [trunk, top(trunk, 0)[1], hatch ? -0.94 : wedge ? -0.153 : classic ? -0.345 : -0.232]
  )
  const bow = curve(
    [wind, wedge ? 0.235 : m === 4 ? 0.05 : 0.152, -0.134],
    [apex, 0, -0.184],
    [trunk, hatch ? -0.081 : classic ? -0.149 : -0.192, -0.1]
  )
  const foot = (t: number) => (wedge ? 0.757 : 0.781) + 0.043 * Math.sin((Math.PI * (t - wind)) / (trunk - wind))
  const base = (t: number, u: number, lift = 0) => top(t + bow(t) * u * u, u * foot(t), lift)
  // Keep the bottom of the side window and the rolled outer shoulder on
  // the same transverse section of the painted shell.
  const shoulder = (t: number, v: number) => top(t + bow(t), mix(foot(t), 1, v))
  const pane = (t: number, u: number, lift = 0, q = base(t, u)): V => {
    const centre = top(t, 0)[1]
    const height = spine(t)
    const rise = clamp((height - centre) / (H - centre))
    const w = (hatch ? 0.674 : wedge ? 0.574 : classic ? 0.607 : 0.618) + 0.015 * Math.cos((t - apex) * 2.4)
    const crown = (classic ? 0.027 : 0.034) * u * u + 0.036 * u ** 10
    return [mix(q[0], w * u, rise), height + mix(q[1] - centre, -crown, rise) + lift, q[2]]
  }
  const side = (t: number, v: number, lift = 0): V => {
    const lo = base(t, 1),
      hi = pane(t, 1, 0, lo)
    const arc = Math.sin(Math.PI * v) * clamp((hi[1] - lo[1]) * 4.5)
    return [mix(lo[0], hi[0], v) + 0.018 * arc + lift - 0.004 * v ** 6, mix(lo[1], hi[1], v), hi[2]]
  }
  // The exterior, interior seals and rain all use the same openings.
  // Both run in increasing Z, from bonnet to roof and from roof to hatch.
  const gasket = { border: 0.022, columns: 22 }
  const front = { ...gasket, start: wind + 0.051, end: a - 0.026, edge: 0.905 }
  const rear = { ...gasket, start: b + 0.029, end: trunk - 0.049, edge: hatch ? 0.889 : wedge ? 0.641 : 0.844 }
  // Locate the same point along the bowed side opening from a vehicle Z.
  const station = (z: number) => {
    let t = z
    for (let i = 0; i < 4; i++) t = z - bow(t)
    return Math.max(front.start, t)
  }
  return { base, pane, side, shoulder, front, rear, station }
}

function roof(b: Batch, windows: Batch, s: Shell, shape: ReturnType<typeof canopy>) {
  const {
    m,
    p: {
      roof: [wind, a, back, trunk],
    },
  } = s
  const { pane } = shape
  const open = isRoadster(m)
  const frame: Surface = m === 6 ? alloy : m === 7 ? carbon : paint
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
      frame
    )
  }
  const windshield = (lo: number, hi: number, front: boolean) => {
    const { start: u0, end: u1, edge, border, columns } = front ? shape.front : shape.rear
    const seal = edge + border
    span(windows, u0, u1, -edge, edge, 16, columns, front || m === 1 || m === 5 ? glass : heated)
    span(b, lo, u0, -edge, edge, 2, columns, rubber)
    if (!open) span(b, u1, hi, -edge, edge, 2, columns, rubber)
    for (const d of [-1, 1]) {
      for (const [z0, z1, n] of [
        [lo, u0, 2],
        [u0, u1, 16],
        [u1, hi, 2],
      ]) {
        span(b, z0, z1, d * edge, d * seal, n, 1, rubber)
        span(b, z0, z1, d * seal, d, n, front ? 3 : 5, frame)
        if (open) {
          // Return the exposed sides to the pane. There is no door glass
          // above the shoulder, so both sides of the A-pillars are visible.
          const rail = (u: number) => mix(z0, z1, u)
          b.grid(n, 1, (u, v) => pane(rail(u), d, -0.022 * v), frame)
          b.grid(n, 1, (u, v) => pane(rail(u), d * edge, -0.022 * v), rubber)
          b.grid(n, 3, (u, v) => pane(rail(u), d * mix(edge, 1, v), -0.022), rubber)
        } else fold(z0, z1, d, n)
      }
    }
  }
  windshield(wind, a, true)
  if (open) {
    const { edge, columns, end } = shape.front
    const lip = (u: number) => 0.004 * (1 - (2 * u - 1) ** 8)
    b.grid(columns, 2, (u, v) => pane(mix(end, a, v), (2 * u - 1) * edge, lip(u) * v), frame)
    b.grid(columns, 2, (u, v) => pane(mix(end, a, v), (2 * u - 1) * edge, -0.022 * v), rubber)
    b.grid(columns, 2, (u, v) => pane(a, (2 * u - 1) * edge, mix(-0.022, lip(u), v)), frame)
    for (const d of [-1, 1]) b.grid(4, 2, (u, v) => pane(a, d * mix(edge, 1, u), -0.022 * v), frame)
    return
  }
  windshield(back, trunk, false)
  span(b, a, back, -1, 1, 14, 32, m === 5 ? carbon : paint)
  for (const d of [-1, 1]) {
    fold(a, back, d, 14)
    b.grid(18, 1, (u, v) => pane(mix(a, back, u), d * (0.922 + v * 0.012), 0.0025), rubber)
  }
}

// The same raked rails locate the outside glass and the inner window seals.
export function sideWindow(s: Shell, shape: ReturnType<typeof canopy>, d: number) {
  const {
    m,
    p: {
      roof: [wind, , , trunk],
    },
  } = s
  const start = wind + [0.19, 0.229, 0.178, 0.19, 0.164, 0.238][m]
  const end = trunk - [0.416, 0.602, 0.472, 0.339, 0.523, 0.615][m]
  const split = [0.486, 0.191, 0.617, 0.451, 0.701, 0.219][m]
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
  const frame = (t: number, v: number, dx = 0): V => {
    const { lower, upper } = bounds(t)
    return side(t, mix(lower, upper, v), dx)
  }
  const opening = start + 0.018,
    closing = end - 0.018
  const post = split + (m === 1 || m === 5 ? 0.035 : m === 3 ? 0.094 : 0.061)
  return { start, end, split, opening, closing, post, low: 0.034, high: 0.952, frame, side, bounds }
}

function sideGlass(b: Batch, windows: Batch, s: Shell, shape: ReturnType<typeof canopy>, d: number) {
  const {
    m,
    p: {
      roof: [wind, , , trunk],
    },
  } = s
  const { start, end, split, opening, closing, post, low, high, frame, side, bounds } = sideWindow(s, shape, d)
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
    cover(windows, low, high, 5, surf)
    cover(b, 0, low, 1, m === 2 ? darkMetal : gap)
    cover(b, high, 1, 1, gap)
  }
  const rails = [start, opening, split, post, closing, end]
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

export function rearMirrorMount(shape: ReturnType<typeof canopy>, model: number) {
  const [x, , z] = cabinMounts[model].rearMirror
  const mount = mirrorMount(model, 0)
  const t = z - 0.004,
    q = x / 0.645
  const anchor = shape.pane(t, q, -0.012)
  const stem = mount.point(0, 0.018, -0.006)
  return { t, q, anchor, stem, mount }
}

// Seen through the external glazing only. The first-person view uses its
// own cockpit, and the same parked car in the showroom has empty seats.
export function driver(b: Batch, m: number) {
  const open = isRoadster(m)
  const {
    helmet: [x, y, z],
    eye,
  } = cabinMounts[m]
  const [rx, ry, rz] = helmetRadii
  const suit: Surface = [0x1c222e, 24]
  const shell: Surface = [m === 6 ? 0xd9d8c7 : m === 7 ? 0x4b5264 : 0x9aa2ae, 24]
  const visor: Surface = [0x0a1423, 25]
  const stripe: Surface = [[0x2e637d, 0xc53e48, 0x3755a0, 0x17b792, 0xe8581a, 0x9448d1, 0x27bbbb, 0xe3ee1b][m], 24]
  const cap = (a: number, t: number, lift = 0): V => {
    const r = Math.cos(t),
      h = Math.sin(t)
    const jaw = smooth(-0.06, -0.64, h) * Math.max(0, Math.cos(a)) ** 3
    return [
      x + (rx + lift) * r * Math.sin(a),
      y + (ry + (open ? lift : 0)) * h,
      z - (rz + lift) * r * Math.cos(a) - 0.047 * jaw,
    ]
  }
  const steps = open ? 24 : 20
  b.grid(steps, 12, (u, v) => cap(u * TAU, mix(-1.12, 1.483, v)), shell)
  for (const t of [-1.12, 1.483])
    for (let i = 0; i < steps; i++) {
      b.tri(
        cap((i * TAU) / steps, t),
        cap(((i + 1) * TAU) / steps, t),
        [x, y + ry * Math.sign(t), z],
        open && t > 0 ? shell : suit
      )
    }
  const shield = (u: number, v: number, lift: number) => {
    const a = u * 2 - 1
    return cap(a * 1.325, mix((open ? -0.16 : -0.09) + 0.172 * a * a, 0.455 - 0.064 * a * a, v), lift)
  }
  b.grid(14, 4, (u, v) => shield(u, v, 0.008), visor)
  for (const e of [0, 1]) b.grid(14, 1, (u, v) => shield(u, e + 0.089 * (2 * e - 1) * v, 0.008 - 0.011 * v), suit)
  if (open) helmetTrim(b, m, cap, suit, stripe)
  else {
    b.grid(20, 1, (u, v) => cap(TAU * u, -0.519 + 0.118 * v, 0.003), stripe)
    b.grid(10, 5, (u, v) => cap((u - 0.5) * 0.32, mix(0.51, 1.479, v), 0.003), stripe)
  }
  // Collar, shoulders and gauntlets follow the wheel and seat in each car.
  const shoulderZ = eye[2] + 0.025
  if (open) suitedDriver(b, m, shoulderZ, suit, stripe)
  const { radius, tilt, y: height, z: reach } = wheelMount(m)
  const wheelY = eye[1] + height
  const wheelZ = eye[2] + reach
  b.tube([x, y - 0.267, shoulderZ], [x, y - 0.082, z], 0.126, suit, 10, 0.083)
  b.tube([x - 0.158, y - 0.238, shoulderZ], [x + 0.158, y - 0.238, shoulderZ], 0.101, suit, 10)
  for (const d of [-1, 1]) {
    const shoulder: V = [x + 0.167 * d, y - 0.217, shoulderZ]
    const hand: V = [x + 0.95 * radius * d, wheelY + 0.04, wheelZ + 0.04 * Math.tan(tilt)]
    const elbow: V = [x + 0.206 * d, (shoulder[1] + hand[1]) / 2 - 0.145, (shoulderZ + hand[2]) / 2 + 0.02]
    b.tube(shoulder, elbow, 0.077, suit, 8, 0.064)
    b.tube(elbow, hand, 0.064, suit, 8, 0.037)
    if (open) {
      const sleeve = (t: number): V => [
        mix(shoulder[0], elbow[0], t),
        mix(shoulder[1], elbow[1], t),
        mix(shoulder[2], elbow[2], t),
      ]
      const cuff = (t: number): V => [
        mix(elbow[0], hand[0], t),
        mix(elbow[1], hand[1], t),
        mix(elbow[2], hand[2], t),
      ]
      b.tube(sleeve(0.224), sleeve(0.311), 0.077, stripe, 8, 0.075, false)
      b.tube(cuff(0.683), cuff(0.93), 0.051, suit, 8, 0.043)
      b.tube(cuff(0.69), cuff(0.747), 0.053, stripe, 8, 0.051, false)
      b.tube(
        [hand[0], hand[1] - 0.01, hand[2] + 0.015],
        [hand[0] - d * 0.039, hand[1] + 0.012, hand[2] + 0.018],
        0.024,
        suit,
        8,
        0.015
      )
    }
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

// Shared shell for the exterior seat and the trimmed bucket seen over the
// driver's shoulder. The thinner head pad reclines behind the helmet.
export function seatProfile(s: Shell, shape: ReturnType<typeof canopy>, d: number) {
  const x = d * 0.35
  const z = [0.237, 0.087, 0.275, 0.218, 0.313, 0.134, 0.261, 0.126][s.m]
  const recline = 0.096
  const height = s.p.height - 0.122
  const h = isRoadster(s.m) ? height : Math.min(height, shape.pane(z + 0.148 + recline, 0.737)[1] - 0.037)
  const crown: V = [x, h + 0.009, z + 0.114 + recline]
  const point = (u: number, v: number, lift = 0): V => {
    const a = u * TAU
    const shoulder = smooth(0.74, 0.505, v)
    const neck = smooth(0.12, 0.65, v)
    const taper = 1 - 0.35 * v ** 12
    return [
      x + ((0.11 + 0.12 * shoulder) * taper + lift) * Math.cos(a),
      mix(h - 0.412, h, v),
      z +
        0.114 * v +
        recline * neck +
        ((0.075 - 0.03 * neck) * taper + lift) * Math.sin(a) -
        0.083 * shoulder * Math.cos(a) ** 2,
    ]
  }
  return { x, z, h, crown, point }
}

function closedInterior(b: Batch, s: Shell, shape: ReturnType<typeof canopy>) {
  const {
    m,
    p: {
      roof: [wind, , , trunk],
    },
  } = s
  b.grid(
    32,
    24,
    (u, v) => {
      const z = mix(wind + 0.027, trunk - 0.03, u)
      const lift = 0.004 + 0.008 * smooth(0.1, 0.6, z) * smooth(trunk - 0.02, trunk - 0.15, z)
      return cabinWell(s, shape.base(z, (v * 2 - 1) * 0.979, lift), true)
    },
    gap
  )
  const edge = [0x5c6877, 0x9b2636, 0x435899, 0x259080, 0xa54421, 0x7946bf][m]
  for (const d of [-1, 1]) {
    const { point: seat, crown } = seatProfile(s, shape, d)
    const cover: Surface = [0x272733, 26]
    b.grid(16, 9, seat, cover)
    for (let i = 0; i < 16; i++) b.tri(seat(i / 16, 1), seat((i + 1) / 16, 1), crown, cover)
    for (const k of [0.579, 0.893]) {
      b.grid(1, 7, (u, v) => seat(k + 0.026 * u, 0.18 + 0.674 * v, 0.005), [edge, 26])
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
  // Only the cap, demisters and rolled instrument hood are visible from
  // outside. Sample the driver's mould at a lower density through the tint.
  const { top } = dashboardEdge({ model: m, glass: shape, tub: null })
  const { cowl, arc } = dashboardCowl(m, shape, top)
  const pad: Surface = [m === 2 || m === 4 ? 0x462f2b : 0x292c38, 3]
  b.grid(40, 6, cowl, pad)
  b.grid(40, 2, arc, pad)
  b.grid(
    40,
    1,
    (u, v) => {
      const [x, y, z] = arc(u, 1)
      return [x, y - v * 0.164, z - v * 0.018]
    },
    rubber
  )
  for (const d of [-1, 1]) {
    b.grid(12, 1, (u, v) => cowl(0.5 + d * (0.027 + u * 0.212), 0.15 + v * 0.064, 0.002), gap)
    for (let i = 0; i < 8; i++)
      b.grid(
        1,
        2,
        (u, v) => cowl(0.5 + d * (0.362 + 0.01 * i + 0.006 * u - 0.011 * v), 0.227 + 0.126 * v, 0.002),
        gap
      )
  }
}

function controls(b: Batch, s: Shell, shape: ReturnType<typeof canopy>) {
  const { m } = s
  const { eye } = cabinMounts[m]
  const mount = wheelMount(m)
  const y = eye[1] + mount.y,
    z = eye[2] + mount.z
  const { point, scale } = wheelProfile(m)
  const cos = Math.cos(mount.tilt),
    sin = Math.sin(mount.tilt)
  const rim = (u: number, v: number, bias = 0): V => {
    const [px, py, pz] = point(TAU * u, TAU * v, bias)
    return [eye[0] + px * scale, y + (py * cos - pz * sin) * scale, z + (py * sin + pz * cos) * scale]
  }
  const dark: Surface = [0x272733, 3]
  if (isRoadster(m)) {
    // The open cockpit exposes the wheel in the showroom. Pick up the
    // leather, grip panels and centre marker on the same physical rim.
    const classic = m === 6
    const marker: Surface = classic ? [0xf0c189, 3] : [0xe0ff08, 6, 0.81]
    b.grid(36, 8, rim, classic ? [0x8b3924, 3] : dark)
    for (const t of [0, 0.5]) {
      const span = classic ? 0.151 : 0.226
      b.grid(8, 8, (u, v) => rim(t + span * (u - 0.5), v, 0.0018), classic ? [0x4a211b, 3] : carbon)
    }
    b.grid(2, 8, (u, v) => rim(0.25 + (u - 0.5) * 0.016, v, 0.002), marker)
    const spoke = m === 6 ? alloy : carbon
    const boss: V = [eye[0], y, z - 0.025]
    for (const a of [0.064, Math.PI - 0.064, Math.PI * 1.5]) {
      const [px, py, pz] = point(a, 0)
      const end: V = [
        eye[0] + 0.9 * px * scale,
        y + (py * cos - pz * sin) * scale,
        z + (py * sin + pz * cos) * scale,
      ]
      b.beam(boss, end, 0.031, 0.023, spoke)
      const insert = (t: number): V => [
        mix(boss[0], end[0], t),
        mix(boss[1], end[1], t),
        mix(boss[2], end[2], t) + 0.015,
      ]
      b.beam(insert(0.39), insert(0.85), 0.009, 0.007, classic ? gap : marker)
    }
    b.tube(boss, [eye[0], y, z + 0.009], 0.054, classic ? [0x632c22, 3] : darkMetal, 16, 0.048)
    b.ring([eye[0], y, z + 0.01], 0.041, 0.036, spoke, 16)
    b.tube([eye[0], y, z + 0.009], [eye[0], y, z + 0.017], 0.036, rubber, 16, 0.032)
    b.ring([eye[0], y, z + 0.018], 0.025, 0.023, marker, 16)
    b.tube(boss, [eye[0], y - 0.071, z - 0.239], 0.039, rubber, 12, 0.061)
  } else {
    b.grid(24, 5, rim, rubber)
    b.beam([eye[0] - mount.radius, y, z], [eye[0] + mount.radius, y, z], 0.027, 0.029, dark)
    b.box(eye[0], y, z, 0.112, 0.085, 0.044, rubber)
  }
  driver(b, m)
  const { stem, anchor, t, q, mount: mirror } = rearMirrorMount(shape, m)
  b.tube(stem, anchor, 0.008, rubber, 12, 0.009)
  b.tube(anchor, shape.pane(t, q, -0.001), 0.012, rubber, 12, 0.018)
  b.oriented(
    mirror.point(0, 0, 0),
    mul(mirror.right, 0.216),
    mul(mirror.up, 0.056),
    mul(mirror.normal, 0.026),
    dark
  )
}

// A roof extension follows the RS hatch hinge, then kicks up over the
// rear window. Its lower skin carries the high stop lamp in the trailing edge.
function hatch(b: Batch, shape: ReturnType<typeof canopy>, back: number) {
  const { pane, rear } = shape
  const wing = (q: number, t: number, depth: number): V => {
    const p = pane(back - 0.154 * (1 - Math.min(1, t * 3)), q)
    p[0] += q * (0.026 * t + 0.038 * Math.sin(t * Math.PI))
    p[1] += -0.005 + 0.038 * smooth(0, 0.29, t) + 0.038 * t ** 3 - depth * (0.023 + 0.014 * Math.sin(t * Math.PI))
    p[2] += Math.max(0, t * 1.5 - 0.5) * (0.368 - 0.035 * q * q)
    return p
  }
  for (const i of [0, 1]) {
    b.grid(24, 12, (u, v) => wing(u * 2 - 1, v, i), i ? carbon : paint)
    b.grid(12, 2, (u, v) => wing(2 * i - 1, u, v), carbon)
  }
  b.grid(24, 2, (u, v) => wing(u * 2 - 1, 1, v), carbon)
  b.grid(
    12,
    2,
    (u, v) => {
      const p = wing((2 * u - 1) * 0.325, 1, 0.18 + 0.64 * v)
      p[2] += 0.002
      return p
    },
    [0xff1a29, 7, 1.94]
  )
  // The side blades sit on the C pillars, outside the heated glass.
  for (const d of [-1, 1]) {
    const stay = (u: number, v: number, q: number): V => {
      const a = pane(back + 0.015 + 0.235 * u, d * q, -0.008)
      const z = wing(d * q, 0.345 + 0.612 * u, 0.91)
      return [mix(a[0], z[0], v), mix(a[1], z[1], v), mix(a[2], z[2], v)]
    }
    for (const e of [0, 1]) {
      b.grid(12, 4, (u, v) => stay(u, v, 0.925 + e * 0.043), e ? paint : carbon)
      b.grid(2, 4, (u, v) => stay(e, v, 0.925 + u * 0.043), carbon)
    }
  }
  // Park the single rear wiper along the curve of the glass. Offset it
  // towards the rear as well as upwards on the steeply sloped window.
  const wipe = (x: number, t: number, lift: number) => {
    const p = pane(rear.end - t, x, lift)
    p[2] += lift
    return p
  }
  const spindle = wipe(0.045, -0.021, 0.025)
  b.tube(wipe(0.045, -0.021, -0.004), spindle, 0.024, rubber, 12, 0.02)
  b.beam(spindle, wipe(-0.366, 0.059, 0.021), 0.024, 0.016, carbon)
  b.grid(20, 2, (u, v) => wipe(-0.71 + u * 0.681, 0.054 + 0.014 * v, 0.015), rubber)
  b.grid(20, 2, (u, v) => wipe(-0.71 + u * 0.681, 0.061, 0.002 + 0.014 * v), gap)
}

function exterior(b: Batch, s: Shell, shape: ReturnType<typeof canopy>) {
  const {
    m,
    p: {
      roof: [, , back, trunk],
    },
  } = s
  wiperBlades(b, windscreen(m, shape))
  if (m === 3) hatch(b, shape, back)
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
  if (isRoadster(s.m)) {
    openInterior(b, s)
    for (const d of [-1, 1]) openSeat(b, s.m, seatProfile(s, shape, d))
  } else {
    for (const d of [-1, 1]) sideGlass(b, windows, s, shape, d)
    closedInterior(b, s, shape)
  }
  controls(b, s, shape)
  exterior(b, s, shape)
}
