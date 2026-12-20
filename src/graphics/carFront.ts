import { mix, smooth, TAU } from '../game/math'
import { endSection, profiles, sideSteps, sillHeight, topSteps } from './carProfile'
import {
  alloy as steel,
  carbon,
  crown,
  darkMetal as graphite,
  deckPaint,
  gap as dark,
  outer,
  paint,
  type Shell,
} from './carShell'
import type { Batch, Surface, V } from './mesh'

const glass: Surface = [0x0e1623, 2],
  lens: Surface = [0x1a2532, 19],
  mesh: Surface = [0x282b34, 13],
  diode: Surface = [0xc4efff, 8, 1.25],
  amber: Surface = [0xff8a15, 6, 1.48]

type Panel = (u: number, v: number) => V
type Opening = (u: number, v: number, recess?: number) => V
const along = (t: number) => mix(t, smooth(0, 1, t), 0.45)
const parting = 0.082 / sideSteps
const seamLift = 0.0021

// The aperture's coordinates also locate the flare. Keeping the split on
// an even column preserves the join with the bonnet at both detail levels.
type Headlamp = {
  column: number
  outline: (u: number, v: number) => [number, number]
}
const rallyLamp: Headlamp = {
  column: 8,
  outline: (u, v) => [mix(0.488 - 0.016 * v, 0.949 + 0.019 * v, u), mix(0.603 + 0.042 * u ** 4, 0.937, v)],
}
const touringLamp: Headlamp = {
  column: 10,
  outline: (u, v) => [
    mix(0.612 - 0.032 * v, 0.911 + 0.053 * v, u),
    mix(0.589 + 0.082 * u ** 4, 0.874 + 0.069 * u, v),
  ],
}
const enduranceLamp: Headlamp = {
  column: 8,
  outline: (u, v) => [mix(0.569 - 0.109 * v, 0.924 + 0.05 * v, u), mix(0.548 + 0.101 * u, 0.863 + 0.082 * u, v)],
}
const spyderLamp: Headlamp = {
  column: 8,
  outline: (u, v) => [mix(0.477 + 0.097 * v, 0.849 + 0.131 * v, u), mix(0.549 + 0.071 * u, 0.882 + 0.083 * u, v)],
}

// Each bumper joint has a drop, sag and rise, then an angle and sweep at
// the wheel arch. Marker and badge heights are measured on the panels.
const designs = [
  {
    rake: 0.46,
    joint: [0.049, 0.082, 0],
    arch: [1.23, 0.042],
    marker: [0.748, 0.081],
    reach: 0.048,
    badge: [0.819, 0.009],
    lamp: [0.65, 0.727],
  },
  {
    rake: 0.62,
    joint: [0.027, 0.346, 0.015],
    arch: [1.325, 0.053],
    marker: [0.727, 0.143],
    reach: 0.071,
    badge: null,
    lamp: [0.673, 0.76],
  },
  {
    rake: -0.09,
    joint: [0.006, 0.008, 0.025],
    arch: [1.419, 0.027],
    marker: [0.592, 0.004],
    reach: 0.019,
    badge: [0.723, 0.026],
    lamp: [0.792, 0.738],
  },
  {
    rake: 0.21,
    joint: [0.016, 0.04, 0.008],
    arch: [1.29, 0.031],
    marker: [0.704, 0.009],
    reach: 0.034,
    badge: [0.785, 0.009],
    lamp: rallyLamp.outline(0.442, 0.5),
  },
  {
    rake: -0.13,
    joint: [0.028, 0.092, 0.03],
    arch: [1.345, 0.038],
    marker: [0.727, 0.052],
    reach: 0.069,
    badge: [0.75, 0.026],
    lamp: touringLamp.outline(0.532, 0.535),
  },
  {
    rake: 0.72,
    joint: [-0.132, 0.224, 0.062],
    arch: [1.471, 0.058],
    marker: [0.776, 0.119],
    reach: 0.095,
    badge: null,
    lamp: enduranceLamp.outline(0.462, 0.523),
  },
  {
    rake: 0.309,
    joint: [0.048, 0.121, -0.021],
    arch: [1.389, 0.028],
    marker: [0.522, 0.093],
    reach: 0.026,
    badge: [0.764, -0.006],
    lamp: [0.749, 0.705],
  },
  {
    rake: 0.742,
    joint: [-0.071, 0.215, 0.017],
    arch: [1.486, 0.07],
    marker: [0.758, 0.114],
    reach: 0.094,
    badge: null,
    lamp: spyderLamp.outline(0.486, 0.575),
  },
] as const

// One half of the nose, from the centre line to the return at the fender.
// Each face has its own rake, corner radii and bonnet height.
function fascia(model: number): Panel {
  const end = endSection(model, -1)
  if (model === 6) {
    return (u, v) => [
      (end.width - 0.061 - 0.039 * (1 - v) ** 3) * u * (1 + 0.076 * (1 - u ** 8)),
      mix(0.151 + 0.018 * u ** 5, end.height - 0.102 + 0.082 * u ** 2 - 0.053 * u ** 8, v),
      end.z - 0.301 + 0.104 * (v - 0.416) ** 2 + 0.079 * u ** 2 + 0.122 * u ** 7,
    ]
  }
  if (model === 7) {
    return (u, v) => [
      (end.width - 0.059 - 0.019 * (1 - v) ** 2) * u * (1 + 0.086 * (1 - u ** 8)),
      mix(0.133 + 0.013 * u ** 8, end.height - 0.166 + 0.139 * u ** 2 - 0.041 * u ** 8, v),
      end.z - 0.355 + 0.119 * v ** 2 + 0.077 * u ** 2 + 0.094 * u ** 8 + 0.049 * smooth(0.09, 0.462, u),
    ]
  }
  if (model === 3) {
    // The RS has very little overhang. The bumper returns almost square
    // to the upright wheel arches, above the undertray.
    return (u, v) => [
      (end.width - 0.029 - 0.014 * (1 - v) ** 2) * u * (1 + 0.046 * (1 - u ** 8)),
      mix(0.154 + 0.004 * u ** 6, end.height - 0.058 - 0.025 * u ** 8, v),
      end.z - 0.286 + 0.024 * (v - 0.34) ** 2 + 0.043 * u * u + 0.13 * u ** 9,
    ]
  }
  if (model === 4) {
    // A projecting brow, full-width shoulders and tucked lower corners.
    return (u, v) => [
      (end.width - 0.032 - 0.035 * (1 - v) ** 2 - 0.009 * v ** 6) * u * (1 + 0.058 * (1 - u ** 8)),
      mix(0.144 + 0.01 * u ** 6, end.height - 0.095 + 0.049 * u * u - 0.039 * u ** 8, v),
      end.z - 0.329 + 0.053 * (1 - v) ** 2 - 0.008 * v + 0.022 * u * u + 0.143 * u ** 9 + 0.018 * v ** 4,
    ]
  }
  if (model === 5) {
    // Sweep the LM lights up along the fenders either side of a low snout.
    return (u, v) => [
      (end.width - 0.075 - 0.009 * (1 - v) ** 2 - 0.012 * v ** 4) * u * (1 + 0.102 * (1 - u ** 8)),
      mix(0.131 + 0.014 * u ** 6, end.height - 0.181 + 0.145 * u * u - 0.052 * u ** 9, v),
      end.z - 0.374 + 0.084 * v * v + 0.143 * u * u + 0.065 * u ** 8,
    ]
  }
  const wedge = model === 1,
    classic = model === 2
  const skin: Panel = (u, v) => {
    const w = end.width - (classic ? 0.028 : 0.043) - 0.018 * (1 - v) ** 2 - 0.009 * v ** 5
    const x = w * u * (1 + (classic ? 0.062 : 0.093) * (1 - u ** 8))
    const crest = wedge
      ? 0.416 + 0.109 * u * u - 0.062 * u ** 12
      : classic
        ? 0.694 + 0.005 * u * u - 0.021 * u ** 8
        : 0.594 + 0.051 * u * u - 0.046 * u ** 10
    const y = mix(sillHeight - (wedge ? 0.013 : 0) + 0.011 * u ** 6, crest, v)
    const setback = wedge
      ? 0.093 * v * v + 0.101 * u * u + 0.064 * u ** 7
      : classic
        ? 0.032 - 0.025 * v * v + 0.019 * u * u + 0.174 * u ** 10
        : 0.017 * (1 - v) ** 3 + 0.042 * v ** 5 + 0.076 * u * u + 0.126 * u ** 7
    return [x, y, end.z - 0.35 + setback]
  }
  if (wedge) return skin
  // The R7 and GT use odd-height rows around the intakes. Snap their
  // outermost edge to the same chords as the simplified side panels.
  const steps = sideSteps / 2
  return (u, v) => {
    const p = skin(u, v)
    if (u < 0.971 || v <= 0 || v >= 1) return p
    const step = Math.floor(v * steps)
    const a = skin(u, step / steps),
      e = skin(u, (step + 1) / steps)
    const t = v * steps - step,
      weight = smooth(0.971, 1, u)
    p[0] = mix(p[0], mix(a[0], e[0], t), weight)
    p[2] = mix(p[2], mix(a[2], e[2], t), weight)
    return p
  }
}

// A Hermite bridge back to the shell. Match the actual fender and hood
// tangents at the joint so specular highlights cross it continuously.
function nose(s: Shell) {
  const end = endSection(s.m, -1)
  const face = fascia(s.m)
  const step = 0.001,
    next = end.z + step
  const { rake } = designs[s.m]
  function finish(a: V, e: V, after: V, corner: number, t: number): V {
    const length = e[2] - a[2]
    const run = length * (1.36 - 0.36 * corner)
    const lead = (e[1] - a[1]) * (s.m === 1 || s.m === 5 || s.m === 7 ? 1.52 : 1.93)
    const sweep = mix(lead * rake, length, corner)
    const h = t * (1 - t),
      k = t * t * (3 - 2 * t)
    const bridge = (i: number, initial: number) =>
      mix(a[i], e[i], k) + h * mix(initial, (e[i] - after[i]) * (run / step), t)
    return [bridge(0, length * 0.244 * corner), bridge(1, lead * (1 - corner)), bridge(2, sweep)]
  }
  const hood: Panel = (u, t) => finish(face(u, 1), end.top(u), s.top(next, u), smooth(0.833, 1, u), t)
  const cheek: Panel = (v, t) =>
    finish(face(1, v), end.side(v), s.side(next, mix(sillHeight, s.sideHeight(next), v)), 1, t)
  return { face, hood, cheek }
}

// Cut a real opening out of the skin. A cell occupies an integral number of
// panel steps so adjacent cells meet even when the lights and intakes have
// different widths. Centre openings continue across the car without a divider.
function recess(
  b: Batch,
  face: Panel,
  [left, right, bottom, top]: [number, number, number, number],
  outline: (u: number, v: number) => [number, number],
  depth: number,
  back: Surface,
  rim: Surface = graphite,
  joinFender = false
): Opening {
  const nx = right - left,
    ny = top - bottom
  const mouth = depth > 0.075 ? 0.007 : 0.003
  const corners = (u: number, v: number, d: number) => {
    const x = left ? 2 * u - 1 : u,
      y = 2 * v - 1
    const bevel = smooth(0, 0.012, d)
    const r = (x * y) ** 6 + 0.48 * bevel + (0.57 * d) / depth
    return outline(u - x * r * (0.25 / nx), v - y * r * (0.29 / ny))
  }
  const opening: Opening = (u, v, d = 0) => {
    const p = face(...corners(u, v, d))
    p[2] += d + mouth
    return p
  }
  const strip = (edge: 0 | 1, vertical: boolean) => {
    const n = vertical ? ny : nx
    const panel: Panel = (t, f) => {
      const [q, h] = vertical ? corners(edge, along(t), 0) : corners(along(t), edge, 0)
      // Keep even partitions along the bumper and splitter for the
      // distant mesh. Bow the shared divider around the brake duct.
      const column = left + nx * (vertical ? edge : t)
      const bow = vertical && bottom === 0 && column === 12 ? 1 - (2 * t - 1) ** 4 : 0
      const p = face(
        mix((column - bow) / topSteps, q, f),
        mix((bottom + ny * (vertical ? t : edge)) / sideSteps, h, f)
      )
      p[2] += mouth * f * f * (5 * f - 4)
      return p
    }
    b.grid(n, 3, panel, paint)
    if (joinFender && vertical && edge) {
      // Start the bumper joint at a sampled row of the lamp surround.
      b.grid(
        3,
        1,
        (u, v) => {
          const p = panel((1 + (v - 0.5) * parting * sideSteps) / n, 1 - u)
          p[0] += Math.sign(p[0]) * seamLift
          p[2] -= 0.0017 * (1 - u)
          return p
        },
        dark
      )
    }
    const wall = (t: number, d: number) => (vertical ? opening(edge, along(t), d) : opening(along(t), edge, d))
    b.grid(n, 1, (u, v) => wall(u, v * 0.012), rim)
    b.grid(n, 1, (u, v) => wall(u, mix(0.012, depth, v)), carbon)
  }
  strip(0, false)
  strip(1, false)
  if (left) strip(0, true)
  strip(1, true)
  b.grid(nx, ny, (u, v) => opening(along(u), along(v), depth), back)
  return opening
}

function louvre(b: Batch, vent: Opening, row: number) {
  // Seat the blades a millimetre or two into the faceted duct walls.
  const middle = vent(0, row)[0] === 0
  const blade = (u: number, y: number, d: number) =>
    vent(mix(middle ? 0 : -0.006, middle ? 1.003 : 1.006, u), row + y, d)
  b.grid(10, 1, (u, v) => blade(u, 0.046 * v, 0.021 - 0.002 * v), graphite)
  b.grid(10, 1, (u, v) => blade(u, 0.046 + 0.042 * v, 0.019 + 0.039 * v), carbon)
  b.grid(10, 1, (u, v) => blade(u, 0.042 * v, 0.021 + 0.037 * v), dark)
  b.grid(10, 1, (u, v) => blade(u, 0.042 + 0.046 * v, 0.058), dark)
}

// Back the narrow leading edge of each strut with a tapered web through
// the duct. Its depth is especially apparent in the wheel-arch view.
function strut(b: Batch, vent: Opening, foot: number, rake: number, width: number, depth: number) {
  const web = (u: number, v: number, d: number) =>
    vent(foot + rake * v + width * mix(u, 0.5, d * 0.52), 1.024 * v - 0.012, mix(depth, 0.075, d))
  b.grid(1, 6, (u, v) => web(u, v, 0), graphite)
  b.grid(1, 6, (u, v) => web(u, v, 1), dark)
  for (const edge of [0, 1]) b.grid(1, 6, (u, v) => web(edge, v, u), carbon)
}

function intakes(b: Batch, m: number, face: Panel) {
  const wedge = m === 1,
    classic = m === 2
  const last = wedge ? 8 : 12,
    top = m === 0 ? 7 : classic ? 5 : 6
  const central = recess(
    b,
    face,
    [0, last, 0, top],
    (u, v) => {
      const width = wedge ? 0.361 + 0.068 * v : classic ? 0.579 - 0.059 * v : 0.59 - 0.126 * v ** 2
      const low = wedge ? 0.031 : classic ? 0.044 : 0.064
      const high = wedge ? 0.442 - 0.071 * (1 - u ** 2) : classic ? 0.351 : 0.546 - 0.065 * u ** 4
      return [u * width, mix(low + 0.024 * u ** 4, high, v)]
    },
    0.102,
    mesh,
    wedge ? carbon : graphite
  )
  const corner = recess(
    b,
    face,
    [last, topSteps, 0, top],
    (u, v) => {
      if (wedge) return [mix(0.46 + 0.102 * v, 0.921 + 0.041 * v, u), mix(0.035 + 0.013 * u, 0.44 + 0.045 * u, v)]
      if (classic) return [mix(0.67 - 0.047 * v, 0.915, u), mix(0.083 + 0.034 * u, 0.313, v)]
      return [mix(0.645 - 0.025 * v, 0.923 + 0.044 * v, u), mix(0.058 + 0.035 * u, 0.425 + 0.127 * u, v)]
    },
    0.081,
    mesh,
    carbon
  )
  if (wedge) {
    // A full-depth, rising airfoil inside each side duct.
    const vane = (u: number, height: number, d: number) => corner(1.012 * u - 0.006, height + u ** 3 * 0.48, d)
    b.grid(13, 2, (u, v) => vane(u, 0.19 + 0.126 * v, 0.016 - 0.014 * v), paint)
    b.grid(13, 2, (u, v) => vane(u, 0.316 + 0.042 * v, 0.002 + v * 0.064), graphite)
    b.grid(13, 1, (u, v) => vane(u, 0.19 + 0.059 * v, 0.016 + v * 0.05), carbon)
    b.grid(13, 1, (u, v) => vane(u, 0.249 + 0.109 * v, 0.066), dark)
    strut(b, corner, 0.411, 0.236, 0.054, 0.03)
    strut(b, central, 0.198, 0.058, 0.039, 0.021)
  } else if (classic) {
    // Rounded body-colour impact bar with a polished upper rubbing strip.
    const bar = (u: number, v: number): V => {
      const p = face(u, (5 + v) / sideSteps)
      p[2] -= 0.026 * Math.sin(v * Math.PI) * (1 - u ** 12)
      return p
    }
    const trim = (u: number, v: number) => 0.7495 + 0.062 * u ** 8 + 0.127 * (v - 0.5) * (1 - 0.93 * u ** 11)
    b.grid(topSteps, 4, (u, v) => bar(u, trim(u, 0) * v), paint)
    b.grid(topSteps, 1, (u, v) => bar(u, trim(u, v)), steel)
    b.grid(topSteps, 2, (u, v) => bar(u, mix(trim(u, 1), 1, v)), paint)
    for (const y of [0.16, 0.42, 0.68]) louvre(b, central, y)
    louvre(b, corner, 0.27)
    const housing = (u: number, v: number, d: number) => corner(0.093 + 0.822 * u, 0.51 + v * 0.412, d)
    b.grid(9, 2, (u, v) => housing(u, v, 0.015), graphite)
    for (const edge of [0, 1]) {
      b.grid(9, 1, (u, v) => housing(u, edge, 0.015 + v * 0.067), carbon)
      b.grid(1, 2, (u, v) => housing(edge, v, 0.015 + u * 0.067), carbon)
    }
    for (let j = 0; j < 9; j++)
      b.grid(1, 1, (u, v) => corner(0.124 + 0.084 * j + 0.077 * u, 0.588 + 0.24 * v, 0.011), amber)
  } else {
    louvre(b, central, 0.34)
    for (const y of [0.14, 0.39, 0.64]) louvre(b, corner, y)
    strut(b, corner, 0.718, 0.084, 0.067, 0.011)
    b.grid(2, 6, (u, v) => corner(0.737 + 0.035 * u + 0.084 * v, 0.212 + 0.705 * v, 0.008), diode)
  }
}

// Domed GT and RS projectors have a large barrel with a glass cover.
// The compact R7 optics sit behind a single cover for the whole bank.
function projector(b: Batch, [x, y, z]: V, r: number, windows?: Batch, fog = false) {
  const n = windows ? 24 : 16
  const point = (u: number, radius: number, depth: number): V => [
    x + r * radius * Math.cos(TAU * u),
    y + r * radius * Math.sin(TAU * u),
    z + depth * r,
  ]
  let radius = 1,
    depth = windows ? 1.21 : 1.68
  const band = (to: number, into: number, s: Surface) => {
    b.grid(n, 1, (u, v) => point(u, mix(radius, to, v), mix(depth, into, v)), s)
    radius = to
    depth = into
  }
  band(1, 0.19, dark)
  band(1.014, 0.076, graphite)
  band(0.94, 0, steel)
  band(0.868, 0.038, dark)
  band(0.73, 0.061, fog ? [0xffb02e, 6, 1.19] : windows ? [0xffedc9, 8, 1.15] : [0x6ca9ef, 8, 0.83])
  band(0.632, 0.156, graphite)
  band(0.443, 0.047, glass)
  band(0.355, 0.012, steel)
  for (let i = 0; i < n; i++)
    b.tri(
      point(i / n, radius, depth),
      point((i + 1) / n, radius, depth),
      point(0, 0, -0.049),
      fog ? [0xffdc77, 6, 1.32] : windows ? [0xfff1d2, 8, 1.32] : [0xc3ebff, 8, 1.66]
    )
  if (windows) {
    const dome = (u: number, v: number) => point(u, 0.94 * v, -0.18 * (1 - v * v))
    windows.grid(n, 2, (u, v) => dome(u, 1 - 0.79 * v), lens)
    for (let i = 0; i < n; i++) windows.tri(dome(i / n, 0.21), dome((i + 1) / n, 0.21), dome(0, 0), lens)
  }
}

// The clear cover shares all four sampled edges with the aperture.
function lensCover(windows: Batch, lamp: Opening, columns: number, rows: number) {
  windows.grid(
    columns,
    rows,
    (u, v) => {
      const p = lamp(along(u), along(v))
      p[2] -= 0.008 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v)
      return p
    },
    lens
  )
}

// A pair of points across each mitre, in the lens's local coordinates.
// Both sides of the light guide run back into the lamp housing.
function guide(b: Batch, lamp: Opening, ...path: [number, number, number, number][]) {
  for (let j = 1; j < path.length; j++) {
    const a = path[j - 1],
      e = path[j]
    const point = (u: number, v: number, d: number) =>
      lamp(mix(mix(a[0], e[0], u), mix(a[2], e[2], u), v), mix(mix(a[1], e[1], u), mix(a[3], e[3], u), v), d)
    const n = Math.max(5, Math.ceil(Math.abs(a[0] - e[0]) * 16))
    b.grid(n, 1, (u, v) => point(u, v, 0.011), diode)
    for (const edge of [0, 1]) {
      b.grid(n, 1, (u, v) => point(u, edge, 0.011 + 0.049 * v), graphite)
      if (edge ? j === path.length - 1 : j === 1)
        b.grid(1, 1, (u, v) => point(edge, u, 0.011 + 0.049 * v), graphite)
    }
  }
}

function lighting(b: Batch, m: number, face: Panel, windows: Batch) {
  if (m === 2) {
    const grille = recess(
      b,
      face,
      [0, topSteps, 6, sideSteps],
      (u, v) => [u * (0.916 + 0.046 * v), mix(0.53 + 0.016 * u ** 6, 0.945, v)],
      0.091,
      mesh,
      steel
    )
    for (const y of [0.19, 0.455, 0.72]) {
      b.grid(11, 1, (u, v) => grille(u * 0.546, y + v * 0.038, 0.048 - 0.005 * v), y === 0.455 ? steel : graphite)
      b.grid(11, 1, (u, v) => grille(u * 0.546, y + 0.038 + 0.033 * v, 0.043 + 0.048 * v), carbon)
    }
    b.grid(12, 5, (u, v) => grille(0.532 + u * 0.468, v, 0.056), dark)
    b.grid(1, 5, (u, v) => grille(0.532 + 0.012 * u, v, 0.037 + u * 0.02), graphite)
    for (const j of [0, 1]) projector(b, grille(0.633 + 0.222 * j, 0.5, 0.035), 0.081 + j * 0.007, windows)
    return
  }
  const wedge = m === 1
  if (wedge) {
    b.grid(6, 6, (u, v) => face(u / 3, (v + 1) * 0.5), paint)
    // Enamel crest and a brushed V on the point of the nose.
    const crest = (u: number, v: number, rise: number) => {
      const p = face(u * (0.007 + 0.053 * v - 0.017 * v ** 9), 0.613 + 0.226 * v)
      p[2] -= rise
      return p
    }
    b.grid(3, 5, (u, v) => crest(u, v, 0.004), steel)
    for (const edge of [0, 1]) b.grid(3, 1, (u, v) => crest(u, edge, 0.004 * v), graphite)
    b.grid(1, 5, (u, v) => crest(1, v, 0.004 * u), graphite)
    b.grid(3, 5, (u, v) => crest(u * 0.921, 0.062 + 0.856 * v, 0.006), dark)
    b.grid(1, 4, (u, v) => crest(0.18 + 0.416 * v + 0.203 * u, 0.193 + 0.581 * v, 0.008), steel)
  } else {
    const upper = recess(
      b,
      face,
      [0, 6, 7, sideSteps],
      (u, v) => [u * (0.257 + 0.056 * v), mix(0.719 + 0.046 * u, 0.927 - 0.021 * u, v)],
      0.054,
      mesh
    )
    b.grid(9, 2, (u, v) => upper(u, 0.517 + v * 0.109, 0.023 - 0.01 * v), graphite)
  }
  const lamp = recess(
    b,
    face,
    [6, topSteps, wedge ? 6 : 7, sideSteps],
    (u, v) => {
      if (wedge) return [mix(0.496 - 0.134 * v, 0.889 + 0.085 * v, u), mix(0.589 + 0.129 * u, 0.829 + 0.135 * u, v)]
      return [mix(0.426 - 0.082 * v, 0.847 + 0.126 * v, u), mix(0.606 + 0.131 * u ** 2, 0.874 + 0.078 * u, v)]
    },
    0.059,
    glass,
    graphite,
    true
  )
  lensCover(windows, lamp, 12, wedge ? 6 : 5)
  if (wedge) {
    // Split light guide and a bank of individually hooded matrix projectors.
    guide(
      b,
      lamp,
      [0.706, 0.271, 0.67, 0.374],
      [0.119, 0.133, 0.148, 0.247],
      [0.029, 0.879, 0.085, 0.742],
      [0.965, 0.879, 0.921, 0.744]
    )
    b.grid(10, 1, (u, v) => lamp(0.209 + 0.632 * u, 0.361 + 0.292 * v, 0.032 + v * 0.024), carbon)
    for (let i = 0; i < 5; i++) {
      const x = 0.238 + 0.121 * i
      b.grid(2, 2, (u, v) => lamp(x + 0.107 * u, 0.389 + 0.271 * v, 0.035 - 0.013 * v), steel)
      b.grid(2, 2, (u, v) => lamp(x + 0.018 + 0.071 * u, 0.424 + 0.193 * v, 0.026 - 0.013 * v), [0x9ad4ff, 8, 1.1])
    }
  } else {
    for (const x of [0.27, 0.576]) projector(b, lamp(x, 0.395, 0.024), 0.0385)
    guide(b, lamp, [0.941, 0.892, 0.925, 0.758], [0.04, 0.892, 0.073, 0.758], [0.042, 0.257, 0.076, 0.28])
    for (const i of [0, 1, 2])
      b.grid(2, 2, (u, v) => lamp(0.746 + 0.057 * i + 0.033 * u, 0.342 + 0.317 * v, 0.021), steel)
  }
  b.grid(5, 1, (u, v) => lamp(0.795 + 0.187 * u, 0.123 + 0.202 * v, 0.029), graphite)
  for (let i = 0; i < 5; i++)
    b.grid(1, 1, (u, v) => lamp(0.804 + 0.034 * i + 0.031 * u, 0.168 + 0.12 * v, 0.018), amber)
}

function coveredLamp(b: Batch, windows: Batch, face: Panel, { column, outline }: Headlamp) {
  const lamp = recess(b, face, [column, topSteps, 6, sideSteps], outline, 0.063, glass, graphite, true)
  lensCover(windows, lamp, topSteps - column, 6)
  return lamp
}

function rally(b: Batch, windows: Batch, face: Panel) {
  const cooler = recess(
    b,
    face,
    [0, 12, 0, 6],
    (u, v) => [u * (0.587 - 0.034 * v), mix(0.046 + 0.024 * u ** 6, 0.467 - 0.037 * u ** 8, v)],
    0.111,
    mesh
  )
  for (let i = 0; i < 5; i++) louvre(b, cooler, 0.075 + 0.184 * i)
  strut(b, cooler, 0.338, 0, 0.029, 0.012)
  const duct = recess(
    b,
    face,
    [12, topSteps, 0, 6],
    (u, v) => [mix(0.655 + 0.009 * v, 0.942, u), mix(0.062 + 0.018 * u, 0.458 - 0.016 * u, v)],
    0.108,
    mesh,
    carbon
  )
  // Yellow spot lamps with two curved stone guards over each glass dome.
  const pod = duct(0.448, 0.505, 0.004)
  projector(b, pod, 0.087, windows, true)
  for (const height of [-0.029, 0.029]) {
    b.grid(
      12,
      1,
      (u, v) => [
        pod[0] + 0.166 * (u - 0.5),
        pod[1] + height + 0.007 * (v - 0.5),
        pod[2] - 0.018 + 0.024 * (2 * u - 1) ** 2,
      ],
      graphite
    )
  }
  const grille = recess(
    b,
    face,
    [0, rallyLamp.column, 6, sideSteps],
    (u, v) => [u * (0.389 + 0.024 * v), mix(0.657 + 0.028 * u ** 4, 0.913, v)],
    0.076,
    mesh,
    carbon
  )
  louvre(b, grille, 0.458)
  b.grid(12, 1, (u, v) => grille(u, 0.072 + 0.058 * v, 0.008), steel)
  const lamp = coveredLamp(b, windows, face, rallyLamp)
  // Interrupted rectangular running light and three square optical cells.
  guide(
    b,
    lamp,
    [0.055, 0.628, 0.101, 0.628],
    [0.055, 0.893, 0.101, 0.781],
    [0.828, 0.893, 0.782, 0.781],
    [0.828, 0.107, 0.782, 0.219],
    [0.055, 0.107, 0.101, 0.219],
    [0.055, 0.372, 0.101, 0.372]
  )
  for (let i = 0; i < 3; i++) {
    const x = 0.17 + 0.197 * i
    b.grid(2, 4, (u, v) => lamp(x + 0.151 * u, 0.325 + 0.35 * v, 0.046 - 0.018 * v), steel)
    b.grid(2, 4, (u, v) => lamp(x + 0.022 + 0.107 * u, 0.377 + 0.246 * v, 0.032 - 0.012 * v), [0xb6e4ff, 8, 1.2])
    b.grid(2, 1, (u, v) => lamp(0.86 + 0.093 * u, 0.211 + 0.212 * i + 0.14 * v, 0.023), amber)
  }
}

// A single, offset tow eye is bolted through the lower grille to the beam.
function recoveryEye(b: Batch, face: Panel) {
  const [x, y, z] = face(0.425, 0.284)
  const red: Surface = [0xf93926, 5]
  b.tube([x, y, z + 0.088], [x, y, z - 0.02], 0.022, graphite, 8)
  b.tube([x, y, z - 0.02], [x, y, z - 0.042], 0.016, red, 8)
  b.grid(
    24,
    6,
    (u, v) => {
      const r = 0.043 + 0.008 * Math.cos(TAU * v)
      return [x + r * Math.cos(TAU * u), y - 0.042 + r * Math.sin(TAU * u), z - 0.034 + 0.008 * Math.sin(TAU * v)]
    },
    red
  )
}

function touring(b: Batch, windows: Batch, face: Panel) {
  const lower = recess(
    b,
    face,
    [0, 10, 0, 6],
    (u, v) => [u * (0.47 + 0.049 * v), mix(0.048 + 0.052 * u ** 6, 0.358 + 0.021 * u ** 4, v)],
    0.104,
    mesh,
    carbon
  )
  for (const h of [0.27, 0.637]) louvre(b, lower, h)
  const duct = recess(
    b,
    face,
    [10, topSteps, 0, 6],
    (u, v) => [mix(0.598 + 0.064 * v, 0.949 - 0.018 * v, u), mix(0.105 + 0.051 * u, 0.418 - 0.016 * u, v)],
    0.093,
    mesh,
    graphite
  )
  for (const x of [0.141, 0.358, 0.575]) strut(b, duct, x, 0.079, 0.049, 0.015)
  b.grid(10, 2, (u, v) => duct(u, 0.781 + 0.118 * v, 0.008), carbon)
  for (let i = 0; i < 6; i++)
    b.grid(1, 1, (u, v) => duct(0.121 + 0.127 * i + 0.115 * u, 0.803 + 0.074 * v, 0.005), amber)
  const grille = recess(
    b,
    face,
    [0, touringLamp.column, 6, sideSteps],
    (u, v) => [u * (0.501 + 0.036 * v), mix(0.552 + 0.044 * u ** 4, 0.948 - 0.055 * u ** 6, v)],
    0.108,
    mesh,
    steel
  )
  // Sloped, bright leading edges over black vertical vanes.
  for (let i = 0; i < 8; i++) {
    const x = 0.041 + 0.121 * i
    strut(b, grille, x, 0, 0.032, 0.038)
    b.grid(1, 6, (u, v) => grille(x + 0.006 + 0.019 * u, 0.031 + 0.938 * v, 0.036 - 0.007 * v), steel)
  }
  const lamp = coveredLamp(b, windows, face, touringLamp)
  // Three raked light blades rise off a common sill under the S9's brow.
  guide(b, lamp, [0.086, 0.132, 0.094, 0.214], [0.869, 0.132, 0.842, 0.214])
  for (let i = 0; i < 3; i++) {
    const blade = (u: number, v: number, d: number) =>
      lamp(0.147 + 0.272 * i + 0.138 * v + u * (0.117 - 0.062 * v), 0.273 + v * (0.435 + 0.081 * i), d)
    b.grid(3, 6, (u, v) => blade(u, v, 0.012), [0xfff1dc, 8, 1.23])
    for (const edge of [0, 1]) {
      b.grid(1, 6, (u, v) => blade(edge + (edge * 2 - 1) * 0.23 * u, v, 0.012 + 0.037 * u), steel)
      b.grid(3, 1, (u, v) => blade(u, edge, 0.012 + 0.045 * v), graphite)
    }
  }
}

function endurance(b: Batch, windows: Batch, face: Panel) {
  const lower = recess(
    b,
    face,
    [0, 8, 0, 6],
    (u, v) => [u * (0.392 - 0.069 * v), mix(0.048 + 0.023 * u ** 4, 0.409 - 0.044 * u, v)],
    0.115,
    mesh,
    carbon
  )
  strut(b, lower, 0.491, 0.092, 0.043, 0.008)
  const duct = recess(
    b,
    face,
    [8, topSteps, 0, 6],
    (u, v) => [mix(0.492 + 0.096 * v, 0.963 - 0.011 * v, u), mix(0.041 + 0.049 * u ** 6, 0.414 + 0.063 * u, v)],
    0.109,
    mesh,
    carbon
  )
  // Two converging fences turn air past a suspended, tapered splitter.
  for (const x of [0.25, 0.76]) strut(b, duct, x, (0.5 - x) * 0.48, 0.033, 0.032)
  const foil = (u: number, v: number) =>
    duct(
      1.012 * u - 0.006,
      0.247 + 0.369 * u ** 2 + 0.073 * Math.sin(TAU * v),
      0.024 - 0.022 * u + 0.036 * (1 - Math.cos(TAU * v))
    )
  b.grid(16, 8, foil, paint)
  b.grid(8, 6, (u, v) => face((u * enduranceLamp.column) / topSteps, 0.5 + 0.5 * v), paint)
  // A pair of swept metal chevrons follow the point of the nose.
  for (const height of [0.634, 0.743]) {
    b.grid(
      6,
      1,
      (u, v) => {
        const p = face(u * (0.092 + 0.013 * v), height + 0.104 * u + (0.061 - 0.039 * u) * v)
        p[2] -= 0.003
        return p
      },
      steel
    )
  }
  const lamp = coveredLamp(b, windows, face, enduranceLamp)
  guide(b, lamp, [0.063, 0.213, 0.119, 0.343], [0.613, 0.213, 0.594, 0.343])
  guide(b, lamp, [0.172, 0.879, 0.225, 0.712], [0.949, 0.879, 0.874, 0.712], [0.779, 0.113, 0.741, 0.223])
  for (let i = 0; i < 6; i++) {
    const x = 0.258 + 0.084 * i
    b.grid(2, 2, (u, v) => lamp(x + 0.074 * u, 0.42 + 0.204 * v, 0.037 - 0.014 * v), steel)
    b.grid(2, 2, (u, v) => lamp(x + 0.009 + 0.053 * u, 0.453 + 0.14 * v, 0.027 - 0.013 * v), [0x9bd4ff, 8, 1.14])
  }
}

// The SP's round lamp sits in a flared eyebrow. Map each side of an 8x8
// rectangular patch to one quadrant of the socket, so the seams meet the
// neighbouring panels at their normal subdivisions at both detail levels.
function roadster(b: Batch, windows: Batch, face: Panel) {
  const grille = recess(
    b,
    face,
    [0, 10, 0, sideSteps],
    (u, v) => [u * (0.517 - 0.068 * (2 * v - 1) ** 4), mix(0.091 + 0.066 * u ** 5, 0.646 - 0.041 * u ** 5, v)],
    0.095,
    mesh,
    steel
  )
  for (let i = 0; i < 5; i++) {
    const y = 0.093 + i * 0.186
    louvre(b, grille, y)
    b.grid(10, 1, (u, v) => grille(u, y + 0.017 + 0.024 * v, 0.014), steel)
  }
  strut(b, grille, 0.439, 0, 0.021, 0.032)
  const fog = recess(
    b,
    face,
    [10, topSteps, 0, 4],
    (u, v) => [mix(0.614 + 0.026 * v, 0.883 + 0.023 * v, u), 0.076 + 0.046 * u + 0.152 * v],
    0.082,
    mesh
  )
  b.grid(8, 2, (u, v) => fog(u, 0.387 + 0.227 * v, 0.024), graphite)
  for (let i = 0; i < 7; i++)
    b.grid(2, 1, (u, v) => fog(0.057 + i * 0.131 + u * 0.107, 0.403 + 0.195 * v, 0.021), amber)
  const [cx, cy] = designs[6].lamp
  const arc = (u: number, r: number, lift: number) => {
    const a = u * TAU
    const p = face(cx + 0.155 * r * Math.cos(a), cy + 0.251 * r * Math.sin(a))
    p[2] -= lift
    return p
  }
  const perimeter = [
    [topSteps, 4],
    [topSteps, sideSteps],
    [10, sideSteps],
    [10, 4],
  ]
  for (let i = 0; i < 4; i++) {
    const [c0, h0] = perimeter[i],
      [c1, h1] = perimeter[(i + 1) % 4]
    const patch = (u: number, v: number): V => {
      const a = face(mix(c0, c1, u) / topSteps, mix(h0, h1, u) / sideSteps)
      const e = arc((i + u - 0.5) / 4, 1, 0.016)
      return [mix(a[0], e[0], v), mix(a[1], e[1], v), mix(a[2], e[2], v) - 0.009 * Math.sin(Math.PI * v)]
    }
    b.grid(8, 4, patch, paint)
    if (i === 0)
      b.grid(
        4,
        1,
        (u, v) => {
          const p = patch((3 + (v - 0.5) * parting * sideSteps) / 8, u)
          p[0] += seamLift
          p[2] -= 0.002 * u
          return p
        },
        dark
      )
  }
  const ring = (r0: number, r1: number, d0: number, d1: number, finish: Surface) =>
    b.grid(32, 1, (u, v) => arc(u, mix(r0, r1, v), mix(d0, d1, v)), finish)
  ring(1, 0.962, 0.016, 0.021, graphite)
  ring(0.962, 0.895, 0.021, 0.027, steel)
  ring(0.895, 0.803, 0.027, 0.001, glass)
  ring(0.803, 0.662, 0.001, 0.004, [0xffefd8, 8, 1.34])
  ring(0.662, 0.628, 0.004, 0.001, steel)
  ring(0.628, 0.476, 0.001, -0.032, graphite)
  ring(0.476, 0.001, -0.032, -0.058, dark)
  projector(b, arc(0, 0, -0.011), 0.054)
  windows.grid(32, 6, (u, v) => arc(u, 0.907 - v * 0.906, 0.027 + 0.017 * v * (2 - v)), lens)
}

function spyder(b: Batch, windows: Batch, face: Panel) {
  const central = recess(
    b,
    face,
    [0, 6, 0, 6],
    (u, v) => [u * (0.317 - 0.116 * v), mix(0.042 + 0.07 * u, 0.451 - 0.056 * u, v)],
    0.097,
    mesh,
    carbon
  )
  for (const x of [0.303, 0.696]) strut(b, central, x, -0.114, 0.084, 0.018)
  const duct = recess(
    b,
    face,
    [6, topSteps, 0, 6],
    (u, v) => [mix(0.398 + 0.116 * v, 0.951 - 0.038 * v, u), mix(0.032 + 0.041 * u, 0.472 - 0.047 * u, v)],
    0.122,
    mesh,
    carbon
  )
  // The splitters converge to a point on the outboard wall. Their
  // elliptical cross-sections leave the hexagonal duct visible in between.
  for (const d of [-1, 1])
    b.grid(
      20,
      8,
      (u, v) =>
        duct(
          -0.006 + u * 1.012,
          0.49 + d * (0.274 - 0.207 * u) + 0.071 * Math.sin(v * TAU),
          0.043 - 0.033 * Math.cos(v * TAU)
        ),
      d < 0 ? graphite : paint
    )
  strut(b, duct, 0.45, -0.298, 0.044, 0.081)
  strut(b, duct, 0.595, -0.071, 0.036, 0.081)
  b.grid(8, 6, (u, v) => face((u * spyderLamp.column) / topSteps, 0.5 + 0.5 * v), paint)
  // Small two-colour crest at the point of the nose.
  for (let j = 0; j < 2; j++)
    b.grid(
      6,
      2,
      (u, v) => {
        const p = face(u * (0.026 + 0.037 * v), 0.631 + 0.102 * j + 0.091 * u + 0.076 * v)
        p[2] -= 0.004
        return p
      },
      j ? steel : [0xe22116, 5]
    )
  const lamp = coveredLamp(b, windows, face, spyderLamp)
  guide(b, lamp, [0.956, 0.876, 0.901, 0.713], [0.32, 0.876, 0.366, 0.713], [0.053, 0.144, 0.135, 0.252])
  guide(b, lamp, [0.053, 0.144, 0.135, 0.252], [0.77, 0.144, 0.706, 0.252])
  for (let i = 0; i < 4; i++) {
    const guide = (u: number, v: number, d: number) =>
      lamp(0.291 + 0.129 * i + 0.105 * u + 0.107 * v, 0.353 + 0.284 * v, d)
    b.grid(2, 4, (u, v) => guide(u, v, 0.026 - 0.009 * v), steel)
    b.grid(2, 2, (u, v) => guide(0.109 + 0.692 * u, 0.116 + 0.769 * v, 0.014), [0xade7ff, 8, 1.29])
  }
  for (let i = 0; i < 3; i++)
    b.grid(2, 2, (u, v) => lamp(0.853 + 0.065 * u + 0.015 * i, 0.166 + 0.169 * i + 0.113 * v, 0.019), amber)
}

// Continue the bumper joint from the lamps to the rolled lip of the arch.
function fenderJoint(b: Batch, s: Shell, face: Panel, cheek: Panel) {
  const base = s.m === 2 ? 5 / sideSteps - parting * 0.5 : (s.m === 0 ? 8 : 7) / sideSteps
  if (s.m === 2) {
    // The chrome bumper on the GT has its own full-width lower edge.
    b.grid(
      topSteps,
      1,
      (u, v) => {
        const p = face(u, base + (v - 0.5) * parting)
        p[0] += seamLift * smooth(0.68, 1, u)
        p[2] -= 0.002 * (1 - u ** 6)
        return p
      },
      dark
    )
  }
  const [drop, sag, rise] = designs[s.m].joint
  const shoulder = (t: number, v: number) => {
    const lead = s.m === 1 ? sag + 0.159 * (1 - t) ** 7 : sag
    const low = base - drop * t * (2 - t) - mix(lead, rise, t) * t * (1 - t)
    const p = cheek(low + (v - 0.5) * parting, t)
    p[0] += seamLift
    return p
  }
  b.grid(14, 1, shoulder, dark)
  const [angle, bend] = designs[s.m].arch
  const rim = (t: number, v: number): V => {
    const a = angle + (0.5 - v) * 0.0086 - bend * t
    const r = mix(outer, s.opening, t)
    const z = s.p.frontAxle - r * Math.sin(a)
    const y = crown + r * Math.cos(a)
    const fold = 0.008 * Math.sin(Math.PI * t) - 0.003 * t ** 4
    return s.side(z, y, fold + seamLift)
  }
  b.grid(
    16,
    1,
    (u, v) => {
      const a = shoulder(1, v),
        e = rim(0, v)
      // Leave room for the wider fender chord on distant cars. Both ends
      // still join their respective seam strips at exactly the same depth.
      const lift = seamLift + (s.m >= 3 ? 0.0014 * Math.sin(Math.PI * u) : 0)
      return s.side(mix(a[2], e[2], u), mix(a[1], e[1], u), lift)
    },
    dark
  )
  b.grid(4, 1, rim, dark)
}

function bonnet(b: Batch, m: number, hood: Panel, cheek: Panel) {
  // U measures from the main bonnet shut line. Negative V selects the
  // leading, round-cornered section of the same seam in car.frag.
  const seam = profiles[m].shutLine
  b.grid(topSteps, 7, hood, deckPaint, [-seam, -1, 1 - seam, -2])
  b.grid(sideSteps, 7, cheek, paint)
  const [base, angle] = designs[m].marker
  const height = m === 2 ? 0.069 : 0.045
  const marker = (u: number, v: number, depth: number) => {
    const y = base + angle * u + (v - 0.5) * height * (1 - 0.48 * (2 * u - 1) ** 8)
    const p = cheek(y, 0.184 + 0.687 * u)
    p[0] += Math.sign(p[0]) * depth
    return p
  }
  b.grid(10, 2, (u, v) => marker(u, v, 0.0025), graphite)
  for (const edge of [0, 1]) {
    b.grid(10, 1, (u, v) => marker(u, edge, 0.003 * v - 0.0005), carbon)
    b.grid(1, 2, (u, v) => marker(edge, v, 0.003 * u - 0.0005), carbon)
  }
  b.grid(10, 2, (u, v) => marker(0.035 + 0.93 * u, 0.078 + 0.844 * v, 0.0035), [0x8a370c, 6, 0.85])
  for (let i = 0; i < 6; i++)
    b.grid(1, 1, (u, v) => marker(0.057 + 0.15 * i + 0.13 * u, 0.218 + 0.564 * v, 0.0048), amber)
}

function splitter(b: Batch, m: number, face: Panel, cheek: Panel) {
  const { reach } = designs[m]
  const floor: V = [0, 0.13, cheek(0, 1)[2]]
  for (const side of [false, true]) {
    const lip = (t: number, outward: number, down: number): V => {
      const [x, y, z] = side ? cheek(0, t) : face(t, 0)
      const corner = side ? 1 : smooth(0.663, 1, t)
      const end = side ? smooth(1, 0, t) : 1
      const wing = 0.025 * corner + 0.031 * corner * end
      return [
        x + Math.sign(x) * wing * outward,
        y - down - end * 0.013 * (1 - corner) * outward,
        z - reach * (1 - 0.391 * corner) * end * outward,
      ]
    }
    const n = side ? 7 : topSteps
    b.grid(n, 1, (u, v) => lip(u, v, 0.005 * v), carbon)
    b.grid(n, 1, (u, v) => lip(u, 1 - v * 0.086, 0.005 + 0.006 * v), graphite)
    b.grid(n, 1, (u, v) => lip(u, 0.914 - v * 0.114, 0.011 + 0.025 * v), carbon)
    if (m === 3 && !side) {
      // Brushed, replaceable skid plate with countersunk bolts.
      b.grid(12, 2, (u, v) => lip(0.611 * u, 0.962 + 0.078 * v, 0.009 + 0.024 * v), steel)
      for (const u of [0.103, 0.349, 0.572]) b.tube(lip(u, 0.997, 0.02), lip(u, 1.081, 0.02), 0.005, graphite, 6)
    }
    if (m === 4 && !side) {
      const foot = lip(0.618, 0.697, 0.004)
      const mount = face(0.552, 0.344)
      b.tube(lip(0.618, 0.697, 0.011), lip(0.618, 0.697, -0.005), 0.014, graphite, 10)
      b.tube(foot, mount, 0.006, steel, 8)
      b.tube(mount, [mount[0], mount[1], mount[2] - 0.012], 0.017, graphite, 10)
    }
    if (m === 5 && side) {
      // Two curved carbon dive planes blend into the LM's bumper cheeks.
      for (const h of [0.137, 0.332]) {
        const vane = (u: number, v: number, depth = 0) => {
          const p = cheek(h + 0.145 * u ** 2, 0.076 + 0.869 * u)
          p[0] += v * (0.029 + 0.058 * u) - 0.003
          p[1] += 0.027 * v ** 3 - depth
          p[2] -= 0.076 * v * (1 - u)
          return p
        }
        for (const edge of [0, 1]) {
          b.grid(10, 4, (u, v) => vane(u, v, 0.009 * edge), carbon)
          b.grid(4, 1, (u, v) => vane(edge, u, 0.009 * v), graphite)
        }
        b.grid(10, 1, (u, v) => vane(u, 1, 0.009 * v), graphite)
      }
    }
    for (let i = 0; i < n; i++) b.tri(lip(i / n, 0.8, 0.036), lip((i + 1) / n, 0.8, 0.036), floor, dark)
    if (side) {
      const end = lip(1, 0.8, 0.036)
      const p = profiles[m]
      const x = Math.sign(end[0]) * (p.trackHalf - p.tireHalfWidth - 0.069)
      const heel: V = [x, 0.126, end[2]]
      b.tri(floor, end, heel, dark)
      b.tri(floor, heel, [x, floor[1], end[2]], dark)
    }
  }
}

export function front(b: Batch, windows: Batch, s: Shell) {
  const { m } = s
  const start = b.count,
    lens = windows.count
  const { face, hood, cheek } = nose(s)
  if (m === 3) rally(b, windows, face)
  else if (m === 4) touring(b, windows, face)
  else if (m === 5) endurance(b, windows, face)
  else if (m === 6) roadster(b, windows, face)
  else if (m === 7) spyder(b, windows, face)
  else {
    intakes(b, m, face)
    lighting(b, m, face, windows)
  }
  bonnet(b, m, hood, cheek)
  fenderJoint(b, s, face, cheek)
  splitter(b, m, face, cheek)
  b.mirrorX(start)
  windows.mirrorX(lens)
  if (m === 3) recoveryEye(b, face)
  const { badge } = designs[m]
  if (badge) {
    const [, y, z] = face(0, badge[0])
    const mount = z + badge[1]
    b.box(0, y, mount + 0.025, 0.177, 0.027, 0.05, dark)
    b.box(0, y, mount + 0.003, 0.221, 0.046, 0.006, steel)
    b.box(0, y, mount - 0.001, 0.217, 0.04, 0.003, dark)
    b.quad(
      [0.101, y - 0.018, mount - 0.004],
      [-0.101, y - 0.018, mount - 0.004],
      [-0.101, y + 0.018, mount - 0.004],
      [0.101, y + 0.018, mount - 0.004],
      [0xffffff, 10],
      [0.089, 0.197, 0.911, 0.77]
    )
  }
}

// Lamp flares sit just ahead of the clear cover, including the GT's
// recessed circular lenses. EffectsSystem retains each model's anchor.
export function headlight(m: number): V {
  const [u, v] = designs[m].lamp
  const p = fascia(m)(u, v)
  p[2] += m === 2 ? 0.011 : m === 6 ? -0.05 : -0.016
  return p
}
