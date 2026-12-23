import { mix, smooth, TAU } from '../game/math'
import type { seatProfile } from './carCabin'
import { cabinMounts, floorHeight, helmetRadii, instrumentScale } from './carProfile'
import { alloy, carbon, darkMetal, gap, roadsterTub, rubber, type Shell } from './carShell'
import { dashboardShoulder, navigationMount, surround, type Mount } from './dashboard'
import type { Batch, Surface, V } from './mesh'

// The open cars need a full tub down to the footwells, including in the
// showroom where both seats are empty. The first-person rig uses the same
// seat backs, steering column, door openings and windscreen.
const saddle: Surface = [0x9c4c36, 3]
const piping: Surface = [0xf0c189, 3]
const yellow: Surface = [0xe0ff08, 3]
const carpet: Surface = [0x161722, 3]
const black: Surface = [0x23242c, 3]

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
  b.grid(32, 1, side, carpet)
  b.grid(32, 1, (u, v) => wall(cowl(mix(front, back, u), v), 1), carpet)
  b.grid(32, 4, (u, v) => side(u, 0.1 * v, 0.027 * Math.sin(Math.PI * v)), rubber)
  b.grid(32, 3, (u, v) => side(u, 0.081 + 0.495 * v, 0.006 + 0.02 * Math.sin(Math.PI * v)), seat)
  b.grid(32, 1, (u, v) => side(u, 0.141 + 0.01 * v, 0.018), stitch)
  b.grid(32, 1, (u, v) => side(u, 0.403 + 0.019 * v, 0.027), classic ? alloy : carbon)
  const grip = (u: number, v: number) =>
    side(0.227 + 0.204 * u, 0.249 + 0.021 * v - 0.055 * u, 0.025 + 0.036 * Math.sin(Math.PI * u))
  b.grid(12, 2, grip, alloy)
  b.grid(
    12,
    1,
    (u, v) =>
      side(0.227 + 0.204 * u, 0.27 - 0.055 * u, 0.025 + 0.036 * v * Math.sin(Math.PI * u) + 0.002 * (v - 1)),
    darkMetal
  )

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
  const cover: Surface = classic ? [0x592e2a, 3] : [0x2c303e, 3]
  const accent: Surface = [classic ? 0x5be9e3 : 0xe0ff08, 6, 0.82]
  const zDash = eye[2] - 0.795 * scale
  const upper = (u: number) => shoulder((2 * u - 1) * half)
  const radius = scale * (classic ? 0.013 : 0.008)
  const dash = (u: number, v: number, lift = 0): V => {
    const [x, y, z] = s.top(front - 0.009, (2 * u - 1) * 0.67, 0.003)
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
  const shelf = (u: number, v: number, lift = 0): V => {
    const [x, y, z] = upper(u)
    const edge = smooth(0.36, 0.65, Math.abs(x))
    return [
      x,
      mix(y - 0.013, eye[1] - 0.568 * scale, v),
      mix(zDash - 0.062, z - 0.022, edge) - 0.074 * v ** 5 + lift,
    ]
  }
  b.grid(40, 6, (u, v) => dash(u, v), cover)
  b.grid(40, 1, (u, v) => dash(u, 0, -0.027 * v), rubber)
  b.grid(
    40,
    4,
    (u, v) => strip(u, -radius * Math.cos(v * Math.PI * 0.5), radius * (Math.sin(v * Math.PI * 0.5) - 1)),
    cover
  )
  b.grid(40, 1, (u, v) => strip(u, 0.013 * v, 0), cover)
  b.grid(40, 1, (u, v) => strip(u, 0.006 + 0.0015 * v, 0.001), classic ? piping : yellow)
  b.grid(40, 1, (u, v) => strip(u, 0.013, v * (shelf(u, 0)[2] - upper(u)[2])), rubber)
  b.grid(40, 6, (u, v) => shelf(u, v), classic ? saddle : carbon)
  b.grid(40, 1, (u, v) => shelf(u, 0.46 + 0.036 * v, 0.003), classic ? alloy : darkMetal)
  b.grid(40, 1, (u, v) => shelf(u, 0.496 + 0.015 * v, 0.003), accent)
  for (const d of [-1, 1]) {
    const u = 0.5 + d * 0.414
    const [x, y, z] = shelf(u, 0.22)
    outlet(b, x, y, z + 0.021, classic, accent)
    for (let i = 0; i < 9; i++) {
      const t = 0.5 + d * (0.297 + 0.012 * i)
      b.grid(1, 3, (a, v) => dash(t + a * 0.006, 0.101 + 0.171 * v, 0.003), gap)
    }
  }

  // Parked display with the same make mark as the nose badge. It occupies
  // the same opening as the live race map, without an extra texture.
  const mount = navigationMount(s.m)
  const screen: Mount = (x, y, d) => {
    const p = mount(x, y, d)
    return [eye[0] + scale * p[0], eye[1] + scale * p[1], eye[2] + scale * p[2]]
  }
  surround(
    b,
    screen,
    0.39,
    0.184,
    classic ? 0.025 : 0.01,
    -0.035,
    [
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
    -0.088,
    [
      [0.004, 0, black],
      [0.008, 0.001, darkMetal],
    ],
    rubber
  )
  for (const d of [-1, 1]) outlet(b, cx + d * 0.084, cyStack, cz + 0.017, classic, accent)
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
  const section = (t: number) => (classic ? t : Math.sign(t) * Math.abs(t) ** 0.36)
  const rim = (u: number, scale: number, d: number): V => {
    const a = TAU * u
    return [
      x + scale * (classic ? 0.036 : 0.054) * section(Math.cos(a)),
      y + scale * (classic ? 0.036 : 0.024) * section(Math.sin(a)),
      z + d,
    ]
  }
  const n = classic ? 16 : 12
  b.grid(n, 1, (u, v) => rim(u, 1.1 - v * 0.09, -0.042 + 0.042 * v), rubber)
  b.grid(n, 1, (u, v) => rim(u, 1.01 - v * 0.13, 0.003 * v), classic ? alloy : darkMetal)
  b.grid(n, 1, (u, v) => rim(u, 0.88 - v * 0.878, 0.002), gap)
  for (const i of [-1, 0, 1]) {
    const w = classic ? 0.055 - 0.009 * Math.abs(i) : 0.087
    b.grid(1, 1, (u, v) => [x + w * (u - 0.5), y + 0.012 * i + 0.003 * v, z + 0.004 + 0.001 * v], darkMetal)
  }
  b.box(x, y, z + 0.006, 0.012, 0.005, 0.004, accent)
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
      b.grid(1, n, (u, v) => top(d * (0.773 + 0.043 * u), mix(from, to, v), 0.003), classic ? alloy : yellow)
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
  b.grid(6, 8, (u, v) => top(0.733 * (2 * u - 1), 0.051 + 0.946 * v, 0.004), classic ? darkMetal : carbon)
  b.grid(6, 3, (u, v) => top(0.602 * (2 * u - 1), 0.107 + 0.262 * v, 0.008), gap)
  const light: Surface = [classic ? 0x3abdc8 : 0xf8311a, 6, 0.81]
  for (let i = -3; i <= 3; i++) {
    b.grid(1, 1, (u, v) => top(i * 0.143 + 0.108 * (u - 0.5), 0.18 + 0.058 * v, 0.012), i < 2 ? light : darkMetal)
    b.grid(
      1,
      1,
      (u, v) => top(i * 0.121 + 0.083 * (u - 0.5), 0.451 + 0.072 * v, 0.009),
      i === 0 ? [0xe8241d, 3] : alloy
    )
  }
  for (const i of [-1, 0, 1]) {
    const [x, y, w] = top(0.431 * i, 0.681)
    b.tube([x, y, w], [x, y + 0.021, w + 0.005], 0.022, alloy, 10, 0.019)
    b.tube([x, y + 0.019, w + 0.005], [x, y + 0.024, w + 0.006], 0.016, black, 10)
  }
  b.box(0, 0.526, z, 0.143, 0.014, 0.236, rubber)
  b.tube([0, 0.53, z], [0, 0.577, z], 0.057, black, 12, 0.021)
  b.tube([0, 0.577, z], [0, 0.633, z], 0.013, alloy, 10, 0.018)
  b.tube([0, 0.62, z], [0, 0.659, z], 0.031, classic ? alloy : rubber, 12, 0.024)
  b.tube([0, 0.658, z], [0, 0.661, z], 0.018, classic ? rubber : yellow, 10)
  b.grid(
    8,
    8,
    (u, v) => {
      const t = 2 * u - 1,
        q = 2 * v - 1
      return [
        0.093 * t * (1 - 0.081 * q ** 6),
        0.513 + 0.065 * (1 - t ** 6) * (1 - q ** 6),
        z + 0.329 + 0.184 * q * (1 - 0.063 * t ** 6),
      ]
    },
    leather
  )
  for (const d of [-1, 1]) {
    b.box(d * 0.112, 0.438, z + 0.126, 0.027, 0.139, 0.06, rubber)
    b.box(d * 0.112, 0.508, z + 0.126, 0.022, 0.01, 0.053, [0xe8241d, 3])
  }
}

// Surface 26 hides only the exterior upholstery during a shoulder check.
// The closer camera then sees the matching, more detailed seat mould.
export function openSeat(b: Batch, model: number, { x, z, point, crown }: ReturnType<typeof seatProfile>) {
  const classic = model === 6
  const hide: Surface = [classic ? 0x9c4c36 : 0x252936, 26]
  const welt: Surface = [classic ? 0xf0c189 : 0xe0ff08, 26]
  const back: Surface = [classic ? 0x682d28 : 0x13151d, 26]
  const base = floorHeight + (classic ? 0.183 : 0.133)
  // The two halves meet at the side seams, with no coincident upholstery
  // under the contrasting front pad. Share the same rows with the welt.
  const pad = (u: number, v: number, lift = 0) => point(0.5 + 0.5 * u, v, lift)
  b.grid(12, 14, (u, v) => point(0.5 * u, v), back)
  b.grid(12, 14, pad, hide)
  for (let i = 0; i < 24; i++) b.tri(point(i / 24, 1), point((i + 1) / 24, 1), crown, i < 12 ? back : hide)
  const lumbar = (u: number, v: number, lift = 0): V => {
    const p = point(u, 0, lift)
    const bolster = Math.sin(Math.PI * v)
    return [mix(p[0], x, 0.12 * v - 0.027 * bolster), mix(p[1], base, v), p[2] - 0.076 * v - 0.025 * bolster]
  }
  b.grid(12, 6, (u, v) => lumbar(0.5 * u, v), back)
  b.grid(12, 6, (u, v) => lumbar(0.5 + 0.5 * u, v), hide)
  for (const e of [-1, 1]) {
    const edge = (v: number) => 0.5 + e * (0.293 + 0.024 * smooth(0.52, 0.76, v))
    b.grid(1, 14, (u, v) => pad(edge(v) + 0.023 * (u - 0.5), v, 0.004), welt)
    b.grid(1, 14, (u, v) => point(0.25 + e * (0.171 + 0.01 * u), v, 0.004), classic ? hide : welt)
    b.grid(1, 6, (u, v) => lumbar(0.5 + 0.5 * (edge(0) + 0.023 * (u - 0.5)), v, 0.004), welt)
  }
  const headrest = (u: number, v: number, lift = 0) =>
    point(0.125 + 0.25 * u, 0.769 + 0.111 * v - 0.026 * (2 * u - 1) ** 2, 0.004 + lift)
  b.grid(8, 2, headrest, hide)
  b.grid(8, 1, (u, v) => headrest(u, 0.113 * v, 0.003), welt)
  if (classic) {
    for (let j = 0; j < 5; j++) {
      b.grid(10, 1, (u, v) => pad(0.213 + 0.574 * u, 0.14 + 0.096 * j + 0.012 * v, 0.004), back)
      b.grid(10, 1, (u, v) => lumbar(0.607 + 0.286 * u, 0.101 + 0.154 * j + 0.012 * v, 0.005), back)
    }
  } else {
    for (const d of [-1, 1]) {
      b.grid(6, 3, (u, v) => pad(0.5 + d * (0.072 + 0.162 * u), 0.5 + 0.076 * v + 0.042 * u, 0.003), back)
      b.grid(6, 1, (u, v) => pad(0.5 + d * (0.072 + 0.162 * u), 0.564 + 0.012 * v + 0.042 * u, 0.005), welt)
    }
  }
  const cushion = (u: number, v: number, drop = 0, lift = 0): V => {
    const t = 2 * u - 1
    return [
      x + 0.224 * t * (1 - 0.145 * v ** 6),
      mix(
        base + 0.078 * smooth(0.52, 0.957, Math.abs(t)) * (1 - 0.672 * v ** 4) + 0.031 * v - 0.042 * v ** 10,
        floorHeight + 0.059,
        drop
      ) + lift,
      z - 0.039 - 0.485 * v - 0.036 * t * t + 0.102 * t ** 4 * v ** 3,
    ]
  }
  b.grid(12, 8, cushion, hide)
  for (let j = 0; j < 4; j++)
    b.grid(6, 1, (u, v) => cushion(0.256 + 0.488 * u, 0.386 + 0.135 * j + 0.011 * v, 0, 0.002), back)
  for (const e of [0, 1]) {
    b.grid(12, 1, (u, v) => cushion(u, e, v), back)
    b.grid(1, 8, (u, v) => cushion(e, v, u), back)
    b.grid(1, 8, (u, v) => cushion(0.5 + (e - 0.5) * 0.669 + 0.013 * (u - 0.5), v, 0, 0.003), welt)
    b.box(x + (e - 0.5) * 0.277, floorHeight + 0.058, z - 0.273, 0.037, 0.116, 0.492, back)
  }
}

// Follow a meridian over the crown to keep the stripe a constant width.
// All the catches and vents use driver materials so the helmet disappears
// as a single unit in the showroom and in the driver's camera.
export function helmetTrim(
  b: Batch,
  model: number,
  cap: (a: number, t: number, lift: number) => V,
  suit: Surface,
  stripe: Surface
) {
  const [x, y, z] = cabinMounts[model].helmet
  const [rx, ry, rz] = helmetRadii
  const liner: Surface = [0x0a101a, 24]
  const metal: Surface = [0xa9b1bf, 24]
  const crest = (u: number, v: number, lift: number): V => {
    const a = 0.188 * u,
      t = 0.494 + 2.729 * v
    return [
      x + (rx + lift) * Math.sin(a),
      y + (ry + lift) * Math.cos(a) * Math.sin(t),
      z - (rz + lift) * Math.cos(a) * Math.cos(t),
    ]
  }
  b.grid(4, 16, (u, v) => crest(2 * u - 1, v, 0.003), stripe)
  b.grid(24, 1, (u, v) => cap(TAU * u, -0.688 + 0.126 * v, 0.003), stripe)
  b.grid(24, 2, (u, v) => cap(TAU * u, -1.041 + 0.224 * v, 0.003), liner)
  for (const d of [-1, 1]) {
    b.grid(1, 16, (u, v) => crest(d * (1.214 + 0.283 * u), v, 0.003), suit)
    const sweep = (u: number, v: number, lift = 0) =>
      cap(
        d * mix(1.274, Math.PI, u),
        0.128 + 0.308 * Math.sin(u * Math.PI) - 0.483 * u + v * (0.431 - 0.207 * u),
        0.004 + lift
      )
    b.grid(10, 3, sweep, liner)
    b.grid(10, 1, (u, v) => sweep(u, 0.102 + 0.341 * v, 0.002), stripe)
    const hinge = (t: number): V => [x + d * (rx + t), y + 0.028, z - 0.027]
    b.tube(hinge(-0.014), hinge(0.007), 0.034, liner, 12, 0.028)
    b.tube(hinge(0.006), hinge(0.009), 0.021, metal, 10, 0.019)
    b.tube(hinge(0.009), hinge(0.011), 0.011, suit, 6)
    for (let i = 0; i < 3; i++) {
      b.grid(1, 2, (u, v) => cap(d * (0.513 + 0.124 * i + 0.071 * u + 0.077 * v), -0.467 + 0.188 * v, 0.004), liner)
    }
  }
  for (const t of [0.311, 0.433])
    b.grid(8, 1, (u, v) => cap(Math.PI + 0.377 * (2 * u - 1), t + 0.053 * v, 0.007), liner)
}

// Closed models reveal only the helmet and arms. The open cars expose
// the full driver, down to both harness straps and the pedals.
export function suitedDriver(b: Batch, model: number, shoulderZ: number, suit: Surface, stripe: Surface) {
  const [x, y] = cabinMounts[model].helmet
  const hip = floorHeight + (model === 6 ? 0.275 : 0.225)
  const torso = (u: number, v: number, lift = 0): V => {
    const a = u * TAU
    const shoulder = smooth(0.514, 0.937, v)
    return [
      x + (0.158 + 0.038 * shoulder + lift) * Math.cos(a),
      mix(hip, y - 0.22, v),
      shoulderZ - 0.084 * (1 - v) + (0.123 + lift) * Math.sin(a),
    ]
  }
  b.grid(16, 8, torso, suit)
  for (const d of [-1, 1]) {
    b.grid(2, 8, (u, v) => torso(0.75 + d * (0.024 + 0.085 * v + 0.038 * u), v, 0.008), stripe)
    const seat: V = [x + d * 0.083, hip, shoulderZ - 0.062]
    const knee: V = [x + d * 0.119, hip + 0.066, shoulderZ - 0.421]
    const foot: V = [x + d * 0.087, 0.232, shoulderZ - 0.731]
    b.tube(seat, knee, 0.112, suit, 10, 0.082)
    b.tube(knee, foot, 0.078, suit, 8, 0.049)
    b.beam(foot, [foot[0], 0.219, foot[2] - 0.147], 0.109, 0.083, suit)
  }
}
