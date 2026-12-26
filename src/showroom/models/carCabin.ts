import { isRoadster } from '../../game/catalog'
import { clamp, mix, smooth, TAU } from '../../game/math'
import { cabinMounts, mirrorMount, wheelMount, wheelProfile } from '../../graphics/carProfile'
import { alloy, carbon, curve, darkMetal, gap, mirror, paint, rubber, roadsterTub, type Shell } from './carShell'
import { closedInterior } from './coupeInterior'
import { openInterior, openSeat, roadsterFrame, roadsterGlass } from './roadsterCabin'
import { windscreenTrim } from './windscreenTrim'
import { type Batch, type Surface, type V } from '../../graphics/mesh'

const glass: Surface = [0x182436, 16]
const heated: Surface = [0x182436, 17]
const pillar: Surface = [0x151820, 3]

// The centre rail sweeps from the scuttle to the trunk. Curving each
// transverse section in both plan and elevation wraps the windscreen
// around the A-pillars. Its endpoints sit on the actual bonnet surface.
export function canopy(s: Shell) {
  const { p, m, top } = s
  const {
    roof: [wind, a, b, trunk],
  } = p
  const wedge = m === 1 || m === 5 || m === 7,
    classic = m === 2,
    hatch = m === 3
  const H = p.height + [0.009, 0.022, 0.036, 0.046, 0.032, 0.037, 0.006, 0.015][m]
  const apex = mix(a, b, hatch ? 0.39 : classic ? 0.54 : m === 0 ? 0.59 : wedge ? 0.484 : 0.43)
  const frontSlope = wedge ? 0.243 : 0.297
  const backSlope = hatch ? -0.224 : wedge ? -0.127 : m === 0 ? -0.128 : -0.174
  const startH = H - (classic ? 0.055 : 0.041)
  const rearH = H - (m === 0 ? 0.014 : wedge ? 0.015 : 0.028)
  const windSlope = (startH - top(wind, 0)[1]) / (a - wind)
  const hatchSlope = (top(trunk, 0)[1] - rearH) / (trunk - b)
  // A hatchback needs a short return at the header and at the hatch
  // itself. Carrying the steep hatch angle through the full roof span
  // creates a second high spot above the rear seats.
  const crownRail: [number, number, number][] = hatch
    ? [
        [a + 0.159, H - 0.012, 0.058],
        [apex, H, 0],
        [b - 0.124, H - 0.011, -0.033],
      ]
    : [[apex, H, 0]]
  const spine = curve(
    [wind, top(wind, 0)[1], 1.5 * windSlope - 0.5 * frontSlope + 0.017],
    [a, startH, frontSlope],
    ...crownRail,
    [b, rearH, backSlope],
    [trunk, top(trunk, 0)[1], 1.5 * hatchSlope - 0.5 * backSlope - 0.015]
  )
  const bow = curve(
    [wind, wedge ? 0.284 : m === 4 ? 0.086 : 0.152, -0.134],
    [apex, 0, -0.184],
    [trunk, hatch ? -0.081 : classic ? -0.149 : wedge ? -0.224 : -0.193, -0.1]
  )
  const foot = (t: number) =>
    (m === 7 ? 0.72 : m === 6 ? 0.818 : wedge ? 0.757 : 0.781) +
    0.043 * Math.sin((Math.PI * (t - wind)) / (trunk - wind))
  const base = (t: number, u: number, lift = 0) => top(t + bow(t) * u * u, u * foot(t), lift)
  // Keep the bottom of the side window and the rolled outer shoulder on
  // the same transverse section of the painted shell.
  const shoulder = (t: number, v: number) => top(t + bow(t), mix(foot(t), 1, v))
  const scuttle = wedge ? 0.092 : 0.051
  const saddle = m === 5 ? 0.158 : m === 1 || m === 4 ? 0.093 : 0.049
  const bridge = [0, 0.039, 0, 0, 0.007, 0.048, 0, 0.024][m]
  const sill = [0.009, 0.044, 0, 0, 0.059, 0.076, 0, 0][m]
  const screen = isRoadster(m) ? roadsterGlass(s, base, scuttle) : null
  // The backlight bridges both high rear wheel housings. Project its
  // side rails from the windscreen and trunk contacts, so that the high
  // point of a wheel arch cannot push a second crest into the glass.
  const frontRail = base(wind, 1)[1] - top(wind, 0)[1]
  const backRail = base(trunk, 1)[1] - top(trunk, 0)[1]
  const pane = (t: number, u: number, lift = 0, sample?: V): V => {
    if (screen) return screen(t, u, lift)
    const q = sample ?? base(t, u)
    const centre = top(t, 0)[1]
    const height = spine(t)
    const rise = clamp((height - centre) / (H - centre))
    const w = (hatch ? 0.698 : wedge ? 0.584 : classic ? 0.632 : 0.631) + 0.015 * Math.cos((t - apex) * 2.4)
    const edge = u === 1 ? q : base(t, 1)
    const crown = classic ? 0.063 : 0.07
    const uWind = clamp((t - wind) / (a - wind))
    const shoulder = (wedge ? 0.016 : 0) * uWind * (1 - uWind) ** 2
    const ledge = mix(frontRail, backRail, smooth(wind, trunk, t))
    const rail = mix(ledge, -crown, rise) + shoulder
    const v = u * u
    const arch = smooth(wind, wind + scuttle, t) * smooth(trunk, trunk - saddle, t)
    // Reference only the side rails. Following every transverse
    // variation of the bonnet would stamp its bulges into the glass.
    const relief = t < a ? bridge * (1 - smooth(wind, a, t)) : t > b ? sill * smooth(b, trunk, t) : 0
    const r = 0.021 * rise ** 2
    const blend = (wedge || m === 4 ? 0.013 : 0) * (1 - rise)
    const curveY = rail * v + r * (v - v ** 5) + blend * (v - v ** 3) + relief * (1 - v)
    const breadth = mix(edge[0], w, rise)
    const x = breadth * u * (1 + 0.025 * (1 - v) * (1 - rise))
    return [mix(q[0], x, arch), height + mix(q[1] - centre, curveY, arch) + lift, q[2]]
  }
  // The glazing and both sets of seals revisit the same sections many
  // times for their normals. Share the two rails only for this build.
  const rails = new Map<number, [V, V]>()
  const side = (t: number, v: number, lift = 0): V => {
    let ends = rails.get(t)
    if (!ends) {
      const basePoint = base(t, 1)
      ends = [basePoint, pane(t, 1, 0, basePoint)]
      rails.set(t, ends)
    }
    const [lo, hi] = ends
    const arc = Math.sin(Math.PI * v) * clamp((hi[1] - lo[1]) * 4.5)
    return [
      mix(lo[0], hi[0], v) + 0.018 * arc + lift - 0.004 * v ** 6 * smooth(0, 0.071, hi[1] - lo[1]),
      mix(lo[1], hi[1], v),
      hi[2],
    ]
  }
  // The exterior, interior seals and rain all use the same openings.
  // Both run in increasing Z, from bonnet to roof and from roof to hatch.
  const gasket = { border: 0.022, columns: 22 }
  const front = {
    ...gasket,
    start: wind + scuttle,
    end: a - (screen ? 0.041 : 0.026),
    edge: m === 6 ? 0.916 : m === 7 ? 0.91 : 0.905,
  }
  const rear = { ...gasket, start: b + 0.029, end: trunk - saddle, edge: hatch ? 0.889 : wedge ? 0.641 : 0.844 }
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
  if (isRoadster(m)) return roadsterFrame(b, windows, s, shape, glass)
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
    const { start: u0, end: u1, edge, border, columns } = front ? shape.front : shape.rear
    const seal = edge + border
    span(windows, u0, u1, -edge, edge, 16, columns, front || m === 1 || m === 5 ? glass : heated)
    span(b, lo, u0, -edge, edge, 2, columns, rubber)
    span(b, u1, hi, -edge, edge, 2, columns, rubber)
    for (const d of [-1, 1]) {
      // A raised bead seals the curved windscreen against the header.
      // On the classic GT the outer trim is rolled stainless steel.
      b.grid(
        16,
        4,
        (u, v) => pane(mix(u0, u1, u), d * (edge + border * v), 0.001 + 0.007 * Math.sin(v * Math.PI)),
        m === 2 ? alloy : rubber
      )
      const t = d < 0 ? u0 : u1
      b.grid(
        columns,
        4,
        (u, v) => pane(t + d * 0.014 * v, (2 * u - 1) * edge, 0.001 + 0.005 * Math.sin(Math.PI * v)),
        m === 2 ? alloy : rubber
      )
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
  const start = wind + [0.204, 0.225, 0.19, 0.231, 0.189, 0.232][m]
  const end = trunk - [0.427, 0.599, 0.516, 0.414, 0.523, 0.597][m]
  const split = [0.486, 0.191, 0.617, 0.451, 0.701, 0.219][m]
  const frontRadius = [0.0065, 0.002, 0.014, 0.023, 0.008, 0.003][m]
  const rearRadius = [0.015, 0.012, 0.042, 0.06, 0.011, 0.021][m]
  const side = (t: number, v: number, dx = 0) => {
    // Rake the B pillar into the roof and taper the rear quarter glass.
    const post = smooth(start, split, t) * smooth(end, split, t)
    // Round the two vertical ends, including the steel that curls into
    // each seal. The opening, the gasket and the return all share this
    // curve. It dies out at the sill and the roof rail.
    const nose = 1 - smooth(0.023, 0.154, Math.abs(t - start))
    const tail = 1 - smooth(0.023, 0.184, Math.abs(t - end))
    let offset = 0
    if (nose || tail) {
      const { lower, upper } = bounds(clamp(t, start, end))
      const q = clamp((v - lower) / (upper - lower))
      const arc = (Math.sqrt(4 * q * (1 - q) + 0.092) - Math.sqrt(0.092)) / (Math.sqrt(1.092) - Math.sqrt(0.092))
      offset = (tail * rearRadius - nose * frontRadius) * arc
      if (offset !== 0) {
        const shifted = bounds(clamp(t + offset, start, end))
        v = mix(shifted.lower, shifted.upper, q)
      }
    }
    return mirror(d, shape.side(t + offset + post * (v - 0.23) * (m === 2 ? -0.037 : 0.055), v, dx))
  }
  // The gasket, glass, window frame and each of their normal samples use
  // the same window heights. Cache these only while building this side.
  const sections = new Map<number, { lower: number; upper: number }>()
  const bounds = (t: number) => {
    const known = sections.get(t)
    if (known) return known
    const h = Math.max(0.046, shape.pane(t, 1)[1] - shape.base(t, 1)[1])
    const nose = smooth(start + 0.116, start, t)
    const tail = smooth(end - (m === 3 ? 0.422 : 0.28), end, t)
    const lower = clamp(
      ((m === 3 ? 0.031 : m === 2 ? 0.023 : 0.018) +
        0.011 * nose +
        (m === 3 ? 0.011 : m === 2 ? 0.021 : 0.034) * tail) /
        h,
      0.02,
      0.44
    )
    const upper =
      1 -
      clamp(
        ((m === 3 ? 0.047 : m === 2 ? 0.036 : 0.026) +
          0.018 * nose +
          (m === 3 ? 0.117 : m === 2 ? 0.061 : 0.029) * tail) /
          h,
        0.06,
        0.45
      )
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
    const a = tip + Math.sign(t - tip) * 0.009
    const { lower, upper } = bounds(t)
    const n = Math.ceil(Math.abs(t - a) * 22)
    for (const [lo, hi, steps] of [
      [0, lower, 2],
      [lower, upper, 14],
      [upper, 1, 2],
    ]) {
      const panel = (u: number, v: number) => side(mix(a, t, u), mix(lo, hi, v))
      b.grid(n, steps, panel, paint)
      const edges = steps >= 4 ? steps * 2 : steps
      for (let k = 0; k < edges; k++) b.tri(side(tip, 0), panel(0, k / edges), panel(0, (k + 1) / edges), paint)
    }
  }
  corner(wind, start)
  corner(trunk, end)
  const glassBay = (from: number, to: number, n: number, surf: Surface) => {
    const along = (u: number) => mix(from, to, d > 0 ? 1 - u : u)
    const cover = (batch: Batch, lo: number, hi: number, k: number, material: Surface) =>
      batch.grid(n, k, (u, v) => frame(along(u), mix(lo, hi, v)), material)
    cover(windows, low, high, 12, surf)
    for (const upper of [false, true]) {
      const edge = upper ? high : low,
        width = upper ? 1 - high : -low
      const bead: Surface = m === 2 ? [0xb8b6b0, 5] : m === 1 || m === 5 ? pillar : darkMetal
      // A single folded seal. The bright lip and black backing share
      // their vertices. Fit the cross-section to the available height at
      // each pillar so the polished edge never turns inside out.
      const section = [
        [0, 0],
        [0.138, 0.00165],
        [0.334, 0.00391],
        [0.557, 0.00476],
        [0.823, 0.00454],
        [1, 0],
        [1, -0.013],
        [0, -0.013],
        [0, 0],
      ]
      const tapers = new Map<number, number>()
      for (let j = 1; j < section.length; j++) {
        const [s0, h0] = section[j - 1],
          [s1, h1] = section[j]
        b.grid(
          n,
          1,
          (u, v) => {
            const t = along(u)
            let taper = tapers.get(t)
            if (taper === undefined) {
              const rise = Math.abs(frame(t, edge + width)[1] - frame(t, edge)[1])
              taper = clamp(rise / 0.011, 0.093, 1)
              tapers.set(t, taper)
            }
            const lift = mix(h0, h1, v)
            return frame(t, edge + width * mix(s0, s1, v), lift * Math.max(lift < 0 ? 0.54 : 0, taper))
          },
          j === 4 || j === 5 ? bead : rubber
        )
      }
    }
    if (m === 3 && from === post) {
      // A tubular brace inside the hatch, clear of the glass. Its feet
      // sit on the lower sill and the underside of the cantrail.
      const roll = (u: number, v: number, r = 1) => {
        const size = r * (1 + 0.47 * (1 - smooth(0, 0.051, Math.min(v, 1 - v))))
        const t = 0.832 - 0.61 * v + 0.033 * size * Math.cos(u * TAU)
        return frame(mix(from, to, t), -0.047 + 1.106 * v, -0.036 + 0.018 * size * Math.sin(u * TAU))
      }
      for (const [a, z] of [
        [0, 0.055],
        [0.055, 0.945],
        [0.945, 1],
      ]) {
        b.grid(
          12,
          a ? (z === 1 ? 5 : 17) : 5,
          (u, v) => roll(u, mix(a, z, v)),
          a === 0.055 ? [0x26292e, 5] : darkMetal
        )
      }
      for (const v of [0, 1])
        for (let i = 0; i < 24; i++) b.tri(roll(i / 24, v), roll((i + 1) / 24, v), roll(0, v, 0), rubber)
    }
  }
  const rails = [start, opening, split, post, closing, end]
  const subdivisions = [2, 28, 4, 14, 2]
  for (let j = 0; j < rails.length - 1; j++) {
    const a = rails[j],
      z = rails[j + 1],
      n = subdivisions[j]
    for (const edge of [0, 1])
      b.grid(
        n,
        2,
        (u, v) => {
          // Continue the curvature of the A/C pillars across the narrow
          // rails. A straight chord here leaves a visible step in slope
          // even when both ends of the pressing meet at the same points.
          const t = mix(a, z, u)
          const { lower, upper } = bounds(t)
          return side(t, mix(edge ? upper : lower, edge, v))
        },
        paint
      )
    if (j === 1 || j === 3) glassBay(a, z, n, glass)
    else {
      const pillarFace = (u: number, v: number, h = 0) =>
        frame(mix(a, z, u), v, (j === 2 ? 0.003 : 0.0014) * Math.sin(u * Math.PI) + h)
      b.grid(n, 14, (u, v) => pillarFace(u, v), j === 2 ? pillar : rubber)
      if (j !== 2) {
        b.grid(n, 14, (u, v) => pillarFace(u, v, -0.016), rubber)
        for (const e of [0, 1]) {
          b.grid(1, 14, (u, v) => pillarFace(e, v, -0.016 * u), rubber)
          b.grid(n, 1, (u, v) => pillarFace(u, e, -0.016 * v), rubber)
        }
      }
      if (j === 2) {
        for (const e of [0, 1]) {
          b.grid(
            3,
            10,
            (u, v) => frame(mix(a, z, e + 0.118 * (1 - 2 * e) * u), v, 0.003 + 0.003 * Math.sin(u * Math.PI)),
            m === 2 ? alloy : rubber
          )
          b.grid(2, 10, (u, v) => frame(mix(a, z, e), v, -0.035 * u), rubber)
        }
        b.grid(2, 10, (u, v) => frame(mix(a, z, u), v, -0.035), rubber)
        for (const e of [0, 1])
          b.grid(n, 1, (u, v) => frame(mix(a, z, u), e, mix(0.003 * Math.sin(u * Math.PI), -0.035, v)), rubber)
      }
    }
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

// Both the coupe and the roadster upholstery follow the same bucket profile.
export function seatProfile(s: Shell, shape: ReturnType<typeof canopy>, d: number) {
  const x = d * 0.35
  const z = [0.237, 0.087, 0.275, 0.218, 0.313, 0.134, 0.261, 0.126][s.m]
  const recline = isRoadster(s.m) ? 0.096 : 0.074
  const height = s.p.height - [0.164, 0.156, 0.16, 0.18, 0.164, 0.158, 0.122, 0.098][s.m]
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

function controls(b: Batch, s: Shell) {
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
  // Three spokes with recessed inserts extend to the rim. The top
  // centre marker and inner stitch line are visible through the screen.
  const classic = m === 6
  const marker: Surface = classic ? [0xf0c189, 3] : m === 7 ? [0xe0ff08, 6, 0.81] : [0xb8babe, 5]
  b.grid(36, 8, rim, classic ? [0x8b3924, 3] : [0x35363b, 26])
  for (const t of [0, 0.5]) {
    const span = classic ? 0.151 : 0.226
    b.grid(8, 8, (u, v) => rim(t + span * (u - 0.5), v, 0.0018), classic ? [0x4a211b, 3] : carbon)
  }
  b.grid(2, 8, (u, v) => rim(0.25 + (u - 0.5) * 0.016, v, 0.002), marker)
  const spoke = m === 6 || m === 2 ? alloy : darkMetal
  const boss: V = [eye[0], y, z - 0.025]
  for (const a of [0.064, Math.PI - 0.064, Math.PI * 1.5]) {
    const [px, py, pz] = point(a, 0)
    // Land the spoke on the centre of the grip. The outer sample of
    // the mould includes the grip radius, also along the lower spoke.
    const end: V = [
      eye[0] + 0.899 * px * scale,
      y + (0.897 * py * cos - pz * sin) * scale,
      z + (0.897 * py * sin + pz * cos) * scale,
    ]
    b.beam(boss, end, 0.031, 0.023, spoke)
    const insert = (t: number): V => [
      mix(boss[0], end[0], t),
      mix(boss[1], end[1], t),
      mix(boss[2], end[2], t) + 0.015,
    ]
    b.beam(insert(0.39), insert(0.806), 0.009, 0.007, classic ? gap : marker)
  }
  b.tube(boss, [eye[0], y, z + 0.009], 0.054, classic ? [0x632c22, 3] : darkMetal, 16, 0.048)
  b.ring([eye[0], y, z + 0.01], 0.041, 0.036, spoke, 16)
  b.tube([eye[0], y, z + 0.009], [eye[0], y, z + 0.017], 0.036, rubber, 16, 0.032)
  b.ring([eye[0], y, z + 0.018], 0.025, 0.023, marker, 16)
  b.tube(boss, [eye[0], y - 0.071, z - 0.239], 0.039, rubber, 12, 0.061)
}

// A roof extension follows the RS hatch hinge, then kicks up over the
// rear window. Its lower skin carries the high stop lamp in the trailing edge.
function hatch(b: Batch, shape: ReturnType<typeof canopy>, back: number) {
  const { pane, rear } = shape
  const wing = (q: number, t: number, depth: number): V => {
    // A constant chord through the roof extension avoids a kink where
    // the spoiler leaves the roof. Only the thin trailing lip kicks up.
    const p = pane(back - 0.164, q)
    p[0] += q * (0.025 * t + 0.026 * Math.sin(Math.PI * t))
    p[1] +=
      -0.006 -
      0.029 * t +
      0.037 * smooth(0, 0.494, t) +
      0.042 * t ** 3 -
      depth * (0.023 + 0.01 * Math.sin(t * Math.PI))
    p[2] += t * (0.532 - 0.035 * q * q)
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
  b.tube(wipe(0.045, -0.021, -0.004), spindle, 0.024, rubber, 16, 0.02)
  b.tube(spindle, wipe(0.045, -0.021, 0.029), 0.011, darkMetal, 8)
  const elbow = wipe(-0.162, 0.026, 0.024)
  const joint = wipe(-0.365, 0.061, 0.019)
  b.beam(spindle, elbow, 0.024, 0.015, carbon)
  b.beam(elbow, joint, 0.015, 0.013, darkMetal)
  b.tube(wipe(-0.365, 0.061, 0.009), joint, 0.012, rubber, 12, 0.014)
  b.tube(joint, wipe(-0.365, 0.061, 0.021), 0.007, darkMetal, 8)
  // Moulded beam, flexible neck and a narrow rubber contact edge.
  const blade = [
    [-0.0006, 0],
    [0.0006, 0],
    [0.0014, 0.005],
    [0.0068, 0.008],
    [0.0068, 0.012],
    [0.005, 0.014],
    [-0.005, 0.014],
    [-0.0068, 0.012],
    [-0.0068, 0.008],
    [-0.0014, 0.005],
  ]
  for (let i = 0; i < blade.length; i++) {
    const [a, h] = blade[i],
      [z, k] = blade[(i + 1) % blade.length]
    const edge = (u: number, v: number) => wipe(-0.71 + 0.681 * u, 0.061 + mix(a, z, v), mix(h, k, v))
    const mat = i === 5 ? carbon : rubber
    b.grid(20, 1, edge, mat)
    for (const e of [0, 1]) b.tri(edge(e, 0), edge(e, 1), wipe(-0.71 + 0.681 * e, 0.061, 0.009), mat)
  }
}

function exterior(b: Batch, s: Shell, shape: ReturnType<typeof canopy>) {
  const {
    m,
    p: {
      roof: [, , back, trunk],
    },
  } = s
  windscreenTrim(b, s, shape)
  if (m === 3) hatch(b, shape, back)
  if (m === 0) {
    const z = back - 0.152
    const fin = (u: number, v: number) => {
      const a = TAU * u
      const p = shape.pane(
        z + 0.107 * Math.cos(a) * (1 - 0.71 * v - 0.129 * v ** 7) + 0.072 * v,
        0.057 * Math.sin(a) * (1 - 0.81 * v - 0.1 * v ** 5)
      )
      p[1] += 0.071 * v - 0.002 + 0.009 * Math.sin(Math.PI * v)
      return p
    }
    b.grid(14, 8, fin, carbon)
    const crown = shape.pane(z + 0.072, 0, 0.071)
    for (let j = 0; j < 28; j++) b.tri(crown, fin(j / 28, 1), fin((j + 1) / 28, 1), carbon)
  } else if (m === 2) {
    // Slats sit on two narrow runners with an open gap between each pair.
    for (const d of [-1, 1]) {
      const runner = (u: number, v: number, k: number) => {
        const z = mix(back + 0.031, trunk - 0.037, u)
        return shape.pane(z, d * (0.749 + v * 0.039), 0.001 + 0.011 * k)
      }
      for (const e of [0, 1]) {
        b.grid(16, 1, (u, v) => runner(u, v, e), rubber)
        b.grid(16, 1, (u, v) => runner(u, e, v), darkMetal)
        b.grid(1, 1, (u, v) => runner(e, u, v), rubber)
      }
    }
    for (let i = 0; i < 6; i++) {
      const t = mix(back + 0.049, trunk - 0.133, i / 5)
      const vane = (u: number, v: number, rise = 0): V => {
        const a = 2 * u - 1
        const p = shape.pane(t + v * 0.119, a * (0.805 - 0.015 * v), 0.011 + v * 0.05 + rise)
        p[1] += 0.012 * (1 - a * a)
        return p
      }
      b.grid(18, 5, vane, carbon)
      b.grid(18, 5, (u, v) => vane(u, v, -0.009 - 0.003 * v), rubber)
      for (const e of [0, 1]) {
        b.grid(18, 1, (u, v) => vane(u, e, -(0.009 + 0.003 * e) * v), darkMetal)
        b.grid(5, 2, (u, v) => vane(e, u, -(0.009 + 0.003 * u) * v), rubber)
        const x = e ? 0.977 : 0.023
        b.tube(vane(x, 0.119, -0.021), vane(x, 0.119, 0.003), 0.008, darkMetal, 10)
        b.tube(vane(x, 0.119, 0.003), vane(x, 0.119, 0.005), 0.005, alloy, 6)
      }
      b.grid(18, 3, (u, v) => vane(u, 0.949 + v * 0.051, 0.001 + 0.001 * Math.sin(Math.PI * v)), darkMetal)
    }
  }
}

// Cover the painted region visible between the open tub and the base
// of the raked windscreen. The XR has a much longer scuttle than SP.
function scuttle(b: Batch, s: Shell, shape: ReturnType<typeof canopy>) {
  const { front } = roadsterTub(s)
  const classic = s.m === 6
  const panel = (u: number, v: number, lift = 0): V => {
    const x = u * (classic ? 0.425 : 0.673)
    const z = shape.base(s.p.roof[0], x / (classic ? 0.818 : 0.72))[2] + 0.016
    const edge = smooth(1, 0.81, Math.abs(u))
    const pad = 0.008 + 0.005 * Math.sin(Math.PI * v) - 0.005 * smooth(0.28, 0, v)
    return s.top(mix(z, front - 0.004, v), x, edge * pad - 0.004 + lift)
  }
  b.grid(32, 10, (u, v) => panel(2 * u - 1, v), classic ? [0x503024, 26] : [0x292d32, 26])
  for (const d of [-1, 1]) {
    const vent = (u: number, v: number, h = 0) => panel(d * (0.079 + 0.721 * u), 0.4 + 0.218 * v, 0.002 + h)
    b.grid(18, 4, (u, v) => vent(u, v), gap)
    for (let j = 1; j <= 15; j++) b.grid(1, 2, (u, v) => vent((j + 0.127 * u) / 16, v, 0.002), darkMetal)
    b.grid(12, 1, (u, v) => panel(d * 0.889 * u, 0.878 + 0.023 * v, 0.001), rubber)
  }
}

export function cabin(b: Batch, windows: Batch, s: Shell, deferInterior = false) {
  const shape = canopy(s)
  roof(b, windows, s, shape)
  const open = isRoadster(s.m)
  if (open) scuttle(b, s, shape)
  else for (const d of [-1, 1]) sideGlass(b, windows, s, shape, d)
  const interior = () => {
    if (open) {
      openInterior(b, s)
      for (const d of [-1, 1]) openSeat(b, s.m, seatProfile(s, shape, d))
    } else closedInterior(b, s, shape)
    controls(b, s)
  }
  if (!deferInterior) interior()
  exterior(b, s, shape)
  return interior
}
