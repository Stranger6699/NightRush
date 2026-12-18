import { type BufferGeometry } from 'three'
import { clamp, mix, smooth, TAU } from '../game/math'
import { Batch, type V, type Surface } from './mesh'

/* Body shop. The exterior is lofted along the local Z axis. A car points
 * down -Z. Paint, glass, tail light lenses and metal share a single shader. */
const paint: Surface = [0xffffff, 1],
  glass: Surface = [0x192339, 2]
const rubber: Surface = [0x1f2129, 3],
  carbon: Surface = [0x191b23, 4]
const chrome: Surface = [0x90969e, 5],
  gunmetal: Surface = [0x454958, 5]
const black: Surface = [0x0b0c12, 0],
  smoked: Surface = [0x1c1824, 2]
const red: Surface = [0xff132c, 7, 1.68],
  redHot: Surface = [0xff3e42, 7, 2.35]
const amber: Surface = [0xff6e0b, 6, 1.6],
  beam: Surface = [0xcaf4ff, 8, 2.15]
const plate: Surface = [0xffffff, 9],
  badge: Surface = [0xffffff, 10],
  handle: Surface = [0x515665, 5]
const wheelPaint: Surface = [0xb5a7a1, 11]
const rearGlass: Surface = [0x192339, 12]

type Profile = {
  rearAxle: number
  frontAxle: number
  length: number
  shoulder: number
  height: number
  nose: number
  deck: number
  tail: number
  roof: [number, number, number, number]
  hoodWidth: number
}
export const profiles: Profile[] = [
  {
    rearAxle: 1.405,
    frontAxle: -1.365,
    length: 2.26,
    shoulder: 0.815,
    height: 1.345,
    nose: 0.65,
    deck: 0.88,
    tail: 0.91,
    roof: [-1.02, -0.28, 0.43, 1.54],
    hoodWidth: 0.793,
  },
  {
    rearAxle: 1.36,
    frontAxle: -1.44,
    length: 2.315,
    shoulder: 0.82,
    height: 1.16,
    nose: 0.49,
    deck: 0.838,
    tail: 0.938,
    roof: [-1.43, -0.44, 0.16, 1.25],
    hoodWidth: 0.76,
  },
  {
    rearAxle: 1.335,
    frontAxle: -1.35,
    length: 2.22,
    shoulder: 0.86,
    height: 1.385,
    nose: 0.695,
    deck: 0.877,
    tail: 0.921,
    roof: [-0.96, -0.3, 0.61, 1.3],
    hoodWidth: 0.806,
  },
]

function bodyShell(b: Batch, m: number) {
  const profile = profiles[m]
  const { length: L, frontAxle: f, rearAxle: r, deck, shoulder, nose, tail, roof, hoodWidth } = profile
  const [wind, top, back, trunk] = roof
  const bulge = (z: number) => Math.exp(-(((z - r) / 0.565) ** 2)) + Math.exp(-(((z - f) / 0.54) ** 2))
  const width = (z: number) => {
    const base = m === 1 ? 0.956 : m === 2 ? 0.932 : 0.945
    return (
      base +
      bulge(z) * (m === 2 ? 0.098 : 0.095) -
      (m === 1 ? 0.13 : 0.081) * smooth(-L + 0.52, -L, z) -
      (base - tail + 0.008) * smooth(L - 0.35, L, z) +
      0.025 * smooth(0.1, 1.1, z)
    )
  }
  const deckY = (z: number) =>
    mix(nose, shoulder, smooth(-L - 0.14, wind + 0.09, z)) + (deck - shoulder) * smooth(wind, trunk, z)
  const lipY = (z: number) => deckY(z) + (m === 1 ? 0.121 : 0.087) * bulge(z) - 0.021
  const tireCut = (z: number) => {
    const d = Math.min(Math.abs(z - r), Math.abs(z - f))
    return d < 0.434 ? 0.338 + Math.sqrt(0.434 ** 2 - d * d) * 0.992 : 0.153 + 0.185 * smooth(0.47, 0.434, d)
  }
  const sideX = (z: number, v: number) => width(z) + 0.014 * Math.sin(v * Math.PI * 1.33) - 0.05 * (1 - v) ** 3
  const bodyPoint = (side: number, z: number, v: number): V => [
    side * sideX(z, v),
    mix(tireCut(z), lipY(z) - 0.018, v),
    z,
  ]
  const bumper = (end: number) => {
    const z = L * end,
      w = width(z),
      h = deckY(z)
    const under = end > 0 ? 0.295 : 0.149
    b.quad([-w + 0.045, under, z], [w - 0.045, under, z], [w, h - 0.047, z], [-w, h - 0.047, z], paint)
    b.quad([-w, h - 0.047, z], [w, h - 0.047, z], [w - 0.071, h, z], [-w + 0.071, h, z], paint)
    b.box(0, 0.18, z - end * 0.265, w * 1.88, 0.086, 0.62, carbon)
  }
  bumper(-1)
  bumper(1)
  b.box(0, 0.178, 0, 1.74, 0.125, 2.02, black)
  b.box(0, 0.305, 0, 1.474, 0.336, L * 2 - 0.11, black)
  b.box(0, 0.19, 0, 1.59, 0.081, L * 2 - 0.12, carbon)
  for (const side of [-1, 1]) {
    const sides = [-L, f - 0.47, f - 0.434, f + 0.434, f + 0.47, r - 0.47, r - 0.434, r + 0.434, r + 0.47, L]
    for (let i = 0; i < sides.length - 1; i++) {
      const a = sides[i],
        d = sides[i + 1]
      const arch = Math.abs(d - a - 0.868) < 0.01
      b.grid(arch ? 42 : Math.ceil((d - a) * 17), 5, (u, v) => bodyPoint(side, mix(a, d, u), v), paint)
      b.grid(
        arch ? 42 : Math.ceil((d - a) * 17),
        1,
        (u, v) => {
          const z = mix(a, d, u)
          return [side * (sideX(z, 0) - v * 0.194), tireCut(z), z]
        },
        carbon
      )
    }
    b.grid(
      84,
      7,
      (u, v) => {
        const z = mix(-L, L, u),
          x = width(z)
        const a = v * Math.PI * 0.5
        return [
          side * (x - 0.099 * (1 - Math.cos(a))),
          lipY(z) - 0.018 + (0.047 - 0.009 * smooth(0.8, 1.1, z)) * Math.sin(a),
          z,
        ]
      },
      paint
    )
    b.grid(
      80,
      12,
      (u, v) => {
        const z = mix(-L, L, u),
          x = width(z) - 0.099
        return [side * x * v, mix(deckY(z) + 0.013, lipY(z) + 0.029 - 0.009 * smooth(0.8, 1.1, z), v ** 3), z]
      },
      paint
    )
    // Flared arches, recessed liners and a machined edge around all four wheels.
    for (const axle of [f, r]) {
      b.grid(
        42,
        5,
        (u, v) => {
          const a = mix(-1.19, 1.19, u)
          const rr = 0.446 + v * 0.046,
            z = axle + Math.sin(a) * rr
          return [side * (width(z) + 0.015 + Math.sin(v * Math.PI) * 0.012), 0.331 + Math.cos(a) * rr, z]
        },
        m === 2 ? carbon : paint
      )
      b.grid(
        46,
        2,
        (u, v) => {
          const a = mix(-1.67, 1.67, u)
          const z = axle + Math.sin(a) * 0.424
          return [side * (width(z) + 0.011 - v * 0.22), 0.338 + Math.cos(a) * 0.424, z]
        },
        rubber
      )
      if (m === 2)
        for (let j = 0; j <= 6; j++) {
          const a = mix(-1.05, 1.05, j / 6),
            z = axle + Math.sin(a) * 0.47
          b.box(side * (width(z) + 0.048), 0.331 + Math.cos(a) * 0.47, z, 0.012, 0.019, 0.019, chrome)
        }
    }
    const edge = (z: number, y: number, dx = 0): V => {
      const v = clamp((y - tireCut(z)) / (lipY(z) - 0.018 - tireCut(z)))
      return [side * (sideX(z, v) + 0.005 + dx), y, z]
    }
    for (const [start, end] of [
      [-L + 0.1, f - 0.45],
      [f + 0.45, r - 0.45],
      [r + 0.45, L - 0.09],
    ]) {
      b.grid(
        16,
        1,
        (u, v) => {
          const z = mix(start, end, u)
          return [side * (width(z) - 0.03 + v * 0.06), 0.115 + v * 0.081, z]
        },
        carbon
      )
      b.grid(
        16,
        1,
        (u, v) => {
          const z = mix(start, end, u)
          return [side * (width(z) + 0.03), 0.127 + v * 0.017, z]
        },
        paint
      )
    }
    b.box(side * 0.956, 0.132, 0.015, 0.157, 0.073, 1.88, carbon)
    b.beam([side * 1.021, 0.171, -0.918], [side * 1.029, 0.171, 0.923], 0.017, 0.021, gunmetal)
    for (const [z, tilt] of [
      [-0.758, 0.07],
      [0.768, -0.14],
    ]) {
      b.grid(1, 15, (u, v) => edge(z + tilt * (1 - v) + u * 0.007, 0.238 + v * 0.555), rubber)
    }
    b.grid(
      38,
      1,
      (u, v) => {
        const z = mix(-0.818, 0.949, u)
        return edge(z, 0.735 + 0.051 * u + 0.008 * v)
      },
      carbon
    )
    b.box(side * (width(0.538) + 0.021), 0.72, 0.538, 0.027, 0.032, 0.191, handle)
    b.box(side * (width(0.538) + 0.04), 0.72, 0.574, 0.007, 0.01, 0.09, chrome)
    if (m === 1) {
      b.quad(
        edge(0.14, 0.263, 0.032),
        edge(0.755, 0.213, 0.042),
        edge(0.954, 0.666, 0.03),
        edge(0.72, 0.631, 0.064),
        black
      )
      b.beam(edge(0.146, 0.26, 0.04), edge(0.7, 0.625, 0.071), 0.05, 0.042, carbon)
      for (let i = 0; i < 3; i++)
        b.beam(edge(0.48 + i * 0.072, 0.25, 0.063), edge(0.77 + i * 0.048, 0.61, 0.069), 0.015, 0.026, gunmetal)
    } else {
      for (let i = 0; i < 3; i++) {
        const z = -0.864 + i * 0.057
        b.beam(edge(z, 0.481, 0.024), edge(z - 0.061, 0.633, 0.021), 0.031, 0.016, carbon)
      }
    }
  }

  const roofBase = (z: number) => deckY(z) + 0.016
  const cabinH = (z: number) => {
    const frontK = clamp((z - wind) / (top - wind)),
      backK = clamp((trunk - z) / (trunk - back))
    const k = Math.min(frontK, backK)
    const h = k * (1.28 - 0.28 * k)
    return mix(roofBase(z), profile.height, h) + 0.027 * Math.sin(Math.PI * clamp((z - wind) / (trunk - wind)))
  }
  const cabinW = (z: number) => hoodWidth - (cabinH(z) - roofBase(z)) * 0.318
  const pane = (z: number, u: number): V => [cabinW(z) * u, cabinH(z) - 0.046 * u * u, z]
  const breaks = [wind, wind + 0.035, top - 0.018, top + 0.04, back, back + 0.046, trunk - 0.035, trunk]
  for (let j = 0; j < breaks.length - 1; j++) {
    const surface = j === 5 && m === 0 ? rearGlass : j === 1 || j === 5 ? glass : j === 3 ? paint : carbon
    b.grid(18, 16, (u, v) => pane(mix(breaks[j], breaks[j + 1], u), v * 2 - 1), surface)
  }
  for (const side of [-1, 1]) {
    const windowPoint = (z: number, v: number, extra = 0): V => {
      const baseW = hoodWidth + 0.034 + Math.sin(((z - wind) / (trunk - wind)) * Math.PI) * 0.036
      return [
        side * (mix(baseW, cabinW(z), v) + 0.016 * Math.sin(v * Math.PI) + extra),
        mix(roofBase(z) - 0.01, cabinH(z) - 0.046, v),
        z,
      ]
    }
    const strips = [wind, wind + 0.17, top + 0.66, top + 0.73, trunk - (m === 1 ? 0.682 : 0.49), trunk]
    for (let i = 0; i < strips.length - 1; i++) {
      const solid = i === 0 || i === 4
      b.grid(
        18,
        6,
        (u, v) => windowPoint(mix(strips[i], strips[i + 1], u), v),
        solid ? paint : i === 2 ? carbon : glass
      )
    }
    b.grid(48, 2, (u, v) => windowPoint(mix(wind + 0.02, trunk - 0.04, u), v * 0.073, 0.005), carbon)
    b.grid(48, 2, (u, v) => windowPoint(mix(wind, trunk, u), 1 - v * 0.11, 0.005), paint)
    for (const [a, d] of [
      [wind, top],
      [back, trunk],
    ]) {
      b.grid(
        28,
        1,
        (u, v) => {
          const p = pane(mix(a, d, u), side * (1 - 0.055 * v))
          p[1] += 0.004
          return p
        },
        carbon
      )
    }
    const z0 = wind + 0.352
    b.beam([side * 0.807, 0.893, z0], [side * 1.012, 0.99, z0 - 0.035], 0.051, 0.046, carbon)
    b.grid(
      15,
      9,
      (u, v) => {
        const a = u * TAU,
          t = v * Math.PI
        return [
          side * (1.055 + 0.132 * Math.cos(a) * Math.sin(t)),
          1.009 + 0.057 * Math.cos(t),
          z0 + 0.084 * Math.sin(a) * Math.sin(t),
        ]
      },
      m === 2 ? paint : carbon
    )
    b.box(side * 1.066, 1.004, z0 + 0.066, 0.184, 0.056, 0.027, gunmetal)
    b.box(side * 1.083, 1.009, z0 - 0.069, 0.126, 0.011, 0.006, amber)
    // Hood shut line, angled brake cooling slots.
    b.grid(
      36,
      1,
      (u, v) => {
        const z = mix(-L, wind, u),
          x = width(z) - 0.099
        return [side * (0.652 - 0.15 * u + 0.008 * v), mix(deckY(z) + 0.016, lipY(z) + 0.036, (0.6 / x) ** 3), z]
      },
      carbon
    )
    const slot = (z: number, x: number, depth: number): V => {
      const k = x / (width(z) - 0.099)
      return [side * x, mix(deckY(z) + 0.013, lipY(z) + 0.029, k ** 3) + depth, z]
    }
    if (m === 1) {
      b.grid(
        10,
        14,
        (u, v) => slot(-L + 0.315 + v * 0.403 + 0.103 * u, 0.288 + u * (0.114 + 0.167 * v), 0.004),
        carbon
      )
      for (let i = 0; i < 4; i++)
        b.grid(
          12,
          2,
          (u, v) => slot(-L + 0.417 + i * 0.068 + 0.103 * u + v * 0.018, 0.285 + u * (0.149 + i * 0.027), 0.016),
          gunmetal
        )
    } else
      for (let i = 0; i < (m === 2 ? 2 : 5); i++) {
        const z = -L + 0.47 + i * 0.073
        b.grid(
          12,
          4,
          (u, v) => slot(z + u * 0.044 + 0.041 * v, 0.207 + 0.32 * u, 0.004 + 0.018 * Math.sin(v * Math.PI)),
          carbon
        )
      }
  }
  if (m === 1 || m === 2) {
    for (let i = 0; i < 7; i++) {
      const z = mix(back + 0.135, trunk - 0.083, i / 7)
      b.beam(pane(z, -0.97), pane(z, 0.97), 0.076, 0.038, carbon)
    }
  } else {
    b.grid(
      18,
      9,
      (u, v) => [
        0.038 * Math.sin(u * TAU) * (1 - v),
        1.35 + 0.101 * v,
        back - 0.16 + 0.105 * Math.cos(u * TAU) * (1 - v) + 0.112 * v,
      ],
      carbon
    )
  }
}

function rear(b: Batch, m: number) {
  const { length: z, deck: h, tail: w } = profiles[m]
  const height = m === 1 ? 0.67 : 0.691
  // Wrap the lower valance into the quarter panels with a painted roll
  // above the diffuser, leaving room for the exhaust tips.
  const rearPanel = (x: number, v: number, raised = 0): V => {
    const edge = smooth(0.82, 1, Math.abs(x))
    const lip = smooth(0.1, 0.33, v) * (1 - 0.48 * smooth(0.72, 1, v))
    const breadth = w + 0.056 + 0.009 * lip
    return [
      x * breadth,
      0.318 + 0.228 * v - 0.055 * edge * (1 - v),
      z + 0.064 + 0.059 * lip - 0.219 * edge + raised,
    ]
  }
  b.grid(64, 9, (u, v) => rearPanel(u * 2 - 1, v), paint)
  b.grid(
    64,
    2,
    (u, v) => {
      const p = rearPanel(2 * u - 1, 0)
      return [p[0], p[1] + 0.004 * v, p[2] - 0.127 * v]
    },
    carbon
  )
  b.grid(
    64,
    2,
    (u, v) => {
      const p = rearPanel(2 * u - 1, 1)
      return [p[0], p[1] + 0.008 * v, p[2] - 0.108 * v]
    },
    gunmetal
  )
  b.box(0, 0.624, z + 0.02, w * 1.978, 0.061, 0.055, carbon)
  b.box(0, 0.301, z + 0.041, 1.778, 0.061, 0.089, carbon)
  b.box(0, 0.225, z + 0.047, 1.801, 0.132, 0.118, carbon)
  b.grid(
    56,
    8,
    (u, v) => {
      const x = u * 2 - 1,
        a = Math.abs(x)
      return [
        x * 0.951,
        0.126 + 0.078 * smooth(0.79, 1, a) + 0.057 * (1 - v),
        z - 0.32 + v * (0.519 - 0.093 * a * a),
      ]
    },
    carbon
  )
  b.grid(
    56,
    2,
    (u, v) => {
      const x = u * 2 - 1,
        a = Math.abs(x)
      return [x * 0.951, 0.128 + 0.078 * smooth(0.79, 1, a) - 0.032 * v, z + 0.199 - 0.093 * a * a - 0.025 * v]
    },
    gunmetal
  )
  b.box(0, height, z + 0.03, w * 1.99, m === 1 ? 0.228 : 0.292, 0.071, smoked)
  b.box(0, h - 0.031, z + 0.061, w * 2.035, 0.057, 0.157, paint)
  b.box(0, h + 0.004, z + 0.083, w * 2.052, 0.025, 0.127, carbon)
  b.box(0, 0.416, z + 0.114, 0.532, 0.216, 0.044, carbon)
  b.box(0, 0.417, z + 0.138, 0.472, 0.168, 0.008, gunmetal)
  b.quad(
    [-0.221, 0.341, z + 0.143],
    [0.221, 0.341, z + 0.143],
    [0.221, 0.491, z + 0.143],
    [-0.221, 0.491, z + 0.143],
    plate
  )
  b.box(0, 0.511, z + 0.135, 0.238, 0.007, 0.015, [0xbfdbff, 6, 1.08])
  b.quad(
    [-0.177, 0.652, z + 0.072],
    [0.177, 0.652, z + 0.072],
    [0.177, 0.728, z + 0.072],
    [-0.177, 0.728, z + 0.072],
    badge
  )
  for (let i = -3; i <= 3; i++) {
    b.box(0.129 * i, 0.192, z + 0.104, 0.027, 0.163, 0.208, carbon)
    if (i !== 0) b.box(0.129 * i, 0.213, z + 0.211, 0.009, 0.083, 0.005, gunmetal)
  }
  for (const d of [-1, 1]) {
    b.grid(24, 4, (u, v) => rearPanel(d * (0.615 + 0.334 * u), 0.133 + 0.069 * u + 0.236 * v, 0.006), carbon)
    b.grid(22, 2, (u, v) => rearPanel(d * (0.657 + 0.252 * u), 0.231 + 0.066 * u + 0.076 * v, 0.009), red)
    b.grid(22, 2, (u, v) => rearPanel(d * (0.369 + 0.523 * u), 0.744 + 0.081 * u + 0.048 * v, 0.005), carbon)
    b.grid(
      10,
      8,
      (u, v) => [d * (0.898 + 0.062 * v - 0.009 * u), 0.161 + 0.169 * v, z - 0.148 + u * 0.192 + 0.037 * (1 - v)],
      carbon
    )
    b.beam([0.948 * d, 0.162, z - 0.327], [0.938 * d, 0.159, z + 0.109], 0.049, 0.034, gunmetal)
    b.box(0.438 * d, 0.63, z + 0.067, 0.092, 0.026, 0.02, 0xd9d8bc)
    if (m === 0) {
      b.box(0.489 * d, 0.785, z + 0.071, 0.865, 0.018, 0.015, red)
      b.box(0.222 * d, 0.682, z + 0.068, 0.088, 0.015, 0.016, red)
      for (let i = 0; i < 2; i++) {
        const x = d * (0.473 + i * 0.286),
          y = 0.679,
          rr = i === 1 ? 0.132 : 0.113
        b.tube([x, y, z + 0.043], [x, y, z + 0.099], rr + 0.015, carbon, 32)
        b.ring([x, y, z + 0.102], rr + 0.001, rr - 0.009, gunmetal)
        b.ring([x, y, z + 0.105], rr - 0.011, rr - 0.018, red)
        b.ring([x, y, z + 0.106], rr - 0.018, rr - 0.042, redHot)
        b.ring([x, y, z + 0.107], rr - 0.042, rr - 0.05, red)
        b.ring([x, y, z + 0.108], rr - 0.053, rr - 0.06, [0x93152a, 6, 1.55])
        for (let n = 0; n < 24; n++)
          b.ring([x, y, z + 0.11], rr - 0.022, rr - 0.038, [0xff775d, 7, 2.5], 1, 'z', (n * TAU) / 24, 0.095)
        b.ring([x, y, z + 0.114], 0.025, 0.012, gunmetal, 16)
      }
    } else if (m === 1) {
      for (const x of [0.02, 0.078]) {
        b.beam([d * 0.017, 0.712 + x, z + 0.078], [d * 0.89, 0.681 + x, z + 0.078], 0.021, 0.022, redHot)
        b.beam([d * 0.89, 0.681 + x, z + 0.078], [d * 0.69, 0.555 + x, z + 0.078], 0.021, 0.028, red)
        b.beam([d * 0.69, 0.555 + x, z + 0.078], [d * 0.34, 0.605 + x, z + 0.078], 0.019, 0.022, red)
      }
      for (let k = 0; k < 10; k++)
        b.box(d * (0.36 + k * 0.029), 0.631, z + 0.091, 0.013, 0.046, 0.012, [0xf51d2e, 7])
    } else {
      for (let i = 0; i < 3; i++) {
        const x = d * (0.436 + i * 0.16)
        b.beam([x, 0.563, z + 0.084], [x + 0.069 * d, 0.798, z + 0.084], 0.102, 0.036, red)
        b.beam([x, 0.575, z + 0.109], [x + 0.062 * d, 0.789, z + 0.109], 0.065, 0.023, redHot)
      }
      b.box(0.244 * d, 0.684, z + 0.074, 0.203, 0.027, 0.023, red)
    }
    for (let j = 0; j < (m === 2 ? 1 : 2); j++) {
      const x = d * ((m === 2 ? 0.704 : 0.578) + j * 0.169),
        y = 0.233,
        rr = m === 2 ? 0.108 : 0.076
      b.tube([x, y, z - 0.062], [x, y, z + 0.176], rr, gunmetal, 28, rr, false)
      b.ring([x, y, z + 0.178], rr, rr - 0.011, chrome, 28)
      b.ring([x, y, z + 0.171], rr - 0.011, rr - 0.016, gunmetal, 28)
      b.ring([x, y, z + 0.159], rr - 0.013, 0, black, 28)
    }
    b.box(d * 0.913, 0.69, z - 0.094, 0.046, 0.075, 0.194, red)
  }
  // Rear aero: the three silhouettes remain recognisable without paint.
  if (m === 0) {
    for (const d of [-1, 1]) {
      b.beam([d * 0.548, h + 0.013, z - 0.298], [d * 0.656, 1.228, z - 0.114], 0.045, 0.095, carbon)
      b.beam([d * 0.548, h, z - 0.085], [d * 0.656, 1.207, z - 0.114], 0.037, 0.051, carbon)
      b.box(d * 0.547, h + 0.008, z - 0.2, 0.104, 0.034, 0.378, gunmetal)
      const x = d * 1.021
      b.quad([x, 1.119, z - 0.273], [x, 1.199, z - 0.344], [x, 1.322, z + 0.08], [x, 1.15, z + 0.112], carbon)
      b.box(x, 1.215, z - 0.09, 0.02, 0.117, 0.326, carbon)
      b.beam([x + d * 0.014, 1.211, z - 0.198], [x + d * 0.014, 1.25, z + 0.039], 0.011, 0.027, paint)
    }
    b.grid(
      28,
      16,
      (u, v) => {
        const a = v * TAU,
          t = 0.5 - 0.5 * Math.cos(a),
          x = 2 * u - 1
        return [x * 1.022, 1.219 + 0.024 * x * x + 0.041 * t * t + 0.024 * Math.sin(a), z - 0.286 + 0.325 * t]
      },
      carbon
    )
    b.grid(
      28,
      2,
      (u, v) => [u * 2.044 - 1.022, 1.252 + 0.024 * (2 * u - 1) ** 2 + 0.021 * v, z + 0.04 + 0.005 * v],
      gunmetal
    )
    b.box(0, 1.264, z + 0.046, 0.301, 0.012, 0.007, red)
  } else if (m === 1) {
    b.box(0, h + 0.106, z - 0.024, 1.938, 0.038, 0.217, carbon)
    for (const d of [-1, 1])
      b.beam([d * 0.532, h, z - 0.232], [d * 0.653, h + 0.102, z - 0.004], 0.066, 0.048, gunmetal)
  } else {
    b.box(0, h + 0.065, z - 0.024, 1.913, 0.115, 0.152, paint)
    b.box(0, h + 0.128, z - 0.02, 1.961, 0.021, 0.215, carbon)
  }
}

function front(b: Batch, m: number) {
  const { length: L, nose } = profiles[m]
  const w = m === 1 ? 0.934 : 0.958
  const upper = nose - 0.012
  // Curved bumper, rolled at the corners into the fenders. Details are
  // placed on this surface, with a positive depth towards the camera.
  const skin = (x: number, y: number, depth = 0): V => {
    const a = Math.abs(x) / w
    const z =
      0.144 -
      0.066 * a * a -
      0.144 * smooth(0.868, 1.024, a) +
      0.018 * Math.cos((y - 0.182) * 12) +
      0.028 * smooth(upper - 0.103, upper, y)
    return [x, y, -L - z - depth]
  }
  const breadth = (y: number) => w - 0.056 * smooth(0.18, upper + 0.02, y)
  b.grid(
    68,
    10,
    (u, v) => {
      const y = mix(0.133, upper, v)
      return skin((2 * u - 1) * breadth(y), y)
    },
    paint
  )
  b.grid(
    60,
    5,
    (u, v) => {
      const x = (2 * u - 1) * breadth(upper)
      const a = skin(x, upper)
      return [x * (1 - 0.062 * v), upper + 0.032 * Math.sin(v * Math.PI * 0.5), mix(a[2], -L + 0.038, v)]
    },
    paint
  )
  const intakeHeight = m === 1 ? 0.327 : m === 2 ? 0.39 : 0.414
  const opening = (u: number, v: number, extra = 0) => {
    const d = Math.abs(2 * u - 1)
    const width = m === 1 ? 0.43 + 0.094 * v : 0.581 - 0.066 * v
    const y = mix(0.158 + 0.023 * d ** 5, intakeHeight - 0.043 * d ** 4, v)
    return skin((2 * u - 1) * width, y, 0.008 + extra)
  }
  b.grid(42, 6, (u, v) => opening(u, v), [0x2d3348, 13])
  b.grid(42, 2, (u, v) => opening(u, 0.965 + 0.035 * v, 0.014 * v), gunmetal)
  for (let i = 1; i <= (m === 2 ? 5 : 2); i++) {
    const row = i / (m === 2 ? 6 : 3)
    b.grid(30, 1, (u, v) => opening(u, row + 0.03 * v, 0.014 + 0.012 * v), m === 2 ? gunmetal : carbon)
  }
  // Make the front splitter follow the nose including the upturned tips.
  for (const f of [0, 1]) {
    b.grid(
      44,
      3,
      (u, v) => {
        const x = 2 * u - 1,
          a = Math.abs(x)
        const z = 0.218 - 0.104 * a * a + 0.032 * smooth(0.72, 1, a)
        const h = 0.101 + 0.031 * smooth(0.83, 1, a) - 0.014 * Math.cos(x * Math.PI * 2)
        return [x * 0.982, h + (f ? 0.041 * v : 0.006 * v), -L - z + (f ? 0.034 * v : 0.284 * v)]
      },
      carbon
    )
  }
  if (m !== 1) {
    // Flip the logo UV so the lettering reads forward from the nose.
    const y = nose - 0.121
    b.quad(
      skin(0.139, y, 0.023),
      skin(-0.139, y, 0.023),
      skin(-0.139, y + 0.051, 0.023),
      skin(0.139, y + 0.051, 0.023),
      badge
    )
  }
  for (const d of [-1, 1]) {
    b.grid(
      12,
      9,
      (u, v) => {
        const y = mix(0.147, upper, v)
        const a = skin(d * breadth(y), y)
        return [a[0] + d * (0.023 * Math.sin(u * Math.PI) - 0.026 * u), y, mix(a[2], -L + 0.227, u)]
      },
      paint
    )
    const vent = (u: number, v: number, k = 0) => {
      const x = mix(m === 1 ? 0.47 + 0.089 * v : 0.63 - 0.046 * v, 0.912 - 0.026 * v, u)
      const y = mix(0.169 + 0.018 * u, (m === 1 ? 0.274 + 0.062 * u : 0.382 + 0.047 * u) - 0.021 * (1 - u), v)
      return skin(x * d, y, 0.011 + k)
    }
    b.grid(15, 5, (u, v) => vent(u, v), [0x303848, 13])
    b.grid(15, 2, (u, v) => vent(u, 0.946 + 0.068 * v, 0.005 + 0.017 * v), gunmetal)
    for (let i = 0; i < (m === 1 ? 2 : 3); i++) {
      const a = m === 1 ? 0.17 + i * 0.33 : 0.16 + i * 0.265
      b.grid(12, 1, (u, v) => vent(0.061 + 0.869 * u, a + 0.078 * v, 0.014 + 0.02 * v), carbon)
    }
    b.grid(10, 1, (u, v) => vent(0.32 + 0.53 * u, 0.149 + 0.066 * v, 0.036), [0xa0d9ff, 8, 1.05])
    b.grid(3, 2, (u, v) => vent(0.876 + 0.07 * u, 0.561 + 0.319 * v, 0.015), amber)
    b.grid(
      5,
      5,
      (u, v) => {
        const p = opening(d === 1 ? 1 : 0, v, 0.021)
        const q = vent(0.024, v, 0.032)
        return [mix(p[0], q[0], u), mix(p[1], q[1], u), mix(p[2], q[2], u) - 0.02 * Math.sin(Math.PI * u)]
      },
      m === 2 ? gunmetal : paint
    )
    b.grid(15, 1, (u, v) => skin(d * (0.564 + 0.393 * u), 0.147 + 0.018 * v + 0.024 * u, 0.049), gunmetal)

    const lens = (u: number, v: number, extra = 0): V => {
      const start = m === 1 ? 0.276 + 0.16 * (1 - v) : m === 2 ? 0.24 : 0.292 + 0.048 * (1 - v)
      const x = mix(start, 0.88 - 0.031 * (1 - v), u)
      const height = upper - (m === 2 ? 0.051 : 0.085) * (1 - u)
      const y = mix(height - (m === 2 ? 0.151 : 0.122) + 0.036 * (1 - u), height - 0.016, v)
      return skin(x * d, y, 0.009 + extra)
    }
    b.grid(20, 5, (u, v) => lens(u, v), smoked)
    b.grid(18, 2, (u, v) => lens(u, 0.934 + 0.066 * v, 0.013), gunmetal)
    b.grid(18, 2, (u, v) => lens(u, 0.012 + 0.083 * v, 0.014), carbon)
    if (m === 0) {
      for (const x of [0.245, 0.53, 0.774]) {
        const p = lens(x, 0.414, 0.014),
          r = x > 0.65 ? 0.033 : 0.029
        b.tube(p, [p[0], p[1], p[2] - 0.02], r + 0.007, gunmetal, 18)
        b.ring([p[0], p[1], p[2] - 0.022], r, 0.014, [0xb9deff, 8, 1.64], 22)
        b.ring([p[0], p[1], p[2] - 0.023], 0.015, 0, beam, 16)
      }
      b.grid(16, 2, (u, v) => lens(0.056 + 0.913 * u, 0.729 + 0.123 * v, 0.018), beam)
    } else if (m === 1) {
      b.grid(20, 2, (u, v) => lens(u, 0.728 + 0.148 * v, 0.012), beam)
      b.grid(20, 2, (u, v) => lens(0.12 + 0.871 * u, 0.11 + 0.086 * v + 0.163 * u, 0.014), [0x81caff, 8, 1.53])
      b.grid(2, 6, (u, v) => lens(0.064 * u, v * 0.721, 0.014), beam)
    } else {
      for (let i = 0; i < 2; i++) {
        const start = 0.046 + 0.474 * i
        b.grid(9, 3, (u, v) => lens(start + 0.416 * u, 0.17 + v * 0.631, 0.011), [0x87afff, 8, 0.61])
        for (const y of [0.16, 0.704]) b.grid(10, 2, (u, v) => lens(start + 0.416 * u, y + v * 0.106, 0.021), beam)
        for (const x of [start, start + 0.396])
          b.grid(2, 4, (u, v) => lens(x + 0.021 * u, 0.214 + 0.501 * v, 0.02), beam)
      }
    }
    b.grid(
      13,
      2,
      (u, v) => {
        const p = lens(0.962, 0.74 + 0.096 * v, 0.011)
        return [d * (Math.abs(p[0]) + (0.959 - Math.abs(p[0])) * u), p[1] + u * 0.072, p[2] + u * 0.25]
      },
      [0xb2deff, 8, 1.32]
    )
    b.beam([d * 0.936, 0.138, -L + 0.32], [d * 0.968, 0.15, -L - 0.104], 0.056, 0.032, carbon)
  }
}

function wheel(b: Batch, m: number) {
  // Local X faces the outside. Each wheel spins about its own axle.
  b.tube([-0.142, 0, 0], [0.142, 0, 0], 0.352, rubber, 40, 0.352, false)
  b.tube([0.14, 0, 0], [0.159, 0, 0], 0.352, rubber, 40, 0.324, false)
  b.ring([0.159, 0, 0], 0.325, 0.266, rubber, 40, 'x')
  b.ring([-0.142, 0, 0], 0.352, 0, black, 36, 'x')
  b.ring([0.16, 0, 0], 0.322, 0.317, 0x11121a, 36, 'x')
  b.ring([0.16, 0, 0], 0.295, 0.292, 0x34343c, 38, 'x')
  b.ring([0.162, 0, 0], 0.273, 0.248, chrome, 40, 'x')
  b.ring([0.163, 0, 0], 0.263, 0.253, wheelPaint, 40, 'x')
  b.tube([0.04, 0, 0], [0.156, 0, 0], 0.25, gunmetal, 32, 0.25, false)
  b.ring([0.046, 0, 0], 0.249, 0, black, 32, 'x')
  b.ring([0.063, 0, 0], 0.211, 0.076, gunmetal, 32, 'x')
  for (let j = 0; j < 36; j++) {
    b.ring([0.065, 0, 0], 0.193, 0.185, black, 1, 'x', (j * TAU) / 36, 0.042)
    b.ring([0.065, 0, 0], 0.171, 0.162, black, 1, 'x', (j * TAU) / 36 + 0.04, 0.044)
  }
  b.ring([0.095, 0, 0], 0.228, 0.135, 0xee3a1a, 10, 'x', 0.923, 1.31)
  const count = [7, 5, 6][m]
  for (let i = 0; i < count; i++) {
    const theta = (TAU * i) / count
    const spoke = (r: number, t: number, x: number): V => [x, r * Math.cos(t), r * Math.sin(t)]
    for (const sign of m === 2 ? [1] : [-1, 1]) {
      const a = theta + 0.027 * sign
      const end = theta + (m === 2 ? 0.19 : 0.146 * sign) + 0.066
      b.beam(
        spoke(0.043, a, 0.119),
        spoke(0.251, end, 0.147),
        m === 2 ? 0.051 : 0.021,
        m === 2 ? 0.044 : 0.025,
        wheelPaint
      )
      b.beam(spoke(0.065, a + 0.023, 0.131), spoke(0.247, end + 0.02, 0.162), 0.006, 0.008, chrome)
    }
    b.ring([0.161, 0, 0], 0.308, 0.299, 0xb1aeaa, 2, 'x', theta + 0.1, 0.094)
  }
  b.tube([0.074, 0, 0], [0.153, 0, 0], 0.071, wheelPaint, 15)
  b.ring([0.155, 0, 0], 0.036, 0, carbon, 14, 'x')
  b.ring([0.157, 0, 0], 0.033, 0.028, chrome, 14, 'x')
  for (let i = 0; i < 5; i++) {
    const y = 0.051 * Math.cos((TAU * i) / 5),
      z = 0.051 * Math.sin((TAU * i) / 5)
    b.tube([0.149, y, z], [0.166, y, z], 0.009, chrome, 6)
  }
}

const bodies = new Map<number, BufferGeometry>(),
  wheels = new Map<number, BufferGeometry>()
export function carGeometry(model: number) {
  if (!bodies.has(model)) {
    const b = new Batch()
    bodyShell(b, model)
    front(b, model)
    rear(b, model)
    bodies.set(model, b.geometry())
    const w = new Batch()
    wheel(w, model)
    wheels.set(model, w.geometry())
  }
  return { body: bodies.get(model)!, wheel: wheels.get(model)! }
}
export function disposeModels() {
  for (const map of [bodies, wheels]) {
    for (const geometry of map.values()) geometry.dispose()
    map.clear()
  }
}
