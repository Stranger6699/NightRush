import { mix, TAU } from '../game/math'
import { profiles } from './carProfile'
import { type Batch, type Surface, type V } from './mesh'

// Local +X points outboard. Rim and rotor radii, spoke setback and caliper
// position are independent of the common rolling radius.
const designs = [
  { rim: 0.256, rotor: 0.192, inset: 0.015, discX: 0.032, hub: 0.093, caliper: 0xff3215 },
  { rim: 0.27, rotor: 0.205, inset: 0.013, discX: 0.035, hub: 0.094, caliper: 0xffae0a },
  { rim: 0.24, rotor: 0.169, inset: 0.056, discX: -0.005, hub: 0.087, caliper: 0xe22d1d },
  { rim: 0.233, rotor: 0.174, inset: 0.013, discX: 0.021, hub: 0.085, caliper: 0xace719 },
  { rim: 0.264, rotor: 0.202, inset: 0.03, discX: 0.024, hub: 0.096, caliper: 0xff5218 },
  { rim: 0.273, rotor: 0.212, inset: 0.011, discX: 0.036, hub: 0.097, caliper: 0x28edff },
  { rim: 0.237, rotor: 0.17, inset: 0.028, discX: 0.012, hub: 0.077, caliper: 0x35b9d8 },
  { rim: 0.277, rotor: 0.218, inset: 0.014, discX: 0.039, hub: 0.103, caliper: 0xf41732 },
]

const enamel: Surface = [0xffffff, 11]
const alloy: Surface = [0xc3cad3, 5]
const graphite: Surface = [0x454854, 5]
const sidewall: Surface = [0x272932, 15]
const shadow = 0x0d0e13
const polar = (x: number, r: number, a: number): V => [x, r * Math.cos(a), r * Math.sin(a)]

// Turn a profile on the axle with a hard edge between adjacent bands.
function band(b: Batch, x: number, r: number, end: number, radius: number, s: Surface, segments = 48) {
  b.grid(segments, 1, (u, v) => polar(mix(x, end, v), mix(r, radius, v), TAU * u), s)
}

function disc(b: Batch, [x, y, z]: V, radius: number, s: Surface, n: number) {
  const p = (a: number): V => [x, y + radius * Math.cos(a), z + radius * Math.sin(a)]
  for (let i = 0; i < n; i++) b.tri([x, y, z], p((i * TAU) / n), p(((i + 1) * TAU) / n), s)
}

function tire(b: Batch, m: number) {
  const { tireHalfWidth: w, tireRadius: r } = profiles[m]
  const { rim } = designs[m]
  const tread: Surface = [0x272932, 14]
  const flat = w - 0.036
  // Reserve the outer eighth of each UV edge for a rolled shoulder.
  b.grid(
    48,
    2,
    (u, v) => polar(flat * (2 * v - 1), r - 0.0015 * (2 * v - 1) ** 2, TAU * u),
    tread,
    [0, 0.125, 1, 0.875]
  )
  for (const d of [-1, 1]) {
    b.grid(
      48,
      d < 0 ? 2 : 3,
      (u, v) => {
        const a = v * Math.PI * 0.5
        return polar(d * (flat + 0.032 * Math.sin(a)), r - 0.0015 - 0.031 * (1 - Math.cos(a)), TAU * u)
      },
      tread,
      d < 0 ? [0, 0.125, 1, 0] : [0, 0.875, 1, 1]
    )
  }
  const shoulder = r - 0.0325
  b.grid(48, 4, (u, v) => polar(w - 0.004 * (2 * v - 1) ** 2, mix(shoulder, rim + 0.007, v), TAU * u), sidewall)
  band(b, w - 0.004, rim + 0.007, w - 0.002, rim, [0x14161d, 3])
  band(b, -w + 0.004, shoulder, -w + 0.007, rim, [0x171922, 3])
}

function rotor(b: Batch, m: number) {
  const { rotor: r, discX: x } = designs[m]
  band(b, x - 0.022, r, x - 0.003, r, graphite, 36)
  band(b, x - 0.003, r, x, r - 0.004, [0x60616c, 5], 36)
  // The radial subdivisions keep the slots smooth. The fragment shader
  // filters the fine machining marks and drilled holes at a distance.
  b.grid(36, m === 2 ? 4 : 2, (u, v) => polar(x, r - 0.004 - 0.068 * v, TAU * u), [
    m === 1 ? 0x686b71 : 0x898c93,
    18,
  ])
  band(b, x, r - 0.072, x - 0.003, r - 0.077, graphite, 36)
  band(b, x - 0.003, r - 0.077, x - 0.003, 0.089, 0x2f313c, 36)
  band(b, x - 0.003, 0.089, x + 0.013, 0.08, graphite, 36)
  if (m !== 2)
    for (let i = 0; i < 10; i++) disc(b, polar(x - 0.002, r - 0.088, (i * TAU) / 10), 0.005, [0x90939c, 5], 6)
}

// Spoke stations are [radius, offset along the arc, width, outside face].
// Keeping the offset in metres makes two branches meet at the fork.
type Station = [number, number, number, number]
function blade(b: Batch, angle: number, a: Station, z: Station, bow: number, steps: number) {
  const section = (u: number, side: number, depth: number) => {
    const r = mix(a[0], z[0], u)
    const curve = Math.sin(u * Math.PI)
    const width = mix(a[2], z[2], u) * (1 - 0.16 * curve)
    const offset = mix(a[1], z[1], u) + width * 0.5 * side
    return polar(mix(a[3], z[3], u) + bow * curve - depth, r, angle + offset / r)
  }
  const strip = (s: number, d: number, s1: number, d1: number, surface: Surface) =>
    b.grid(steps, 1, (u, v) => section(u, mix(s, s1, v), mix(d, d1, v)), surface)
  strip(-0.71, 0, 0.71, 0, enamel)
  for (const sign of [-1, 1]) {
    strip(0.71 * sign, 0, sign, 0.004, alloy)
    strip(sign, 0.004, 0.86 * sign, 0.024, graphite)
  }
  strip(-0.86, 0.024, 0.86, 0.024, graphite)
}

function rim(b: Batch, m: number) {
  const { tireHalfWidth: w } = profiles[m]
  const { rim: lip, inset, hub, discX } = designs[m]
  const face = w - inset
  const barrel = lip - 0.023
  const polished = m === 2 || m === 6
  band(b, w - 0.002, lip, w - 0.006, lip - 0.004, alloy)
  band(b, w - 0.006, lip - 0.004, w - 0.006, lip - 0.009, polished ? alloy : enamel)
  band(b, w - 0.006, lip - 0.009, face, lip - 0.014, polished ? alloy : graphite)
  band(b, face, lip - 0.014, face - 0.006, barrel, enamel)
  band(b, face - 0.006, barrel, -w + 0.019, barrel, 0x1b1e28)
  // At full lock the inboard flange, dust shield and hub can be seen
  // past the bumper. Set the backing plate behind the caliper bridge.
  band(b, -w + 0.019, barrel, -w + 0.007, lip, graphite)
  disc(b, [discX - 0.041, 0, 0], barrel, shadow, 48)
  band(b, discX - 0.041, 0.096, -w + 0.01, 0.07, 0x252831, 24)
  disc(b, [-w + 0.01, 0, 0], 0.07, shadow, 24)

  const count = [7, 5, 5, 12, 5, 6, 8, 5][m]
  const valve = (TAU * 0.375) / count
  const stem = polar(face - 0.006, barrel - 0.009, valve)
  b.tube(polar(face - 0.014, barrel + 0.001, valve), stem, 0.006, graphite, 6, 0.0045, false)
  b.tube(stem, polar(face + 0.002, barrel - 0.014, valve), 0.0045, [0x757986, 5], 6, 0.004)
  for (let i = 0; i < count; i++) {
    const a = (TAU * i) / count
    const end = barrel + 0.006,
      x = face - 0.004
    if (m === 0) {
      blade(b, a, [0.064, 0, 0.041, hub - 0.003], [0.103, 0, 0.044, 0.098], 0, 1)
      for (const d of [-1, 1]) blade(b, a, [0.103, d * 0.011, 0.022, 0.098], [end, d * 0.05, 0.023, x], 0.009, 3)
    } else if (m === 1) {
      blade(b, a, [0.064, 0, 0.057, hub - 0.003], [0.139, 0.014, 0.054, 0.114], 0.003, 2)
      blade(b, a, [0.139, 0.001, 0.028, 0.114], [end, -0.042, 0.029, x], 0.006, 3)
      blade(b, a, [0.139, 0.028, 0.026, 0.114], [end, 0.097, 0.054, x], 0.011, 3)
    } else if (m === 3) {
      // Twelve straight spokes and a thick rim protector on the rally wheel.
      blade(b, a, [0.063, 0, 0.029, hub - 0.003], [end, 0, 0.021, x], 0.012, 3)
    } else if (m === 4) {
      // A recessed split five-spoke. Both shoulders meet the polished lip.
      blade(b, a, [0.064, 0, 0.063, hub - 0.004], [0.129, 0, 0.066, x - 0.003], 0.005, 2)
      for (const d of [-1, 1])
        blade(b, a, [0.129, d * 0.0165, 0.033, x - 0.003], [end, d * 0.062, 0.045, x], 0.011, 3)
    } else if (m === 5) {
      // A swept turbine vane and a slim trailing brace feed the brake disc.
      blade(b, a, [0.062, 0, 0.047, hub - 0.003], [end, 0.091, 0.066, x], 0.014, 5)
      blade(b, a, [0.092, -0.004, 0.018, hub + 0.011], [end, -0.046, 0.02, x - 0.003], 0.009, 4)
    } else if (m === 6) {
      // The SP's eight short, convex spokes flare into a turned alloy lip.
      blade(b, a, [0.062, 0, 0.042, hub - 0.006], [end, 0, 0.059, x], 0.019, 6)
      const bolt = a + Math.PI / count
      b.tube(polar(face, end, bolt), polar(face + 0.007, end, bolt), 0.005, alloy, 8, 0.004)
    } else if (m === 7) {
      // A thin, deep V with a floating cross brace over the drilled disc.
      for (const d of [-1, 1])
        blade(b, a, [0.063, 0.013 * d, 0.027, hub - 0.005], [end, 0.119 * d, 0.032, x], 0.009, 6)
      const tip = (t: number) => polar(x - 0.004, 0.201 + 0.026 * t * t, a + 0.385 * t)
      b.grid(
        8,
        2,
        (u, v) => {
          const q = 2 * u - 1
          const [px, py, pz] = tip(q)
          return [px + v * 0.005, py * (1 + v * 0.052), pz * (1 + v * 0.052)]
        },
        enamel
      )
    } else {
      blade(b, a, [0.064, 0, 0.056, hub - 0.003], [end, 0, 0.083, x], 0.017, 5)
      // Exposed hardware inside the polished lip of the split rim.
      for (const t of [0.25, 0.5, 0.75]) {
        const bolt = a + (TAU * t) / count
        b.tube(polar(face - 0.006, end, bolt), polar(face + 0.001, end, bolt), 0.0037, [0x9b9ea8, 5], 6, 0.0033)
      }
    }
  }
}

function center(b: Batch, m: number) {
  const { hub: x, discX } = designs[m]
  band(b, discX + 0.013, 0.08, x - 0.008, 0.074, graphite, 36)
  band(b, x - 0.008, 0.074, x, 0.068, enamel, 36)
  band(b, x, 0.068, x, 0.03, enamel, 36)
  const lock = m === 1 || m === 5 || m === 7
  if (lock) {
    b.tube([x, 0, 0], [x + 0.01, 0, 0], 0.052, graphite, 6, 0.047)
    b.ring([x + 0.011, 0, 0], 0.034, 0.03, [m === 5 ? 0x28edff : m === 7 ? 0xf41732 : 0xdb8b21, 5], 24, 'x')
  } else {
    for (let i = 0; i < 5; i++) {
      const a = (TAU * (i + 0.5)) / 5
      disc(b, polar(x + 0.001, 0.051, a), 0.013, shadow, 8)
      b.tube(polar(x + 0.001, 0.051, a), polar(x + 0.008, 0.051, a), 0.009, alloy, 6, 0.008)
    }
  }
  const cap = x + (lock ? 0.012 : 0.005)
  band(b, lock ? cap - 0.002 : x, 0.03, cap, 0.025, alloy, 36)
  disc(b, [cap, 0, 0], 0.025, shadow, 36)
  for (const d of [-1, 1]) {
    const p = (u: number, v: number): V => [cap + 0.001, 0.021 * v, 0.005 * d - 0.01 * v + 0.006 * u]
    b.quad(p(-0.5, -0.5), p(0.5, -0.5), p(0.5, 0.5), p(-0.5, 0.5), alloy)
  }
}

export function wheel(b: Batch, m: number) {
  tire(b, m)
  rotor(b, m)
  rim(b, m)
  center(b, m)
}

// A fixed caliper bridges the disc from the trailing side. It shares the
// steering rack with the rim, but does not spin with the rotor.
export function brakes(b: Batch, m: number) {
  const { rotor: r, discX, caliper } = designs[m]
  const coat: Surface = [caliper, 5, 1.65]
  const shell = (u: number, v: number, x: number) => {
    const end = (2 * u - 1) ** 4
    const radius = mix(r - 0.052 + 0.016 * end, r + 0.026 - 0.012 * end, v)
    return polar(discX + x, radius, Math.PI * 0.5 + 1.08 * (u - 0.5))
  }
  const path = [
    [0, 0.005],
    [0, 0.026],
    [0.1, 0.036],
    [0.8, 0.036],
    [1, 0.021],
    [1, -0.035],
    [0.8, -0.035],
    [0.8, 0.005],
  ]
  for (let i = 0; i < path.length; i++) {
    const [v0, x0] = path[i],
      [v1, x1] = path[(i + 1) % path.length]
    b.grid(10, 1, (u, v) => shell(u, mix(v0, v1, v), mix(x0, x1, v)), coat)
  }
  for (const end of [0, 1]) {
    const p = (i: number) => shell(end, path[i][0], path[i][1])
    b.quad(p(0), p(1), p(2), p(7), coat)
    b.tri(p(2), p(3), p(7), coat)
    b.quad(p(3), p(4), p(5), p(6), coat)
    const a = end ? 0.84 : 0.16
    b.grid(1, 1, (u, v) => shell(a + 0.031 * u, 0.16 + 0.56 * v, 0.037), graphite)
    disc(b, shell(end ? 0.94 : 0.06, 0.49, 0.037), 0.005, alloy, 8)
  }
  for (const row of [0.37, 0.49])
    b.grid(6, 1, (u, v) => shell(0.295 + 0.41 * u + v * 0.014, row + 0.059 * v, 0.037), alloy)
}
