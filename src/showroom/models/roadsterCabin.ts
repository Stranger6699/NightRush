import { mix, smooth, TAU } from '../../game/math'
import type { canopy, seatProfile } from './carCabin'
import { cabinMounts, floorHeight, instrumentScale } from '../../graphics/carProfile'
import { alloy, carbon, darkMetal, gap, roadsterTub, rubber, type Shell } from './carShell'
import { dashboardShoulder, navigationMount, surround, type Mount } from '../../graphics/dashboard'
import type { Batch, Surface, V } from '../../graphics/mesh'

// The entire cabin is exposed when inspecting the open cars from above.
const saddle: Surface = [0xc6753f, 26]
const piping: Surface = [0xf4b174, 26]
const yellow: Surface = [0xe0ff08, 3]
const carpet: Surface = [0x161722, 3]
const black: Surface = [0x23242c, 3]

type Panel = (u: number, v: number, h: number) => V

// An open screen is made between its two actual rails. Extrapolating a
// coupe roof through the missing roof panel straightens the pillar tips.
export function roadsterGlass(s: Shell, base: (t: number, u: number) => V, scuttle: number) {
  const [wind, a] = s.p.roof
  const classic = s.m === 6
  const root = base(wind, 0),
    foot = base(wind, 1)
  const crown = classic ? 1.259 : 1.19
  const half = classic ? 0.622 : 0.581
  return (t: number, u: number, lift = 0): V => {
    const q = (t - wind) / (a - wind),
      arc = q * (1 - q),
      r = u * u
    const sill = mix(root[1], foot[1], r)
    const head = crown - 0.032 * r - 0.017 * r ** 4
    const bow = mix(foot[2] - wind, classic ? 0.036 : 0.072, q)
    const width = mix(foot[0], half, q) - (classic ? 0.028 : 0.051) * arc
    const rise = (classic ? 0.145 : 0.158) - (classic ? 0.032 : 0.054) * r
    const p: V = [u * width, mix(sill, head, q) + rise * arc + lift, t + bow * r]
    if (t < wind + scuttle) {
      const b = base(wind, u),
        f = smooth(wind + scuttle, wind, t)
      p[0] += f * (b[0] - u * foot[0])
      p[1] += f * (b[1] - sill)
    }
    return p
  }
}

export function roadsterFrame(
  b: Batch,
  windows: Batch,
  s: Shell,
  shape: ReturnType<typeof canopy>,
  glass: Surface
) {
  const [wind, a] = s.p.roof
  const {
    pane,
    front: { start, end, edge },
  } = shape
  const classic = s.m === 6
  const arc = classic ? 0.038 : 0.023
  const t = end - arc,
    w = edge - arc / pane(a, 1)[0]
  const bend = (v: number) => Math.sqrt(1 - 0.5 * v * v)
  const nx = 14,
    ny = 16,
    n = 5,
    rootSteps = classic ? 5 : 7
  // Map the two outer edges of a square to a quarter ellipse. The last
  // glass samples coincide with both halves of the curved weatherstrip.
  windows.grid(ny, nx * 2, (u, v) => pane(mix(start, t, u), w * (2 * v - 1)), glass)
  windows.grid(n, nx * 2, (u, v) => pane(mix(t, end, u), w * (2 * v - 1)), glass)
  for (const d of [-1, 1]) {
    const side = (v: number) => (d > 0 ? v : 1 - v)
    windows.grid(ny, n, (u, v) => pane(mix(start, t, u), d * mix(w, edge, side(v))), glass)
    windows.grid(n, n, (u, v) => pane(t + arc * u * bend(side(v)), d * (w + (edge - w) * side(v) * bend(u))), glass)
  }
  const first = b.count
  // Sweep one closed section from the scuttle over the two arcs and
  // across the header. The returns are exposed on an open car. Sink
  // only the first 28 mm, leaving a seat under both wiper spindles.
  const point = (t: number, x: number, h: number): V => {
    const lift = h - 0.012 * smooth(wind + 0.028, wind, t)
    const p = pane(t, x, 0.922 * lift)
    p[0] += 0.123 * x * lift
    p[2] -= 0.37 * lift
    return p
  }
  const surround: Surface = classic ? [0x24252a, 5] : carbon
  const trim: Surface = classic ? alloy : darkMetal
  const section = (steps: number, mat: Surface, profile: (v: number) => [number, number]) => {
    const rail = (u: number, v: number) => {
      const [f, h] = profile(v)
      return point(u, mix(edge, 1, f), h)
    }
    b.grid(rootSteps, steps, (u, v) => rail(mix(wind, start, u), v), mat)
    b.grid(ny, steps, (u, v) => rail(mix(start, t, u), v), mat)
    for (let j = 0; j < steps; j++)
      b.tri(rail(wind, j / steps), rail(wind, (j + 1) / steps), point(wind, (edge + 1) * 0.5, -0.011), rubber)
    for (const upper of [false, true]) {
      b.grid(
        n,
        steps,
        (u, v) => {
          const [f, h] = profile(v),
            q = upper ? 1 - u : u
          const r = q * Math.SQRT1_2,
            c = bend(q)
          return point(t + (mix(end, a, f) - t) * (upper ? c : r), w + (mix(edge, 1, f) - w) * (upper ? r : c), h)
        },
        mat
      )
    }
    b.grid(
      nx,
      steps,
      (u, v) => {
        const [f, h] = profile(v)
        return point(mix(end, a, f), w * (1 - u), h)
      },
      mat
    )
  }
  const sin = (v: number) => Math.sin(Math.PI * 0.5 * v)
  const cos = (v: number) => Math.cos(Math.PI * 0.5 * v)
  section(3, rubber, v => [0.17 * v, 0.0036 * v + 0.002 * Math.sin(Math.PI * v)])
  section(3, surround, v => [0.17 + 0.54 * v, 0.0072 - 0.0036 * (1 - v) ** 2])
  const roll = (mat: Surface, profile: (v: number) => [number, number]) => {
    for (const h of [0, 0.5]) section(3, mat, v => profile(h + v * 0.5))
  }
  roll(trim, v => [0.71 + 0.29 * sin(v), 0.01 * cos(v) - 0.0028])
  section(1, surround, v => [1, mix(-0.0028, -0.016, v)])
  roll(surround, v => [0.795 + 0.205 * cos(v), -0.016 - 0.009 * sin(v)])
  section(2, rubber, v => [mix(0.795, 0.17, v), -0.025 - 0.001 * Math.sin(Math.PI * v)])
  roll(rubber, v => [0.17 * (1 - sin(v)), -0.016 - 0.009 * cos(v)])
  section(1, rubber, v => [0, mix(-0.016, 0, v)])
  for (const [x0, x1, steps] of [
    [0, w, nx],
    [w, edge, n],
  ]) {
    const sill = (u: number, v: number, d: number) => {
      const x = mix(x0, x1, v)
      const p = point(mix(wind, start, u), x, -0.016 * d)
      // Wrap the lower seal over the corner where the SP deck ends.
      if (classic) p[2] -= 0.038 * smooth(0.638, 0.812, x) * smooth(edge, 0.864, x) * (1 - u) ** 2
      return p
    }
    for (const d of [0, 1]) {
      b.grid(rootSteps, steps, (u, v) => sill(u, v, d), rubber)
      b.grid(1, steps, (u, v) => sill(d, v, u), rubber)
    }
  }
  b.mirrorX(first)
}

// The same four curves describe the edge of each inset, its rolled
// surround and its inner wall. Keep the corner samples on both sides.
function border(b: Batch, nx: number, ny: number, fn: Panel, material: Surface, steps = 1) {
  for (const edge of [0, 1]) {
    b.grid(nx, steps, (u, t) => fn(u, edge, t), material)
    b.grid(steps, ny, (t, v) => fn(edge, v, t), material)
  }
}

function raised(
  b: Batch,
  nx: number,
  ny: number,
  fn: Panel,
  material: Surface,
  height: number,
  base = -0.001,
  wall = material
) {
  b.grid(nx, ny, (u, v) => fn(u, v, height), material)
  border(b, nx, ny, (u, v, t) => fn(u, v, mix(height, base, t)), wall)
}

export function openInterior(b: Batch, s: Shell) {
  const classic = s.m === 6
  const { front, back, edge, rim } = roadsterTub(s)
  const stitch = classic ? piping : yellow
  const seat = classic ? saddle : black
  const cowl = (z: number, u: number) => s.top(z, u * edge(z))
  const wall = (p: V, v: number): V => [p[0] * (1 - 0.056 * v), mix(p[1], floorHeight + 0.002, v), p[2]]
  const start = b.count
  // Every top edge is shared with a sample of the open deck. This also
  // keeps the far mesh closed around the rounded corners of the doors.
  for (const z of [front, back]) b.grid(12, 1, (u, v) => wall(cowl(z, u), v), carpet)
  const side = (u: number, v: number, inset = 0): V => {
    const p = wall(rim(mix(front, back, u)), v)
    return [p[0] - inset, p[1], p[2]]
  }
  b.grid(32, 1, (u, v) => wall(cowl(mix(front, back, u), v), 1), carpet)
  // The return, insert and lower carpet share the same wall. Fade the
  // padding out into both door jambs to close the corners of the tub.
  const door = (u: number, v: number, h = 0) => {
    const ends = smooth(0, 0.102, u) * smooth(1, 0.89, u)
    const rail = 0.024 * smooth(0, 0.052, v) * smooth(0.129, 0.045, v)
    const pad = 0.026 * smooth(0.058, 0.28, v) * smooth(0.665, 0.446, v)
    const elbow =
      0.055 * smooth(0.196, 0.341, u) * smooth(0.747, 0.652, u) * smooth(0.311, 0.392, v) * smooth(0.539, 0.406, v)
    return side(u, v, (rail + pad + elbow) * ends + h)
  }
  b.grid(32, 5, (u, v) => door(u, 0.095 * v), rubber)
  b.grid(32, 15, (u, v) => door(u, 0.095 + 0.499 * v), seat)
  b.grid(32, 6, (u, v) => door(u, 0.594 + 0.406 * v), carpet)
  raised(
    b,
    32,
    3,
    (u, v, h) => door(0.073 + 0.854 * u, 0.141 + 0.007 * v, h + 0.001 * Math.sin(Math.PI * v)),
    stitch,
    0.0014,
    -0.003
  )
  raised(
    b,
    32,
    3,
    (u, v, h) => door(0.168 + 0.62 * u, 0.39 + 0.016 * v, h),
    classic ? alloy : carbon,
    0.0026,
    -0.004
  )
  // Each door pull is an arched, closed grip over an upholstered recess.
  // Both feet terminate in sockets on the door rather than a flat stripe.
  const pull = (u: number, h: number) => door(0.247 + 0.132 * u, 0.259 - 0.045 * u, h)
  b.grid(
    20,
    9,
    (u, v) => {
      const a = TAU * v
      const p = pull(u, 0.012 + 0.044 * Math.sin(Math.PI * u) + 0.009 * Math.cos(a))
      p[1] += 0.012 * Math.sin(a)
      return p
    },
    classic ? alloy : darkMetal
  )
  for (const e of [0, 1]) {
    b.tube(pull(e, -0.006), pull(e, 0.012), 0.024, rubber, 20, 0.021)
    b.tube(pull(e, 0.012), pull(e, 0.018), 0.021, classic ? alloy : carbon, 18, 0.017)
    b.tube(pull(e, 0.018), pull(e, 0.019), 0.006, darkMetal, 6)
  }

  b.mirrorX(start)
  roadsterDash(b, s)
}

// The open cars expose the full dash in the garage. Use the driver's
// instrument hood and display mount, with lighter trim on the outside mesh.
function roadsterDash(b: Batch, s: Shell) {
  const classic = s.m === 6
  const { front, rim } = roadsterTub(s)
  const { eye } = cabinMounts[s.m]
  const scale = instrumentScale(s.m)
  const rail = eye[2] - 0.717 * scale
  const [half, belt] = rim(rail)
  const shoulder = dashboardShoulder(s.m, eye, [half, mix(eye[1] - 0.278 * scale, belt + 0.014, 0.58), rail])
  const cover: Surface = classic ? [0x744329, 3] : [0x2c303e, 3]
  const accent: Surface = [classic ? 0x5be9e3 : 0xe0ff08, 6, 0.82]
  const zDash = eye[2] - 0.795 * scale
  const upper = (u: number) => shoulder((2 * u - 1) * half)
  const radius = scale * (classic ? 0.013 : 0.008)
  const dash = (u: number, v: number, lift = 0): V => {
    // Keep the outer ears under the return on the cowl. On the SP the
    // A-pillar lands behind the leading edge of the dashboard.
    const side = (2 * u - 1) * 0.67
    const tuck = (classic ? 0.029 : 0.009) * smooth(classic ? 0.496 : 0.58, 0.658, Math.abs(side))
    const [x, y, z] = s.top(front - 0.009, side, 0.003 - tuck)
    const e = upper(u)
    return [
      mix(x, e[0], v),
      mix(y, e[1] + radius, v) + 0.009 * Math.sin(v * Math.PI) + lift,
      mix(z, e[2] - radius, v),
    ]
  }
  const strip = (u: number, drop: number, lip: number): V => {
    const [x, y, z] = upper(u)
    return [x, y - drop, z + lip]
  }
  // Fold the underside down as it runs towards the windscreen. A level
  // return would break through the falling dash crown above the display.
  const shelfEdge = (u: number): V => {
    const [x, y, z] = upper(u)
    const back = mix(zDash - 0.062, z - 0.022, smooth(0.36, 0.65, Math.abs(x)))
    return [x, y - Math.max(0.013, 0.57 * (z - back)), back]
  }
  const shelf = (u: number, v: number, lift = 0): V => {
    const [x, y, z] = shelfEdge(u)
    const lip = upper(u)[1] - 0.013
    return [x, mix(lip, eye[1] - 0.568 * scale, v) + (y - lip) * (1 - v) ** 4, z - 0.074 * v ** 5 + lift]
  }
  b.grid(40, 6, (u, v) => dash(u, v), cover)
  b.grid(40, 1, (u, v) => dash(u, 0, -0.027 * v), rubber)
  const roll = (u: number, v: number) =>
    strip(u, -radius * Math.cos(v * Math.PI * 0.5), radius * (Math.sin(v * Math.PI * 0.5) - 1))
  b.grid(40, 4, roll, cover)
  b.grid(40, 1, (u, v) => strip(u, 0.013 * v, 0), cover)
  raised(b, 40, 1, (u, v, h) => strip(u, 0.006 + 0.0015 * v, h), classic ? piping : yellow, 0.001, 0)
  b.grid(
    40,
    1,
    (u, v) => {
      const [x, y, z] = upper(u),
        [, ey, ez] = shelfEdge(u)
      return [x, mix(y - 0.013, ey, v), mix(z, ez, v)]
    },
    rubber
  )
  b.grid(40, 6, (u, v) => shelf(u, v), classic ? saddle : carbon)
  // Looking across the open door exposes the ends of the rolled pad.
  // Join them to the vertical fascia, including the lip over each vent.
  for (const e of [0, 1]) {
    const inner = dash(e, 0, -0.027),
      tip = shelfEdge(e)
    const side = (u: number, v: number): V => {
      const [x, y, z] = shelf(e, v)
      return [
        mix(inner[0], x, u) + (2 * e - 1) * 0.023 * Math.sin(Math.PI * u) ** 2,
        mix(mix(inner[1], eye[1] - 0.568 * scale, v), y, u),
        mix(inner[2], z, u),
      ]
    }
    b.grid(6, 6, side, rubber)
    b.grid(
      6,
      1,
      (u, v) => {
        const p = dash(e, u),
          q = side(u, 0)
        return [mix(p[0], q[0], v), mix(p[1], q[1], v), mix(p[2], q[2], v)]
      },
      cover
    )
    for (let j = 0; j < 8; j++) b.tri(tip, roll(e, j / 8), roll(e, (j + 1) / 8), cover)
    b.tri(tip, strip(e, 0, 0), strip(e, 0.013, 0), cover)
  }
  raised(b, 40, 2, (u, v, h) => shelf(u, 0.46 + 0.036 * v, h), classic ? alloy : darkMetal, 0.003)
  raised(b, 40, 1, (u, v, h) => shelf(u, 0.496 + 0.015 * v, h), accent, 0.003)
  b.grid(
    40,
    3,
    (u, v) => {
      const [x, y, z] = shelf(u, 1)
      return [x, y - 0.052 * v, mix(z, front, v)]
    },
    carpet
  )
  for (const d of [-1, 1]) {
    const u = 0.5 + d * 0.414
    const [x, y, z] = shelf(u, 0.22)
    outlet(b, x, y, z + 0.021, classic, accent)
    for (let i = 0; i < 9; i++) {
      const t = 0.5 + d * (0.297 + 0.012 * i)
      raised(b, 1, 3, (a, v, h) => dash(t + a * 0.006, 0.101 + 0.171 * v, h), gap, 0.0017)
    }
  }

  // Parked display with the same make mark as the nose badge. It occupies
  // the same opening as the live race map, without an extra texture.
  const mount = navigationMount(s.m)
  const screen: Mount = (x, y, d) => {
    const p = mount(x, y, d)
    // Taper the housing around its bottom edge. A linear taper keeps the
    // rear corners in order, even at the full 136 mm insertion depth.
    const bevel = 0.75 * Math.max(0, -d - 0.005) * ((y + 0.092) / 0.184)
    return [eye[0] + scale * p[0], eye[1] + scale * p[1] - bevel, eye[2] + scale * p[2]]
  }
  surround(
    b,
    screen,
    0.39,
    0.184,
    classic ? 0.025 : 0.01,
    -0.136,
    [
      [0.001, -0.026, classic ? saddle : carbon],
      [0.002, -0.006, rubber],
      [0.006, -0.002, classic ? alloy : darkMetal],
      [0.013, 0, black],
      [0.017, -0.001, rubber],
    ],
    gap
  )
  b.grid(
    1,
    1,
    (u, v) => screen((u - 0.5) * 0.239, (v - 0.5) * 0.043 + 0.008, 0.001),
    [0xffffff, 10],
    [0.089, 0.197, 0.911, 0.77]
  )
  b.grid(1, 1, (u, v) => screen((u - 0.5) * 0.17, -0.023 + v * 0.003, 0.001), accent)
  const [cx, cyStack, cz] = screen(0, -0.167, 0.006)
  surround(
    b,
    (x, y, d) => [cx + x, cyStack + y, cz + d - 0.25 * y],
    0.316,
    0.126,
    0.016,
    -0.138,
    [
      [0.004, 0, black],
      [0.008, 0.001, darkMetal],
    ],
    rubber
  )
  for (const d of [-1, 1]) outlet(b, cx + d * 0.084, cyStack, cz + 0.017, classic, accent)
  b.box(cx, cyStack, cz + 0.004, 0.032, 0.028, 0.011, rubber)
  b.tri(
    [cx, cyStack + 0.012, cz + 0.01],
    [cx - 0.01, cyStack - 0.008, cz + 0.01],
    [cx + 0.01, cyStack - 0.008, cz + 0.01],
    [0xff4526, 6, 0.8]
  )

  const cy = eye[1] - 0.304 * scale
  if (classic) {
    for (const i of [-1, 0, 1]) {
      const x = eye[0] + i * 0.119,
        r = i === 0 ? 0.067 : 0.048
      const z = zDash + (i ? 0.009 : 0.021)
      b.tube([x, cy, zDash - 0.067], [x, cy, z], r * 0.82, rubber, 20, r)
      b.ring([x, cy, z + 0.001], r, r - 0.006, alloy, 20)
      b.ring([x, cy, z + 0.002], r - 0.013, r - 0.015, [0x3abdc8, 6, 0.81], 20)
      for (let j = 0; j <= 10; j++) {
        const a = (-0.13 + 0.126 * j) * Math.PI
        b.grid(
          1,
          1,
          (u, v) => [
            x + (r - 0.019 - 0.007 * u) * Math.cos(a + 0.038 * v),
            cy + (r - 0.019 - 0.007 * u) * Math.sin(a + 0.038 * v),
            z + 0.003,
          ],
          piping
        )
      }
      b.beam([x, cy, z + 0.004], [x - 0.52 * r, cy + 0.48 * r, z + 0.004], 0.003, 0.004, piping)
    }
  } else {
    surround(
      b,
      (x, y, d) => [eye[0] + x, cy + y, zDash + d],
      0.351,
      0.146,
      0.022,
      -0.067,
      [
        [0.006, 0.01, carbon],
        [0.013, 0.014, darkMetal],
        [0.018, 0.01, rubber],
      ],
      gap
    )
    for (let i = 0; i < 15; i++)
      b.box(eye[0] - 0.136 + i * 0.019, cy + 0.027, zDash + 0.014, 0.014, 0.018, 0.004, i < 8 ? accent : darkMetal)
    b.grid(
      1,
      1,
      (u, v) => [eye[0] + (u - 0.5) * 0.145, cy + (v - 0.5) * 0.027 - 0.012, zDash + 0.014],
      [0xffffff, 10],
      [0.089, 0.197, 0.911, 0.77]
    )
  }
  consoleTrim(b, classic, cx, cz, cyStack - 0.04)
}

function outlet(b: Batch, x: number, y: number, z: number, classic: boolean, accent: Surface) {
  const rim = (u: number, scale: number, d: number): V => {
    const a = TAU * u
    const c = Math.cos(a),
      s = Math.sin(a)
    const k = classic ? 1 : (c ** 6 + s ** 6) ** (-1 / 6)
    return [x + scale * (classic ? 0.036 : 0.054) * c * k, y + scale * (classic ? 0.036 : 0.024) * s * k, z + d]
  }
  const n = classic ? 20 : 24
  b.grid(n, 1, (u, v) => rim(u, 1.09 - v * 0.05, -0.053 + 0.051 * v), rubber)
  b.grid(n, 1, (u, v) => rim(u, 1.04 - 0.06 * v, -0.002 + 0.005 * v), classic ? alloy : darkMetal)
  b.grid(n, 1, (u, v) => rim(u, 0.98 - 0.1 * v, 0.003), classic ? alloy : darkMetal)
  b.grid(n, 1, (u, v) => rim(u, 0.88 - 0.028 * v, 0.003 - 0.015 * v), rubber)
  for (let j = 0; j < 2 * n; j++)
    b.tri(rim(j / (2 * n), 0.852, -0.012), rim((j + 1) / (2 * n), 0.852, -0.012), [x, y, z - 0.012], gap)
  for (const i of [-1, 0, 1]) {
    const w = classic ? 0.066 - 0.006 * Math.abs(i) : 0.096
    b.box(x, y + 0.012 * i, z - 0.004, w, 0.0034, 0.012, darkMetal)
  }
  b.box(x, y, z + 0.003, 0.014, 0.005, 0.006, accent)
}

// The centre stack rolls smoothly into the transmission tunnel. Its top
// also locates the switch bank, selector boot and trim on both sides.
function consoleTrim(b: Batch, classic: boolean, cx: number, zDash: number, height: number) {
  const z = classic ? -0.129 : -0.264
  const leather = classic ? saddle : black
  const top = (t: number, v: number, lift = 0): V => {
    const rise = Math.max(0, 1 - v) ** 2
    return [
      t * (0.104 + 0.037 * rise) + cx * rise,
      0.524 + (height - 0.524) * rise - 0.026 * t ** 6 + lift,
      mix(zDash - 0.015, z - 0.11, v),
    ]
  }
  const end = 1 + 0.721 / (top(0, 1)[2] - top(0, 0)[2])
  for (const [from, to, n] of [
    [0, 1, 8],
    [1, end, 1],
  ]) {
    b.grid(8, n, (u, v) => top(2 * u - 1, mix(from, to, v)), leather)
    for (const d of [-1, 1]) {
      b.grid(
        1,
        n,
        (u, v) => {
          const [x, y, w] = top(d, mix(from, to, v))
          return [x, mix(y, floorHeight, u), w]
        },
        leather
      )
      raised(
        b,
        2,
        n,
        (u, v, h) => top(d * (0.773 + 0.043 * u), mix(from, to, v), h),
        classic ? alloy : yellow,
        0.0026,
        0
      )
    }
  }
  b.grid(
    8,
    1,
    (u, v) => {
      const [x, y, w] = top(2 * u - 1, end)
      return [x, mix(y, floorHeight, v), w]
    },
    leather
  )
  raised(b, 8, 12, (u, v, h) => top(0.733 * (2 * u - 1), 0.051 + 0.946 * v, h), classic ? darkMetal : carbon, 0.004)
  raised(b, 8, 5, (u, v, h) => top(0.602 * (2 * u - 1), 0.107 + 0.262 * v, h), gap, 0.007, 0.003)
  const light: Surface = [classic ? 0x3abdc8 : 0xf8311a, 6, 0.81]
  for (let i = -3; i <= 3; i++) {
    raised(
      b,
      1,
      1,
      (u, v, h) => top(i * 0.143 + 0.108 * (u - 0.5), 0.18 + 0.058 * v, h),
      i < 2 ? light : darkMetal,
      0.0087,
      0.0068,
      rubber
    )
    raised(
      b,
      2,
      4,
      (u, v, h) => top(i * 0.121 + 0.09 * (u - 0.5), 0.451 + 0.072 * v, h + 0.003 * smooth(0, 1, v)),
      i === 0 ? [0xe8241d, 3] : alloy,
      0.009,
      0,
      rubber
    )
  }
  for (const i of [-1, 0, 1]) {
    const [x, y, w] = top(0.431 * i, 0.681)
    const dial = (h: number): V => [x, y + h, w + 0.248 * h]
    b.tube(dial(-0.003), dial(0.009), 0.022, rubber, 24, 0.021)
    b.tube(dial(0.009), dial(0.023), 0.019, alloy, 24, 0.018)
    b.tube(dial(0.023), dial(0.025), 0.016, black, 24)
    b.box(x, y + 0.027, w - 0.005, 0.0024, 0.002, 0.007, classic ? piping : yellow)
  }
  surround(
    b,
    (x, y, d) => [x, 0.533 + d, z + y],
    0.145,
    0.214,
    0.024,
    -0.017,
    [
      [0.002, -0.002, rubber],
      [0.006, 0.001, classic ? alloy : darkMetal],
      [0.008, 0, black],
    ],
    rubber
  )
  // The gaiter follows the lever through a gathered collar. Flutes fade
  // out at the shaft, where the leather is pinched by the metal ferrule.
  const lock = (y: number): V => [0, y, z]
  b.tube(lock(0.532), lock(0.539), 0.061, darkMetal, 32, 0.059)
  b.grid(
    30,
    8,
    (u, v) => {
      const a = TAU * u
      const r = mix(0.057, 0.017, v) - 0.007 * Math.sin(Math.PI * v) * (1 + 0.42 * Math.sin(8 * a + v))
      return [r * Math.cos(a), 0.539 + 0.041 * v, r * Math.sin(a) + z]
    },
    [0x25232a, 26]
  )
  b.tube(lock(0.577), lock(0.584), 0.021, darkMetal, 24, 0.018)
  b.tube(lock(0.584), lock(0.627), 0.012, alloy, 24, 0.014)
  b.tube(lock(0.62), lock(0.625), 0.017, darkMetal, 24, 0.021)
  b.grid(
    20,
    9,
    (u, v) => {
      const a = TAU * u
      const r = 0.021 + 0.009 * Math.sin(Math.PI * v) ** 0.8 - 0.002 * v
      return [r * Math.cos(a), 0.625 + 0.034 * v, z + r * Math.sin(a)]
    },
    classic ? alloy : rubber
  )
  b.tube(lock(0.659), lock(0.661), 0.019, classic ? rubber : yellow, 32, 0.018)
  const rest: Panel = (u, v, h) => {
    const t = 2 * u - 1,
      q = 2 * v - 1
    return [
      0.093 * t * (1 - 0.081 * q ** 6),
      0.518 + 0.06 * (1 - t ** 6) * (1 - q ** 6) + h,
      z + 0.329 + 0.184 * q * (1 - 0.063 * t ** 6),
    ]
  }
  raised(b, 14, 18, rest, leather, 0, -0.016)
  for (const d of [-1, 1]) {
    raised(
      b,
      2,
      18,
      (u, v, h) => rest(0.5 + d * (0.391 + 0.012 * u), 0.104 + 0.792 * v, h),
      classic ? piping : yellow,
      0.0013
    )
    b.box(d * 0.112, 0.438, z + 0.126, 0.027, 0.139, 0.06, rubber)
    b.box(d * 0.112, 0.508, z + 0.126, 0.022, 0.01, 0.053, [0xe8241d, 3])
  }
}

// The seat cover has a separate centre insert and two raised side wings.
// Keep the hand-stitched seams on the same curve as the padded panels.
export function openSeat(b: Batch, model: number, { x, z, point, crown }: ReturnType<typeof seatProfile>) {
  const classic = model === 6
  const hide: Surface = [classic ? 0xd77e45 : 0x1e1f24, 26]
  const insert: Surface = [classic ? 0xc76b38 : 0x2a2a30, 26]
  const thread: Surface = [classic ? 0xf5b581 : 0x777980, 26]
  const piping = [0x838891, 0xbc293c, 0x4572ab, 0x259b85, 0xc36932, 0x9154c3, 0xf69e61, 0xe0ff08]
  const welt: Surface = [piping[model], 26, model === 7 ? 1.23 : 1]
  const back: Surface = [classic ? 0xab6034 : 0x16171d, 26]
  const base = floorHeight + (classic ? 0.183 : 0.133)
  const edge = (v: number) => 0.259 + 0.05 * smooth(0.5, 0.73, v) - 0.05 * smooth(0.89, 1, v)
  const pleat = (v: number) => 0.014 * Math.sin(v * Math.PI) ** 2
  const relief = (u: number, v: number, ribs: number) => {
    const t = Math.abs(u - 0.5)
    const center = smooth(edge(v), edge(v) - 0.07, t)
    const wing = smooth(edge(v), 0.37, t) * smooth(0.5, 0.4, t)
    const depth = classic ? 0.022 : 0.046 - 0.033 * smooth(0.43, 0.68, v)
    return ((0.007 + ribs) * center + depth * wing) * smooth(1, 0.74, v)
  }
  const pad = (u: number, v: number, lift = 0) => {
    const p = point(0.5 + 0.5 * u, v)
    // Lift the cord towards the occupant. A radial offset would push it
    // sideways under the shoulder wings as they turn into the headrest.
    p[2] -= relief(u, v, classic && v < 0.7 ? pleat(10 * v) : 0) + lift
    return p
  }
  const rows = classic ? 40 : 24
  const lowerRows = classic ? 20 : 8
  const lumbar = (u: number, v: number, lift = 0): V => {
    const p = point(u, 0)
    const bolster = Math.sin(Math.PI * v)
    if (u >= 0.5) p[2] -= relief(2 * u - 1, 0, classic ? pleat(5 * v) : 0.012 * bolster) + lift
    return [mix(p[0], x, 0.12 * v - 0.027 * bolster), mix(p[1], base, v), p[2] - 0.076 * v - 0.025 * bolster]
  }
  // On the XR each belt guide is a through opening. Front and rear
  // leather meet the same sleeve instead of closing it with a black decal.
  const bottom = 0.456,
    top = 0.681
  const slot = (u: number, v: number, t: number) => {
    const a = u - 0.036 * (2 * u - 1) ** 7 * (2 * v - 1) ** 6
    const w = v - 0.061 * (2 * v - 1) ** 7 * (2 * u - 1) ** 6
    const x0 = 0.048 + 0.185 * a
    const y0 = 0.502 + 0.084 * w + 0.046 * a
    const x = mix(x0, 0.14, 0.147 * t),
      y = mix(y0, 0.567 + 0.046 * (a - 0.5), 0.31 * t)
    return { x, y }
  }
  const sleeve = (d: number, u: number, v: number, t: number, rear: boolean) => {
    const { x, y } = slot(u, v, t)
    const lift = (rear ? 0.004 : 0.007) * Math.sin(Math.PI * t)
    if (!rear) return pad(0.5 + d * x, y, lift)
    const p = point(0.25 - 0.5 * d * x, y)
    p[2] += lift
    return p
  }
  const panel = (cols: number, angle: (u: number, v: number) => number, material: Surface, guides = false) => {
    const upper = (u: number, v: number) => {
      const a = angle(u, v)
      return a >= 0.5 ? pad(2 * a - 1, v) : point(a, v)
    }
    if (classic) b.grid(cols, rows, upper, material)
    else {
      b.grid(cols, 11, (u, v) => upper(u, bottom * v), material)
      b.grid(cols, 9, (u, v) => upper(u, mix(top, 1, v)), material)
      if (!guides) b.grid(cols, 7, (u, v) => upper(u, mix(bottom, top, v)), material)
      else
        for (const d of [-1, 1]) {
          const rear = material === back
          const lip = (u: number, v: number, t: number) => sleeve(d, u, v, t, rear)
          border(
            b,
            cols / 2,
            7,
            (u, v, t) => {
              // Interpolate on the upholstery mould, not on a straight chord
              // through the foam at the curved shoulder.
              const { x, y } = slot(u, v, 0)
              const station = mix(bottom, top, v)
              const w = d * mix(u * edge(station), x, t)
              const h = mix(station, y, t)
              return rear ? point(0.25 - 0.5 * w, h) : pad(0.5 + w, h)
            },
            material,
            4
          )
          border(b, cols / 2, 7, lip, [0x373741, 26], 5)
          if (!rear) {
            border(
              b,
              cols / 2,
              7,
              (u, v, t) => {
                const p = lip(u, v, 1),
                  q = sleeve(d, u, v, 1, true)
                return [mix(p[0], q[0], t), mix(p[1], q[1], t), mix(p[2], q[2], t)]
              },
              [0x0d0f13, 3]
            )
            raised(
              b,
              6,
              3,
              (u, v, h) => {
                const p = lip(u, 1, 0.3 + 0.4 * v)
                p[2] -= h
                return p
              },
              welt,
              0.0009,
              0
            )
          }
        }
    }
    b.grid(cols, lowerRows, (u, v) => lumbar(angle(u, 0), v), material)
    // Continue each panel into a single rounded leather headrest cap.
    const cap = (u: number, v: number): V => {
      const [px, py, pz] = upper(u, 1)
      const r = 1 - 0.965 * v
      return [mix(crown[0], px, r), mix(crown[1], py, r * r), mix(crown[2], pz, r)]
    }
    b.grid(cols, 3, cap, hide)
    // Match the two samples per column used by the exhibit tessellator.
    const n = 2 * cols
    for (let i = 0; i < n; i++) b.tri(cap(i / n, 1), cap((i + 1) / n, 1), crown, hide)
  }
  panel(12, (u, v) => 0.25 - (u - 0.5) * edge(v), back, true)
  panel(12, (u, v) => 0.75 + (u - 0.5) * edge(v), insert, true)
  const width = (v: number) => (classic ? 0.014 : 0.018) * (1 + 0.88 * smooth(0.49, 0.79, v))
  const cord = (u: number) => 0.0028 * Math.sin(Math.PI * u)
  for (const e of [-1, 1]) {
    panel(6, (u, v) => 0.25 - 0.5 * e * mix(edge(v), 0.5, u), back)
    panel(6, (u, v) => 0.75 + 0.5 * e * mix(edge(v), 0.5, u), hide)
    const seam = (u: number, v: number) => 0.5 + e * (edge(v) + width(v) * (u - 0.5))
    raised(b, 3, rows, (u, v, h) => pad(seam(u, v), v, cord(u) + h), welt, 0.0018, -0.002)
    raised(
      b,
      3,
      rows,
      (u, v, h) => point(0.25 + e * (0.171 + 0.01 * u), v, 0.0015 * Math.sin(Math.PI * u) + h),
      classic ? hide : welt,
      0.0008,
      -0.002
    )
    raised(b, 3, lowerRows, (u, v, h) => lumbar(0.5 + 0.5 * seam(u, 0), v, cord(u) + h), welt, 0.0018, -0.002)
    const stitch = (v: number) => pad(seam(1.76, v), v, 0.0008)
    for (let i = 0; i < 46; i++) {
      const t = 0.007 + i * 0.0214
      b.tube(stitch(t), stitch(t + 0.013), 0.00072, thread, 5)
    }
  }
  raised(
    b,
    12,
    3,
    (u, v, h) => pad(0.5 + edge(1) * (2 * u - 1), 0.989 + 0.011 * v, cord(v) + h),
    welt,
    0.0018,
    -0.002
  )
  const headrest = (u: number, v: number, lift = 0) =>
    point(0.125 + 0.25 * u, 0.769 + 0.111 * v - 0.026 * (2 * u - 1) ** 2, 0.004 + lift)
  raised(b, 12, 5, headrest, hide, 0, -0.007)
  raised(b, 12, 2, (u, v, h) => headrest(u, 0.113 * v, h), welt, 0.002, 0)
  if (!classic) {
    const crest = (u: number, v: number, h = 0) =>
      pad(0.5 + (u - 0.5) * (0.019 + 0.023 * v), 0.331 + 0.076 * v, 0.006 + h)
    raised(b, 4, 3, crest, [0xe7d8a2, 26], -0.003, -0.008)
    raised(b, 2, 2, (u, v, h) => crest(0.31 + 0.38 * u, 0.19 + 0.67 * v, h), back, -0.002, -0.0032)
  }
  const cushion = (u: number, v: number, drop = 0, lift = 0): V => {
    const t = 2 * u - 1
    return [
      x + 0.224 * t * (1 - 0.145 * v ** 6),
      mix(
        base +
          (classic ? 0.078 : 0.098) * smooth(0.52, 0.957, Math.abs(t)) * (1 - 0.672 * v ** 4) +
          0.031 * v -
          0.042 * v ** 10 +
          (classic ? pleat(5 * v) * smooth(0.58, 0.45, Math.abs(t)) : 0),
        floorHeight + 0.059,
        drop
      ) + lift,
      z - 0.039 - 0.485 * v - 0.036 * t * t + 0.102 * t ** 4 * v ** 3,
    ]
  }
  const upholstered = (cols: number, position: (u: number) => number, material: Surface) => {
    b.grid(cols, lowerRows, (u, v) => cushion(position(u), v), material)
    for (const e of [0, 1]) b.grid(cols, 1, (u, v) => cushion(position(u), e, v), back)
  }
  upholstered(10, u => 0.166 + 0.668 * u, insert)
  for (const e of [0, 1]) {
    upholstered(4, u => e + (1 - 2 * e) * 0.166 * u, hide)
    b.grid(1, lowerRows, (u, v) => cushion(e, v, u), back)
    raised(
      b,
      3,
      lowerRows,
      (u, v, h) => cushion(0.5 + (e - 0.5) * 0.669 + 0.015 * (u - 0.5), v, 0, cord(u) + h),
      welt,
      0.0015,
      -0.002
    )
    b.box(x + (e - 0.5) * 0.277, floorHeight + 0.058, z - 0.273, 0.037, 0.116, 0.492, back)
  }
}
